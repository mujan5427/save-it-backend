# Build stage
FROM node:20-bookworm-slim AS builder

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Playwright browser binaries path (copied to production image)
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Copy package files and Prisma schema (needed for postinstall prisma generate)
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma

# Install dependencies (postinstall runs prisma generate)
RUN pnpm install --frozen-lockfile

# Copy rest of source code
COPY . .

# Build the application
RUN pnpm run build

# Install Playwright browsers + OS deps (Chromium)
# Needed for Crawlee PlaywrightCrawler at runtime on Render.
RUN pnpm exec playwright install --with-deps chromium

# Production stage
FROM node:20-bookworm-slim

# Crawlee Snapshotter needs `ps` for memory/CPU monitoring (spawn ps ENOENT otherwise)
RUN apt-get update && apt-get install -y --no-install-recommends procps && rm -rf /var/lib/apt/lists/*

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Keep Playwright browsers in a known location
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Copy package files and Prisma schema (required for prisma generate)
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma

# Install production dependencies only (includes prisma for generate)
RUN pnpm install --prod --frozen-lockfile

# Generate Prisma Client so .prisma/client is available at runtime
RUN pnpm prisma generate

# Install OS dependencies required by Playwright/Chromium (no browser download here)
RUN pnpm exec playwright install-deps chromium

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Copy Playwright browsers from builder stage
COPY --from=builder /ms-playwright /ms-playwright

# Expose the port the app runs on
EXPOSE 3000

# Start the application
CMD ["npm", "run", "start:prod"] 