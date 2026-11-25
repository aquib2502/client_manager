# Phase 6: Vehicle Deals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner can record second-hand car and bike deals on a phone: the vehicle, who it was bought from and for how much, repair/other expenses with dates, who it was sold to and for how much, photos and documents, and always see the profit. A "Deals" tab lists stock and sold vehicles with a business summary, and deals export to Excel.

**Architecture:** `apps/api/src/deals/` (CRUD, expenses, summary, profit), `apps/api/src/attachments/` (authenticated upload/serve/delete, files on disk, images resized with sharp), `apps/api/src/export/deals.ts` (deals workbook). Web: Deals list + form + detail page with expenses, profit card and photo grid; reuses `ClientPicker`.

**Tech Stack:** Existing stack plus `sharp` in the API.

**Spec:** `docs/superpowers/specs/2026-11-19-client-manager-design.md` (VehicleDeal, DealExpense, Attachment, profit) and `docs/TECHNICAL.md` Sections 3, 4, 7, 8.

## Global Constraints

- All routes need the session. Error shape `{ error: { code, message, fields? } }`. Dates `YYYY-MM-DD`; money as numbers with `MAX_MONEY` (numeric(12,2)).
- **Compulsory for a deal: a vehicle identified by registration number OR make/model.** Everything else (prices, dates, parties, notes) is optional so a deal can be entered in seconds and completed later.
- Vehicle: found-or-created by normalized reg no (like policies); a "NEW ..." placeholder never matches; `kind` (Car/Bike/Other) optional.
- Parties: "bought from" and "sold to" are each a linked client (`sellerClientId` / `buyerClientId`, must be a live client) OR typed name + mobile (walk-in); when a client is linked the typed fields are cleared. Output shows the client's current name/mobile when linked.
- Status `in_stock | sold`, default `in_stock`, set explicitly (the UI "Mark as sold" sets it with the sale details).
- **Profit = sellPrice - buyPrice - sum(expenses), exact to paise; only for `sold` deals with both prices, otherwise `null`.** `costSoFar = (buyPrice ?? 0) + sum(expenses)`. Use shared `calcProfit`.
- Expense: `amount` required (>= 0), `date` default today (app time zone), optional `category` (suggested: Repair, Paint, Papers, Transport, Other) and `note`. Deleting an expense is permanent.
- Deals soft-delete with restore, like clients/policies.
- Attachments: images (JPEG, PNG, WebP, GIF) and PDF only, detected by **file signature** not by name/mime; max 15 MB; images auto-rotated, stripped of metadata, resized to max 1600 px JPEG (quality 80) plus a 320 px thumbnail; PDFs stored as is. Stored under `UPLOAD_DIR` (default `<repo>/uploads`, gitignored) as `yyyy/mm/<uuid>.<ext>`; the user's file name is never used on disk. Served only through authenticated routes with `X-Content-Type-Options: nosniff`.
- Mobile-first, 360px, touch targets at least 44px. Tests that touch the DB run only against `clientmanager_test`; uploads in tests go to a temp directory. Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Profit is right to the paisa and `null` (not NaN/0) when unsold or a price is missing; editing an expense or price updates it (Task 1).
- A deal with only a vehicle saves; no vehicle identity is a field error; a linked client that is deleted/unknown is a field error; linking a client clears typed party fields (Task 1).
- Same reg no in two deals reuses the vehicle; a "NEW MUMBAI MH 47" placeholder does not (Task 1).
- Summary totals ignore deleted deals and handle deals with missing prices (Task 1).
- Upload: a text file renamed `.jpg`, a 20 MB file, a corrupt image, an empty file, a zip, an animated GIF, a rotated phone photo, a PDF; wrong field name; no session. Failed processing leaves no file on disk and no DB row (Task 2).
- Serving: another user's path cannot be requested (ids only); a deleted attachment's files are gone; deleted/unknown deal -> 404 (Task 2).
- Export: empty database, special characters and formula-looking text stay text, profit column equals the API's (Task 3).
- Web: double taps on Save / Mark as sold / Add expense / Upload cannot duplicate; a failed upload shows which file failed and keeps the others; very long names/notes wrap; no dead Call/WhatsApp for parties without phone (Tasks 4-5).

---

### Task 1: Deals and expenses API

**Files:**
- Create: `packages/shared/src/deal.ts`, `packages/shared/src/deal.test.ts`, `apps/api/src/deals/{dto,routes,expenses}.ts`, `apps/api/test/{deals,expenses}.test.ts`
- Modify: `packages/shared/src/index.ts`, `apps/api/src/app.ts`

**Interfaces:**
- Shared: `DEAL_STATUSES`, `EXPENSE_CATEGORIES`, `dealInputSchema` (vehicle object required: `regNo` or `makeModel` present; `status`, `buyDate`, `buyPrice`, `sellDate`, `sellPrice`, `notes`, `sellerClientId`, `sellerName`, `sellerMobile`, `buyerClientId`, `buyerName`, `buyerMobile`), `expenseInputSchema`.
- `DealDto` = `{ id, status, vehicle: { id, regNo, regNote, makeModel, regYear, fuel, kind }, seller: Party | null, buyer: Party | null, buyDate, buyPrice, sellDate, sellPrice, notes, expensesTotal, costSoFar, profit, expenseCount, attachmentCount, createdAt }` with `Party = { clientId: string | null; name: string | null; mobile: string | null }`; the detail response adds `expenses: ExpenseDto[]` (`{ id, dealId, date, amount, category, note }`, newest first).
- Routes: `GET /api/deals?status=&q=&page=&pageSize=`; `GET /api/deals/summary` → `{ inStock: { count, invested }, sold: { count, profit, withoutPrices } }`; `GET /api/deals/:id`; `POST /api/deals` (201); `PATCH /api/deals/:id` (partial; `""`/`null` clears optional fields; nested `vehicle` updates the deal's own vehicle fields); `DELETE` (204 soft) + `POST /:id/restore`; `POST /api/deals/:id/expenses`; `PATCH/DELETE /api/deals/:id/expenses/:eid`.

- [ ] **Step 1: Write failing tests** for every Review Focus line owned here plus: filters/search (reg no, make/model, party names incl. linked client names, wildcards as text), ordering (in stock first, newest purchase first), pagination, 404s for unknown/deleted/non-uuid, 401, repeated query parameters never 500, expenses CRUD with default date from the app clock, expense on a deleted deal 404, profit recalculated after an expense edit/delete, amount over `MAX_MONEY` -> 400.
- [ ] **Step 2: Run** `npx vitest run deal expenses` in `apps/api` and `packages/shared`. Expected: FAIL.
- [ ] **Step 3: Implement** schemas, DTO mapper, routes.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): vehicle deals with expenses, profit and summary`.

### Task 2: Photos and documents (attachments)

**Files:**
- Create: `apps/api/src/attachments/{routes,store}.ts`, `apps/api/test/attachments.test.ts`, `apps/api/test/images.ts` (generates test images with sharp)
- Modify: `apps/api/src/app.ts` (`uploadDir` dependency, multipart limit 16 MB with a 10 MB check in the import route), `apps/api/src/server.ts`, `apps/api/src/env.ts` (`UPLOAD_DIR`), `apps/api/package.json` (`sharp`)

**Interfaces:**
- `AttachmentDto` = `{ id, dealId, kind: "image" | "pdf", mime, sizeBytes, caption, createdAt, url, thumbUrl | null }`.
- `POST /api/deals/:id/attachments` (multipart `file`, optional field `caption`) → 201 `AttachmentDto`; `GET /api/deals/:id/attachments` (oldest first); `GET /api/attachments/:id/file`, `GET /api/attachments/:id/thumb`; `PATCH /api/attachments/:id` `{ caption }`; `DELETE /api/attachments/:id` (204, removes files).
- Errors: 400 `no_file`, 400 `unsupported_type` ("Only photos (JPEG, PNG, WebP, GIF) and PDF files are allowed"), 400 `bad_image`, 413 `too_large`.

- [ ] **Step 1: Write failing tests** for every upload/serve Review Focus line (temp upload dir; real tiny images from sharp; a rotated-EXIF image comes out upright and without EXIF; thumb <= 320 px; big image <= 1600 px; PDF served with `application/pdf`; `nosniff` header; files exist on disk after upload and are gone after delete; a failure leaves no orphan file/row; 401 without session).
- [ ] **Step 2: Run** `npx vitest run attachments`. Expected: FAIL.
- [ ] **Step 3: Implement** the store (write to temp name then rename; remove on failure) and routes.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): authenticated photo and document uploads for deals`.

### Task 3: Deals Excel export

**Files:**
- Create: `apps/api/src/export/deals.ts`, `apps/api/test/export-deals.test.ts`
- Modify: `apps/api/src/export/routes.ts`

**Interfaces:**
- `GET /api/export/deals.xlsx`: workbook with sheet **Deals** (columns: Vehicle Reg No, Make/Model, Year, Fuel, Type, Status, Bought From, Bought From Mobile, Buy Date, Buy Price, Expenses Total, Sold To, Sold To Mobile, Sell Date, Sell Price, Profit, Notes) and sheet **Expenses** (Vehicle, Date, Category, Amount, Note); live deals only; `deals-YYYY-MM-DD.xlsx` filename; dates `mm-dd-yy`.

- [ ] **Step 1: Write failing tests**: empty database gives headers only on both sheets; a deal with two expenses produces one Deals row (profit = API profit) and two Expenses rows; deleted deals excluded; text stays text (`=1+1`, emoji); linked-client party names; 401.
- [ ] **Step 2: Run** `npx vitest run export-deals`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): deals excel export`.

### Task 4: Deals list and add/edit form

**Files:**
- Create: `apps/web/lib/dealsApi.ts` (+ test), `apps/web/components/{DealCard,DealForm,DealSummary}.tsx` (+ tests), `apps/web/app/(app)/deals/{new/page,[id]/edit/page}.tsx`
- Modify: `apps/web/app/(app)/deals/page.tsx`

**Interfaces:**
- `dealsApi`: `listDeals`, `getDeal`, `createDeal`, `updateDeal`, `deleteDeal`, `restoreDeal`, `getDealSummary`, `addExpense`, `updateExpense`, `deleteExpense`, `listAttachments`, `uploadAttachment(dealId, file, fetcher?)` (FormData, no manual Content-Type), `deleteAttachment` and the DTO types; bodyless requests send no `Content-Type`.
- `<DealCard deal />`: vehicle label (`vehicleLabel`), status badge (In stock / Sold), buy price, cost so far (stock) or profit (sold, green/red), party names. `<DealSummary />`: in-stock count and money invested, sold count and total profit. Deals page: summary, filter chips (All, In stock, Sold), search, list, Load more, FAB.
- `<DealForm />`: essentials first: Vehicle reg no, Make/model, Type (Car/Bike), Bought from (`ClientPicker` or none), Buy price, Buy date; collapsed "More details": year, fuel, engine/chassis no, notes. Same lock-after-success / field-error behaviour as `PolicyForm`; compulsory vehicle message "Enter the registration number or make/model".

- [ ] **Step 1: Write failing tests**: API helper URLs/encoding/no-Content-Type; `DealCard` (profit colour and sign, cost-so-far, long names wrap, no vehicle fallback); `DealForm` (vehicle required, essentials-only payload, new-client party created once, server field errors, double submit); summary rendering and error state.
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** and wire the pages (create -> detail page).
- [ ] **Step 4: Run** `npm run check`. Browser at 360px: add two deals, see list, filters, summary.
- [ ] **Step 5: Commit** `feat(web): deals list, summary and add/edit form`.

### Task 5: Deal detail: expenses, sale, profit, photos

**Files:**
- Create: `apps/web/components/{ExpenseForm,ExpenseList,SaleForm,ProfitCard,PhotoGrid}.tsx` (+ tests), `apps/web/app/(app)/deals/[id]/page.tsx`
- Modify: `apps/web/components/ExportCard.tsx` (second link "Download deals")

**Interfaces:**
- Detail page: vehicle header, status chips, **Bought** block, **Expenses** (list + add form with category chips), **Sold** block with `<SaleForm />` ("Mark as sold": buyer via `ClientPicker`, sell price, sell date default today; also edits an existing sale) and "Back to stock", `<ProfitCard />` (Sold - Bought - Expenses = Profit with the three lines, or "Profit shows once sold and both prices are entered"), `<PhotoGrid />` (thumbnails, tap to open full image/PDF in a new tab, caption-less, delete with two-tap confirm; "Add photos" using `<input type="file" accept="image/*,application/pdf" multiple>` with capture available on phones; uploads one by one with per-file status and retry), notes, Edit, Delete with Undo.

- [ ] **Step 1: Write failing tests**: `ProfitCard` lines and signs; `ExpenseForm` (amount required, category chip toggle, date default, double submit, error); `SaleForm` (price and buyer optional, status becomes sold, double submit); `PhotoGrid` (uploads files sequentially, shows failures per file and keeps successes, rejects files over 15 MB or wrong type before sending, delete two-tap).
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** components and the page.
- [ ] **Step 4: Run** `npm run check`. Browser at 360px: a full deal (buy, expenses, sell, profit, upload a photo and a PDF, open them, delete one), Undo on deal delete, deals export downloads.
- [ ] **Step 5: Commit** `feat(web): deal page with expenses, sale, profit and photos`.

---

## Self-Review

- **Spec coverage:** TECHNICAL.md Sections 3, 4, 7, 8 (deals, expenses, profit, attachments with resize/thumbnail, authenticated serving, deals export) map to Tasks 1-5. Policy documents (attachments on policies) are supported by the table but not by any screen yet (deferred).
- **Deliberate choices:** parties are clients or typed walk-in details; status is explicit; profit only for sold deals with both prices; files identified by signature.
- **Type consistency:** `DealDto`, `ExpenseDto`, `AttachmentDto`, `Party` defined in Tasks 1-2 and mirrored by name in Tasks 4-5; `calcProfit` and `MAX_MONEY` from shared.
