# =========================
# 1️⃣ Builder Stage
# =========================
FROM node:20-bookworm-slim AS builder

# Enable pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy lock + package first (better caching)
COPY package.json pnpm-lock.yaml ./

# Install all deps (includes devDependencies)
RUN pnpm install --frozen-lockfile

# Copy prisma schema
COPY prisma ./prisma

# Generate Prisma Client
RUN pnpm prisma generate

# Copy rest of source code
COPY . .

# Build NestJS
RUN pnpm run build


# =========================
# 2️⃣ Production Stage
# =========================
FROM node:20-bookworm-slim

WORKDIR /app

# Copy only what is needed from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package.json ./package.json

# Expose port
EXPOSE 3000

# Start app
CMD ["node", "dist/main.js"]