/*
  # Auth Service Schema

  ## Overview
  Creates the tables consumed by `auth-service`. The gateway and auth-service
  both run as Spring Boot applications; this schema stores users, their roles,
  and refresh tokens in Supabase (PostgreSQL).

  ## New Tables

  ### app_users
  Stores application user accounts.
  - id             UUID PK, auto-generated
  - username       Unique login name (max 100 chars)
  - password_hash  BCrypt hash of the user's password
  - full_name      Display name
  - email          Optional contact address
  - tenant_id      Multi-tenancy discriminator
  - branch_id      Branch within a tenant
  - department_id  Department within a branch
  - enabled        Soft-disable without deleting the row
  - created_at / updated_at  Audit timestamps

  ### app_user_roles
  One-to-many role list for each user (e.g. ROLE_ADMIN, ROLE_USER).
  - user_id  FK → app_users.id
  - role     Role name string

  ### refresh_tokens
  Stores opaque refresh tokens issued on login.
  - id             UUID PK
  - token_value    Cryptographically-random URL-safe base64 token (unique)
  - user_id        FK → app_users.id
  - expires_at     Expiry timestamp
  - revoked        Boolean flag; set true on logout or rotation
  - issued_to_ip   IP address at issuance (audit)
  - user_agent     Browser/client UA at issuance (audit)
  - created_at     Immutable creation timestamp

  ## Security
  - RLS enabled on all three tables
  - Policies restrict direct access; in practice auth-service connects with
    the service-role key and bypasses RLS, while anon users cannot read
    any of these tables directly.

  ## Notes
  1. The `password_hash` column must NEVER be exposed via a REST API.
  2. Expired/revoked tokens are purged nightly by a scheduled job in auth-service.
  3. All direct client access should go through the gateway.
*/

-- ─── app_users ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS app_users (
    id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    username      text        NOT NULL,
    password_hash text        NOT NULL,
    full_name     text,
    email         text,
    tenant_id     text,
    branch_id     text,
    department_id text,
    enabled       boolean     NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_app_users_username UNIQUE (username)
);

CREATE INDEX IF NOT EXISTS idx_app_users_username  ON app_users (username);
CREATE INDEX IF NOT EXISTS idx_app_users_tenant_id ON app_users (tenant_id);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

-- Service-role key (used by auth-service) bypasses RLS automatically.
-- Authenticated Supabase users may NOT directly read other users' records.
CREATE POLICY "Users can view their own record"
    ON app_users FOR SELECT
    TO authenticated
    USING (auth.uid()::text = id::text);

-- ─── app_user_roles ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS app_user_roles (
    user_id uuid NOT NULL REFERENCES app_users (id) ON DELETE CASCADE,
    role    text NOT NULL,
    PRIMARY KEY (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_app_user_roles_user_id ON app_user_roles (user_id);

ALTER TABLE app_user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own roles"
    ON app_user_roles FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM app_users u
            WHERE u.id = app_user_roles.user_id
              AND auth.uid()::text = u.id::text
        )
    );

-- ─── refresh_tokens ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    token_value  text        NOT NULL,
    user_id      uuid        NOT NULL REFERENCES app_users (id) ON DELETE CASCADE,
    expires_at   timestamptz NOT NULL,
    revoked      boolean     NOT NULL DEFAULT false,
    issued_to_ip text,
    user_agent   text,
    created_at   timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_refresh_tokens_value UNIQUE (token_value)
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_value   ON refresh_tokens (token_value);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens (expires_at) WHERE revoked = false;

ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;

-- Refresh tokens are managed exclusively by auth-service (service-role key).
-- No direct authenticated-user access is permitted.

-- ─── updated_at trigger ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'trg_app_users_updated_at'
    ) THEN
        CREATE TRIGGER trg_app_users_updated_at
            BEFORE UPDATE ON app_users
            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    END IF;
END;
$$;

-- ─── Seed demo user (password: "changeme") ─────────────────────────────────────
INSERT INTO app_users (username, password_hash, full_name, email, tenant_id, branch_id, department_id)
VALUES (
    'admin',
    '$2a$12$9RaXtgQWN6DqA5/8hX.k6.hIXF2K4F4RjG3/4lJ2yZKCWZVzWTVBy',
    'Administrator',
    'admin@example.com',
    'tenant-1',
    'branch-1',
    'dept-1'
)
ON CONFLICT (username) DO NOTHING;

INSERT INTO app_user_roles (user_id, role)
SELECT id, 'ROLE_ADMIN'
FROM app_users WHERE username = 'admin'
ON CONFLICT DO NOTHING;

INSERT INTO app_user_roles (user_id, role)
SELECT id, 'ROLE_USER'
FROM app_users WHERE username = 'admin'
ON CONFLICT DO NOTHING;
