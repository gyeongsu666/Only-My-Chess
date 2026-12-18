// 엔진 점수 → 승률, 승률 하락폭 → 수 등급. 기준은 Lichess 방식을 따른다.
import type { EngineLine } from './engine';

export type Grade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

// color = 배경색(애플 시스템 색 계열), ink = 그 위 글자색
export const GRADE_INFO: Record<Grade, { label: string; color: string; ink: string; symbol: string }> = {
  best: { label: '최선의 수', color: '#34c759', ink: '#ffffff', symbol: '★' },
  good: { label: '좋은 수', color: '#8bc34a', ink: '#ffffff', symbol: '✓' },
  inaccuracy: { label: '부정확한 수', color: '#ffcc00', ink: '#3d2f00', symbol: '?!' },
  mistake: { label: '실수', color: '#ff9500', ink: '#ffffff', symbol: '?' },
  blunder: { label: '블런더', color: '#ff3b30', ink: '#ffffff', symbol: '??' },
};

/** 센티폰 → 승률(0~100). 둘 차례 기준. */
export function cpToWin(cp: number) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** 엔진 1순위 줄 → 둘 차례 기준 승률. */
export function lineToWin(line: EngineLine | undefined): number {
  if (!line) return 50;
  if (line.mate !== null) return line.mate > 0 ? 100 : 0;
  return cpToWin(line.cp ?? 0);
}

/** 승률 하락폭(둔 사람 기준, %p) → 등급. */
export function gradeMove(loss: number, isBest: boolean): Grade {
  if (isBest || loss < 2) return 'best';
  if (loss < 10) return 'good';
  if (loss < 20) return 'inaccuracy';
  if (loss < 30) return 'mistake';
  return 'blunder';
}

/** 수 하나의 정확도(0~100). Lichess 공식. */
export function moveAccuracy(loss: number) {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, loss)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

/** 엔진 줄을 사람이 읽는 점수 문자열로(백 기준). */
export function formatScore(line: EngineLine | undefined, whiteToMove: boolean) {
  if (!line) return '-';
  const sign = whiteToMove ? 1 : -1;
  if (line.mate !== null) {
    const m = line.mate * sign;
    return m > 0 ? `#${m}` : `#-${Math.abs(m)}`;
  }
  const cp = (line.cp ?? 0) * sign;
  return (cp >= 0 ? '+' : '') + (cp / 100).toFixed(1);
}
