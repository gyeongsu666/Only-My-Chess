---
title: Only My Chess
emoji: ♟️
colorFrom: green
colorTo: gray
sdk: static
app_file: index.html
pinned: false
license: gpl-3.0
short_description: 초보자를 위한 체스 학습·AI 대국 웹앱
models:
  - shermansiu/maia2-rapid
  - gyeongsu11/maia2-rapid-onnx
datasets:
  - Lichess/chess-puzzles
  - Lichess/chess-openings
  - Lichess/chess-openings-translations
---

# Only My Chess

체스 초보자를 위한 웹 소프트웨어다.

- 앱: https://huggingface.co/spaces/gyeongsu11/Only-My-Chess
- 코드: https://github.com/gyeongsu666/Only-My-Chess

- **학습**: 오프닝 12개 따라 두기, 오프닝 전술·미들게임·엔드게임 퍼즐(주제·난이도별)
- **AI 대국**: 사람처럼 두는 Maia2(레이팅 800~2000)와 대국, 수마다 점수·등급(chess.com식 10단계), 최선의 수 추천
- **저장한 대국**: 대국 저장·다시보기·복기, PGN 가져오기·내보내기

## 사용한 허깅페이스 자원

| 종류 | 이름 | 용도 |
|---|---|---|
| 모델 | [shermansiu/maia2-rapid](https://huggingface.co/shermansiu/maia2-rapid) (MIT) | AI 대국 상대, 수준별 사람의 수 예측(원본) |
| 모델 | [gyeongsu11/maia2-rapid-onnx](https://huggingface.co/gyeongsu11/maia2-rapid-onnx) (MIT) | 위 모델을 ONNX(fp16)로 변환한 것. 브라우저에서 직접 실행 |
| 데이터셋 | [Lichess/chess-puzzles](https://huggingface.co/datasets/Lichess/chess-puzzles) (CC0) | 단계·주제·난이도별 퍼즐 |
| 데이터셋 | [Lichess/chess-openings](https://huggingface.co/datasets/Lichess/chess-openings) (CC0) | 오프닝 책, 오프닝 이름, 오프닝 학습 |
| 데이터셋 | [Lichess/chess-openings-translations](https://huggingface.co/datasets/Lichess/chess-openings-translations) (CC0) | 오프닝 한국어 이름 |

서버 없이 모두 브라우저에서 돌아간다. Maia2는 [onnxruntime-web](https://onnxruntime.ai)으로, 수 평가와 추천은 [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19(GPL-3.0)로 계산한다. 저장한 대국은 브라우저(IndexedDB)에만 남는다.

## 로컬 실행

```
cd frontend && npm install && npm run dev        # http://localhost:5173
```

개발 중에는 `frontend/public/models/`의 모델 파일을 쓰고(`.env.development`), 배포 빌드는 허깅페이스 모델 저장소에서 받는다.

- 모델 다시 변환: `python scripts/export_maia2_onnx.py` (PyTorch와 결과 비교 포함)
- 학습 데이터 다시 만들기: `python scripts/build_openings.py <openings.parquet>`, `python scripts/build_learning.py <puzzles.parquet>`
- `backend/`는 초기 버전(FastAPI로 Maia2를 서빙)으로, 지금은 쓰지 않는다.
