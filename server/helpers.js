const crypto = require("crypto");
const db = require("./db");
const { z } = require("zod");
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
const parse = (schema, data) => {
  const r = schema.safeParse(data);
  if (!r.success)
    fail(
      r.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; "),
    );
  return r.data;
};
const id = z.coerce.number().int().positive();
const text = (n = 100) => z.string().trim().min(1).max(n);
const key = z
  .string()
  .min(16)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/);
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const audit = (trx, user, action, target, details = {}) =>
  trx("audit_logs").insert({
    user_id: user?.id || null,
    action,
    target: String(target),
    details: JSON.stringify(details),
  });
async function settings(trx = db) {
  return Object.fromEntries(
    (await trx("settings")).map((s) => [s.key, s.value]),
  );
}
async function tx(fn) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.transaction(fn);
    } catch (e) {
      if (
        !["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(e.code) ||
        attempt === 2
      )
        throw e;
    }
  }
}
async function openShift(trx, userId) {
  const s = await trx("shifts")
    .where({ open_cashier: userId })
    .forUpdate()
    .first();
  if (!s) fail("Open a shift before this action.", 409);
  return s;
}
async function requireShift(trx, shiftId) {
  const s = await trx("shifts").where({ id: shiftId }).forUpdate().first();
  if (!s || s.closed_at) fail("Choose an open shift.", 409);
  return s;
}
async function accessOrder(user, order) {
  if (!order) fail("Order not found.", 404);
  if (user.role === "CASHIER" && order.cashier_id !== user.id)
    fail("This order belongs to another cashier.", 403);
  if (user.role === "STALL")
    fail("Use the collection page for your assigned stall.", 403);
}
const sum = (rows) => rows.reduce((a, r) => a + Number(r.amount), 0);
async function cashBalance(trx, shift) {
  const r = await trx("cash_entries")
    .where({ shift_id: shift.id })
    .sum({ total: "amount" })
    .first();
  return Number(shift.opening_cash) + Number(r.total || 0);
}
module.exports = {
  z,
  id,
  text,
  key,
  parse,
  fail,
  hash,
  audit,
  settings,
  tx,
  openShift,
  requireShift,
  accessOrder,
  sum,
  cashBalance,
};
