// 클릭으로 수 두기: 내 기물을 누르면 갈 수 있는 칸이 점으로 보이고, 그 칸을 누르면 옮긴다.
// 드래그 앤 드롭(react-chessboard의 onPieceDrop)과 함께 쓴다.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Chess, type Square } from 'chess.js';

type Args = {
  fen: string;
  side: 'w' | 'b'; // 내가 움직일 수 있는 색
  enabled: boolean;
  onMove: (from: string, to: string) => boolean;
};

const SELECTED: CSSProperties = { background: 'rgba(255, 214, 10, 0.55)' };
const DOT: CSSProperties = { background: 'radial-gradient(circle, rgba(20, 30, 40, 0.28) 22%, transparent 24%)' };
const RING: CSSProperties = { background: 'radial-gradient(circle, transparent 62%, rgba(20, 30, 40, 0.28) 64%)' };

export function useClickMove({ fen, side, enabled, onMove }: Args) {
  const [selected, setSelected] = useState<string | null>(null);

  // 국면이 바뀌거나 둘 수 없게 되면 선택을 지운다.
  useEffect(() => setSelected(null), [fen, enabled]);

  const targets = useMemo(() => {
    if (!selected) return [] as { to: string; capture: boolean }[];
    try {
      return new Chess(fen)
        .moves({ square: selected as Square, verbose: true })
        .map((m) => ({ to: m.to, capture: !!m.captured }));
    } catch {
      return [];
    }
  }, [fen, selected]);

  const styles = useMemo(() => {
    const s: Record<string, CSSProperties> = {};
    if (selected) s[selected] = SELECTED;
    for (const t of targets) s[t.to] = t.capture ? RING : DOT;
    return s;
  }, [selected, targets]);

  const onSquareClick = ({ piece, square }: { piece: { pieceType: string } | null; square: string }) => {
    if (!enabled) return;
    if (selected && targets.some((t) => t.to === square)) {
      onMove(selected, square);
      setSelected(null);
      return;
    }
    if (piece && piece.pieceType[0] === side && square !== selected) setSelected(square);
    else setSelected(null);
  };

  return { styles, onSquareClick, clear: () => setSelected(null) };
}
