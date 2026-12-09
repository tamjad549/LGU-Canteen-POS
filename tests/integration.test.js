require("dotenv").config({ path: ".env.test", override: true, quiet: true });
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const db = require("../server/db"),
  { createApp } = require("../server/app"),
  { day } = { day: require("../server/money").businessDate };
let app,
  owner,
  cashier,
  other,
  stall,
  ids = {},
  order,
  agentToken,
  printerId;
const key = () => crypto.randomUUID();
const send = (user, url, body, method = "post") =>
  user.agent[method]("/api" + url)
    .set("x-csrf-token", user.csrf)
    .send(body);
async function signin(username) {
  const agent = request.agent(app);
  const c = await agent.get("/api/auth/csrf");
  const r = await agent
    .post("/api/auth/login")
    .set("x-csrf-token", c.body.csrf)
    .send({ username, password: "TestOnlyPassword!2026" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { agent, csrf: r.body.csrf, user: r.body.user, cookie: r.headers['set-cookie'][0].split(';')[0] };
}
function sale(
  methodId,
  items = [
    { id: ids.samosa, qty: 2 },
    { id: ids.biryani, qty: 1 },
    { id: ids.tea, qty: 1 },
  ],
) {
  return {
    idempotency_key: key(),
    terminal_id: 1,
    items,
    discount: "0",
    payment_method_id: methodId,
    confirmed: true,
    tendered: "1000.00",
  };
}
before(async () => {
  if (
    process.env.ALLOW_TEST_RESET !== "YES" ||
    !String(process.env.DB_NAME).endsWith("_test") ||
    !["127.0.0.1", "localhost"].includes(process.env.DB_HOST)
  )
    throw new Error(
      "Integration tests require ALLOW_TEST_RESET=YES, a local DB_NAME ending _test, and disposable data.",
    );
  const connection = await db.client.acquireConnection();
  try {
    await db.raw("SET FOREIGN_KEY_CHECKS=0").connection(connection);
    const [tables] = await db.raw("SHOW TABLES").connection(connection);
    for (const row of tables)
      await db.schema.dropTable(Object.values(row)[0]).connection(connection);
    await db.raw("SET FOREIGN_KEY_CHECKS=1").connection(connection);
  } finally {
    await db.client.releaseConnection(connection);
  }
  await db.migrate.latest();
  const password_hash = await bcrypt.hash("TestOnlyPassword!2026", 10);
  for (const [username, role] of [
    ["owner", "OWNER"],
    ["cashier", "CASHIER"],
    ["other", "CASHIER"],
    ["stall", "STALL"],
  ])
    await db("users").insert({ name: username, username, password_hash, role });
  const [s1] = await db("stalls").insert({ name: "Samosa" }),
    [s2] = await db("stalls").insert({ name: "Biryani" }),
    [s3] = await db("stalls").insert({ name: "Tea" });
  ids.stall = s1;
  [ids.samosa] = await db("items").insert({
    name: "Samosa",
    stall_id: s1,
    price: 5000,
    cost: 2500,
    track_stock: true,
    stock: 100,
  });
  [ids.biryani] = await db("items").insert({
    name: "Biryani",
    stall_id: s2,
    price: 30000,
    cost: 18000,
    track_stock: true,
    stock: 100,
  });
  [ids.tea] = await db("items").insert({
    name: "Tea",
    stall_id: s3,
    price: 8000,
    cost: null,
  });
  await db("user_stalls").insert({ user_id: 4, stall_id: s1 });
  ids.cash = (await db("payment_methods").where({ name: "Cash" }).first()).id;
  ids.easy = (
    await db("payment_methods").where({ name: "Easypaisa" }).first()
  ).id;
  ids.jazz = (
    await db("payment_methods").where({ name: "JazzCash" }).first()
  ).id;
  ids.bank = (
    await db("payment_methods").where({ name: "Bank Transfer" }).first()
  ).id;
  app = createApp();
  owner = await signin("owner");
  cashier = await signin("cashier");
  other = await signin("other");
  stall = await signin("stall");
});
after(async () => {
  await db.destroy();
});
test("Cashier must open a shift; owner and each cashier open separate shifts", async () => {
  assert.equal((await send(cashier, "/orders", sale(ids.cash))).status, 409);
  for (const user of [owner, cashier, other]) {
    const r = await send(user, "/shifts", { opening_cash: "1000" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    user.shift = r.body.id;
  }
  assert.equal(
    (await send(cashier, "/shifts", { opening_cash: "0" })).status,
    409,
  );
});
test("Owner adds a named app; cashier cannot manage methods or reports", async () => {
  assert.equal(
    (
      await send(cashier, "/admin/payment_methods", {
        name: "SadaPay",
        active: true,
      })
    ).status,
    403,
  );
  const r = await send(owner, "/admin/payment_methods", {
    name: "SadaPay",
    active: true,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  ids.custom = r.body.id;
  assert.equal((await cashier.agent.get("/api/reports")).status, 403);
});
test("Owner pairs a printer agent and maps a thermal destination", async () => {
  const r = await send(owner, "/admin/agents", {
    name: "Integration simulator",
  });
  assert.equal(r.status, 200);
  agentToken = r.body.token;
  const p = await send(owner, "/admin/printers", {
    name: "Counter printer",
    agent_id: r.body.id,
    terminal_id: 1,
    receipt_type: "all",
    stall_id: null,
    destination: "test",
    width: 80,
    active: true,
  });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  printerId = p.body.id;
});
test("Multi-stall cash checkout records one sale, exact change, three slips and four print jobs", async () => {
  const r = await send(cashier, "/orders", sale(ids.cash));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  order = r.body;
  assert.equal(Number(order.total), 48000);
  assert.equal(Number(order.payment.change_given), 52000);
  assert.equal(order.tickets.length, 3);
  assert.equal(order.jobs.length, 4);
  assert.equal(order.items[0].cost, undefined);
  assert.equal(
    Number(
      (await db("shifts").where({ id: cashier.shift }).first()).opening_cash,
    ),
    100000,
  );
});
test("Duplicate checkout and lost-response retry create exactly one payment", async () => {
  const body = sale(ids.easy);
  const results = await Promise.all([
    send(cashier, "/orders", body),
    send(cashier, "/orders", body),
  ]);
  assert.equal(results[0].status, 201, JSON.stringify(results[0].body));
  assert.equal(results[1].status, 201, JSON.stringify(results[1].body));
  assert.equal(results[0].body.id, results[1].body.id);
  const count = await db("payments")
    .where({ order_id: results[0].body.id })
    .count({ n: "id" })
    .first();
  assert.equal(Number(count.n), 1);
  const found = await cashier.agent.get(
    "/api/orders/by-key/" + body.idempotency_key,
  );
  assert.equal(found.body.id, results[0].body.id);
  const modified = await send(cashier, "/orders", {
    ...body,
    items: [{ id: ids.tea, qty: 1 }],
  });
  assert.equal(modified.status, 409);
});
test("Digital methods require manual confirmation and record no cash change", async () => {
  const bad = sale(ids.jazz);
  bad.confirmed = false;
  assert.equal((await send(cashier, "/orders", bad)).status, 400);
  for (const method of [ids.jazz, ids.bank, ids.custom]) {
    const r = await send(
      cashier,
      "/orders",
      sale(method, [{ id: ids.tea, qty: 1 }]),
    );
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(Number(r.body.payment.change_given), 0);
    assert.equal(r.body.payment.confirmation, "Manually confirmed");
  }
});
test("Concurrent cashiers receive distinct daily order numbers", async () => {
  const [a, b] = await Promise.all([
    send(cashier, "/orders", sale(ids.cash, [{ id: ids.tea, qty: 1 }])),
    send(other, "/orders", sale(ids.bank, [{ id: ids.tea, qty: 1 }])),
  ]);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.notEqual(a.body.order_number, b.body.order_number);
});
test("Concurrent checkouts cannot oversell the last tracked item", async () => {
  const [last] = await db("items").insert({
    name: "Last plate",
    stall_id: ids.stall,
    price: 10000,
    cost: 5000,
    track_stock: true,
    stock: 1,
  });
  const responses = await Promise.all([
    send(cashier, "/orders", sale(ids.cash, [{ id: last, qty: 1 }])),
    send(other, "/orders", sale(ids.cash, [{ id: last, qty: 1 }])),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await db("items").where({ id: last }).first()).stock, 0);
});
test("Server rejects stale totals and unauthorized discounts", async () => {
  const b = sale(ids.cash);
  b.expected_total = 1;
  assert.equal((await send(cashier, "/orders", b)).status, 409);
  const discounted = sale(ids.cash);
  discounted.discount = "1";
  assert.equal((await send(cashier, "/orders", discounted)).status, 403);
});
test("Browser printing does not also queue automatic physical copies", async () => {
  const r = await send(cashier, "/orders", {
    ...sale(ids.bank, [{ id: ids.tea, qty: 1 }]),
    print_mode: "browser",
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.jobs.length, 0);
});
test("Owner payment correction creates an audit trail and updates only the correct drawer", async () => {
  const r = await send(
    cashier,
    "/orders",
    sale(ids.cash, [{ id: ids.tea, qty: 1 }]),
  );
  const balance = Number(
    (
      await db("cash_entries")
        .where({ shift_id: cashier.shift })
        .sum({ n: "amount" })
        .first()
    ).n,
  );
  const c = await send(owner, `/orders/${r.body.id}/correct-payment`, {
    idempotency_key: key(),
    method_id: ids.jazz,
    reason: "Cashier selected cash in error",
    confirmed: true,
  });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  const now = Number(
    (
      await db("cash_entries")
        .where({ shift_id: cashier.shift })
        .sum({ n: "amount" })
        .first()
    ).n,
  );
  assert.equal(now, balance - 8000);
  const saved = await db("payment_corrections")
    .where({ id: c.body.id })
    .first();
  assert.equal(saved.old_method_name, "Cash");
  assert.equal(saved.new_method_name, "JazzCash");
  assert.equal(
    (await db("payments").where({ order_id: r.body.id }).first()).method_name,
    "JazzCash",
  );
});
test("Cashier cannot access another cashier order; stall cannot access owner data", async () => {
  assert.equal((await other.agent.get("/api/orders/" + order.id)).status, 403);
  assert.equal((await stall.agent.get("/api/orders/" + order.id)).status, 403);
  assert.equal((await stall.agent.get("/api/admin/users")).status, 403);
});
test("Digital collection prevents duplicates and enforces assigned stalls", async () => {
  await db("settings")
    .where({ key: "collection_mode" })
    .update({ value: "digital" });
  const own = order.tickets.find((t) => t.stall_id === ids.stall),
    foreign = order.tickets.find((t) => t.stall_id !== ids.stall);
  assert.equal(
    (await stall.agent.get("/api/collection/" + foreign.reference)).status,
    403,
  );
  const line = order.items.find((i) => i.stall_id === ids.stall);
  const r = await send(stall, "/collection/" + own.reference, {
    idempotency_key: key(),
    item_id: line.id,
    qty: 1,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const responses = await Promise.all([
    send(stall, "/collection/" + own.reference, {
      idempotency_key: key(),
      item_id: line.id,
      qty: 1,
    }),
    send(stall, "/collection/" + own.reference, {
      idempotency_key: key(),
      item_id: line.id,
      qty: 1,
    }),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
});
test("Owner partial refund keeps original sale and records actual different method", async () => {
  const line = order.items.find((i) => i.item_id === ids.biryani);
  const r = await send(owner, `/orders/${order.id}/refund`, {
    idempotency_key: key(),
    method_id: ids.easy,
    reason: "Customer returned sealed plate",
    items: [{ id: line.id, qty: 1, restock: true }],
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(Number(r.body.amount), 30000);
  const refund = await db("refunds").where({ id: r.body.id }).first();
  assert.equal(refund.method_id, ids.easy);
  assert.equal(refund.payment_id, order.payment.id);
  assert.equal(
    Number((await db("orders").where({ id: order.id }).first()).total),
    48000,
  );
  const again = await send(owner, `/orders/${order.id}/refund`, {
    idempotency_key: key(),
    method_id: ids.easy,
    reason: "Duplicate quantity",
    items: [{ id: line.id, qty: 1 }],
  });
  assert.equal(again.status, 400);
});
test("Refunded items cannot be redeemed", async () => {
  const t = order.tickets.find(
    (t) =>
      t.stall_id ===
      order.items.find((i) => i.item_id === ids.biryani).stall_id,
  );
  const line = order.items.find((i) => i.item_id === ids.biryani);
  const r = await send(owner, "/collection/" + t.reference, {
    idempotency_key: key(),
    item_id: line.id,
    qty: 1,
  });
  assert.equal(r.status, 409);
});
test("Drawer and bank expenses affect the correct ledgers; reversal preserves history", async () => {
  const base = {
    idempotency_key: key(),
    category: "Cleaning",
    kind: "operating",
    amount: "50",
    description: "Cleaning supplies",
    payee: "Vendor",
    funding: "drawer",
    method_id: ids.cash,
    shift_id: owner.shift,
    occurred_at: new Date().toISOString(),
  };
  const before = await db("cash_entries")
    .where({ shift_id: owner.shift })
    .sum({ n: "amount" })
    .first();
  const cash = await send(owner, "/expenses", base);
  assert.equal(cash.status, 200, JSON.stringify(cash.body));
  const bank = await send(owner, "/expenses", {
    ...base,
    idempotency_key: key(),
    funding: "bank",
    method_id: ids.bank,
    shift_id: null,
  });
  assert.equal(bank.status, 200);
  const after = await db("cash_entries")
    .where({ shift_id: owner.shift })
    .sum({ n: "amount" })
    .first();
  assert.equal(Number(after.n) - Number(before.n || 0), -5000);
  const rev = await send(owner, `/expenses/${cash.body.id}/reverse`, {
    reason: "Supplies returned",
    shift_id: owner.shift,
  });
  assert.equal(rev.status, 200);
  assert.ok(await db("expenses").where({ id: cash.body.id }).first());
  assert.equal(
    (
      await send(owner, `/expenses/${cash.body.id}/reverse`, {
        reason: "again",
      })
    ).status,
    409,
  );
});
test("Printer failure preserves the sale and audited reprint creates no new order", async () => {
  const headers = { Authorization: "Bearer " + agentToken };
  const [a, b] = await Promise.all([
    request(app).post("/api/agent/claim").set(headers).send({}),
    request(app).post("/api/agent/claim").set(headers).send({}),
  ]);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.notEqual(a.body.job.id, b.body.job.id);
  const ack = await request(app)
    .post(`/api/agent/jobs/${a.body.job.id}/ack`)
    .set(headers)
    .send({
      lease: a.body.job.lease,
      status: "failed",
      error: "Simulated printer offline",
    });
  assert.equal(ack.status, 200);
  assert.ok(await db("orders").where({ id: order.id }).first());
  const count = Number((await db("orders").count({ n: "id" }).first()).n);
  const repr = await send(cashier, `/orders/${order.id}/reprint`, {
    reason: "Printer disconnected",
    mode: "agent",
  });
  assert.equal(repr.status, 200);
  assert.equal(repr.body.queued, 4);
  assert.equal(
    Number((await db("orders").count({ n: "id" }).first()).n),
    count,
  );
  assert.ok(
    await db("audit_logs")
      .where({ action: "order.reprinted", target: String(order.id) })
      .first(),
  );
});
test("Reports, stall/item allocation and payment totals reconcile", async () => {
  const r = await owner.agent.get(
    "/api/reports?from=" + day() + "&to=" + day(),
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const s = r.body.summary;
  const collected = r.body.collections.reduce((a, m) => a + m.net, 0);
  assert.equal(collected, s.net_sales + s.tax);
  assert.equal(
    r.body.items.reduce((a, i) => a + i.net_sales, 0),
    s.net_sales,
  );
  assert.equal(
    r.body.stalls.reduce((a, i) => a + i.net_sales, 0),
    s.net_sales,
  );
  assert.ok(s.missing_cost_qty > 0);
  assert.equal(
    s.estimated_operating_profit,
    s.net_sales - s.estimated_cogs - s.operating_expenses,
  );
  const ledger = await owner.agent.get(
    "/api/payment-ledger?from=" + day() + "&to=" + day(),
  );
  assert.equal(ledger.status, 200, JSON.stringify(ledger.body));
  assert.equal(
    ledger.body.reduce(
      (a, p) => a + (p.type === "refund" ? -1 : 1) * Number(p.amount),
      0,
    ),
    collected,
  );
  const csv = await owner.agent.get(
    "/api/export/payments?from=" + day() + "&to=" + day(),
  );
  assert.equal(csv.status, 200);
  assert.match(csv.text, /Easypaisa/);
});
test("Menu and method edits preserve transaction names and prices", async () => {
  const previous = await db("payments")
    .where({ method_id: ids.custom })
    .first();
  const r = await send(
    owner,
    "/admin/payment_methods/" + ids.custom,
    { name: "SadaPay Business", active: false },
    "put",
  );
  assert.equal(r.status, 200);
  assert.equal(
    (await db("payments").where({ id: previous.id }).first()).method_name,
    "SadaPay",
  );
  await db("items")
    .where({ id: ids.samosa })
    .update({ name: "Renamed samosa", price: 9999 });
  const historical = await db("order_items")
    .where({ order_id: order.id, item_id: ids.samosa })
    .first();
  assert.equal(historical.name, "Samosa");
  assert.equal(Number(historical.price), 5000);
});
test("CSRF rejection, logout invalidation and disabled-account access", async () => {
  assert.equal(
    (await owner.agent.post("/api/shifts").send({ opening_cash: "0" })).status,
    403,
  );
  assert.equal((await send(other, "/auth/logout", {})).status, 200);
  assert.equal((await other.agent.get("/api/bootstrap")).status, 401);
  await db("users").where({ id: stall.user.id }).update({ active: false });
  assert.equal((await stall.agent.get("/api/bootstrap")).status, 401);
});
test("Closing shift records exact expected cash; closed shift rejects new sales until reopened", async () => {
  const s = (await cashier.agent.get("/api/shifts")).body.find(
    (s) => s.id === cashier.shift,
  );
  const r = await send(cashier, `/shifts/${cashier.shift}/close`, {
    counted_cash: (s.current_expected / 100).toFixed(2),
    note: "Integration close",
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.difference, 0);
  assert.equal((await send(cashier, "/orders", sale(ids.cash))).status, 409);
});
test("Fresh application instance reads persisted sales and existing MySQL sessions", async () => {
  const fresh = createApp();
  const r = await request(fresh).get("/api/health");
  assert.equal(r.status, 200);
  const count = Number((await db("orders").count({ n: "id" }).first()).n);
  assert.ok(count >= 8);
  const found = await request(fresh).get("/api/orders/" + order.id).set('Cookie', owner.cookie);
  assert.equal(found.status, 200);
  assert.equal(found.body.order_number, order.order_number);
});
