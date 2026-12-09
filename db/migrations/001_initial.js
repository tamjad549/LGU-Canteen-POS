exports.up = async function (k) {
  const id = (t) => t.increments("id");
  const time = (t) =>
    t
      .timestamp("created_at", { precision: 3 })
      .notNullable()
      .defaultTo(k.fn.now(3));
  await k.schema.createTable("users", (t) => {
    id(t);
    t.string("name", 100).notNullable();
    t.string("username", 80).notNullable().unique();
    t.string("password_hash").notNullable();
    t.enu("role", ["OWNER", "CASHIER", "STALL"]).notNullable();
    t.boolean("active").notNullable().defaultTo(true);
    t.integer("session_version").notNullable().defaultTo(1);
    time(t);
  });
  await k.schema.createTable("stalls", (t) => {
    id(t);
    t.string("name", 100).notNullable().unique();
    t.boolean("active").notNullable().defaultTo(true);
    time(t);
  });
  await k.schema.createTable("user_stalls", (t) => {
    t.integer("user_id").unsigned().references("users.id");
    t.integer("stall_id").unsigned().references("stalls.id");
    t.primary(["user_id", "stall_id"]);
  });
  await k.schema.createTable("categories", (t) => {
    id(t);
    t.string("name", 100).notNullable().unique();
    t.boolean("active").notNullable().defaultTo(true);
  });
  await k.schema.createTable("items", (t) => {
    id(t);
    t.string("name", 120).notNullable();
    t.string("description", 500);
    t.integer("stall_id").unsigned().notNullable().references("stalls.id");
    t.integer("category_id").unsigned().nullable().references("categories.id");
    t.bigInteger("price").notNullable();
    t.bigInteger("cost");
    t.boolean("active").notNullable().defaultTo(true);
    t.boolean("available").notNullable().defaultTo(true);
    t.boolean("track_stock").notNullable().defaultTo(false);
    t.integer("stock").notNullable().defaultTo(0);
    t.integer("sort_order").notNullable().defaultTo(0);
    time(t);
  });
  await k.schema.createTable("payment_methods", (t) => {
    id(t);
    t.string("name", 80).notNullable().unique();
    t.boolean("is_cash").notNullable().defaultTo(false);
    t.boolean("active").notNullable().defaultTo(true);
    time(t);
  });
  await k.schema.createTable("settings", (t) => {
    t.string("key", 80).primary();
    t.text("value").notNullable();
  });
  await k.schema.createTable("terminals", (t) => {
    id(t);
    t.string("name", 100).notNullable().unique();
    t.boolean("active").notNullable().defaultTo(true);
  });
  await k.schema.createTable("shifts", (t) => {
    id(t);
    t.integer("user_id").unsigned().notNullable().references("users.id");
    t.integer("open_cashier")
      .unsigned()
      .nullable()
      .unique()
      .references("users.id");
    t.bigInteger("opening_cash").notNullable();
    t.bigInteger("expected_cash");
    t.bigInteger("counted_cash");
    t.bigInteger("difference");
    t.text("note");
    t.timestamp("closed_at", { precision: 3 });
    time(t);
    t.index(["user_id", "created_at"]);
  });
  await k.schema.createTable("daily_sequences", (t) => {
    t.string("business_date", 10).primary();
    t.integer("last_number").notNullable();
  });
  await k.schema.createTable("orders", (t) => {
    id(t);
    t.string("public_id", 36).notNullable().unique();
    t.string("idempotency_key", 80).notNullable().unique();
    t.string("request_hash", 64).notNullable();
    t.string("business_date", 10).notNullable();
    t.integer("token_number").notNullable();
    t.string("order_number", 40).notNullable().unique();
    t.integer("cashier_id").unsigned().notNullable().references("users.id");
    t.integer("shift_id").unsigned().notNullable().references("shifts.id");
    t.integer("terminal_id")
      .unsigned()
      .notNullable()
      .references("terminals.id");
    t.bigInteger("gross").notNullable();
    t.bigInteger("discount").notNullable();
    t.bigInteger("net").notNullable();
    t.bigInteger("tax").notNullable();
    t.bigInteger("total").notNullable();
    t.bigInteger("refunded").notNullable().defaultTo(0);
    t.string("note", 500);
    time(t);
    t.unique(["business_date", "token_number"]);
    t.index("created_at");
  });
  await k.schema.createTable("order_items", (t) => {
    id(t);
    t.integer("order_id").unsigned().notNullable().references("orders.id");
    t.integer("item_id").unsigned().notNullable().references("items.id");
    t.integer("stall_id").unsigned().notNullable().references("stalls.id");
    t.string("name", 120).notNullable();
    t.string("stall_name", 100).notNullable();
    t.integer("qty").notNullable();
    t.integer("refunded_qty").notNullable().defaultTo(0);
    t.integer("collected_qty").notNullable().defaultTo(0);
    t.bigInteger("price").notNullable();
    t.bigInteger("cost");
    t.bigInteger("gross").notNullable();
    t.bigInteger("discount").notNullable();
    t.bigInteger("net").notNullable();
    t.bigInteger("tax").notNullable();
    t.bigInteger("total").notNullable();
    t.bigInteger("refund_net").notNullable().defaultTo(0);
    t.bigInteger("refund_tax").notNullable().defaultTo(0);
    t.string("note", 300);
  });
  await k.schema.createTable("payments", (t) => {
    id(t);
    t.integer("order_id")
      .unsigned()
      .notNullable()
      .unique()
      .references("orders.id");
    t.integer("method_id")
      .unsigned()
      .notNullable()
      .references("payment_methods.id");
    t.string("method_name", 80).notNullable();
    t.boolean("is_cash").notNullable();
    t.bigInteger("amount").notNullable();
    t.bigInteger("tendered").notNullable();
    t.bigInteger("change_given").notNullable();
    t.string("reference", 120);
    t.string("note", 300);
    t.integer("cashier_id").unsigned().notNullable().references("users.id");
    t.integer("shift_id").unsigned().notNullable().references("shifts.id");
    t.string("confirmation", 40).notNullable();
    time(t);
    t.index("created_at");
  });
  await k.schema.createTable("tickets", (t) => {
    id(t);
    t.string("reference", 32).notNullable().unique();
    t.integer("order_id").unsigned().notNullable().references("orders.id");
    t.integer("stall_id").unsigned().notNullable().references("stalls.id");
    t.unique(["order_id", "stall_id"]);
  });
  await k.schema.createTable("collections", (t) => {
    id(t);
    t.string("idempotency_key", 80).notNullable().unique();
    t.integer("ticket_id").unsigned().notNullable().references("tickets.id");
    t.integer("item_id").unsigned().notNullable().references("order_items.id");
    t.integer("qty").notNullable();
    t.integer("user_id").unsigned().notNullable().references("users.id");
    time(t);
  });
  await k.schema.createTable("refunds", (t) => {
    id(t);
    t.string("idempotency_key", 80).notNullable().unique();
    t.integer("order_id").unsigned().notNullable().references("orders.id");
    t.integer("payment_id").unsigned().notNullable().references("payments.id");
    t.integer("method_id")
      .unsigned()
      .notNullable()
      .references("payment_methods.id");
    t.string("method_name", 80).notNullable();
    t.boolean("is_cash").notNullable();
    t.integer("user_id").unsigned().notNullable().references("users.id");
    t.integer("shift_id").unsigned().nullable().references("shifts.id");
    t.bigInteger("amount").notNullable();
    t.bigInteger("net").notNullable();
    t.bigInteger("tax").notNullable();
    t.string("reason", 500).notNullable();
    t.string("reference", 120);
    time(t);
    t.index("created_at");
  });
  await k.schema.createTable("refund_items", (t) => {
    id(t);
    t.integer("refund_id").unsigned().notNullable().references("refunds.id");
    t.integer("order_item_id")
      .unsigned()
      .notNullable()
      .references("order_items.id");
    t.integer("qty").notNullable();
    t.bigInteger("net").notNullable();
    t.bigInteger("tax").notNullable();
    t.bigInteger("cost_reversed").notNullable().defaultTo(0);
    t.boolean("restocked").notNullable().defaultTo(false);
  });
  await k.schema.createTable("expenses", (t) => {
    id(t);
    t.string("idempotency_key", 80).notNullable().unique();
    t.string("category", 100).notNullable();
    t.enu("kind", ["operating", "food_purchase"]).notNullable();
    t.bigInteger("amount").notNullable();
    t.string("description", 500).notNullable();
    t.string("payee", 120);
    t.string("funding", 20).notNullable();
    t.integer("method_id")
      .unsigned()
      .notNullable()
      .references("payment_methods.id");
    t.integer("shift_id").unsigned().nullable().references("shifts.id");
    t.integer("user_id").unsigned().notNullable().references("users.id");
    t.integer("reversal_of")
      .unsigned()
      .nullable()
      .unique()
      .references("expenses.id");
    t.timestamp("occurred_at", { precision: 3 }).notNullable();
    time(t);
    t.index("occurred_at");
  });
  await k.schema.createTable("cash_entries", (t) => {
    id(t);
    t.integer("shift_id").unsigned().notNullable().references("shifts.id");
    t.bigInteger("amount").notNullable();
    t.string("kind", 30).notNullable();
    t.string("source", 80).notNullable().unique();
    t.string("reason", 500);
    t.integer("user_id").unsigned().notNullable().references("users.id");
    time(t);
  });
  await k.schema.createTable("stock_movements", (t) => {
    id(t);
    t.integer("item_id").unsigned().notNullable().references("items.id");
    t.integer("quantity").notNullable();
    t.string("reason", 300).notNullable();
    t.integer("user_id").unsigned().notNullable().references("users.id");
    time(t);
  });
  await k.schema.createTable("audit_logs", (t) => {
    id(t);
    t.integer("user_id").unsigned().nullable().references("users.id");
    t.string("action", 80).notNullable();
    t.string("target", 100);
    t.text("details");
    time(t);
    t.index("created_at");
  });
  await k.schema.createTable("printer_agents", (t) => {
    id(t);
    t.string("name", 100).notNullable();
    t.string("token_hash", 64).notNullable().unique();
    t.boolean("active").notNullable().defaultTo(true);
    t.timestamp("heartbeat_at", { precision: 3 });
    time(t);
  });
  await k.schema.createTable("printers", (t) => {
    id(t);
    t.string("name", 100).notNullable();
    t.integer("agent_id")
      .unsigned()
      .notNullable()
      .references("printer_agents.id");
    t.integer("terminal_id")
      .unsigned()
      .notNullable()
      .references("terminals.id");
    t.enu("receipt_type", ["all", "customer", "stall"])
      .notNullable()
      .defaultTo("all");
    t.integer("stall_id").unsigned().nullable().references("stalls.id");
    t.string("destination", 100).notNullable();
    t.integer("width").notNullable().defaultTo(80);
    t.boolean("active").notNullable().defaultTo(true);
  });
  await k.schema.createTable("print_jobs", (t) => {
    id(t);
    t.integer("order_id").unsigned().nullable().references("orders.id");
    t.integer("printer_id").unsigned().notNullable().references("printers.id");
    t.integer("agent_id")
      .unsigned()
      .notNullable()
      .references("printer_agents.id");
    t.string("receipt_type", 20).notNullable();
    t.integer("stall_id").unsigned().nullable().references("stalls.id");
    t.enu("status", [
      "queued",
      "processing",
      "submitted",
      "failed",
      "uncertain",
    ])
      .notNullable()
      .defaultTo("queued");
    t.boolean("reprint").notNullable().defaultTo(false);
    t.string("reason", 300);
    t.text("payload").notNullable();
    t.string("lease", 36);
    t.timestamp("claimed_at", { precision: 3 });
    t.timestamp("completed_at", { precision: 3 });
    t.string("error", 500);
    time(t);
    t.index(["agent_id", "status"]);
  });
  await k.schema.createTable("print_attempts", (t) => {
    id(t);
    t.integer("job_id").unsigned().notNullable().references("print_jobs.id");
    t.string("status", 30).notNullable();
    t.string("detail", 500);
    time(t);
  });
  await k("payment_methods").insert([
    { name: "Cash", is_cash: true },
    { name: "Easypaisa" },
    { name: "JazzCash" },
    { name: "Bank Transfer" },
  ]);
  await k("terminals").insert({ name: "Main counter" });
  await k("settings").insert(
    Object.entries({
      business_name: "LGU Canteen POS",
      receipt_footer: "Present each stall slip to collect your food.",
      tax_percent: "0",
      cashier_discount_percent: "0",
      collection_mode: "paper",
      print_customer: "true",
      print_stalls: "true",
      paper_width: "80",
    }).map(([key, value]) => ({ key, value })),
  );
};
exports.down = async function () {
  throw new Error(
    "Automatic destructive rollback is disabled. Restore a verified backup to recover.",
  );
};
