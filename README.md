# Barangay Information System

Multi-barangay records platform on the PERN stack (PostgreSQL · Express · React · Node.js).
This repository implements all six phases of the implementation plan: **Foundation**, **Audit System**, **Residents**, **Households**, **Eligibility** and **Reports & polish**.

| Layer | Choice |
| --- | --- |
| Frontend | React 19 (Vite) · React Router 7 · Tailwind CSS v4 · **shadcn/ui** (new-york, JS) |
| Data / forms | TanStack Query · Axios · React Hook Form · Zod (schemas shared with the API) |
| Backend | Node 22 · Express 5 · Prisma 6 · PostgreSQL 16 |
| Auth | JWT access token (memory) + rotating refresh token (httpOnly cookie) · bcrypt |

## Quick start (Docker)

Requires Docker Desktop.

```bash
docker compose up --build
```

| Service | URL |
| --- | --- |
| Web app | http://localhost:5173 |
| API | http://localhost:4000/api/health |
| Postgres | `localhost:5432` · user `brgy` · password `brgy_dev_password` · db `brgy_system` |

On first start the server container runs migrations and seeds:

1. **PSGC geography** — 87 provinces, 1,647 cities/municipalities, 42,029 barangays (takes ~10–30 s once).
2. **Super admin** — `superadmin@brgy.local` / `ChangeMe123!`

Sign in, then follow the seed flow from the plan: open a barangay → **Add user** → create its
Barangay Admin. That admin can sign in and create their own staff and viewer accounts.

To override defaults (passwords, JWT secrets, ports), copy `.env.example` to `.env` at the repo root.

### Useful commands

```bash
docker compose logs -f server                         # API logs
docker compose exec server npm run db:migrate -- --name add_something   # new migration
docker compose down -v                                # stop and wipe the database
docker compose up --build -V                          # rebuild after changing package.json
docker compose restart server                         # re-run migrations + prisma generate after pulling a schema change
```

## Running without Docker

Requires Node ≥ 20.19 and a PostgreSQL 16 instance.

```bash
npm install
cp server/.env.example server/.env        # set DATABASE_URL
npm run db:deploy && npm run db:seed
npm run dev:server                         # terminal 1 → :4000
npm run dev:client                         # terminal 2 → :5173 (proxies /api to :4000)
```

## Project structure

```
mt-brgy-sys/
├─ docker-compose.yml        # db + server + client (hot reload)
├─ Dockerfile                # dev image shared by server & client
├─ scripts/                  # backup.sh / restore.sh / backup.ps1 / restore.ps1
├─ shared/                   # @brgy/shared — Zod schemas + constants used by BOTH apps
├─ server/
│  ├─ prisma/
│  │  ├─ schema.prisma       # Phase 1 data model
│  │  ├─ migrations/         # init, audit, residents, households, eligibility, reports
│  │  ├─ sql/app_user.sql    # optional restricted DB role for production
│  │  ├─ data/psgc.json      # PSGC import (Apache-2.0, isaacdarcilla/philippine-addresses)
│  │  └─ seed.js
│  ├─ scripts/              # run-eligibility-job.js
│  ├─ server.js
│  └─ src/
│     ├─ app.js
│     ├─ config/             # env validation, constants
│     ├─ db/                 # Prisma client
│     ├─ middlewares/        # auth, authorize, tenantScope, audit, upload, validate, rateLimit, error
│     ├─ jobs/               # nightly eligibility job (node-cron)
│     ├─ services/           # auth, token, geo, user, stats, audit, resident, household, eligibility,
│     │                      # certificate (+ certificate.pdf), export, storage
│     ├─ controllers/
│     ├─ routes/
│     └─ validators/         # re-exports @brgy/shared
└─ client/
   ├─ components.json        # shadcn/ui config (add more with `npx shadcn@latest add <name>`)
   └─ src/
      ├─ api/                # axios instance, refresh-token handling, endpoints
      ├─ components/ui/      # shadcn/ui primitives
      ├─ components/         # app components, form dialogs, comboboxes
      ├─ context/            # AuthContext
      ├─ hooks/
      ├─ layouts/            # AppShell + role-based navigation
      ├─ pages/{auth,admin,brgy}
      └─ routes/             # router + guards
```

## Phase 1 scope

**Server**
- Prisma schema + initial migration: `provinces`, `cities`, `barangays`, `users`, `refresh_tokens`, `role_defs`.
- Env validation at boot (fails fast with a clear message).
- Auth: `POST /api/auth/login | refresh | logout`, `GET /api/auth/me`. Refresh tokens rotate on every
  use and are stored hashed so they can be revoked. Accounts lock after 5 failed attempts for 15 min;
  login is also rate-limited per IP.
- Role guard `authorize(...roles)` and **tenant guard** `tenantScope` — every non-super-admin query is pinned
  to `req.user.barangayId` centrally via `req.tenant.where()`, never from request input.
- CRUD: `/api/provinces`, `/api/cities`, `/api/barangays` (filters: province, city, status, has users),
  `/api/users` (filters: role, barangay, status; soft delete; unlock).
- `GET /api/stats/summary` — platform totals for super admins, own-barangay summary otherwise.

**Client**
- Sign-in page, session restore on reload, silent token refresh, role-based routing.
- Super admin: dashboard, barangays list + detail (with assigned users), provinces & cities (tabs), users.
- Barangay: dashboard (profile + upcoming modules), staff accounts (barangay admin only).

## Phase 2 scope — Audit System

**Database**
- `audit_logs` and `login_logs` tables (spec §5.7) with the §5.8 indexes. No foreign keys on purpose:
  log rows must outlive the records they describe and never be touched by cascades.
- **Append-only, enforced three ways:** BEFORE UPDATE/DELETE/TRUNCATE triggers that raise for every role
  (including the table owner), `REVOKE UPDATE, DELETE, TRUNCATE` from `PUBLIC` / `app_user`, and a Prisma
  client extension that refuses update/delete calls on the log models.
- `prisma/sql/app_user.sql` — optional script to run the API as a restricted role in production.

**Server**
- `audit()` middleware (spec §6.3) on every create/update/delete of provinces, cities, barangays and users.
  It writes after a successful response; `newValues` is the sanitized record the API returned (never
  `req.body`, so passwords can't leak) and `oldValues` is the record loaded before the change. Password
  resets and lock clears are noted in `_meta` instead of logging secrets.
- Login logging (spec §6.4): every `/auth/login` attempt — success, unknown email, wrong password,
  locked, inactive account/barangay, rate-limited — with IP and user agent. Logouts go to `audit_logs`.
- `GET /api/audit-logs` (module, action, user, barangay, from, to, search, page), `/audit-logs/login`,
  `/audit-logs/users`, `/audit-logs/activity` (both tables merged chronologically in SQL), `/audit-logs/:id`.

**Client**
- `/admin/audit-trail` — tabs **Login · Admin Panel Logs · User Management Logs · All Activity**, filter bar
  (date range, module, action, user, barangay, search), and **View changes**: a field-by-field before/after
  comparison plus raw side-by-side JSON.
- `/brgy/activity` — the same view for barangay admins, limited to their barangay.

> Note: the spec's `AuditModule` enum gained `province` and `city`, so geography edits are labelled
> precisely; the Admin Panel tab shows province, city and barangay entries.

## Phase 3 scope — Residents

**Database** — `residents` (spec §5.5) with `ResidentStatus` and `Sector` enums, the JSONB `profile`
(religion, nationality, blood type, income bracket, employment status, registered voter, precinct no.)
and the §5.8 indexes: `(barangay_id, last_name)`, `(household_id)`, GIN on `sectors`, and `pg_trgm` GIN
indexes on first and last name for fast partial-name search.

**Server**
- `GET /api/residents` — `search` (every word must match a name part, so "juan cruz" finds
  "Juan Dela Cruz"), `sector` (comma list), `status`, `sex`, `ageMin`/`ageMax`, `sort` (name · newest · age), `page`.
- `POST / GET / PATCH / DELETE /api/residents/:id` — soft delete; `profile` is merged on update.
  Same name + birth date in the same barangay returns `409 possible_duplicate`; resend with
  `?allowDuplicate=true` after the user confirms.
- Sectors are derived from eligibility records (Phase 5); auto rules such as Senior at 60 run on every save.
- **Photo & valid ID upload** — `POST|GET|DELETE /api/residents/:id/photo` and `/valid-id` (multipart field
  `file`, 5 MB max). The real file type is checked from its bytes (JPG/PNG/WEBP, plus PDF for IDs).
  Files live under `server/uploads/` (`UPLOAD_DIR`) and are **not** publicly served — they stream only
  through these authenticated, barangay-scoped endpoints.
- Write access: barangay admins and staff. Viewers are read-only.
- Every change is audited (module `resident`); profile fields appear individually in the diff.

**Client**
- `/brgy/residents` — sector quick-filter chips with live counts, name search, status / sex / age-group
  filters, sorting, pagination.
- `/brgy/residents/new` and `/brgy/residents/:id` — full profile form (personal, contact & address,
  education & livelihood, health & civic, sectors), photo and valid-ID panels (files chosen before the
  first save upload right after it), duplicate warning, unsaved-changes guard, read-only mode for viewers.
- Dashboards show resident, senior, PWD and solo-parent counts; the Audit Trail gains a
  **Resident Records** tab.

## Phase 4 scope — Households

**Database** — `households` (spec §5.4): household no. (unique per barangay), purok, street, landmark,
dwelling type, water source, electricity, monthly income range, and `head_id` (unique — a resident heads
at most one household). Members are linked through `residents.household_id`, now a real foreign key.
`memberCount` is never stored; it's computed with `_count` so it can't drift. All FKs are `ON DELETE RESTRICT`.

**Server**
- `GET /api/households` — search (household no., purok, street, landmark, head's name), `purok`,
  `hasHead`, `sort` (number · members · newest), `page`. `GET /households/puroks` feeds the purok filter and
  `GET /households/next-number` suggests the next free number (e.g. `0042`).
- `POST / GET / PATCH / DELETE /api/households/:id` — create can set the head (added as a member
  automatically). Delete is soft: members are unlinked and the number is freed for reuse.
- Member linking: `POST /households/:id/members` (`residentId`, `relationshipToHead`; moving someone out of
  another household needs `move: true` after a `409 in_other_household`), `PATCH|DELETE /households/:id/members/:residentId`,
  and `POST /households/:id/head`. Changing the head keeps the old head as a member.
- `GET /residents?unassigned=true` lists residents without a household. Deleting a resident who heads a
  household clears that household's head.
- Everything is audited under module `household`, with notes such as "member added: Juan Dela Cruz".

**Client**
- `/brgy/households` — search, purok and head filters, sorting, member counts.
- `/brgy/households/:id` — household details, the members table (head first) with inline relationship
  editing, make-head, remove, and **Add member** (searchable resident picker, move confirmation).
- Resident profiles link to their household; dashboards count households and unassigned residents.

## Phase 5 scope — Eligibility

**Database**
- `eligibility_types` — the configurable sector lookup (spec §5.6, §12.6): code, label, description,
  `auto_rule` (`{ field, operator, value }` on age, sex or civil status), `detail_fields` (extra form fields:
  text, number or choice list), suggested ID validity, active flag, order. Seeded with Senior Citizen
  (auto at age ≥ 60, pension fields), PWD (disability type and cause, 5-year ID), Solo Parent (RA 11861
  category, dependents, 1-year ID), 4Ps and Indigenous People.
- `eligibilities` — one record per sector per resident: ID number, issued/expiry dates, `details` JSONB,
  documents, status (`active` · `expired` · `revoked`). Indexes `(barangay_id, type, status)` and `(expiry_date)`.
- `residents.sectors` changed from an enum array to `text[]` so new sectors need no migration. It's now a
  denormalized copy of the resident's active/expired records (revoked don't count). The migration converted
  every existing Phase 3 tag into an eligibility record.

**Server**
- `GET /api/eligibility-types` (all roles); `POST` / `PATCH /:code` and `POST /run-job` (super admin).
- `GET /api/eligibilities` — `type`, `status` (`active`, `expiring`, `expired`, `revoked`), `residentId`,
  `missingId`, `search` (resident name or ID no.), `sort` (name · expiry · newest), `page`. `GET /summary` gives
  per-sector counts (total, expiring within 30 days, expired, missing ID no., revoked).
- `POST / PATCH / DELETE /api/eligibilities/:id` plus documents (`POST|GET|DELETE /:id/documents[/:docId]`, up to
  5 JPG/PNG/WEBP/PDF files, type-checked by content and served only to signed-in users of that barangay).
  `details` are validated against the sector's configured fields. People choose only Active or Revoked;
  a past expiry date makes a record Expired automatically, and extending it reactivates it.
- **Auto-tagging on save** (spec §10.1): whenever a resident is created or edited, each auto rule is applied —
  missing records are added, and automatic records that no longer apply (e.g. a corrected birth date) are
  removed unless staff have since added an ID number or documents. Automatic records can't be deleted while
  the rule still matches; revoke them instead.
- **Nightly job** (`node-cron`, spec §10.2), daily at 01:15 Asia/Manila and ~15 s after start-up: applies auto
  rules in one `INSERT … SELECT` using `age(birth_date)`, marks lapsed IDs expired, re-syncs `residents.sectors`,
  and counts renewals due within 30 days. A Postgres advisory lock keeps multiple instances from running it at
  once; runs that change something are written to the audit log. Run by hand with `npm run job:eligibility -w server`.
  Configure with `ELIGIBILITY_CRON` (or `off`), `JOB_TIMEZONE`, `ELIGIBILITY_JOB_ON_START`.

**Client**
- `/brgy/eligibility` — the sector dashboard: a card per sector (total, expiring, expired, missing ID no.),
  a renewal-reminder banner, and the records table with sector/status/missing-ID filters and sorting.
- Resident profiles get a **Sectors & eligibility** panel replacing the Phase 3 sector toggles. The PWD and
  Solo Parent forms (and any configured sector) share one dialog whose extra fields come from the sector's settings,
  with expiry pre-fill from the sector's validity and document attachments.
- Barangay dashboard: **Renewal reminders** card (IDs expiring within 30 days).
- `/admin/sectors` — super admins add or edit sectors (labels, auto rule, extra fields, validity), hide them,
  and can run the nightly job on demand.
- Renewal reminders are in-app. Email or SMS delivery isn't wired up yet.

## Phase 6 scope — Reports & polish

**Printable certificates (PDF)** — `server/src/services/certificate.pdf.js` (PDFKit, A4, built-in fonts):
- **Barangay Clearance**, **Certificate of Residency** and **Certificate of Indigency**, with the barangay
  letterhead, the resident's details (age, civil status, address, household no., household income for
  indigency), purpose, the Punong Barangay's signature block, a 1x1 photo box (uses the resident's JPG/PNG
  photo), a thumbmark box, and a footer with control no., O.R. no., fee, issue date and validity.
- Every issue is saved in `certificate_issuances` with a **control number** that is sequential per barangay,
  type and year (`CLR-2026-00001`, `RES-…`, `IND-…`) and can be reprinted. Issuing is audited (`create`),
  and every print/reprint is audited (`export`).
- `GET /api/certificates`, `POST /api/certificates` (admins and staff), `GET /api/certificates/:id/pdf`.
- New barangay fields **Punong Barangay** and **Barangay Secretary** (editable by barangay admins from the
  dashboard's profile card) are printed as signatories.

**CSV exports** — `GET /api/exports/{residents|households|eligibilities|audit-logs|login-logs}.csv`
- Same filters as the list endpoints (the list pages' **Export CSV** button sends the current filters).
- Streamed in 1,000-row batches (up to 100,000 rows), UTF-8 with BOM so Excel shows ñ correctly,
  and cells are guarded against spreadsheet formula injection.
- Admins and staff can export barangay data; activity/sign-in logs are for barangay and super admins.
  Viewers can't export. Every export is audited with the filters used and the row count.

**Dashboard charts (Recharts)** — `GET /api/stats/charts`
- Barangay: population pyramid (age × sex), residents by sector, new registrations per month, residents by purok.
- Super admin: residents by barangay (top 10), registrations, population pyramid and sectors platform-wide.
- Every chart has a **Table** toggle. Chart colours are a teal/amber pair checked for colour-blind
  separation and contrast.

**Backups (pg_dump)** — `scripts/`
- `./scripts/backup.sh` (Linux/macOS) or `powershell -ExecutionPolicy Bypass -File scripts\backup.ps1` (Windows):
  compressed `pg_dump -Fc` of the database plus a `.tar.gz` of `server/uploads`, into `backups/`, with
  14-day retention (`KEEP_DAYS` / `-KeepDays`). `BACKUP_S3_URI` copies them off-site with the AWS CLI.
- `restore.sh` / `restore.ps1` stop the API, restore in **one transaction** (a failed restore leaves the
  current data untouched), restore uploads if given, and start the API again.
- Schedule nightly with cron or Windows Task Scheduler (see the comments at the top of each script).

### Access matrix

| Endpoint | super_admin | brgy_admin | brgy_staff | viewer |
| --- | --- | --- | --- | --- |
| Provinces / cities — read | ✓ | ✓ | ✓ | ✓ |
| Provinces / cities — write | ✓ | | | |
| Barangays — read | all | own | own | own |
| Barangays — update | all fields | own: address, contact | | |
| Barangays — create / delete | ✓ | | | |
| Users | all | own barangay, barangay roles only | | |
| Audit & login logs | all | own barangay | | |
| Residents — read | all | own | own | own |
| Residents — write | | own | own | |
| Households — read | all | own | own | own |
| Households — write | | own | own | |
| Eligibility records — read | all | own | own | own |
| Eligibility records — write | | own | own | |
| Sectors (types) — edit | ✓ | | | |
| Certificates — issue | | own | own | |
| Certificates — view / print | all | own | own | own |
| CSV export — records | all | own | own | |
| CSV export — activity logs | all | own | | |

## What's next

All six phases of the plan are in place. Natural follow-ups: email/SMS delivery for renewal reminders,
a barangay logo on certificates, Row-Level Security as a second tenant guard (spec §5.9), monthly partitioning
of `audit_logs` as it grows (§12.10), and automated tests.

## Notes

- PSGC data is from a public snapshot that predates some recent changes (e.g. it still lists ARMM,
  not BARMM). Replace `server/prisma/data/psgc.json` with a current PSA export when needed; the seed
  only inserts missing codes.
- Change the super admin password and the JWT secrets before deploying anywhere.
