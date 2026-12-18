// 체스판 옆 세로 평가 막대와, 숫자로 읽는 승률 알약. whitePct = 백 승률(0~100).
import { useRef } from 'react';

// 새 국면은 분석이 끝나기 전까지 값이 없다(null). 그때마다 50%로 돌아가면 막대가 수마다 크게 출렁이므로
// 분석이 올 때까지 직전 값을 유지한다.
function useLastKnown(v: number | null): number | null {
  const last = useRef<number | null>(null);
  if (v !== null) last.current = v;
  return last.current;
}

export function EvalBar({ whitePct, flipped }: { whitePct: number | null; flipped: boolean }) {
  const w = useLastKnown(whitePct) ?? 50;
  return (
    <div className={`evalbar ${flipped ? 'flipped' : ''}`} title={`백 승률 ${w.toFixed(0)}%`} aria-hidden>
      <div className="evalbar-white" style={{ height: `${w}%` }} />
    </div>
  );
}

/** "백 54%"처럼 유리한 쪽의 승률을 보여 준다. */
export function EvalPill({ whitePct: now }: { whitePct: number | null }) {
  const whitePct = useLastKnown(now);
  if (whitePct === null) return <span className="eval-pill">분석 중…</span>;
  const white = whitePct >= 50;
  const pct = white ? whitePct : 100 - whitePct;
  return (
    <span className="eval-pill" title="Stockfish가 본 승률">
      <i style={{ background: white ? '#fff' : '#1d1d1f' }} />
      {white ? '백' : '흑'} {pct.toFixed(0)}%
    </span>
  );
}
