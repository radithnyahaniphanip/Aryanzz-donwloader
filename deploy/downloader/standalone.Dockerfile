# Build from repository root. Copy only the manifest and backend, never the website or local credentials.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg ca-certificates \
 && python3 -m pip install --break-system-packages --no-cache-dir yt-dlp yt-dlp-ejs shazamio==0.9.0 \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server/index.js server/shazam_recognize.py ./server/
ENV NODE_ENV=production PORT=3000 CONTAINER_INTERNAL_MODE=false
EXPOSE 3000
USER node
CMD ["node", "server/index.js"]
