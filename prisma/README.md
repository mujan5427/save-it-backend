# Prisma + Supabase

This project uses **Prisma** for schema and migrations, and **Supabase** as the PostgreSQL database (no Prisma SaaS).

## Setup

1. Copy `.env.example` to `.env` and set:
   - `DATABASE_URL` – Supabase Postgres connection string (use direct connection, port 5432, for migrations and app)

2. Install (Prisma Client is generated automatically via `postinstall`):
   ```bash
   pnpm install
   ```
   Or run manually: `pnpm prisma:generate`

3. Apply migrations (first time or after pulling new migrations):
   ```bash
   pnpm prisma:migrate:deploy
   ```
   For local development and creating new migrations (requires DB reachable):
   ```bash
   pnpm prisma:migrate:dev
   ```
   If your Supabase DB already has tables, use `prisma migrate resolve` to baseline (see Prisma docs).

## Commands

| Script | Description |
|--------|-------------|
| `pnpm prisma:generate` | Generate Prisma Client after schema changes |
| `pnpm prisma:migrate:dev` | Create new migration and apply (dev; uses DIRECT_URL) |
| `pnpm prisma:migrate:deploy` | Apply pending migrations (CI/production) |
| `pnpm prisma:studio` | Open Prisma Studio to browse data |

## Schema and migrations

- **Schema:** `prisma/schema.prisma` – edit models here.
- **Migrations:** `prisma/migrations/` – each migration has a `migration.sql`; do not edit applied migrations.
- After changing `schema.prisma`, run `prisma migrate dev --name your_change` to create a new migration, then commit the new folder under `migrations/`.

## Deploy

- **postinstall** runs `prisma generate` after every `pnpm install`, so the generated `.prisma/client` is present before `node dist/main.js`.
- **Dockerfile** production stage copies `prisma/`, installs deps (including `prisma` CLI), runs `prisma generate`, then copies `dist/`. Ensure `DATABASE_URL` is set in the deploy environment.
- **Render / other platforms:** Build command should run `pnpm install` and `pnpm run build` (build already includes `prisma generate`). If the platform only installs production deps, `prisma` is in `dependencies` so `postinstall` can run.

## Supabase

- DB only: we use Supabase as PostgreSQL. Auth/Storage/Realtime are not used by this backend.
- Connection strings: [Supabase → Project Settings → Database](https://supabase.com/docs/guides/database/connecting-to-postgres).
