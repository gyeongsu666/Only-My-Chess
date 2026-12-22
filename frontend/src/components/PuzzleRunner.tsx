// 퍼즐 풀이 화면(F1 오프닝 관련 퍼즐, F2 단계별 퍼즐 공용).
// Lichess 퍼즐 형식: moves[0]은 상대의 마지막 수(자동으로 둔다), 그다음부터 내 수와 상대 응수가 번갈아 나온다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { recordResult, getProgress, TOPIC_KO, type Puzzle } from '../lib/puzzles';
import { uciToArrow, uciToSan } from '../lib/game';
import { ARROW, BackButton, HL, Icon, Prompt, boardDecor, boardTheme } from './ui';
import { useClickMove } from './useClickMove';
import { usePromotion } from './Promotion';
import { play, useMoveSound } from '../lib/sound';

type Status = 'loading' | 'playing' | 'wrong' | 'solved' | 'shown';

type Props = {
  puzzles: Puzzle[];
  backLabel: string;
  title: string;
  subtitle: string;
  tip?: string;
  onBack: () => void;
};

function applyUci(fen: string, uci: string): string {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
}

export function PuzzleRunner({ puzzles, backLabel, title, subtitle, tip, onBack }: Props) {
  const [index, setIndex] = useState(0);
  const [fen, setFen] = useState(puzzles[0]?.fen ?? '');
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<Status>('loading');
  const [hint, setHint] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [lastMove, setLastMove] = useState<string | null>(null);
  const [progressTick, setProgressTick] = useState(0);
  const token = useRef(0);

  const puzzle = puzzles[index];
  const myColor = useMemo(() => (puzzle ? (puzzle.fen.split(' ')[1] === 'w' ? 'b' : 'w') : 'w'), [puzzle]);

  // 퍼즐을 열면 상대의 첫 수를 잠깐 뒤에 둔다.
  const start = useCallback((p: Puzzle) => {
    const t = ++token.current;
    setFen(p.fen);
    setStep(0);
    setHint(0);
    setMistakes(0);
    setLastMove(null);
    setStatus('loading');
    setTimeout(() => {
      if (t !== token.current) return;
      setFen(applyUci(p.fen, p.moves[0]));
      setLastMove(p.moves[0]);
      setStep(1);
      setStatus('playing');
    }, 600);
  }, []);

  useEffect(() => {
    if (puzzle) start(puzzle);
  }, [puzzle, start]);

  const finish = (firstTry: boolean) => {
    recordResult(puzzle.id, firstTry);
    setStatus('solved');
    setProgressTick((x) => x + 1);
  };

  const onDrop = (from: string, to: string, promotion?: string): boolean => {
    if (status !== 'playing' && status !== 'wrong') return false;
    const expected = puzzle.moves[step];
    const c = new Chess(fen);
    let move;
    try {
      move = c.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return false; // 규칙에 어긋난 수
    }
    const uci = move.from + move.to + (move.promotion ?? '');
    const isLast = step === puzzle.moves.length - 1;
    // 정답 수, 또는 마지막 수에서 다른 체크메이트도 정답으로 인정(Lichess 방식)
    if (uci !== expected && !(isLast && c.isCheckmate())) {
      setMistakes((m) => m + 1);
      setStatus('wrong');
      return false;
    }
    const afterMine = c.fen();
    setFen(afterMine);
    setLastMove(uci);
    setHint(0);
    if (step + 1 >= puzzle.moves.length) {
      finish(mistakes === 0 && hint === 0);
      return true;
    }
    setStatus('playing');
    const reply = puzzle.moves[step + 1];
    const t = token.current;
    setTimeout(() => {
      if (t !== token.current) return;
      setFen(applyUci(afterMine, reply));
      setLastMove(reply);
      if (step + 2 >= puzzle.moves.length) finish(mistakes === 0 && hint === 0);
      else setStep(step + 2);
    }, 450);
    return true;
  };

  const showSolution = () => {
    const t = ++token.current;
    setStatus('shown');
    let f = fen;
    puzzle.moves.slice(step).forEach((m, i) => {
      setTimeout(() => {
        if (t !== token.current) return;
        f = applyUci(f, m);
        setFen(f);
        setLastMove(m);
      }, 600 * (i + 1));
    });
  };

  const go = (d: number) => setIndex((i) => Math.min(puzzles.length - 1, Math.max(0, i + d)));

  const expected = puzzle?.moves[step];
  const arrows = status !== 'shown' && hint >= 2 && expected ? [uciToArrow(expected, ARROW.hint)] : [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.slice(0, 2)] = HL.from;
    squareStyles[lastMove.slice(2, 4)] = HL.to;
  }
  if (hint >= 1 && expected && status !== 'shown') squareStyles[expected.slice(0, 2)] = HL.hint;

  useMoveSound(fen);
  useEffect(() => {
    if (status === 'wrong') play('wrong');
    if (status === 'solved') setTimeout(() => play('correct'), 180);
  }, [status, mistakes]);
  const promo = usePromotion(fen, onDrop);
  const click = useClickMove({ fen, side: myColor, enabled: status === 'playing' || status === 'wrong', onMove: promo.tryMove });
  const decor = boardDecor(fen, null, { ...squareStyles, ...click.styles });

  const progress = getProgress();
  const solvedCount = puzzles.filter((p) => progress[p.id]?.solved).length;
  void progressTick;

  if (!puzzle) return <p className="muted">이 조건에 맞는 퍼즐이 없습니다.</p>;

  const done = status === 'solved' || status === 'shown';
  const side = myColor === 'w' ? '백' : '흑';
  // 주제 태그는 답의 단서가 되므로 풀고 난 뒤(또는 힌트를 쓴 뒤)에만 보여 준다.
  const themes = puzzle.themes.filter((t) => TOPIC_KO[t]);
  const showThemes = done || hint >= 1;
  const solution = done
    ? puzzle.moves.slice(1).map((m, i, arr) => {
        let f = applyUci(puzzle.fen, puzzle.moves[0]);
        for (const prev of arr.slice(0, i)) f = applyUci(f, prev);
        return uciToSan(f, m);
      }).join('  ')
    : '';

  const prompt =
    status === 'loading' ? (
      <Prompt side={myColor === 'w' ? 'b' : 'w'} title="상대가 수를 둡니다" sub="잠시만요…" />
    ) : status === 'playing' ? (
      <Prompt side={myColor} title={step > 1 ? '좋아요, 계속하세요' : `${side} 차례예요`} sub={`${side}의 가장 좋은 수를 찾아보세요.`} />
    ) : status === 'wrong' ? (
      <Prompt side={myColor} tone="bad" title="그 수는 아니에요" sub="다시 생각해 보거나 힌트를 써 보세요." />
    ) : status === 'solved' ? (
      <Prompt
        tone="good"
        title={mistakes === 0 && hint === 0 ? '정답! 한 번에 풀었어요' : '정답이에요'}
        sub={`푼 문제 ${solvedCount} / ${puzzles.length}`}
        end={index < puzzles.length - 1 && <button className="primary" onClick={() => go(1)}>다음 문제</button>}
      />
    ) : (
      <Prompt title="정답 수순을 보여 드렸어요" sub="처음부터 다시 풀어 볼 수 있어요." end={index < puzzles.length - 1 && <button className="primary" onClick={() => go(1)}>다음 문제</button>} />
    );

  return (
    <div>
      <div className="page-head">
        <BackButton label={backLabel} onClick={onBack} />
        <h2>{title}</h2>
        <p className="muted">{subtitle} · {index + 1}번째 문제 / {puzzles.length} · 난이도 {puzzle.rating}</p>
      </div>
      <div className="stage">
        <div className="board-col">
          <div className="board-wrap">
            <div className="board">
              <Chessboard
                options={{
                  ...boardTheme,
                  id: 'puzzle',
                  position: fen,
                  boardOrientation: myColor === 'w' ? 'white' : 'black',
                  arrows,
                  squareStyles: decor.squareStyles,
                  squareRenderer: decor.squareRenderer,
                  onSquareClick: click.onSquareClick,
                  onPieceDrag: click.clear,
                  allowDragging: status === 'playing' || status === 'wrong',
                  canDragPiece: ({ piece }) => piece.pieceType[0] === myColor,
                  onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? promo.tryMove(sourceSquare, targetSquare) : false),
                }}
              />
              {promo.picker}
            </div>
          </div>
          {prompt}
          <div className="controls">
            <button onClick={() => setHint(Math.min(2, hint + 1))} disabled={status !== 'playing' && status !== 'wrong' || hint >= 2}>
              <Icon.bulb />{hint === 0 ? '힌트' : hint === 1 ? '힌트 더 보기' : '힌트 다 씀'}
            </button>
            <button onClick={showSolution} disabled={done || status === 'loading'}>
              <Icon.eye />정답 보기
            </button>
            <button onClick={() => start(puzzle)} aria-label="처음부터">
              <Icon.retry />다시
            </button>
          </div>
        </div>

        <aside className="side">
          <section className="card">
            <div className="card-head">
              <h3>문제 {index + 1}</h3>
              <span className="muted small">푼 문제 {solvedCount} / {puzzles.length}</span>
            </div>
            {hint === 1 && status !== 'shown' && <p className="muted">초록색 칸의 기물을 움직여 보세요.</p>}
            {hint === 2 && status !== 'shown' && <p className="muted">초록 화살표가 정답 수예요.</p>}
            {showThemes && themes.length > 0 && (
              <div className="chips wrap" style={{ marginTop: 8 }}>
                {themes.map((t) => <span key={t} className="tag">{TOPIC_KO[t].label}</span>)}
              </div>
            )}
            {done && <p className="pgn" style={{ marginTop: 10 }}>정답 수순 {solution}</p>}
            {!showThemes && <p className="muted">주제 태그는 풀고 나면 보여요.</p>}
            <div className="row grow" style={{ marginTop: 14 }}>
              <button onClick={() => go(-1)} disabled={index === 0}>이전 문제</button>
              <button className="tinted" onClick={() => go(1)} disabled={index === puzzles.length - 1}>다음 문제</button>
            </div>
          </section>
          {tip && (
            <section className="card">
              <h3>이 주제의 요령</h3>
              <p className="desc" style={{ marginTop: 0 }}>{tip}</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
