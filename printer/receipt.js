const { amount } = { amount: (v) => (Number(v) / 100).toFixed(2) };
function plain(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e\n]/g, "?");
}
function wrap(text, width) {
  const result = [];
  for (const line of plain(text).split("\n")) {
    let rest = line;
    while (rest.length > width) {
      let at = rest.lastIndexOf(" ", width);
      if (at < 1) at = width;
      result.push(rest.slice(0, at));
      rest = rest.slice(at).trimStart();
    }
    result.push(rest);
  }
  return result;
}
function receiptBytes(payload, width = 80) {
  const cols = width === 58 ? 32 : 48;
  const chunks = [];
  const command = (...bytes) => chunks.push(Buffer.from(bytes));
  const line = (s) =>
    chunks.push(Buffer.from(wrap(s, cols).join("\n") + "\n", "ascii"));
  const pair = (a, b) => {
    a = plain(a);
    b = plain(b);
    if (a.length + b.length + 1 > cols) {
      line(a);
      line(b.padStart(cols));
    } else line(a + " ".repeat(cols - a.length - b.length) + b);
  };
  command(0x1b, 0x40);
  command(0x1b, 0x61, 1);
  command(0x1b, 0x45, 1);
  line(payload.settings?.business_name || "LGU Canteen POS");
  command(0x1b, 0x45, 0);
  if (payload.test) {
    line("PRINTER TEST");
    line("Connection and receipt transport test");
    line("1234567890");
    line("PKR 100.00");
    line("Check wrapping, cut and paper width.");
    command(0x1b, 0x64, 4, 0x1d, 0x56, 0);
    return Buffer.concat(chunks);
  }
  const { order, items, payment, ticket, reprint } = payload;
  line(ticket ? "FOOD COLLECTION SLIP" : "CUSTOMER RECEIPT");
  if (reprint) {
    command(0x1b, 0x45, 1);
    line("REPRINT");
    command(0x1b, 0x45, 0);
  }
  if (ticket) line(items[0]?.stall_name || "Stall");
  command(0x1d, 0x21, 0x11);
  line(String(order.token_number).padStart(4, "0"));
  command(0x1d, 0x21, 0);
  line(order.order_number);
  const date = new Date(
    String(order.created_at).includes("T")
      ? order.created_at
      : String(order.created_at).replace(" ", "T") + "Z",
  );
  line(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Karachi",
      dateStyle: "short",
      timeStyle: "short",
    }).format(date),
  );
  line("Cashier: " + order.cashier_name);
  command(0x1b, 0x61, 0);
  line("-".repeat(cols));
  for (const i of items) {
    command(0x1b, 0x45, 1);
    line(`${i.qty} x ${i.name}`);
    command(0x1b, 0x45, 0);
    if (!ticket) pair(`${amount(i.price)} each`, amount(i.gross));
    if (i.note) line(i.note);
    if (Number(i.refunded_qty)) line("Refunded qty: " + i.refunded_qty);
    if (ticket && payload.settings.collection_mode === "digital")
      line(
        `Collected: ${i.collected_qty}; left: ${Math.max(0, i.qty - i.refunded_qty - i.collected_qty)}`,
      );
  }
  line("-".repeat(cols));
  if (!ticket) {
    pair("Subtotal", amount(order.gross));
    if (Number(order.discount)) pair("Discount", "-" + amount(order.discount));
    if (Number(order.tax)) pair("Tax", amount(order.tax));
    command(0x1b, 0x45, 1);
    pair("PAID TOTAL PKR", amount(order.total));
    command(0x1b, 0x45, 0);
    pair("Payment", payment.method_name);
    if (payment.is_cash) {
      pair("Received", amount(payment.tendered));
      pair("Change", amount(payment.change_given));
    }
    if (payment.reference) line("Ref: " + payment.reference);
    if (Number(order.refunded)) pair("Refunded", amount(order.refunded));
  } else {
    command(0x1b, 0x61, 1);
    const ref = Buffer.from(ticket.reference, "ascii");
    command(0x1d, 0x28, 0x6b, 4, 0, 49, 65, 50, 0);
    command(0x1d, 0x28, 0x6b, 3, 0, 49, 67, 5);
    command(0x1d, 0x28, 0x6b, 3, 0, 49, 69, 49);
    const len = ref.length + 3;
    command(0x1d, 0x28, 0x6b, len % 256, Math.floor(len / 256), 49, 80, 48);
    chunks.push(ref);
    command(0x1d, 0x28, 0x6b, 3, 0, 49, 81, 48);
    line("");
    line(ticket.reference);
    command(0x1b, 0x61, 0);
  }
  if (order.note) line("Note: " + order.note);
  command(0x1b, 0x61, 1);
  line("");
  line(payload.settings.receipt_footer || "Thank you.");
  if (ticket) line("A reprint is not a new entitlement.");
  else line("Customer receipt: retain stall slips.");
  command(0x1b, 0x64, 4, 0x1d, 0x56, 0);
  return Buffer.concat(chunks);
}
module.exports = { receiptBytes, wrap, plain };
