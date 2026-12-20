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
| 모델 | [shermansiu/maia2-rapid](https://huggingface.co/shermansiu/maia2-rapid) (MIT) | AI 대국 상대(원본) |
| 모델 | [gyeongsu11/maia2-rapid-onnx](https://huggingface.co/gyeongsu11/maia2-rapid-onnx) (MIT) | 위 모델을 ONNX(fp16)로 변환한 것. 브라우저에서 직접 실행 |
| 데이터셋 | [Lichess/chess-puzzles](https://huggingface.co/datasets/Lichess/chess-puzzles) (CC0) | 단계·주제·난이도별 퍼즐 |
| 데이터셋 | [Lichess/chess-openings](https://huggingface.co/datasets/Lichess/chess-openings) (CC0) | 오프닝 책, 오프닝 이름, 오프닝 학습 |
| 데이터셋 | [Lichess/chess-openings-translations](https://huggingface.co/datasets/Lichess/chess-openings-translations) (CC0) | 오프닝 한국어 이름 |

서버 없이 모두 브라우저에서 돌아간다. Maia2는 [onnxruntime-web](https://onnxruntime.ai)으로, 수 평가와 추천은 [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19(GPL-3.0)로 계산한다. 저장한 대국은 브라우저(IndexedDB)에만 남는다.

## 로컬 실행

Node.js 20 이상이 필요하다.

```
cd frontend
npm install
npm run dev        # http://localhost:5173
```

배포본과 똑같이 동작한다. Maia2 모델(약 43MB)은 처음 AI 대국을 열 때 허깅페이스 모델 저장소에서 받아 브라우저에 저장한다. 서버나 API 키는 필요 없다.

- 배포용 빌드: `npm run build` → `frontend/dist`를 허깅페이스 Static Space에 올린다.
- 모델을 로컬 파일로 쓰려면 `frontend/public/models/`에 onnx 파일을 두고 `frontend/.env.development.local`에 `VITE_MAIA_MODEL_URL=/models/maia2-rapid-fp16.onnx`를 적는다.
- 모델 다시 변환: `python scripts/export_maia2_onnx.py` (PyTorch와 결과 비교 포함)
- 학습 데이터 다시 만들기: `python scripts/build_openings.py <openings.parquet>`, `python scripts/build_learning.py <puzzles.parquet>`
- `backend/`와 `Dockerfile`은 초기 버전(FastAPI로 Maia2를 서빙하는 Docker Space)으로, 무료 계정에서 Docker Space를 쓸 수 없어 브라우저 실행으로 바꾼 뒤로는 쓰지 않는다.

## 문서

- `설계서.md`: 기능·구조 설계
- `개발기록.md`: 생성형 AI와 개발한 과정(요청 → AI 작업 → 후보 → 선택·근거)
- `docs/screens/`: 디자인 개편 전후 화면
