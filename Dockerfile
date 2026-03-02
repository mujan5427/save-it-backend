# =========================
# 1️⃣ Builder Stage
# =========================
FROM node:20-bookworm-slim AS builder

RUN apt-get update -y && apt-get install -y openssl

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy prisma schema
COPY prisma ./prisma

# Generate Prisma Client
RUN pnpm prisma generate

# Copy rest of source
COPY . .

# Build
RUN pnpm run build


# =========================
# 2️⃣ Production Stage
# =========================
FROM node:20-bookworm-slim

# Set production environment
ENV NODE_ENV=production

# openssl for Prisma; chromium + deps for Puppeteer (screenshot API); curl/nc for debugging
RUN apt-get update -y && apt-get install -y --no-install-recommends \
  openssl \
  ca-certificates \
  chromium \
  curl \
  netcat-openbsd \
  postgresql-client \
  && rm -rf /var/lib/apt/lists/* \
  && test -x /usr/bin/chromium || (echo "Chromium not found" && exit 1)

# Use system Chromium instead of Puppeteer-bundled download
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000

CMD ["node", "dist/main.js"]