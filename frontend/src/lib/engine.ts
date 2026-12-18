// Stockfish 19 lite(단일 스레드, WASM)를 Web Worker로 돌리는 래퍼.
// 요청은 한 번에 하나씩 처리한다(UCI 엔진은 동시에 두 국면을 분석하지 않는다).

export type EngineLine = {
  multipv: number;
  depth: number;
  cp: number | null; // 둘 차례 기준 센티폰
  mate: number | null; // 둘 차례 기준 메이트 수
  pv: string[]; // UCI 수순
};

export type Analysis = {
  fen: string;
  bestmove: string | null;
  lines: EngineLine[]; // multipv 순서
};

type Job = {
  fen: string;
  depth: number;
  multipv: number;
  resolve: (a: Analysis) => void;
};

class StockfishEngine {
  private worker: Worker;
  private ready: Promise<void>;
  private queue: Job[] = [];
  private current: Job | null = null;
  private lines = new Map<number, EngineLine>();
  private currentMultipv = 1;

  constructor() {
    this.worker = new Worker('/engine/stockfish-19-lite-single.js');
    let markReady: () => void;
    this.ready = new Promise((r) => (markReady = r));
    this.worker.onmessage = (e: MessageEvent<string>) => {
      const line = String(e.data);
      if (line === 'readyok') markReady();
      else this.onLine(line);
    };
    this.worker.postMessage('uci');
    this.worker.postMessage('isready');
  }

  analyze(fen: string, depth = 14, multipv = 1): Promise<Analysis> {
    return new Promise((resolve) => {
      this.queue.push({ fen, depth, multipv, resolve });
      void this.next();
    });
  }

  private async next() {
    if (this.current || this.queue.length === 0) return;
    await this.ready;
    if (this.current) return;
    const job = this.queue.shift()!;
    this.current = job;
    this.lines.clear();
    if (job.multipv !== this.currentMultipv) {
      this.worker.postMessage(`setoption name MultiPV value ${job.multipv}`);
      this.currentMultipv = job.multipv;
    }
    this.worker.postMessage(`position fen ${job.fen}`);
    this.worker.postMessage(`go depth ${job.depth}`);
  }

  private onLine(line: string) {
    if (!this.current) return;
    if (line.startsWith('info') && line.includes(' pv ')) {
      const t = line.split(' ');
      const get = (k: string) => {
        const i = t.indexOf(k);
        return i >= 0 ? t[i + 1] : undefined;
      };
      const multipv = Number(get('multipv') ?? 1);
      const scoreIdx = t.indexOf('score');
      const kind = t[scoreIdx + 1];
      const val = Number(t[scoreIdx + 2]);
      this.lines.set(multipv, {
        multipv,
        depth: Number(get('depth') ?? 0),
        cp: kind === 'cp' ? val : null,
        mate: kind === 'mate' ? val : null,
        pv: t.slice(t.indexOf('pv') + 1),
      });
    } else if (line.startsWith('bestmove')) {
      const job = this.current;
      const best = line.split(' ')[1];
      const lines = [...this.lines.values()].sort((a, b) => a.multipv - b.multipv);
      this.current = null;
      job.resolve({ fen: job.fen, bestmove: best && best !== '(none)' ? best : null, lines });
      void this.next();
    }
  }
}

let instance: StockfishEngine | null = null;
export function getEngine() {
  if (!instance) instance = new StockfishEngine();
  return instance;
}
