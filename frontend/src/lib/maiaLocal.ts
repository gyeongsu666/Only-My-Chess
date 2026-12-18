// Maia2를 브라우저에서 직접 실행한다(onnxruntime-web).
// 모델: 허깅페이스 shermansiu/maia2-rapid를 ONNX(fp16 가중치)로 변환한 것(scripts/export_maia2_onnx.py).
// 전처리는 chessnets의 LeelaBoard.to_maia2_array / to_maia2_legal_moves_mask와 같게 옮겼다.
import * as ort from 'onnxruntime-web/wasm'; // WebGPU가 빠진 CPU 전용 빌드(wasm 약 11MB)
import { Chess } from 'chess.js';
import type { MaiaResult } from './maia';

export const MODEL_URL: string =
  import.meta.env.VITE_MAIA_MODEL_URL ??
  'https://huggingface.co/gyeongsu11/maia2-rapid-onnx/resolve/main/maia2-rapid-fp16.onnx';

ort.env.wasm.numThreads = 1; // 정적 호스팅에서는 멀티스레드(SharedArrayBuffer)를 쓸 수 없다.

let session: Promise<ort.InferenceSession> | null = null;
let moves: Promise<string[]> | null = null;
let moveIndex: Map<string, number> | null = null;

export type LoadState = { loaded: number; total: number | null; done: boolean };
const listeners = new Set<(s: LoadState) => void>();
let loadState: LoadState = { loaded: 0, total: null, done: false };
export function onLoadProgress(fn: (s: LoadState) => void) {
  listeners.add(fn);
  fn(loadState);
  return () => listeners.delete(fn);
}
function setLoad(s: LoadState) {
  loadState = s;
  listeners.forEach((f) => f(s));
}

/** 모델 파일을 받으며 진행률을 알린다(브라우저 캐시에 남으면 다음부터는 빠르다). */
async function fetchModel(): Promise<Uint8Array> {
  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) throw new Error(`모델을 받지 못했습니다(${res.status})`);
  const total = Number(res.headers.get('content-length')) || null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    setLoad({ loaded, total, done: false });
  }
  const buf = new Uint8Array(loaded);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.length;
  }
  setLoad({ loaded, total: total ?? loaded, done: true });
  return buf;
}

export function loadMaia() {
  if (!session) {
    session = fetchModel().then((b) => ort.InferenceSession.create(b, { executionProviders: ['wasm'] }));
    session.catch(() => (session = null));
  }
  if (!moves) {
    moves = fetch('/data/maia2-moves.json').then((r) => r.json());
    moves.then((m) => (moveIndex = new Map(m.map((u: string, i: number) => [u, i]))));
  }
  return Promise.all([session, moves]);
}

// ---- 전처리 ----

/** python-chess의 board.mirror()와 같은 FEN: 위아래 뒤집기 + 색 바꾸기, 차례는 항상 백. */
export function mirrorFen(fen: string): string {
  const [placement, , castling, ep] = fen.split(' ');
  const swap = (s: string) => s.replace(/[a-zA-Z]/g, (ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()));
  const rows = placement.split('/').reverse().map(swap).join('/');
  let cast = castling === '-' ? '-' : swap(castling);
  if (cast !== '-') cast = ['K', 'Q', 'k', 'q'].filter((c) => cast.includes(c)).join('');
  const epM = ep === '-' ? '-' : ep[0] + String(9 - Number(ep[1]));
  return `${rows} w ${cast} ${epM} 0 1`;
}

const PIECES = 'PNBRQKpnbrqk';
const sq = (name: string) => (name.charCodeAt(0) - 97) + (Number(name[1]) - 1) * 8; // a1=0, h8=63
const mirrorSquare = (s: string) => s[0] + String(9 - Number(s[1]));

/** 입력 텐서(18×8×8)와 합법 수 목록(백 시점 UCI). */
export function encode(fen: string) {
  const black = fen.split(' ')[1] === 'b';
  const f = black ? mirrorFen(fen) : fen;
  const [placement, , castling, ep] = f.split(' ');
  const x = new Float32Array(18 * 64);
  placement.split('/').forEach((row, i) => {
    const rank = 7 - i;
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) file += Number(ch);
      else {
        x[PIECES.indexOf(ch) * 64 + rank * 8 + file] = 1;
        file++;
      }
    }
  });
  const aux = [true, castling.includes('K'), castling.includes('Q'), castling.includes('k'), castling.includes('q')];
  aux.forEach((on, i) => {
    if (on) x.fill(1, (12 + i) * 64, (13 + i) * 64);
  });
  if (ep !== '-') x[17 * 64 + sq(ep)] = 1;
  const legal = new Chess(f).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
  return { x, legal, black };
}

export function eloCategory(elo: number) {
  if (elo < 1100) return 0;
  if (elo >= 2000) return 10;
  return Math.floor((elo - 1100) / 100) + 1;
}

/** Maia2 예측: 상위 5개 수(원래 좌표 UCI, 합법 수끼리 정규화한 확률)와 백 기준 승률. */
export async function maiaPredictLocal(fen: string, eloSelf: number, eloOppo: number): Promise<MaiaResult> {
  const [s] = await loadMaia();
  const { x, legal, black } = encode(fen);
  const feeds = {
    boards: new ort.Tensor('float32', x, [1, 18, 8, 8]),
    elo_self: new ort.Tensor('int64', BigInt64Array.from([BigInt(eloCategory(eloSelf))]), [1]),
    elo_oppo: new ort.Tensor('int64', BigInt64Array.from([BigInt(eloCategory(eloOppo))]), [1]),
  };
  const out = await s.run(feeds);
  const logits = out.logits.data as Float32Array;
  const v = (out.value.data as Float32Array)[0];
  const idx = legal.map((u) => moveIndex!.get(u)!);
  const max = Math.max(...idx.map((i) => logits[i]));
  const exps = idx.map((i) => Math.exp(logits[i] - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  const ranked = legal
    .map((u, k) => ({ uci: black ? mirrorSquare(u.slice(0, 2)) + mirrorSquare(u.slice(2, 4)) + u.slice(4) : u, prob: exps[k] / sum }))
    .sort((a, b) => b.prob - a.prob)
    .slice(0, 5);
  const valueSide = Math.min(1, Math.max(0, v / 2 + 0.5));
  return { moves: ranked, win_prob: black ? 1 - valueSide : valueSide };
}
