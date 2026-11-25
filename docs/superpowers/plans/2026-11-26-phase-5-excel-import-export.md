# Phase 5: Excel Import and Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From the More tab the owner can import the existing renewal workbook (`Asif_Renewal 2026.xlsx`, 79 rows) after seeing a preview, and export all policies back to an Excel file in the same 46-column layout. Re-importing the same file changes nothing.

**Architecture:** `apps/api/src/import/` parses a workbook (ExcelJS) into cleaned rows, then one runner applies them inside a single database transaction. **Preview and commit run the same code**; preview rolls the transaction back, so what you preview is exactly what commit does. Upload is stateless: the browser sends the same file to `/preview` and then to `/commit`. Export builds the workbook from policies + clients + vehicles.

**Tech Stack:** ExcelJS (read/write .xlsx), `@fastify/multipart` (upload), existing stack.

**Spec:** `docs/superpowers/specs/2026-11-19-client-manager-design.md` ("Excel import", "Excel export") and `docs/TECHNICAL.md` Section 6.

## Global Constraints

- Real workbook facts (verified): sheet `Sheet1`, header row 1, 46 columns, 79 rows, no blank names / policy numbers / due dates, 20 rows without mobile, mobiles are numbers or text, `Status` appears twice (first = issue status "Issued", second = renewal status "follow up"), last header is `Remarks ` with a trailing space, dates are real Excel dates (format `mm-dd-yy`), `Due Month` is the first day of the due month (format `mmm-yy`), `Vehicle Reg Date` holds a year (e.g. 2020), `CC/GVW` is a number or text like `798/2120`.
- **Column mapping (header, matched case/space-insensitively; duplicates matched by position):** Sr. No (ignored), Policy Type→policyType, LOB→lob, Associate Code/Name→associateCode/associateName, RM/SA Name→rmSaName, BM Name→bmName, Proposal No→proposalNo, Policy No→policyNo, Payment Mode→paymentMode, Premium Payment Mode→premiumPaymentMode, Customer Name→client.name, Mobile No→client.mobile, Email ID→client.email, Product Name→product, Sub Product Name→subProduct, Insurance Company→insurer, Premium Payment Term→premiumPaymentTerm, Policy Term→policyTerm, Login/Issuance/Start/End/Due Date→loginDate/issuanceDate/startDate/endDate/dueDate, Due Month (ignored; derived), Net Premium/GST AMT/Gross Premium/Sum Assured→netPremium/gstAmt/grossPremium/sumAssured, Vehicle Reg No→vehicle.regNo, Vehicle Reg Date→vehicle.regYear, VehicleMakeModel→vehicle.makeModel, Engine No/Chassis No→vehicle.engineNo/chassisNo, CC/GVW→vehicle.ccGvw (text), Fuel Type→vehicle.fuel, SeatingCapacity→vehicle.seating, ODPremiumAmt/TPPremiumAmt→odPremium/tpPremium, Status (1st)→issueStatus, Policy Copy→policyCopyStatus, NCB%→ncbPercent, Comission Based On→commissionBasedOn, Credited Premium→creditedPremium, Status (2nd)→renewalStatus, Remarks→notes. Unknown headers are reported as "ignored column", never an error.
- Renewal status text mapping (case/space-insensitive): follow up|followup|follow_up→follow_up, promised→promised, renewed→renewed, lost→lost, anything else→other, blank→follow_up.
- **Dedupe (changed after checking the real file: 6 phone numbers are each used by several different customers, 35 rows, up to 10 names on one number, so phone alone must NOT merge clients):** a row reuses an existing client only when the **normalized name (case-insensitive) matches** AND the phone matches by `mobileKey` (last 10 digits). With a phone: same name + same phone, else same name and the existing client has no phone (the phone is then filled in), else a new client. Without a phone: reuse the client with that exact name when there is exactly one; if several share the name, use the oldest and add a warning; if none, create. The report notes how many phone numbers appear on more than one customer name (kept as separate clients). Vehicle by normalized reg no (no reg no: a new vehicle, or the existing policy's vehicle when the policy is matched); policy by `policyNo`. A policy that already exists is **updated** with the file's values (blank cells do not erase data) **except `renewalStatus`, which is never changed by a re-import** (follow-up progress made in the app must not be reset by an old sheet); otherwise created. A row without a policy number is created every time and gets a warning.
- A row is **skipped with a reason** (never silently) when: no customer name, no due date (due date falls back to end date), a date/number/enum cell that does not validate. Blank rows are ignored. A client with no mobile imports fine.
- Limits: `.xlsx` only (zip signature checked), 10 MB, 20,000 data rows.
- Export columns, order, header text (including `Remarks ` and both `Status`), date format `mm-dd-yy`, `Due Month` format `mmm-yy`, `Sr. No` regenerated 1..n (sorted by due date, then client name); renewal status written as `follow up | promised | renewed | lost | other`; empty values are empty cells.
- All routes need the session. Real customer data is never committed: the golden test reads the real file from `CM_GOLDEN_XLSX` or `E:/Asif_Renewal 2026.xlsx` and is skipped if absent; committed tests build small workbooks in code.
- Mobile-first UI at 360px; touch targets at least 44px. Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Importing the same file twice: second run creates nothing and changes nothing (Tasks 2, 3).
- Preview and commit agree exactly, and preview writes nothing (Task 2).
- A bad row (impossible date, text in a money cell, unknown policy type) is skipped with its row number and reason; the other rows still import; one bad row never aborts the batch (Tasks 1, 2).
- Non-xlsx upload, empty file, corrupt zip, a workbook with the wrong sheet/headers, a 0-row workbook: clean 400 messages, no 500 (Task 2).
- Same customer on two rows (same name and same mobile in two formats; or no mobile, same name) becomes one client; two different names sharing one mobile stay two clients (Task 2).
- Phone numbers stored as numbers, as text with spaces, `+91...`, or with a trailing `.0` all clean up; leading zeros kept (Task 1).
- Export of an empty database yields a valid workbook with only headers; special characters, emoji, long text, and formula-looking text (`=1+1`) are exported as plain text (Task 3).
- Round trip: import the real/golden file, export, re-import: no changes, and every exported cell equals the original except `Sr. No` and `Due Month` formatting (Task 3).
- Upload of a large (several thousand rows) file completes within the transaction timeout and does not freeze the page (Tasks 2, 4).

---

### Task 1: Workbook parser

**Files:**
- Create: `apps/api/src/import/columns.ts`, `apps/api/src/import/parse.ts`, `apps/api/test/import-parse.test.ts`, `apps/api/test/workbook.ts` (test helper that builds a workbook buffer)
- Modify: `apps/api/package.json` (`exceljs`)

**Interfaces:**
- `COLUMNS: readonly ColumnDef[]` where `ColumnDef = { header: string; target: string | null; kind: "text" | "date" | "money" | "int" | "phone" | "status" | "ccgvw" }` in the original order (the single source for both import and export).
- `parseWorkbook(buffer: Buffer): Promise<ParsedWorkbook>` where `ParsedWorkbook = { rows: ParsedRow[]; problems: RowProblem[]; ignoredColumns: string[]; totalRows: number }`; `ParsedRow = { rowNumber: number; client: { name: string; mobile?: string; email?: string }; vehicle: { regNo?: string; makeModel?: string; regYear?: number; engineNo?: string; chassisNo?: string; ccGvw?: string; fuel?: string; seating?: number }; policy: Record<string, unknown>; warnings: string[] }`; `RowProblem = { rowNumber: number; message: string }`.
- Throws `ImportError(message)` (exported) for file-level problems: not a zip/xlsx, no worksheet, none of the expected headers found, more than 20,000 data rows.

- [ ] **Step 1: Write failing tests** with workbooks built by the helper (real ExcelJS buffers): a full valid row maps every column (assert each field incl. both Status columns by position, `Remarks ` trailing space, Due Month ignored, Sr. No ignored); dates as Date cells and as ISO text become `YYYY-MM-DD`; mobile as number `9920732667`, as `"98207 32667"`, as `"+91 98207-32667"`, as `"9820732667.0"`, as `"09820732667"` all clean; money from number and from text `"1,23,456.50"`; `CC/GVW` number 1582 → `"1582"` and `"798/2120"` stays; year 2020 → regYear; blank row ignored; missing name / missing due date (falls back to end date) / impossible date `2026-02-30` / text `abc` in Net Premium / policy type `Weird` → problem with row number and reason, other rows unaffected; unknown header listed in `ignoredColumns`; status mapping table; empty file, non-zip bytes, corrupt zip, sheet with no known headers, 20,001 rows → `ImportError` with a clear message.
- [ ] **Step 2: Run** `npx vitest run import-parse`. Expected: FAIL.
- [ ] **Step 3: Implement** columns and parser (read first worksheet; header by normalized text; duplicate `Status` by order; cells via `cell.value` handling ExcelJS rich text, formula results, hyperlinks; Dates converted with UTC parts). Install `exceljs`.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): excel workbook parser`.

### Task 2: Import runner and routes (preview / commit)

**Files:**
- Create: `apps/api/src/import/run.ts`, `apps/api/src/import/routes.ts`, `apps/api/test/import.test.ts`
- Modify: `apps/api/src/app.ts` (register multipart + routes), `apps/api/package.json` (`@fastify/multipart`)

**Interfaces:**
- `runImport(db: PrismaClient, parsed: ParsedWorkbook, opts: { dryRun: boolean }): Promise<ImportReport>`; `ImportReport = { dryRun: boolean; totalRows: number; created: { clients: number; vehicles: number; policies: number }; updated: { policies: number }; unchanged: number; skipped: RowProblem[]; warnings: { rowNumber: number; message: string }[]; ignoredColumns: string[] }`. Runs in one interactive transaction (timeout 120 s); dry run throws a private signal to roll back after building the report.
- `POST /api/import/preview` and `POST /api/import/commit`: multipart field `file` → `ImportReport`; file-level problems → 400 `{ error: { code: "bad_file", message } }`; no file → 400 `no_file`; over 10 MB → 413.

- [ ] **Step 1: Write failing tests** for every Review Focus line owned here: importing twice (counts then all `unchanged`, DB row counts identical); preview then commit report the same numbers and preview leaves the DB empty; a bad row is skipped while good rows import (report lists row number + reason); same mobile in two formats and same-name-no-mobile become one client each; existing client by mobile is reused; existing policy by number is updated (changed field), blank cells do not erase existing values; vehicle reused by reg no; row without policy number creates each time with a warning; a client with no phone imports; non-xlsx / empty / corrupt / no multipart / wrong headers → 400 with message; 401 without session; a 3,000-row workbook commits in a few seconds.
- [ ] **Step 2: Run** `npx vitest run import.test`. Expected: FAIL.
- [ ] **Step 3: Implement** the runner (sequential rows inside the transaction so later rows see earlier creations; "unchanged" = existing policy whose imported fields already equal) and routes.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): excel import with preview and commit`.

### Task 3: Export and round trip

**Files:**
- Create: `apps/api/src/export/routes.ts`, `apps/api/src/export/build.ts`, `apps/api/test/export.test.ts`, `apps/api/test/golden.test.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- `buildPoliciesWorkbook(db: PrismaClient): Promise<Buffer>`; `GET /api/export/policies.xlsx` → the file with `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` and `Content-Disposition: attachment; filename="policies-YYYY-MM-DD.xlsx"` (date in the app time zone).

- [ ] **Step 1: Write failing tests**: empty database → valid workbook with only the 46 headers (exact text incl. `Remarks `, two `Status`); one policy exports every field in the right column with right formats (`mm-dd-yy`, `mmm-yy`); `Sr. No` sequential in due-date order; deleted policies/clients excluded; special characters, emoji, long text and `=1+1` stay text; renewal status words; response headers; 401 without session; **round trip**: build workbook A in code, import, export, parse export → values equal A except `Sr. No`/`Due Month`; import the export again → all `unchanged`. `golden.test.ts` does the same with the real file (skipped when absent).
- [ ] **Step 2: Run** `npx vitest run export golden`. Expected: FAIL.
- [ ] **Step 3: Implement** using `COLUMNS` as the source of order/headers/formats.
- [ ] **Step 4: Run** `npm test -w @cm/api`. Expected: PASS (golden skipped or passing).
- [ ] **Step 5: Commit** `feat(api): excel export in the original column layout`.

### Task 4: Import and export on the More tab

**Files:**
- Create: `apps/web/lib/importApi.ts`, `apps/web/lib/importApi.test.ts`, `apps/web/components/ImportCard.tsx`, `apps/web/components/ImportCard.test.tsx`, `apps/web/components/ExportCard.tsx`
- Modify: `apps/web/app/(app)/more/page.tsx`

**Interfaces:**
- `previewImport(file: File, fetcher?)`, `commitImport(file: File, fetcher?)` → `ImportReport`; send `FormData` without a manual Content-Type; errors via the shared `request` helper (400 `bad_file` message shown as is).
- `<ImportCard />`: file picker (`accept=".xlsx"`) → "Check file" → summary (new clients / new policies / updated / unchanged / skipped count), expandable lists of skipped rows (row number + reason) and warnings, then "Import now" (disabled until a preview succeeded for the current file, locked while running) → result; changing the file clears the preview. `<ExportCard />`: a "Download Excel" link to `/api/export/policies.xlsx`.

- [ ] **Step 1: Write failing tests**: `importApi` posts FormData to the right URL with no manual Content-Type; maps `bad_file` to its message; `ImportCard`: Import disabled before preview; preview shows the counts and skipped rows; Import calls commit once (double tap); changing the file resets; server error shows message and keeps the file; very long lists are capped with "and N more".
- [ ] **Step 2: Run** `npx vitest run`. Expected: FAIL.
- [ ] **Step 3: Implement** and add both cards to the More page.
- [ ] **Step 4: Run** `npm run check`. In the browser at 360px with the real workbook: preview shows 79 policies to create; import; Policies list and Today show them; export downloads a file that opens and re-imports as "unchanged"; then remove the imported data.
- [ ] **Step 5: Commit** `feat(web): excel import and export on the More tab`.

---

## Self-Review

- **Spec coverage:** TECHNICAL.md Section 6 (preview, commit, report, dedupe by mobile/policy no, 46-column export) maps to Tasks 1-4. The separate deals workbook waits for Phase 6 (no deals exist yet).
- **Deliberate choices:** one transaction rolled back for preview (guarantees preview == commit); stateless upload (no server-side session); `Sr. No` and `Due Month` regenerated rather than stored; the real customer workbook is never committed.
- **Type consistency:** `COLUMNS`, `ParsedRow`, `RowProblem`, `ImportReport` defined in Tasks 1-2 and used by name in Tasks 2-4.
