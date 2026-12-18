// F7: 저장한 대국 목록·다시보기 / F6: 대국 후 복기 요약
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import {
  buildPgn,
  deleteGame,
  downloadText,
  listGames,
  newId,
  parsePgn,
  saveGame,
  toPlies,
  toSavedMoves,
  today,
  type SavedGame,
} from '../lib/storage';
import { gradePlies, summarize, uciToArrow, uciToSan, type GradedPly, type Ply } from '../lib/game';
import { getEngine, type Analysis } from '../lib/engine';
import { GRADE_INFO } from '../lib/grading';
import { EvalBar } from '../components/EvalBar';
import { MoveList } from '../components/MoveList';

type Props = {
  refreshKey: number;
  onContinue: (plies: Ply[], myColor: 'w' | 'b', aiElo: number | null) => void;
};

function myResult(g: SavedGame) {
  if (g.result === '*') return { text: '진행 중', cls: '' };
  if (g.result === '1/2-1/2') return { text: '무승부', cls: 'draw' };
  const iWon = (g.result === '1-0') === (g.myColor === 'white');
  return iWon ? { text: '승리', cls: 'win' } : { text: '패배', cls: 'loss' };
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_');

export function SavedPage({ refreshKey, onContinue }: Props) {
  const [games, setGames] = useState<SavedGame[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [importing, setImporting] = useState(false);

  const reload = useCallback(() => listGames().then(setGames), []);
  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  if (!games) return <p className="muted">불러오는 중…</p>;

  const open = games.find((g) => g.id === openId);
  if (open) return <Replay game={open} onBack={() => setOpenId(null)} onContinue={onContinue} />;

  const rename = async (g: SavedGame) => {
    const t = editTitle.trim() || g.title;
    const next = { ...g, title: t };
    await saveGame({ ...next, pgn: buildPgn(next) });
    setEditing(null);
    void reload();
  };

  const remove = async (g: SavedGame) => {
    if (!confirm(`"${g.title}" 대국을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    await deleteGame(g.id);
    void reload();
  };

  const exportAll = () => downloadText(`체스학습AI_대국_${today()}.pgn`, games.map((g) => g.pgn).join('\n'));

  return (
    <div className="saved">
      <div className="saved-head">
        <h2>저장한 대국</h2>
        <div className="row">
          <button onClick={() => setImporting(!importing)}>PGN 가져오기</button>
          <button onClick={exportAll} disabled={!games.length}>모두 PGN으로 내보내기</button>
        </div>
      </div>
      <p className="muted">대국은 이 브라우저에만 저장됩니다. 브라우저 데이터를 지우면 사라지니 가끔 PGN으로 내보내 두세요.</p>

      {importing && <ImportBox onDone={() => { setImporting(false); void reload(); }} />}

      {!games.length && <p className="placeholder">아직 저장한 대국이 없습니다. AI 대국 탭에서 대국을 저장해 보세요.</p>}

      <div className="game-list">
        {games.map((g) => {
          const r = myResult(g);
          return (
            <div key={g.id} className="game-card">
              <div className="game-main">
                {editing === g.id ? (
                  <div className="row">
                    <input className="title-input" value={editTitle} autoFocus onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && rename(g)} />
                    <button onClick={() => rename(g)}>확인</button>
                    <button onClick={() => setEditing(null)}>취소</button>
                  </div>
                ) : (
                  <b className="game-title">{g.title}</b>
                )}
                <span className="muted">
                  {g.createdAt.slice(0, 10)} · {g.myColor === 'white' ? '백' : '흑'} · 상대{' '}
                  {g.opponent.type === 'maia2' ? `Maia2 ${g.opponent.elo}` : '(가져온 대국)'} · {Math.ceil(g.moves.length / 2)}수
                </span>
                <span className="game-stats">
                  <span className={`result ${r.cls}`}>{r.text}</span>
                  {g.summary.accuracy !== null && <span>정확도 {g.summary.accuracy.toFixed(0)}%</span>}
                  <span style={{ color: GRADE_INFO.mistake.color }}>실수 {g.summary.mistake}</span>
                  <span style={{ color: GRADE_INFO.blunder.color }}>블런더 {g.summary.blunder}</span>
                </span>
              </div>
              <div className="row">
                <button className="primary" onClick={() => setOpenId(g.id)}>다시보기</button>
                <button onClick={() => { setEditing(g.id); setEditTitle(g.title); }}>이름 바꾸기</button>
                <button onClick={() => downloadText(`${safeName(g.title)}.pgn`, g.pgn)}>PGN</button>
                <button onClick={() => remove(g)}>삭제</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- 다시보기 ----------------

function Replay({ game, onBack, onContinue }: { game: SavedGame; onBack: () => void; onContinue: Props['onContinue'] }) {
  const plies = useMemo(() => toPlies(game.moves), [game]);
  const graded: GradedPly[] = useMemo(
    () => plies.map((p, i) => ({ ...p, ...game.moves[i], fenBefore: p.fenBefore, fenAfter: p.fenAfter })),
    [plies, game],
  );
  const n = plies.length;
  const [idx, setIdx] = useState(n); // 0 = 시작 국면
  const my: 'w' | 'b' = game.myColor === 'white' ? 'w' : 'b';
  const fen = idx === 0 ? plies[0]?.fenBefore ?? 'start' : plies[idx - 1].fenAfter;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(n, i + 1));
      if (e.key === 'Home') setIdx(0);
      if (e.key === 'End') setIdx(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n]);

  // 평가 막대: 저장된 승률(둔 사람 기준)을 백 기준으로 바꾼다.
  const whitePct = useMemo(() => {
    if (idx === 0) return 50;
    const m = game.moves[idx - 1];
    if (m.winAfter === null) return null;
    return m.color === 'w' ? m.winAfter : 100 - m.winAfter;
  }, [idx, game]);

  const cur = idx > 0 ? graded[idx - 1] : null; // 방금 둔 수
  const next = idx < n ? graded[idx] : null; // 이 국면에서 실제로 둔 다음 수(최선의 수 정보 포함)
  const arrows = next?.bestUci ? [uciToArrow(next.bestUci, 'rgba(46,158,79,0.75)')] : [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (cur) {
    const c = cur.grade ? GRADE_INFO[cur.grade].color + '66' : 'rgba(255,215,0,0.4)';
    squareStyles[cur.uci.slice(0, 2)] = { background: c };
    squareStyles[cur.uci.slice(2, 4)] = { background: c };
  }

  // F6 복기: 내 수 중 실수·블런더 목록
  const bad = graded
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => g.color === my && (g.grade === 'mistake' || g.grade === 'blunder' || g.grade === 'inaccuracy'));
  const moveLabel = (i: number) => `${Math.floor(i / 2) + 1}${graded[i].color === 'w' ? '.' : '...'} ${graded[i].san}`;
  const r = myResult(game);

  return (
    <div className="play">
      <div className="board-area">
        <EvalBar whitePct={whitePct} flipped={my === 'b'} />
        <div className="board">
          <Chessboard
            options={{
              id: 'replay',
              position: fen,
              boardOrientation: my === 'w' ? 'white' : 'black',
              arrows,
              squareStyles,
              allowDragging: false,
            }}
          />
        </div>
      </div>
      <aside className="side">
        <section className="card">
          <button className="link" onClick={onBack}>← 저장한 대국 목록</button>
          <h3 style={{ marginTop: 8 }}>{game.title}</h3>
          <p className="muted">
            {game.createdAt.slice(0, 10)} · <span className={`result ${r.cls}`}>{r.text}</span>
          </p>
        </section>

        <section className="card">
          <h3>복기 요약</h3>
          <p>
            내 정확도 <b>{game.summary.accuracy !== null ? `${game.summary.accuracy.toFixed(0)}%` : '-'}</b> · 부정확{' '}
            {game.summary.inaccuracy} · 실수 {game.summary.mistake} · 블런더 {game.summary.blunder}
          </p>
          {bad.length ? (
            <>
              <p className="muted">아쉬웠던 수(누르면 그 수를 두기 직전 국면으로 갑니다)</p>
              <div className="chips">
                {bad.map(({ g, i }) => (
                  <button key={i} className="chip" style={{ borderColor: GRADE_INFO[g.grade!].color }} onClick={() => setIdx(i)}>
                    {moveLabel(i)}{g.grade === 'blunder' ? '??' : g.grade === 'mistake' ? '?' : '?!'}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="muted">큰 실수 없이 두었습니다. 👍</p>
          )}
        </section>

        <section className="card">
          <h3>{idx === 0 ? '시작 국면' : `${moveLabel(idx - 1)}`}</h3>
          {cur?.grade && (
            <p>
              <span className="grade" style={{ background: GRADE_INFO[cur.grade].color }}>
                {GRADE_INFO[cur.grade].symbol} {GRADE_INFO[cur.grade].label}
              </span>{' '}
              {cur.winBefore !== null && cur.winAfter !== null && (
                <span className="muted">
                  {cur.color === 'w' ? '백' : '흑'} 승률 {cur.winBefore.toFixed(0)}% → {cur.winAfter.toFixed(0)}%
                </span>
              )}
            </p>
          )}
          {cur?.bestUci && cur.bestUci !== cur.uci && cur.grade !== 'best' && (
            <p>이 수 대신 <b>{uciToSan(cur.fenBefore, cur.bestUci)}</b>이(가) 최선이었습니다.</p>
          )}
          {next?.bestUci && (
            <p className="muted">
              초록 화살표: 이 국면의 최선의 수 <b>{uciToSan(next.fenBefore, next.bestUci)}</b>
              {next.bestUci !== next.uci && ` (실제로 둔 수: ${next.san})`}
            </p>
          )}
          <div className="row">
            <button onClick={() => setIdx(0)}>⏮</button>
            <button onClick={() => setIdx(Math.max(0, idx - 1))}>◀</button>
            <button onClick={() => setIdx(Math.min(n, idx + 1))}>▶</button>
            <button onClick={() => setIdx(n)}>⏭</button>
          </div>
          <div className="row">
            <button
              className="primary"
              onClick={() => onContinue(plies.slice(0, idx), my, game.opponent.type === 'maia2' ? game.opponent.elo : null)}
            >
              여기서부터 다시 두기
            </button>
          </div>
        </section>

        <section className="card">
          <h3>기보</h3>
          <MoveList plies={graded} current={idx} onSelect={setIdx} />
        </section>
      </aside>
    </div>
  );
}

// ---------------- PGN 가져오기 ----------------

function ImportBox({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState('');
  const [color, setColor] = useState<'w' | 'b'>('w');
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    setErr(null);
    let parsed;
    try {
      parsed = parsePgn(text);
      if (!parsed.moves.length) throw new Error('수가 없습니다');
    } catch {
      setErr('PGN을 읽지 못했습니다. 형식을 확인해 주세요.');
      return;
    }
    const plies = toPlies(parsed.moves);
    const fens = [plies[0].fenBefore, ...plies.map((p) => p.fenAfter)];
    const analyses: Record<string, Analysis> = {};
    // 가져온 대국은 수마다 Stockfish로 한 번 분석한 뒤 저장한다.
    for (let i = 0; i < fens.length; i++) {
      setProgress(`Stockfish 분석 중… ${i + 1} / ${fens.length}`);
      analyses[fens[i]] = await getEngine().analyze(fens[i], 12, 1);
    }
    const graded = gradePlies(plies, analyses);
    const h = parsed.headers;
    const base: Omit<SavedGame, 'pgn'> = {
      id: newId(),
      title: h.Event && h.Event !== '?' ? h.Event : `${today()} 가져온 대국`,
      createdAt: new Date().toISOString(),
      myColor: color === 'w' ? 'white' : 'black',
      opponent: { type: 'imported', elo: null },
      result: h.Result ?? '*',
      moves: toSavedMoves(graded),
      summary: summarize(graded, color),
    };
    await saveGame({ ...base, pgn: buildPgn(base) });
    setProgress(null);
    onDone();
  };

  return (
    <div className="card import">
      <h3>PGN 가져오기</h3>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'[Event "내 대국"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 ...'}
        rows={6}
      />
      <div className="row">
        <label className="inline">
          나는
          <select value={color} onChange={(e) => setColor(e.target.value as 'w' | 'b')}>
            <option value="w">백</option>
            <option value="b">흑</option>
          </select>
        </label>
        <button className="primary" onClick={run} disabled={!text.trim() || progress !== null}>
          분석하고 저장
        </button>
      </div>
      {progress && <p className="muted">{progress}</p>}
      {err && <p className="warn">{err}</p>}
    </div>
  );
}
