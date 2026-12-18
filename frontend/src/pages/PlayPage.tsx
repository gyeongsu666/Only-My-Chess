// F3·F4·F5: Maia2와 대국하면서 수마다 점수·등급을 보고 최선의 수를 추천받는다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { getEngine, type Analysis } from '../lib/engine';
import { maiaPredict, sampleMove, type MaiaMove } from '../lib/maia';
import { loadMaia, onLoadProgress, type LoadState } from '../lib/maiaLocal';
import { GRADE_INFO, formatScore } from '../lib/grading';
import {
  START_FEN,
  gradePlies,
  replay,
  resultOf,
  summarize,
  uciToArrow,
  uciToSan,
  whiteWin,
  type Ply,
} from '../lib/game';
import { BOOK_PLIES, bookMoves, currentOpening, loadOpenings, pickBookMove, type Opening } from '../lib/book';
import { EvalBar } from '../components/EvalBar';
import { MoveList } from '../components/MoveList';
import { buildPgn, newId, saveGame, toSavedMoves, today, type SavedGame } from '../lib/storage';

const LEVELS = [800, 1100, 1400, 1700, 2000];
const ARROW_COLORS = ['rgba(46,158,79,0.85)', 'rgba(46,120,200,0.7)', 'rgba(140,90,200,0.6)'];

type Side = 'w' | 'b';

/** 다시보기에서 "여기서부터 다시 두기"를 눌렀을 때 넘어오는 요청. */
export type ContinueRequest = { key: number; plies: Ply[]; myColor: Side; aiElo: number | null };

export function PlayPage({ continueRequest, onSaved }: { continueRequest?: ContinueRequest | null; onSaved?: () => void }) {
  const [aiElo, setAiElo] = useState(1100);
  const [myElo, setMyElo] = useState(1100);
  const [myColor, setMyColor] = useState<Side>('w');
  const [plies, setPlies] = useState<Ply[]>([]);
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>({});
  const [viewIndex, setViewIndex] = useState<number | null>(null); // null = 현재 국면
  const [aiThinking, setAiThinking] = useState(false);
  const [aiSource, setAiSource] = useState<'book' | 'maia' | 'stockfish' | null>(null);
  const [openings, setOpenings] = useState<Opening[] | null>(null);
  const [showBest, setShowBest] = useState(false);
  const [human, setHuman] = useState<{ fen: string; moves: MaiaMove[]; from: 'book' | 'maia' } | null>(null);
  const [humanLoading, setHumanLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requested = useRef(new Set<string>());
  const gameId = useRef(0);
  const aiFor = useRef<string | null>(null); // 이미 AI 수를 요청한 국면(StrictMode 중복 실행 방지)
  const [saved, setSaved] = useState<{ id: string; createdAt: string; plyCount: number } | null>(null);
  const [title, setTitle] = useState('');

  const liveFen = plies.length ? plies[plies.length - 1].fenAfter : START_FEN;
  const shownIndex = viewIndex ?? plies.length; // 0 = 시작 국면, n = n수 뒤
  const shownFen = shownIndex === 0 ? START_FEN : plies[shownIndex - 1].fenAfter;
  const game = useMemo(() => replay(plies), [plies]);
  const status = resultOf(game);
  const turn = liveFen.split(' ')[1] as Side;
  const myTurn = turn === myColor && !status.over;
  const graded = useMemo(() => gradePlies(plies, analyses), [plies, analyses]);
  const summary = useMemo(() => summarize(graded, myColor), [graded, myColor]);

  useEffect(() => {
    loadOpenings().then(setOpenings).catch(() => setOpenings([]));
  }, []);

  // Maia2 모델(약 42MB)을 미리 받아 둔다. 처음 10수는 오프닝 책을 쓰므로 그동안 받아지면 기다릴 일이 없다.
  const [maiaLoad, setMaiaLoad] = useState<LoadState>({ loaded: 0, total: null, done: false });
  useEffect(() => {
    const off = onLoadProgress(setMaiaLoad);
    loadMaia().catch(() => {});
    return () => {
      off();
    };
  }, []);

  // 나온 국면을 모두 분석(1~3순위). 엔진이 한 번에 하나씩 처리한다.
  useEffect(() => {
    const fens = [START_FEN, ...plies.map((p) => p.fenAfter)];
    const id = gameId.current;
    for (const fen of fens) {
      if (requested.current.has(fen)) continue;
      requested.current.add(fen);
      getEngine()
        .analyze(fen, 14, 3)
        .then((a) => {
          if (id === gameId.current) setAnalyses((prev) => ({ ...prev, [fen]: a }));
        });
    }
  }, [plies]);

  const pushMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      const c = replay(plies);
      const fenBefore = c.fen();
      try {
        const m = c.move({ from, to, promotion: promotion ?? 'q' });
        const ply: Ply = { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), color: m.color, fenBefore, fenAfter: c.fen() };
        setPlies((prev) => [...prev, ply]);
        setViewIndex(null);
        setShowBest(false);
        setHuman(null);
        return true;
      } catch {
        return false;
      }
    },
    [plies],
  );

  // AI 차례: 처음 10수는 오프닝 책, 그 뒤는 Maia2, 모델을 못 불러오면 Stockfish로 대신 둔다.
  useEffect(() => {
    if (status.over || turn === myColor || aiFor.current === liveFen || !openings) return;
    aiFor.current = liveFen;
    const id = gameId.current;
    setAiThinking(true);
    (async () => {
      let uci: string | null = null;
      // 처음 10수: 오프닝 책(Maia2가 학습하지 않은 구간)
      if (plies.length < BOOK_PLIES) {
        uci = pickBookMove(bookMoves(openings, plies.map((p) => p.uci)));
        if (uci) setAiSource('book');
      }
      // 그 뒤(또는 책에서 벗어나면): Maia2, 모델을 못 불러오면 Stockfish 대체
      if (!uci) {
        try {
          const r = await maiaPredict(liveFen, aiElo, myElo);
          uci = sampleMove(r.moves);
          setAiSource('maia');
          setError(null);
        } catch {
          const a = await getEngine().analyze(liveFen, 6, 3);
          const pick = a.lines[Math.floor(Math.random() * a.lines.length)];
          uci = pick?.pv[0] ?? a.bestmove!;
          setAiSource('stockfish');
          setError('Maia2 모델을 불러오지 못해 Stockfish(약하게)로 대신 두었습니다.');
        }
      }
      await new Promise((r) => setTimeout(r, 300));
      if (id !== gameId.current) return;
      setAiThinking(false);
      pushMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveFen, turn, myColor, status.over, openings]);

  const newGame = (color: Side, startPlies: Ply[] = []) => {
    gameId.current += 1;
    setSaved(null);
    setTitle('');
    aiFor.current = null;
    requested.current.clear();
    setAnalyses({});
    setPlies(startPlies);
    setViewIndex(null);
    setAiThinking(false);
    setShowBest(false);
    setHuman(null);
    setMyColor(color);
  };

  // 다시보기에서 넘어온 국면부터 이어 두기
  useEffect(() => {
    if (!continueRequest) return;
    if (continueRequest.aiElo) setAiElo(continueRequest.aiElo);
    newGame(continueRequest.myColor, continueRequest.plies);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continueRequest?.key]);

  // 모든 국면 분석이 끝나야 등급까지 저장할 수 있다.
  const analysisDone = graded.every((g) => g.grade !== null);
  const defaultTitle = `${today()} vs Maia ${aiElo}`;

  const save = async () => {
    const id = saved?.id ?? newId();
    const createdAt = saved?.createdAt ?? new Date().toISOString();
    const base: Omit<SavedGame, 'pgn'> = {
      id,
      title: title.trim() || defaultTitle,
      createdAt,
      myColor: myColor === 'w' ? 'white' : 'black',
      opponent: { type: 'maia2', elo: aiElo },
      result: status.over ? status.result : '*',
      moves: toSavedMoves(graded),
      summary,
    };
    await saveGame({ ...base, pgn: buildPgn(base) });
    setSaved({ id, createdAt, plyCount: plies.length });
    onSaved?.();
  };

  const undo = () => {
    if (aiThinking) return;
    // 내 마지막 수까지 되돌린다(AI 수 포함).
    let n = plies.length;
    while (n > 0 && plies[n - 1].color !== myColor) n--;
    if (n > 0) n--;
    aiFor.current = null;
    setPlies(plies.slice(0, n));
    setViewIndex(null);
    setShowBest(false);
    setHuman(null);
  };

  const askHuman = async () => {
    if (shownIndex < BOOK_PLIES && openings) {
      const hist = plies.slice(0, shownIndex).map((p) => p.uci);
      const bm = bookMoves(openings, hist).slice(0, 3);
      if (bm.length) {
        setHuman({ fen: shownFen, moves: bm.map((m) => ({ uci: m.uci, prob: m.share })), from: 'book' });
        return;
      }
    }
    setHumanLoading(true);
    try {
      const r = await maiaPredict(shownFen, myElo, aiElo);
      setHuman({ fen: shownFen, moves: r.moves.slice(0, 3), from: 'maia' });
      setError(null);
    } catch {
      setError('Maia2 모델을 불러오지 못했습니다.');
    } finally {
      setHumanLoading(false);
    }
  };

  const shownAnalysis = analyses[shownFen];
  const shownWhiteToMove = shownFen.split(' ')[1] === 'w';
  const lastPly = shownIndex > 0 ? graded[shownIndex - 1] : null;
  const myLast = graded.slice(0, shownIndex).reverse().find((p) => p.color === myColor) ?? null;

  // 화살표: 추천(엔진 1~3순위) 또는 직전 수가 실수 이상일 때 원래 최선의 수
  const arrows = useMemo(() => {
    if (showBest && shownAnalysis) {
      return shownAnalysis.lines.slice(0, 3).map((l, i) => uciToArrow(l.pv[0], ARROW_COLORS[i]));
    }
    if (human && human.fen === shownFen) {
      return human.moves.map((m) => uciToArrow(m.uci, 'rgba(230,140,0,0.75)'));
    }
    if (lastPly && lastPly.color === myColor && lastPly.bestUci && (lastPly.grade === 'mistake' || lastPly.grade === 'blunder')) {
      return [uciToArrow(lastPly.bestUci, 'rgba(46,158,79,0.6)')];
    }
    return [];
  }, [showBest, shownAnalysis, human, shownFen, lastPly, myColor]);

  const squareStyles = useMemo(() => {
    if (!lastPly) return {};
    const color = lastPly.grade ? GRADE_INFO[lastPly.grade].color + '66' : 'rgba(255,255,0,0.35)';
    return {
      [lastPly.uci.slice(0, 2)]: { background: color },
      [lastPly.uci.slice(2, 4)]: { background: color },
    };
  }, [lastPly]);

  const opening = useMemo(
    () => (openings ? currentOpening(openings, plies.slice(0, shownIndex).map((p) => p.uci)) : null),
    [openings, plies, shownIndex],
  );

  const canMove = myTurn && viewIndex === null && !aiThinking;

  return (
    <div className="play">
      <div className="board-area">
        <EvalBar whitePct={whiteWin(shownFen, analyses)} flipped={myColor === 'b'} />
        <div className="board">
          <Chessboard
            options={{
              id: 'play',
              position: shownFen,
              boardOrientation: myColor === 'w' ? 'white' : 'black',
              arrows,
              squareStyles,
              allowDragging: canMove,
              canDragPiece: ({ piece }) => piece.pieceType[0] === myColor,
              onPieceDrop: ({ sourceSquare, targetSquare }) =>
                canMove && targetSquare ? pushMove(sourceSquare, targetSquare) : false,
            }}
          />
        </div>
      </div>

      <aside className="side">
        <section className="card">
          <h3>대국 설정</h3>
          <label>
            상대 AI 수준(Maia2)
            <select value={aiElo} onChange={(e) => setAiElo(Number(e.target.value))}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            내 수준(추천 기준)
            <select value={myElo} onChange={(e) => setMyElo(Number(e.target.value))}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
          <div className="row">
            <button onClick={() => newGame('w')}>백으로 새 게임</button>
            <button onClick={() => newGame('b')}>흑으로 새 게임</button>
          </div>
          <div className="row">
            <button onClick={undo} disabled={aiThinking || plies.length === 0}>무르기</button>
          </div>
        </section>

        <section className="card status">
          {opening && <p className="opening">📖 {opening.eco} {opening.name}</p>}
          {status.over ? (
            <strong>대국 종료: {status.reason} ({status.result})</strong>
          ) : aiThinking ? (
            <span>AI가 생각하는 중…</span>
          ) : myTurn ? (
            <span>내 차례입니다</span>
          ) : (
            <span>AI 차례</span>
          )}
          {!maiaLoad.done && (
            <p className="muted">
              Maia2 모델 받는 중…{' '}
              {maiaLoad.total ? `${Math.round((maiaLoad.loaded / maiaLoad.total) * 100)}%` : `${(maiaLoad.loaded / 1e6).toFixed(0)}MB`}
            </p>
          )}
          {error && <p className="warn">{error}</p>}
          {aiSource && !status.over && (
            <p className="muted">
              상대: {aiSource === 'book' ? `오프닝 책(처음 ${BOOK_PLIES}수)` : aiSource === 'maia' ? `Maia2 (${aiElo})` : 'Stockfish 대체 모드'}
            </p>
          )}
        </section>

        <section className="card">
          <h3>내가 방금 둔 수</h3>
          {myLast ? (
            <div className="last-move">
              <span className="san">{myLast.san}</span>
              {myLast.grade ? (
                <span className="grade" style={{ background: GRADE_INFO[myLast.grade].color }}>
                  {GRADE_INFO[myLast.grade].symbol} {GRADE_INFO[myLast.grade].label}
                </span>
              ) : (
                <span className="muted">분석 중…</span>
              )}
              {myLast.winBefore !== null && myLast.winAfter !== null && (
                <p className="muted">
                  {myLast.color === 'w' ? '백' : '흑'} 승률 {myLast.winBefore.toFixed(0)}% → {myLast.winAfter.toFixed(0)}%
                </p>
              )}
              {myLast.bestUci && myLast.bestUci !== myLast.uci && myLast.grade !== 'best' && (
                <p>최선의 수는 <b>{uciToSan(myLast.fenBefore, myLast.bestUci)}</b>였습니다.</p>
              )}
            </div>
          ) : (
            <p className="muted">아직 둔 수가 없습니다.</p>
          )}
        </section>

        <section className="card">
          <h3>추천</h3>
          <div className="row">
            <button onClick={() => { setShowBest(!showBest); setHuman(null); }}>
              {showBest ? '추천 숨기기' : '최선의 수 보기'}
            </button>
            <button onClick={() => { setShowBest(false); void askHuman(); }} disabled={humanLoading}>
              {humanLoading ? '묻는 중…' : `${myElo} 수준의 사람이라면?`}
            </button>
          </div>
          {showBest && shownAnalysis && (
            <ol className="lines">
              {shownAnalysis.lines.slice(0, 3).map((l, i) => (
                <li key={i}>
                  <span className="dot" style={{ background: ARROW_COLORS[i] }} />
                  <b>{uciToSan(shownFen, l.pv[0])}</b> <span className="muted">{formatScore(l, shownWhiteToMove)}</span>
                </li>
              ))}
            </ol>
          )}
          {showBest && !shownAnalysis && <p className="muted">분석 중…</p>}
          {human && human.fen === shownFen && (
            <ol className="lines">
              {human.moves.map((m) => (
                <li key={m.uci}>
                  <b>{uciToSan(shownFen, m.uci)}</b> <span className="muted">
                    {human.from === 'book'
                      ? `오프닝 데이터의 ${(m.prob * 100).toFixed(0)}%가 이 수로 이어집니다`
                      : `${myElo} 수준 사람의 ${(m.prob * 100).toFixed(0)}%가 이 수를 둡니다`}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <h3>기보</h3>
          <MoveList plies={graded} current={shownIndex} onSelect={(i) => setViewIndex(i === plies.length ? null : i)} />
          {viewIndex !== null && (
            <button onClick={() => setViewIndex(null)}>현재 국면으로</button>
          )}
          {summary.accuracy !== null && (
            <p className="muted">
              내 정확도 {summary.accuracy.toFixed(0)}% · 부정확 {summary.inaccuracy} · 실수 {summary.mistake} · 블런더 {summary.blunder}
            </p>
          )}
        </section>

        <section className={`card ${status.over && !saved ? 'highlight' : ''}`}>
          <h3>대국 저장</h3>
          <div className="row">
            <input
              className="title-input"
              value={title}
              placeholder={defaultTitle}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button className="primary" onClick={save} disabled={!plies.length || !analysisDone}>
              {saved ? '다시 저장' : '저장'}
            </button>
          </div>
          <p className="muted">
            {!plies.length
              ? '수를 두면 저장할 수 있습니다.'
              : !analysisDone
                ? '수 분석이 끝나면 저장할 수 있습니다…'
                : saved
                  ? saved.plyCount === plies.length
                    ? '✓ 저장했습니다. "저장한 대국" 탭에서 다시 볼 수 있어요.'
                    : '저장한 뒤에 수가 더 두어졌습니다. 다시 저장하면 덮어씁니다.'
                  : status.over
                    ? '대국이 끝났습니다. 저장해 두고 복기해 보세요.'
                    : '대국 중에도 저장할 수 있습니다(이 브라우저에 저장).'}
          </p>
        </section>
      </aside>
    </div>
  );
}
