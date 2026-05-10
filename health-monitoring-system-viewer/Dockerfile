# syntax=docker/dockerfile:1

FROM node:22.16.0-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22.16.0-bookworm-slim

ENV NODE_ENV=production
ENV PORT=8080

WORKDIR /app

COPY --chown=node:node server.mjs ./
COPY --chown=node:node --from=build /app/dist ./dist

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then((res) => process.exit(res.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
