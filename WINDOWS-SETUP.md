# Windows setup

## 1. Prerequisites

Use Windows 11, Node.js 24 LTS, and MySQL Server 8.0 or 8.4. The tested database engine is MySQL 8.0.46; Node tested is 24.19.0. This source uses `.js` and `.jsx`, with no TypeScript source or Docker dependency.

Check in PowerShell:

```powershell
node --version
npm.cmd --version
mysql --version
```

If `mysql` is not on PATH, use MySQL Workbench for SQL setup. Confirm the MySQL Windows service is running. The exact service name depends on your installation.

## 2. Create a database and application user

Connect in MySQL Workbench as the MySQL administrator and run the following after replacing the example password. Use a unique database password and do not reuse the owner-login password.

```sql
CREATE DATABASE lgu_canteen
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'lgu_app'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_A_LONG_UNIQUE_PASSWORD';
GRANT ALL PRIVILEGES ON lgu_canteen.* TO 'lgu_app'@'127.0.0.1';
```

The app user needs schema privileges to run migrations and backup/restore against this one database. It does not need server-administrator privileges. If your server resolves the connection as `localhost`, create/grant the same application account for `'lgu_app'@'localhost'` and use the same password. Keep MySQL bound locally; tablets connect to the web application, not port 3306.

## 3. Extract and configure

Place the project at `C:\Projects\LGU-Canteen-POS`. Confirm `package.json` exists directly inside that directory.

```powershell
Set-Location 'C:\Projects\LGU-Canteen-POS'
code .
npm.cmd install
Copy-Item .env.example .env
notepad .env
```

Edit these values:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=lgu_canteen
DB_USER=lgu_app
DB_PASSWORD=YOUR_REAL_DATABASE_PASSWORD
PORT=3000
HOST=0.0.0.0
APP_ORIGIN=http://localhost:3000
COOKIE_SECURE=false
TRUST_PROXY=0
```

For a password containing `#` or whitespace, quote the value in `.env`, for example `DB_PASSWORD="your#password"`. Never add quotes inside the actual MySQL password unless intended. Leave `SESSION_SECRET` blank; setup generates it. `.env.example` is a template, while `.env` is the file the app reads.

## 4. Create the owner and run

```powershell
npm.cmd run setup
npm.cmd run dev
```

Setup validates the connection, runs pending migrations, and asks for the owner's name, username, and password. Password entry is hidden. Use at least 12 characters. Re-running setup preserves existing records and does not replace an existing owner.

Open `http://localhost:3000`. Use your chosen owner login. If you have no menu yet, create it in **Menu & stalls**. For a development demonstration only, before any sales/menu exists, stop the server and run `npm.cmd run db:seed:demo`; it asks before adding sample data and demo-account passwords. Do not seed demonstrations into a real business database.

## 5. Local startup and production-like testing

For local development, double-click `START-WINDOWS.cmd`. It runs setup safely and starts the development server; stop it with Ctrl+C.

To check the optimized production build locally:

```powershell
npm.cmd run build
npm.cmd start
```

Keep the server window open. Start a configured printer agent in a second terminal with `npm.cmd run printer:start`.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| `package.json` not found | Open the extracted inner project directory, not its parent. |
| PowerShell blocks `npm.ps1` | Use the documented `npm.cmd` commands. |
| `ECONNREFUSED` | Start MySQL and verify its port and `DB_HOST=127.0.0.1`. |
| `ENOTFOUND` | DB_HOST must be a hostname/IP, not a URL, database name, or password. |
| `Access denied` | Check the MySQL username, password, host account, and grants. |
| Unknown database | Run database creation SQL first. |
| Port 3000 is busy | Stop the other project or change PORT, APP_ORIGIN, and tablet URL to 3001. |
| Sign-in keeps failing on HTTP | Set COOKIE_SECURE=false locally; restart after changing `.env`. |
| Tablet gets an origin error | Add its exact application URL to ALLOWED_ORIGINS; see the LAN guide. |
| UI is slow in development | Build and use `npm.cmd start`; keep the project outside OneDrive. |
| Windows cannot find mysqldump | Set MYSQLDUMP_PATH and MYSQL_PATH to their full executable paths. |

Application data stays in MySQL. Replacing source files does not move the database. Always back up before upgrades.
