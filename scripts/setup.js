const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { ask } = require("./prompt");
(async () => {
  const major = Number(process.versions.node.split(".")[0]);
  if (![22, 24].includes(major))
    throw new Error("Use Node.js 22 or 24 LTS. Node 24 is the tested version.");
  const envPath = path.join(__dirname, "../.env");
  if (!fs.existsSync(envPath)) {
    fs.copyFileSync(path.join(__dirname, "../.env.example"), envPath);
    console.log(
      "Created .env. Enter your MySQL database name, username and password, then rerun npm run setup.",
    );
    return;
  }
  let env = fs.readFileSync(envPath, "utf8");
  require("dotenv").config({ path: envPath, quiet: true });
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    const secret = crypto.randomBytes(48).toString("hex");
    env = /^SESSION_SECRET=.*$/m.test(env)
      ? env.replace(/^SESSION_SECRET=.*$/m, "SESSION_SECRET=" + secret)
      : env + "\nSESSION_SECRET=" + secret + "\n";
    fs.writeFileSync(envPath, env, { mode: 0o600 });
    process.env.SESSION_SECRET = secret;
  }
  const db = require("../server/db");
  try {
    const [[version]] = await db.raw("SELECT VERSION() AS version");
    console.log("Connected to MySQL:", version.version);
    if (!/^8\./.test(version.version) || /mariadb/i.test(version.version))
      console.log(
        "Notice: MySQL 8.0/8.4 is recommended; other servers have not been validated.",
      );
    const [batch, files] = await db.migrate.latest();
    console.log(
      `${files.length} migration(s) applied. Existing records retained.`,
    );
    const count = await db("users")
      .where({ role: "OWNER", active: true })
      .count({ n: "id" })
      .first();
    if (Number(count.n) === 0) {
      console.log("Create the initial owner account.");
      const name = await ask("Owner name", { defaultValue: "Moin Ashfaq" }),
        username = (
          await ask("Owner username", { defaultValue: "owner" })
        ).toLowerCase();
      if (!/^[a-z0-9_.-]{1,80}$/.test(username))
        throw new Error(
          "Invalid username. Use letters, digits, dot, underscore or hyphen.",
        );
      const password = await ask(
        "Owner password, at least 12 characters (hidden)",
        { secret: true },
      );
      if (password.length < 12 || password.length > 128)
        throw new Error("Password must contain 12–128 characters.");
      const again = await ask("Confirm password (hidden)", { secret: true });
      if (password !== again)
        throw new Error("Passwords did not match. Rerun setup.");
      const [id] = await db("users").insert({
        name,
        username,
        password_hash: await bcrypt.hash(password, 12),
        role: "OWNER",
        active: true,
      });
      await db("audit_logs").insert({
        user_id: id,
        action: "user.initial_owner",
        target: String(id),
        details: JSON.stringify({ name, username }),
      });
      console.log("Owner created. No shared default password was used.");
    } else
      console.log(
        "An owner account already exists; setup will not overwrite it.",
      );
    console.log(
      "Ready. Run npm run dev and open http://localhost:" +
        (process.env.PORT || 3000),
    );
    console.log("For everyday use: npm run build, then npm start.");
  } finally {
    await db.destroy();
  }
})().catch((e) => {
  const messages = {
    ECONNREFUSED: "MySQL is not running or DB_HOST / DB_PORT is wrong.",
    ENOTFOUND:
      "DB_HOST is not a valid hostname. For local MySQL use 127.0.0.1.",
    ER_ACCESS_DENIED_ERROR: "MySQL rejected DB_USER or DB_PASSWORD.",
    ER_BAD_DB_ERROR: "Create the database named in DB_NAME first.",
  };
  console.error("Setup failed:", messages[e.code] || e.message);
  process.exit(1);
});
