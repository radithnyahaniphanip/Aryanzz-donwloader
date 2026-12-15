FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
RUN python3 -m pip install --break-system-packages --no-cache-dir yt-dlp yt-dlp-ejs
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY server/index.js ./server/index.js
COPY deploy/downloader/staging-render.mjs ./deploy/downloader/staging-render.mjs
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node","deploy/downloader/staging-render.mjs"]
