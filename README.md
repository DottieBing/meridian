# Meridian

Business intelligence, website investigation and prospecting platform.
Local-first, open-source stack, no paid APIs required.

## Layout

- `apps/web` - frontend
- `apps/api` - HTTP API
- `apps/worker` - background jobs
- `packages/db` - schema and migrations
- `packages/shared` - shared types and schemas
- `packages/engines/*` - one package per intelligence engine

## Setup

1. Install Node 22+, pnpm, PostgreSQL 17+
2. In the new database, run once: `CREATE EXTENSION IF NOT EXISTS pg_trgm;`
3. `cp .env.example .env`
4. `pnpm install`

## Optional settings

- `OVERTURE_MAX_MB` (default 150): the most one search may download from Overture. Raise it in `.env` for big areas.
