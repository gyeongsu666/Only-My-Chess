// 퍼즐 풀이 화면(F1 오프닝 관련 퍼즐, F2 단계별 퍼즐 공용).
// Lichess 퍼즐 형식: moves[0]은 상대의 마지막 수(자동으로 둔다), 그다음부터 내 수와 상대 응수가 번갈아 나온다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { recordResult, getProgress, TOPIC_KO, type Puzzle } from '../lib/puzzles';
import { uciToArrow, uciToSan } from '../lib/game';

type Status = 'loading' | 'playing' | 'wrong' | 'solved' | 'shown';

type Props = {
  puzzles: Puzzle[];
  title: string;
  tip?: string;
  onBack: () => void;
};

function applyUci(fen: string, uci: string): string {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
}

export function PuzzleRunner({ puzzles, title, tip, onBack }: Props) {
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

  const onDrop = (from: string, to: string): boolean => {
    if (status !== 'playing' && status !== 'wrong') return false;
    const expected = puzzle.moves[step];
    const c = new Chess(fen);
    let move;
    try {
      move = c.move({ from, to, promotion: expected.slice(0, 4) === from + to ? expected[4] ?? 'q' : 'q' });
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
  const arrows = status !== 'shown' && hint >= 2 && expected ? [uciToArrow(expected, 'rgba(46,158,79,0.8)')] : [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.slice(0, 2)] = { background: 'rgba(255,215,0,0.35)' };
    squareStyles[lastMove.slice(2, 4)] = { background: 'rgba(255,215,0,0.45)' };
  }
  if (hint >= 1 && expected && status !== 'shown') {
    squareStyles[expected.slice(0, 2)] = { background: 'rgba(46,158,79,0.55)' };
  }

  const progress = getProgress();
  const solvedCount = puzzles.filter((p) => progress[p.id]?.solved).length;
  void progressTick;

  if (!puzzle) return <p className="muted">이 조건에 맞는 퍼즐이 없습니다.</p>;

  return (
    <div className="play">
      <div className="board">
        <Chessboard
          options={{
            id: 'puzzle',
            position: fen,
            boardOrientation: myColor === 'w' ? 'white' : 'black',
            arrows,
            squareStyles,
            allowDragging: status === 'playing' || status === 'wrong',
            canDragPiece: ({ piece }) => piece.pieceType[0] === myColor,
            onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? onDrop(sourceSquare, targetSquare) : false),
          }}
        />
      </div>
      <aside className="side">
        <section className="card">
          <button className="link" onClick={onBack}>← 목록으로</button>
          <h3 style={{ marginTop: 8 }}>{title}</h3>
          {tip && <p className="muted">{tip}</p>}
          <p className="muted">
            {index + 1} / {puzzles.length}번 · 난이도 {puzzle.rating} · 푼 문제 {solvedCount}개
          </p>
          <div className="chips">
            {puzzle.themes.filter((t) => TOPIC_KO[t]).map((t) => (
              <span key={t} className="chip small">{TOPIC_KO[t].label}</span>
            ))}
          </div>
        </section>

        <section className={`card status-${status}`}>
          {status === 'loading' && <span>상대가 수를 둡니다…</span>}
          {status === 'playing' && (
            <span>
              <b>{myColor === 'w' ? '백' : '흑'}</b> 차례입니다. 가장 좋은 수를 찾아보세요.
              {step > 1 && ' 좋아요, 계속하세요!'}
            </span>
          )}
          {status === 'wrong' && <span>그 수는 아닙니다. 다시 생각해 보세요. (힌트를 써도 좋아요)</span>}
          {status === 'solved' && (
            <span>🎉 정답입니다!{mistakes === 0 && hint === 0 ? ' 한 번에 풀었어요.' : ''}</span>
          )}
          {status === 'shown' && <span>정답 수순을 보여 드렸습니다.</span>}
        </section>

        <section className="card">
          <div className="row">
            <button onClick={() => setHint(Math.min(2, hint + 1))} disabled={status !== 'playing' && status !== 'wrong'}>
              {hint === 0 ? '힌트 1: 움직일 기물' : hint === 1 ? '힌트 2: 정답 화살표' : '힌트 모두 사용'}
            </button>
            <button onClick={showSolution} disabled={status === 'solved' || status === 'shown' || status === 'loading'}>
              정답 보기
            </button>
            <button onClick={() => start(puzzle)}>처음부터</button>
          </div>
          {(status === 'solved' || status === 'shown') && (
            <p className="muted" style={{ marginTop: 8 }}>
              정답 수순: {puzzle.moves.slice(1).map((m, i, arr) => {
                let f = applyUci(puzzle.fen, puzzle.moves[0]);
                for (const prev of arr.slice(0, i)) f = applyUci(f, prev);
                return uciToSan(f, m);
              }).join(' ')}
            </p>
          )}
          <div className="row">
            <button onClick={() => go(-1)} disabled={index === 0}>← 이전 문제</button>
            <button className="primary" onClick={() => go(1)} disabled={index === puzzles.length - 1}>
              다음 문제 →
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}
