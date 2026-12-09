const db = require("../server/db");
const { ask } = require("./prompt");
const bcrypt = require("bcryptjs");
(async () => {
  if (process.env.NODE_ENV === "production")
    throw new Error("Demo seed is disabled in production.");
  if (
    (await ask(
      "This adds sample food and demo accounts. Type DEMO to continue",
    )) !== "DEMO"
  )
    throw new Error("Cancelled.");
  if (Number((await db("orders").count({ n: "id" }).first()).n) > 0)
    throw new Error(
      "Demo seed requires a database with no sales. Existing sales are retained.",
    );
  if (Number((await db("items").count({ n: "id" }).first()).n) > 0)
    throw new Error("Menu already exists. Demo seed did not change it.");
  const password = await ask(
    "Password for demo cashier and stall accounts (12+ characters)",
    { secret: true },
  );
  if (password.length < 12)
    throw new Error("Use a password of at least 12 characters.");
  await db.transaction(async (trx) => {
    const ids = {};
    for (const name of ["Samosa", "Biryani", "Tea & Drinks"]) {
      const found = await trx("stalls").where({ name }).first();
      ids[name] = found?.id || (await trx("stalls").insert({ name }))[0];
    }
    const [snacks] = await trx("categories").insert({ name: "Snacks" }),
      [meals] = await trx("categories").insert({ name: "Meals" }),
      [drinks] = await trx("categories").insert({ name: "Drinks" });
    await trx("items").insert([
      {
        name: "Potato Samosa",
        stall_id: ids.Samosa,
        category_id: snacks,
        price: 5000,
        cost: 2500,
        track_stock: true,
        stock: 100,
      },
      {
        name: "Chicken Samosa",
        stall_id: ids.Samosa,
        category_id: snacks,
        price: 8000,
        cost: 4000,
        track_stock: true,
        stock: 60,
      },
      {
        name: "Chicken Biryani",
        stall_id: ids.Biryani,
        category_id: meals,
        price: 30000,
        cost: 18000,
        track_stock: true,
        stock: 80,
      },
      {
        name: "Half Biryani",
        stall_id: ids.Biryani,
        category_id: meals,
        price: 18000,
        cost: 10000,
        track_stock: true,
        stock: 50,
      },
      {
        name: "Milk Tea",
        stall_id: ids["Tea & Drinks"],
        category_id: drinks,
        price: 8000,
        cost: 3500,
      },
      {
        name: "Green Tea",
        stall_id: ids["Tea & Drinks"],
        category_id: drinks,
        price: 6000,
        cost: 2000,
      },
      {
        name: "Water Bottle",
        stall_id: ids["Tea & Drinks"],
        category_id: drinks,
        price: 6000,
        cost: 4000,
        track_stock: true,
        stock: 100,
      },
      {
        name: "Soft Drink",
        stall_id: ids["Tea & Drinks"],
        category_id: drinks,
        price: 10000,
        cost: 7000,
        track_stock: true,
        stock: 60,
      },
    ]);
    const password_hash = await bcrypt.hash(password, 12);
    await trx("users").insert({
      name: "Demo Cashier",
      username: "demo.cashier",
      password_hash,
      role: "CASHIER",
    });
    const [sid] = await trx("users").insert({
      name: "Demo Samosa Operator",
      username: "demo.stall",
      password_hash,
      role: "STALL",
    });
    await trx("user_stalls").insert({ user_id: sid, stall_id: ids.Samosa });
    await trx("audit_logs").insert({
      action: "setup.demo_seed",
      target: "development",
      details: "{}",
    });
  });
  console.log(
    "Sample menu added. Accounts: demo.cashier and demo.stall, using the password you entered.",
  );
  await db.destroy();
})().catch(async (e) => {
  console.error(e.message);
  await db.destroy();
  process.exit(1);
});
