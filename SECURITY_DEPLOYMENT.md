# Security deployment notes

## Local Docker

1. Copy `.env.docker.local.example` to `.env.docker.local` and set three distinct database passwords.
2. Copy `server/.env.example` to `server/.env`. Generate independent random values for `JWT_SECRET` and `OTP_SECRET` (at least 32 bytes each). The API refuses placeholder or short values at startup.
3. Keep `CLIENT_ORIGIN=http://localhost:5173` for local use. Start the three application containers with:

   ```powershell
   docker compose --env-file .env.docker.local -f docker-compose.db.yml up -d --build
   ```

The API and database ports bind to loopback only. The database network is isolated from the client, the client container cannot reach the database, and the API runs as the unprivileged Node user. The client image serves the built SPA through unprivileged Nginx rather than Vite's development server.

## Oracle Cloud behind Cloudflare

Use a remotely managed Cloudflare Tunnel installed as a host service on the Oracle VM. Keep the application at three containers; run `cloudflared` on the VM and publish the public hostname to `http://127.0.0.1:5173`. Tunnel traffic connects out to Cloudflare, so do not add public inbound rules for ports 4000, 5173, or 55432. Restrict the OCI security list/firewall to administrative SSH access and the outbound connectivity required by the VM.

Store the tunnel token outside this repository (for example, `/etc/cloudflared/tunnel-token`, owned by root and mode `0600`) and run a supported `cloudflared` release with `cloudflared tunnel run --token-file /etc/cloudflared/tunnel-token` (Cloudflare published version `2026.12.0` on 3 December 2026; prefer the current supported release when installing). Do not place the token in Compose command arguments, source control, or application environment files. Cloudflare's current `cloudflared` release is pinned in the vendor registry; update it through the OS package or image update process.

Set the following values in the deployment environment:

- `CLIENT_ORIGIN=https://<your-public-hostname>`
- `TRUST_CLOUDFLARE_IP=true` (only while the origin remains reachable through the local Tunnel endpoint)
- `GOOGLE_SIGN_IN_REDIRECT_URI=https://<your-public-hostname>/api/auth/google/callback` when Google sign-in is enabled
- `GOOGLE_REDIRECT_URI=https://<your-public-hostname>/api/calendar/google/callback` when Calendar integration is enabled
- `GOOGLE_CALENDAR_ENABLED=true` only when a 32-byte `GOOGLE_TOKEN_ENCRYPTION_KEY` has been provisioned

Update the Google OAuth allowed redirect URIs to exactly match the configured callback URLs. For an external database, use `sslmode=verify-full` with the CA certificate for that database. The bundled Compose database uses a generated local CA certificate and verifies the database hostname and certificate.

In Cloudflare, proxy the application hostname through the Tunnel, enable the available managed WAF rules, enable HSTS at the edge after confirming the hostname is HTTPS-only (do not enable the include-subdomains option unless every subdomain is HTTPS-ready), and add rate-limit rules for `POST /api/auth/login`, `POST /api/auth/register`, and `POST /api/auth/password-reset/*`. Choose thresholds compatible with your user base and Cloudflare plan. App-side Postgres rate limits remain enabled as a second layer. Cloudflare rate-limiting features and rule counts vary by plan.

## Account and first-run setup

The first successfully created account is still the initial admin. Registration is serialized in Postgres so concurrent registrations cannot both obtain the initial-admin role. After creating the owner account, create additional users through the admin interface and consider disabling public registration in a later change if self-signup is not intended.

Authentication now uses an `HttpOnly`, `SameSite=Lax` session cookie with a 12-hour lifetime, same-origin checks for unsafe requests, and server-side token-version invalidation on logout. Existing localStorage JWT sessions are intentionally cleared; users must sign in again after upgrading.
