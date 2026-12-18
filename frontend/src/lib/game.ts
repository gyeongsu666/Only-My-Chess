// 대국 기록과 분석 결과를 합쳐 수마다 등급을 계산한다.
import { Chess } from 'chess.js';
import type { Analysis } from './engine';
import { classify, lineToWin, moveAccuracy, type Grade } from './grading';
import { inBook, type Opening } from './book';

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

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** color 쪽에서 본 기물 점수 차(내 기물 − 상대 기물). */
function balance(fen: string, color: 'w' | 'b'): number {
  let s = 0;
  for (const ch of fen.split(' ')[0]) {
    const v = VALUE[ch.toLowerCase()];
    if (v === undefined) continue;
    const mine = (ch === ch.toUpperCase()) === (color === 'w');
    s += mine ? v : -v;
  }
  return s;
}

/** 내 수 + 상대의 최선 응수 뒤에 기물 점수가 2점 이상 줄면 희생으로 본다. */
function isSacrifice(p: Ply, analyses: Record<string, Analysis>): boolean {
  const reply = analyses[p.fenAfter]?.lines[0]?.pv[0];
  if (!reply) return false;
  try {
    const c = new Chess(p.fenAfter);
    c.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
    return balance(p.fenBefore, p.color) - balance(c.fen(), p.color) >= 2;
  } catch {
    return false;
  }
}

/** 1순위와 2순위 수의 승률 차이가 10%p 이상이면 "유일하게 좋은 수"가 있는 국면. */
function hasOnlyMove(fen: string, analyses: Record<string, Analysis>): boolean {
  const lines = analyses[fen]?.lines;
  if (!lines || lines.length < 2) return false;
  return lineToWin(lines[0]) - lineToWin(lines[1]) >= 10;
}

const lossOf = (g: { winBefore: number | null; winAfter: number | null }) =>
  g.winBefore === null || g.winAfter === null ? null : g.winBefore - g.winAfter;

/** 수마다 승률과 등급(chess.com식 10단계)을 계산한다. openings가 있으면 정석도 가린다. */
export function gradePlies(plies: Ply[], analyses: Record<string, Analysis>, openings: Opening[] | null = null): GradedPly[] {
  const out: GradedPly[] = [];
  plies.forEach((p, i) => {
    const before = positionWin(p.fenBefore, analyses);
    const afterOpp = positionWin(p.fenAfter, analyses);
    const after = afterOpp === null ? null : 100 - afterOpp;
    const bestUci = analyses[p.fenBefore]?.bestmove ?? null;
    let grade: Grade | null = null;
    if (before !== null && after !== null) {
      grade = classify({
        loss: before - after,
        winBefore: before,
        winAfter: after,
        isBest: bestUci === p.uci,
        isBook: !!openings && inBook(openings, plies.slice(0, i + 1).map((q) => q.uci)),
        sacrifice: isSacrifice(p, analyses),
        onlyMove: hasOnlyMove(p.fenBefore, analyses),
        oppLoss: i > 0 ? lossOf(out[i - 1]) : null,
      });
    }
    out.push({ ...p, winBefore: before, winAfter: after, grade, bestUci });
  });
  return out;
}

/**
 * 저장된 대국의 등급을 지금 기준으로 다시 매긴다(엔진 분석 없이 저장된 승률만으로).
 * 탁월한 수·훌륭한 수는 분석 줄이 있어야 판단할 수 있어 저장된 값을 그대로 둔다.
 */
export function regrade(moves: GradedPly[], openings: Opening[] | null): GradedPly[] {
  const out: GradedPly[] = [];
  moves.forEach((m, i) => {
    let grade = m.grade;
    if (grade !== 'brilliant' && grade !== 'great' && m.winBefore !== null && m.winAfter !== null) {
      grade = classify({
        loss: m.winBefore - m.winAfter,
        winBefore: m.winBefore,
        winAfter: m.winAfter,
        isBest: m.bestUci === m.uci,
        isBook: !!openings && inBook(openings, moves.slice(0, i + 1).map((q) => q.uci)),
        sacrifice: false,
        onlyMove: false,
        oppLoss: i > 0 ? lossOf(out[i - 1]) : null,
      });
    }
    out.push({ ...m, grade });
  });
  return out;
}

export type Summary = { accuracy: number | null; inaccuracy: number; mistake: number; miss: number; blunder: number };

export function summarize(graded: GradedPly[], color: 'w' | 'b'): Summary {
  const mine = graded.filter((g) => g.color === color && g.grade !== null);
  const losses = mine.map((g) => Math.max(0, (g.winBefore ?? 0) - (g.winAfter ?? 0)));
  const accuracy = losses.length ? losses.reduce((s, l) => s + moveAccuracy(l), 0) / losses.length : null;
  const count = (gr: Grade) => mine.filter((g) => g.grade === gr).length;
  return {
    accuracy,
    inaccuracy: count('inaccuracy'),
    mistake: count('mistake'),
    miss: count('miss'),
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
