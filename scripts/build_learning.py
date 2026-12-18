"""학습 모드 데이터 만들기.

입력(허깅페이스에서 받은 원본)
  - Lichess/chess-puzzles parquet(1개 이상)
  - frontend/public/data/openings.json(build_openings.py 결과)
  - Lichess/chess-openings-translations 의 한국어 항목(아래 KO_NAMES에 반영)

출력
  - frontend/public/data/puzzles/{opening,middlegame,endgame}.json
      {"topics": {주제: {"beginner": [...], "novice": [...], "intermediate": [...]}}}
  - frontend/public/data/openings-curated.json
      대표 오프닝 12개의 수순, 설명, 관련 퍼즐

사용: python scripts/build_learning.py data/raw/puzzles_0000.parquet [더 많은 parquet...]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "frontend" / "public" / "data"
PER_BUCKET = 50
SEED = 42

# 난이도: 퍼즐 레이팅 구간
LEVELS = {
    "beginner": (0, 1000),  # 입문
    "novice": (1001, 1300),  # 초급
    "intermediate": (1301, 1500),  # 중급
}

# 단계별 주제(Lichess Themes 태그). "all"은 그 단계 전체.
TOPICS = {
    "opening": ["all", "fork", "pin", "hangingPiece", "attackingF2F7", "trappedPiece", "mateIn1", "mateIn2"],
    "middlegame": ["all", "fork", "pin", "skewer", "discoveredAttack", "hangingPiece", "sacrifice",
                   "kingsideAttack", "backRankMate", "mateIn1", "mateIn2"],
    "endgame": ["all", "pawnEndgame", "rookEndgame", "queenEndgame", "knightEndgame", "bishopEndgame",
                "promotion", "advancedPawn", "zugzwang", "mateIn1", "mateIn2"],
}

# 화면에 보여 줄 태그만 남긴다(퍼즐 카드의 주제 배지용).
SHOW_THEMES = {t for ts in TOPICS.values() for t in ts if t != "all"} | {"mate", "short", "long"}

# 대표 오프닝: (데이터셋의 정확한 이름, 수 개수, 배우는 쪽, 퍼즐 태그 후보, 한국어 이름, 설명)
# 한국어 이름은 Lichess/chess-openings-translations(ko)에 있으면 그대로, 없으면 직접 번역했다.
CURATED = [
    ("Italian Game: Giuoco Pianissimo, Italian Four Knights Variation", 9, "w",
     ["Italian_Game_Giuoco_Pianissimo", "Italian_Game"], "이탈리안 게임: 지우코 피아니시모",
     "비숍을 c4에 두어 상대의 약한 칸 f7을 노린다. 중앙 폰을 d3으로 단단히 받치고 기물을 빠르게 전개한 뒤 캐슬링하는, 초보자에게 가장 무난한 오프닝이다."),
    ("Ruy Lopez: Closed", 10, "w", ["Ruy_Lopez_Morphy_Defense", "Ruy_Lopez"], "루이 로페즈: 클로즈드",
     "비숍을 b5에 두어 e5 폰을 지키는 c6 나이트를 압박한다. 서두르지 않고 캐슬링한 뒤 중앙을 천천히 장악하는 고전적인 오프닝이다."),
    ("Scotch Game: Classical Variation", 8, "w", ["Scotch_Game_Classical_Variation", "Scotch_Game"],
     "스코치 게임: 클래시컬",
     "3수째에 d4로 곧바로 중앙을 열어 폰을 교환한다. 수순이 짧고 기물 활동이 분명해서 열린 형태에 익숙해지기 좋다."),
    ("Queen's Pawn Game: London System", 9, "w", ["Queens_Pawn_Game_London_System", "Queens_Pawn_Game"],
     "런던 시스템",
     "d4·Nf3·Bf4·e3로 거의 같은 배치를 만든다. 상대 수에 크게 상관없이 같은 계획으로 둘 수 있어 외울 것이 적다."),
    ("Queen's Gambit Declined: Normal Defense", 6, "w", ["Queens_Gambit_Declined"], "퀸스 갬빗 거절",
     "c4로 폰을 내주는 척하며 상대 중앙 폰 d5를 흔든다. 흑은 e6으로 받아들이지 않고 중앙을 지킨다."),
    ("Vienna Game: Vienna Gambit, Main Line", 6, "w", ["Vienna_Game"], "비엔나 게임: 비엔나 갬빗",
     "나이트를 c3에 먼저 두고 f4로 폰을 밀어 킹 쪽 공격을 노린다. 공격적인 형태를 연습하기 좋다."),
    ("Sicilian Defense: Najdorf Variation", 10, "b",
     ["Sicilian_Defense_Najdorf_Variation", "Sicilian_Defense"], "시실리안 디펜스 나이도프 바리에이션",
     "1…c5로 백의 중앙 장악을 옆에서 견제한다. a6은 백 기물이 b5로 들어오는 것을 막고 나중에 b5로 퀸 쪽을 넓히는 준비다."),
    ("French Defense: Advance Variation", 7, "b", ["French_Defense_Advance_Variation", "French_Defense"],
     "프렌치 디펜스: 어드밴스",
     "e6·d5로 단단한 폰 사슬을 만들고, 백이 e5로 밀면 c5로 사슬의 밑동(d4)을 공격한다."),
    ("Caro-Kann Defense: Classical Variation", 8, "b",
     ["Caro-Kann_Defense_Classical_Variation", "Caro-Kann_Defense"], "카로-칸 디펜스: 클래시컬",
     "c6으로 d5를 받친 뒤 중앙에서 교환하고, 흰 칸 비숍을 폰 사슬 밖(f5)으로 먼저 꺼낸다. 안정적인 방어 오프닝이다."),
    ("Scandinavian Defense: Main Line", 6, "b", ["Scandinavian_Defense_Main_Line", "Scandinavian_Defense"],
     "스칸디나비안 디펜스",
     "1…d5로 곧바로 e4를 교환한다. 퀸이 일찍 나오지만 a5에 자리 잡아 쫓기지 않게 한다."),
    ("King's Indian Defense: Normal Variation", 8, "b", ["Kings_Indian_Defense_Normal_Variation", "Kings_Indian_Defense"],
     "킹스 인디언 디펜스",
     "중앙을 백에게 잠시 내주고 g6·Bg7로 비숍을 긴 대각선에 둔다. 캐슬링 뒤 e5나 c5로 중앙을 되받아친다."),
    ("Slav Defense: Modern Line", 10, "b", ["Slav_Defense_Modern_Line", "Slav_Defense"], "슬라브 디펜스",
     "c6으로 d5를 받쳐 퀸스 갬빗을 거절한다. 흰 칸 비숍이 갇히지 않는 것이 프렌치와의 차이다."),
]


def level_of(rating: int) -> str | None:
    for name, (lo, hi) in LEVELS.items():
        if lo <= rating <= hi:
            return name
    return None


def to_record(r) -> dict:
    return {
        "id": r.PuzzleId,
        "fen": r.FEN,
        "moves": r.Moves.split(),
        "rating": int(r.Rating),
        "themes": [t for t in r.Themes if t in SHOW_THEMES],
    }


def main(paths: list[str]) -> None:
    cols = ["PuzzleId", "FEN", "Moves", "Rating", "Popularity", "NbPlays", "Themes", "OpeningTags"]
    df = pd.concat([pd.read_parquet(p, columns=cols) for p in paths], ignore_index=True)
    total = len(df)
    # 초보자용 품질 기준: 레이팅 1500 이하, 인기도 85 이상, 500회 이상 풀림
    df = df[(df.Rating <= 1500) & (df.Popularity >= 85) & (df.NbPlays >= 500)].copy()
    df["level"] = df.Rating.map(level_of)
    df["themeset"] = df.Themes.map(set)
    print(f"퍼즐 {total:,}개 중 초보자 조건 통과 {len(df):,}개")

    (OUT / "puzzles").mkdir(parents=True, exist_ok=True)
    stats = {}
    for phase, topics in TOPICS.items():
        pdf = df[df.themeset.map(lambda s: phase in s)]
        out = {"topics": {}}
        for topic in topics:
            tdf = pdf if topic == "all" else pdf[pdf.themeset.map(lambda s: topic in s)]
            out["topics"][topic] = {}
            for level in LEVELS:
                ldf = tdf[tdf.level == level]
                pick = ldf.sample(n=min(PER_BUCKET, len(ldf)), random_state=SEED).sort_values("Rating")
                out["topics"][topic][level] = [to_record(r) for r in pick.itertuples()]
                stats[f"{phase}/{topic}/{level}"] = (len(ldf), len(pick))
        path = OUT / "puzzles" / f"{phase}.json"
        path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{path.name}: {path.stat().st_size // 1024} KB")

    for k, (avail, used) in stats.items():
        if used < PER_BUCKET:
            print(f"  부족: {k} 후보 {avail}개")

    # 대표 오프닝
    openings = json.loads((OUT / "openings.json").read_text(encoding="utf-8"))
    tagged = df[df.OpeningTags.notna()].copy()
    tagged["tagset"] = tagged.OpeningTags.map(set)
    curated = []
    for name, plies, side, tags, ko, desc in CURATED:
        line = next((o for o in openings if o["name"] == name and len(o["uci"]) == plies), None)
        if line is None:
            raise SystemExit(f"오프닝을 찾지 못함: {name} ({plies}수)")
        used_tag, pz = None, pd.DataFrame()
        for tag in tags:
            pz = tagged[tagged.tagset.map(lambda s: tag in s)]
            if len(pz) >= 20:
                used_tag = tag
                break
        pick = pz.sample(n=min(30, len(pz)), random_state=SEED).sort_values("Rating")
        curated.append({
            "eco": line["eco"], "name": name, "ko": ko, "side": side, "desc": desc,
            "pgn": line["pgn"], "uci": line["uci"], "tag": used_tag,
            "puzzles": [to_record(r) for r in pick.itertuples()],
        })
        print(f"  {ko}: {plies}수, 퍼즐 태그 {used_tag} 후보 {len(pz)}개")
    path = OUT / "openings-curated.json"
    path.write_text(json.dumps(curated, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{path.name}: {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1:])
