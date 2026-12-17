# Deploying Staffsy to Railway (UAT)

This repo builds to a single Docker image: the NestJS API serves the built React
SPA from the same origin (see `app/apps/api/src/main.ts`), so there's no CORS or
cross-origin cookie setup to worry about — one Railway service, one URL.

## What's already in the repo

- `Dockerfile` (repo root) — multi-stage build, produces the runtime image.
- `railway.json` — tells Railway to build with the Dockerfile and where the
  health check lives (`/api/v1/health`).
- `.dockerignore` — keeps the build context small.

## Steps (all in the Railway dashboard — I can't do these for you)

1. **New Project → Deploy from GitHub repo** → select `srijanlabs-project/hrms-doc`.
   Railway will detect `railway.json` and build with the root `Dockerfile`
   automatically — no need to set a Root Directory.

2. **Add a PostgreSQL database** to the same Railway project (`+ New` →
   `Database` → `PostgreSQL`). Railway provisions it and exposes its own
   `DATABASE_URL` variable on that Postgres service.

3. **On the API service's Variables tab**, add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` — Railway's variable-reference syntax, pick the Postgres service from the picker in their UI |
   | `JWT_SECRET` | a random secret, e.g. generate one with `openssl rand -hex 32` |
   | `PLATFORM_PROVISIONING_KEY` | a random secret (same command as above) — gates `POST /api/v1/platform/tenants`, the tenant-creation bootstrap endpoint (see "Creating additional tenants" below) |
   | `FIELD_ENCRYPTION_KEY` | `openssl rand -base64 32`. Encrypts bank account numbers and MFA secrets. Set it before real data exists; changing it later makes already-encrypted values unreadable. |
| `SMTP_*` or `MSG91_*` | Real sign-in code delivery — see "Real sign-in codes" below. Production refuses to boot without one of them unless `ALLOW_STATIC_OTP=true`. |
| `ALLOW_STATIC_OTP` | `true` only while the fixed UAT sign-in code (123456) is knowingly still in use. Boot logs a loud error; remove once SMTP/MSG91 is set. |
| `ALLOWED_ORIGINS` | optional; comma-separated browser origins allowed to make cookie-authenticated writes from another host (same-origin needs nothing) |
| `NODE_ENV` | `production` (the Dockerfile already sets this, but Railway can override — set it explicitly to be safe) |

   `PORT` is injected automatically by Railway — the app already reads
   `process.env.PORT`, nothing to do there.

4. **Deploy.** Railway builds the Dockerfile and starts the container. The
   start command (`npx prisma migrate deploy && node dist/main.js`) applies
   every migration — including the hand-appended Postgres RLS policies
   already committed in each migration's `migration.sql` — before the app
   starts serving traffic.

5. **Seed demo data once**, after the first successful deploy. Open a shell
   against the API service (Railway dashboard → service → the `...` menu →
   "Shell", or via `railway run` locally if you have the CLI installed and
   linked to this project):

   ```bash
   npm run db:seed --workspace @staffsy/api
   ```

   This is a one-time step — re-running it isn't idempotent (some rows use
   plain `create`, not `upsert`), so only run it once against a fresh database.

6. **Open the app.** Railway gives the service a `*.up.railway.app` URL —
   that's both the web app and the API (`/api/v1/*`, docs at `/api/docs`).

## Creating additional tenants

Tenants aren't self-service — there's no "sign up" flow, and a tenant's own
`org_admin` cannot create another tenant (that would break tenant isolation).
Beyond the two demo tenants the seed script creates, use the standalone
provisioning page at `/platform/provision` (reachable only by direct URL,
not linked from any logged-in nav): it asks for the `PLATFORM_PROVISIONING_KEY`
value plus a workspace code, tenant name, and first admin email, and creates
the tenant plus its first `org_admin` user. The new admin then logs in
normally at `/login` with the OTP flow (code `123456` in this UAT build).

## Real sign-in codes

Sign-in uses a one-time 6-digit code (random, 5 minutes, single use). The API picks how to deliver it from the
environment; set **one** of these in Railway:

| Variable | Meaning |
|---|---|
| `OTP_PROVIDER` | `smtp`, `msg91` or `static`. Optional: defaults to `smtp` if SMTP is configured, else `msg91` if MSG91 is configured, else `static`. An explicit value whose settings are missing stops the boot. |
| `SMTP_URL` **or** `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Email delivery via any SMTP service (SES, Resend, Mailgun, Google Workspace...). |
| `SMTP_FROM` | Sender, e.g. `Staffsy <no-reply@yourdomain.com>` (defaults to `SMTP_USER` when that is an address). |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER` (optional), `MSG91_DEFAULT_COUNTRY_CODE` (91) | SMS delivery through MSG91 to the mobile number on the employee record. Without a number it falls back to email when SMTP is also set, otherwise no code is sent (logged, user sees the same generic response). |
| `STATIC_OTP_TENANTS` | Comma-separated company codes (e.g. `globex,initech`) that keep the fixed code `123456` even when a real provider is configured, for demo workspaces whose seeded emails are fake. Every other tenant gets real delivery. |
| `ALLOW_STATIC_OTP` | `true` to let production boot with only the static code (closed UAT). |

Rules enforced at boot in production: if no real provider is configured and `ALLOW_STATIC_OTP` is not `true`, the API
refuses to start ("Set SMTP_*/MSG91_* or ALLOW_STATIC_OTP=true"). The code is never returned in API responses except
`devOtp` for the static code outside production. Addresses and phone numbers in logs are masked (`a***@d***.com`).

## Production safety checks

On boot with `NODE_ENV=production` the API refuses to start without a real `JWT_SECRET`
refuses to start without real sign-in code delivery (or `ALLOW_STATIC_OTP=true`), and logs loud errors for a missing `FIELD_ENCRYPTION_KEY`.
`PLATFORM_PROVISIONING_KEY` has no default in production: unset means tenant provisioning is
disabled. Swagger (`/api/docs`) and GraphQL introspection are off unless `ENABLE_API_DOCS=true`
(GraphQL introspection stays off). Sign-in endpoints are rate limited per address and per account.

## Known limitations of this UAT build

- **OTP is the fixed code until you configure delivery.** Without `SMTP_*`/`MSG91_*`
  (see "Real sign-in codes"), every login uses `123456`: anyone who knows a valid tenant
  code + email can sign in. Fine for a small trusted group testing internally; configure
  real delivery before anything wider.
- **Uploaded files don't persist across deploys.** The File Storage engine
  writes to local disk (`uploads/` under the API's working directory).
  Railway's filesystem is ephemeral per deploy unless you attach a Volume
  to the service (Settings → Volumes, mount it at `/app/apps/api/uploads`).
  Not needed to get UAT running, worth doing if document uploads matter to
  what you're testing.
- **Demo credentials** (after seeding): tenant code `srijanlabs`, admin
  `priya.sharma@srijanlabs.example`, employee `ananya.kapoor@example.com`,
  OTP always `123456`. A second tenant `globex` / `alex.carter@globex.example`
  exists to demo cross-tenant isolation.
