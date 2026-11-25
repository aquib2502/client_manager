# Phase 3: Policies and Follow-ups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner can add an insurance policy to a client, see all policies with their due dates and status, log each follow-up call (note, outcome, next reminder), change status, and renew a policy into next year's policy, all on a phone. A full renewal cycle works by hand.

**Architecture:** Shared zod schemas and pure date helpers in `@cm/shared`. Fastify routes `/api/policies` (CRUD, filters, renew) and `/api/policies/:id/follow-ups` behind the existing session guard. A vehicle is found-or-created inline by registration number. Web adds a Policies list with status filters, a policy form with a client picker, and a policy detail page holding the follow-up diary and the Renew button.

**Tech Stack:** Existing stack; one Prisma migration (policy `vehicle_id` becomes optional).

**Spec:** `docs/superpowers/specs/2026-11-19-client-manager-design.md` and `docs/TECHNICAL.md` (Sections 3-5, 8, 11 Phase 3).

## Global Constraints

- Every `/api/*` route needs the session (existing guard). Error shape `{ error: { code, message, fields? } }`.
- **Compulsory policy fields: `clientId` and `dueDate` only.** Everything else optional (insurer, policy no, vehicle, premiums, ...). `vehicle_id` becomes nullable (migration).
- Dates travel as `YYYY-MM-DD` strings (never timestamps); stored as DB dates (UTC midnight).
- `renewal_status` values: `follow_up | promised | renewed | lost | other`; default `follow_up`.
- Follow-up outcomes: `called | no_answer | promised | renewed | lost | other` (optional). Adding a follow-up sets the policy status: `promised`/`renewed`/`lost` set that status; `called`/`no_answer`/`other` or none set `follow_up`. A manual status edit sticks until the next follow-up.
- **Renew** creates a NEW policy (`renewal_of` = old id), `policy_type = Rollover`, same client, vehicle, insurer, product, sub-product, LOB, payment fields, associate/RM/BM fields; copies **no** premium, policy no, proposal no, dates or notes. Dates: `startDate` = old `endDate` + 1 day; `endDate` = old `endDate` + 1 year (Feb 29 clamps to Feb 28); `dueDate` = new `endDate`. If old `endDate` is missing, use old `dueDate`. The old policy becomes `renewed`. Renewing an already-renewed policy is 409.
- Delete = soft delete (`deleted_at`) with restore endpoint; deleted policies never appear in lists.
- Vehicle registration is normalized by `normalizeRegNo`; inline vehicle uses find-or-create by reg no.
- Touch targets at least 44px, designed at 360px, no horizontal scroll.
- Tests touching the DB run only against `clientmanager_test`.
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- A policy with only client + due date saves; a policy whose due date is missing or not a real date (`2026-02-30`) is rejected with a field error (Tasks 1, 2).
- Two policies with the same policy no: clean 409, not a 500; many policies with no policy no are fine (Task 2).
- Entering a registration number that already exists reuses that vehicle; `mh 04 kd-6738` and `MH04KD6738` are the same (Task 2).
- Renewing: Feb 29 end dates, a missing end date, an already-renewed policy, a deleted policy, and two simultaneous renew taps produce exactly one new policy (Task 3).
- A follow-up with only a date works; a next reminder before the follow-up date is rejected; the policy status follows the outcome and a manual status edit survives until the next follow-up (Task 3).
- Overdue and due-soon filters use the server's calendar day and include the boundary days (Task 2).
- A policy for a deleted client still opens (shows the client as deleted) rather than crashing (Task 2).
- Long text, emoji and a client with no phone render without breaking the layout or showing dead Call/WhatsApp buttons (Tasks 4, 6).
- Double taps on Save, Renew, Add follow-up and Delete cannot create duplicates (Tasks 5, 6).

---

## File Structure

```
prisma/migrations/*_policy_vehicle_optional
packages/shared/src/{dates,policy}.ts (+ tests)
apps/api/src/policies/{routes,followups,dto}.ts
apps/api/test/{policies,followups,renew}.test.ts
apps/web/lib/policiesApi.ts (+ test)
apps/web/components/{PolicyCard,StatusBadge,PolicyForm,ClientPicker,FollowUpForm,FollowUpList}.tsx
apps/web/app/(app)/policies/{page,new/page,[id]/page,[id]/edit/page}.tsx
```

---

### Task 1: Migration, date helpers, and policy schemas

**Files:**
- Create: `packages/shared/src/dates.ts`, `packages/shared/src/policy.ts`, `packages/shared/src/dates.test.ts`, `packages/shared/src/policy.test.ts`, migration via `prisma migrate dev --name policy_vehicle_optional`
- Modify: `prisma/schema.prisma` (`Policy.vehicleId String?`, `vehicle Vehicle?`), `packages/shared/src/index.ts`

**Interfaces:**
- Produces (dates): `isValidDay(s: string): boolean` (strict `YYYY-MM-DD`, real calendar date); `addDays(day: string, n: number): string`; `addYearsClamped(day: string, years: number): string` (Feb 29 + 1 year = Feb 28); `todayIso(now?: Date): string`; `renewalDates(prev: { endDate?: string | null; dueDate?: string | null }): { startDate: string; endDate: string; dueDate: string } | null` (null when both dates missing).
- Produces (policy): `RENEWAL_STATUSES`, `OUTCOMES` const arrays + types; `outcomeToStatus(outcome: Outcome | undefined): RenewalStatus`; `policyInputSchema` (zod: `clientId` uuid and `dueDate` required; all other policy columns optional; dates via `isValidDay`; money fields non-negative numbers; `ncbPercent` 0-100; `vehicle` optional nested `{ regNo?, makeModel?, ...vehicleInputSchema fields }`; `renewalStatus` optional enum) and `PolicyInput`; `followUpInputSchema` (`date` optional defaulting to today, `note` optional, `outcome` optional enum, `nextReminderDate` optional; refine: `nextReminderDate >= date`) and `FollowUpInput`.

- [ ] **Step 1: Write failing tests**: `isValidDay("2026-02-30")` false, `"2026-02-28"` true, `"26-1-1"` false, `"2026-1-01"` false; `addDays("2026-01-31", 1)` is `"2026-02-01"`; `addYearsClamped("2024-02-29", 1)` is `"2025-02-28"`; `renewalDates({ endDate: "2026-01-02" })` is `{ startDate: "2026-01-03", endDate: "2027-01-02", dueDate: "2027-01-02" }`; `renewalDates({ endDate: "2024-02-29" })` ends `"2025-02-28"`; falls back to `dueDate` when `endDate` missing; `null` when both missing. `outcomeToStatus` mapping per Global Constraints. `policyInputSchema`: missing `clientId`, missing `dueDate`, `dueDate: "2026-02-30"`, negative premium, `ncbPercent: 101` rejected; client + due date only accepted; vehicle `regNo` is normalized. `followUpInputSchema`: `{}` accepted with `date` = today; `nextReminderDate` before `date` rejected.
- [ ] **Step 2: Run** `npx vitest run` in `packages/shared`. Expected: FAIL.
- [ ] **Step 3: Implement** helpers and schemas (UTC arithmetic only, no local-time `Date` math); edit the Prisma schema and run `npx prisma migrate dev --name policy_vehicle_optional` (and `migrate deploy` for the test DB).
- [ ] **Step 4: Run** the shared tests and `npm test -w @cm/api`. Expected: PASS (existing schema tests still pass).
- [ ] **Step 5: Commit** `feat(shared): policy schemas, date helpers; policy vehicle optional`.

### Task 2: Policies API (CRUD, filters, inline vehicle)

**Files:**
- Create: `apps/api/src/policies/routes.ts`, `apps/api/src/policies/dto.ts`, `apps/api/test/policies.test.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Consumes: Task 1 schemas/helpers; session guard.
- `PolicyDto` = all policy columns (dates as `YYYY-MM-DD`, money as numbers) + `client: { id, name, mobile, deleted: boolean }` + `vehicle: { id, regNo, makeModel } | null`.
- Routes: `GET /api/policies?status=&due=&dueFrom=&dueTo=&insurer=&clientId=&q=&page=&pageSize=` where `due` is `overdue` (dueDate < today and status not renewed/lost) or `soon` (today <= dueDate <= today+N, N from `settings.today_window_days`, default 30, status not renewed/lost); `q` matches policy no, client name, vehicle reg no / make-model (escaped); order: dueDate asc nulls last, then client name; `GET /api/policies/:id`; `POST /api/policies` → 201; `PATCH /api/policies/:id` (partial, clearing with `""`/`null`); `DELETE /api/policies/:id` → 204 soft; `POST /api/policies/:id/restore`.
- `POST`/`PATCH` with a nested `vehicle`: find vehicle by normalized `regNo` (reuse) else create; without `regNo` create a new vehicle only if any other vehicle field is given. Duplicate `policyNo` → 409 `{ code: "duplicate_policy_no", existingId }`. Unknown/deleted `clientId` → 400 field error on `clientId`.

- [ ] **Step 1: Write failing tests** for every Review Focus line owned here plus: create with only client + due date; create with nested vehicle reuses an existing vehicle for `"mh 04 kd-6738"`; creates a new one otherwise; filters (`status`, `due=overdue` includes yesterday and excludes today, `due=soon` includes today and today+30 and excludes today+31, renewed/lost excluded from both); `q` by policy no, client name, reg no; wildcard `%` searched as text; PATCH changes only supplied fields and can clear insurer; a deleted client's policy still returns with `client.deleted: true`; 404 for unknown/deleted/non-uuid ids; 401 without session; repeated `q`/`due` query params never 500.
- [ ] **Step 2: Run** `npx vitest run policies`. Expected: FAIL.
- [ ] **Step 3: Implement** routes and DTO mapper (use `todayIso()` for the calendar day; allow tests to inject a clock via `buildApp` deps `now?: () => Date`).
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): policies CRUD with filters and inline vehicle`.

### Task 3: Follow-ups and renew

**Files:**
- Create: `apps/api/src/policies/followups.ts`, `apps/api/test/followups.test.ts`, `apps/api/test/renew.test.ts`
- Modify: `apps/api/src/app.ts`, `apps/api/src/policies/routes.ts` (renew route)

**Interfaces:**
- `FollowUpDto` = `{ id, policyId, date, note, outcome, nextReminderDate, createdAt }`.
- Routes: `GET /api/policies/:id/follow-ups` (newest first, by date then createdAt); `POST` (201; also updates the policy's `renewalStatus` via `outcomeToStatus`, in one transaction); `PATCH /api/policies/:id/follow-ups/:fid`; `DELETE` (204; does not change policy status). `POST /api/policies/:id/renew` → 201 with the new `PolicyDto`; body optional `{ startDate?, endDate?, dueDate? }` overrides.

- [ ] **Step 1: Write failing tests** for every Review Focus line owned here: follow-up with only `date` (and with `{}`) works; outcome `promised` sets status `promised`, `no_answer` sets `follow_up`, `renewed` sets `renewed`, `lost` sets `lost`; a manual PATCH of status to `lost` is kept until the next follow-up changes it; `nextReminderDate` before `date` is 400 with a field error; list is newest first; follow-ups of a deleted/unknown policy are 404; renew: copies the listed fields and none of the excluded ones, sets `renewalOf`, `policyType Rollover`, status `follow_up`, dates per Global Constraints, marks the old policy `renewed`; Feb 29 end date; missing end date uses due date; both missing gives 400 `no_dates`; renewing twice is 409 `already_renewed`; renewing a deleted policy is 404; two concurrent renew requests (`Promise.all`) create exactly one new policy (the other gets 409); explicit date overrides win.
- [ ] **Step 2: Run** `npx vitest run followups renew`. Expected: FAIL.
- [ ] **Step 3: Implement** with Prisma transactions; for concurrency use a conditional update (`updateMany` where `renewalStatus != renewed` and count check) inside the transaction.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): follow-ups with status rules and policy renewal`.

### Task 4: Policies list screen

**Files:**
- Create: `apps/web/lib/policiesApi.ts`, `apps/web/lib/policiesApi.test.ts`, `apps/web/components/{PolicyCard,StatusBadge}.tsx`, `apps/web/components/PolicyCard.test.tsx`
- Modify: `apps/web/app/(app)/policies/page.tsx`

**Interfaces:**
- Produces: `PolicyDto`, `FollowUpDto` types; `listPolicies(params: { q?; status?; due?; clientId?; page? }, fetcher?)`, `getPolicy`, `createPolicy`, `updatePolicy`, `deletePolicy`, `restorePolicy`, `renewPolicy`, `listFollowUps`, `addFollowUp`, `deleteFollowUp` — same error handling as `clientsApi` (reuse its `request` helper by exporting it); bodyless requests send no `Content-Type`.
- `<StatusBadge status />` colours: follow_up amber, promised blue, renewed green, lost grey, other slate. `<PolicyCard policy />` shows client name (wraps), vehicle reg no / make-model, insurer, due date with "Overdue by N days" (rose) or "Due in N days", status badge, Call/WhatsApp when the client has a mobile.
- Policies page: search box, filter chips (All, Overdue, Due soon, Follow up, Promised, Renewed, Lost), list 20 at a time with Load more, empty/error/loading states, FAB to `/policies/new`.

- [ ] **Step 1: Write failing tests**: `listPolicies` builds the query string (encoded, omits empties); bodyless DELETE/POST send no Content-Type; `StatusBadge` text per status; `PolicyCard`: overdue text for a past date and "Due today"/"Due in 3 days" for today/future (clock injected), no Call/WhatsApp without a client mobile, long client name has `break-words`, deleted client shows "(deleted client)".
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** helpers, components and page.
- [ ] **Step 4: Run** tests; run the app and check at 360px with several seeded policies.
- [ ] **Step 5: Commit** `feat(web): policies list with filters and search`.

### Task 5: Add and edit a policy

**Files:**
- Create: `apps/web/components/{PolicyForm,ClientPicker}.tsx`, `apps/web/components/PolicyForm.test.tsx`, `apps/web/components/ClientPicker.test.tsx`, `apps/web/app/(app)/policies/new/page.tsx`, `apps/web/app/(app)/policies/[id]/edit/page.tsx`

**Interfaces:**
- `<ClientPicker value onChange />`: search box (reuses `listClients`) showing up to 5 matches; selecting sets the client; "+ New client" reveals name + phone fields that create the client on submit via `createClient`; shows the chosen client with a Change button; accepts `?clientId=` preselect.
- `<PolicyForm initial? onSubmit />`: first the essentials (Client, Due date with a date input, Insurer, Vehicle reg no, Make/model, Policy no), then collapsed "More details" with: policy type (New/Rollover), product, sub product, start/end dates, premiums (net, GST, gross, sum assured, OD, TP), NCB %, commission based on, credited premium, payment fields, associate code/name, RM/BM, policy copy status, notes. Money inputs use `inputMode="decimal"`. Same lock-after-success and field-error behavior as `ClientForm`.

- [ ] **Step 1: Write failing tests**: form without a client shows "Choose a client" and does not submit; without a due date shows "Due date is required"; submitting essentials only sends `{ clientId, dueDate }` (+ typed fields); a server `fields.policyNo` error (409 duplicate) shows under Policy no; Save locks after success; editing opens More details when it has values; `ClientPicker` search shows matches, selecting calls `onChange`, "+ New client" with empty name shows an error, long names wrap.
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** components and the two pages (new redirects to the policy page).
- [ ] **Step 4: Run** tests and `npm run check`. Verify in the browser at 360px: add a policy to an existing client in a few taps; add one with a brand-new client; duplicate policy no shows the error.
- [ ] **Step 5: Commit** `feat(web): add and edit policies with client picker`.

### Task 6: Policy detail, follow-up diary, renew

**Files:**
- Create: `apps/web/components/{FollowUpForm,FollowUpList}.tsx`, `apps/web/components/FollowUpForm.test.tsx`, `apps/web/app/(app)/policies/[id]/page.tsx`
- Modify: `apps/web/app/(app)/clients/[id]/page.tsx` (list that client's policies with a link and an "Add policy" button preselecting the client)

**Interfaces:**
- Detail page: client name (links to client), Call/WhatsApp, key facts (insurer, product, policy no, vehicle, dates, premiums when present), status chips to change status (tap = PATCH), follow-up diary (newest first), "Add follow-up" form, **Renew** button (confirm, then opens the new policy), Edit, Delete with 6-second Undo (same pattern as clients).
- `<FollowUpForm onSubmit />`: note (textarea), outcome chips (Called, No answer, Promised, Renewed, Lost, Other), next reminder shortcuts (Tomorrow, +3 days, +1 week, custom date), Save; locked while saving and after success until the list reloads.

- [ ] **Step 1: Write failing tests**: `FollowUpForm`: only a note submits `{ note }`; chosen outcome and a shortcut produce the right `outcome` and `nextReminderDate` (clock injected); picking a past reminder date shows an error; double tap submits once; failure unlocks.
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** the components and page; after adding a follow-up refresh the diary and status.
- [ ] **Step 4: Run** `npm run check`. Verify in the browser at 360px: open a policy, add a follow-up "Promised" with +3 days, see status change and diary entry; change status by tap; Renew creates next year's policy and the old one shows Renewed; delete and undo; client page lists the policy.
- [ ] **Step 5: Commit** `feat(web): policy page with follow-up diary and renewal`.

---

## Self-Review

- **Spec coverage:** Phase 3 deliverable ("Policy CRUD, follow-up log, renew action, status. A full renewal cycle works by hand") maps to Tasks 1-6. Compulsory policy fields decided: client + due date. Excel-only fields are all present as optional columns for the Phase 5 import.
- **Deliberate deferrals:** the Today screen (Phase 4) consumes `due=` filters and `nextReminderDate`; the full 46-column import/export is Phase 5; policy documents/photos wait for attachments (Phase 6).
- **Type consistency:** `policyInputSchema`, `followUpInputSchema`, `outcomeToStatus`, `renewalDates`, `todayIso` are defined in Task 1 and used with the same names in Tasks 2-3; `PolicyDto`/`FollowUpDto` are defined in Task 2/3 and mirrored in Task 4.
- **Review Focus:** each line has a named test in its owning task.
