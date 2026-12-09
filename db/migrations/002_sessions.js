exports.up = async (k) => {
  await k.schema.createTable("sessions", (t) => {
    t.string("sid", 255).primary();
    t.json("sess").notNullable();
    t.dateTime("expired").notNullable().index();
  });
};
exports.down = async () => {
  throw new Error("Restore a backup instead of destructive rollback.");
};
