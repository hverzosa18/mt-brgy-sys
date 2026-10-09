-- Optional production hardening (spec §5.9): run the API as a restricted role
-- instead of the table owner. Migrations keep running as the owner.
--
--   psql "$OWNER_DATABASE_URL" -v app_password="'a-strong-password'" -f prisma/sql/app_user.sql
--
-- Then point the API's DATABASE_URL at app_user and keep migrations on the owner URL
-- (e.g. run `prisma migrate deploy` with DATABASE_URL set to the owner connection).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN;
  END IF;
END
$$;

ALTER ROLE app_user WITH PASSWORD :app_password;

GRANT USAGE ON SCHEMA public TO app_user;

-- Normal tables: full DML (records are soft-deleted, but refresh tokens etc. need DELETE).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- Tables created by future migrations get the same grants.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_user;

-- Log tables: read + append only.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs, login_logs FROM app_user;
