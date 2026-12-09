# Render deployment

The included `render.yaml` configures a persistent Node.js web service, production build, HTTPS cookies, verified TLS for MySQL, and `/api/health` checks. Connect the GitHub repository to Render and create a Blueprint from that file.

Vercel is not a direct deployment target: this app starts a custom Express server with `app.listen`, uses a persistent MySQL connection pool and database-backed sessions. Converting it to serverless functions would require a separate architecture change.

## Required MySQL database

Render does not create a MySQL database for this Blueprint. Provision a persistent MySQL 8 database with a provider that allows secure connections from Render and provides TLS. Do not use a temporary database or expose MySQL to every IP. Configure the provider's network allowlist for the Render service's outbound IP ranges where supported.

Before the first web deploy, initialize the remote database and create the owner from your project folder. Use a temporary PowerShell window and set the variables below to the values from your MySQL provider; do not commit them or paste passwords into chat:

```powershell
$env:DB_HOST = 'your-mysql-host'
$env:DB_PORT = '3306'
$env:DB_NAME = 'your_database'
$env:DB_USER = 'your_database_user'
$env:DB_PASSWORD = 'your_database_password'
$env:DB_SSL = 'true'
npm.cmd run setup
```

Setup applies migrations and interactively creates the initial owner. Close that temporary PowerShell window when it finishes so those environment variables are cleared. If you already have local sales, back up and restore/verify the data before accepting live orders; do not initialize an empty database over records you need.

## Create the Render service

1. Push the project to a private GitHub repository. Do not include `.env`, backups, printer tokens, or `node_modules`.
2. In Render, create a Blueprint and connect that repository. Review the `lgu-canteen-pos` web service and deploy it.
3. In the service's environment settings, provide `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` for the same database used by `npm run setup`. Keep these values secret. Set `DB_SSL=true`; the Blueprint generates `SESSION_SECRET`.
4. Wait for the build/deploy and `/api/health` check to pass. Open the Render service URL, sign in with the owner you created, and perform a low-value test order before moving real transactions.
5. To use a custom domain, add it to the Render service, configure its DNS as Render instructs, and set `APP_ORIGIN` to the exact HTTPS origin, for example `https://canteen.example.com` (no trailing slash). The default Render service URL is used when `APP_ORIGIN` is unset.

The Blueprint uses a paid, always-on service rather than a sleeping free instance; cashier checkout must be available when needed. Confirm current Render plan pricing and your database provider's pricing/backup policy before accepting real sales.

## Hostinger VPS alternative

Use a Hostinger VPS with a supported Linux distribution (Ubuntu LTS recommended), not shared hosting. This app needs persistent Node.js and MySQL services; it is not a static export or serverless app.

1. Create a non-root service account, for example `lgu`, and `/opt/lgu-canteen` owned by it.
2. Upload/extract the source there. Install with `npm ci`; do not upload Windows `node_modules`.
3. Create a private MySQL database and restricted application user.
4. Create `.env` from `.env.example` and set `NODE_ENV=production`, `HOST=127.0.0.1`, `APP_ORIGIN=https://your-domain`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`, database variables, and a random `SESSION_SECRET`. Set `DB_SSL=true` if the database requires TLS.
5. Run `npm run setup`, `npm run build`, then test `npm start` privately.
6. Configure `deploy/lgu-canteen.service` and `deploy/nginx.conf.example` for the actual host/domain. Provision HTTPS, then enable the systemd service. Do not expose MySQL publicly.

## Move local data to live

For an existing local database, schedule a maintenance window, close shifts, stop local order entry and the printer agent, and take a verified backup. Restore it to the live MySQL database before directing staff to the live URL. Compare order/payment/expense counts and report totals, including Pakistan business-date boundaries. Review pending print jobs so existing slips are not replayed, then test the printer agent against the live HTTPS URL. Keep the old local installation stopped/read-only and retain a pre-migration backup. If live sales occur, preserve and reconcile them before any rollback; never overwrite them silently.

If rollout fails before new live sales, return to the stopped local installation and its matching backup. If live sales have occurred, reconcile and preserve those records before any rollback; never overwrite them silently. There is no bidirectional offline/cloud synchronization in this release.

## Updates and operation

Back up before changes. For Render, deploy through the connected repository and apply schema migrations in a controlled maintenance window before deploying incompatible code. Preserve database and printer state outside source replacements. Monitor database connectivity, failed print jobs, and backups.

Campus internet is required once tablets use the live server. During an outage, checkout is blocked rather than recording conflicting offline sales. For operation without campus internet, use a local server as the single authoritative installation; local and cloud databases do not synchronize.
