# Client Manager: Insurance Renewals + Used Vehicle Deals — Design

Date: 2026-11-19 · Status: draft for approval

## Intent and why
One person runs two businesses from one Excel sheet: (1) motor insurance renewals with follow-ups, (2) buying and selling second-hand cars and bikes. Excel is clumsy on a phone, loses follow-up history (the sheet's Remarks column is empty; every row just says "follow up"), and repeats customer and vehicle data on every row. Build a mobile-first web app where one client record can hold insurance policies and/or vehicle deals, entry is fast, and Excel import/export means they never have to open Excel again.

## Goals
- Very easy data entry on a phone: big touch targets, minimal required typing, smart defaults, quick-add.
- "Today" home screen: overdue and upcoming renewals, with one-tap Call and WhatsApp.
- Full CRUD for clients, policies, follow-ups, vehicle deals, expenses, attachments.
- Follow-up history per policy (date, note, outcome, next reminder date).
- Vehicle deal tracking: bought-from, sold-to, buy/sell price, expenses (date, amount, note), photos/documents, auto-calculated profit.
- Import from the existing workbook (`Asif_Renewal 2026.xlsx`, 46 columns, 79 rows) and export to Excel at any time.
- Search and filter everywhere (name, phone, vehicle reg no, policy no, status, due month).

## Non-goals
- No native mobile app. No multi-user, roles or multi-branch (single user, one login).
- No commission accounting, no insurer API integration, no automated WhatsApp/SMS sending (links that open WhatsApp/dialer only).
- No other lines of business beyond what the sheet shows (all 79 rows are Motor).

## Anti-goals (failure even if it works)
- Forms that feel like the 46-column sheet. Long forms must be sectioned and collapsible; optional fields hidden behind "More details".
- Data entry that needs a laptop. Every flow must be usable one-handed on a phone.
- Silent data loss on import (bad rows must be reported, not dropped).

## Constraints (decided by the user)
- Frontend: React + Next.js. Backend: Node.js. Database: PostgreSQL (relational). Hosted on the user's own VPS.
- Web only (installable as PWA is fine). Single user.
- Which fields are compulsory: user left to the builder's judgement; keep compulsory fields to the minimum useful set and make everything else optional.

## Approaches considered
- A. Phone-only PWA with local storage: rejected (no backup, no laptop access).
- B. Web app + hosted DB (Supabase/Firebase): superseded by user's choice of own VPS.
- C. Native app: rejected by user.
- **Chosen (user's decision): Next.js frontend + separate Node.js API + PostgreSQL on the VPS.**

## Data model (my proposal, builder may refine)
```
Client ─┬─ Policy ──── FollowUp
        │     └ vehicle snapshot (reg no, make/model, ...)
        └─ VehicleDeal ─┬─ DealExpense
                        └─ Attachment (photos/docs; also attachable to Policy)
```
- **Client**: name, mobile, alt mobile, email, address/notes, tags (insurance / vehicle-trade). Clients can be seller and/or buyer in deals and policyholders.
- **Vehicle** (shared by policy and deal): reg no, make/model, reg year, fuel, CC/GVW, seating, engine no, chassis no.
- **Policy** (from sheet columns): policy type (New/Rollover), LOB, insurer, product, sub-product, policy no, proposal no, start/end/due date, login/issuance date, net/GST/gross premium, sum assured, OD/TP premium, NCB%, commission basis, credited premium, payment mode, associate code/name, RM/SA, BM, policy copy status, status.
- **FollowUp**: policy, date, note, outcome (called, no answer, promised, renewed, lost), next reminder date. Policy "status" derives from the latest follow-up but stays editable.
- **VehicleDeal**: vehicle, seller client + buy date + buy price, buyer client + sell date + sell price, status (in stock / sold), profit = sell − buy − sum(expenses).
- **DealExpense**: deal, date, amount, category (repair, paint, papers, transport, other), note.
- **Attachment**: file, owner (deal or policy), caption, type. Files stored on VPS disk, DB stores metadata; images resized for phone viewing.

## Key behaviours
- **Excel import**: upload `.xlsx`, map columns (auto-map the known layout), preview, then commit. Customers de-duplicated by mobile (fallback: name); policies de-duplicated by policy no. Report created / updated / skipped rows with reasons. Missing mobile/email/name is allowed (20/79 rows lack contact info; 3 lack a name).
- **Excel export**: policies sheet in the original column layout, plus deals sheet with expenses and profit.
- **Reminders**: Today screen lists follow-ups due today/overdue and policies due in the next N days. No push notifications in v1.
- **Auth**: single-user login (password hashed, httpOnly session cookie), HTTPS on VPS.
- **Backups**: nightly `pg_dump` plus the uploads folder; documented restore. (Builder to confirm approach on the VPS.)

## Mobile UI direction
Bottom tab bar: Today · Clients · Policies · Deals · More. A floating "+" with Add Client / Policy / Deal / Follow-up. Detail screens show the key facts first and a big Call / WhatsApp / Add follow-up row. Photos via camera or gallery upload.

## Decisions added after builder review (assistant's calls unless noted)
- **Vehicles and renewals:** `Vehicle` is its own table, keyed by reg no (unique when present). Policies and deals both point to a Vehicle, so a car the user insures and later buys/sells is one record. A renewal creates a NEW Policy row with `renewal_of` pointing at the previous policy; the old one is marked renewed. Import dedupes by policy no; a renewed policy with a new number is a new row linked by vehicle.
- **Workbook mapping (verified against the real file, 79 rows):** all 46 columns are kept, none dropped. Client-level: customer name, mobile, email. Vehicle-level: reg no/date, make/model, engine, chassis, CC/GVW, fuel, seating. Everything else is policy-level. Dates are real Excel dates. The sheet's two "Status" columns are Issued (policy) and "follow up" (renewal status, free text); the second maps to a renewal-status field (follow up / promised / renewed / lost / other). The empty "Remarks" column maps to policy notes. Dedupe customers by mobile, falling back to exact name; rows with neither create a client with no contact details, flagged in the import report.
- **Export:** original column layout, round-trips the 46 columns; deal data goes in a separate sheet.
- **Today screen:** shows (1) follow-ups with a reminder date due today or overdue and (2) policies due within N days, N=30 by default and editable in settings. Policies marked renewed or lost are excluded. Ordered overdue first, then by date. A status edited by hand sticks until the next follow-up is added, which then sets the status.
- **Deals:** one buy and one sell per deal (v1). Seller and buyer are optional; either a linked Client or just a name and phone typed inline, to keep walk-in sales quick.
- **Auth/deployment shape:** Next.js proxies `/api` to the Node API so it's one origin with a session cookie, no CORS. Single password, 30-day session, reset via a CLI command on the server.

## Left to the builder
Exact compulsory fields (minimal), ORM and migrations, UI library and styling, validation rules, image resizing, import dedupe details, deployment (reverse proxy, process manager), test strategy.
