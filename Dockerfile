# 허깅페이스 Spaces(Docker SDK)용. 프론트엔드를 빌드해 FastAPI 서버가 함께 제공한다.

# 1단계: 프론트엔드 빌드
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npx vite build

# 2단계: 서버(Spaces는 UID 1000 사용자로 실행한다)
FROM python:3.11-slim
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/home/user/.cache/huggingface \
    PYTHONUNBUFFERED=1
WORKDIR /home/user/app

COPY --chown=user backend/requirements.txt .
RUN pip install --no-cache-dir --user -r requirements.txt

# Maia2 가중치를 이미지에 미리 받아 둔다(서버 시작이 빨라짐). 원본 학습 체크포인트(original/)는 제외.
RUN python -c "from huggingface_hub import snapshot_download; snapshot_download('shermansiu/maia2-rapid', ignore_patterns=['original/*', 'training/*'])"

COPY --chown=user backend/app ./app
COPY --chown=user --from=web /web/dist ./static

EXPOSE 7860
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
