exports.up = async (k) => {
  await k.schema.createTable("payment_corrections", (t) => {
    t.increments("id");
    t.string("idempotency_key", 80).notNullable().unique();
    t.integer("payment_id").unsigned().notNullable().references("payments.id");
    t.integer("user_id").unsigned().notNullable().references("users.id");
    t.integer("old_method_id")
      .unsigned()
      .notNullable()
      .references("payment_methods.id");
    t.string("old_method_name", 80).notNullable();
    t.integer("new_method_id")
      .unsigned()
      .notNullable()
      .references("payment_methods.id");
    t.string("new_method_name", 80).notNullable();
    t.bigInteger("amount").notNullable();
    t.string("reason", 500).notNullable();
    t.text("original_details").notNullable();
    t.timestamp("created_at", { precision: 3 })
      .notNullable()
      .defaultTo(k.fn.now(3));
  });
};
exports.down = async () => {
  throw new Error("Restore a backup instead of destructive rollback.");
};
