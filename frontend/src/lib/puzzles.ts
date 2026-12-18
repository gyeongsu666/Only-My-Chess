// 학습 데이터(전처리된 JSON) 불러오기와 진도 저장(localStorage).

export type Puzzle = { id: string; fen: string; moves: string[]; rating: number; themes: string[] };
export type Phase = 'opening' | 'middlegame' | 'endgame';
export type Level = 'beginner' | 'novice' | 'intermediate';
export type PhaseData = { topics: Record<string, Record<Level, Puzzle[]>> };

export type CuratedOpening = {
  eco: string;
  name: string;
  ko: string;
  side: 'w' | 'b';
  desc: string;
  pgn: string;
  uci: string[];
  tag: string | null;
  puzzles: Puzzle[];
};

export const PHASES: { id: Phase; label: string; desc: string }[] = [
  { id: 'opening', label: '오프닝 전술', desc: '게임 초반에 자주 나오는 함정과 전술' },
  { id: 'middlegame', label: '미들게임', desc: '기물이 많이 남은 중반의 공격과 전술' },
  { id: 'endgame', label: '엔드게임', desc: '기물이 적게 남은 종반의 정확한 마무리' },
];

export const LEVELS: { id: Level; label: string; range: string }[] = [
  { id: 'beginner', label: '입문', range: '~1000' },
  { id: 'novice', label: '초급', range: '1000~1300' },
  { id: 'intermediate', label: '중급', range: '1300~1500' },
];

export const TOPIC_KO: Record<string, { label: string; tip: string }> = {
  all: { label: '전체', tip: '이 단계의 모든 주제를 섞어서 풉니다.' },
  fork: { label: '포크', tip: '기물 하나로 상대 기물 두 개 이상을 동시에 공격합니다.' },
  pin: { label: '핀', tip: '뒤에 더 귀한 기물이 있어서 움직일 수 없는 기물을 노립니다.' },
  skewer: { label: '꼬치(스큐어)', tip: '귀한 기물을 공격해 비키게 한 뒤 뒤의 기물을 잡습니다.' },
  discoveredAttack: { label: '디스커버드 어택', tip: '앞의 기물이 비키면서 뒤 기물의 공격선이 열립니다.' },
  hangingPiece: { label: '공짜 기물', tip: '지켜지지 않은 상대 기물을 찾아 잡습니다.' },
  sacrifice: { label: '희생', tip: '기물을 내주고 그보다 큰 이득을 얻습니다.' },
  kingsideAttack: { label: '킹 공격', tip: '캐슬링한 킹 쪽으로 기물을 모아 공격합니다.' },
  backRankMate: { label: '백랭크 메이트', tip: '폰에 갇힌 킹을 마지막 줄에서 체크메이트합니다.' },
  mateIn1: { label: '1수 메이트', tip: '한 수 만에 체크메이트하는 수를 찾습니다.' },
  mateIn2: { label: '2수 메이트', tip: '두 수 만에 체크메이트하는 수순을 찾습니다.' },
  attackingF2F7: { label: 'f2·f7 공격', tip: '킹만 지키는 약한 칸 f2(f7)를 노립니다.' },
  trappedPiece: { label: '갇힌 기물', tip: '도망칠 곳이 없는 상대 기물을 잡습니다.' },
  pawnEndgame: { label: '폰 엔드게임', tip: '킹과 폰만 남았을 때의 수 싸움입니다.' },
  rookEndgame: { label: '룩 엔드게임', tip: '가장 자주 나오는 엔드게임입니다.' },
  queenEndgame: { label: '퀸 엔드게임', tip: '퀸이 남은 종반의 체크와 마무리입니다.' },
  knightEndgame: { label: '나이트 엔드게임', tip: '나이트가 남은 종반입니다.' },
  bishopEndgame: { label: '비숍 엔드게임', tip: '비숍이 남은 종반입니다.' },
  promotion: { label: '프로모션', tip: '폰을 끝까지 밀어 퀸으로 승격합니다.' },
  advancedPawn: { label: '전진한 폰', tip: '멀리 나아간 폰을 살리거나 막습니다.' },
  zugzwang: { label: '추크츠방', tip: '상대가 어떤 수를 두어도 손해 보게 만듭니다.' },
  mate: { label: '메이트', tip: '' },
  short: { label: '짧은 수순', tip: '' },
  long: { label: '긴 수순', tip: '' },
};

const cache = new Map<string, Promise<unknown>>();
function load<T>(url: string): Promise<T> {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => r.json()));
  return cache.get(url) as Promise<T>;
}
export const loadPhase = (p: Phase) => load<PhaseData>(`/data/puzzles/${p}.json`);
export const loadCurated = () => load<CuratedOpening[]>('/data/openings-curated.json');

// ---- 진도 ----
export type PuzzleResult = { solved: boolean; firstTry: boolean; at: number };
const KEY = 'chess-ai-progress-v1';

export function getProgress(): Record<string, PuzzleResult> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function recordResult(id: string, firstTry: boolean) {
  const p = getProgress();
  const prev = p[id];
  // 처음 기록만 "한 번에 풀었는지"를 인정한다(다시 풀어서 고치지 않음).
  p[id] = { solved: true, firstTry: prev ? prev.firstTry : firstTry, at: Date.now() };
  localStorage.setItem(KEY, JSON.stringify(p));
}

export function countProgress(ids: string[]) {
  const p = getProgress();
  const done = ids.filter((id) => p[id]?.solved);
  return { solved: done.length, firstTry: done.filter((id) => p[id].firstTry).length, total: ids.length };
}
