# Barangay Information System

Multi-barangay records platform on the PERN stack (PostgreSQL · Express · React · Node.js).
This repository implements **Phase 1 — Foundation**, **Phase 2 — Audit System** and **Phase 3 — Residents** of the implementation plan.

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
├─ shared/                   # @brgy/shared — Zod schemas + constants used by BOTH apps
├─ server/
│  ├─ prisma/
│  │  ├─ schema.prisma       # Phase 1 data model
│  │  ├─ migrations/         # init, audit, residents
│  │  ├─ sql/app_user.sql    # optional restricted DB role for production
│  │  ├─ data/psgc.json      # PSGC import (Apache-2.0, isaacdarcilla/philippine-addresses)
│  │  └─ seed.js
│  ├─ server.js
│  └─ src/
│     ├─ app.js
│     ├─ config/             # env validation, constants
│     ├─ db/                 # Prisma client
│     ├─ middlewares/        # auth, authorize, tenantScope, audit, upload, validate, rateLimit, error
│     ├─ services/           # auth, token, geo, user, stats, audit, resident, storage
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
indexes on first and last name for fast partial-name search. `household_id` is a plain column until
Phase 4 adds the households table and its foreign key.

**Server**
- `GET /api/residents` — `search` (every word must match a name part, so "juan cruz" finds
  "Juan Dela Cruz"), `sector` (comma list), `status`, `sex`, `ageMin`/`ageMax`, `sort` (name · newest · age), `page`.
- `POST / GET / PATCH / DELETE /api/residents/:id` — soft delete; `profile` is merged on update.
  Same name + birth date in the same barangay returns `409 possible_duplicate`; resend with
  `?allowDuplicate=true` after the user confirms.
- **Senior auto-tagging** on every save (age ≥ 60, spec §10.1). PWD, Solo Parent, 4Ps and IP are tagged
  manually for now; Phase 5 makes the eligibilities table their source of truth and adds the nightly job.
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

## Next phases

4. Households · 5. Eligibility · 6. Reports & polish

## Notes

- PSGC data is from a public snapshot that predates some recent changes (e.g. it still lists ARMM,
  not BARMM). Replace `server/prisma/data/psgc.json` with a current PSA export when needed; the seed
  only inserts missing codes.
- Change the super admin password and the JWT secrets before deploying anywhere.
