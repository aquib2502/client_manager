# Phase 2: Clients and Vehicles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a phone, the owner can add a client in a few taps, find any client by name or number in seconds, open their card, tap Call or WhatsApp, edit them, and delete with undo. Vehicles have a tested API ready for policies and deals.

**Architecture:** Shared zod schemas and normalizers in `@cm/shared` (used by API and web). Fastify routes `/api/clients` and `/api/vehicles` behind the existing session guard. Web gets a typed API helper, a Clients list with live search and a floating "+" button, a quick-add form with "More details" collapsed, and a client detail page.

**Tech Stack:** Existing stack plus `zod` in `@cm/shared`; no new heavy dependencies.

**Spec:** `docs/superpowers/specs/2026-11-19-client-manager-design.md` and `docs/TECHNICAL.md` (Sections 3, 4, 8, 11 Phase 2).

## Global Constraints

- Every `/api/*` route needs the session (existing guard). Error shape `{ error: { code, message, fields? } }`.
- Compulsory fields are the minimum: **client: `name` only**; vehicle: none. Everything else optional. (Phone is strongly offered first in the form but not required, because 20 of 79 real rows have none.)
- `mobile` stays text. On save: trim and strip spaces, hyphens and brackets; keep a leading `+` and leading zeros. Never reformat beyond that.
- WhatsApp link: `https://wa.me/<digits>`; a 10-digit number gets `91` prefixed; numbers starting `+` use their digits as is. Call link: `tel:<normalized>`.
- Duplicate detection key = **last 10 digits** of the mobile.
- `vehicles.reg_no` is stored trimmed, uppercased, spaces/hyphens removed; empty string becomes `null`.
- Delete = soft delete (`deleted_at`); deleted rows never appear in lists; restore endpoint exists.
- Touch targets at least 44px, designed at 360px, no horizontal scroll; list loads 20 at a time.
- Tests that touch the DB run only against `clientmanager_test` (existing guard).
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Search with `%`, `_`, quotes, or very long input behaves as plain text (no wildcard matching, no 500) (Task 2).
- Searching by phone works with spaces, `+91`, or only the last digits (Task 2).
- Two clients with the same name but different numbers both exist and are distinguishable in the list (Task 2, Task 4).
- Same number typed in different formats (`98207 32667`, `+919820732667`, `09820732667`) is flagged as a possible duplicate, but saving is still allowed (Task 2).
- A client with no phone shows no dead Call/WhatsApp buttons (Task 4, Task 5).
- Editing or deleting a client that was already deleted/does not exist returns a clean 404, not a 500 (Task 2).
- Vehicle reg numbers typed as `mh 04 kd-6738` and `MH04KD6738` are the same vehicle; a clash returns 409 with the existing vehicle's id (Task 3).
- Very long names/notes and emoji are stored and shown without breaking the card layout (Task 4).

---

## File Structure

```
packages/shared/src/{normalize,schemas}.ts (+ tests)
apps/api/src/clients/routes.ts, apps/api/src/vehicles/routes.ts
apps/api/test/{clients,vehicles}.test.ts
apps/web/lib/{clientsApi,contact}.ts (+ tests)
apps/web/components/{ClientCard,ClientForm,Fab,SearchBox}.tsx
apps/web/app/(app)/clients/{page,new/page,[id]/page,[id]/edit/page}.tsx
```

---

### Task 1: Shared normalizers and schemas

**Files:**
- Create: `packages/shared/src/normalize.ts`, `packages/shared/src/schemas.ts`, `packages/shared/src/normalize.test.ts`, `packages/shared/src/schemas.test.ts`
- Modify: `packages/shared/src/index.ts` (re-export), `packages/shared/package.json` (add `zod`)

**Interfaces:**
- Produces: `normalizeMobile(input: string): string` (trim; remove spaces, hyphens, parentheses, dots); `mobileKey(input: string): string` (digits only, last 10); `whatsappUrl(mobile: string): string | null`; `telUrl(mobile: string): string | null` (both `null` for empty/non-numeric); `normalizeRegNo(input: string): string | null`.
- Produces: `clientInputSchema` (zod: `name` required, trimmed, 1-200 chars; `mobile`, `altMobile`, `email`, `address`, `notes` optional, empty string becomes `undefined`; `email` valid format when present; `mobile` must have 7-15 digits when present) and `type ClientInput`; `vehicleInputSchema` (all optional; `regNo` normalized) and `type VehicleInput`.

- [ ] **Step 1: Write failing tests**: `normalizeMobile("98207 32667")` is `"9820732667"`; `"+91 98207-32667"` is `"+919820732667"`; `"09820732667"` unchanged; `mobileKey` of those three all equal `"9820732667"`; `whatsappUrl("9820732667")` is `"https://wa.me/919820732667"`; `whatsappUrl("+919820732667")` is `"https://wa.me/919820732667"`; `whatsappUrl("")` and `telUrl("abc")` are `null`; `normalizeRegNo(" mh 04 kd-6738 ")` is `"MH04KD6738"`, `normalizeRegNo("  ")` is `null`. Schemas: empty name rejected; name with only spaces rejected; 201-char name rejected; `{ name: "A", mobile: "", email: "" }` parses with `mobile`/`email` undefined; `mobile: "12"` rejected; `email: "not-an-email"` rejected; emoji name accepted.
- [ ] **Step 2: Run** `npx vitest run` in `packages/shared`. Expected: FAIL.
- [ ] **Step 3: Implement** the functions and schemas; add `zod` to the shared package.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shared): contact normalizers and client/vehicle schemas`.

### Task 2: Clients API

**Files:**
- Create: `apps/api/src/clients/routes.ts`, `apps/api/test/clients.test.ts`
- Modify: `apps/api/src/app.ts` (register routes), `apps/api/package.json` (depend on `@cm/shared`)

**Interfaces:**
- Consumes: `clientInputSchema`, `mobileKey`, `normalizeMobile` (Task 1); session guard.
- Routes (all JSON): `GET /api/clients?q=&page=&pageSize=` → `{ items: ClientDto[], total, page, pageSize }` (default pageSize 20, max 100; order `name` asc then `createdAt`; excludes deleted; `q` matches name (case-insensitive contains) or mobile/altMobile by digits-only contains); `GET /api/clients/:id`; `POST /api/clients` → 201 `ClientDto`; `PATCH /api/clients/:id` (partial, same validation); `DELETE /api/clients/:id` → soft delete, 204; `POST /api/clients/:id/restore` → 200; `GET /api/clients/duplicates?mobile=` → `{ items: { id, name, mobile }[] }` matching by `mobileKey`, excluding deleted.
- `ClientDto` = `{ id, name, mobile, altMobile, email, address, notes, createdAt, updatedAt }`. Validation failure → 400 `{ error: { code: "validation_error", message, fields } }`; missing/deleted id → 404 `{ error: { code: "not_found", ... } }`.

- [ ] **Step 1: Write failing tests** (`app.inject` with a valid session cookie helper; clean `clients` before each): create returns 201 and stores normalized mobile; create with only `name` works; create with empty name is 400 with `fields.name`; list excludes deleted; list pagination (25 clients: page 1 has 20, total 25, page 2 has 5); search by name is case-insensitive; search by `"98207 32667"`, `"+919820732667"` and `"32667"` all find the client with `9820732667`; search `%`, `_`, `'`, `"; drop table"` and a 5,000-character string return 200 with no wildcard matches; two clients with the same name both appear; `duplicates?mobile=` finds a client stored as `09820732667` when asked `+91 98207 32667` and returns nothing for a different number; creating a duplicate-number client still succeeds (201); PATCH changes only supplied fields; PATCH/DELETE/GET on a random uuid and on a deleted id are 404; non-uuid id is 404 not 500; DELETE then restore brings it back to the list; all routes are 401 without a session.
- [ ] **Step 2: Run** `npx vitest run clients`. Expected: FAIL.
- [ ] **Step 3: Implement** routes with zod parsing from `@cm/shared`; Prisma `contains` with `mode: "insensitive"` for names; for phone search compare digits-only of stored value using a raw SQL `regexp_replace(mobile, '\D', '', 'g') LIKE` with the digits passed as a bound parameter (escape `%`/`_` in the term); cap `q` at 100 chars.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: all PASS.
- [ ] **Step 5: Commit** `feat(api): clients CRUD with search, soft delete and duplicate check`.

### Task 3: Vehicles API

**Files:**
- Create: `apps/api/src/vehicles/routes.ts`, `apps/api/test/vehicles.test.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Consumes: `vehicleInputSchema`, `normalizeRegNo`.
- Routes: `GET /api/vehicles?q=&page=&pageSize=` (q matches reg no / make-model, case-insensitive; same paging as clients); `GET /api/vehicles/:id`; `POST /api/vehicles` → 201; `PATCH /api/vehicles/:id`; `DELETE /api/vehicles/:id` → 204 only if the vehicle has no policies or deals, else 409 `{ error: { code: "in_use", ... } }`.
- A `regNo` that normalizes to an existing vehicle's → 409 `{ error: { code: "duplicate_reg_no", message, existingId } }`.

- [ ] **Step 1: Write failing tests**: create with no fields works and twice is fine (null reg no); `"mh 04 kd-6738"` stores `MH04KD6738`; creating `"MH04KD6738"` again is 409 with `existingId`; `regNo: ""` stores `null`; PATCH to another vehicle's reg no is 409; search `"kd6738"` and `"creta"` find it; DELETE of a vehicle used by a policy is 409 `in_use`, unused vehicle is 204; 404 for unknown and non-uuid ids; 401 without session.
- [ ] **Step 2: Run** `npx vitest run vehicles`. Expected: FAIL.
- [ ] **Step 3: Implement** the routes.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): vehicles CRUD with reg-no normalization`.

### Task 4: Clients list with live search and floating add button

**Files:**
- Create: `apps/web/lib/clientsApi.ts`, `apps/web/lib/clientsApi.test.ts`, `apps/web/lib/contact.ts` (re-exports `whatsappUrl`, `telUrl` from shared), `apps/web/components/{ClientCard,Fab,SearchBox}.tsx`, `apps/web/components/ClientCard.test.tsx`
- Modify: `apps/web/app/(app)/clients/page.tsx`

**Interfaces:**
- Produces: `listClients(params: { q?: string; page?: number }, fetcher?): Promise<{ items: ClientDto[]; total: number }>` and `getClient/createClient/updateClient/deleteClient/restoreClient/findDuplicates` with matching signatures; all throw `ApiError { status: number; code: string; message: string; fields?: Record<string,string> }` on non-2xx and a friendly `"Can't reach the server. Check your connection."` error on network failure; a 401 triggers navigation to `/login`.
- Produces: `<ClientCard client={ClientDto} />` — shows name (wraps, never overflows), mobile or "No phone", and Call + WhatsApp buttons (44px) only when a mobile exists; `<Fab href="/clients/new" label="Add client" />` fixed bottom-right above the tab bar; `<SearchBox value onChange />` debounced 250 ms.

- [ ] **Step 1: Write failing tests**: `listClients` builds `?q=...&page=...` with the term URL-encoded and maps a 500/HTML response to a readable `ApiError`; `ClientCard` with a mobile renders links `tel:` and `https://wa.me/...`; without a mobile renders neither and shows "No phone"; a 300-character name does not add horizontal overflow (class `break-words` present) and an emoji name renders.
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** the helpers and components; the Clients page shows the search box, list, "Load more" button (20 at a time), empty state ("No clients yet. Tap + to add your first.") and "No results for ..." state, loading skeleton, and an error banner with Retry.
- [ ] **Step 4: Run** tests. Expected: PASS. Then run the app and check at 360px: the list renders, typing in search filters within about half a second, Call/WhatsApp links are correct.
- [ ] **Step 5: Commit** `feat(web): clients list with live search and add button`.

### Task 5: Add, edit, view and delete a client

**Files:**
- Create: `apps/web/components/ClientForm.tsx`, `apps/web/components/ClientForm.test.tsx`, `apps/web/app/(app)/clients/new/page.tsx`, `apps/web/app/(app)/clients/[id]/page.tsx`, `apps/web/app/(app)/clients/[id]/edit/page.tsx`, `apps/web/components/UndoToast.tsx`

**Interfaces:**
- Consumes: `clientsApi` (Task 4), `clientInputSchema` (Task 1).
- Produces: `<ClientForm initial?={ClientInput} onSubmit={(v: ClientInput) => Promise<void>} />` — fields in this order: Name, Mobile (numeric keypad via `inputMode="tel"`), then a collapsed "More details" with Alt mobile, Email, Address, Notes; Save button 48px; field errors shown under the field from the schema and from the API `fields`; on Mobile blur, calls `findDuplicates` and shows "Possible duplicate: <name>" with a link (non-blocking).
- Client detail page: name, mobile, big Call and WhatsApp buttons (only if mobile), details, Edit, Delete. Delete asks for confirmation, then shows an `UndoToast` for 6 seconds that calls `restoreClient`.

- [ ] **Step 1: Write failing tests** for `ClientForm`: submitting an empty name shows "Name is required" and does not call `onSubmit`; name only submits `{ name }`; "More details" is hidden until toggled; an API `fields.mobile` error appears under Mobile; duplicate hint appears when `findDuplicates` returns a match and Save still works; while saving the button is disabled (no double submit).
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** the form, pages and toast. After a successful create, go to the new client's page.
- [ ] **Step 4: Run** tests, then `npm run check` at the repo root. Expected: all PASS.
- [ ] **Step 5: Verify in a browser at 360px** with a stopwatch: from the Clients tab, add "Test Person" with a phone (tap +, type name, type number, Save) in under 20 seconds; find them by typing the last 4 digits; open the card; edit; delete and undo; confirm no horizontal scroll on the form, list and detail pages.
- [ ] **Step 6: Commit** `feat(web): add, edit, view and delete clients`.

---

## Self-Review

- **Spec coverage:** Phase 2 deliverable ("Add and find a client in under 20 seconds", CRUD, search, quick-add, call/WhatsApp links, vehicles) is covered by Tasks 1-5. Compulsory-field decision (name only) is recorded in Global Constraints for the user to review on the phone.
- **Deliberate deferrals (rulings for the executor to keep):** no vehicles screens yet (vehicles are created inline from policies in Phase 3 and deals in Phase 6; only the API ships now); the global `/api/search` endpoint is deferred until policies exist; undo for delete is client-side toast + restore endpoint.
- **Type consistency:** `normalizeMobile`, `mobileKey`, `whatsappUrl`, `telUrl`, `normalizeRegNo`, `clientInputSchema`, `vehicleInputSchema` are defined in Task 1 and used with the same names in Tasks 2-5; `ClientDto` is defined in Task 2 and used in Tasks 4-5.
- **Review Focus:** each line has a named test in its owning task.
