# Phase 0: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A monorepo where `npm run dev` starts a Next.js page that shows "Connected" because the Node API reached PostgreSQL, with the full database schema migrated and a one-command quality check.

**Architecture:** npm-workspaces monorepo (`apps/web`, `apps/api`, `packages/shared`, root `prisma/`). The browser only calls `/api/*`; Next.js rewrites that to the Fastify API, so there is one origin. Prisma owns the schema and migrations; PostgreSQL runs in Docker for development.

**Tech Stack:** Node 22, TypeScript (strict), npm workspaces, Next.js (App Router), Fastify, Prisma, PostgreSQL 16 (Docker), zod, Vitest, ESLint, Prettier.

**Spec:** `docs/superpowers/specs/2026-11-19-client-manager-design.md` and `docs/TECHNICAL.md` (Sections 1-4, 11 Phase 0).

## Global Constraints

- Node 22, TypeScript `strict: true` everywhere; ES modules.
- Stack is fixed by the user: Next.js + Node.js API + PostgreSQL. No other backend or database.
- Web app never touches the database; only `apps/api` imports Prisma.
- Money columns are `numeric(12,2)` (`Decimal`); ids are uuid; every table has `created_at`, `updated_at`; clients, policies, deals also have `deleted_at`.
- Only `clients.name` is required so far; all other business fields nullable (final compulsory fields are decided in Phases 2-3).
- `profit = sell_price - buy_price - sum(expenses)`: calculated, never stored.
- `renewal_status` values: `follow_up | promised | renewed | lost | other`, default `follow_up`.
- Local PostgreSQL 17 already runs on this machine at 5432, so the Docker database maps to host port **5433**.
- Secrets only in `.env` (gitignored); `.env.example` is committed.
- Commits use conventional commit messages and end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Database unreachable: `/api/health` returns HTTP 503 with `{ ok: false }`, the server stays up (test in Task 4).
- Missing or malformed env (`DATABASE_URL`, `PORT`): API fails at startup with a clear message naming the variable (Task 3).
- Mobile numbers with leading zeros or `+91` prefix must survive storage unchanged, so `mobile` is text (Task 2).
- Several policies/vehicles with no `policy_no` / `reg_no` must be allowed (unique only when present), since the real sheet has gaps (Task 2).
- Profit when a deal has no expenses or no sell price yet returns `null`/correct value, not `NaN` (Task 2).

---

## File Structure

```
package.json                  root workspaces + scripts
tsconfig.base.json            shared strict TS config
eslint.config.js, .prettierrc
.gitignore, .env.example
docker-compose.dev.yml        postgres:16 on host port 5433
prisma/schema.prisma          full schema (Task 2)
packages/shared/src/index.ts  calcProfit, env schema
apps/api/src/{env,db,app,server}.ts
apps/web/app/{layout,page}.tsx, next.config.ts, lib/health.ts
```

---

### Task 1: Repository scaffold and tooling

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `.gitignore`, `.env.example`, `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`, `packages/shared/src/index.test.ts`

**Interfaces:**
- Produces: workspaces `@cm/shared`, `@cm/api`, `@cm/web`; root scripts `typecheck`, `lint`, `test`, `check` (runs all three), `dev`.
- Produces: `export const APP_NAME = "Client Manager"` in `@cm/shared` (smoke export).

- [ ] **Step 1: `git init` in `E:\insurance-crm`, add `.gitignore`** (node_modules, .env, .next, dist, uploads/, coverage) and commit the existing `docs/` and both PDFs as the first commit.
- [ ] **Step 2: Write the failing test** `packages/shared/src/index.test.ts`: `expect(APP_NAME).toBe("Client Manager")`.
- [ ] **Step 3: Run** `npx vitest run` in `packages/shared`. Expected: FAIL (module not found).
- [ ] **Step 4: Create root `package.json`** (`"private": true`, `"workspaces": ["apps/*","packages/*"]`, scripts above), `tsconfig.base.json` (strict, ES2022, `moduleResolution: bundler`), flat ESLint config (typescript-eslint recommended) and Prettier config; create `@cm/shared` with `APP_NAME`. Install `typescript vitest eslint typescript-eslint prettier concurrently` at root.
- [ ] **Step 5: Run** `npm run check`. Expected: typecheck, lint and the smoke test all PASS.
- [ ] **Step 6: Commit** `chore: scaffold monorepo and tooling`.

### Task 2: Database schema, migration, and profit helper

**Files:**
- Create: `docker-compose.dev.yml`, `prisma/schema.prisma`, `prisma/migrations/*` (generated), `packages/shared/src/profit.ts`, `packages/shared/src/profit.test.ts`, `apps/api/test/schema.test.ts`
- Modify: `.env.example` (`DATABASE_URL=postgresql://cm:cm@localhost:5433/clientmanager`), `packages/shared/src/index.ts` (re-export)

**Interfaces:**
- Produces: `calcProfit(input: { sellPrice: number | null; buyPrice: number | null; expenses: number[] }): number | null` in `@cm/shared`. Returns `null` unless both prices are present.
- Produces: Prisma models `User, Client, Vehicle, Policy, FollowUp, VehicleDeal, DealExpense, Attachment, Setting` matching `docs/TECHNICAL.md` Section 4 (table and column names there are authoritative; map to snake_case with `@@map`/`@map`). `Policy.renewalOf` self-relation; `VehicleDeal` has `sellerClientId?`, `buyerClientId?` plus `sellerName?/sellerMobile?/buyerName?/buyerMobile?`; `Attachment` has `dealId?` and `policyId?`.
- Constraints in schema: `vehicles.reg_no` and `policies.policy_no` `@unique` (nullable, so many nulls allowed); `mobile`, `alt_mobile` are `String`; indexes listed in TECHNICAL.md Section 4.

- [ ] **Step 1: Write failing tests** in `profit.test.ts`: `calcProfit({sellPrice:260000,buyPrice:200000,expenses:[15000,7000,3000]})` equals `35000`; no expenses gives `sell - buy`; `sellPrice: null` returns `null`; `buyPrice: null` returns `null`.
- [ ] **Step 2: Run** `npx vitest run profit` in `packages/shared`. Expected: FAIL.
- [ ] **Step 3: Implement `calcProfit`** in `profit.ts`; run again. Expected: PASS.
- [ ] **Step 4: Add `docker-compose.dev.yml`** (service `db`: `postgres:16`, user/password `cm`, database `clientmanager`, port `5433:5432`, named volume) and run `docker compose -f docker-compose.dev.yml up -d`. Expected: container healthy.
- [ ] **Step 5: Write failing DB test** `apps/api/test/schema.test.ts` (uses Prisma against `DATABASE_URL`): (a) inserting two vehicles with `regNo: null` succeeds; (b) inserting two policies with the same `policyNo` throws a unique violation; (c) a client with `mobile: "+919920732667"` and another with `"09920732667"` read back exactly as stored; (d) a policy created with only `clientId` and `vehicleId` defaults `renewalStatus` to `follow_up`; (e) a deal with `sellerName` only (no client) is accepted. Clean up rows after each test.
- [ ] **Step 6: Run** it. Expected: FAIL (no client/schema).
- [ ] **Step 7: Write `prisma/schema.prisma`**, install `prisma @prisma/client`, run `npx prisma migrate dev --name init`. Add a trigram/search index via raw SQL in the migration only if the `pg_trgm` extension is created in the same migration.
- [ ] **Step 8: Run** `npx vitest run` in `apps/api`. Expected: all five DB tests PASS.
- [ ] **Step 9: Commit** `feat: database schema, initial migration, profit helper`.

### Task 3: API skeleton with validated environment

**Files:**
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/src/env.ts`, `apps/api/src/db.ts`, `apps/api/src/server.ts`, `apps/api/src/env.test.ts`

**Interfaces:**
- Produces: `loadEnv(source: Record<string, string | undefined>): { DATABASE_URL: string; PORT: number; NODE_ENV: "development" | "test" | "production" }` in `env.ts`. Throws `Error` whose message names each invalid variable. Default `PORT` is `4000`.
- Produces: `prisma` singleton exported from `db.ts`.

- [ ] **Step 1: Write failing tests** in `env.test.ts`: missing `DATABASE_URL` throws with message containing `DATABASE_URL`; `PORT: "abc"` throws containing `PORT`; valid input returns `PORT` as number `4000` by default; a non-postgres URL (`mysql://...`) throws containing `DATABASE_URL`.
- [ ] **Step 2: Run** `npx vitest run env` in `apps/api`. Expected: FAIL.
- [ ] **Step 3: Implement `loadEnv`** with zod; implement `db.ts` and a `server.ts` that calls `loadEnv(process.env)` and listens (health route comes in Task 4). Install `fastify zod @prisma/client tsx dotenv`.
- [ ] **Step 4: Run** tests. Expected: PASS. Then run `npx tsx src/server.ts` with `DATABASE_URL` unset. Expected: exits non-zero printing the `DATABASE_URL` message.
- [ ] **Step 5: Commit** `feat(api): server skeleton with validated env`.

### Task 4: Health endpoint

**Files:**
- Create: `apps/api/src/app.ts`, `apps/api/test/health.test.ts`
- Modify: `apps/api/src/server.ts` (use `buildApp`)

**Interfaces:**
- Consumes: `prisma` from `db.ts`.
- Produces: `buildApp(deps: { prisma: Pick<PrismaClient, "$queryRaw"> }): FastifyInstance` and route `GET /api/health` returning `200 { ok: true, db: "up" }` or `503 { ok: false, db: "down" }`.

- [ ] **Step 1: Write failing tests** using `app.inject`: with the real Prisma, `GET /api/health` is `200` and body `{ ok: true, db: "up" }`; with a stub whose `$queryRaw` rejects, it is `503` with `{ ok: false, db: "down" }` and a following second request still gets a response (server did not crash); unknown route `/api/nope` is `404` JSON.
- [ ] **Step 2: Run** `npx vitest run health`. Expected: FAIL.
- [ ] **Step 3: Implement `buildApp`** with the health route; wire `server.ts` to it. Never include the DB error text in the response; log it server-side.
- [ ] **Step 4: Run** tests. Expected: PASS.
- [ ] **Step 5: Run** `npm run dev -w apps/api` and `curl http://localhost:4000/api/health`. Expected: `{"ok":true,"db":"up"}`.
- [ ] **Step 6: Commit** `feat(api): health endpoint reporting database status`.

### Task 5: Next.js mobile shell and one-command dev

**Files:**
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/next.config.ts`, `apps/web/app/layout.tsx`, `apps/web/app/page.tsx`, `apps/web/lib/health.ts`, `apps/web/lib/health.test.ts`, `README.md`
- Modify: root `package.json` (`dev` script)

**Interfaces:**
- Consumes: API `GET /api/health`.
- Produces: `getHealthLabel(fetcher?: typeof fetch): Promise<"Connected" | "Database down" | "API unreachable">` in `lib/health.ts`.
- `next.config.ts` rewrites `/api/:path*` to `http://localhost:4000/api/:path*` (target from `API_URL` env, default that value).

- [ ] **Step 1: Write failing tests** in `health.test.ts` with an injected fake fetcher: `200 {ok:true}` gives `"Connected"`; `503 {ok:false}` gives `"Database down"`; a fetcher that throws gives `"API unreachable"`; a `200` with non-JSON body gives `"API unreachable"`.
- [ ] **Step 2: Run** `npx vitest run` in `apps/web`. Expected: FAIL.
- [ ] **Step 3: Implement `getHealthLabel`**; create the Next.js app (App Router, TypeScript). `layout.tsx` sets `<meta name="viewport" content="width=device-width, initial-scale=1">` and title "Client Manager". `page.tsx` is a client component showing the label in a centered, phone-width card. Install `next react react-dom`.
- [ ] **Step 4: Root `dev` script** runs the API and web together with `concurrently`. Add a `README.md` with: prerequisites, `docker compose -f docker-compose.dev.yml up -d`, copy `.env.example` to `.env`, `npx prisma migrate dev`, `npm run dev`, `npm run check`.
- [ ] **Step 5: Run** `npm run dev`, open `http://localhost:3000`. Expected: page shows "Connected". Stop the Docker database and reload. Expected: "Database down" and the API process still alive.
- [ ] **Step 6: Run** `npm run check`. Expected: typecheck, lint, and all tests PASS.
- [ ] **Step 7: Commit** `feat(web): mobile shell showing API and database status`.

---

## Self-Review

- **Spec coverage:** Phase 0 deliverable in TECHNICAL.md Section 11 (repo, TypeScript, lint, Docker dev DB, Prisma schema and migrations, check script, blank app connected to DB) maps to Tasks 1, 2, 5. Profit rule, uniqueness with gaps, text mobiles, soft-delete columns, renewal fields are in Task 2. Auth, UI shell, deploy, backups belong to later phases by design.
- **Type consistency:** `calcProfit`, `loadEnv`, `buildApp`, `getHealthLabel`, ports 4000 (API), 3000 (web), 5433 (DB) are used identically across tasks.
- **Review Focus** each has a test: DB down (Task 4), bad env (Task 3), leading-zero mobiles and nullable uniques (Task 2), null-profit (Task 2).
