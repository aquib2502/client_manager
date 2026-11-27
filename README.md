# Client Manager

Mobile-first app for insurance renewals and second-hand vehicle deals.
Next.js (web) + Node/Fastify (API) + PostgreSQL (Prisma). See `docs/` for the design,
technical documentation and build plans.

## Prerequisites

- Node 22+, npm 10+
- Docker (for the development database)

## First-time setup

```bash
npm install
docker compose -f docker-compose.dev.yml up -d --wait   # PostgreSQL on localhost:5433
cp .env.example .env
npm run db:migrate -w @cm/api                           # creates all tables
# also create the test database once:
#   docker exec insurance-crm-db-1 psql -U cm -d clientmanager -c "CREATE DATABASE clientmanager_test"
#   DATABASE_URL=postgresql://cm:cm@localhost:5433/clientmanager_test npm run db:deploy -w @cm/api
```

## Run

```bash
npm run dev     # API on :4000, web on :3000
```

Open http://localhost:3000. The page shows **Connected** when the API can reach the database,
**Database down** if PostgreSQL is stopped, and **API unreachable** if the API is not running.

## Quality check

```bash
npm run check   # typecheck + lint + all tests (database must be running)
```

## Layout

```
apps/web         Next.js screens (calls /api/*, proxied to the API)
apps/api         Fastify API, Prisma client, tests
packages/shared  Code shared by both (e.g. profit calculation)
prisma/          schema.prisma and migrations
docs/            design spec, technical documentation, plans
```
"# client_manager" 
