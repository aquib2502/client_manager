# Phase 1: Auth and Mobile Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner can log in on a phone with one password, stays logged in for 30 days, sees a bottom-tab app shell (Today, Clients, Policies, Deals, More), can log out, and can install the app to the home screen.

**Architecture:** Single-user auth in `apps/api`: argon2 password hash in the existing `users` table, stateless HMAC-signed session token in an httpOnly cookie, a guard on every `/api/*` route except `/api/health` and `/api/auth/login`, rate-limited login. `apps/web` gets Tailwind, a login page, an `AuthGate` that redirects to `/login`, and a mobile shell with placeholder tab pages. PWA manifest + minimal service worker make it installable.

**Tech Stack:** Fastify, `@fastify/cookie`, `@fastify/rate-limit`, `@node-rs/argon2`, Node `crypto` (HMAC), Next.js App Router, Tailwind CSS v4, lucide-react, Vitest, @testing-library/react (jsdom), sharp (icon generation only).

**Spec:** `docs/superpowers/specs/2026-11-19-client-manager-design.md` ("Auth/deployment shape", "Mobile UI direction") and `docs/TECHNICAL.md` Sections 4 (Auth routes), 8, 14, 11 (Phase 1).

## Global Constraints

- Single user, one password; no registration endpoint. The password is set/reset only through a server CLI: `npm run set-password -w @cm/api`.
- Password hashed with argon2id; minimum password length 10 characters.
- Session: httpOnly cookie named `cm_session`, `SameSite=Lax`, `Secure` only when `NODE_ENV=production`, **30-day** expiry; token = HMAC-SHA256 signed with `SESSION_SECRET` (min 32 chars, validated at startup).
- Login rate limit: 5 attempts per minute per IP, then HTTP 429.
- All `/api/*` require a valid session except `GET /api/health`, `POST /api/auth/login`.
- Error shape: `{ error: { code: string, message: string } }`.
- Web app talks only to `/api/*` (same-origin via the Next rewrite); never reads the database.
- Mobile-first: designed at 360px width, touch targets at least 44px, no horizontal scroll; bottom tabs exactly: Today, Clients, Policies, Deals, More.
- Tests that touch the database run only against `clientmanager_test` (existing guard).
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Wrong password gives the same generic 401 as any other failure; response never reveals whether a user exists (Task 3).
- Sixth login attempt within a minute returns 429 and a correct password is also refused during lockout (Task 3).
- Tampered, expired, or wrong-secret session cookie is rejected with 401, not a crash (Task 1, Task 3).
- No password configured yet: login returns a clear 503 "not set up" instead of a 500 (Task 3).
- Password shorter than 10 characters is refused by the CLI and nothing is written (Task 2).
- Direct visit to a tab URL while logged out ends on `/login`, and after login returns to the page asked for (Task 4).
- Offline or API down on the login page shows a readable message, not a blank screen (Task 4).

---

## File Structure

```
apps/api/src/auth/password.ts      hash + verify (argon2id)
apps/api/src/auth/session.ts       sign/verify session token
apps/api/src/auth/users.ts         single-user store (get, setPassword)
apps/api/src/auth/routes.ts        /auth/login|logout|me + guard hook
apps/api/src/cli/set-password.ts   server CLI
apps/web/lib/api.ts                typed fetch helpers (login, logout, me)
apps/web/app/globals.css           Tailwind entry
apps/web/app/login/page.tsx
apps/web/components/{AuthGate,BottomTabs}.tsx
apps/web/app/(app)/{layout,today,clients,policies,deals,more}/...
apps/web/app/manifest.ts, public/{sw.js,icon-192.png,icon-512.png}
```

---

### Task 1: Password hashing and session tokens

**Files:**
- Create: `apps/api/src/auth/password.ts`, `apps/api/src/auth/session.ts`, `apps/api/src/auth/auth-core.test.ts`
- Modify: `apps/api/src/env.ts` (add `SESSION_SECRET`), `apps/api/src/env.test.ts`, `.env.example`, `.env`

**Interfaces:**
- Produces: `hashPassword(plain: string): Promise<string>`; `verifyPassword(hash: string, plain: string): Promise<boolean>` (returns `false`, never throws, on a malformed hash).
- Produces: `createSession(secret: string, now?: number): string`; `verifySession(secret: string, token: string, now?: number): boolean` — token carries an expiry of `now + 30 days`; `SESSION_MAX_AGE_SECONDS = 2592000`.
- Produces: `Env` gains `SESSION_SECRET: string` (min 32 chars).

- [ ] **Step 1: Write failing tests** in `auth-core.test.ts`: hash differs from the plain text and verifies true for the right password, false for a wrong one; `verifyPassword("garbage","x")` is `false`; a fresh session verifies true; the same token fails after `now + 30 days + 1s`; a token with one character changed fails; a token signed with another secret fails; an empty string and `"a.b.c"` fail. In `env.test.ts` add: missing `SESSION_SECRET` throws naming it; a 10-char secret throws naming it.
- [ ] **Step 2: Run** `npx vitest run auth-core env` in `apps/api`. Expected: FAIL.
- [ ] **Step 3: Implement** the functions with `@node-rs/argon2` (argon2id) and `node:crypto` HMAC + `timingSafeEqual`; extend the env schema; add a 40+ char dev `SESSION_SECRET` to `.env` and a placeholder line to `.env.example`. Install `@node-rs/argon2`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): password hashing and signed session tokens`.

### Task 2: Single-user store and set-password CLI

**Files:**
- Create: `apps/api/src/auth/users.ts`, `apps/api/src/cli/set-password.ts`, `apps/api/test/users.test.ts`
- Modify: `apps/api/package.json` (script `set-password`)

**Interfaces:**
- Consumes: `hashPassword`, `verifyPassword` (Task 1), `prisma`.
- Produces: `MIN_PASSWORD_LENGTH = 10`; `setPassword(db, plain: string): Promise<void>` — throws `Error` if shorter than 10 chars (writes nothing); creates the one `users` row or replaces its hash if one exists. `getPasswordHash(db): Promise<string | null>`.

- [ ] **Step 1: Write failing tests** in `users.test.ts` (test DB, clean `users` before each): `getPasswordHash` is `null` when empty; after `setPassword` the stored value verifies and is not the plain text; calling `setPassword` twice leaves exactly one row and the second password verifies; a 9-char password throws and the table is still empty.
- [ ] **Step 2: Run** `npx vitest run users`. Expected: FAIL.
- [ ] **Step 3: Implement** `users.ts` (upsert by "first row" lookup, no multi-user). `set-password.ts` reads the password from `process.argv[2]` or, if absent, prompts without echo; prints "Password updated" or the error and exits non-zero on failure.
- [ ] **Step 4: Run** tests. Expected: PASS. Then run `npm run set-password -w @cm/api -- short` and confirm it exits non-zero without writing.
- [ ] **Step 5: Commit** `feat(api): single-user store and set-password CLI`.

### Task 3: Auth routes, guard, and rate limit

**Files:**
- Create: `apps/api/src/auth/routes.ts`, `apps/api/test/auth.test.ts`
- Modify: `apps/api/src/app.ts`, `apps/api/src/server.ts`

**Interfaces:**
- Consumes: Tasks 1-2 functions; `Env`.
- Produces: `buildApp(deps: { prisma: PrismaClient; sessionSecret: string; secureCookies: boolean })` (extends the Phase 0 signature; `health.test.ts` is updated to pass the new deps).
- Routes: `POST /api/auth/login { password }` → `200 { ok: true }` + `Set-Cookie cm_session` (30 days); `401 { error: { code: "invalid_credentials", message: "Wrong password" } }`; `503 { error: { code: "not_configured", ... } }` when no password is set; `429` after 5 attempts/min/IP. `POST /api/auth/logout` → clears cookie, `200`. `GET /api/auth/me` → `200 { authenticated: true }` or `401`.
- Guard: `onRequest` hook returns `401 { error: { code: "unauthenticated", ... } }` for every `/api/*` route except `/api/health` and `/api/auth/login`.

- [ ] **Step 1: Write failing tests** with `app.inject`: login with correct password returns 200 and a `cm_session` cookie that is `HttpOnly`, `SameSite=Lax`, with Max-Age 2592000, and no `Secure` flag when `secureCookies:false` (and with it when true); `/api/auth/me` with that cookie is 200; wrong password is 401 with exactly the generic body; same 401 body for a wrong password and for an empty/missing `password` field; no password configured gives 503; the 6th attempt in a minute is 429, and a correct password during lockout is also 429; `/api/auth/me` with no cookie, a tampered cookie, and a cookie signed with another secret are all 401; after logout the cookie is cleared (Max-Age 0); `/api/health` stays reachable without a cookie; an unknown `/api/nope` without cookie is 401.
- [ ] **Step 2: Run** `npx vitest run auth.test health`. Expected: FAIL.
- [ ] **Step 3: Implement** `registerAuth(app, deps)` in `routes.ts` using `@fastify/cookie` and `@fastify/rate-limit` (scoped to the login route only); wire into `buildApp`; update `server.ts` to pass `sessionSecret` and `secureCookies: NODE_ENV === "production"`. Install `@fastify/cookie @fastify/rate-limit`.
- [ ] **Step 4: Run** `npm test` in `apps/api`. Expected: all PASS (including updated health tests).
- [ ] **Step 5: Commit** `feat(api): login, logout, session guard and rate limiting`.

### Task 4: Web styling, API client, and login page

**Files:**
- Create: `apps/web/app/globals.css`, `apps/web/postcss.config.mjs`, `apps/web/lib/api.ts`, `apps/web/lib/api.test.ts`, `apps/web/app/login/page.tsx`, `apps/web/components/AuthGate.tsx`, `apps/web/components/AuthGate.test.tsx`
- Modify: `apps/web/app/layout.tsx` (import `globals.css`), `apps/web/package.json`, `apps/web/vitest.config.ts` (jsdom)

**Interfaces:**
- Produces: `login(password: string, fetcher?: typeof fetch): Promise<{ ok: true } | { ok: false; message: string }>` — maps 401 to "Wrong password", 429 to "Too many attempts. Try again in a minute.", 503 to "App not set up yet. Run set-password on the server.", network/unparseable failure to "Can't reach the server. Check your connection."
- Produces: `me(fetcher?): Promise<boolean>`; `logout(fetcher?): Promise<void>`.
- Produces: `<AuthGate>{children}</AuthGate>`: shows a loading state, redirects to `/login?next=<current path>` when `me()` is false, otherwise renders children. Login success navigates to the `next` param when it is a same-site path starting with `/` (and not `//`), else `/today`.

- [ ] **Step 1: Write failing tests**: `api.test.ts` covers each message mapping above and `me()` false on 401 / on thrown fetch. `AuthGate.test.tsx` (testing-library, mocked `me` and router): unauthenticated at `/clients` calls `replace("/login?next=%2Fclients")`; authenticated renders children; while pending renders a status element, not children.
- [ ] **Step 2: Run** `npx vitest run` in `apps/web`. Expected: FAIL.
- [ ] **Step 3: Implement** `api.ts`, `AuthGate`, Tailwind v4 setup (`tailwindcss @tailwindcss/postcss`), `globals.css` with the brand tokens used in the PDFs (navy `#1F2A5A`, teal `#14B8A6`, background `#F5F7FB`), and the login page: centered 360px-friendly card, password input (`type=password`, `autocomplete=current-password`, 48px high), full-width 48px button with a loading state, error text in `role="alert"`. Install `jsdom @testing-library/react @testing-library/dom`.
- [ ] **Step 4: Run** tests. Expected: PASS. Run `npm run dev`, set a password with the CLI, open `http://localhost:3000/clients` logged out: lands on `/login?next=%2Fclients`; wrong password shows "Wrong password"; correct password returns to `/clients`.
- [ ] **Step 5: Commit** `feat(web): login page, auth gate and API client`.

### Task 5: Mobile app shell with bottom tabs

**Files:**
- Create: `apps/web/components/BottomTabs.tsx`, `apps/web/components/BottomTabs.test.tsx`, `apps/web/lib/tabs.ts`, `apps/web/app/(app)/layout.tsx`, `apps/web/app/(app)/{today,clients,policies,deals,more}/page.tsx`
- Modify: `apps/web/app/page.tsx` (redirect to `/today`)

**Interfaces:**
- Produces: `TABS: readonly { href: string; label: string }[]` in `lib/tabs.ts`, exactly Today `/today`, Clients `/clients`, Policies `/policies`, Deals `/deals`, More `/more`.
- Produces: `<BottomTabs />` highlighting the tab whose `href` is a prefix of the current path (`aria-current="page"`), each link at least 44px tall, fixed at the bottom with safe-area padding.
- `(app)/layout.tsx` wraps children in `AuthGate`, a header with the page title, `BottomTabs`, and bottom padding so content is never hidden. Each placeholder page shows its title and a one-line "Coming in Phase N" note. `More` has a **Log out** button calling `logout()` then navigating to `/login`.

- [ ] **Step 1: Write failing tests**: `TABS` has exactly the five labels in order; `BottomTabs` at `/clients/123` marks only Clients `aria-current="page"`; every link has a class giving min height 44px (`min-h-11`); `More` page Log out calls `logout` and navigates to `/login`.
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** the components and pages (lucide-react icons, Tailwind). Root `/` redirects to `/today`; `/login` stays outside the `(app)` group.
- [ ] **Step 4: Run** tests. Expected: PASS. Then run `npm run dev`, log in at 360px width in a browser device emulator: five tabs visible, active tab highlighted, no horizontal scroll, Log out returns to `/login` and a reload of `/today` stays on `/login`.
- [ ] **Step 5: Commit** `feat(web): mobile shell with bottom tabs and logout`.

### Task 6: Installable PWA and phone verification

**Files:**
- Create: `apps/web/app/manifest.ts`, `apps/web/app/manifest.test.ts`, `apps/web/public/sw.js`, `apps/web/components/RegisterSW.tsx`, `apps/web/scripts/make-icons.mjs`, `apps/web/public/icon-192.png`, `apps/web/public/icon-512.png`
- Modify: `apps/web/app/layout.tsx` (render `RegisterSW`, theme-color, apple-touch-icon)

**Interfaces:**
- Produces: default export `manifest(): MetadataRoute.Manifest` with `name: "Client Manager"`, `short_name: "Clients"`, `start_url: "/today"`, `display: "standalone"`, `background_color: "#F5F7FB"`, `theme_color: "#1F2A5A"`, icons 192 and 512 (PNG, one `purpose: "maskable"`).
- `sw.js`: caches only static build assets for fast start; **never caches `/api/*`**; falls back to network for everything else (v1 is not offline-capable for data).

- [ ] **Step 1: Write failing test** `manifest.test.ts`: values above, both icons listed, `start_url` begins with `/`, no icon `src` is missing from `public/`.
- [ ] **Step 2: Run** `npx vitest run manifest`. Expected: FAIL.
- [ ] **Step 3: Implement** the manifest, `make-icons.mjs` (sharp renders a navy rounded square with a teal "C" to the two PNG sizes), `sw.js`, and `RegisterSW` (registers `/sw.js` in production only; failure is silent).
- [ ] **Step 4: Run** tests, then `npm run check` from the repo root. Expected: all PASS.
- [ ] **Step 5: Verify on a phone**: run `npm run dev -- -H 0.0.0.0` equivalent for web, open `http://<PC-LAN-IP>:3000` on the phone, log in, confirm the shell fits and the browser offers "Add to Home Screen" (needs HTTPS for full install prompt; on plain LAN HTTP confirm manifest at `/manifest.webmanifest` loads and note the HTTPS requirement for Phase 8).
- [ ] **Step 6: Commit** `feat(web): installable PWA manifest and service worker`.

---

## Self-Review

- **Spec coverage:** login/session/30-day cookie/CLI reset (Tasks 1-3), same-origin proxy already in Phase 0, bottom tab bar and phone-first layout (Task 5), PWA manifest + service worker (Task 6), rate limit and argon2id from the security checklist (Tasks 1, 3). The floating "+" button is deliberately deferred to Phase 2, when there is something to add.
- **Type consistency:** `buildApp` deps change in Task 3 and `health.test.ts` is updated there; `Env.SESSION_SECRET` is defined in Task 1 and consumed in Task 3; `login/me/logout` defined in Task 4 and consumed in Tasks 4-5.
- **Review Focus:** each item has a named test in the owning task.
- **Known limit:** the install prompt requires HTTPS, which arrives with deployment (Phase 8); Task 6 verifies the manifest and the shell over LAN instead.
