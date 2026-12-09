const db = require("../server/db");
(async () => {
  const [batch, files] = await db.migrate.latest();
  console.log(
    `Database migration batch ${batch}: ${files.length} migration(s) applied.`,
  );
  await db.destroy();
})().catch(async (e) => {
  console.error("Migration failed:", e.code || "", e.message);
  await db.destroy();
  process.exit(1);
});
