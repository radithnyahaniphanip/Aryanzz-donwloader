FROM node:22-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server.cjs THIRD_PARTY_LICENSE.md ./
ENV NODE_ENV=production
ENV PORT=8789
EXPOSE 8789
USER node
CMD ["node","server.cjs"]
