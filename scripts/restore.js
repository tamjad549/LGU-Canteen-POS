const fs = require("fs");
const path = require("path");
const { runMysql } = require("./mysql-cli");
const config = require("../server/config");
const { ask } = require("./prompt");
(async () => {
  const name = config.db.connection.database;
  const file = path.resolve(await ask("Absolute path of the SQL backup"));
  if (!fs.existsSync(file) || path.extname(file).toLowerCase() !== ".sql")
    throw new Error("Select an existing .sql backup file.");
  console.log(
    `This restores into ${name} on ${config.db.connection.host}. Stop the application and back up this target first.`,
  );
  if (
    (await ask(`Type RESTORE ${name} to overwrite the target database`)) !==
    `RESTORE ${name}`
  )
    throw new Error("Restore cancelled.");
  await runMysql(process.env.MYSQL_PATH || "mysql", [name], { input: file });
  console.log(
    "Restore completed. Run npm run db:migrate, then verify counts and totals before restarting.",
  );
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
