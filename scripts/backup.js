const fs = require("fs");
const path = require("path");
const { runMysql } = require("./mysql-cli");
const config = require("../server/config");
(async () => {
  const dir = path.join(__dirname, "../backups");
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(
    dir,
    `${config.db.connection.database}-${new Date().toISOString().replaceAll(":", "-")}.sql`,
  );
  try {
    await runMysql(
      process.env.MYSQLDUMP_PATH || "mysqldump",
      [
        "--single-transaction",
        "--quick",
        "--no-tablespaces",
        "--set-gtid-purged=OFF",
        config.db.connection.database,
      ],
      { output: out },
    );
    console.log("Backup saved:", out);
    console.log(
      "Verify by restoring into a separate database. Keep a protected off-computer copy.",
    );
  } catch (e) {
    fs.rmSync(out, { force: true });
    throw e;
  }
})().catch((e) => {
  console.error("Backup failed:", e.message);
  process.exit(1);
});
