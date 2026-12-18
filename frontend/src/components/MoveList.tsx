// 기보 목록. 수마다 평가 배지를 붙이고, 누르면 그 국면으로 이동한다. 아래에 배지 뜻을 적는다.
import { useEffect, useRef } from 'react';
import type { GradedPly } from '../lib/game';
import { GRADE_INFO, GRADE_ORDER, type Grade } from '../lib/grading';

type Props = {
  plies: GradedPly[];
  current: number; // 0 = 시작, n = n번째 수 뒤
  onSelect: (index: number) => void;
};

export function GradeBadge({ grade }: { grade: Grade }) {
  const g = GRADE_INFO[grade];
  return <span className="mv-badge" style={{ background: g.color, color: g.ink }} title={g.label}>{g.symbol}</span>;
}

export function MoveList({ plies, current, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('.mv.active')?.scrollIntoView({ block: 'nearest' });
  }, [current, plies.length]);

  if (!plies.length) return <p className="muted">첫 수를 두면 여기에 기록됩니다.</p>;

  // 한 줄 = 한 수(백·흑). 흑으로 시작한 대국은 첫 줄의 백 칸을 비운다.
  const startBlack = plies[0].color === 'b';
  const rows: { no: number; w: number | null; b: number | null }[] = [];
  plies.forEach((p, i) => {
    const no = Math.floor((i + (startBlack ? 1 : 0)) / 2) + 1;
    if (!rows.length || rows[rows.length - 1].no !== no) rows.push({ no, w: null, b: null });
    rows[rows.length - 1][p.color] = i;
  });
  const cell = (i: number | null, side: 'w' | 'b', odd: boolean) =>
    i === null ? (
      <span key={`${side}-empty`} className={`mv-cell ${side} ${odd ? 'odd' : ''}`} />
    ) : (
      <span key={i} className={`mv-cell ${side} ${odd ? 'odd' : ''}`}>
        <button className={`mv ${i + 1 === current ? 'active' : ''}`} onClick={() => onSelect(i + 1)}>
          {plies[i].san}
          {plies[i].grade && <GradeBadge grade={plies[i].grade!} />}
        </button>
      </span>
    );
  const cells = rows.flatMap((r, k) => [
    <span key={`n${r.no}`} className={`no ${k % 2 ? 'odd' : ''}`}>{r.no}.</span>,
    <span key={`w${r.no}`} style={{ display: 'contents' }}>{cell(r.w, 'w', k % 2 === 1)}</span>,
    <span key={`b${r.no}`} style={{ display: 'contents' }}>{cell(r.b, 'b', k % 2 === 1)}</span>,
  ]);

  return (
    <>
      <div className="movelist" ref={box}>
        <div className="moves-grid">
          <span className="mh no" />
          <span className="mh w"><i className="side-dot w" />백</span>
          <span className="mh b"><i className="side-dot b" />흑</span>
          {cells}
        </div>
      </div>
      <div className="legend all" aria-label="기호 뜻">
        {GRADE_ORDER.map((g) => (
          <span key={g}><GradeBadge grade={g} /> {GRADE_INFO[g].label}</span>
        ))}
      </div>
    </>
  );
}
