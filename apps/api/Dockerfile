FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/api-client/package.json packages/api-client/package.json
RUN npm ci --workspace @jogo/api --include-workspace-root
COPY packages/api-client packages/api-client
COPY apps/api apps/api
RUN npm run build -w @jogo/api
ENV NODE_ENV=production
USER node
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
