"""체스 학습 AI 서버.

- /api/maia/move: 허깅페이스의 Maia2(shermansiu/maia2-rapid)로 "그 수준의 사람이 둘 수"의 확률을 돌려준다.
- 그 외 경로: 빌드된 프론트엔드(static/)를 그대로 제공한다(배포용).
"""

from __future__ import annotations

import os
import threading
from functools import lru_cache
from pathlib import Path

import chess
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

MODEL_ID = os.environ.get("MAIA_MODEL_ID", "shermansiu/maia2-rapid")

app = FastAPI(title="체스 학습 AI")
_pipeline = None
_lock = threading.Lock()


def get_pipeline():
    """처음 요청 때 허깅페이스 허브에서 Maia2를 내려받아 메모리에 올린다."""
    global _pipeline
    with _lock:
        if _pipeline is None:
            from chessnets.pipelines.maia2 import Maia2Pipeline

            _pipeline = Maia2Pipeline.from_pretrained(MODEL_ID, device="cpu")
    return _pipeline


class MoveRequest(BaseModel):
    fen: str
    elo_self: int = Field(1100, ge=500, le=2800)
    elo_oppo: int = Field(1100, ge=500, le=2800)


class MoveProb(BaseModel):
    uci: str
    prob: float


class MoveResponse(BaseModel):
    moves: list[MoveProb]
    win_prob: float  # 백 기준 승률(0~1)


@lru_cache(maxsize=4096)
def predict(fen: str, elo_self: int, elo_oppo: int) -> tuple[tuple[tuple[str, float], ...], float]:
    """Maia2 예측. 반환: (상위 5개 (uci, 확률), 백 기준 승률)."""
    pred = get_pipeline()(fen, elo_self=elo_self, elo_oppo=elo_oppo).predictions[0]
    # chessnets는 불법 수 로짓을 0으로 두고 softmax하므로 합법 수끼리 다시 정규화한다.
    total = sum(pred.preds_list.values()) or 1.0
    ranked = sorted(pred.preds_list.items(), key=lambda kv: kv[1], reverse=True)[:5]
    return tuple((m.uci(), p / total) for m, p in ranked), float(pred.win_probability)


# 서버가 뜨자마자 백그라운드에서 모델을 미리 올려 첫 요청이 늦지 않게 한다.
threading.Thread(target=get_pipeline, daemon=True).start()


@app.get("/api/health")
def health():
    return {"status": "ok", "model": MODEL_ID, "loaded": _pipeline is not None}


@app.post("/api/maia/move", response_model=MoveResponse)
def maia_move(req: MoveRequest):
    try:
        board = chess.Board(req.fen)
    except ValueError:
        raise HTTPException(400, "잘못된 FEN입니다.")
    if board.is_game_over():
        raise HTTPException(400, "이미 끝난 국면입니다.")
    # 레이팅은 100 단위로 맞춰 캐시 적중률을 높인다.
    moves, win = predict(board.fen(), round(req.elo_self, -2), round(req.elo_oppo, -2))
    return MoveResponse(moves=[MoveProb(uci=u, prob=p) for u, p in moves], win_prob=win)


# 배포 시 프론트엔드 빌드 결과를 같은 서버에서 제공한다.
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
