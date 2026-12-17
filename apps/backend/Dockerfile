# Backend de gradIA chat — Node 24 + Hono. Contexto de build: raíz del repositorio.
FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json
COPY apps/frontend/package.json ./apps/frontend/package.json

RUN npm ci

COPY apps/backend/tsconfig.json ./apps/backend/tsconfig.json
COPY apps/backend/scripts ./apps/backend/scripts
COPY apps/backend/src ./apps/backend/src

RUN npm run build -w @gradia/backend

FROM node:24-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/package.json
COPY apps/frontend/package.json ./apps/frontend/package.json

RUN npm ci --omit=dev -w @gradia/backend --include-workspace-root \
  && npm cache clean --force

COPY --from=build /app/apps/backend/dist ./apps/backend/dist
COPY apps/backend/certs ./apps/backend/certs

USER node
EXPOSE 8080

CMD ["node", "apps/backend/dist/index.js"]
