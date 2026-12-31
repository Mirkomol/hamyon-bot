# syntax=docker/dockerfile:1

# --- 1. TinyASR: kutubxona, bizning kichik CLI va o'zbek modeli ---
FROM rust:1-bookworm AS asr
ARG TINYASR_COMMIT=c2e03f26442ab2e4b9e14c3919a85eede2f86d84
WORKDIR /tinyasr
# Repoda 75 tilning modeli bor; faqat keraklisini yuklab olamiz.
RUN git init -q . \
 && git remote add origin https://github.com/dkaraush/tinyasr.git \
 && git sparse-checkout set --no-cone '/*' '!/models/*' '/models/uz.tzf.gz' '/models/silero_vad.onnx.gz' \
 && git fetch -q --depth 1 --filter=blob:none origin "$TINYASR_COMMIT" \
 && git checkout -q FETCH_HEAD
RUN cargo build --release --features c-api
COPY asr/hamyon_asr.c .
RUN gcc -O2 -Iinclude hamyon_asr.c target/release/libtinyasr.a -lpthread -ldl -lm -o /hamyon-asr \
 && mkdir /models \
 && gunzip -c models/uz.tzf.gz > /models/uz.tzf \
 && gunzip -c models/silero_vad.onnx.gz > /models/silero_vad.onnx

# --- 2. TypeScript'ni yig'ish ---
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# --- 3. Ishga tushadigan image ---
FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg tesseract-ocr tesseract-ocr-uzb tesseract-ocr-rus tesseract-ocr-eng ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=asr /hamyon-asr /usr/local/bin/hamyon-asr
COPY --from=asr /models /app/models
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
ENV NODE_ENV=production DATA_DIR=/app/data MODELS_DIR=/app/models
RUN mkdir /app/data && chown node:node /app/data
USER node
CMD ["node", "dist/index.js"]
