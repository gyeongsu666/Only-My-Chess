// 기보 목록. 아쉬운 수에는 색 배지를 붙이고, 누르면 그 국면으로 이동한다. 아래에 배지 뜻을 적는다.
import { useEffect, useRef } from 'react';
import type { GradedPly } from '../lib/game';
import { GRADE_INFO, type Grade } from '../lib/grading';

type Props = {
  plies: GradedPly[];
  current: number; // 0 = 시작, n = n번째 수 뒤
  onSelect: (index: number) => void;
};

const SHOWN: Grade[] = ['inaccuracy', 'mistake', 'blunder'];

export function GradeBadge({ grade }: { grade: Grade }) {
  const g = GRADE_INFO[grade];
  return <span className="mv-badge" style={{ background: g.color, color: g.ink }}>{g.symbol}</span>;
}

export function MoveList({ plies, current, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('.mv.active')?.scrollIntoView({ block: 'nearest' });
  }, [current, plies.length]);

  if (!plies.length) return <p className="muted">첫 수를 두면 여기에 기록됩니다.</p>;

  const cells: React.ReactNode[] = [];
  const startBlack = plies[0].color === 'b';
  if (startBlack) cells.push(<span key="n0" className="no">1.</span>, <span key="e0" />);
  plies.forEach((p, i) => {
    if (p.color === 'w') cells.push(<span key={`n${i}`} className="no">{Math.floor((i + (startBlack ? 1 : 0)) / 2) + 1}.</span>);
    cells.push(
      <button key={i} className={`mv ${i + 1 === current ? 'active' : ''}`} onClick={() => onSelect(i + 1)}>
        {p.san}
        {p.grade && SHOWN.includes(p.grade) && <GradeBadge grade={p.grade} />}
      </button>,
    );
  });

  return (
    <>
      <div className="movelist" ref={box}>
        <div className="moves-grid">{cells}</div>
      </div>
      <div className="legend" aria-label="기호 뜻">
        {SHOWN.map((g) => (
          <span key={g}><GradeBadge grade={g} /> {GRADE_INFO[g].label}</span>
        ))}
      </div>
    </>
  );
}
