// F7: 저장한 대국 목록·다시보기 / F6: 대국 후 복기 요약
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { useMoveSound } from '../lib/sound';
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
import { gradePlies, regrade, summarize, uciToArrow, uciToSan, type GradedPly, type Ply, type Summary } from '../lib/game';
import { loadOpenings, type Opening } from '../lib/book';
import { getEngine, type Analysis } from '../lib/engine';
import { GRADE_INFO } from '../lib/grading';
import { EvalBar, EvalPill } from '../components/EvalBar';
import { GradeBadge, MoveList } from '../components/MoveList';
import { ARROW, BackButton, HL, Icon, Prompt, boardTheme, boardDecor } from '../components/ui';

type Props = {
  refreshKey: number;
  onPlay: () => void;
  onContinue: (plies: Ply[], myColor: 'w' | 'b', aiElo: number | null) => void;
};

function myResult(g: SavedGame) {
  if (g.result === '*') return { text: '진행 중', cls: '' };
  if (g.result === '1/2-1/2') return { text: '무승부', cls: 'draw' };
  const iWon = (g.result === '1-0') === (g.myColor === 'white');
  return iWon ? { text: '승리', cls: 'win' } : { text: '패배', cls: 'loss' };
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_');

/** 저장된 대국을 지금의 10단계 기준으로 다시 매긴 수 목록과 요약. */
function withGrades(g: SavedGame, openings: Opening[] | null): { moves: GradedPly[]; summary: Summary } {
  const plies = toPlies(g.moves);
  const moves = regrade(plies.map((p, i) => ({ ...p, ...g.moves[i], fenBefore: p.fenBefore, fenAfter: p.fenAfter })), openings);
  return { moves, summary: summarize(moves, g.myColor === 'white' ? 'w' : 'b') };
}

export function SavedPage({ refreshKey, onPlay, onContinue }: Props) {
  const [games, setGames] = useState<SavedGame[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [importing, setImporting] = useState(false);
  const [openings, setOpenings] = useState<Opening[] | null>(null);
  useEffect(() => {
    loadOpenings().then(setOpenings);
  }, []);

  const reload = useCallback(() => listGames().then(setGames), []);
  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  if (!games) return <p className="muted">불러오는 중…</p>;

  const open = games.find((g) => g.id === openId);
  if (open) return <Replay game={open} openings={openings} onBack={() => setOpenId(null)} onContinue={onContinue} />;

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

  const exportAll = () => downloadText(`OnlyMyChess_대국_${today()}.pgn`, games.map((g) => g.pgn).join('\n'));

  return (
    <div className="saved">
      <div className="head-actions">
        <div>
          <h1 className="large-title">저장한 대국</h1>
        </div>
        <div className="row">
          <button className={importing ? 'tinted' : ''} onClick={() => setImporting(!importing)}>PGN 가져오기</button>
          <button onClick={exportAll} disabled={!games.length}>모두 내보내기</button>
        </div>
      </div>

      <div style={{ height: 18 }} />
      {importing && <ImportBox onDone={() => { setImporting(false); void reload(); }} />}

      {!games.length ? (
        <div className="card empty">
          <b>아직 저장한 대국이 없어요</b>
          <span className="muted">AI와 한 판 두고 저장하면, 여기서 수마다 다시 보며 복기할 수 있어요.</span>
          <div><button className="primary" onClick={onPlay}>AI와 대국하기</button></div>
        </div>
      ) : (
        <div className="group">
          {games.map((g) => {
            const r = myResult(g);
            const sum = withGrades(g, openings).summary;
            return (
              <div key={g.id} className="game-row">
                <div className="grow">
                  {editing === g.id ? (
                    <div className="row">
                      <input className="text" style={{ flex: 1 }} value={editTitle} autoFocus aria-label="새 이름"
                        onChange={(e) => setEditTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && rename(g)} />
                      <button className="primary" onClick={() => rename(g)}>확인</button>
                      <button onClick={() => setEditing(null)}>취소</button>
                    </div>
                  ) : (
                    <div className="game-title">{g.title}</div>
                  )}
                  <div className="game-meta">
                    {g.createdAt.slice(0, 10)} · {g.myColor === 'white' ? '백' : '흑'}으로 둠 · 상대{' '}
                    {g.opponent.type === 'maia2' ? `Maia2 ${g.opponent.elo}` : '가져온 대국'} · {Math.ceil(g.moves.length / 2)}수
                  </div>
                  <div className="game-stats">
                    <span className={`result ${r.cls}`}>{r.text}</span>
                    {sum.accuracy !== null && <span>정확도 <b>{sum.accuracy.toFixed(0)}%</b></span>}
                    {sum.mistake > 0 && <span><GradeBadge grade="mistake" /> {sum.mistake}</span>}
                    {sum.miss > 0 && <span><GradeBadge grade="miss" /> {sum.miss}</span>}
                    {sum.blunder > 0 && <span><GradeBadge grade="blunder" /> {sum.blunder}</span>}
                  </div>
                </div>
                <div className="game-actions">
                  <button className="primary" onClick={() => setOpenId(g.id)}>다시보기</button>
                  <button onClick={() => { setEditing(g.id); setEditTitle(g.title); }}>이름 바꾸기</button>
                  <button onClick={() => downloadText(`${safeName(g.title)}.pgn`, g.pgn)}>PGN</button>
                  <button className="danger" onClick={() => remove(g)}>삭제</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------- 다시보기 ----------------

function Replay({ game, openings, onBack, onContinue }: { game: SavedGame; openings: Opening[] | null; onBack: () => void; onContinue: Props['onContinue'] }) {
  const plies = useMemo(() => toPlies(game.moves), [game]);
  const { moves: graded, summary } = useMemo(() => withGrades(game, openings), [game, openings]);
  const n = plies.length;
  const [idx, setIdx] = useState(n); // 0 = 시작 국면
  const my: 'w' | 'b' = game.myColor === 'white' ? 'w' : 'b';
  const fen = idx === 0 ? plies[0]?.fenBefore ?? 'start' : plies[idx - 1].fenAfter;
  useMoveSound(fen);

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
  const arrows = next?.bestUci ? [uciToArrow(next.bestUci, ARROW.best)] : [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (cur) {
    if (cur.grade && cur.grade !== 'book') {
      const c = { background: GRADE_INFO[cur.grade].color + '73' };
      squareStyles[cur.uci.slice(0, 2)] = c;
      squareStyles[cur.uci.slice(2, 4)] = c;
    } else {
      squareStyles[cur.uci.slice(0, 2)] = HL.from;
      squareStyles[cur.uci.slice(2, 4)] = HL.to;
    }
  }

  const decor = boardDecor(fen, cur?.grade ? { square: cur.uci.slice(2, 4), grade: cur.grade } : null, squareStyles);

  // F6 복기: 내 수 중 아쉬운 수 목록
  const bad = graded
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => g.color === my && (g.grade === 'mistake' || g.grade === 'blunder' || g.grade === 'inaccuracy' || g.grade === 'miss'));
  const moveLabel = (i: number) => `${Math.floor(i / 2) + 1}${graded[i].color === 'w' ? '.' : '...'} ${graded[i].san}`;
  const r = myResult(game);

  const prompt = !cur ? (
    <Prompt title="시작 국면" sub="→ 키나 아래 버튼으로 한 수씩 넘겨 보세요." end={<EvalPill whitePct={whitePct} />} />
  ) : (
    <Prompt
      side={cur.color}
      tone={cur.color !== my ? undefined : cur.grade === 'mistake' || cur.grade === 'miss' || cur.grade === 'blunder' ? 'bad' : cur.grade === 'brilliant' || cur.grade === 'great' || cur.grade === 'best' ? 'good' : undefined}
      title={`${cur.color === my ? '내 수' : '상대 수'} ${moveLabel(idx - 1)}${cur.grade ? ` · ${GRADE_INFO[cur.grade].label}` : ''}`}
      sub={
        cur.bestUci && cur.bestUci !== cur.uci && cur.grade !== 'best'
          ? `최선은 ${uciToSan(cur.fenBefore, cur.bestUci)}이었어요`
          : cur.winBefore !== null && cur.winAfter !== null
            ? `승률 ${cur.winBefore.toFixed(0)}% → ${cur.winAfter.toFixed(0)}%`
            : undefined
      }
      end={<EvalPill whitePct={whitePct} />}
    />
  );

  return (
    <div>
      <div className="page-head">
        <BackButton label="저장한 대국" onClick={onBack} />
        <h2>{game.title}</h2>
        <p className="muted">{game.createdAt.slice(0, 10)} · <span className={`result ${r.cls}`}>{r.text}</span></p>
      </div>
      <div className="stage">
        <div className="board-col">
          <div className="board-wrap">
            <EvalBar whitePct={whitePct} flipped={my === 'b'} />
            <div className="board">
              <Chessboard
                options={{
                  ...boardTheme,
                  id: 'replay',
                  position: fen,
                  boardOrientation: my === 'w' ? 'white' : 'black',
                  arrows,
                  squareStyles: decor.squareStyles,
                  squareRenderer: decor.squareRenderer,
                  allowDragging: false,
                }}
              />
            </div>
          </div>
          {prompt}
          <div className="controls">
            <button onClick={() => setIdx(0)} aria-label="처음"><Icon.first /></button>
            <button onClick={() => setIdx(Math.max(0, idx - 1))} aria-label="이전 수"><Icon.prev /></button>
            <button onClick={() => setIdx(Math.min(n, idx + 1))} aria-label="다음 수"><Icon.next /></button>
            <button onClick={() => setIdx(n)} aria-label="끝"><Icon.last /></button>
          </div>
        </div>

        <aside className="side">
          <section className="card">
            <h3>복기 요약</h3>
            <div className="summary-line" style={{ marginTop: 0 }}>
              <span>내 정확도 <b>{summary.accuracy !== null ? `${summary.accuracy.toFixed(0)}%` : '-'}</b></span>
              <span>부정확 <b>{summary.inaccuracy}</b></span>
              <span>실수 <b>{summary.mistake}</b></span>
              <span>놓친 기회 <b>{summary.miss}</b></span>
              <span>블런더 <b>{summary.blunder}</b></span>
            </div>
            {bad.length ? (
              <>
                <p className="muted small" style={{ marginTop: 12 }}>아쉬웠던 수 · 누르면 그 수를 두기 직전으로 가요</p>
                <div className="chips wrap" style={{ marginTop: 6 }}>
                  {bad.map(({ g, i }) => (
                    <button key={i} className="chip" onClick={() => setIdx(i)}>
                      {moveLabel(i)} <GradeBadge grade={g.grade!} />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted" style={{ marginTop: 10 }}>큰 실수 없이 두었어요.</p>
            )}
          </section>

          <section className="card">
            <h3>이 국면에서</h3>
            {next?.bestUci ? (
              <p className="desc" style={{ marginTop: 0 }}>
                초록 화살표가 최선의 수 <b>{uciToSan(next.fenBefore, next.bestUci)}</b>예요.
                {next.bestUci !== next.uci && ` 실제로는 ${next.san}을(를) 두었어요.`}
              </p>
            ) : (
              <p className="muted">대국의 마지막 국면이에요.</p>
            )}
            <button className="primary big" style={{ marginTop: 14 }}
              onClick={() => onContinue(plies.slice(0, idx), my, game.opponent.type === 'maia2' ? game.opponent.elo : null)}>
              여기서부터 AI와 다시 두기
            </button>
          </section>

          <section className="card">
            <h3>기보</h3>
            <MoveList plies={graded} current={idx} onSelect={setIdx} />
          </section>
        </aside>
      </div>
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
      setErr('PGN을 읽지 못했어요. "1. e4 e5 2. Nf3 …" 형식인지 확인해 주세요.');
      return;
    }
    const plies = toPlies(parsed.moves);
    const fens = [plies[0].fenBefore, ...plies.map((p) => p.fenAfter)];
    const analyses: Record<string, Analysis> = {};
    // 가져온 대국은 수마다 Stockfish로 한 번 분석한 뒤 저장한다.
    for (let i = 0; i < fens.length; i++) {
      setProgress(`Stockfish 분석 중… ${i + 1} / ${fens.length}`);
      analyses[fens[i]] = await getEngine().analyze(fens[i], 12, 2);
    }
    const graded = gradePlies(plies, analyses, await loadOpenings());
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
    <div className="card" style={{ marginBottom: 18 }}>
      <h3>PGN 가져오기</h3>
      <p className="muted small" style={{ marginBottom: 10 }}>다른 사이트에서 둔 대국도 붙여 넣으면 수마다 평가해서 저장해요.</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'[Event "내 대국"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 ...'}
        rows={6}
        aria-label="PGN"
      />
      <div className="row" style={{ marginTop: 10 }}>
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
      {progress && <p className="muted" style={{ marginTop: 8 }}>{progress}</p>}
      {err && <p className="warn">{err}</p>}
    </div>
  );
}
