# Client Manager: Technical Documentation

Status: draft, 2026-11-24. Companion to `docs/superpowers/specs/2026-11-19-client-manager-design.md` (the "why" and decisions). This file is the "how we start building".

**Assumptions to confirm (VPS details not yet given):** Ubuntu 22.04/24.04 VPS, Docker allowed, a domain with HTTPS available. If any is false, only Section 9 (Deployment) changes.

---

## 1. Stack

| Layer            | Choice                                                           | Why                                                              |
| ---------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| Frontend         | Next.js (App Router) + React + TypeScript                        | User's choice; PWA-installable, mobile-first                     |
| UI               | Tailwind CSS + shadcn/ui (Radix)                                 | Fast, accessible, big touch targets                              |
| Forms/validation | react-hook-form + zod (schemas shared with API)                  | Quick entry, one source of validation truth                      |
| Data fetching    | TanStack Query                                                   | Caching, optimistic updates, offline-tolerant                    |
| Backend          | Node.js 22 + Fastify (or Express) + TypeScript                   | User's choice of Node; Fastify gives schema validation and speed |
| ORM / migrations | Prisma                                                           | Typed queries, migrations in git                                 |
| Database         | PostgreSQL 16                                                    | Relational model, user's choice                                  |
| Excel            | ExcelJS (read and write .xlsx)                                   | Streams, keeps dates and formats                                 |
| Images           | sharp                                                            | Resize phone photos to web size + thumbnails                     |
| Auth             | Single user, argon2 password hash, httpOnly session cookie       | One person, no OAuth needed                                      |
| Tests            | Vitest (unit), Supertest (API), Playwright (mobile viewport E2E) |                                                                  |
| Deploy           | Docker Compose + Caddy (auto HTTPS)                              | One command on the VPS                                           |

## 2. Repository layout (monorepo, npm workspaces)

```
insurance-crm/
  apps/
    web/            Next.js app (UI only, no direct DB access)
    api/            Node API (all business logic, DB, files, Excel)
  packages/
    shared/         zod schemas + TS types used by both apps
  prisma/           schema.prisma, migrations/, seed.ts
  deploy/           docker-compose.yml, Caddyfile, backup.sh, restore.md
  docs/             this file, design spec
  uploads/          (gitignored) dev file storage
```

`web` talks only to `/api/*`. In production Next.js (or Caddy) proxies `/api` to the Node API, so browser sees one origin: no CORS, simple cookie session.

## 3. Database schema (PostgreSQL via Prisma)

All tables: `id` (uuid), `created_at`, `updated_at`. Money = `numeric(12,2)`. Only fields marked **required** are mandatory; everything else nullable. Final required set to be confirmed when forms are built (see 11).

```
users            id, password_hash                       -- exactly one row
clients          id, name (required), mobile, alt_mobile, email, address, notes
vehicles         id, reg_no (unique, nullable), make_model, reg_year, fuel, cc_gvw,
                 seating, engine_no, chassis_no, kind (car|bike|commercial|other)
policies         id, client_id FK, vehicle_id FK, renewal_of FK(policies, nullable),
                 policy_type (New|Rollover), lob, insurer, product, sub_product,
                 policy_no (unique, nullable), proposal_no,
                 login_date, issuance_date, start_date, end_date, due_date,
                 net_premium, gst_amt, gross_premium, sum_assured,
                 od_premium, tp_premium, ncb_percent, commission_based_on,
                 credited_premium, payment_mode, premium_payment_mode,
                 premium_payment_term, policy_term,
                 associate_code, associate_name, rm_sa_name, bm_name,
                 policy_copy_status, issue_status,
                 renewal_status (follow_up|promised|renewed|lost|other) default follow_up,
                 notes
follow_ups       id, policy_id FK, date, note, outcome, next_reminder_date
vehicle_deals    id, vehicle_id FK, status (in_stock|sold),
                 seller_client_id FK null, seller_name, seller_mobile,
                 buy_date, buy_price,
                 buyer_client_id FK null, buyer_name, buyer_mobile,
                 sell_date, sell_price, notes
deal_expenses    id, deal_id FK, date, amount, category, note
attachments      id, deal_id FK null, policy_id FK null, path, thumb_path,
                 mime, size_bytes, caption
settings         key, value                              -- e.g. today_window_days = 30
```

Notes:

- The 46 Excel columns map 1:1 into `clients`, `vehicles`, `policies` (see Section 6). Excel "Remarks" becomes `policies.notes`; the second "Status" column ("follow up") becomes `renewal_status`.
- `profit` is **computed**, never stored: `sell_price - buy_price - SUM(deal_expenses.amount)`.
- Renewal = new `policies` row with `renewal_of` set; old row gets `renewal_status = renewed`.
- Indexes: `clients(mobile)`, `clients(lower(name))`, `vehicles(reg_no)`, `policies(due_date)`, `policies(renewal_status, due_date)`, `follow_ups(next_reminder_date)`, trigram index on names for search.
- Deleting a client with policies or deals is blocked (or soft-deleted) to prevent accidental data loss. Add `deleted_at` to clients/policies/deals; "Delete" in UI = soft delete with undo.

## 4. API (REST, JSON, all under `/api`, all require session except login)

```
POST   /auth/login            { password }            -> sets cookie
POST   /auth/logout
GET    /auth/me

GET    /today                  -> { reminders[], dueSoon[], overdue[] }   (window from settings)
GET    /search?q=              -> clients, vehicles, policies (reg no, name, mobile, policy no)

CRUD   /clients                GET list (q, page), GET :id, POST, PATCH :id, DELETE :id
CRUD   /vehicles
CRUD   /policies               filters: status, dueFrom, dueTo, insurer, clientId
POST   /policies/:id/renew     -> creates next-term policy, marks old as renewed
CRUD   /policies/:id/follow-ups   (POST also updates policy.renewal_status + next reminder)
CRUD   /deals                  filters: status, q
CRUD   /deals/:id/expenses
POST   /attachments            multipart (dealId|policyId); returns id, url, thumbUrl
GET    /attachments/:id/file   (authenticated streaming, not a public folder)
DELETE /attachments/:id

POST   /import/preview         multipart .xlsx -> mapping + counts + problem rows (writes nothing)
POST   /import/commit          { importId } -> applies, returns created/updated/skipped report
GET    /export/policies.xlsx   original 46-column layout
GET    /export/deals.xlsx      deals + expenses + profit

GET/PUT /settings
```

Conventions: zod validation at the edge, consistent error shape `{ error: { code, message, fields? } }`, pagination `?page&pageSize`, ISO dates, all list endpoints sorted deterministically.

## 5. Today screen logic

```
reminders = follow_ups where next_reminder_date <= today
            and policy.renewal_status not in (renewed, lost)   -- latest follow-up per policy only
dueSoon   = policies where due_date between today and today + N days
            and renewal_status not in (renewed, lost)           -- N from settings, default 30
overdue   = policies where due_date < today and renewal_status not in (renewed, lost)
order     = overdue first, then by date ascending
```

Manual status edits stick until the next follow-up is added, which then sets status. Each row exposes `tel:` and `https://wa.me/<number>` links.

## 6. Excel import / export

**Import pipeline** (`apps/api/src/import/`):

1. Upload `.xlsx`, read with ExcelJS, header row = row 1.
2. Auto-map the known 46 headers (case/space-insensitive; note the sheet has two "Status" columns and a trailing space in "Remarks "). Unknown columns are shown for manual mapping or ignored with a warning.
3. Normalise: Excel dates to real dates, mobile to digits only, numbers like `0`/blank handled, `CC/GVW` kept as text (values like `798/2120` exist).
4. Dedupe: client by `mobile`, fallback exact `lower(name)`, otherwise new client; vehicle by `reg_no`; policy by `policy_no`.
5. **Preview** returns counts (to create / update / skip) and per-row problems. Nothing is written.
6. **Commit** runs in one DB transaction; returns a report. Bad rows never silently dropped.

**Export**: write the same 46 columns in the same order from policy + client + vehicle joins so a re-import is lossless; deals export is a separate workbook with expenses and computed profit.

Test fixture: the real `Asif_Renewal 2026.xlsx` (79 rows; known: 20 rows without mobile/email, 3 without name, all Motor).

## 7. Files and photos

- Stored on VPS disk under `/data/uploads/<yyyy>/<mm>/<uuid>.<ext>`; DB holds metadata only.
- On upload: sharp resizes to max 1600px (JPEG ~80%) and creates a 320px thumbnail; originals optionally kept for documents (PDF).
- Limits: 15 MB per file, images + PDF only. Served only through the authenticated endpoint.
- Phone flow: `<input type="file" accept="image/*" capture>` for camera, multiple select for gallery.

## 8. Mobile-first UI plan

- Bottom tab bar: **Today · Clients · Policies · Deals · More**; floating **+** (Add client / policy / deal / follow-up).
- Design at 360px width first; touch targets >= 44px; no horizontal scroll; forms in sections with "More details" collapsed.
- Quick-add flows: client needs only name + phone; deal needs vehicle + buy price; follow-up is one note + next date picker (shortcuts: tomorrow, +3 days, +1 week).
- Detail pages: key facts on top, big **Call / WhatsApp / Add follow-up** row.
- PWA: web manifest + service worker so it installs to the home screen; offline shows cached screens and queues nothing risky in v1 (read-only offline).
- Accessibility: contrast AA, labelled inputs, numeric keyboards (`inputmode`) for phone and money.

## 9. Deployment (VPS)

`deploy/docker-compose.yml` services: `caddy` (HTTPS, reverse proxy), `web`, `api`, `db` (postgres:16, volume `pgdata`). Volumes: `pgdata`, `uploads`.

```
Browser --HTTPS--> Caddy --/--> web (Next.js)
                         --/api--> api (Node) --> db (Postgres) + uploads volume
```

- Secrets in `.env` on the server (never in git): `DATABASE_URL`, `SESSION_SECRET`.
- First-run: `docker compose up -d`, `npx prisma migrate deploy`, `npm run set-password` (CLI sets/reset the single login).
- Firewall: only 80/443 (and SSH) open; Postgres not exposed.
- Updates: `git pull && docker compose build && docker compose up -d`.

## 10. Backups

- Nightly cron: `pg_dump` (compressed) + `tar` of the uploads folder into `/backups/`, keep 14 daily + 8 weekly.
- **Open decision:** copy off the VPS (rclone to Google Drive/S3 recommended; otherwise a disk failure loses everything).
- `deploy/restore.md` documents restore, and we test a restore once before going live.

## 11. Build order (phases, each ends in something usable)

| Phase                    | Deliverable                                                                                                  | Done when                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| 0. Foundation            | Repo, workspaces, TS, lint, Docker dev stack (db), Prisma schema + migrations, CI script (typecheck + tests) | `npm run dev` shows a blank app talking to the DB    |
| 1. Auth + shell          | Login, session, mobile layout shell, bottom tabs, PWA manifest                                               | You can log in on a phone                            |
| 2. Clients + vehicles    | CRUD, search, quick-add, call/WhatsApp links                                                                 | Add and find a client in under 20 seconds            |
| 3. Policies + follow-ups | Policy CRUD, follow-up log, renewal action, status                                                           | A full renewal cycle works by hand                   |
| 4. Today screen          | Reminders, due soon, overdue, settings window                                                                | Home screen replaces opening Excel                   |
| 5. Excel import/export   | Preview, commit, report, 46-column export                                                                    | The real 79-row sheet imports and re-exports cleanly |
| 6. Vehicle deals         | Deals, expenses, profit, attachments + photos                                                                | A real bike deal recorded end to end                 |
| 7. Polish + hardening    | Empty/error states, undo delete, performance, a11y pass                                                      | Passes the mobile E2E suite                          |
| 8. Deploy + backups      | VPS stack, HTTPS, nightly backups, restore tested, go live                                                   | You use it daily; Excel is retired                   |

Rough effort: phases 0-4 are the core (about half the work); 5 and 6 are the next biggest.

## 12. Testing strategy

- **Unit:** premium/profit maths, date and phone normalisation, dedupe rules, Today query logic.
- **API (Supertest + test DB):** every endpoint, auth required, validation errors, transactional import rollback.
- **Import golden test:** import `Asif_Renewal 2026.xlsx` -> assert counts (79 policies) -> export -> re-import is a no-op.
- **E2E (Playwright, Pixel-size viewport):** login, add client, add policy, add follow-up, renew, add deal + expense + photo, import, export.

## 13. Conventions

- TypeScript strict everywhere; shared zod schemas in `packages/shared`.
- Conventional commits; small PRs per phase item; migrations never edited after merge.
- ESLint + Prettier; CI runs typecheck, lint, unit + API tests.
- Never log customer phone numbers or full tokens.

## 14. Security checklist

- argon2id password hash; login rate-limited; session cookie `httpOnly`, `Secure`, `SameSite=Lax`.
- All queries via Prisma (parameterised); validate every input with zod; upload mime/size checks.
- Attachments only via authenticated route; HTTPS only; Postgres bound to the Docker network.
- Dependency updates monthly; DB and uploads backed up and restore-tested.

## 15. Open items

1. VPS OS / Docker / domain+HTTPS: **needed from user** (Section 9).
2. Off-VPS backup destination: **needed from user** (Section 10).
3. Final compulsory fields: builder proposes during Phase 2-3 forms; user reviews on a phone.
4. Fastify vs Express: default Fastify unless user prefers Express.
5. Design doc approval, then Phase 0 starts.
