# Build stage
FROM node:20-bookworm-slim AS builder

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy package files and Prisma schema (needed for postinstall prisma generate)
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma

# Install dependencies (postinstall runs prisma generate)
RUN pnpm install --frozen-lockfile

# Copy rest of source code
COPY . .

# Build the application
RUN pnpm run build

# Production stage
FROM node:20-bookworm-slim

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy package files and Prisma schema (required for prisma generate)
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma

# Install production dependencies only (includes prisma for generate)
RUN pnpm install --prod --frozen-lockfile

# Generate Prisma Client so .prisma/client is available at runtime
RUN pnpm prisma generate

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Expose the port the app runs on
EXPOSE 3000

# Start the application
CMD ["npm", "run", "start:prod"] 