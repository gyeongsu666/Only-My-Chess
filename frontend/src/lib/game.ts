// 대국 기록과 분석 결과를 합쳐 수마다 등급을 계산한다.
import { Chess } from 'chess.js';
import type { Analysis } from './engine';
import { gradeMove, lineToWin, moveAccuracy, type Grade } from './grading';

export const START_FEN = new Chess().fen();

export type Ply = {
  san: string;
  uci: string;
  color: 'w' | 'b';
  fenBefore: string;
  fenAfter: string;
};

export type GradedPly = Ply & {
  winBefore: number | null; // 둔 사람 기준 승률(수 두기 전)
  winAfter: number | null; // 둔 사람 기준 승률(수 둔 뒤)
  grade: Grade | null;
  bestUci: string | null;
};

/** 국면의 "둘 차례 기준" 승률. 끝난 국면은 규칙으로, 그 외는 엔진 분석으로. */
export function positionWin(fen: string, analyses: Record<string, Analysis>): number | null {
  const c = new Chess(fen);
  if (c.isCheckmate()) return 0;
  if (c.isDraw() || c.isStalemate()) return 50;
  const a = analyses[fen];
  if (!a) return null;
  return lineToWin(a.lines[0]);
}

/** 백 기준 승률(평가 막대용). */
export function whiteWin(fen: string, analyses: Record<string, Analysis>): number | null {
  const w = positionWin(fen, analyses);
  if (w === null) return null;
  return fen.split(' ')[1] === 'w' ? w : 100 - w;
}

export function gradePlies(plies: Ply[], analyses: Record<string, Analysis>): GradedPly[] {
  return plies.map((p) => {
    const before = positionWin(p.fenBefore, analyses);
    const afterOpp = positionWin(p.fenAfter, analyses);
    const after = afterOpp === null ? null : 100 - afterOpp;
    const bestUci = analyses[p.fenBefore]?.bestmove ?? null;
    let grade: Grade | null = null;
    if (before !== null && after !== null) {
      grade = gradeMove(before - after, bestUci === p.uci);
    }
    return { ...p, winBefore: before, winAfter: after, grade, bestUci };
  });
}

export function summarize(graded: GradedPly[], color: 'w' | 'b') {
  const mine = graded.filter((g) => g.color === color && g.grade !== null);
  const losses = mine.map((g) => Math.max(0, (g.winBefore ?? 0) - (g.winAfter ?? 0)));
  const accuracy = losses.length ? losses.reduce((s, l) => s + moveAccuracy(l), 0) / losses.length : null;
  const count = (gr: Grade) => mine.filter((g) => g.grade === gr).length;
  return {
    accuracy,
    inaccuracy: count('inaccuracy'),
    mistake: count('mistake'),
    blunder: count('blunder'),
  };
}

/** 기록을 처음부터 다시 두어 Chess 객체를 만든다(3회 반복 판정에 이력이 필요). */
export function replay(plies: Ply[], startFen = START_FEN): Chess {
  const c = new Chess(startFen);
  for (const p of plies) c.move({ from: p.uci.slice(0, 2), to: p.uci.slice(2, 4), promotion: p.uci[4] });
  return c;
}

/** 대국 결과 문자열. */
export function resultOf(c: Chess): { over: boolean; result: string; reason: string } {
  if (c.isCheckmate()) return { over: true, result: c.turn() === 'w' ? '0-1' : '1-0', reason: '체크메이트' };
  if (c.isStalemate()) return { over: true, result: '1/2-1/2', reason: '스테일메이트' };
  if (c.isInsufficientMaterial()) return { over: true, result: '1/2-1/2', reason: '기물 부족' };
  if (c.isThreefoldRepetition()) return { over: true, result: '1/2-1/2', reason: '3회 반복' };
  if (c.isDraw()) return { over: true, result: '1/2-1/2', reason: '50수 규칙' };
  return { over: false, result: '*', reason: '' };
}

export function uciToArrow(uci: string, color: string) {
  return { startSquare: uci.slice(0, 2), endSquare: uci.slice(2, 4), color };
}

/** UCI 수를 현재 국면 기준 SAN으로. */
export function uciToSan(fen: string, uci: string): string {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
    return m.san;
  } catch {
    return uci;
  }
}
