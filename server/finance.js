const db = require("./db");
const { money, dateBounds } = require("./money");
const {
  z,
  id,
  text,
  key,
  parse,
  fail,
  audit,
  tx,
  openShift,
  requireShift,
  cashBalance,
} = require("./helpers");
async function shifts(user) {
  const q = db("shifts as s")
    .join("users as u", "u.id", "s.user_id")
    .select("s.*", "u.name as cashier_name")
    .orderBy("s.id", "desc")
    .limit(100);
  if (user.role !== "OWNER") q.where("s.user_id", user.id);
  const rows = await q;
  for (const s of rows) {
    s.current_expected = await cashBalance(db, s);
    const pay = await db("payments")
      .where({ shift_id: s.id })
      .select("method_id", "method_name")
      .sum({ collected: "amount" })
      .groupBy("method_id", "method_name");
    const ref = await db("refunds")
      .where({ shift_id: s.id })
      .select("method_id", "method_name")
      .sum({ refunded: "amount" })
      .groupBy("method_id", "method_name");
    const keys = [...new Set([...pay, ...ref].map((x) => x.method_id))];
    s.methods = keys.map((i) => ({
      method_id: i,
      method_name: (
        pay.find((x) => x.method_id === i) || ref.find((x) => x.method_id === i)
      ).method_name,
      collected: pay
        .filter((x) => x.method_id === i)
        .reduce((n, x) => n + Number(x.collected), 0),
      refunded: ref
        .filter((x) => x.method_id === i)
        .reduce((n, x) => n + Number(x.refunded), 0),
    }));
  }
  return rows;
}
async function startShift(user, input) {
  const b = parse(z.object({ opening_cash: z.string() }), input);
  return tx(async (trx) => {
    const [id] = await trx("shifts").insert({
      user_id: user.id,
      open_cashier: user.id,
      opening_cash: money(b.opening_cash),
    });
    await audit(trx, user, "shift.open", id, { opening_cash: b.opening_cash });
    return { id };
  });
}
async function closeShift(user, shiftId, input) {
  const b = parse(
    z.object({
      counted_cash: z.string(),
      note: z.string().max(500).default(""),
    }),
    input,
  );
  return tx(async (trx) => {
    const s = await requireShift(trx, shiftId);
    if (user.role !== "OWNER" && s.user_id !== user.id)
      fail("This shift belongs to another cashier.", 403);
    const expected = await cashBalance(trx, s),
      counted = money(b.counted_cash);
    await trx("shifts")
      .where({ id: shiftId })
      .update({
        open_cashier: null,
        closed_at: trx.fn.now(3),
        expected_cash: expected,
        counted_cash: counted,
        difference: counted - expected,
        note: b.note,
      });
    await audit(trx, user, "shift.close", shiftId, {
      expected,
      counted,
      difference: counted - expected,
    });
    return { expected, counted, difference: counted - expected };
  });
}
async function cashMove(user, input) {
  const b = parse(
    z.object({
      idempotency_key: key,
      shift_id: id,
      direction: z.enum(["in", "out"]),
      amount: z.string(),
      reason: text(500),
    }),
    input,
  );
  return tx(async (trx) => {
    const shift = await requireShift(trx, b.shift_id);
    const previous = await trx("cash_entries")
      .where({ source: `manual:${b.idempotency_key}` })
      .first();
    if (previous) return previous;
    const amount = money(b.amount);
    if (!amount) fail("Amount must be greater than zero.");
    const [eid] = await trx("cash_entries").insert({
      shift_id: shift.id,
      amount: b.direction === "in" ? amount : -amount,
      kind: "manual_" + b.direction,
      source: `manual:${b.idempotency_key}`,
      reason: b.reason,
      user_id: user.id,
    });
    await audit(trx, user, "cash.movement", eid, b);
    return { id: eid };
  });
}
async function expense(user, input) {
  const b = parse(
    z.object({
      idempotency_key: key,
      category: text(100),
      kind: z.enum(["operating", "food_purchase"]),
      amount: z.string(),
      description: text(500),
      payee: z.string().max(120).default(""),
      funding: z.enum(["drawer", "bank", "owner"]),
      method_id: id,
      shift_id: id.nullable().optional(),
      occurred_at: z.string(),
    }),
    input,
  );
  const occurred = new Date(b.occurred_at);
  if (
    Number.isNaN(occurred.getTime()) ||
    occurred.getTime() > Date.now() + 60000
  )
    fail("Choose a valid expense date and time, not in the future.");
  return tx(async (trx) => {
    const previous = await trx("expenses")
      .where({ idempotency_key: b.idempotency_key })
      .first();
    if (previous) return previous;
    const method = await trx("payment_methods")
      .where({ id: b.method_id, active: true })
      .first();
    if (!method) fail("Choose an active payment method.");
    let shift = null;
    if (b.funding === "drawer") {
      if (!method.is_cash) fail("Drawer expenses must use Cash.");
      shift = await requireShift(trx, b.shift_id);
      if (occurred < new Date(String(shift.created_at).replace(" ", "T") + "Z"))
        fail("A drawer expense cannot predate its shift.");
    }
    if (b.funding === "bank" && method.is_cash)
      fail("Choose a noncash method for bank-funded expenses.");
    const amount = money(b.amount);
    if (!amount) fail("Expense must be greater than zero.");
    const [eid] = await trx("expenses").insert({
      ...b,
      amount,
      shift_id: shift?.id || null,
      occurred_at: occurred,
      user_id: user.id,
    });
    if (shift)
      await trx("cash_entries").insert({
        shift_id: shift.id,
        amount: -amount,
        kind: "expense",
        source: `expense:${eid}`,
        reason: b.description,
        user_id: user.id,
      });
    await audit(trx, user, "expense.recorded", eid, { ...b, amount });
    return { id: eid };
  });
}
async function reverseExpense(user, expenseId, input) {
  const b = parse(
    z.object({ reason: text(500), shift_id: id.optional().nullable() }),
    input,
  );
  return tx(async (trx) => {
    const original = await trx("expenses")
      .where({ id: expenseId })
      .forUpdate()
      .first();
    if (!original || original.reversal_of) fail("Choose an original expense.");
    if (await trx("expenses").where({ reversal_of: expenseId }).first())
      fail("This expense is already reversed.", 409);
    let shift = null;
    if (original.funding === "drawer")
      shift = await requireShift(trx, b.shift_id || original.shift_id);
    const [eid] = await trx("expenses").insert({
      idempotency_key: require("crypto").randomUUID(),
      category: original.category,
      kind: original.kind,
      amount: -Number(original.amount),
      description: `Reversal #${expenseId}: ${b.reason}`,
      payee: original.payee,
      funding: original.funding,
      method_id: original.method_id,
      shift_id: shift?.id || null,
      user_id: user.id,
      reversal_of: expenseId,
      occurred_at: trx.fn.now(3),
    });
    if (shift)
      await trx("cash_entries").insert({
        shift_id: shift.id,
        amount: Number(original.amount),
        kind: "expense_reversal",
        source: `expense:${eid}`,
        reason: b.reason,
        user_id: user.id,
      });
    await audit(trx, user, "expense.reversed", expenseId, {
      reversal: eid,
      reason: b.reason,
    });
    return { id: eid };
  });
}
function filters(q, column, range, query = {}) {
  q.where(column, ">=", range[0]).where(column, "<", range[1]);
  return q;
}
async function report(query) {
  const range = dateBounds(query.from, query.to || query.from);
  if (range[1] - range[0] > 367 * 86400000)
    fail("Choose a date range of at most one year.");
  const orderQ = () => filters(db("orders"), "created_at", range);
  const paymentQ = () => {
    const q = filters(db("payments"), "created_at", range);
    if (query.cashier_id) q.where("cashier_id", Number(query.cashier_id));
    if (query.shift_id) q.where("shift_id", Number(query.shift_id));
    return q;
  };
  const refundQ = () => {
    const q = filters(db("refunds"), "created_at", range);
    if (query.cashier_id) q.where("user_id", Number(query.cashier_id));
    if (query.shift_id) q.where("shift_id", Number(query.shift_id));
    return q;
  };
  const expenseQ = () => filters(db("expenses"), "occurred_at", range);
  const [
    sales,
    refunds,
    expenses,
    payGroups,
    refGroups,
    methods,
    expenseCategories,
    byCashier,
    hourly,
  ] = await Promise.all([
    orderQ()
      .sum({
        gross: "gross",
        discount: "discount",
        net: "net",
        tax: "tax",
        total: "total",
      })
      .count({ orders: "id" })
      .first(),
    filters(db("refunds"), "created_at", range)
      .sum({ net: "net", tax: "tax", amount: "amount" })
      .first(),
    expenseQ().select("kind").sum({ amount: "amount" }).groupBy("kind"),
    paymentQ()
      .select("method_id")
      .sum({ amount: "amount" })
      .count({ count: "id" })
      .groupBy("method_id"),
    refundQ()
      .select("method_id")
      .sum({ amount: "amount" })
      .groupBy("method_id"),
    db("payment_methods"),
    expenseQ()
      .select("category", "kind")
      .sum({ amount: "amount" })
      .groupBy("category", "kind"),
    filters(
      db("orders as o").join("users as u", "u.id", "o.cashier_id"),
      "o.created_at",
      range,
    )
      .select("u.id", "u.name")
      .sum({ total: "o.total" })
      .count({ orders: "o.id" })
      .groupBy("u.id", "u.name"),
    orderQ()
      .select(db.raw("HOUR(DATE_ADD(created_at, INTERVAL 5 HOUR)) AS hour"))
      .sum({ total: "total" })
      .groupByRaw("HOUR(DATE_ADD(created_at, INTERVAL 5 HOUR))"),
  ]);
  const lineQ = filters(
    db("order_items as i").join("orders as o", "o.id", "i.order_id"),
    "o.created_at",
    range,
  );
  const lineGroups = await lineQ
    .select("i.item_id", "i.name", "i.stall_id", "i.stall_name")
    .sum({
      qty: "i.qty",
      gross: "i.gross",
      discount: "i.discount",
      net: "i.net",
      tax: "i.tax",
    })
    .select(
      db.raw(
        "SUM(CASE WHEN i.cost IS NULL THEN 0 ELSE i.cost * i.qty END) AS estimated_cost",
      ),
      db.raw(
        "SUM(CASE WHEN i.cost IS NULL THEN i.qty ELSE 0 END) AS missing_cost_qty",
      ),
    )
    .groupBy("i.item_id", "i.name", "i.stall_id", "i.stall_name");
  const refundGroups = await filters(
    db("refund_items as ri")
      .join("refunds as r", "r.id", "ri.refund_id")
      .join("order_items as i", "i.id", "ri.order_item_id"),
    "r.created_at",
    range,
  )
    .select("i.item_id", "i.name", "i.stall_id", "i.stall_name")
    .sum({
      refund_qty: "ri.qty",
      refund_net: "ri.net",
      refund_tax: "ri.tax",
      cost_reversed: "ri.cost_reversed",
    })
    .groupBy("i.item_id", "i.name", "i.stall_id", "i.stall_name");
  const grouped = new Map();
  for (const l of [...lineGroups, ...refundGroups]) {
    const key = [l.item_id, l.name, l.stall_id, l.stall_name].join("|");
    if (!grouped.has(key))
      grouped.set(key, {
        item_id: l.item_id,
        name: l.name,
        stall_id: l.stall_id,
        stall_name: l.stall_name,
        qty: 0,
        gross: 0,
        discount: 0,
        net: 0,
        tax: 0,
        estimated_cost: 0,
        missing_cost_qty: 0,
        refund_qty: 0,
        refund_net: 0,
        refund_tax: 0,
        cost_reversed: 0,
      });
    const g = grouped.get(key);
    for (const f of [
      "qty",
      "gross",
      "discount",
      "net",
      "tax",
      "estimated_cost",
      "missing_cost_qty",
      "refund_qty",
      "refund_net",
      "refund_tax",
      "cost_reversed",
    ])
      g[f] += Number(l[f] || 0);
  }
  const items = [...grouped.values()]
    .map((i) => ({
      ...i,
      net_sales: i.net - i.refund_net,
      cogs: i.estimated_cost - i.cost_reversed,
    }))
    .sort((a, b) => b.net_sales - a.net_sales);
  const stallMap = new Map();
  for (const i of items) {
    if (!stallMap.has(i.stall_id))
      stallMap.set(i.stall_id, {
        id: i.stall_id,
        name: i.stall_name,
        qty: 0,
        net_sales: 0,
        tax: 0,
      });
    const s = stallMap.get(i.stall_id);
    s.qty += i.qty - i.refund_qty;
    s.net_sales += i.net_sales;
    s.tax += i.tax - i.refund_tax;
  }
  const collections = methods
    .map((m) => ({
      id: m.id,
      name: m.name,
      is_cash: !!m.is_cash,
      active: !!m.active,
      gross: Number(payGroups.find((p) => p.method_id === m.id)?.amount || 0),
      refunds: Number(refGroups.find((p) => p.method_id === m.id)?.amount || 0),
      transactions: Number(
        payGroups.find((p) => p.method_id === m.id)?.count || 0,
      ),
    }))
    .map((m) => ({ ...m, net: m.gross - m.refunds }));
  const operating = Number(
      expenses.find((e) => e.kind === "operating")?.amount || 0,
    ),
    food = Number(
      expenses.find((e) => e.kind === "food_purchase")?.amount || 0,
    ),
    cogs = items.reduce((s, i) => s + i.cogs, 0),
    netSales = Number(sales.net || 0) - Number(refunds.net || 0);
  return {
    from: query.from,
    to: query.to || query.from,
    summary: {
      gross: Number(sales.gross || 0),
      discounts: Number(sales.discount || 0),
      refunds: Number(refunds.amount || 0),
      net_sales: netSales,
      tax: Number(sales.tax || 0) - Number(refunds.tax || 0),
      orders: Number(sales.orders || 0),
      average_order: Number(sales.orders)
        ? Math.round(Number(sales.total) / Number(sales.orders))
        : 0,
      operating_expenses: operating,
      food_purchases: food,
      total_expenses: operating + food,
      estimated_cogs: cogs,
      estimated_gross_profit: netSales - cogs,
      estimated_operating_profit: netSales - cogs - operating,
      missing_cost_qty: items.reduce((s, i) => s + i.missing_cost_qty, 0),
      sold_qty: items.reduce((s, i) => s + i.qty, 0),
    },
    collections,
    items,
    stalls: [...stallMap.values()],
    cashiers: byCashier,
    hourly,
    expenseCategories,
  };
}
async function ledger(query) {
  const range = dateBounds(query.from, query.to || query.from);
  const limit = 100,
    offset =
      Math.min(Math.max(Number(query.page) || 1, 1), 10000) * limit - limit;
  const p = filters(
    db("payments as p")
      .join("orders as o", "o.id", "p.order_id")
      .join("users as u", "u.id", "p.cashier_id"),
    "p.created_at",
    range,
  ).select(
    "p.id",
    "p.order_id",
    "o.order_number",
    "p.method_id",
    "p.method_name",
    "p.amount",
    "p.reference",
    "u.name as cashier_name",
    "p.shift_id",
    "p.created_at",
    db.raw("'collection' AS type"),
  );
  const r = filters(
    db("refunds as r")
      .join("orders as o", "o.id", "r.order_id")
      .join("users as u", "u.id", "r.user_id"),
    "r.created_at",
    range,
  ).select(
    "r.id",
    "r.order_id",
    "o.order_number",
    "r.method_id",
    "r.method_name",
    "r.amount",
    "r.reference",
    "u.name as cashier_name",
    "r.shift_id",
    "r.created_at",
    db.raw("'refund' AS type"),
  );
  if (query.method_id) {
    p.where("p.method_id", Number(query.method_id));
    r.where("r.method_id", Number(query.method_id));
  }
  if (query.cashier_id) {
    p.where("p.cashier_id", Number(query.cashier_id));
    r.where("r.user_id", Number(query.cashier_id));
  }
  if (query.shift_id) {
    p.where("p.shift_id", Number(query.shift_id));
    r.where("r.shift_id", Number(query.shift_id));
  }
  return db
    .from(p.unionAll([r]).as("entries"))
    .select("*")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(limit)
    .offset(offset);
}
module.exports = {
  shifts,
  startShift,
  closeShift,
  cashMove,
  expense,
  reverseExpense,
  report,
  ledger,
  filters,
};
