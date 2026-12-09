const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const db = require("./db");
const { money } = require("./money");
const {
  z,
  id,
  text,
  parse,
  fail,
  hash,
  audit,
  settings,
  tx,
} = require("./helpers");
const schemas = {
  stalls: z.object({ name: text(), active: z.boolean().default(true) }),
  categories: z.object({ name: text(), active: z.boolean().default(true) }),
  terminals: z.object({ name: text(), active: z.boolean().default(true) }),
  payment_methods: z.object({
    name: text(80),
    active: z.boolean().default(true),
  }),
  items: z.object({
    name: text(120),
    description: z.string().max(500).default(""),
    stall_id: id,
    category_id: id.nullable().optional(),
    price: z.string(),
    cost: z.string().nullable().default(null),
    active: z.boolean().default(true),
    available: z.boolean().default(true),
    track_stock: z.boolean().default(false),
    sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  }),
  printers: z.object({
    name: text(),
    agent_id: id,
    terminal_id: id,
    receipt_type: z.enum(["all", "customer", "stall"]),
    stall_id: id.nullable().optional(),
    destination: text().regex(/^[A-Za-z0-9_-]+$/),
    width: z.union([z.literal(58), z.literal(80)]),
    active: z.boolean().default(true),
  }),
};
async function save(user, resource, recordId, input) {
  if (!schemas[resource]) fail("Unknown resource.", 404);
  const b = parse(schemas[resource], input);
  if (resource === "items") {
    b.price = money(b.price, "Price");
    if (!b.price) fail("Price must be greater than zero.");
    b.cost =
      b.cost === null || b.cost === ""
        ? null
        : money(b.cost, "Estimated unit cost");
    b.category_id = b.category_id || null;
  }
  return tx(async (trx) => {
    const before = recordId
      ? await trx(resource).where({ id: recordId }).forUpdate().first()
      : null;
    if (recordId && !before) fail("Record not found.", 404);
    if (
      resource === "payment_methods" &&
      before?.is_cash &&
      (b.name !== "Cash" || !b.active)
    )
      fail("The Cash method must stay active and named Cash.");
    if (recordId) await trx(resource).where({ id: recordId }).update(b);
    else [recordId] = await trx(resource).insert(b);
    await audit(
      trx,
      user,
      `${resource}.${before ? "updated" : "created"}`,
      recordId,
      { before, after: b },
    );
    return { id: recordId };
  });
}
async function saveUser(actor, userId, input) {
  const b = parse(
    z.object({
      name: text(),
      username: text(80).regex(/^[a-zA-Z0-9_.-]+$/),
      role: z.enum(["OWNER", "CASHIER", "STALL"]),
      active: z.boolean().default(true),
      password: z.string().max(128).default(""),
      stall_ids: z.array(id).default([]),
    }),
    input,
  );
  if (!userId && b.password.length < 12)
    fail("New accounts require a password of at least 12 characters.");
  if (b.password && b.password.length < 12)
    fail("Use at least 12 characters for passwords.");
  return tx(async (trx) => {
    const owners = await trx("users")
      .where({ role: "OWNER", active: true })
      .orderBy("id")
      .forUpdate();
    const old = userId
      ? await trx("users").where({ id: userId }).forUpdate().first()
      : null;
    if (userId && !old) fail("User not found.", 404);
    if (userId === actor.id && (!b.active || b.role !== "OWNER"))
      fail("You cannot disable or demote your own account.");
    if (
      old?.role === "OWNER" &&
      owners.length <= 1 &&
      (!b.active || b.role !== "OWNER")
    )
      fail("Keep at least one active owner.");
    if (old && (await trx("shifts").where({ open_cashier: userId }).first())) {
      if (old.role !== b.role || !b.active)
        fail(
          "Close this employee’s shift before disabling or changing their role.",
        );
    }
    const data = {
      name: b.name,
      username: b.username.toLowerCase(),
      role: b.role,
      active: b.active,
    };
    if (b.password) data.password_hash = await bcrypt.hash(b.password, 12);
    if (old) data.session_version = old.session_version + 1;
    if (userId) await trx("users").where({ id: userId }).update(data);
    else [userId] = await trx("users").insert(data);
    await trx("user_stalls").where({ user_id: userId }).del();
    if (b.role === "STALL" && b.stall_ids.length)
      await trx("user_stalls").insert(
        [...new Set(b.stall_ids)].map((stall_id) => ({
          user_id: userId,
          stall_id,
        })),
      );
    await audit(trx, actor, "user.saved", userId, {
      name: b.name,
      username: b.username,
      role: b.role,
      active: b.active,
      stall_ids: b.stall_ids,
      password_changed: !!b.password,
    });
    return { id: userId };
  });
}
async function stock(user, itemId, input) {
  const b = parse(
    z.object({
      quantity: z.number().int().min(-100000).max(100000),
      reason: text(300),
    }),
    input,
  );
  if (!b.quantity) fail("Enter a nonzero adjustment.");
  return tx(async (trx) => {
    const item = await trx("items").where({ id: itemId }).forUpdate().first();
    if (!item) fail("Item not found.", 404);
    if (!item.track_stock) fail("Enable stock tracking first.");
    if (item.stock + b.quantity < 0) fail("Stock cannot fall below zero.");
    await trx("items").where({ id: itemId }).increment("stock", b.quantity);
    await trx("stock_movements").insert({
      item_id: itemId,
      quantity: b.quantity,
      reason: b.reason,
      user_id: user.id,
    });
    await audit(trx, user, "stock.adjusted", itemId, b);
    return { stock: item.stock + b.quantity };
  });
}
async function saveSettings(user, input) {
  const b = parse(
    z.object({
      business_name: text(120),
      receipt_footer: z.string().max(200),
      tax_percent: z.string(),
      cashier_discount_percent: z.string(),
      collection_mode: z.enum(["paper", "digital"]),
      print_customer: z.enum(["true", "false"]),
      print_stalls: z.enum(["true", "false"]),
      paper_width: z.enum(["58", "80"]),
    }),
    input,
  );
  if (money(b.tax_percent) > 10000 || money(b.cashier_discount_percent) > 10000)
    fail("Percentages must be between 0 and 100.");
  return tx(async (trx) => {
    const before = await settings(trx);
    for (const [key, value] of Object.entries(b))
      await trx("settings").insert({ key, value }).onConflict("key").merge();
    await audit(trx, user, "settings.updated", "business", {
      before,
      after: b,
    });
    return b;
  });
}
async function createAgent(user, input) {
  const b = parse(z.object({ name: text() }), input);
  const token = crypto.randomBytes(32).toString("hex");
  const [id] = await db("printer_agents").insert({
    name: b.name,
    token_hash: hash(token),
  });
  await audit(db, user, "printer.agent_paired", id, { name: b.name });
  return { id, token };
}
module.exports = { save, saveUser, stock, saveSettings, createAgent };
