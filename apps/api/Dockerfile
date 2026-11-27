# API image. Build from the repo root:
#   docker build -f apps/api/Dockerfile -t crm-api .
# On start it applies pending database migrations, then serves on $PORT (default 4000).
FROM node:22-bookworm-slim

# Prisma's query engine needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /repo

# Install dependencies first so code changes don't redo this layer.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-audit --no-fund

COPY tsconfig.base.json ./
COPY prisma prisma
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npx prisma generate --schema prisma/schema.prisma

ENV NODE_ENV=production \
    PORT=4000 \
    UPLOAD_DIR=/data/uploads
WORKDIR /repo/apps/api
EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy --schema ../../prisma/schema.prisma && exec node --import tsx src/server.ts"]
