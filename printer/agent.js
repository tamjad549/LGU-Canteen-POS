const fs = require("fs");
const path = require("path");
const net = require("net");
const { spawn } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const { receiptBytes } = require("./receipt");
const stateDir = path.join(__dirname, "state");
fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
const server = (process.env.PRINTER_SERVER_URL || "").replace(/\/$/, "");
const token = process.env.PRINTER_TOKEN;
function save(file, data) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(tmp, file);
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(url, body) {
  const res = await fetch(server + "/api/agent" + url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Printer API error");
  return data;
}
async function tcpPrint(bytes, destination) {
  return new Promise((resolve, reject) => {
    let started = false;
    const socket = net.createConnection({
      host: destination.host,
      port: Number(destination.port || 9100),
    });
    socket.setTimeout(10000);
    socket.once("connect", () => {
      started = true;
      socket.end(bytes);
    });
    socket.once("timeout", () =>
      socket.destroy(new Error("Printer timed out.")),
    );
    socket.once("error", (e) => {
      e.uncertain = started;
      reject(e);
    });
    socket.once("close", (hadError) => {
      if (!hadError) resolve();
    });
  });
}
async function windowsPrint(bytes, destination, file) {
  if (process.platform !== "win32")
    throw new Error("Windows spooler transport requires Windows.");
  const raw = file + ".bin";
  fs.writeFileSync(raw, bytes, { mode: 0o600 });
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-File",
          path.join(__dirname, "raw-print.ps1"),
          "-PrinterName",
          destination.printerName,
          "-FilePath",
          raw,
        ],
        { windowsHide: true, shell: false },
      );
      let error = "";
      const timeout = setTimeout(() => {
        error = "Windows spooler timed out. Check paper output before reprinting.";
        child.kill();
      }, 15000);
      child.stderr.on("data", (b) => (error += b.toString().slice(0, 500)));
      child.once("error", (error) => { clearTimeout(timeout); reject(error); });
      child.once("exit", (code) => {
        clearTimeout(timeout);
        return code === 0
          ? resolve()
          : reject(
              Object.assign(
                new Error(error || "Windows spooler rejected the job."),
                { uncertain: true },
              ),
            );
      });
    });
  } finally {
    fs.rmSync(raw, { force: true });
  }
}
async function acknowledge(record, file) {
  await request(`/jobs/${record.id}/ack`, {
    lease: record.lease,
    status: record.status,
    error: record.error || "",
  });
  record.acked = true;
  save(file, record);
}
async function main() {
  const url = new URL(server);
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Use an HTTP or HTTPS application URL.");
  if (
    url.protocol === "http:" &&
    !/^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
      url.hostname,
    )
  )
    throw new Error("Public application connections require HTTPS.");
  if (!/^[a-f0-9]{64}$/.test(token || ""))
    throw new Error("Run npm run printer:setup with a valid pairing token.");
  const config = JSON.parse(
    fs.readFileSync(path.join(__dirname, "config.json"), "utf8"),
  );
  const lock = path.join(stateDir, "agent.lock");
  if (fs.existsSync(lock)) {
    const pid = Number(fs.readFileSync(lock, "utf8"));
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch {}
    if (alive) throw new Error("Another printer agent is already running.");
    fs.rmSync(lock);
  }
  fs.writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  let stop = false;
  process.on("SIGINT", () => {
    stop = true;
  });
  process.on("SIGTERM", () => {
    stop = true;
  });
  process.on("exit", () => {
    try {
      fs.unlinkSync(lock);
    } catch {}
  });
  console.log(
    "Printer agent connected to configured application. Press Ctrl+C to stop.",
  );
  let failures = 0;
  while (!stop) {
    try {
      for (const name of fs
        .readdirSync(stateDir)
        .filter((n) => /^job-\d+\.json$/.test(n))) {
        const file = path.join(stateDir, name);
        const record = JSON.parse(fs.readFileSync(file));
        if (!record.acked) {
          if (record.status === "started") {
            record.status = "uncertain";
            record.error =
              "Agent restarted during print. Check physical output before reprinting.";
            save(file, record);
          }
          try {
            await acknowledge(record, file);
          } catch (e) {
            console.error("Pending acknowledgement:", e.message);
          }
        }
      }
      const { job } = await request("/claim", {});
      failures = 0;
      if (!job) {
        await delay(2000);
        continue;
      }
      const file = path.join(stateDir, `job-${job.id}.json`);
      if (fs.existsSync(file)) {
        const prior = JSON.parse(fs.readFileSync(file));
        prior.lease = job.lease;
        if (prior.status === "started") prior.status = "uncertain";
        await acknowledge(prior, file);
        continue;
      }
      const record = {
        id: job.id,
        lease: job.lease,
        status: "started",
        acked: false,
      };
      save(file, record);
      try {
        const destination = config.destinations[job.destination];
        if (!destination)
          throw new Error("Destination key is not configured locally.");
        const bytes = receiptBytes(job.payload, job.width);
        if (destination.transport === "tcp") await tcpPrint(bytes, destination);
        else if (destination.transport === "windows")
          await windowsPrint(bytes, destination, file);
        else if (destination.transport === "simulate") {
          fs.writeFileSync(file + ".escpos", bytes);
          record.error =
            "SIMULATED transport. No physical print was attempted.";
        } else throw new Error("Unsupported printer transport.");
        record.status = "submitted";
      } catch (e) {
        record.status = e.uncertain ? "uncertain" : "failed";
        record.error = e.message.slice(0, 500);
      }
      save(file, record);
      await acknowledge(record, file);
      console.log(
        `Job ${job.id}: ${record.status}${record.error ? " - " + record.error : ""}`,
      );
    } catch (e) {
      failures++;
      console.error("Printer connection:", e.message);
      await delay(Math.min(30000, 2000 * failures));
    }
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
module.exports = { tcpPrint, receiptBytes };
