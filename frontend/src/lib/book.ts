// 오프닝 책: 허깅페이스 Lichess/chess-openings(3,704개 수순)로 만든 openings.json을 쓴다.
// Maia2는 학습할 때 대국의 처음 10수(ply)를 제외했기 때문에, 그 구간은 오프닝 책이 대신 둔다.

export type Opening = { eco: string; name: string; pgn: string; uci: string[] };
export type BookMove = { uci: string; count: number; share: number };

export const BOOK_PLIES = 10;

let cache: Promise<Opening[]> | null = null;
export function loadOpenings(): Promise<Opening[]> {
  if (!cache) cache = fetch('/data/openings.json').then((r) => r.json());
  return cache;
}

const startsWith = (line: string[], hist: string[]) => hist.every((m, i) => line[i] === m);

/** 지금까지의 수순(UCI)에서 이어지는 오프닝 책의 다음 수들. 그 수로 이어지는 수순 개수가 많을수록 앞. */
export function bookMoves(openings: Opening[], hist: string[]): BookMove[] {
  const counts = new Map<string, number>();
  for (const o of openings) {
    if (o.uci.length > hist.length && startsWith(o.uci, hist)) {
      const next = o.uci[hist.length];
      counts.set(next, (counts.get(next) ?? 0) + 1);
    }
  }
  const total = [...counts.values()].reduce((s, c) => s + c, 0);
  return [...counts.entries()]
    .map(([uci, count]) => ({ uci, count, share: count / total }))
    .sort((a, b) => b.count - a.count);
}

/** 이 수순(UCI)이 오프닝 데이터의 어떤 수순 안에 들어 있는가(= 정석). */
export function inBook(openings: Opening[], hist: string[]): boolean {
  return openings.some((o) => o.uci.length >= hist.length && startsWith(o.uci, hist));
}

/** 지금 수순과 정확히 일치하는 가장 긴 오프닝 이름. */
export function currentOpening(openings: Opening[], hist: string[]): Opening | null {
  let best: Opening | null = null;
  for (const o of openings) {
    if (o.uci.length <= hist.length && startsWith(hist, o.uci)) {
      if (!best || o.uci.length > best.uci.length) best = o;
    }
  }
  return best;
}

export function pickBookMove(moves: BookMove[]): string | null {
  if (!moves.length) return null;
  let r = Math.random();
  for (const m of moves) {
    r -= m.share;
    if (r <= 0) return m.uci;
  }
  return moves[0].uci;
}
