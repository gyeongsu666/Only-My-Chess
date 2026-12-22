// 프로모션 기물 고르기: 폰이 끝 줄에 닿으면 퀸·룩·비숍·나이트 중 하나를 고르는 창을 보드 위에 띄운다.
// 드래그와 클릭 두 방식 모두 tryMove를 거치게 해서, 프로모션일 때만 바로 두지 않고 선택을 기다린다.
import { useEffect, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { defaultPieces } from 'react-chessboard';

type Pending = { from: string; to: string; color: 'w' | 'b' };
const CHOICES = [
  { p: 'q', label: '퀸' },
  { p: 'r', label: '룩' },
  { p: 'b', label: '비숍' },
  { p: 'n', label: '나이트' },
] as const;

export function usePromotion(fen: string, onMove: (from: string, to: string, promotion?: string) => boolean) {
  const [pending, setPending] = useState<Pending | null>(null);

  // 국면이 바뀌면(무르기·새 게임 등) 열려 있던 선택 창을 닫는다.
  useEffect(() => setPending(null), [fen]);

  useEffect(() => {
    if (!pending) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPending(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending]);

  const tryMove = (from: string, to: string): boolean => {
    let moves;
    try {
      moves = new Chess(fen).moves({ square: from as Square, verbose: true }).filter((m) => m.to === to);
    } catch {
      return false;
    }
    if (moves.length && moves[0].promotion) {
      setPending({ from, to, color: moves[0].color });
      return false; // 고를 때까지 기물은 제자리
    }
    return onMove(from, to);
  };

  const choose = (p: string) => {
    if (!pending) return;
    setPending(null);
    onMove(pending.from, pending.to, p);
  };

  const picker = pending ? (
    <div className="promo" onClick={() => setPending(null)}>
      <div className="promo-card" role="dialog" aria-label="승격할 기물 고르기" onClick={(e) => e.stopPropagation()}>
        <p>어떤 기물로 승격할까요?</p>
        <div className="promo-row">
          {CHOICES.map(({ p, label }) => {
            const Piece = defaultPieces[pending.color + p.toUpperCase()];
            return (
              <button key={p} onClick={() => choose(p)} aria-label={label} autoFocus={p === 'q'}>
                <span className="promo-piece">{Piece()}</span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <button className="plain promo-cancel" onClick={() => setPending(null)}>취소</button>
      </div>
    </div>
  ) : null;

  return { tryMove, picker };
}
