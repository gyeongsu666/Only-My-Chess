"""허깅페이스 shermansiu/maia2-rapid(PyTorch) → 브라우저용 ONNX 변환과 검증.

출력(onnx_out/)
  - maia2-rapid.onnx        : fp32 원본 변환
  - maia2-rapid-fp16.onnx   : 가중치 fp16(배포용, 42MB)
  - maia2-rapid-int8.onnx   : 가중치 8비트 동적 양자화(용량 약 1/4)
  - moves.json              : 정책 출력 인덱스 → UCI 수(1,880개)
  - testvectors.json        : 브라우저 구현 검증용(국면, 입력 텐서, PyTorch 상위 수·확률)

사용: backend/.venv/Scripts/python scripts/export_maia2_onnx.py
"""

import json
import shutil
import tempfile
import time
import warnings
from pathlib import Path

import chess
import numpy as np
import onnx
import onnxruntime as ort
import torch
from onnxconverter_common import float16
from onnxruntime.quantization import QuantType, quantize_dynamic

from chessnets.models.maia2 import utils as mu
from chessnets.pipelines.maia2 import Maia2Pipeline
from chessnets.utils.board_history import LeelaBoard

warnings.filterwarnings("ignore")
OUT = Path(__file__).resolve().parent.parent / "onnx_out"
OUT.mkdir(exist_ok=True)

pipe = Maia2Pipeline.from_pretrained("shermansiu/maia2-rapid", device="cpu")
model = pipe.model.eval()


class Wrapper(torch.nn.Module):
    """정책 로짓과 승률 로짓만 내보낸다(보조 출력 side_info는 쓰지 않음)."""

    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, boards, elo_self, elo_oppo):
        logits, _, value = self.m(boards, elo_self, elo_oppo)
        return logits, value


fp32 = OUT / "maia2-rapid.onnx"
dummy = (torch.zeros(1, 18, 8, 8), torch.zeros(1, dtype=torch.int64), torch.zeros(1, dtype=torch.int64))
torch.onnx.export(
    Wrapper(model), dummy, str(fp32),
    input_names=["boards", "elo_self", "elo_oppo"], output_names=["logits", "value"],
    dynamic_axes={"boards": {0: "b"}, "elo_self": {0: "b"}, "elo_oppo": {0: "b"}, "logits": {0: "b"}, "value": {0: "b"}},
    opset_version=17, dynamo=False,
)
int8 = OUT / "maia2-rapid-int8.onnx"
# onnxruntime 양자화는 경로에 한글이 있으면 중간 파일을 못 찾으므로 영문 임시 폴더에서 한다.
with tempfile.TemporaryDirectory() as tmp:
    shutil.copy(fp32, Path(tmp) / "in.onnx")
    quantize_dynamic(str(Path(tmp) / "in.onnx"), str(Path(tmp) / "out.onnx"), weight_type=QuantType.QInt8)
    shutil.copy(Path(tmp) / "out.onnx", int8)
# fp16: 가중치만 반정밀도로 바꾸고 입출력은 float32로 둔다(브라우저 배포용으로 이것을 쓴다).
fp16 = OUT / "maia2-rapid-fp16.onnx"
onnx.save(float16.convert_float_to_float16(onnx.load(str(fp32)), keep_io_types=True), str(fp16))
print(f"fp32 {fp32.stat().st_size / 1e6:.1f}MB, fp16 {fp16.stat().st_size / 1e6:.1f}MB, int8 {int8.stat().st_size / 1e6:.1f}MB")

(OUT / "moves.json").write_text(json.dumps(mu.MOVES), encoding="utf-8")

# ---- 검증: PyTorch vs ONNX(fp32, int8) ----
# 내보내기(트레이싱)를 거친 모델 객체는 기준으로 쓰지 않고, 허브에서 새로 불러온 모델과 비교한다.
model = Maia2Pipeline.from_pretrained("shermansiu/maia2-rapid", device="cpu").model.eval()
FENS = [
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
    "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 7",
    "r1bqk2r/pp2bppp/2nppn2/8/3NP3/2N1B3/PPP1BPPP/R2QK2R b KQkq - 3 8",
    "rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
    "8/5pk1/6p1/8/3R4/6P1/5PK1/1r6 b - - 0 40",
    "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 30",
    "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3",
    "8/1P6/8/8/8/2k5/8/2K5 w - - 0 60",
    "r3k2r/ppp2ppp/2n5/3q4/3P4/2N5/PP3PPP/R2QK2R b KQkq - 0 12",
]
ELOS = [800, 1100, 1500, 2000]


def softmax_legal(logits, mask):
    x = np.where(mask, logits, -np.inf)
    x = np.exp(x - x.max())
    return x / x.sum()


sess = {k: ort.InferenceSession(str(p)) for k, p in [("fp32", fp32), ("fp16", fp16), ("int8", int8)]}
vectors, worst, agree = [], {k: 0.0 for k in ("fp32", "fp16", "int8")}, {k: 0 for k in ("fp32", "fp16", "int8")}
times = {k: [] for k in ("fp32", "fp16", "int8")}
for fen in FENS:
    lb = LeelaBoard.from_fen(fen)
    arr = lb.to_maia2_array().astype(np.float32)
    mask = lb.to_maia2_legal_moves_mask()
    black = chess.Board(fen).turn == chess.BLACK
    for elo in ELOS:
        cat = np.array([mu.map_to_category(elo)], dtype=np.int64)
        with torch.no_grad():
            lt, _, vt = model(torch.from_numpy(arr[None]), torch.from_numpy(cat), torch.from_numpy(cat))
        pt = softmax_legal(lt[0].numpy(), mask)
        top = np.argsort(-pt)[:5]
        for k, s in sess.items():
            t = time.perf_counter()
            lo, vo = s.run(None, {"boards": arr[None], "elo_self": cat, "elo_oppo": cat})
            times[k].append((time.perf_counter() - t) * 1000)
            po = softmax_legal(lo[0], mask)
            worst[k] = max(worst[k], float(np.abs(po - pt).max()))
            agree[k] += int(np.argmax(po) == np.argmax(pt))
        # 브라우저 검증용: 이동 수는 원래(미러 해제) 좌표로 기록
        def unmirror(u):
            if not black:
                return u
            m = chess.Move.from_uci(u)
            return chess.Move(chess.square_mirror(m.from_square), chess.square_mirror(m.to_square), m.promotion).uci()
        vectors.append({
            "fen": fen, "elo": elo, "category": int(cat[0]),
            "input_nonzero": [int(i) for i in np.flatnonzero(arr)],
            "top": [[unmirror(mu.MOVES[i]), float(pt[i])] for i in top],
            "value": float(vt[0]),
        })

n = len(FENS) * len(ELOS)
for k in sess:
    print(f"{k}: 최대 확률 오차 {worst[k]:.4f}, 1순위 일치 {agree[k]}/{n}, 평균 {np.mean(times[k]):.1f}ms")
(OUT / "testvectors.json").write_text(json.dumps(vectors), encoding="utf-8")
print("testvectors", len(vectors))
