# Verification report

## Current workspace check (9 December 2026)

- Production Next.js build passed without the workspace-root warning.
- Unit tests passed: 6/6.
- Node syntax checks passed for all 24 backend JavaScript files.
- The MySQL integration suite was not rerun here; it requires a disposable local database ending in `_test`.

Tested on 10 September 2026 using Node.js 24.19.0 and a real MySQL 8.0.46 InnoDB server in the build environment. No alternative database or mocked database was used for the integration suite.

## Executed checks

| Check | Result |
| --- | --- |
| Production Next.js webpack build | Passed |
| Monetary, timezone, CSV, and thermal-format unit checks | 6 passed |
| Real-MySQL API integration tests | 22 passed |
| Single-transaction SQL backup | Passed |
| Restore into separate database, matching record counts | Passed |
| Production Express/Next startup | Passed |
| Root HTML, receipt route, health endpoint, PWA manifest | Passed |
| Production dependency audit at build time | No vulnerabilities reported by npm audit |

The integration suite covers shift enforcement, owner-only administration, custom payment names, multi-stall orders, duplicate requests, manual wallet confirmation, concurrent token generation, overselling prevention, stale prices, discount restrictions, browser/agent print separation, audited payment correction, role/stall access, duplicate collection, refunds, expenses/reversals, failed printing, report/ledger reconciliation, historical snapshots, CSRF, logout, disabled accounts, shift close, and persistent data/session access.

Thermal printing tests cover ESC/POS generation, transmission to a simulated TCP printer, authenticated print-queue claiming, failed-job acknowledgement, and reprints preserving original orders. They do not claim physical paper output.

## Remaining commissioning checks

- The Windows setup commands and PowerShell spooler helper need execution on the actual Windows computer; Windows was not available in the build environment.
- Touch interaction, visual layout, print dialogs, and PWA installation must be checked in the actual Android/iPad/desktop browsers. No browser-driven visual QA is claimed in this delivery.
- Check the exact thermal printer model, paper width, driver/protocol, QR legibility, margins, cutter, paper-out behavior, and USB/Bluetooth/vendor compatibility. TCP protocol support does not guarantee every printer model.
- The optional browser WebMCP adapter was not validated in a supported browser context; it is feature-detected and not required for normal operation.
- Campus network/firewall access, backup scheduling, and a real VPS/HTTPS rollout must be commissioned separately. Nothing has been deployed live.
- No high-concurrency load benchmark, payment-provider verification, native app packaging, or offline transaction synchronization is claimed.

## Run unit checks

```powershell
npm.cmd test
```

The unit suite needs no MySQL server. One test opens a temporary loopback TCP listener to simulate a printer.

## Run the destructive test suite safely

Use a separate disposable local database whose name ends with `_test`. The suite drops every table in that database and recreates the schema. It refuses to run without the explicit reset flag and a local database host. Do not use a live database or real records.

Create a new `.env.test` in the project directory (not included in packaged source), for example:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=lgu_canteen_test
DB_USER=YOUR_TEST_DATABASE_USER
DB_PASSWORD=YOUR_TEST_DATABASE_PASSWORD
SESSION_SECRET=REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS
APP_ORIGIN=http://localhost:3000
COOKIE_SECURE=false
TRUST_PROXY=0
```

The test database/user must already exist, with rights limited to the test database. Then:

```powershell
$env:ALLOW_TEST_RESET = 'YES'
npm.cmd run test:integration
Remove-Item Env:ALLOW_TEST_RESET
```

The suite creates synthetic accounts with a test-only password in its source. They are not part of ordinary setup and are never seeded automatically into the production database.

## Practical handover test on site

Create one cashier and the actual menu. Open a shift with PKR 1,000. Buy from three stalls with one cash payment; verify change and all slips. Repeat using each app name, check the receiving account, and confirm the method ledger. Record one drawer expense and one bank expense. Reprint one order with a reason. In digital mode, attempt the same collection twice. Close the shift and compare cash to the report. Verify a backup before accepting real transactions.

Changes to configuration, hardware, dependencies, or source can affect results. Keep the package lock and repeat the relevant checks after changes.
