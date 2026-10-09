# Development image shared by the `server` and `client` services.
# Installs every npm workspace (shared, server, client) once.
FROM node:22-bookworm-slim

# openssl is required by the Prisma query engine
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first for better layer caching
COPY package.json package-lock.json* ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm install --no-audit --no-fund

# Source is bind-mounted in docker-compose for hot reload; copy it anyway so
# the image also works standalone.
COPY . .
RUN npm run db:generate -w server

ENV NODE_ENV=development
