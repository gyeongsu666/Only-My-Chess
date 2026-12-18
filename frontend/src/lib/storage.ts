// F7: 대국 저장(브라우저 IndexedDB). 설계서 5-1의 저장 형식을 따른다.
import { createStore, del, get, set, values } from 'idb-keyval';
import { Chess } from 'chess.js';
import { GRADE_INFO, type Grade } from './grading';
import { START_FEN, type GradedPly, type Ply } from './game';

const store = createStore('chess-ai', 'games');

export type SavedMove = {
  san: string;
  uci: string;
  color: 'w' | 'b';
  winBefore: number | null;
  winAfter: number | null;
  grade: Grade | null;
  bestUci: string | null;
};

export type SavedGame = {
  id: string;
  title: string;
  createdAt: string;
  myColor: 'white' | 'black';
  opponent: { type: 'maia2' | 'imported'; elo: number | null };
  result: string; // 1-0, 0-1, 1/2-1/2, *
  pgn: string;
  moves: SavedMove[];
  summary: { accuracy: number | null; inaccuracy: number; mistake: number; blunder: number };
};

export async function saveGame(g: SavedGame) {
  await set(g.id, g, store);
}
export async function deleteGame(id: string) {
  await del(id, store);
}
export async function getGame(id: string) {
  return get<SavedGame>(id, store);
}
export async function listGames(): Promise<SavedGame[]> {
  const all = await values<SavedGame>(store);
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function newId() {
  return crypto.randomUUID();
}

export function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function toSavedMoves(graded: GradedPly[]): SavedMove[] {
  return graded.map(({ san, uci, color, winBefore, winAfter, grade, bestUci }) => ({
    san, uci, color, winBefore, winAfter, grade, bestUci,
  }));
}

/** 저장된 수 목록 → 국면 정보가 붙은 Ply(다시보기·이어 두기용). */
export function toPlies(moves: { uci: string }[], startFen = START_FEN): Ply[] {
  const c = new Chess(startFen);
  return moves.map((m) => {
    const fenBefore = c.fen();
    const mv = c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] });
    return { san: mv.san, uci: m.uci, color: mv.color, fenBefore, fenAfter: c.fen() };
  });
}

const NAG: Partial<Record<Grade, string>> = { inaccuracy: '?!', mistake: '?', blunder: '??' };

/** PGN 텍스트. 부정확·실수·블런더에는 기호와 최선의 수 주석을 단다. */
export function buildPgn(g: Omit<SavedGame, 'pgn'>): string {
  const me = '나';
  const opp = g.opponent.type === 'maia2' ? `Maia2 ${g.opponent.elo}` : '상대';
  const headers = [
    ['Event', g.title],
    ['Site', 'Only My Chess'],
    ['Date', g.createdAt.slice(0, 10).replace(/-/g, '.')],
    ['White', g.myColor === 'white' ? me : opp],
    ['Black', g.myColor === 'black' ? me : opp],
    ['Result', g.result],
  ];
  const plies = toPlies(g.moves);
  const parts: string[] = [];
  g.moves.forEach((m, i) => {
    if (m.color === 'w') parts.push(`${Math.floor(i / 2) + 1}.`);
    else if (i === 0) parts.push('1...');
    const nag = m.grade ? NAG[m.grade] ?? '' : '';
    parts.push(m.san + nag);
    if (nag && m.bestUci) {
      const c = new Chess(plies[i].fenBefore);
      try {
        const best = c.move({ from: m.bestUci.slice(0, 2), to: m.bestUci.slice(2, 4), promotion: m.bestUci[4] }).san;
        parts.push(`{${GRADE_INFO[m.grade!].label}. 최선의 수는 ${best}}`);
      } catch {
        /* 무시 */
      }
    }
  });
  parts.push(g.result);
  return headers.map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + parts.join(' ') + '\n';
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** 붙여 넣은 PGN을 읽는다. 여러 대국이 있으면 첫 대국만. */
export function parsePgn(text: string): { moves: { uci: string; san: string; color: 'w' | 'b' }[]; headers: Record<string, string> } {
  const first = text.trim().split(/\n\s*\n(?=\[)/)[0];
  const c = new Chess();
  c.loadPgn(first);
  const moves = c.history({ verbose: true }).map((m) => ({
    uci: m.from + m.to + (m.promotion ?? ''),
    san: m.san,
    color: m.color,
  }));
  return { moves, headers: c.getHeaders() as Record<string, string> };
}
