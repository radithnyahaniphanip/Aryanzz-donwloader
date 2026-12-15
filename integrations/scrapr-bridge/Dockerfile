FROM node:22-bookworm-slim
# Rebuild with the current yt-dlp JavaScript challenge runtime dependencies.
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg espeak-ng fonts-dejavu-core ca-certificates \
    && python3 -m pip install --break-system-packages --no-cache-dir --upgrade yt-dlp yt-dlp-ejs curl_cffi \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server.cjs youtube-mp4.cjs youtube-audio.cjs ai-video-stitch.cjs media-object-store.cjs creative-fallback.cjs THIRD_PARTY_LICENSE.md ./
ENV NODE_ENV=production
ENV PORT=8789
EXPOSE 8789
USER node
CMD ["node","server.cjs"]
