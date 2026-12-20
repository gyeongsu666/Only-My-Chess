// F1: 오프닝 하나 배우기 — 수순 보기 → 따라 두기 퀴즈 → 관련 퍼즐
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import type { CuratedOpening } from '../lib/puzzles';
import { PuzzleRunner } from './PuzzleRunner';
import { START_FEN, uciToArrow } from '../lib/game';
import { getEngine } from '../lib/engine';
import { formatScore } from '../lib/grading';
import { ARROW, BackButton, HL, Icon, Prompt, boardTheme } from './ui';
import { useClickMove } from './useClickMove';
import { play, useMoveSound } from '../lib/sound';

type Mode = 'watch' | 'quiz' | 'puzzles';

/** 수순의 각 단계 국면(0 = 시작)과 SAN. */
function buildLine(uci: string[]) {
  const c = new Chess();
  const fens = [c.fen()];
  const sans: string[] = [];
  for (const m of uci) {
    sans.push(c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san);
    fens.push(c.fen());
  }
  return { fens, sans };
}

export function OpeningLesson({ opening, onBack }: { opening: CuratedOpening; onBack: () => void }) {
  const [mode, setMode] = useState<Mode>('watch');
  const { fens, sans } = useMemo(() => buildLine(opening.uci), [opening]);
  const [pos, setPos] = useState(0);
  const [finalEval, setFinalEval] = useState<string | null>(null);

  // 퀴즈 상태
  const [qPos, setQPos] = useState(0);
  const [qMistakes, setQMistakes] = useState(0);
  const [qWrongAt, setQWrongAt] = useState<number | null>(null);
  const timer = useRef<number | null>(null);
  const mySide = opening.side;
  const n = opening.uci.length;
  const sideOf = (ply: number) => (ply % 2 === 0 ? 'w' : 'b');

  useEffect(() => {
    getEngine()
      .analyze(fens[n], 14, 1)
      .then((a) => setFinalEval(formatScore(a.lines[0], fens[n].split(' ')[1] === 'w')));
  }, [fens, n]);

  // 키보드 ←·→ 로 수순 이동
  useEffect(() => {
    if (mode !== 'watch') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 1));
      if (e.key === 'ArrowRight') setPos((p) => Math.min(n, p + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, n]);

  // 퀴즈: 상대 차례면 자동으로 둔다.
  useEffect(() => {
    if (mode !== 'quiz' || qPos >= n || sideOf(qPos) === mySide) return;
    timer.current = window.setTimeout(() => setQPos((p) => p + 1), 500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [mode, qPos, n, mySide]);

  const startQuiz = () => {
    setMode('quiz');
    setQPos(0);
    setQMistakes(0);
    setQWrongAt(null);
  };

  const onQuizDrop = (from: string, to: string): boolean => {
    if (qPos >= n || sideOf(qPos) !== mySide) return false;
    const expected = opening.uci[qPos];
    const c = new Chess(fens[qPos]);
    try {
      c.move({ from, to, promotion: 'q' });
    } catch {
      return false;
    }
    if (from + to !== expected.slice(0, 4)) {
      setQMistakes((m) => m + 1);
      setQWrongAt(qPos);
      play('wrong');
      return false;
    }
    setQWrongAt(null);
    setQPos(qPos + 1);
    if (qPos + 1 >= n) setTimeout(() => play('correct'), 180);
    return true;
  };

  const click = useClickMove({
    fen: fens[qPos] ?? START_FEN,
    side: mySide,
    enabled: mode === 'quiz' && qPos < n && sideOf(qPos) === mySide,
    onMove: onQuizDrop,
  });

  useMoveSound(mode === 'puzzles' ? '' : fens[mode === 'quiz' ? qPos : pos] ?? '');

  if (mode === 'puzzles') {
    return (
      <PuzzleRunner
        puzzles={opening.puzzles}
        backLabel={opening.ko}
        title={`${opening.ko} 퍼즐`}
        subtitle="이 오프닝에서 실제로 나온 국면"
        tip="이 오프닝에서 자주 나오는 전술입니다. 수순에서 배운 기물 배치를 떠올려 보세요."
        onBack={() => setMode('watch')}
      />
    );
  }

  const isQuiz = mode === 'quiz';
  const shownPos = isQuiz ? qPos : pos;
  const lastUci = shownPos > 0 ? opening.uci[shownPos - 1] : null;
  const squareStyles: Record<string, React.CSSProperties> = lastUci ? { [lastUci.slice(0, 2)]: HL.from, [lastUci.slice(2, 4)]: HL.to } : {};
  const arrows = isQuiz && qWrongAt === qPos && qPos < n ? [uciToArrow(opening.uci[qPos], ARROW.hint)] : [];
  const quizDone = isQuiz && qPos >= n;
  const sideKo = mySide === 'w' ? '백' : '흑';

  const prompt = !isQuiz ? (
    <Prompt
      title={pos === 0 ? '시작 국면' : `${Math.floor((pos - 1) / 2) + 1}${pos % 2 === 1 ? '.' : '...'} ${sans[pos - 1]}`}
      sub={`${pos} / ${n}수 · 화살표 키로도 넘길 수 있어요`}
    />
  ) : quizDone ? (
    <Prompt
      tone="good"
      title={qMistakes === 0 ? '완벽해요! 수순을 다 외웠어요' : '완성했어요'}
      sub={`틀린 횟수 ${qMistakes}번`}
      end={opening.puzzles.length > 0 && <button className="primary" onClick={() => setMode('puzzles')}>퍼즐 풀기</button>}
    />
  ) : qWrongAt === qPos ? (
    <Prompt side={mySide} tone="bad" title="이 오프닝의 수가 아니에요" sub="초록 화살표를 따라 두어 보세요." />
  ) : sideOf(qPos) === mySide ? (
    <Prompt side={mySide} title={`${sideKo} 차례예요`} sub={`${Math.floor(qPos / 2) + 1}수째, 이 오프닝의 다음 수를 두세요.`} />
  ) : (
    <Prompt side={mySide === 'w' ? 'b' : 'w'} title="상대가 둡니다" sub="잠시만요…" />
  );

  return (
    <div>
      <div className="page-head">
        <BackButton label="오프닝" onClick={onBack} />
        <h2>{opening.ko}</h2>
        <p className="muted">{opening.eco} · {sideKo}으로 배우기 · {opening.name}</p>
      </div>
      <div className="stage">
        <div className="board-col">
          <div className="board-wrap">
            <div className="board">
              <Chessboard
                options={{
                  ...boardTheme,
                  id: 'opening',
                  position: fens[shownPos] ?? START_FEN,
                  boardOrientation: mySide === 'w' ? 'white' : 'black',
                  squareStyles: isQuiz ? { ...squareStyles, ...click.styles } : squareStyles,
                  onSquareClick: click.onSquareClick,
                  onPieceDrag: click.clear,
                  arrows,
                  allowDragging: isQuiz && !quizDone && sideOf(qPos) === mySide,
                  canDragPiece: ({ piece }) => piece.pieceType[0] === mySide,
                  onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? onQuizDrop(sourceSquare, targetSquare) : false),
                }}
              />
            </div>
          </div>
          {prompt}
          {mode === 'watch' ? (
            <div className="controls">
              <button onClick={() => setPos(0)} aria-label="처음"><Icon.first /></button>
              <button onClick={() => setPos(Math.max(0, pos - 1))} aria-label="이전 수"><Icon.prev /></button>
              <button onClick={() => setPos(Math.min(n, pos + 1))} aria-label="다음 수"><Icon.next /></button>
              <button onClick={() => setPos(n)} aria-label="끝"><Icon.last /></button>
            </div>
          ) : (
            <div className="controls">
              <button onClick={startQuiz}><Icon.retry />처음부터</button>
              <button onClick={() => setMode('watch')}><Icon.eye />수순 다시 보기</button>
            </div>
          )}
        </div>

        <aside className="side">
          <div className="segmented full" role="tablist">
            <button role="tab" aria-selected={mode === 'watch'} className={mode === 'watch' ? 'on' : ''} onClick={() => setMode('watch')}>수순 보기</button>
            <button role="tab" aria-selected={isQuiz} className={isQuiz ? 'on' : ''} onClick={startQuiz}>따라 두기</button>
            <button role="tab" onClick={() => setMode('puzzles')} disabled={!opening.puzzles.length}>퍼즐 {opening.puzzles.length}</button>
          </div>

          <section className="card">
            <h3>수순</h3>
            <div className="line">
              {sans.map((s, i) => {
                const hiddenMv = isQuiz && i >= qPos;
                return (
                  <button
                    key={i}
                    className={`ply ${i + 1 === shownPos ? 'active' : ''} ${hiddenMv ? 'hidden' : ''}`}
                    onClick={() => !isQuiz && setPos(i + 1)}
                    disabled={isQuiz}
                  >
                    {i % 2 === 0 && <span className="no">{i / 2 + 1}.</span>}
                    {hiddenMv ? '?' : s}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card">
            <h3>이 오프닝의 아이디어</h3>
            <p className="desc" style={{ marginTop: 0 }}>{opening.desc}</p>
            {finalEval && <p className="muted small" style={{ marginTop: 10 }}>수순이 끝난 국면의 평가(Stockfish): {finalEval}</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
