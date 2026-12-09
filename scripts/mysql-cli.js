const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const config = require("../server/config");
function quote(value) {
  return (
    '"' +
    String(value ?? "")
      .replaceAll("\\", "\\\\")
      .replaceAll('"', '\\"')
      .replaceAll("\n", "\\n")
      .replaceAll("\r", "\\r") +
    '"'
  );
}
async function runMysql(binary, args, { input, output } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lgu-mysql-"));
  const file = path.join(dir, "client.cnf"),
    c = config.db.connection;
  fs.writeFileSync(
    file,
    `[client]\nhost=${quote(c.host)}\nport=${c.port}\nuser=${quote(c.user)}\npassword=${quote(c.password)}\n`,
    { mode: 0o600 },
  );
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(binary, [`--defaults-extra-file=${file}`, ...args], {
        shell: false,
        windowsHide: true,
        stdio: [input ? "pipe" : "ignore", output ? "pipe" : "ignore", "pipe"],
      });
      let stderr = "";
      child.stderr.on("data", (b) => (stderr += b.toString().slice(0, 2000)));
      if (input) {
        const stream = fs.createReadStream(input);
        stream.on("error", (e) => {
          child.kill();
          reject(e);
        });
        child.stdin.on("error", () => {});
        stream.pipe(child.stdin);
      }
      let outputFinished = !output,
        exited = false;
      const done = () => {
        if (exited && outputFinished) resolve();
      };
      if (output) {
        const stream = fs.createWriteStream(output, {
          flags: "wx",
          mode: 0o600,
        });
        stream.on("error", (e) => {
          child.kill();
          reject(e);
        });
        stream.on("finish", () => {
          outputFinished = true;
          done();
        });
        child.stdout.pipe(stream);
      }
      child.on("error", reject);
      child.on("exit", (code) => {
        if (code !== 0)
          reject(new Error(stderr || `MySQL utility exited with code ${code}`));
        else {
          exited = true;
          done();
        }
      });
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
module.exports = { runMysql };
