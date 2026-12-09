# LGU Canteen POS

A tablet-friendly cafeteria order puncher with owner, cashier, and stall-operator accounts. Built with Next.js, JavaScript, Express, and MySQL. Runs on Windows locally and can later run on a Linux VPS from the same source.

## Start locally on Windows

1. Install Node.js 24 LTS and MySQL Server 8.0 or 8.4. MySQL Workbench alone is not a database server. No Ubuntu, Docker, or Prisma installation is needed.
2. Extract the folder to `C:\Projects\LGU-Canteen-POS`, outside OneDrive. Open the directory containing `package.json` in VS Code.
3. Create the MySQL database and user using `WINDOWS-SETUP.md`.
4. Double-click `START-WINDOWS.cmd`. The first run creates `.env` and opens it. Enter the MySQL credentials from step 3, save, then double-click the command file again.

The launcher installs dependencies, safely applies database migrations, asks you to create the first owner account, then starts the local development server. Open **http://localhost:3000**. Keep the launcher window and MySQL running while using the app.

For a production-like local run instead, stop the development server and run:

```powershell
npm.cmd run build
npm.cmd start
```

To deploy on Render, follow `DEPLOYMENT.md` and use the included `render.yaml` Blueprint. Render runs the Node.js app; a separate managed MySQL provider is required. Vercel/static/serverless hosting is not supported by this custom Express server. A Hostinger VPS is also supported. The database and host computer must stay running. Dependencies and build cache are deliberately excluded from the ZIP; install and build them on your computer. The ZIP contains one project folder with one root `package.json`.

## Included workflows

- Touch-friendly item buttons, stall/category filtering, cart quantities, notes, cash change, and server-checked totals.
- One master order with separate stall collection references and printable 58mm/80mm slips.
- Cash, Easypaisa, JazzCash, Bank Transfer, and owner-defined payment methods. These are manual records; no banking integration is included.
- Separate collections/refunds/net totals by method, transaction ledger, filters, and CSV export.
- Owner-approved refunds and audited payment-method corrections while the original shift remains open.
- Shift opening/closing, expected drawer cash, cash movements, and expenses by funding source.
- Sales reports, stall/item performance, estimated profitability, and missing-cost disclosure.
- Menu/stall/category/counter administration, availability, optional quantity tracking, team permissions, and audit history.
- Optional digital collection with quantity validation; paper mode is the default.
- Browser printing plus a local printer agent with ESC/POS network and Windows RAW-spooler adapters.
- PWA manifest and safe offline screen. Finalizing sales requires the application server; local-server operation itself does not require internet.
- Migrations, optional sample data, backup/restore helpers, automated tests, and deployment examples.

## First owner tasks

In **Menu & stalls**, create stalls and food items; enter real prices and optional unit costs. Use **Stock** to add quantities for tracked items. In **Team access**, create a cashier and, if needed, assigned stall accounts. In **Settings**, confirm business name, slip preferences, and paper/digital collection mode. Tax defaults to zero.

Sign in as the cashier, open a shift, select items and a payment method, and use **Pay & Print**. For wallet/bank payments the cashier must independently verify receipt of funds before confirming the sale.

## Guides

| File | Purpose |
| --- | --- |
| WINDOWS-SETUP.md | MySQL creation, Windows commands, startup, troubleshooting |
| TABLET-LAN-SETUP.md | Connect tablets, network settings, PWA installation |
| PRINTING-SETUP.md | Browser/automatic printing, supported transports, recovery |
| USER-GUIDE.md | Daily cashier, stall, and owner procedures |
| DEPLOYMENT.md | Render deployment, Hostinger VPS, and data migration |
| BACKUP-RESTORE.md | Consistent backups and recovery |
| ARCHITECTURE.md | Database model, transaction boundaries, financial definitions |
| TEST-REPORT.md | Executed checks and remaining device validation |

## Commands

`npm run setup`, `npm run dev`, `npm run build`, `npm start`, `npm run db:migrate`, `npm run db:seed:demo`, `npm run db:backup`, `npm run db:restore`, `npm run printer:setup`, `npm run printer:start`, `npm test`, `npm run test:integration`, `npm run package`.

Integration tests reset a dedicated local test database and require explicit opt-in; see TEST-REPORT.md. Never aim them at real transactions.

## Delivery scope

The source and API/database workflows have been tested in a Linux build environment. Windows hardware, tablet browser behavior, and physical thermal-printer output require commissioning on your equipment. The application has not been published live. PWA installation is not an APK or Windows installer.
