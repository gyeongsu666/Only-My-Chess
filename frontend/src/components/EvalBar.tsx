// 체스판 옆 세로 평가 막대. whitePct = 백 승률(0~100).
export function EvalBar({ whitePct, flipped }: { whitePct: number | null; flipped: boolean }) {
  const w = whitePct ?? 50;
  return (
    <div className={`evalbar ${flipped ? 'flipped' : ''}`} title={`백 승률 ${w.toFixed(0)}%`}>
      <div className="evalbar-white" style={{ height: `${w}%` }} />
      <span className="evalbar-label">{whitePct === null ? '…' : `${w.toFixed(0)}%`}</span>
    </div>
  );
}
