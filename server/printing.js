const crypto = require("crypto");
const db = require("./db");
const { settings, audit, fail, tx } = require("./helpers");
async function receiptPayload(trx, orderId, stallId, reprint) {
  const order = await trx("orders as o")
    .join("users as u", "u.id", "o.cashier_id")
    .where("o.id", orderId)
    .select("o.*", "u.name as cashier_name")
    .first();
  let items = await trx("order_items").where({ order_id: orderId });
  if (stallId) items = items.filter((i) => i.stall_id === stallId);
  const payment = await trx("payments").where({ order_id: orderId }).first();
  const ticket = stallId
    ? await trx("tickets")
        .where({ order_id: orderId, stall_id: stallId })
        .first()
    : null;
  return {
    order,
    items,
    payment,
    ticket,
    settings: await settings(trx),
    reprint,
  };
}
async function queueOrder(trx, orderId, reprint, reason) {
  const o = await trx("orders").where({ id: orderId }).first();
  const config = await settings(trx);
  const printers = await trx("printers as p")
    .join("printer_agents as a", "a.id", "p.agent_id")
    .where({
      "p.active": true,
      "a.active": true,
      "p.terminal_id": o.terminal_id,
    })
    .select("p.*");
  const tickets = await trx("tickets").where({ order_id: orderId });
  let count = 0;
  for (const p of printers) {
    const types = [];
    if (
      config.print_customer === "true" &&
      ["all", "customer"].includes(p.receipt_type)
    )
      types.push(null);
    if (
      config.print_stalls === "true" &&
      ["all", "stall"].includes(p.receipt_type)
    )
      types.push(
        ...tickets
          .filter((t) => !p.stall_id || t.stall_id === p.stall_id)
          .map((t) => t.stall_id),
      );
    for (const stallId of types) {
      await trx("print_jobs").insert({
        order_id: orderId,
        printer_id: p.id,
        agent_id: p.agent_id,
        receipt_type: stallId ? "stall" : "customer",
        stall_id: stallId,
        reprint,
        reason,
        payload: JSON.stringify(
          await receiptPayload(trx, orderId, stallId, reprint),
        ),
      });
      count++;
    }
  }
  return count;
}
async function claim(agent) {
  return tx(async (trx) => {
    await trx("printer_agents")
      .where({ id: agent.id })
      .update({ heartbeat_at: trx.fn.now(3) });
    await trx("print_jobs")
      .where({ agent_id: agent.id, status: "processing" })
      .where("claimed_at", "<", new Date(Date.now() - 120000))
      .update({
        status: "uncertain",
        error:
          "Agent acknowledgement timed out. Check paper output before reprinting.",
      });
    const job = await trx("print_jobs")
      .where({ agent_id: agent.id, status: "queued" })
      .orderBy("id")
      .forUpdate()
      .skipLocked()
      .first();
    if (!job) return null;
    const printer = await trx("printers")
      .where({ id: job.printer_id, active: true })
      .first();
    if (!printer) {
      await trx("print_jobs")
        .where({ id: job.id })
        .update({ status: "failed", error: "Printer disabled." });
      return null;
    }
    const lease = crypto.randomUUID();
    await trx("print_jobs")
      .where({ id: job.id })
      .update({ status: "processing", lease, claimed_at: trx.fn.now(3) });
    await trx("print_attempts").insert({
      job_id: job.id,
      status: "processing",
      detail: "Claimed by agent",
    });
    return {
      id: job.id,
      lease,
      destination: printer.destination,
      width: printer.width,
      payload: JSON.parse(job.payload),
    };
  });
}
async function ack(agent, jobId, { lease, status, error = "" }) {
  if (!["submitted", "failed", "uncertain"].includes(status))
    fail("Invalid print status.");
  return tx(async (trx) => {
    const j = await trx("print_jobs")
      .where({ id: jobId, agent_id: agent.id })
      .forUpdate()
      .first();
    if (!j || j.lease !== lease) fail("Print job lease does not match.", 409);
    if (j.status === "submitted") return { ok: true };
    if (!["processing", "uncertain"].includes(j.status))
      fail("Print job is no longer processing.", 409);
    await trx("print_jobs")
      .where({ id: j.id })
      .update({
        status,
        error: String(error).slice(0, 500),
        completed_at: trx.fn.now(3),
      });
    await trx("print_attempts").insert({
      job_id: j.id,
      status,
      detail: String(error).slice(0, 500),
    });
    return { ok: true };
  });
}
module.exports = { queueOrder, receiptPayload, claim, ack };
