const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  money,
  allocate,
  roundRatio,
  businessDate,
  dateBounds,
  csv,
} = require("../server/money");
const { receiptBytes, wrap } = require("../printer/receipt");
test("Monetary parsing rejects precision loss, negative and malformed inputs", () => {
  assert.equal(money("123.45"), 12345);
  assert.equal(money("0.01"), 1);
  for (const x of ["1.001", "-2", "abc", "1e4", "Infinity"])
    assert.throws(() => money(x));
});
test("Discount allocation preserves totals at rounding boundaries", () => {
  assert.deepEqual(allocate(1, [1, 1, 1]), [1, 0, 0]);
  for (let total = 0; total < 100; total++)
    assert.equal(
      allocate(total, [51, 49, 1]).reduce((a, b) => a + b, 0),
      total,
    );
  assert.equal(roundRatio(5, 2), 3);
});
test("Pakistan business date changes at 19:00 UTC", () => {
  assert.equal(businessDate(new Date("2026-09-10T18:59:59Z")), "2026-09-10");
  assert.equal(businessDate(new Date("2026-09-10T19:00:00Z")), "2026-09-11");
  assert.equal(
    dateBounds("2026-09-10", "2026-09-10")[0].toISOString(),
    "2026-09-09T19:00:00.000Z",
  );
  assert.throws(() => dateBounds("2026-02-30", "2026-03-01"));
});
test("Render configuration uses its public origin and verified MySQL TLS", () => {
  const keys = [
    "APP_ORIGIN",
    "RENDER_EXTERNAL_URL",
    "DB_SSL",
    "DB_HOST",
    "DB_PORT",
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD",
  ];
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  try {
    process.env.APP_ORIGIN = "";
    process.env.RENDER_EXTERNAL_URL = "https://lgu-canteen.onrender.com";
    process.env.DB_SSL = "true";
    process.env.DB_HOST = "mysql.example.com";
    process.env.DB_PORT = "3306";
    process.env.DB_NAME = "canteen";
    process.env.DB_USER = "app";
    process.env.DB_PASSWORD = "not-a-real-password";
    delete require.cache[require.resolve("../server/config")];
    const config = require("../server/config");
    assert.ok(config.origins.includes("https://lgu-canteen.onrender.com"));
    assert.deepEqual(config.db.connection.ssl, { rejectUnauthorized: true });
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    delete require.cache[require.resolve("../server/config")];
  }
});
test("CSV quotes cells and neutralizes formula injection", () => {
  const out = csv([
    { name: '=HYPERLINK("evil")', value: 1 },
    { name: " +SUM(A1)", value: 2 },
  ]);
  assert.match(out, /'=HYPERLINK/);
  assert.match(out, /' \+SUM/);
  assert.match(out, /""evil""/);
});
test("Thermal printer output contains initialization, test label, feed and cut", () => {
  const bytes = receiptBytes(
    { test: true, settings: { business_name: "LGU Canteen" } },
    58,
  );
  assert.equal(bytes[0], 27);
  assert.ok(bytes.includes(Buffer.from("PRINTER TEST")));
  assert.deepEqual([...bytes.subarray(-3)], [29, 86, 0]);
  assert.ok(wrap("A".repeat(80), 32).every((l) => l.length <= 32));
});
test("Network printer transport sends complete ESC/POS bytes to a simulated TCP printer", async () => {
  const net = require("net"),
    { tcpPrint } = require("../printer/agent");
  const expected = receiptBytes(
    { test: true, settings: { business_name: "LGU Canteen" } },
    80,
  );
  let captured = Buffer.alloc(0);
  const server = net.createServer((socket) => {
    socket.on("data", (b) => (captured = Buffer.concat([captured, b])));
    socket.on("end", () => socket.end());
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await tcpPrint(expected, {
      host: "127.0.0.1",
      port: server.address().port,
    });
    assert.deepEqual(captured, expected);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
