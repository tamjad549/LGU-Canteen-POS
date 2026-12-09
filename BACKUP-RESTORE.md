# Backup and restore

## Back up

Install the MySQL client utilities alongside MySQL. On Windows, if they are not on PATH, set full paths in `.env`, for example:

```dotenv
MYSQLDUMP_PATH="C:/Program Files/MySQL/MySQL Server 8.4/bin/mysqldump.exe"
MYSQL_PATH="C:/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe"
```

Use your actual installation directory. The client must be compatible with the server.

```powershell
npm.cmd run db:backup
```

Backups are timestamped SQL files under `backups/`. The helper uses `--single-transaction --quick --no-tablespaces --set-gtid-purged=OFF`. InnoDB data is captured consistently without stopping ordinary sales; do not run migrations or other schema-changing operations during the dump.

The credential is placed in a temporary MySQL option file and removed when the command finishes; it is not exposed as a command-line password. On Windows keep both the project and temporary directory restricted to the intended Windows user. The backup contains financial records, account password hashes, and sessions; protect it and keep an encrypted off-computer copy.

## Verify a backup

Create a separate empty database, such as `lgu_restore_check`, and grant the application user access to that database only as needed. Stop a test app instance, make a copy of the environment configuration, and point that instance to the verification database. Never test restoration against the live database.

Run the restore helper and provide the absolute backup path. It requires you to type the exact target name:

```powershell
npm.cmd run db:restore
```

Example confirmation: `RESTORE lgu_restore_check`.

Then run `npm.cmd run db:migrate`, start the test app, compare order counts, gross/refund totals, payment-method totals, expenses, users, and collection records against the source. Check that the restored owner can sign in. Retain a record of the verification date.

## Recover a real installation

1. Stop cashier access and the printer agent; resolve any known pending prints.
2. Take an additional backup of the current database before replacing it, if it is readable.
3. Stop the application and run restore against the intended database. Review the hostname/database shown by the helper before confirming.
4. Apply any pending migrations for the matching source version.
5. Invalidate old browser sessions by clearing the `sessions` table through an authorized database administration session, or rotate SESSION_SECRET.
6. Review queued/processing/uncertain print jobs before restarting the agent. A restored backup may contain jobs whose paper was already printed after the backup was taken. Keep the agent's local job ledger; do not automatically replay old jobs as new sales.
7. Compare reports and sample receipts, then reopen service.

For future live migration, stop local writes before the final backup and move to one authoritative server. Do not leave two independently writable databases running for the same counter.

## Scheduling

For Windows Task Scheduler, run the Node executable with `scripts\backup.js` as its argument and set “Start in” to the project directory. Use a Windows account that can read the protected `.env` and write backups. For Linux use an equivalent scheduled command under the service user. Configure retention/offsite copying separately and periodically test recovery; scheduling alone does not prove a usable backup.
