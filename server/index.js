const config = require("./config");
const next = require("next");
const { createApp } = require("./app");
const db = require("./db");
async function main() {
  await db.raw("SELECT 1");
  if (!(await db.schema.hasTable("users")))
    throw new Error("Database tables are missing. Run npm run setup.");
  const dev = process.argv.includes("--dev");
  const web = next({ dev, hostname: config.host, port: config.port });
  await web.prepare();
  const app = createApp();
  app.use((req, res) => web.getRequestHandler()(req, res));
  const server = app.listen(config.port, config.host, () => {
    console.log(
      `LGU Canteen POS: http://localhost:${config.port} (${dev ? "development" : "production"})`,
    );
    console.log("Tablet access: use this computer’s LAN IP and the same port.");
  });
  server.on("error", (e) => {
    console.error(
      e.code === "EADDRINUSE"
        ? `Port ${config.port} is busy. Change PORT in .env or stop the other application.`
        : e.message,
    );
    process.exit(1);
  });
  const stop = () =>
    server.close(async () => {
      await db.destroy();
      process.exit(0);
    });
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
main().catch((e) => {
  console.error(`Startup failed: ${e.message}`);
  console.error("Check .env and MySQL, then run npm run setup.");
  process.exit(1);
});
