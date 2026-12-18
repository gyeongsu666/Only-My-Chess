"""허깅페이스 Lichess/chess-openings → frontend/public/data/openings.json

이미지 컬럼은 빼고 ECO 코드, 이름, 수순(UCI·PGN)만 남긴다.
사용: python scripts/build_openings.py data/raw/openings.parquet
"""
import json
import sys
from pathlib import Path

import pandas as pd

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "frontend" / "public" / "data" / "openings.json"

df = pd.read_parquet(src, columns=["eco", "name", "pgn", "uci"])
rows = [
    {"eco": r.eco, "name": r.name, "pgn": r.pgn, "uci": r.uci.split()}
    for r in df.itertuples()
]
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"{len(rows)} openings -> {out} ({out.stat().st_size // 1024} KB)")
