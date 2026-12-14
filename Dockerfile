FROM node:24-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# 前端打包；資料若沒有一起 COPY 進來（data/ 預設被 .dockerignore 排除），就從 GitHub Release 下載
ARG DATA_URL
RUN npm run build && npm run fetch-data && npm prune --omit=dev

ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["node", "server/index.js"]
