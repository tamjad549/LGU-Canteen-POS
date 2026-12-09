const fs = require("fs");
const path = require("path");
const { ask } = require("../scripts/prompt");
(async () => {
  console.log("Pair the agent in the owner Printing page first.");
  const server = await ask("Application URL", {
    defaultValue: "http://localhost:3000",
  });
  new URL(server);
  const token = await ask("Pairing token (hidden)", { secret: true });
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Invalid pairing token.");
  const transport = await ask("Transport: tcp, windows, or simulate", {
    defaultValue: "tcp",
  });
  if (!["tcp", "windows", "simulate"].includes(transport))
    throw new Error("Invalid transport.");
  const destination = await ask("Destination key", { defaultValue: "main" });
  if (!/^[A-Za-z0-9_-]+$/.test(destination))
    throw new Error(
      "Use letters, numbers, underscore or hyphen for the destination key.",
    );
  const settings = { transport };
  if (transport === "tcp") {
    settings.host = await ask("Thermal printer LAN IP");
    settings.port = Number(
      await ask("Printer TCP port", { defaultValue: "9100" }),
    );
    if (
      !settings.host ||
      !Number.isInteger(settings.port) ||
      settings.port < 1 ||
      settings.port > 65535
    )
      throw new Error("Invalid printer IP or port.");
  }
  if (transport === "windows")
    settings.printerName = await ask("Exact Windows installed printer name");
  const envFile = path.join(__dirname, ".env"),
    cfgFile = path.join(__dirname, "config.json");
  if (fs.existsSync(envFile) || fs.existsSync(cfgFile)) {
    if ((await ask("Replace existing agent setup? Type REPLACE")) !== "REPLACE")
      throw new Error("Existing setup retained.");
  }
  fs.writeFileSync(
    envFile,
    `PRINTER_SERVER_URL=${server}\nPRINTER_TOKEN=${token}\n`,
    { mode: 0o600 },
  );
  fs.writeFileSync(
    cfgFile,
    JSON.stringify({ destinations: { [destination]: settings } }, null, 2),
  );
  console.log(
    "Saved. Set the same destination key in the owner’s printer mapping, then run npm run printer:start.",
  );
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
