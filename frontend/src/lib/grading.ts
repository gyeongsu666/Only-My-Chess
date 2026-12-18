// 엔진 점수 → 승률, 승률 하락폭 → 수 등급. 기준은 Lichess 방식을 따른다.
import type { EngineLine } from './engine';

// chess.com식 10단계 수 평가. 승률 손실 기준은 chess.com이 밝힌 기대 점수 구간(0.02·0.05·0.10·0.20)을 %p로 옮긴 것.
// 탁월한 수·훌륭한 수·놓친 기회는 chess.com이 공식을 공개하지 않아 아래 규칙으로 근사한다.
export type Grade =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

// color = 배지 배경색, ink = 배지 글자색
export const GRADE_INFO: Record<Grade, { label: string; color: string; ink: string; symbol: string; nag: string }> = {
  brilliant: { label: '탁월한 수', color: '#1fae8b', ink: '#ffffff', symbol: '!!', nag: '!!' },
  great: { label: '훌륭한 수', color: '#3b82c4', ink: '#ffffff', symbol: '!', nag: '!' },
  best: { label: '최선의 수', color: '#34c759', ink: '#ffffff', symbol: '★', nag: '' },
  excellent: { label: '아주 좋은 수', color: '#6cc24a', ink: '#ffffff', symbol: '✓✓', nag: '' },
  good: { label: '좋은 수', color: '#93b77a', ink: '#ffffff', symbol: '✓', nag: '' },
  book: { label: '정석', color: '#a38a6d', ink: '#ffffff', symbol: '≡', nag: '' },
  inaccuracy: { label: '부정확한 수', color: '#f2b705', ink: '#3d2f00', symbol: '?!', nag: '?!' },
  mistake: { label: '실수', color: '#ff9500', ink: '#ffffff', symbol: '?', nag: '?' },
  miss: { label: '놓친 기회', color: '#e0567a', ink: '#ffffff', symbol: '✕', nag: '?' },
  blunder: { label: '블런더', color: '#e5484d', ink: '#ffffff', symbol: '??', nag: '??' },
};

/** 표시 순서(좋은 수 → 나쁜 수). */
export const GRADE_ORDER: Grade[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

export type GradeInput = {
  loss: number; // 둔 사람 기준 승률 하락(%p)
  winBefore: number; // 둔 사람 기준 승률(두기 전)
  winAfter: number; // 둔 사람 기준 승률(둔 뒤)
  isBest: boolean; // 엔진 1순위와 같은 수
  isBook: boolean; // 오프닝 데이터에 있는 수순
  sacrifice: boolean; // 상대의 최선 응수 뒤 기물 점수가 2점 이상 줄어듦
  onlyMove: boolean; // 1순위와 2순위 수의 승률 차이가 10%p 이상
  oppLoss: number | null; // 바로 앞 상대 수의 승률 손실(상대 기준, %p)
};

/** 수 하나의 등급. */
export function classify(m: GradeInput): Grade {
  if (m.isBook) return 'book';
  const loss = Math.max(0, m.loss);
  if (m.isBest || loss < 2) {
    if (m.sacrifice && m.winAfter >= 50 && m.winBefore < 97) return 'brilliant';
    if (m.onlyMove && m.winBefore < 97) return 'great';
    return m.isBest ? 'best' : 'excellent';
  }
  if (loss < 5) return 'good';
  if (loss < 10) return 'inaccuracy';
  // 상대가 실수(10%p 이상)를 했는데 그 이득을 날렸고, 아직 지는 국면은 아니면 "놓친 기회"
  if (m.oppLoss !== null && m.oppLoss >= 10 && m.winAfter >= 40) return 'miss';
  if (loss < 20) return 'mistake';
  return 'blunder';
}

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
