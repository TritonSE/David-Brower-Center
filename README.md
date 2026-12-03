# David-Brower-Center

Database for nonprofit organizations to visualize relationships between NPOs

## Setup

Before starting development, make sure you have these tools installed:

- [Node.js](https://nodejs.org/en) **20.19+, 22.12+, or 24.0+** (required by Prisma 7.x; avoid Node 23)
- [Npm](https://docs.npmjs.com/downloading-and-installing-node-js-and-npm) - this is our package manager
- [Postman](https://www.postman.com/downloads/) - helpful for testing API routes
- [Supabase CLI](https://supabase.com/docs/guides/cli) - database (postgres)

## Environment

Add the `.env.frontend` and `.env.backend` from the project Google Drive to their respective directories (`frontend/` and `backend/`). Copy to `.env` in each directory when running the app, or rename. Use `backend/.env.backend.example` and `frontend/.env.frontend.example` as templates.

## First-time setup

1. **Use Node 20.19+, 22.12+, or 24.0+** (e.g. `nvm use` in project root — there’s an `.nvmrc`).
2. **Install dependencies:**  
   `cd backend && npm install` then `cd ../frontend && npm install`.
3. **Add `.env`** in `backend/` and `frontend/` from Google Drive (see [Environment](#environment)).
4. **Generate Prisma client:**  
   `cd backend && npx prisma generate`
5. **Sync database (optional):**  
   `cd backend && npx prisma migrate dev` (requires `DIRECT_URL` in `.env`).
6. **Seed dummy organizations (optional):**  
   `cd backend && npx prisma db seed` — populates the `organizations` table with dummy data for testing (e.g. GET `/organizations`). Safe to run multiple times; skips if data already exists.
7. **Start backend:** `cd backend && npm run start`  
   **Start frontend:** `cd frontend && npm run dev`

## Backend

1. `cd backend`
2. Run `npm install` to install all dependencies
3. `npm run start` to start the backend

### Running backend tests

Route tests (`backend/test/`) run against a **disposable local Postgres**, never the shared Supabase database. Supabase auth and storage are mocked. The tests truncate tables and refuse to run against a non-local `DIRECT_URL`.

1. Start a local Postgres, e.g. with Homebrew: `brew install postgresql@17`, then
   `initdb -D /tmp/dbc-pg -U postgres --auth=trust && pg_ctl -D /tmp/dbc-pg -o "-p 54329" start && createdb -h localhost -p 54329 -U postgres dbc_test`
2. Apply migrations from `backend/`:
   `DIRECT_URL=postgresql://postgres@localhost:54329/dbc_test npx prisma migrate deploy`
3. Run `npm test` from `backend/`

To use a different database, set `TEST_DATABASE_URL` (it must point at `localhost`).

## Frontend

1. `cd frontend`
2. Run `npm install` to install all dependencies
3. `npm run dev` to start development server

## Database

We're using Postgres (through supabase) for our project instead of MongoDB

### Syncing local environment with current database

1. Pull latest code with `git pull`
2. Sync your database with `npx prisma migrate dev`
3. Update your client with `npx prisma generate`

### Making database changes

1. To update the database schema, modify `prisma/schema.prisma`
2. Run a migration in development: `npx prisma migrate dev --name <describe_your_change>`
3. Commit the generated SQL migration file to Git

Note when running `npx prisma migrate`: If you get a message saying that the database needs to be reset and that your changes will be lost, it usually means you made some changes but your local database is out of sync. The safest option is usually to say yes so that you're in sync with everyone, unless the changes you made were important. Ideally this should not happen.

### Seeding dummy data

To populate the `organizations` table with dummy data for local testing (e.g. GET `/organizations`), run `npx prisma db seed` from the `backend/` directory. The seed is configured in `prisma.config.ts` and is idempotent (skips if data already exists).

### User roles

Every user is either an **owner** or an **admin** (defined in `backend/src/lib/roles.ts`, enforced by a database constraint):

- **Admin**: manages organizations and tags.
- **Owner**: everything an admin can do, plus adding, editing, and removing users and approving or rejecting account requests.

Owners change other users' roles from Manage > Users. Nobody can change their own role, so there is always at least one owner. To make the first owner (or recover if none is left), run from `backend/`:

```
npm run set-owner -- person@example.com
```

### Viewing data

Run `npx prisma studio` for a GUI to view the database

## Production setup and handoff

Both apps deploy to Vercel. The backend's `vercel.json` also runs a daily cron job against `/api/keep-alive`, so the free-tier Supabase database is never paused for inactivity; keep that job enabled. Set `CRON_SECRET` in the backend's Vercel environment so only Vercel can call it.

### Environment variables

- **Backend:** `FRONTEND_ORIGIN` (the production frontend URL; comma-separate several), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`, optionally `CRON_SECRET`. The first `FRONTEND_ORIGIN` entry is also where invite emails send people to set their password.
- **Frontend:** `NEXT_PUBLIC_BACKEND_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### Database migrations

Deploys do not run migrations. After merging a change under `backend/prisma/migrations`, apply it to the production database from `backend/` (with production `DIRECT_URL` in `.env`):

```
npx prisma migrate deploy
```

### Supabase Auth settings (dashboard)

- **Authentication > URL Configuration:** set **Site URL** to the production frontend URL, and add `<frontend URL>/set-password` (and `http://localhost:3000/set-password` for local development) under **Redirect URLs**. Invite and password-reset emails link to that page; Supabase ignores redirects that are not listed.
- **Authentication > Emails > SMTP Settings:** Supabase's built-in email sends only 2 emails per hour, which is not enough to invite staff. Configure a custom SMTP provider (e.g. Resend: host `smtp.resend.com`, port `465`, username `resend`, password = an API key with sending access) with a sender address on a domain verified with that provider. Adding a DMARC record on that domain helps keep emails out of spam.
- **Authentication > Rate Limits:** with custom SMTP the email limit starts at 30 per hour; raise it if needed.
- **Authentication > Emails > Templates:** reword the "Invite user" and "Reset password" emails so recipients recognize them.

### Accounts

People request access from the sign-in page; an owner approves them under Manage > Account Requests, which emails an invite. Owners can also add people directly under Manage > Users (leave the password blank to send an invite). Invited people choose their password at `/set-password`; anyone can reset theirs with "Forgot?" on the sign-in page. See [User roles](#user-roles) for owners vs. admins.

### Known issues and ideas

- In the graph's full network view, node labels are small and part of a cluster can sit behind the left panel; clicking a small node does not always open its profile (searching for the organization works).
- The organization profile card covers the selected node and the account menu.
- Many organizations have no budget, location, description, or mission yet; these show as "Not provided" until filled in.
- Pending invites cannot be resent from the app; an owner can remove the user and add them again.

## Getting Supabase keys (for `backend/.env` / `.env.backend`)

You need `DATABASE_URL` and `DIRECT_URL` in your backend env. Follow these steps:

1. **Sign in to Supabase**  
   Go to [supabase.com](https://supabase.com) and sign in. Use the project’s Supabase account (or create a project if you’re setting up a new one).

2. **Open your project**  
   Select the project for this app (or create one).

3. **Go to Project Settings → Database**  
   In the left sidebar: **Project Settings** (gear) → **Database**.

4. **Find the connection strings**  
   In the Dashboard, go to **Connect** → **Connection string** (or **Project Settings → Database**). You’ll see:
   - **Transaction** (port **6543**), host `aws-0-[region].pooler.supabase.com` → use as `DATABASE_URL`.  
     Add `?pgbouncer=true` if you use it for the app (serverless).  
   - **Session** (port **5432**), host `aws-0-[region].pooler.supabase.com` → use as `DIRECT_URL` for Prisma migrations.  
   - **Direct** (port **5432**), host `db.[project-ref].supabase.co` → also 5432, but **IPv6-only**; many networks can’t reach it.

   Use the **Session** pooler string (pooler host + 5432) for `DIRECT_URL`, not the Direct string, unless you know your network has IPv6. Replace `[YOUR-PASSWORD]` with your database password (reset under **Database → Database password** if needed).

5. **Ports vs hosts**  
   - **6543** = Transaction pooler → `DATABASE_URL`  
   - **5432** = use **Session pooler** (`...pooler.supabase.com:5432`) for `DIRECT_URL` to avoid “Can’t reach” (IPv6) issues.  
   Direct `db....supabase.co:5432` is correct in theory but often unreachable from Mac/home networks.

6. **Add to `backend/.env`**  
   Copy `.env.backend.example` to `.env` (or `.env.backend` then copy to `.env`). Set:

   ```
   APP_PORT=3000
   FRONTEND_ORIGIN=http://localhost:3000
   DATABASE_URL=<transaction-pooler-6543>
   DIRECT_URL=<session-pooler-5432>
   ```

   Never commit `.env` or `.env.backend`; they are gitignored.

7. **Verify**  
   Run `cd backend && npx prisma migrate dev` (and optionally `npx prisma studio`) to confirm Prisma can connect using `DIRECT_URL`.

### "Can't reach database server" (P1001) with `DIRECT_URL`

Prisma uses `DIRECT_URL` for migrations. The **Direct** connection (`db.[project-ref].supabase.co:5432`) is **IPv6-only**; many networks (including typical Mac/home) can’t reach it, so you get P1001 even with the right port.

**Fix:** Use the **Session** pooler for `DIRECT_URL` instead of Direct:

- Host: `aws-0-[region].pooler.supabase.com` (same as Transaction, different port)
- Port: **5432**
- Example: `postgresql://postgres.[project-ref]:[PASSWORD]@aws-0-[region].pooler.supabase.com:5432/postgres`

Keep **Transaction** (port **6543**, same pooler host) for `DATABASE_URL`. Ports 5432 vs 6543 are correct; the important change is using the **pooler** host for `DIRECT_URL`, not `db....supabase.co`. Optionally add `?connect_timeout=30` to the URL if you hit timeouts.
