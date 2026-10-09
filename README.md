# Barangay Information System

Multi-barangay records platform on the PERN stack (PostgreSQL · Express · React · Node.js).
This repository currently implements **Phase 1 — Foundation** of the implementation plan.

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
│  │  ├─ migrations/         # 20261009000000_init
│  │  ├─ data/psgc.json      # PSGC import (Apache-2.0, isaacdarcilla/philippine-addresses)
│  │  └─ seed.js
│  ├─ server.js
│  └─ src/
│     ├─ app.js
│     ├─ config/             # env validation, constants
│     ├─ db/                 # Prisma client
│     ├─ middlewares/        # auth, authorize, tenantScope, validate, rateLimit, error
│     ├─ services/           # auth, token, geo, user, stats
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

### Access matrix

| Endpoint | super_admin | brgy_admin | brgy_staff | viewer |
| --- | --- | --- | --- | --- |
| Provinces / cities — read | ✓ | ✓ | ✓ | ✓ |
| Provinces / cities — write | ✓ | | | |
| Barangays — read | all | own | own | own |
| Barangays — update | all fields | own: address, contact | | |
| Barangays — create / delete | ✓ | | | |
| Users | all | own barangay, barangay roles only | | |

## Next phases

2. Audit system — `audit_logs` / `login_logs`, append-only grants + trigger, audit middleware, Audit Trail UI
3. Residents · 4. Households · 5. Eligibility · 6. Reports & polish

## Notes

- PSGC data is from a public snapshot that predates some recent changes (e.g. it still lists ARMM,
  not BARMM). Replace `server/prisma/data/psgc.json` with a current PSA export when needed; the seed
  only inserts missing codes.
- Change the super admin password and the JWT secrets before deploying anywhere.
