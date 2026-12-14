# Local Setup — Windows

Full instructions to run Creator League (frontend + backend) locally, from a clean machine.
Everything here is free/open-source — no paid accounts, API keys, or subscriptions required.

## 1. Prerequisites

- **Node.js 20+** (already required by the frontend).
- **PostgreSQL 16** — install via one of:
  - `winget install PostgreSQL.PostgreSQL.16`
  - or the official installer: https://www.postgresql.org/download/windows/
  - During install you'll set a password for the `postgres` superuser — remember it, you'll need it below.
- Confirm it's running: `Get-Service -Name "*postgres*"` should show `Running`.

## 2. Create the databases

Open PowerShell and run (replace `postgres` with whatever password you set):

```powershell
$env:PGPASSWORD = "postgres"
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE creator_league_dev;"
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE creator_league_test;"
Remove-Item Env:\PGPASSWORD
```

## 3. Backend setup

```powershell
cd backend
npm install
copy .env.example .env
copy .env.test.example .env.test
```

Edit `.env` and `.env.test`:
- Set `DATABASE_URL` to match your actual postgres password and the two database names above.
- Generate real random secrets for `SESSION_SECRET` and `CSRF_SECRET` (don't reuse the placeholders):
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
  Run it twice, once for each secret, in both `.env` and `.env.test` (use **different** values in `.env.test` than `.env`).

Apply the schema:

```powershell
npx dotenv -e .env -- npx prisma migrate deploy
npx dotenv -e .env.test -- npx prisma migrate deploy
```

> If you're actively changing `prisma/schema.prisma` during development (not just running this
> for the first time), use `npx dotenv -e .env -- npx prisma migrate dev` instead — it generates
> a new migration file from your schema changes. `migrate deploy` only replays migrations that
> already exist, which is what you want for a fresh checkout.

Create the first admin account (no default password exists — you choose one):

```powershell
$env:ADMIN_BOOTSTRAP_EMAIL = "you@example.com"
$env:ADMIN_BOOTSTRAP_PASSWORD = "choose-a-strong-password-1"
npm run bootstrap:admin
Remove-Item Env:\ADMIN_BOOTSTRAP_EMAIL, Env:\ADMIN_BOOTSTRAP_PASSWORD
```

Start the API:

```powershell
npm run dev
```

It listens on `http://localhost:4000` (`PORT` in `.env`).

### Optional: Sign in with Google (Creator accounts only)

Entirely free — no billing account, no paid tier. See `docs/SOCIAL_AUTH_AND_ANALYTICS.md` for the
full feasibility write-up (including why X sign-in is *not* set up the same way).

1. Go to https://console.cloud.google.com/auth/clients and create/select a project.
2. **Create client** → Application type **Web application**.
3. Under **Authorized JavaScript origins**, add `http://localhost:5173` (and your real production
   frontend origin, later).
4. Copy the generated Client ID.
5. Set it as `GOOGLE_CLIENT_ID` in `backend/.env` **and** as `VITE_GOOGLE_CLIENT_ID` in the
   frontend's `.env.local` (same value both places — it's a public identifier, not a secret).
6. Restart both dev servers. `GET /api/auth/providers` should now report `google.enabled: true`,
   and the Sign in with Google button on `/login` and `/join` renders instead of showing a
   "not configured" message.

Leaving this unset is fine — everything else in the app works without it; the button just shows a
clear explanatory message instead of rendering.

## 4. Frontend setup

In a separate terminal, from the repo root:

```powershell
npm install
copy .env.example .env.local
```

`.env.local`'s default (`VITE_API_URL=http://localhost:4000`) matches the backend's default port —
only change it if you changed `PORT` in the backend's `.env`.

```powershell
npm run dev
```

Opens on `http://localhost:5173`. Sign in at `/login`, or register a creator account at `/join`.
To reach the admin portal, log in with the email/password you bootstrapped in step 3.

### Inviting a brand (no email service — this is manual by design, see docs/INTEGRATION_FEASIBILITY.md)

1. Log in as an admin, then `POST /api/admin/brand-invitations` (e.g. via curl or Postman, since
   there's no admin UI for this yet — it's still a placeholder page, see `docs/PROJECT_AUDIT.md`)
   with `{ "email": "...", "companyName": "...", "contactName": "..." }`.
2. The response includes a `rawToken` — this is shown **exactly once** and never stored anywhere.
   Build the acceptance link yourself: `http://localhost:5173/accept-invite/<rawToken>`.
3. Deliver that link to the brand representative through whatever channel you'd use today
   (email client, Slack, etc.) — manually, since no paid email service is in scope for this phase.
4. They open the link, see their company name, set a password, and are logged straight into the
   Brand Portal.

## 5. Running tests

Backend (uses `.env.test` — never your real `.env` database):

```powershell
cd backend
npm test
```

Frontend:

```powershell
npm test
```

## 6. Production build

```powershell
# backend
cd backend
npm run build
npm start          # runs dist/server.js — make sure NODE_ENV=production and real secrets are set

# frontend
cd ..
npm run build      # outputs to dist/, deployable as a static site as before
```

## 7. Troubleshooting

- **"Invalid environment configuration" on backend startup** — one of the required `.env`
  variables is missing or too short (`SESSION_SECRET`/`CSRF_SECRET` need 32+ characters). The
  error message names exactly which one.
- **CORS errors in the browser console** — `FRONTEND_ORIGIN` in the backend's `.env` must exactly
  match the URL the frontend is actually served from, including port.
- **Login seems to "do nothing" / CSRF errors** — make sure both apps are running and
  `VITE_API_URL` points at the backend that's actually up.
