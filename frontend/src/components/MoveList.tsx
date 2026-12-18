// 기보 목록. 수마다 등급 기호를 붙이고, 누르면 그 국면으로 이동한다.
import type { GradedPly } from '../lib/game';
import { GRADE_INFO } from '../lib/grading';

type Props = {
  plies: GradedPly[];
  current: number; // 0 = 시작, n = n번째 수 뒤
  onSelect: (index: number) => void;
};

export function MoveList({ plies, current, onSelect }: Props) {
  const rows: { no: number; w?: [GradedPly, number]; b?: [GradedPly, number] }[] = [];
  plies.forEach((p, i) => {
    const no = Math.floor(i / 2) + 1;
    if (p.color === 'w' || rows.length === 0) rows.push({ no });
    rows[rows.length - 1][p.color] = [p, i + 1];
  });

  const cell = (entry?: [GradedPly, number]) => {
    if (!entry) return <td />;
    const [p, idx] = entry;
    const g = p.grade ? GRADE_INFO[p.grade] : null;
    return (
      <td className={`mv ${idx === current ? 'active' : ''}`} onClick={() => onSelect(idx)}>
        {p.san}
        {g && p.grade !== 'best' && p.grade !== 'good' && (
          <span className="mv-grade" style={{ color: g.color }}>{g.symbol}</span>
        )}
      </td>
    );
  };

  if (!plies.length) return <p className="muted">-</p>;
  return (
    <div className="movelist">
      <table>
        <tbody>
          {rows.map((r) => (
            <tr key={r.no}>
              <td className="no">{r.no}.</td>
              {cell(r.w)}
              {cell(r.b)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
