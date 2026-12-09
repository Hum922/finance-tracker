# Elyon 360 Finance Tracker

A web-based finance management workspace for income, expenses, savings, investments, and loans.

**Everything your business needs, in one place.**

React (Vite) + Node.js (Express) + PostgreSQL.

## Setup

To enable password resets, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and a private `OTP_SECRET` in `server/.env`. Reset codes expire after ten minutes. Without SMTP credentials, reset email delivery remains unavailable.

### Google Calendar reminders

Run `npm run migrate` after updating the server to add savings goal dates, encrypted Google token storage, and the one-time KES currency migration. Existing numeric amounts are not converted; they will display as KES.

To connect Google Calendar:

1. Enable the Google Calendar API in a Google Cloud project and create an OAuth client for a web application.
2. Add `http://localhost:4000/api/calendar/google/callback` as an authorized redirect URI for local development (use your public API callback URL in production).
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `GOOGLE_SIGN_IN_REDIRECT_URI` in `server/.env`; add both callback URLs to the same Google OAuth web client. Generate `GOOGLE_TOKEN_ENCRYPTION_KEY` as a base64-encoded 32-byte key, for example with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
4. Restart the server, sign in, then connect Google Calendar from **Settings > Reminders**.

Loan due dates and savings goal dates sync to the connected user's primary calendar when records are saved. Calendar events are scheduled at 9:00 a.m. Africa/Nairobi time with a one-day-before popup reminder. Desktop notifications require browser permission and the app to be open at 9:00 a.m. Africa/Nairobi time on the reminder date. The Google refresh token is encrypted in PostgreSQL; credentials and encryption keys must remain server-side.

### Docker local stack (database, server, client)

Create or keep the root `.env.docker.local` with the three database passwords required by Compose, and keep `server/.env` configured with the app's JWT and optional integration settings. Compose overrides the local database URLs for the Docker network.

Build and start all three containers:

```bash
docker compose --project-name finance-tracker --env-file .env.docker.local -f docker-compose.db.yml up -d --build
```

Open the app at http://localhost:5173; the API is available at http://localhost:4000 and PostgreSQL at localhost:55432. The server applies `schema.sql` and migrations on startup. Stop the services with `docker compose --project-name finance-tracker --env-file .env.docker.local -f docker-compose.db.yml down`; this keeps the database volume.

### Manual setup (without Docker)\n\n1. **Database**: create it once:\n   ```bash\n   createdb finance_tracker\n   ```\n2. **Server**\n   ```bash\n   cd server\n   cp .env.example .env      # set DATABASE_URL, MIGRATION_DATABASE_URL, and JWT_SECRET\n   npm install\n   npm run migrate           # creates the tables\n   npm run dev               # API on http://localhost:4000\n   ```\n3. **Client** (second terminal)\n   ```bash\n   cd client\n   npm install\n   npm run dev               # app on http://localhost:5173\n   ```\n4. Open http://localhost:5173 and register. **The first account becomes the admin.**\n\n### Demo data (local development only)

After creating the database and running the migration, you can add a repeatable demo account and sample records:

```bash
cd server
SEED_DEMO=true npm run seed
```

Set `SEED_DEMO=true` and a private `SEED_PASSWORD` (12 to 128 characters) in your local environment before running the seeder. `SEED_EMAIL` and `SEED_NAME` are optional. There is no built-in demo password. Rerunning the seed replaces that account's sample finance records. Run it only against a local demo database.

## Pages (sidebar)

| Page | What it does |
|---|---|
| Dashboard | Monthly income, expenses, left-over %, investment value and return %, savings, loans, 6-month chart, allocation %, spending by category |
| Income | Add, edit and delete income entries |
| Expenses | Add, edit and delete expenses by category |
| Investments & Savings | Investments with return % and share of portfolio %; savings goals with progress % |
| Loans | Balance, % repaid, interest rate, monthly payment, due date |
| Settings | Change name, currency and password |
| User Management | Admin only: add users, change role, deactivate, reset password, delete |

## API (all under `/api`)

`/auth/register|login|me`, `/dashboard`, `/transactions?type=income|expense`, `/investments`, `/savings`, `/loans`, `/settings/profile|password`, `/users` (admin).
Authentication uses an HttpOnly, same-site session cookie. State-changing requests must come from the configured client origin. Each user only sees their own data. See [SECURITY_DEPLOYMENT.md](SECURITY_DEPLOYMENT.md) for Docker and Cloudflare deployment settings.
