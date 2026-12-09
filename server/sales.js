const crypto = require("crypto");
const db = require("./db");
const { money, allocate, roundRatio, businessDate } = require("./money");
const {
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
  accessOrder,
} = require("./helpers");
const { queueOrder } = require("./printing");

async function orderDetail(orderId, user) {
  const order = await db("orders as o")
    .join("users as u", "u.id", "o.cashier_id")
    .join("terminals as t", "t.id", "o.terminal_id")
    .select("o.*", "u.name as cashier_name", "t.name as terminal_name")
    .where("o.id", orderId)
    .first();
  await accessOrder(user, order);
  const [items, payment, tickets, refunds, jobs, config] = await Promise.all([
    db("order_items").where({ order_id: orderId }),
    db("payments").where({ order_id: orderId }).first(),
    db("tickets").where({ order_id: orderId }),
    db("refunds").where({ order_id: orderId }),
    db("print_jobs")
      .where({ order_id: orderId })
      .select("id", "status", "receipt_type", "reprint", "error", "created_at"),
    settings(),
  ]);
  if (user.role !== "OWNER") items.forEach((i) => delete i.cost);
  return { ...order, items, payment, tickets, refunds, jobs, config };
}
const checkoutSchema = z.object({
  idempotency_key: key,
  terminal_id: id,
  items: z
    .array(
      z.object({
        id,
        qty: z.number().int().min(1).max(999),
        note: z.string().max(300).optional().default(""),
      }),
    )
    .min(1)
    .max(100),
  discount: z.string().default("0"),
  print_mode: z.enum(["browser", "agent"]).default("agent"),
  expected_total: z.number().int().nonnegative().optional(),
  payment_method_id: id,
  confirmed: z.boolean().default(false),
  tendered: z.string().optional(),
  reference: z.string().max(120).optional().default(""),
  payment_note: z.string().max(300).optional().default(""),
  note: z.string().max(500).optional().default(""),
});
async function checkout(user, input) {
  const b = parse(checkoutSchema, input);
  const requestHash = hash(JSON.stringify(b));
  if (new Set(b.items.map((x) => x.id)).size !== b.items.length)
    fail("Combine duplicate items before checkout.");
  const existing = await db("orders")
    .where({ idempotency_key: b.idempotency_key })
    .first();
  if (existing) {
    await accessOrder(user, existing);
    if (existing.request_hash !== requestHash)
      fail("This checkout key was already used for a different cart.", 409);
    return orderDetail(existing.id, user);
  }
  let result;
  try {
    result = await tx(async (trx) => {
      const shift = await openShift(trx, user.id);
      const previous = await trx("orders")
        .where({ idempotency_key: b.idempotency_key })
        .first();
      if (previous) {
        if (
          previous.cashier_id !== user.id ||
          previous.request_hash !== requestHash
        )
          fail("Checkout key conflict.", 409);
        return previous.id;
      }
      const terminal = await trx("terminals")
        .where({ id: b.terminal_id, active: true })
        .first();
      if (!terminal) fail("Choose an active counter.");
      const method = await trx("payment_methods")
        .where({ id: b.payment_method_id, active: true })
        .forUpdate()
        .first();
      if (!method) fail("Choose an active payment method.");
      if (!method.is_cash && !b.confirmed)
        fail("Confirm receipt of the noncash payment first.");
      const config = await settings(trx);
      const records = await trx("items")
        .whereIn(
          "id",
          b.items.map((i) => i.id),
        )
        .orderBy("id")
        .forUpdate();
      const stalls = await trx("stalls").where({ active: true });
      const lines = b.items.map((line) => {
        const item = records.find((r) => r.id === line.id);
        const stall = stalls.find((s) => s.id === item?.stall_id);
        if (!item || !item.active || !item.available || !stall)
          fail("An item or stall is no longer available.", 409);
        if (item.track_stock && item.stock < line.qty)
          fail(`${item.name}: only ${item.stock} available.`, 409);
        return {
          item_id: item.id,
          stall_id: item.stall_id,
          name: item.name,
          stall_name: stall.name,
          qty: line.qty,
          price: Number(item.price),
          cost: item.cost === null ? null : Number(item.cost),
          gross: Number(item.price) * line.qty,
          note: line.note,
        };
      });
      const gross = lines.reduce((s, l) => s + l.gross, 0);
      const discount = money(b.discount, "Discount");
      if (discount > gross) fail("Discount cannot exceed the order value.");
      if (
        user.role !== "OWNER" &&
        discount >
          roundRatio(
            BigInt(gross) *
              BigInt(money(config.cashier_discount_percent || "0")),
            10000,
          )
      )
        fail("This discount requires an owner account.", 403);
      const shares = allocate(
        discount,
        lines.map((l) => l.gross),
      );
      const taxBasisPoints = money(config.tax_percent || "0", "Tax percentage");
      lines.forEach((l, i) => {
        l.discount = shares[i];
        l.net = l.gross - l.discount;
        l.tax = roundRatio(BigInt(l.net) * BigInt(taxBasisPoints), 10000);
        l.total = l.net + l.tax;
      });
      const net = lines.reduce((s, l) => s + l.net, 0),
        tax = lines.reduce((s, l) => s + l.tax, 0),
        total = net + tax;
      if (total <= 0 || total > 10000000000)
        fail(
          "Order total must be greater than zero and at most PKR 100 million.",
        );
      if (b.expected_total !== undefined && b.expected_total !== total)
        fail(
          "Prices or tax settings changed. Review the refreshed total before collecting payment.",
          409,
        );
      const tendered = method.is_cash
        ? money(b.tendered || "0", "Cash received")
        : total;
      if (tendered < total) fail("Cash received is less than the order total.");
      const day = businessDate();
      await trx("daily_sequences")
        .insert({ business_date: day, last_number: 0 })
        .onConflict("business_date")
        .ignore();
      const sequence = await trx("daily_sequences")
        .where({ business_date: day })
        .forUpdate()
        .first();
      const number = sequence.last_number + 1;
      await trx("daily_sequences")
        .where({ business_date: day })
        .update({ last_number: number });
      const [orderId] = await trx("orders").insert({
        public_id: crypto.randomUUID(),
        idempotency_key: b.idempotency_key,
        request_hash: requestHash,
        business_date: day,
        token_number: number,
        order_number: `LGU-${day.replaceAll("-", "")}-${String(number).padStart(4, "0")}`,
        cashier_id: user.id,
        shift_id: shift.id,
        terminal_id: b.terminal_id,
        gross,
        discount,
        net,
        tax,
        total,
        note: b.note,
      });
      await trx("order_items").insert(
        lines.map((l) => ({ ...l, order_id: orderId })),
      );
      await trx("payments").insert({
        order_id: orderId,
        method_id: method.id,
        method_name: method.name,
        is_cash: !!method.is_cash,
        amount: total,
        tendered,
        change_given: tendered - total,
        reference: b.reference,
        note: b.payment_note,
        cashier_id: user.id,
        shift_id: shift.id,
        confirmation: method.is_cash ? "Cash received" : "Manually confirmed",
      });
      if (method.is_cash)
        await trx("cash_entries").insert({
          shift_id: shift.id,
          amount: total,
          kind: "sale",
          source: `order:${orderId}`,
          user_id: user.id,
        });
      await trx("tickets").insert(
        [...new Set(lines.map((l) => l.stall_id))].map((stall_id) => ({
          order_id: orderId,
          stall_id,
          reference: crypto.randomBytes(10).toString("hex").toUpperCase(),
        })),
      );
      for (const line of lines) {
        const item = records.find((x) => x.id === line.item_id);
        if (item.track_stock) {
          await trx("items")
            .where({ id: item.id })
            .decrement("stock", line.qty);
          await trx("stock_movements").insert({
            item_id: item.id,
            quantity: -line.qty,
            reason: `Sale ${orderId}`,
            user_id: user.id,
          });
        }
      }
      if (b.print_mode === "agent")
        await queueOrder(trx, orderId, false, "Initial sale");
      else await audit(trx, user, "receipt.browser_requested", orderId);
      await audit(trx, user, "order.paid", orderId, {
        total,
        method: method.name,
        discount,
      });
      return orderId;
    });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") {
      const found = await db("orders")
        .where({ idempotency_key: b.idempotency_key })
        .first();
      if (
        found &&
        found.cashier_id === user.id &&
        found.request_hash === requestHash
      )
        result = found.id;
      else throw e;
    } else throw e;
  }
  return orderDetail(result, user);
}
async function refund(user, orderId, input) {
  const b = parse(
    z.object({
      idempotency_key: key,
      method_id: id,
      reason: text(500),
      reference: z.string().max(120).default(""),
      items: z
        .array(
          z.object({
            id,
            qty: z.number().int().min(1).max(999),
            restock: z.boolean().default(false),
          }),
        )
        .min(1),
    }),
    input,
  );
  if (new Set(b.items.map((x) => x.id)).size !== b.items.length)
    fail("Duplicate refund lines.");
  return tx(async (trx) => {
    const shift = await trx("shifts")
      .where({ open_cashier: user.id })
      .forUpdate()
      .first();
    const order = await trx("orders")
      .where({ id: orderId })
      .forUpdate()
      .first();
    if (!order) fail("Order not found.", 404);
    const existing = await trx("refunds")
      .where({ idempotency_key: b.idempotency_key })
      .first();
    if (existing) {
      if (existing.order_id !== orderId) fail("Refund key conflict.", 409);
      return existing;
    }
    const method = await trx("payment_methods")
      .where({ id: b.method_id, active: true })
      .first();
    if (!method) fail("Choose an active refund method.");
    if (method.is_cash && !shift)
      fail("Open your own shift before issuing a cash refund.", 409);
    const payment = await trx("payments").where({ order_id: orderId }).first();
    const original = await trx("order_items")
      .where({ order_id: orderId })
      .orderBy("id")
      .forUpdate();
    let net = 0,
      tax = 0;
    const portions = b.items.map((x) => {
      const l = original.find((i) => i.id === x.id);
      if (!l || x.qty > l.qty - l.refunded_qty)
        fail("Refund quantity exceeds the remaining purchased quantity.");
      const next = l.refunded_qty + x.qty;
      const n =
          roundRatio(BigInt(l.net) * BigInt(next), l.qty) -
          Number(l.refund_net),
        t =
          roundRatio(BigInt(l.tax) * BigInt(next), l.qty) -
          Number(l.refund_tax);
      net += n;
      tax += t;
      return { ...x, line: l, net: n, tax: t };
    });
    if (net + tax > Number(order.total) - Number(order.refunded))
      fail("Refund exceeds the remaining payment.");
    const [rid] = await trx("refunds").insert({
      idempotency_key: b.idempotency_key,
      order_id: orderId,
      payment_id: payment.id,
      method_id: method.id,
      method_name: method.name,
      is_cash: !!method.is_cash,
      user_id: user.id,
      shift_id: shift?.id || null,
      amount: net + tax,
      net,
      tax,
      reason: b.reason,
      reference: b.reference,
    });
    for (const p of portions) {
      await trx("order_items")
        .where({ id: p.id })
        .update({
          refunded_qty: p.line.refunded_qty + p.qty,
          refund_net: Number(p.line.refund_net) + p.net,
          refund_tax: Number(p.line.refund_tax) + p.tax,
        });
      await trx("refund_items").insert({
        refund_id: rid,
        order_item_id: p.id,
        qty: p.qty,
        net: p.net,
        tax: p.tax,
        restocked: p.restock,
        cost_reversed:
          p.restock && p.line.cost !== null ? Number(p.line.cost) * p.qty : 0,
      });
      if (p.restock) {
        const item = await trx("items")
          .where({ id: p.line.item_id })
          .forUpdate()
          .first();
        if (item.track_stock) {
          await trx("items").where({ id: item.id }).increment("stock", p.qty);
          await trx("stock_movements").insert({
            item_id: item.id,
            quantity: p.qty,
            reason: `Refund ${rid}`,
            user_id: user.id,
          });
        }
      }
    }
    await trx("orders")
      .where({ id: orderId })
      .increment("refunded", net + tax);
    if (method.is_cash)
      await trx("cash_entries").insert({
        shift_id: shift.id,
        amount: -(net + tax),
        kind: "refund",
        source: `refund:${rid}`,
        reason: b.reason,
        user_id: user.id,
      });
    await audit(trx, user, "order.refund", orderId, {
      refund_id: rid,
      amount: net + tax,
      original_method: payment.method_name,
      refund_method: method.name,
      reason: b.reason,
    });
    return { id: rid, amount: net + tax };
  });
}
async function ticketDetail(user, reference) {
  const ticket = await db("tickets as t")
    .join("orders as o", "o.id", "t.order_id")
    .join("stalls as s", "s.id", "t.stall_id")
    .where("t.reference", reference.trim().toUpperCase())
    .select("t.*", "o.order_number", "o.created_at", "s.name as stall_name")
    .first();
  if (!ticket) fail("Collection slip not found.", 404);
  if (
    user.role === "STALL" &&
    !(await db("user_stalls")
      .where({ user_id: user.id, stall_id: ticket.stall_id })
      .first())
  )
    fail("This slip is for another stall.", 403);
  const items = await db("order_items").where({
    order_id: ticket.order_id,
    stall_id: ticket.stall_id,
  });
  return { ...ticket, items, mode: (await settings()).collection_mode };
}
async function collect(user, reference, input) {
  const b = parse(
    z.object({
      idempotency_key: key,
      item_id: id,
      qty: z.number().int().min(1).max(999),
    }),
    input,
  );
  const ticket = await ticketDetail(user, reference);
  if (ticket.mode !== "digital")
    fail("Digital collection is disabled. Retain or mark the paper slip.");
  return tx(async (trx) => {
    await trx("orders").where({ id: ticket.order_id }).forUpdate().first();
    const l = await trx("order_items")
      .where({
        id: b.item_id,
        order_id: ticket.order_id,
        stall_id: ticket.stall_id,
      })
      .forUpdate()
      .first();
    const prior = await trx("collections")
      .where({ idempotency_key: b.idempotency_key })
      .first();
    if (prior) {
      if (
        prior.ticket_id !== ticket.id ||
        prior.item_id !== b.item_id ||
        prior.qty !== b.qty
      )
        fail("Collection key conflict.", 409);
      return prior;
    }
    if (!l) fail("Item not found.", 404);
    if (b.qty > Math.max(0, l.qty - l.refunded_qty - l.collected_qty))
      fail("These quantities are already collected or refunded.", 409);
    await trx("order_items")
      .where({ id: l.id })
      .increment("collected_qty", b.qty);
    const [cid] = await trx("collections").insert({
      idempotency_key: b.idempotency_key,
      ticket_id: ticket.id,
      item_id: l.id,
      qty: b.qty,
      user_id: user.id,
    });
    await audit(trx, user, "ticket.collected", ticket.id, {
      item: l.id,
      qty: b.qty,
    });
    return { id: cid };
  });
}
async function correctPayment(user, orderId, input) {
  const b = parse(
    z.object({
      idempotency_key: key,
      method_id: id,
      reason: text(500),
      confirmed: z.literal(true),
    }),
    input,
  );
  const original = await db("orders").where({ id: orderId }).first();
  if (!original) fail("Order not found.", 404);
  return tx(async (trx) => {
    const shift = await trx("shifts")
      .where({ id: original.shift_id })
      .forUpdate()
      .first();
    if (!shift || shift.closed_at)
      fail(
        "The original shift is closed. Its payment records are locked; use an explained refund and a new sale if necessary.",
        409,
      );
    const order = await trx("orders")
      .where({ id: orderId })
      .forUpdate()
      .first();
    const existing = await trx("payment_corrections")
      .where({ idempotency_key: b.idempotency_key })
      .first();
    if (existing) return { id: existing.id };
    if (Number(order.refunded) > 0)
      fail("A payment with refunds cannot be reclassified.", 409);
    const payment = await trx("payments")
      .where({ order_id: orderId })
      .forUpdate()
      .first();
    const method = await trx("payment_methods")
      .where({ id: b.method_id, active: true })
      .first();
    if (!method) fail("Select an active payment method.");
    if (method.id === payment.method_id) fail("Choose a different method.");
    const [cid] = await trx("payment_corrections").insert({
      idempotency_key: b.idempotency_key,
      payment_id: payment.id,
      user_id: user.id,
      old_method_id: payment.method_id,
      old_method_name: payment.method_name,
      new_method_id: method.id,
      new_method_name: method.name,
      amount: payment.amount,
      reason: b.reason,
      original_details: JSON.stringify(payment),
    });
    const delta =
      (method.is_cash ? Number(payment.amount) : 0) -
      (payment.is_cash ? Number(payment.amount) : 0);
    if (delta)
      await trx("cash_entries").insert({
        shift_id: shift.id,
        amount: delta,
        kind: "payment_correction",
        source: `correction:${cid}`,
        reason: b.reason,
        user_id: user.id,
      });
    await trx("payments")
      .where({ id: payment.id })
      .update({
        method_id: method.id,
        method_name: method.name,
        is_cash: !!method.is_cash,
        tendered: payment.amount,
        change_given: 0,
        reference: "",
        confirmation: method.is_cash ? "Cash received" : "Manually confirmed",
      });
    await audit(trx, user, "payment.corrected", payment.id, {
      correction_id: cid,
      old_method: payment.method_name,
      new_method: method.name,
      amount: Number(payment.amount),
      reason: b.reason,
    });
    return { id: cid };
  });
}
module.exports = {
  checkout,
  orderDetail,
  refund,
  ticketDetail,
  collect,
  correctPayment,
};
