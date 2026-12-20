// 공용 UI 조각: 아이콘(SF Symbols 느낌의 선 아이콘), 뒤로 버튼, 판 아래 안내 띠, 판 색상.
import type { CSSProperties, ReactNode } from 'react';
import type { SquareRenderer } from 'react-chessboard';
import { Chess } from 'chess.js';
import { GRADE_INFO, type Grade } from '../lib/grading';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const Icon = {
  learn: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M2 6.5c3-1.5 6.5-1.5 10 1 3.5-2.5 7-2.5 10-1v12c-3-1.5-6.5-1.5-10 1-3.5-2.5-7-2.5-10-1z" /><path d="M12 7.5v12" /></svg>
  ),
  play: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M8 20h8M9 16.5h6l-1-5c1.6-.6 2.5-2 2.5-3.5C16.5 5.5 14.5 4 12 4S7.5 5.5 7.5 8c0 1.5.9 2.9 2.5 3.5z" /><path d="M7 20h10" /></svg>
  ),
  saved: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M6 3h12v18l-6-4-6 4z" /></svg>
  ),
  bolt: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>
  ),
  swords: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5 14 2h3v3l-4.5 4.5M5 14l4 4M7 17l-3 3M3 19l2 2" /></svg>
  ),
  flag: () => (
    <svg viewBox="0 0 24 24" {...P}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
  ),
  back: () => (
    <svg viewBox="0 0 24 24" {...P} strokeWidth={2.4}><path d="m15 18-6-6 6-6" /></svg>
  ),
  chev: () => (
    <svg viewBox="0 0 24 24" {...P} strokeWidth={2.4} className="chev"><path d="m9 18 6-6-6-6" /></svg>
  ),
  first: () => (<svg viewBox="0 0 24 24" {...P}><path d="m17 18-6-6 6-6M7 6v12" /></svg>),
  prev: () => (<svg viewBox="0 0 24 24" {...P}><path d="m15 18-6-6 6-6" /></svg>),
  next: () => (<svg viewBox="0 0 24 24" {...P}><path d="m9 18 6-6-6-6" /></svg>),
  last: () => (<svg viewBox="0 0 24 24" {...P}><path d="m7 18 6-6-6-6M17 6v12" /></svg>),
  undo: () => (<svg viewBox="0 0 24 24" {...P}><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>),
  bulb: () => (<svg viewBox="0 0 24 24" {...P}><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z" /></svg>),
  eye: () => (<svg viewBox="0 0 24 24" {...P}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>),
  retry: () => (<svg viewBox="0 0 24 24" {...P}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>),
  person: () => (<svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>),
  sound: () => (<svg viewBox="0 0 24 24" {...P}><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>),
  mute: () => (<svg viewBox="0 0 24 24" {...P}><path d="M11 5 6 9H3v6h3l5 4z" /><path d="m16 9 6 6M22 9l-6 6" /></svg>),
  star: () => (<svg viewBox="0 0 24 24" {...P}><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" /></svg>),
};

export function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="plain back" onClick={onClick}>
      <Icon.back />
      {label}
    </button>
  );
}

/** 판 바로 아래에 두는 "지금 할 일" 안내. */
export function Prompt({
  side,
  title,
  sub,
  tone,
  end,
}: {
  side?: 'w' | 'b' | null;
  title: ReactNode;
  sub?: ReactNode;
  tone?: 'good' | 'bad';
  end?: ReactNode;
}) {
  return (
    <div className={`prompt ${tone ?? ''}`} role="status" aria-live="polite">
      {side && <span className={`piece ${side}`} aria-hidden>♚</span>}
      <div className="txt">
        <b>{title}</b>
        {sub && <span>{sub}</span>}
      </div>
      {end && <div className="end">{end}</div>}
    </div>
  );
}

/** 모든 판에 같은 색을 쓴다(차분한 슬레이트 블루). */
export const boardTheme: {
  lightSquareStyle: CSSProperties;
  darkSquareStyle: CSSProperties;
  lightSquareNotationStyle: CSSProperties;
  darkSquareNotationStyle: CSSProperties;
  alphaNotationStyle: CSSProperties;
  numericNotationStyle: CSSProperties;
  animationDurationInMs: number;
} = {
  lightSquareStyle: { backgroundColor: '#e3e8ee' },
  darkSquareStyle: { backgroundColor: '#7f97ab' },
  lightSquareNotationStyle: { color: '#7f97ab' },
  darkSquareNotationStyle: { color: '#e3e8ee' },
  alphaNotationStyle: { fontSize: '11px', fontWeight: 700, position: 'absolute', bottom: 2, right: 4, userSelect: 'none' },
  numericNotationStyle: { fontSize: '11px', fontWeight: 700, position: 'absolute', top: 2, left: 3, userSelect: 'none' },
  animationDurationInMs: 220,
};

/** 마지막 수 강조(노랑), 힌트(초록) 색. */
export const HL = {
  from: { background: 'rgba(255, 214, 10, 0.38)' },
  to: { background: 'rgba(255, 214, 10, 0.55)' },
  hint: { background: 'rgba(52, 199, 89, 0.55)' },
};
export const ARROW = {
  best: 'rgba(11, 122, 104, 0.9)',
  hint: 'rgba(52, 199, 89, 0.85)',
  human: 'rgba(255, 149, 0, 0.85)',
};

export type BoardBadge = { symbol: ReactNode; label: string; color: string; ink: string };

const Crown = () => (
  <svg viewBox="0 0 24 24" width="62%" height="62%" aria-hidden>
    <path fill="currentColor" d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8z" />
  </svg>
);

/** 체크메이트면 진 쪽 킹에 빨간 "#" 배지와 빨간 칸, 이긴 쪽 킹에 왕관 배지(chess.com 방식). */
function mateMarks(fen: string) {
  const badges: Record<string, BoardBadge> = {};
  const styles: Record<string, CSSProperties> = {};
  const c = new Chess(fen);
  if (!c.isCheckmate()) return { badges, styles };
  const loser = c.turn();
  for (const row of c.board()) {
    for (const p of row) {
      if (!p || p.type !== 'k') continue;
      if (p.color === loser) {
        badges[p.square] = { symbol: '#', label: '체크메이트', color: '#e5484d', ink: '#ffffff' };
        styles[p.square] = { background: 'radial-gradient(circle, rgba(229, 72, 77, 0.95) 0%, rgba(229, 72, 77, 0.75) 45%, rgba(229, 72, 77, 0.25) 75%)' };
      } else {
        badges[p.square] = { symbol: <Crown />, label: '승리', color: '#f5b400', ink: '#3d2f00' };
      }
    }
  }
  return { badges, styles };
}

/**
 * 보드 꾸미기: 방금 둔 수의 도착 칸 오른쪽 위 등급 배지 + 체크메이트 표시.
 * react-chessboard는 squareRenderer가 칸 안쪽을 통째로 대신하므로 squareStyles도 여기서 다시 칠한다.
 */
export function boardDecor(
  fen: string,
  last: { square: string; grade: Grade } | null,
  baseStyles: Record<string, CSSProperties>,
): { squareStyles: Record<string, CSSProperties>; squareRenderer: SquareRenderer | undefined } {
  const mate = mateMarks(fen);
  const squareStyles = { ...baseStyles, ...mate.styles };
  const badges: Record<string, BoardBadge> = {};
  if (last) {
    const g = GRADE_INFO[last.grade];
    badges[last.square] = { symbol: g.symbol, label: g.label, color: g.color, ink: g.ink };
  }
  Object.assign(badges, mate.badges); // 같은 칸이면 체크메이트 표시가 우선
  if (!Object.keys(badges).length) return { squareStyles, squareRenderer: undefined };
  const squareRenderer: SquareRenderer = ({ square, children }) => {
    const b = badges[square];
    if (!b) return null as unknown as React.JSX.Element; // 나머지 칸은 기본 그리기
    return (
      <div className="sq-host" style={{ width: '100%', height: '100%', position: 'relative', ...squareStyles[square] }}>
        {children}
        <span className="sq-badge" style={{ background: b.color, color: b.ink }} title={b.label} aria-label={b.label}>
          {b.symbol}
        </span>
      </div>
    );
  };
  return { squareStyles, squareRenderer };
}
