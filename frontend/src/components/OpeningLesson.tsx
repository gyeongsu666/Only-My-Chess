// F1: 오프닝 하나 배우기 — 수순 보기 → 따라 두기 퀴즈 → 관련 퍼즐
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import type { CuratedOpening } from '../lib/puzzles';
import { PuzzleRunner } from './PuzzleRunner';
import { START_FEN, uciToArrow } from '../lib/game';
import { getEngine } from '../lib/engine';
import { formatScore } from '../lib/grading';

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
      return false;
    }
    setQWrongAt(null);
    setQPos(qPos + 1);
    return true;
  };

  if (mode === 'puzzles') {
    return (
      <PuzzleRunner
        puzzles={opening.puzzles}
        title={`${opening.ko} · 관련 퍼즐`}
        tip="이 오프닝에서 실제로 나온 국면의 전술 문제입니다."
        onBack={() => setMode('watch')}
      />
    );
  }

  const isQuiz = mode === 'quiz';
  const shownPos = isQuiz ? qPos : pos;
  const lastUci = shownPos > 0 ? opening.uci[shownPos - 1] : null;
  const squareStyles: Record<string, React.CSSProperties> = lastUci
    ? { [lastUci.slice(0, 2)]: { background: 'rgba(255,215,0,0.35)' }, [lastUci.slice(2, 4)]: { background: 'rgba(255,215,0,0.45)' } }
    : {};
  const arrows = isQuiz && qWrongAt === qPos && qPos < n ? [uciToArrow(opening.uci[qPos], 'rgba(46,158,79,0.8)')] : [];
  const quizDone = isQuiz && qPos >= n;

  return (
    <div className="play">
      <div className="board">
        <Chessboard
          options={{
            id: 'opening',
            position: fens[shownPos] ?? START_FEN,
            boardOrientation: mySide === 'w' ? 'white' : 'black',
            squareStyles,
            arrows,
            allowDragging: isQuiz && !quizDone && sideOf(qPos) === mySide,
            canDragPiece: ({ piece }) => piece.pieceType[0] === mySide,
            onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? onQuizDrop(sourceSquare, targetSquare) : false),
          }}
        />
      </div>
      <aside className="side">
        <section className="card">
          <button className="link" onClick={onBack}>← 오프닝 목록</button>
          <p className="eco" style={{ marginTop: 8 }}>{opening.eco} · {mySide === 'w' ? '백' : '흑'}으로 배우기</p>
          <h3>{opening.ko}</h3>
          <p className="muted en">{opening.name}</p>
          <p className="desc">{opening.desc}</p>
          {finalEval && <p className="muted">수순 끝 국면 평가(Stockfish): {finalEval}</p>}
        </section>

        <section className="card">
          <div className="tabs">
            <button className={mode === 'watch' ? 'on' : ''} onClick={() => setMode('watch')}>① 수순 보기</button>
            <button className={isQuiz ? 'on' : ''} onClick={startQuiz}>② 따라 두기</button>
            <button onClick={() => setMode('puzzles')} disabled={!opening.puzzles.length}>
              ③ 관련 퍼즐({opening.puzzles.length})
            </button>
          </div>

          <div className="line">
            {sans.map((s, i) => (
              <span
                key={i}
                className={`ply ${i + 1 === shownPos ? 'active' : ''} ${isQuiz && i >= qPos ? 'hidden' : ''}`}
                onClick={() => !isQuiz && setPos(i + 1)}
              >
                {i % 2 === 0 && <span className="no">{i / 2 + 1}.</span>}
                {isQuiz && i >= qPos ? '?' : s}
              </span>
            ))}
          </div>

          {mode === 'watch' && (
            <div className="row">
              <button onClick={() => setPos(0)}>⏮</button>
              <button onClick={() => setPos(Math.max(0, pos - 1))}>◀ 이전</button>
              <button onClick={() => setPos(Math.min(n, pos + 1))}>다음 ▶</button>
              <button onClick={() => setPos(n)}>⏭</button>
            </div>
          )}

          {isQuiz && !quizDone && (
            <p className={qWrongAt === qPos ? 'warn' : 'muted'}>
              {qWrongAt === qPos
                ? '이 오프닝의 수가 아닙니다. 초록 화살표를 따라 두어 보세요.'
                : sideOf(qPos) === mySide
                  ? `${Math.floor(qPos / 2) + 1}수째, 이 오프닝의 다음 수를 두세요.`
                  : '상대가 둡니다…'}
            </p>
          )}
          {quizDone && (
            <div>
              <p><b>🎉 완성!</b> 틀린 횟수 {qMistakes}번{qMistakes === 0 ? ' — 완벽해요.' : ''}</p>
              <div className="row">
                <button onClick={startQuiz}>다시 따라 두기</button>
                <button className="primary" onClick={() => setMode('puzzles')}>관련 퍼즐 풀기 →</button>
              </div>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
