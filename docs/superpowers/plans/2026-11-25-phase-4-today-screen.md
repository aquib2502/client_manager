# Phase 4: Today Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Today tab shows, on one phone screen, who to follow up with today: promised-call reminders that have come due, overdue policies, and policies due in the next N days. Each row has one-tap Call/WhatsApp and a quick "Log follow-up" without leaving the screen. N is changeable in settings (default 30).

**Architecture:** One read endpoint `GET /api/today` classifies open policies into three non-overlapping sections; `GET/PUT /api/settings` stores the window. The web Today page renders the sections and reuses `FollowUpForm`/`addFollowUp`; the More tab gets a small settings card.

**Tech Stack:** Existing stack only.

**Spec:** `docs/superpowers/specs/2026-11-19-client-manager-design.md` ("Reminders") and `docs/TECHNICAL.md` Section 5 (Today screen logic).

## Global Constraints

- All routes need the session (existing guard); error shape `{ error: { code, message, fields? } }`.
- "Today" is the calendar day in the app time zone (`APP_TIME_ZONE`, default `Asia/Kolkata`) on the API and the device zone in the browser (shared `todayIso(now, timeZone)`).
- Only **open** policies appear: `renewal_status` not `renewed`/`lost`, not deleted, client not deleted.
- **Sections, in priority order, each policy in exactly one:** (1) `reminders`: the policy's **latest** follow-up (by date, then creation) has `nextReminderDate <= today`; sorted by `nextReminderDate` asc then client name. (2) `overdue`: `dueDate < today`; sorted `dueDate` asc (most overdue first). (3) `dueSoon`: `today <= dueDate <= today + N`; sorted `dueDate` asc.
- Every item carries its latest follow-up (`lastFollowUp`: date, note, outcome, nextReminderDate) or `null`.
- Window `N` = setting `today_window_days`, integer 0-365, default 30. `PUT /api/settings { todayWindowDays }` rejects anything else with 400.
- Mobile-first, 360px, touch targets at least 44px, no horizontal scroll.
- Tests touching the DB run only against `clientmanager_test`. Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- A policy with an old reminder but a newer follow-up with a later reminder must NOT appear in reminders (latest only) (Task 1).
- A reminder exactly today is included; a reminder tomorrow is not (Task 1).
- Renewed, lost, deleted policies and policies of deleted clients never appear (Task 1).
- A policy that qualifies for several sections appears once, in the highest-priority one (Task 1).
- At 20:00 UTC it is already tomorrow in India: sections follow the app time zone (Task 1).
- Window `0`, `365`, `-1`, `1.5`, `"abc"`, missing: valid ones work, invalid ones are a clean 400 (Task 1).
- Empty Today shows a friendly "all clear" state, not a blank page; an API failure shows Retry (Task 2).
- Logging a follow-up from Today updates that row (it leaves reminders once the reminder moves to the future) and cannot be double-submitted (Task 2).
- A client with no phone shows no dead Call/WhatsApp buttons; long names wrap (Task 2).
- Settings: empty, negative, decimal or huge input is refused with a message; saved value is used by Today (Task 3).

---

### Task 1: Today and settings API

**Files:**
- Create: `apps/api/src/today/routes.ts`, `apps/api/src/settings/routes.ts`, `apps/api/test/today.test.ts`, `apps/api/test/settings.test.ts`
- Modify: `apps/api/src/app.ts`; move `windowDays(db)` from `policies/routes.ts` into `apps/api/src/settings/window.ts` and import it in both places.

**Interfaces:**
- `GET /api/today` → `{ today: "YYYY-MM-DD", windowDays: number, counts: { reminders, overdue, dueSoon }, reminders: TodayItem[], overdue: TodayItem[], dueSoon: TodayItem[] }` where `TodayItem = PolicyDto & { lastFollowUp: FollowUpDto | null }` (types from `policies/dto.ts` and `policies/followups.ts`).
- `GET /api/settings` → `{ todayWindowDays: number }`; `PUT /api/settings` body `{ todayWindowDays }` → same shape.

- [ ] **Step 1: Write failing tests** for every Review Focus line owned here, plus: ordering of each section; counts equal array lengths; items include `client` and `vehicle`; `lastFollowUp` is the latest one or `null`; window setting changes `dueSoon` (`due today+10` appears with N=10 and not with N=5); settings GET default 30, PUT then GET round-trip, invalid values 400 with `fields.todayWindowDays`, 401 without session.
- [ ] **Step 2: Run** `npx vitest run today settings` in `apps/api`. Expected: FAIL.
- [ ] **Step 3: Implement.** Fetch live, open policies of live clients that either have `dueDate <= today+N` or have any follow-up with `nextReminderDate <= today` (cap 500), including client, vehicle and the latest follow-up; classify in code per Global Constraints.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): today endpoint and settings`.

### Task 2: Today screen

**Files:**
- Create: `apps/web/lib/todayApi.ts`, `apps/web/lib/todayApi.test.ts`, `apps/web/components/TodayRow.tsx`, `apps/web/components/TodayRow.test.tsx`
- Modify: `apps/web/app/(app)/today/page.tsx`

**Interfaces:**
- Produces: `TodayItem`, `TodayData` types; `getToday(fetcher?): Promise<TodayData>` (uses the shared `request` helper).
- `<TodayRow item today? onChanged />`: client name (wraps), vehicle, due label (shared `dueLabel`), last follow-up note and "Reminder: <date>" line when set, Call/WhatsApp (only with a phone, not for deleted clients), a "Log follow-up" button that expands a `FollowUpForm` inside the card; a successful save calls `onChanged()`. The name links to the policy.
- Page: header with today's date and counts; three sections ("Reminders", "Overdue", "Due soon") each shown only when non-empty; empty state "All clear. Nothing to follow up today."; loading skeleton; error banner with Retry; reloads after `onChanged`.

- [ ] **Step 1: Write failing tests**: `getToday` calls `/api/today` and returns the body, maps errors like the other helpers; `TodayRow`: shows name, vehicle, due label, last note, reminder line; no Call/WhatsApp without a phone; Call/WhatsApp links with a phone; long name has `break-words`; "Log follow-up" expands the form and a submit calls `addFollowUp` with the policy id then `onChanged`; Save disabled while saving (double tap submits once).
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** helper, component and page.
- [ ] **Step 4: Run** tests; run the app at 360px with seeded policies and check all three sections, logging a follow-up from a row, and the empty state.
- [ ] **Step 5: Commit** `feat(web): today screen with quick follow-up`.

### Task 3: Settings on the More tab

**Files:**
- Create: `apps/web/lib/settingsApi.ts`, `apps/web/components/WindowSetting.tsx`, `apps/web/components/WindowSetting.test.tsx`
- Modify: `apps/web/app/(app)/more/page.tsx`

**Interfaces:**
- `getSettings()`, `saveSettings({ todayWindowDays })`; `<WindowSetting />`: loads the value, number input (`inputMode="numeric"`), label "Show policies due within ... days", Save; refuses empty/negative/decimal/above 365 with "Enter a whole number from 0 to 365" without calling the API; shows "Saved" after success; API error message shown; locked while saving.

- [ ] **Step 1: Write failing tests** for the validation cases, success, failure message, and double-tap.
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** and place it on the More page above Log out.
- [ ] **Step 4: Run** `npm run check`. In the browser: change the window to 5, Today's "Due soon" shrinks accordingly; change back.
- [ ] **Step 5: Commit** `feat(web): today window setting`.

---

## Self-Review

- **Spec coverage:** TECHNICAL.md Section 5 logic (reminders from latest follow-up, overdue, due soon with configurable N, ordering, exclusion of renewed/lost) is Task 1; one-tap Call/WhatsApp and the daily-use screen is Task 2; "N editable in settings" is Task 3. Push notifications are out of scope for v1 (spec).
- **Deliberate choices:** each policy appears in one section only (priority reminders > overdue > due soon) so the owner never sees duplicates; a policy with a future reminder that is also overdue stays in Overdue and shows its reminder date.
- **Type consistency:** `TodayItem`, `windowDays`, `todayWindowDays` names are the same in API and web tasks.
