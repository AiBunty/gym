# Admin Restructure, Navigation Fix, Members Export, Batch/Attendance & Events Module — Implementation Plan

## Context / Root Causes Found
- `src/app/globals.css` overrides `bg-zinc-950`, `bg-zinc-900`, `text-white`, `text-zinc-400/300/500` with `var(--theme-*)`. The site theme (light/orange) can be active on `<html data-theme=...>`, while many admin bars use `bg-zinc-950/95` (not overridden, stays dark) with `text-zinc-400` (overridden to black in light theme) → **black text on dark/black nav**.
- `src/components/AdminShell.tsx` active item uses `bg-brand-orange text-black`; user wants **white text normally, orange when selected**.
- `src/app/admin/page.tsx` (~3,670 lines) still contains: Website CMS sections (Batch Timings, LAP Sessions/inputs, Personal Training, Featured Event popup, Free Trial Popup, WhatsApp Number, Admin Login Credentials/Admin OTP users), plus tabs for Trial Users, Payment Users, PT Leads, Reports, LAP Reports, Email Settings.
- `src/app/admin/operations/page.tsx` has duplicate **Members** tab and header shortcut links (Main Admin / Lead CRM / Members / WhatsApp) duplicated in pages.
- Members export UI exists at `src/app/admin/members/page.tsx` (toolbar Export + pipeline select) calling `POST /api/admin/members-export`; needs verification/visibility and should include all members.
- No payment gateway/UPI code exists; existing payments are manual. Turso schema is created lazily in `ensureSchema()` in `src/lib/turso.ts`; actions are routed in `tryTursoAction()` and admin allowlist in `src/app/api/admin/actions/route.ts`.
- `/api/qr?text=...&size=...` already generates QR PNGs (used by Forms & QR page).

## Target Admin Information Architecture
Sidebar (`AdminShell`) — left pane desktop, hamburger drawer mobile:
1. Dashboard — `/admin` (overview + quick links)
2. Website CMS — `/admin/website` (Batch Timings, LAP Sessions/registration inputs + LAP toggle, Personal Training, Featured Event popup, Free Trial Popup, WhatsApp Number, Admin Login Credentials/Admin OTP users)
3. Email Settings — `/admin/email`
4. Forms & QR — `/admin/forms` (existing)
5. Events — `/admin/events` (new)
6. Lead CRM — `/admin/crm` (existing)
7. Members — `/admin/members` (only place for member pipeline/admissions/subscriptions; add export + batch display/edit)
8. Attendance — `/admin/attendance` (new daily attendance + WhatsApp notifications)
9. Operations Center — `/admin/operations` (tabs: Overview, Trial Users, Payment Users, PT Leads, Reports, LAP Reports, Shake Approvals, Packages, Rules, Audit Logs — **remove Members**)
10. WhatsApp — `/admin/whatsapp` (existing)

## Work Items (ordered)

### 1. Fix admin theme + navigation contrast
- Add `.admin-shell` class on `AdminShell` root and in `globals.css` define dark admin variables (same values as `:root`) so admin pages are always dark and readable regardless of site theme:
  `--theme-bg-page:#050505; --theme-text-primary:#fff; --theme-text-muted:#a1a1aa; --theme-bg-black:#000; --theme-surface-950:#09090b; --theme-surface-900:#18181b; --theme-surface-800:#27272a; --theme-surface-700:#3f3f46; --theme-border-800:#27272a; --theme-border-900:#18181b;` plus any surface tokens used.
- Sidebar nav links: inactive `text-white`/`text-zinc-200 hover:bg-zinc-900`, active `text-brand-orange bg-brand-orange/10 border-l-2 border-brand-orange` (no black text on orange).
- Page tab bars (Operations, admin dashboard tabs, Members tabs): inactive `text-zinc-200 hover:text-white`; active `text-brand-orange border-b-2 border-brand-orange`; remove black-on-black combinations.
- Remove redundant header shortcut buttons (`Main Admin`, `Lead CRM`, `Members`, `WhatsApp`) from Operations/CRM/Members/Forms/WhatsApp pages; sidebar handles navigation. Keep page titles/actions (Refresh, New Admission, etc.).

### 2. Split monolith `/admin` and move features to sidebar/Operations
- Create `/admin` Dashboard page: KPI cards (reuse actions: `getDashboardSummary`, `getMembershipSummary`, `listLeads` via Turso) + quick links to sections.
- Create `/admin/website` page: move CMS editing state/logic from `src/app/admin/page.tsx` (`loadCmsData`, `saveCms`, `hasUnsavedSection`, `cmsData`, `cmsSections`, etc.) and render sections:
  - Batch Timings
  - LAP Sessions + LAP Registration toggle + LAP registration inputs
  - Personal Training Section
  - Featured Event popup
  - Free Trial Popup (incl. free shake toggle)
  - WhatsApp Number
  - Admin Login Credentials + Admin OTP users/Add Admin (stored in Turso; no Google Sheet wording)
  - Link card to Operations → Packages (keep existing link).
- Create `/admin/email` page: move email settings/email templates tab from `src/app/admin/page.tsx` (preserve SMTP test/save behavior).
- Update `/admin/operations`:
  - Remove Members tab, member state, and Members header link.
  - Add tabs for **Trial Users**, **Payment Users**, **PT Leads**, **Reports**, **LAP Reports** by moving the existing tab components/logic from `admin/page.tsx` (extract reusable components e.g. `src/components/admin/TrialUsersPanel.tsx`, `PaymentUsersPanel.tsx`, `PtLeadsPanel.tsx`, `ReportsPanel.tsx`, `LapReportsPanel.tsx`).
  - Keep existing Overview (revenue summary), Shake Approvals, Packages, Rules, Audit Logs.
- Remove old combined tabs from `admin/page.tsx` (or replace file with Dashboard). Ensure no feature is lost: every previous tab/section is present in one of the new routes.
- Keep only one Members destination (`/admin/members`); remove duplicate Members links/tab elsewhere.

### 3. Members export fix / improvement
- Verify `POST /api/admin/members-export` downloads `.xls` correctly and includes all `members` rows (from `listMembershipPipeline`), with pipeline filter and all-pipelines multi-sheet workbook.
- Make Export controls visible on `/admin/members` regardless of active tab; show clear success/error messages; add filename/date.
- Add exports for Admissions and Subscriptions (Excel/CSV, same SpreadsheetML approach) as separate buttons or an export dropdown.
- Test download in browser (`response.ok`, blob, content-type `application/vnd.ms-excel`).

### 4. Batch Timing Assignment (Admissions / Members)
- **Schema:** add `batch TEXT` column to `members` and `admissions` tables in `ensureSchema()` using a non-destructive migration helper (`PRAGMA table_info` → `ALTER TABLE ... ADD COLUMN batch TEXT` only if missing). Do not drop/recreate tables.
- **Batch source:** active batch timings come from CMS `batchTimings` (`morning` + `evening`, excluding `inactiveTimings`). Create a shared helper (e.g. `src/lib/batches.ts` + `GET /api/public/batch-timings`) returning the active timing labels (fallback `defaultBatchTimings`).
- **Admission forms:** add required **Batch Timing** dropdown (labeled) to both public `/admission` and admin `AdmissionModal`; send `batch` in admission payload; show it in admission success/QR screen. Admin `EditAdmissionModal` also has Batch dropdown so batch can be corrected later.
- **Turso actions:** update `createAdmission`, `updateAdmission`, `listAdmissions`, `upsertMember`, `listMembershipPipeline` to persist/return `batch` (member list falls back to latest admission batch if member batch empty); include `batch` in members/admissions/subscriptions Excel exports.
- **UI:** show Batch on Members pipeline cards and Admissions table; allow quick batch change on Edit Admission (and optional inline "Assign batch" selector on pipeline card when missing).

### 5. Attendance System (new)
**Schema (add to `ensureSchema()` in `src/lib/turso.ts`)**
- `member_attendance`: `attendance_id` (ATT-#####), `member_id`, `attendance_date` (YYYY-MM-DD), `status` (`PRESENT` | `ABSENT`), `batch` (snapshot), `marked_by`, `marked_at`, `notes`; unique index on `(member_id, attendance_date)` so re-marking updates the same day's record; indexes on `attendance_date`, `batch`.

**Turso actions (`tryTursoAction` + admin allowlist)**
- `listAttendance({ date, batch?, includeInactive? })`: returns members (default pipeline ACTIVE; optional include On Break/Discontinued) with member id/name/mobile/batch, subscription plan/expiry/days left, and that date's attendance status if recorded.
- `markAttendance({ memberId, date, status, batch, markedBy, notes })`: upsert by `(member_id, date)`; validate member exists and status in PRESENT/ABSENT; audit log.
- `bulkMarkAttendance({ date, records: [{ memberId, status, batch }], markedBy })`: batch upsert (e.g., "Mark all present" then adjust absentees).
- `getAttendanceSummary({ date, batch? })`: counts Present / Absent / Unmarked / Total.
- `getAttendanceHistory({ memberId, limit })`: recent attendance rows (newest first) for member history view.
- Optional: `exportAttendance({ date, batch? })` → Excel/CSV export via same SpreadsheetML pattern.

**WhatsApp notifications**
- New admin API route `POST /api/admin/attendance/notify` (verify admin token): body `{ date, memberIds, type: "PRESENT" | "ABSENT", customMessage? }`. Look up members + attendance record via Turso action, build message (default templates: Present = "Hi {name}, your attendance for {date} at Wani's Club Level Up is marked PRESENT. Keep it up!"; Absent = "Hi {name}, you were marked ABSENT for {date} at Wani's Club Level Up. See you at the next session."; or admin-provided custom message), send via existing Evolution API `sendWhatsAppText` (`src/lib/whatsapp.ts`); return per-member `{ok,message}`; if WhatsApp not configured return friendly "WhatsApp API not configured" without failing.
- **Decision:** send manually (per-row button + bulk "Send WhatsApp to marked present/absent" with confirmation), not auto-send on every mark, to avoid spam/ban risk.

**Admin Attendance page `/admin/attendance`** (sidebar item "Attendance")
- Controls: Date picker (default today), Batch filter (All + active batch timings), include inactive toggle, Refresh.
- Summary cards: Total, Present, Absent, Unmarked.
- Member table/list grouped/filterable by batch: Name, Member ID, Mobile, Batch, Plan/Expiry (days left warning), status buttons **Present** / **Absent** (toggle, shows current), and per-row **WhatsApp** button (send status message). Bulk actions: "Mark all present", "Save Attendance", "Send WhatsApp to Present/Absent".
- Save calls `bulkMarkAttendance` (or per-row mark; persist immediately on click with clear saving indicator); history button per member opens recent attendance modal; optional export button.
- Works on mobile (cards/stacked rows) and desktop table.

### 6. Events module (new, replaces nothing)
**Turso schema (add to `ensureSchema()` in `src/lib/turso.ts`)**
- `events`: `event_id` (EVT-#####), `slug` UNIQUE, `title`, `description`, `event_date`, `event_time`, `venue`, `price` (INTEGER), `upi_id`, `upi_payee_name`, `upi_note`, `capacity` (nullable), `active` (TEXT true/false), `created_at`, `updated_at`.
- `event_registrations`: `registration_id` (EVT-REG-#####), `event_id`, `full_name`, `mobile`, `email`, `quantity` (default 1), `amount`, `payment_status` (`PENDING`, `APPROVED`, `REJECTED`), `payment_reference` (UTR/transaction id), `payment_note`, `status`, `rejection_reason`, `reviewed_by`, `reviewed_at`, `created_at`.
- Add indexes on `event_registrations.event_id`, `mobile`, `email`, `events.slug`.

**Turso actions (`tryTursoAction` + admin allowlist in `src/app/api/admin/actions/route.ts`)**
- Admin: `createEvent`, `updateEvent`, `deleteEvent`, `listEvents`, `getEvent`, `listEventRegistrations(eventId/status)`, `approveEventRegistration(registrationId, reviewedBy)`, `rejectEventRegistration(registrationId, reason, reviewedBy)`, `getEventSummary`, `seedDemoEvent` (or auto-seed once).
- Public: `getPublicEvent(slug)`, `registerForEvent({slug, fullName, mobile, email, quantity, paymentReference, paymentNote})`.
- Approve logic: validate PENDING, set APPROVED/reviewed; insert `payments` row (purchase_type `Event`, purchase_reference registrationId, amount_paid, method `UPI`, status `Paid`, date); audit log; send confirmation email + WhatsApp (add `event` template to `src/lib/email.ts` and message to `src/lib/notify.ts`).
- Reject logic: require reason; status REJECTED; no payment record; optionally notify.
- Duplicate prevention: same event + mobile/email with PENDING/APPROVED → return existing / reject duplicate.
- Capacity: if capacity set, block when approved+pending count exceeds capacity.
- `registerForEvent` does NOT mark paid; only creates PENDING with UTR reference.

**Public API + page**
- `GET /api/public/events/[slug]` or `/api/events/[slug]`: event details (no secret UPI data beyond what's needed for payment: UPI ID/payee/amount are intentionally shown for payment).
- `POST /api/events/register`: validate + create registration; return `{registrationId, amount, upi:{id, payee, note}, status:"PENDING"}`.
- `/events/[slug]` (e.g. `/events/31st-night-party`) dark themed, SiteHeader/Footer:
  1. Event details (title, date, time, venue, price, description).
  2. Registration form: Full Name*, Mobile*, Email, Quantity (default 1), UTR/Payment Reference*, optional note.
  3. Payment instructions block: amount, UPI ID with copy button, **Pay via UPI App** button (`href="upi://pay?pa=<upi_id>&pn=<payee>&am=<amount>&cu=INR&tn=<note>"`), plus QR image from `/api/qr?text=<encoded upi URI>&size=320` (desktop users scan with phone), instruction "pay first, then enter UTR and submit".
  4. Submit → PENDING; success screen: registration ID, amount, "pending admin approval", check-spam note, status note.
- UPI link rules: only mobile browsers open UPI apps; desktop shows QR + copy UPI ID fallback. Encode all params.

**Admin Events page `/admin/events`**
- Sidebar entry "Events" added to `AdminShell`.
- Events list/table: title, date/time, venue, price, status (active), registrations count / pending count; actions: Edit, Delete, Toggle active, View/QR link to public page (`/events/<slug>`), Copy link, QR image/download.
- Create/Edit event modal with labeled fields: Title*, Slug* (auto from title), Description, Event Date, Event Time, Venue, Price (₹), UPI ID*, UPI Payee Name*, UPI Note, Capacity (optional), Active toggle. Validate UPI ID format (`name@bank`).
- Registrations panel per event: table (Reg ID, Name, Mobile, Email, Qty, Amount, UTR/Ref, Status, Created) with filters (Pending/Approved/Rejected), actions **Approve Payment**, **Reject** (reason required), refresh, Excel export; pending badge.
- Seed demo event on first load of `/admin/events` if events table empty (or via button): **"31st Night Party"** — slug `31st-night-party`, date `2026-12-31`, time `8:00 PM`, venue `Wani's Club Level Up, Nashik`, price default `₹500` (editable), UPI ID placeholder `levelup@upi` / payee `Wani's Club Level Up` (editable in admin; replace with real UPI ID before sharing), active true. Also add "Seed Demo Event" button if you want explicit seeding.
- Add Events to left nav; optional link to event page from Forms & QR (QR for event registration) — not duplicate nav.

### 7. Validation / tests
- `npx tsc --noEmit` and `npm run build`.
- Visit `/admin` and all admin routes under dark/light/orange themes: nav text is white, selected orange; no black-on-black; sidebar links work; mobile hamburger works.
- Verify all old features remain reachable: Batch Timings, LAP Sessions + LAP registration inputs, Personal Training, Featured Event popup, Free Trial Popup, WhatsApp Number, Admin credentials/admin OTP users, Email Settings, Trial Users, Payment Users, PT Leads, Reports, LAP Reports, Shake Approvals, Packages, Rules, Audit Logs.
- Members: only one Members nav/tab; export All/Active/On Break/Discontinued downloads valid Excel; admissions/subscriptions exports work.
- Events flow end-to-end locally: admin creates/seeds demo event → open `/events/31st-night-party` → submit registration with UTR → admin sees PENDING → Approve → status APPROVED + payment/audit + email/WhatsApp attempted (skipped gracefully if Evolution/WhatsApp not configured); reject flow with reason; duplicate and capacity checks; QR and UPI link format valid (`upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...`).
- Batch timing: public + admin admission forms require Batch dropdown populated from active CMS batch timings; saved batch appears in Members pipeline, Admissions table/Edit, and exports; editing batch works; inactive timings excluded.
- Attendance: mark Present/Absent for today (upsert same member/date updates not duplicates), bulk mark, batch filter, summary counts, member history, per-row/bulk WhatsApp notify (skipped gracefully when Evolution not configured), future/past date selection works; attendance persists in Turso.
- Clean up test registrations/event data after tests.

## Notes / Decisions
- Demo event UPI ID/payee/price are editable in Admin → Events; seed uses placeholder UPI ID `levelup@upi` and price ₹500 unless you provide real UPI details to seed.
- Homepage Featured Event CMS popup remains separate from Events module (announcement popup unchanged).
- No payment gateway keys needed: payment collection is UPI deep-link/QR + UTR manual verification + admin approval.
- Turso tables auto-create in `ensureSchema()`; no manual migration needed. `qrcode` dependency already present.
- Batch timings are managed in Admin → Website CMS → Batch Timings; attendance and admission forms read active timings from there (no hardcoded list beyond fallback default).
- Attendance WhatsApp sending is manual per-row/bulk (not automatic on every mark) using the existing Evolution API integration; no WhatsApp configured → attendance still saves and shows a clear notice.

---

# Follow-up Round 2 — Admin PDF download, Batch assign in Pipeline, Batch-wise daily Attendance, wa.me absent WhatsApp, Transactional emails + unsubscribe everywhere

> Sections 1–7 above are implemented as the baseline. This round covers the next requested improvements.

## 8. Admin — Download Admission Form PDF
- Add Turso action `getAdmission(admissionId)` (allowlist): returns the admission row + member row + latest `member_subscriptions` row for that member (for Plan/Start/Expiry/Fee/Paid/Method) + `acceptedAt`.
- New admin route `POST /api/admin/admissions/pdf` (verify admin token, body `{ token, admissionId }`):
  - Load admission/member/subscription via `getAdmission`; photo via `getMemberPhoto(memberId)`; published rules via `getPublishedPolicy` for `workout`, `nutrition`, `etiquette` (fallback defaults from `admissionTerms.ts`).
  - Build same printable PDF via existing `buildAdmissionFormPdf` (`src/lib/admissionPdf.ts` — form page 1 with photo + rules pages).
  - Return binary `application/pdf` with `Content-Disposition: attachment; filename="admission-<memberId>.pdf"`.
- Members → Admissions table: add **Download PDF** action per row (fetch blob + trigger download, reuse same helper as export). Also add a Download PDF button inside Edit Admission modal.
- Members pipeline card: add small **PDF** action using latest admission for the member (optional: reuse `getAdmission` or lookup by member; disable if no admission). Ensure PDF includes photo when stored; JPEG/PNG supported by pdf-lib.

## 9. Members Pipeline — Assign Batch inline
- Add Turso action `updateMemberBatch({ memberId, batch })` (allowlist): update `members.batch`, update latest admission's `batch` if exists, `updated_at`, audit log; return `{ ok, batch }`.
- In `src/app/admin/members/page.tsx`: lift active batch list (from `/api/public/batch-timings`) into Members page state; replace static "Batch: ..." line on each pipeline card with an inline **Batch select** (options: "Not assigned" + active batches; current value `m.batch`), change handler calls `updateMemberBatch`, optimistically updates card/member list, shows message; `onClick/stopPropagation` safe. Keep Batch field in Edit Admission.

## 10. Attendance — Batch-wise daily workflow (easy daily UX)
Replace the current filter/individual-save attendance UI with a **batch-first daily sheet**:
- Top control bar (sticky): **Date** picker (default today) + **Batch selector** (active batches from CMS; remember last chosen batch in `localStorage`; if none remembered preselect first batch). Include a short "Holiday/Sunday" banner when date is Sunday or holiday for the selected batch/all.
- Load only members of the selected batch via `listAttendance({ date, batch, includeInactive })`. Keep "Show On Break / Discontinued" toggle optional.
- Stage changes locally: `draftStatus: Record<memberId, "PRESENT"|"ABSENT">` initialized from loaded attendance; clicking big segmented **Present / Absent** per row updates draft only; show **unsaved changes** indicator and count. Helpers "Mark All Present" / "Mark All Absent" update draft for all non-holiday members.
- Single primary **Save Attendance** button (fixed/sticky bottom bar on mobile, top bar on desktop) sends `bulkMarkAttendance({ date, records: draftEntries, markedBy: "admin" })` for the batch; after success reload sheet and show summary toast. Discard/reset button clears draft back to saved.
- Batch holiday rules: members with `is_holiday` show a Holiday badge and no toggles; if Sunday/all-day holiday, banner shown and Save/All buttons disabled.
- Keep summary cards (Present/Absent/Unmarked/Total for the batch), per-member history modal, Holidays manager (add/remove day off for All or specific batch), and nurture actions. Remove confusing "All Batches" default from main daily flow (batch is the primary selector).
- **Absent emails on save:** existing server logic already auto-sends a random motivational email (and Evolution WhatsApp when configured) for members newly marked ABSENT in `markAttendance` / `bulkMarkAttendance` (handled in `src/app/api/admin/actions/route.ts`). Verify bulk save triggers it for every newly absent member in the batch; keep the "newly absent only" guard (no duplicate emails on re-save of unchanged absences).

## 11. Absent WhatsApp button via wa.me (no API needed)
- On every member who is/will be marked **ABSENT** in the attendance sheet, show a **WhatsApp** button that opens a new tab to:
  `https://wa.me/<normalized-phone>?text=<encodeURIComponent(prefilledMessage)>`
  - Normalize phone: digits only; 10-digit → prefix `91`; strip leading 0.
  - Prefill text from `getRandomAbsentMotivation(name, date).whatsapp` (client-safe module `src/lib/attendanceMessages.ts`), randomized each click.
  - `target="_blank" rel="noopener noreferrer"`; works on mobile (opens WhatsApp app) and desktop (WhatsApp Web). If phone missing, disable with tooltip.
- Keep existing API-based WhatsApp send buttons/notify/nurture when Evolution is configured, but wa.me per-absent-row button must work with no API. Optionally add wa.me fallback links next to nurture results.

## 12. All emails — unsubscribe link + transactional subjects/content
- **Unsubscribe everywhere:**
  - `sendSubmissionEmails` already adds visible unsubscribe footer + `List-Unsubscribe` / `List-Unsubscribe-Post` headers via `withEmailFooter`/`buildHeaders`; verify every formType path uses them.
  - Add same footer (HTML + text) and headers to `sendCustomEmail` (attendance absent/nurture emails) and `sendOtpEmail`; update helper functions to accept recipient + build footer using CMS `fromEmail` and `${WEBSITE_URL}/api/unsubscribe?email=...` + mailto `Unsubscribe`.
  - Audit `/api/admin/send-email` route (manual/campaign sender) and add unsubscribe footer + headers there too.
- **Transactional subjects & tone audit:**
  - Rewrite automated email subjects to neutral transactional wording (no "FREE", ALL-CAPS, excessive `!`/promotional words): e.g. trial → "Trial Booking Confirmation – Wani's Club Level Up"; lead → "Enquiry Received – ..."; admission → "Admission Confirmation – ..."; purchase → "Purchase Confirmation – ..."; event → "Event Registration Confirmed – ..."; absent/nurture → "Attendance Update – ..." / "We missed you at today's session"; keep friendly body + motivational line.
  - Ensure plain-text + HTML present for every mail, reply-to/from consistent with CMS SMTP, and `Auto-Submitted: auto-generated` retained. Check email templates in `src/lib/email.ts` and notify texts for spammy phrasing; keep transactional.

## 13. Validation for Round 2
- `npx tsc --noEmit` and `npm run build`.
- Admin PDF: download from Admissions row + Edit modal + pipeline; returned file opens as PDF (≥2 pages), photo embedded when uploaded, form fields on page 1, rules on page 2+.
- Pipeline batch assign persists to Turso (members + latest admission), reflected in attendance and exports; admission without batch still editable.
- Attendance batch UX: select date + batch → list only that batch's members; stage multiple Present/Absent, unsaved indicator, Save persists all; reload confirms statuses; absent-on-save triggers `absentNotified`/email; Sunday & batch holiday disable toggles/save; wa.me href uses `https://wa.me/<91...>?text=...` with prefilled motivational text per absent member.
- Emails: trigger trial/lead/admission/purchase/event/absent/nurture emails and confirm HTML+text contain unsubscribe link and `List-Unsubscribe` header; subjects are transactional (no spam trigger words).
- Clean up any test admissions/attendance/holiday rows created during validation (keep existing real members untouched).

## Notes / Decisions (Round 2)
- Batch selector is required for the daily attendance flow (preselects first batch / remembers last used); includes holiday management unchanged.
- Absent auto-email fires only on transition into ABSENT (newly absent) for a date; manual WhatsApp via wa.me remains available per absent member.
- wa.me is the primary instant-send path for absent members until Evolution API is connected; API-based notifications continue to work automatically when configured.
- Admin PDF is generated on demand from current DB data + stored photo + published rules (not stored as a file).
