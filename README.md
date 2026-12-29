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
- `TAVILY_API_KEY`: finds owners on social media and the web. Free key from app.tavily.com, 1,000 searches a month.
- `BRAVE_API_KEY`: used instead when there is no Tavily key.
- `COMPANIES_HOUSE_API_KEY`: free key for directors of UK businesses, from developer.company-information.service.gov.uk.
- `OWNER_SEARCH_MONTHLY` (default 950): Meridian stops searching for owners at this many searches a month.
