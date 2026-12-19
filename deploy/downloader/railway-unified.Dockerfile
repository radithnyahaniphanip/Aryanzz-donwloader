# Build from repository root; existing Scrapr Dockerfile remains unchanged.
# Railway service: scrapr-node; root directory /, Dockerfile deploy/downloader/railway-unified.Dockerfile.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg espeak-ng fonts-dejavu-core ca-certificates \
 && python3 -m pip install --break-system-packages --no-cache-dir --upgrade yt-dlp yt-dlp-ejs gallery-dl curl_cffi shazamio==0.9.0 \
 && rm -rf /var/lib/apt/lists/*
RUN gallery-dl --version && yt-dlp --version && ffmpeg -version
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server ./server
COPY integrations/scrapr-bridge/package.json ./integrations/scrapr-bridge/package.json
RUN npm install --prefix integrations/scrapr-bridge --omit=dev --no-audit --no-fund
COPY integrations/scrapr-bridge ./integrations/scrapr-bridge
ENV NODE_ENV=production
ENV PORT=8789
ENV ARYANZZ_UNIFIED_DOWNLOADER=true
ENV CONTAINER_INTERNAL_MODE=false
EXPOSE 8789
USER node
CMD ["node","integrations/scrapr-bridge/server.cjs"]
