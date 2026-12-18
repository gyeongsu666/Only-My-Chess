// Maia2 예측. 예전에는 FastAPI 서버를 불렀지만, 지금은 ONNX로 변환한 모델을 브라우저에서 직접 실행한다(maiaLocal.ts).
import { maiaPredictLocal } from './maiaLocal';

export type MaiaMove = { uci: string; prob: number };
export type MaiaResult = { moves: MaiaMove[]; win_prob: number };

export function maiaPredict(fen: string, eloSelf: number, eloOppo: number): Promise<MaiaResult> {
  return maiaPredictLocal(fen, eloSelf, eloOppo);
}

/** 확률 분포에서 수 하나를 뽑는다. 아주 낮은 확률(5% 미만)의 수는 제외해 엉뚱한 수를 줄인다. */
export function sampleMove(moves: MaiaMove[]): string {
  const pool = moves.filter((m) => m.prob >= 0.05);
  const list = pool.length ? pool : moves.slice(0, 1);
  const total = list.reduce((s, m) => s + m.prob, 0);
  let r = Math.random() * total;
  for (const m of list) {
    r -= m.prob;
    if (r <= 0) return m.uci;
  }
  return list[0].uci;
}
