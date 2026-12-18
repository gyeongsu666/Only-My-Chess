// F3·F4·F5: Maia2와 대국하면서 수마다 점수·등급을 보고 최선의 수를 추천받는다.
import { Chess } from 'chess.js';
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
import { EvalBar, EvalPill } from '../components/EvalBar';
import { ARROW, Icon, Prompt, boardTheme, boardDecor } from '../components/ui';
import { useClickMove } from '../components/useClickMove';
import { openingKo } from '../lib/openingKo';
import { MoveList } from '../components/MoveList';
import { buildPgn, newId, saveGame, toSavedMoves, today, type SavedGame } from '../lib/storage';

const LEVELS = [800, 1100, 1400, 1700, 2000];
/** 추천 수(pv[0]) 뒤에 이어지는 수순 n수를 SAN으로. */
function pvToSan(fen: string, pv: string[], n: number): string {
  const c = new Chess(fen);
  const out: string[] = [];
  try {
    pv.slice(0, n + 1).forEach((u, i) => {
      const san = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
      if (i > 0) out.push(san);
    });
  } catch {
    /* 무시 */
  }
  return out.join(' ');
}

const ARROW_COLORS = ['rgba(11,122,104,0.9)', 'rgba(0,122,255,0.7)', 'rgba(175,82,222,0.6)'];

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
  const graded = useMemo(() => gradePlies(plies, analyses, openings), [plies, analyses, openings]);
  const summary = useMemo(() => summarize(graded, myColor), [graded, myColor]);
  // 내 수의 평가가 아직 안 나왔으면 AI는 기다린다(평가를 먼저 보여 주고 AI가 둔다).
  const lastGraded = graded[graded.length - 1];
  const waitingGrade = !!lastGraded && lastGraded.color === myColor && lastGraded.grade === null;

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
    if (status.over || turn === myColor || aiFor.current === liveFen || !openings || waitingGrade) return;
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
      await new Promise((r) => setTimeout(r, 700)); // 내 수 평가 배지를 잠깐 볼 시간
      if (id !== gameId.current) return;
      setAiThinking(false);
      pushMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveFen, turn, myColor, status.over, openings, waitingGrade]);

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
  const humanShown = !!human && human.fen === shownFen;
  const shownWhiteToMove = shownFen.split(' ')[1] === 'w';
  const lastPly = shownIndex > 0 ? graded[shownIndex - 1] : null;
  const myLast = graded.slice(0, shownIndex).reverse().find((p) => p.color === myColor) ?? null;

  // 화살표: 추천(엔진 1~3순위) 또는 직전 수가 실수 이상일 때 원래 최선의 수
  const arrows = useMemo(() => {
    if (showBest && shownAnalysis) {
      return shownAnalysis.lines.slice(0, 3).map((l, i) => uciToArrow(l.pv[0], ARROW_COLORS[i]));
    }
    if (human && human.fen === shownFen) {
      return human.moves.map((m) => uciToArrow(m.uci, ARROW.human));
    }
    if (lastPly && lastPly.color === myColor && lastPly.bestUci && (lastPly.grade === 'mistake' || lastPly.grade === 'miss' || lastPly.grade === 'blunder')) {
      return [uciToArrow(lastPly.bestUci, ARROW.hint)];
    }
    return [];
  }, [showBest, shownAnalysis, human, shownFen, lastPly, myColor]);

  const squareStyles = useMemo(() => {
    if (!lastPly) return {};
    const color = lastPly.grade && lastPly.grade !== 'book' ? GRADE_INFO[lastPly.grade].color + '73' : 'rgba(255,214,10,0.45)';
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
  const click = useClickMove({ fen: shownFen, side: myColor, enabled: canMove, onMove: pushMove });
  const decor = useMemo(
    () => boardDecor(shownFen, lastPly?.grade ? { square: lastPly.uci.slice(2, 4), grade: lastPly.grade } : null, { ...squareStyles, ...click.styles }),
    [shownFen, lastPly, squareStyles, click.styles],
  );
  const whitePct = whiteWin(shownFen, analyses);
  const openingName = opening ? openingKo(opening.name) : null;
  const inProgress = plies.length > 0 && !status.over;

  const prompt = status.over ? (
    <Prompt tone={summary.blunder === 0 ? 'good' : undefined} title={`대국 종료 · ${status.reason}`} sub={`결과 ${status.result} · 저장해 두고 복기해 보세요.`} />
  ) : viewIndex !== null ? (
    <Prompt title="지난 국면을 보는 중" sub="현재 국면으로 돌아가야 둘 수 있어요." end={<button className="tinted" onClick={() => setViewIndex(null)}>현재로</button>} />
  ) : aiThinking ? (
    <Prompt side={myColor === 'w' ? 'b' : 'w'} title="AI가 생각하는 중" sub={aiSource === 'book' || plies.length < BOOK_PLIES ? '처음 10수는 오프닝 데이터로 둬요' : `Maia2 ${aiElo} 수준`} end={<EvalPill whitePct={whitePct} />} />
  ) : myTurn ? (
    <Prompt side={myColor} title="내 차례예요" sub={openingName ? openingName.ko : '기물을 끌거나 눌러서 두세요'} end={<EvalPill whitePct={whitePct} />} />
  ) : (
    <Prompt side={myColor === 'w' ? 'b' : 'w'} title={waitingGrade ? '내 수를 평가하는 중' : 'AI 차례'} sub={waitingGrade ? 'Stockfish가 방금 둔 수를 보고 있어요' : undefined} end={<EvalPill whitePct={whitePct} />} />
  );

  return (
    <div>
      {!maiaLoad.done && (
        <p className="muted small" style={{ margin: '0 0 10px' }}>
          Maia2 모델 받는 중 {maiaLoad.total ? `${Math.round((maiaLoad.loaded / maiaLoad.total) * 100)}%` : `${(maiaLoad.loaded / 1e6).toFixed(0)}MB`}
        </p>
      )}
      <div className="stage stage-play">
        <div className="board-col">
          <div className="board-wrap">
            <EvalBar whitePct={whitePct} flipped={myColor === 'b'} />
            <div className="board">
              <Chessboard
                options={{
                  ...boardTheme,
                  id: 'play',
                  position: shownFen,
                  boardOrientation: myColor === 'w' ? 'white' : 'black',
                  arrows,
                  squareStyles: decor.squareStyles,
                  squareRenderer: decor.squareRenderer,
                  onSquareClick: click.onSquareClick,
                  onPieceDrag: click.clear,
                  allowDragging: canMove,
                  canDragPiece: ({ piece }) => piece.pieceType[0] === myColor,
                  onPieceDrop: ({ sourceSquare, targetSquare }) =>
                    canMove && targetSquare ? pushMove(sourceSquare, targetSquare) : false,
                }}
              />
            </div>
          </div>
          {prompt}
          {error && <p className="warn">{error}</p>}
          <div className="controls">
            <button onClick={() => setViewIndex(Math.max(0, shownIndex - 1))} disabled={shownIndex === 0} aria-label="이전 국면"><Icon.prev /></button>
            <button onClick={() => setViewIndex(shownIndex + 1 >= plies.length ? null : shownIndex + 1)} disabled={viewIndex === null} aria-label="다음 국면"><Icon.next /></button>
            <button onClick={undo} disabled={aiThinking || plies.length === 0}><Icon.undo />무르기</button>
            <button className={showBest ? 'on' : ''} onClick={() => { setShowBest(!showBest); setHuman(null); }}><Icon.star />최선의 수</button>
          </div>
        </div>

        <aside className="side">
          {openingName && (
            <section className="card">
              <div className="opening-name">
                <b>{openingName.ko}</b>
                <span>{opening!.eco} · {openingName.en}</span>
              </div>
            </section>
          )}

          <section className="card">
            <h3>내가 방금 둔 수</h3>
            {myLast ? (
              <>
                <div className="last-move">
                  <span className="san">{myLast.san}</span>
                  {myLast.grade ? (
                    <span className="grade" style={{ background: GRADE_INFO[myLast.grade].color, color: GRADE_INFO[myLast.grade].ink }}>
                      {GRADE_INFO[myLast.grade].symbol} {GRADE_INFO[myLast.grade].label}
                    </span>
                  ) : (
                    <span className="muted">분석 중…</span>
                  )}
                </div>
                {myLast.winBefore !== null && myLast.winAfter !== null && (
                  <p className="delta">
                    내 승률 {myLast.winBefore.toFixed(0)}% → {myLast.winAfter.toFixed(0)}%
                  </p>
                )}
                {myLast.bestUci && myLast.bestUci !== myLast.uci && myLast.grade !== 'best' && (
                  <p className="best-was">최선의 수는 <b>{uciToSan(myLast.fenBefore, myLast.bestUci)}</b>였어요.</p>
                )}
              </>
            ) : (
              <p className="muted">수를 두면 Stockfish가 바로 평가해 줘요.</p>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h3>추천</h3>
              {(showBest || humanShown) && <button className="plain" onClick={() => { setShowBest(false); setHuman(null); }}>숨기기</button>}
            </div>
            <div className="segmented full rec-tabs" role="tablist" aria-label="추천 종류">
              <button role="tab" aria-selected={showBest} className={showBest ? 'on' : ''} onClick={() => { setShowBest(!showBest); setHuman(null); }}>
                최선의 수
              </button>
              <button role="tab" aria-selected={humanShown} className={humanShown ? 'on' : ''} disabled={humanLoading}
                onClick={() => { setShowBest(false); if (humanShown) setHuman(null); else void askHuman(); }}>
                {humanLoading ? '묻는 중…' : `${myElo} 수준 사람이라면`}
              </button>
            </div>
            {showBest && shownAnalysis && (
              <ol className="rec" aria-label="엔진 추천 수">
                {shownAnalysis.lines.slice(0, 3).map((l, i) => {
                  const score = formatScore(l, shownWhiteToMove);
                  const whiteUp = !score.startsWith('-') && score !== '#-';
                  return (
                    <li key={i}>
                      <span className="rank" style={{ background: ARROW_COLORS[i] }}>{i + 1}</span>
                      <span className="rec-san">{uciToSan(shownFen, l.pv[0])}</span>
                      <span className="pv" title="이어지는 수순">{pvToSan(shownFen, l.pv, 3)}</span>
                      <span className={`score ${whiteUp ? 'w' : 'b'}`} title="백 기준 점수(폰 1개 = 1.0)">{score}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            {showBest && !shownAnalysis && <p className="muted rec-note">분석 중…</p>}
            {humanShown && human && (
              <ol className="rec" aria-label="사람들이 많이 두는 수">
                {human.moves.map((m, i) => (
                  <li key={m.uci}>
                    <span className="rank" style={{ background: ARROW.human }}>{i + 1}</span>
                    <span className="rec-san">{uciToSan(shownFen, m.uci)}</span>
                    <span className="bar" aria-hidden><i style={{ width: `${Math.round(m.prob * 100)}%` }} /></span>
                    <span className="score w">{(m.prob * 100).toFixed(0)}%</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="muted rec-note">
              {showBest
                ? '점수는 백 기준이에요. +1.0이면 백이 폰 1개만큼 유리해요. 회색 글씨는 그 뒤 이어지는 수순.'
                : humanShown && human
                  ? human.from === 'book'
                    ? '오프닝 데이터에서 이 수순으로 이어지는 비율이에요.'
                    : `${myElo} 수준 사람들이 이 국면에서 두는 비율(Maia2 예측)이에요.`
                  : '고르면 보드에 화살표로도 보여요.'}
            </p>
          </section>

          <section className="card">
            <div className="card-head">
              <h3>기보</h3>
              {viewIndex !== null && <button className="plain" onClick={() => setViewIndex(null)}>현재 국면으로</button>}
            </div>
            <MoveList plies={graded} current={shownIndex} onSelect={(i) => setViewIndex(i === plies.length ? null : i)} />
            {summary.accuracy !== null && (
              <div className="summary-line">
                <span>내 정확도 <b>{summary.accuracy.toFixed(0)}%</b></span>
                <span>부정확 <b>{summary.inaccuracy}</b></span>
                <span>실수 <b>{summary.mistake}</b></span>
                <span>놓친 기회 <b>{summary.miss}</b></span>
                <span>블런더 <b>{summary.blunder}</b></span>
              </div>
            )}
          </section>

          <details className="card" open={!inProgress} key={inProgress ? 'playing' : 'idle'}>
            <summary>
              <h3>대국 설정</h3>
              <span className="muted small" style={{ marginLeft: 'auto' }}>AI {aiElo} · 나 {myElo}</span>
              <Icon.chev />
            </summary>
            <div className="setting">
              <span>상대 AI 수준<small>Maia2가 이 레이팅의 사람처럼 둬요</small></span>
              <select value={aiElo} onChange={(e) => setAiElo(Number(e.target.value))} aria-label="상대 AI 수준">
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="setting">
              <span>내 수준<small>"사람이라면?" 추천의 기준</small></span>
              <select value={myElo} onChange={(e) => setMyElo(Number(e.target.value))} aria-label="내 수준">
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="row grow" style={{ marginTop: 10 }}>
              <button className="tinted" onClick={() => newGame('w')}>백으로 새 게임</button>
              <button className="tinted" onClick={() => newGame('b')}>흑으로 새 게임</button>
            </div>
          </details>

          <section className={`card ${status.over && !saved ? 'highlight' : ''}`}>
            <h3>대국 저장</h3>
            <div className="row">
              <input
                className="text"
                style={{ flex: 1 }}
                value={title}
                placeholder={defaultTitle}
                aria-label="대국 이름"
                onChange={(e) => setTitle(e.target.value)}
              />
              <button className="primary" onClick={save} disabled={!plies.length || !analysisDone}>
                {saved ? '다시 저장' : '저장'}
              </button>
            </div>
            <p className="muted small" style={{ marginTop: 8 }}>
              {!plies.length
                ? '수를 두면 저장할 수 있어요.'
                : !analysisDone
                  ? '수 분석이 끝나면 저장할 수 있어요…'
                  : saved
                    ? saved.plyCount === plies.length
                      ? '저장했어요. "저장한 대국"에서 다시 볼 수 있어요.'
                      : '저장한 뒤에 수가 더 두어졌어요. 다시 저장하면 덮어써요.'
                    : status.over
                      ? '대국이 끝났어요. 저장해 두고 복기해 보세요.'
                      : '대국 중에도 저장할 수 있어요(이 브라우저에 저장).'}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
