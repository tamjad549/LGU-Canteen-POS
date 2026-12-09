const express = require("express");
const session = require("express-session");
const { ConnectSessionKnexStore } = require("connect-session-knex");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const db = require("./db");
const config = require("./config");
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
  accessOrder,
} = require("./helpers");
const { dateBounds, businessDate, csv } = require("./money");
const sales = require("./sales");
const finance = require("./finance");
const admin = require("./admin");
const printing = require("./printing");

function createApp() {
  if (!config.secret || config.secret.length < 32)
    throw new Error(
      "SESSION_SECRET is missing or too short. Run npm run setup.",
    );
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", Number(process.env.TRUST_PROXY || 0));
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            ...(process.argv.includes("--dev") ? ["'unsafe-eval'"] : []),
          ],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: [
            "'self'",
            ...(process.argv.includes("--dev") ? ["ws:"] : []),
          ],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: config.secure ? [] : null,
        },
      },
      strictTransportSecurity: config.secure ? undefined : false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use("/api", express.json({ limit: "256kb" }));
  app.get("/api/health", async (req, res) => {
    try {
      await db.raw("SELECT 1");
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: "Database unavailable." });
    }
  });
  // Device credentials only; this router intentionally does not use browser cookies.
  const agentRouter = express.Router();
  agentRouter.use(
    rateLimit({
      windowMs: 60000,
      limit: 1500,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  agentRouter.use(async (req, res, next) => {
    try {
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      if (!/^[a-f0-9]{64}$/.test(token))
        fail("Invalid printer credential.", 401);
      const a = await db("printer_agents")
        .where({ token_hash: hash(token), active: true })
        .first();
      if (!a) fail("Printer credential revoked or invalid.", 401);
      req.agent = a;
      next();
    } catch (e) {
      next(e);
    }
  });
  agentRouter.post("/claim", async (req, res) =>
    res.json({ job: await printing.claim(req.agent) }),
  );
  agentRouter.post("/jobs/:id/ack", async (req, res) =>
    res.json(await printing.ack(req.agent, parse(id, req.params.id), req.body)),
  );
  app.use("/api/agent", agentRouter);
  const store = new ConnectSessionKnexStore({
    knex: db,
    tablename: "sessions",
    tableName: "sessions",
    createTable: false,
    cleanupInterval: 60000,
  });
  app.locals.sessionStore = store;
  app.use(
    "/api",
    session({
      name: "lgu.sid",
      secret: config.secret,
      store,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        secure: config.secure,
        sameSite: "lax",
        maxAge: 8 * 60 * 60 * 1000,
      },
    }),
  );
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!req.session.csrf)
      req.session.csrf = crypto.randomBytes(24).toString("hex");
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origin = req.get("origin");
    if (origin && !config.origins.includes(origin))
      return res
        .status(403)
        .json({
          error:
            "This browser address is not in ALLOWED_ORIGINS. Ask the owner to update the server configuration.",
        });
    const supplied = req.get("x-csrf-token") || "";
    if (
      supplied.length !== req.session.csrf.length ||
      !crypto.timingSafeEqual(
        Buffer.from(supplied),
        Buffer.from(req.session.csrf),
      )
    )
      return res
        .status(403)
        .json({ error: "Session check expired. Refresh and try again." });
    next();
  });
  app.get("/api/auth/csrf", (req, res) => res.json({ csrf: req.session.csrf }));
  app.post(
    "/api/auth/login",
    rateLimit({
      windowMs: 15 * 60000,
      limit: 20,
      standardHeaders: true,
      legacyHeaders: false,
    }),
    async (req, res) => {
      const b = parse(
        z.object({ username: text(80), password: z.string().min(1).max(128) }),
        req.body,
      );
      const u = await db("users")
        .where({ username: b.username.toLowerCase(), active: true })
        .first();
      if (!u || !(await bcrypt.compare(b.password, u.password_hash)))
        fail("Username or password is incorrect.", 401);
      await new Promise((resolve, reject) =>
        req.session.regenerate((e) => (e ? reject(e) : resolve())),
      );
      req.session.userId = u.id;
      req.session.version = u.session_version;
      req.session.csrf = crypto.randomBytes(24).toString("hex");
      await new Promise((resolve, reject) =>
        req.session.save((e) => (e ? reject(e) : resolve())),
      );
      await audit(db, u, "auth.login", u.id);
      res.json({
        csrf: req.session.csrf,
        user: { id: u.id, name: u.name, role: u.role },
      });
    },
  );
  app.use("/api", async (req, res, next) => {
    try {
      if (!req.session.userId) fail("Please sign in.", 401);
      const u = await db("users")
        .where({ id: req.session.userId, active: true })
        .select("id", "name", "username", "role", "session_version")
        .first();
      if (!u || u.session_version !== req.session.version)
        fail("Your session has expired. Please sign in.", 401);
      req.user = u;
      next();
    } catch (e) {
      next(e);
    }
  });
  const role =
    (...roles) =>
    (req, res, next) =>
      roles.includes(req.user.role)
        ? next()
        : res
            .status(403)
            .json({
              error: "Your account does not have permission for this action.",
            });
  const owner = role("OWNER"),
    cashier = role("OWNER", "CASHIER"),
    stall = role("OWNER", "STALL");
  app.get("/api/auth/me", (req, res) =>
    res.json({ user: req.user, csrf: req.session.csrf }),
  );
  app.post("/api/auth/logout", (req, res, next) =>
    req.session.destroy((e) => {
      if (e) return next(e);
      res.clearCookie("lgu.sid", {
        httpOnly: true,
        sameSite: "lax",
        secure: config.secure,
      });
      res.json({ ok: true });
    }),
  );
  app.post("/api/auth/password", async (req, res) => {
    const b = parse(
      z.object({ current: z.string(), password: z.string().min(12).max(128) }),
      req.body,
    );
    const u = await db("users").where({ id: req.user.id }).first();
    if (!(await bcrypt.compare(b.current, u.password_hash)))
      fail("Current password is incorrect.");
    await db("users")
      .where({ id: u.id })
      .update({
        password_hash: await bcrypt.hash(b.password, 12),
        session_version: u.session_version + 1,
      });
    await audit(db, req.user, "user.password_changed", u.id);
    req.session.version = u.session_version + 1;
    res.json({ ok: true });
  });
  app.get("/api/bootstrap", async (req, res) => {
    const [
      stalls,
      categories,
      items,
      methods,
      terminals,
      config,
      shift,
      printers,
    ] = await Promise.all([
      db("stalls").orderBy("name"),
      db("categories").orderBy("name"),
      db("items").orderBy("sort_order").orderBy("name"),
      db("payment_methods").orderBy("id"),
      db("terminals").orderBy("id"),
      settings(),
      db("shifts").where({ open_cashier: req.user.id }).first(),
      db("printers as p")
        .join("printer_agents as a", "a.id", "p.agent_id")
        .select(
          "p.id",
          "p.name",
          "p.terminal_id",
          "p.active",
          "a.heartbeat_at",
          "a.active as agent_active",
        ),
    ]);
    if (req.user.role !== "OWNER") items.forEach((i) => delete i.cost);
    res.json({
      user: req.user,
      stalls,
      categories,
      items,
      methods,
      terminals,
      config,
      shift: shift || null,
      printers,
    });
  });
  app.post("/api/orders", cashier, async (req, res) =>
    res.status(201).json(await sales.checkout(req.user, req.body)),
  );
  app.get("/api/orders/by-key/:key", cashier, async (req, res) => {
    const o = await db("orders")
      .where({ idempotency_key: req.params.key })
      .first();
    if (!o) fail("No saved order found for this checkout.", 404);
    res.json(await sales.orderDetail(o.id, req.user));
  });
  app.get("/api/orders", cashier, async (req, res) => {
    const range = dateBounds(
      req.query.from || businessDate(),
      req.query.to || req.query.from || businessDate(),
    );
    const q = finance
      .filters(
        db("orders as o")
          .join("users as u", "u.id", "o.cashier_id")
          .join("payments as p", "p.order_id", "o.id"),
        "o.created_at",
        range,
      )
      .select("o.*", "u.name as cashier_name", "p.method_name")
      .orderBy("o.id", "desc")
      .limit(100)
      .offset(
        (Math.max(1, Math.min(Number(req.query.page) || 1, 10000)) - 1) * 100,
      );
    if (req.user.role === "CASHIER") q.where("o.cashier_id", req.user.id);
    if (req.query.search)
      q.where(
        "o.order_number",
        "like",
        `%${String(req.query.search).slice(0, 40)}%`,
      );
    res.json(await q);
  });
  app.get("/api/orders/:id", cashier, async (req, res) =>
    res.json(await sales.orderDetail(parse(id, req.params.id), req.user)),
  );
  app.post("/api/orders/:id/refund", owner, async (req, res) =>
    res.json(await sales.refund(req.user, parse(id, req.params.id), req.body)),
  );
  app.post("/api/orders/:id/correct-payment", owner, async (req, res) =>
    res.json(
      await sales.correctPayment(req.user, parse(id, req.params.id), req.body),
    ),
  );
  app.post("/api/orders/:id/reprint", cashier, async (req, res) => {
    const oid = parse(id, req.params.id),
      b = parse(
        z.object({
          reason: text(300),
          mode: z.enum(["browser", "agent"]).default("browser"),
        }),
        req.body,
      );
    await accessOrder(req.user, await db("orders").where({ id: oid }).first());
    const count = await tx(async (trx) => {
      await audit(trx, req.user, "order.reprinted", oid, b);
      return b.mode === "agent"
        ? printing.queueOrder(trx, oid, true, b.reason)
        : 0;
    });
    res.json({ queued: count });
  });
  app.get("/api/collection/:reference", stall, async (req, res) =>
    res.json(await sales.ticketDetail(req.user, req.params.reference)),
  );
  app.post("/api/collection/:reference", stall, async (req, res) =>
    res.json(await sales.collect(req.user, req.params.reference, req.body)),
  );
  app.get("/api/stall-queue", stall, async (req, res) => {
    const q = db("tickets as t")
      .join("orders as o", "o.id", "t.order_id")
      .join("stalls as s", "s.id", "t.stall_id")
      .where("o.business_date", businessDate())
      .select("t.*", "o.order_number", "o.created_at", "s.name as stall_name")
      .orderBy("t.id", "desc")
      .limit(100);
    if (req.user.role === "STALL")
      q.whereIn(
        "t.stall_id",
        db("user_stalls").select("stall_id").where({ user_id: req.user.id }),
      );
    res.json(await q);
  });
  app.get("/api/shifts", cashier, async (req, res) =>
    res.json(await finance.shifts(req.user)),
  );
  app.post("/api/shifts", cashier, async (req, res) =>
    res.json(await finance.startShift(req.user, req.body)),
  );
  app.post("/api/shifts/:id/close", cashier, async (req, res) =>
    res.json(
      await finance.closeShift(req.user, parse(id, req.params.id), req.body),
    ),
  );
  app.get("/api/shifts/:id/entries", cashier, async (req, res) => {
    const s = await db("shifts")
      .where({ id: parse(id, req.params.id) })
      .first();
    if (!s) fail("Shift not found.", 404);
    if (req.user.role !== "OWNER" && s.user_id !== req.user.id)
      fail("Access denied.", 403);
    res.json(
      await db("cash_entries")
        .where({ shift_id: s.id })
        .orderBy("id", "desc")
        .limit(500),
    );
  });
  app.post("/api/cash-movements", owner, async (req, res) =>
    res.json(await finance.cashMove(req.user, req.body)),
  );
  app.get("/api/expenses", owner, async (req, res) => {
    const range = dateBounds(req.query.from, req.query.to || req.query.from);
    res.json(
      await finance
        .filters(
          db("expenses as e")
            .join("payment_methods as m", "m.id", "e.method_id")
            .join("users as u", "u.id", "e.user_id"),
          "e.occurred_at",
          range,
        )
        .select("e.*", "m.name as method_name", "u.name as creator")
        .orderBy("e.id", "desc")
        .limit(200),
    );
  });
  app.post("/api/expenses", owner, async (req, res) =>
    res.json(await finance.expense(req.user, req.body)),
  );
  app.post("/api/expenses/:id/reverse", owner, async (req, res) =>
    res.json(
      await finance.reverseExpense(
        req.user,
        parse(id, req.params.id),
        req.body,
      ),
    ),
  );
  app.get("/api/reports", owner, async (req, res) =>
    res.json(await finance.report(req.query)),
  );
  app.get("/api/payment-ledger", owner, async (req, res) =>
    res.json(await finance.ledger(req.query)),
  );
  app.get("/api/export/:type", owner, async (req, res) => {
    let rows;
    const type = req.params.type;
    if (type === "payments") {
      rows = [];
      for (let page = 1; page <= 100; page++) {
        const batch = await finance.ledger({ ...req.query, page });
        rows.push(
          ...batch.map((x) => ({
            ...x,
            amount: (Number(x.amount) / 100).toFixed(2),
          })),
        );
        if (batch.length < 100) break;
      }
      if (rows.length >= 10000)
        fail("Export exceeds 10,000 entries. Narrow the date range.");
    } else {
      const r = await finance.report(req.query);
      const fields = {
        collections: r.collections,
        items: r.items,
        stalls: r.stalls,
        summary: [r.summary],
        expenses: r.expenseCategories,
      };
      if (!fields[type]) fail("Unknown export.", 404);
      const minor = new Set([
        "gross",
        "discount",
        "net",
        "tax",
        "estimated_cost",
        "refund_net",
        "refund_tax",
        "cost_reversed",
        "net_sales",
        "cogs",
        "refunds",
        "discounts",
        "average_order",
        "operating_expenses",
        "food_purchases",
        "total_expenses",
        "estimated_cogs",
        "estimated_gross_profit",
        "estimated_operating_profit",
        "amount",
      ]);
      rows = fields[type].map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([k, v]) => [
            k,
            minor.has(k) ? (Number(v) / 100).toFixed(2) : v,
          ]),
        ),
      );
    }
    res.type("text/csv").attachment(`lgu-${type}.csv`).send(csv(rows));
  });
  app.get("/api/admin/users", owner, async (req, res) => {
    const users = await db("users").select(
      "id",
      "name",
      "username",
      "role",
      "active",
      "created_at",
    );
    const assignments = await db("user_stalls");
    res.json(
      users.map((u) => ({
        ...u,
        stall_ids: assignments
          .filter((a) => a.user_id === u.id)
          .map((a) => a.stall_id),
      })),
    );
  });
  app.post("/api/admin/users", owner, async (req, res) =>
    res.json(await admin.saveUser(req.user, null, req.body)),
  );
  app.put("/api/admin/users/:id", owner, async (req, res) => {
    const uid = parse(id, req.params.id);
    const result = await admin.saveUser(req.user, uid, req.body);
    if (uid === req.user.id) {
      const u = await db("users").where({ id: uid }).first();
      req.session.version = u.session_version;
    }
    res.json(result);
  });
  app.post("/api/admin/items/:id/stock", owner, async (req, res) =>
    res.json(await admin.stock(req.user, parse(id, req.params.id), req.body)),
  );
  app.put("/api/admin/settings", owner, async (req, res) =>
    res.json(await admin.saveSettings(req.user, req.body)),
  );
  app.get("/api/admin/audit", owner, async (req, res) =>
    res.json(
      await db("audit_logs as a")
        .leftJoin("users as u", "u.id", "a.user_id")
        .select("a.*", "u.name as actor")
        .orderBy("a.id", "desc")
        .limit(100)
        .offset((Math.max(1, Number(req.query.page) || 1) - 1) * 100),
    ),
  );
  app.get("/api/admin/printers", owner, async (req, res) =>
    res.json({
      printers: await db("printers"),
      agents: await db("printer_agents").select(
        "id",
        "name",
        "active",
        "heartbeat_at",
      ),
      jobs: await db("print_jobs")
        .select(
          "id",
          "order_id",
          "printer_id",
          "receipt_type",
          "status",
          "reprint",
          "error",
          "created_at",
        )
        .orderBy("id", "desc")
        .limit(100),
    }),
  );
  app.post("/api/admin/agents", owner, async (req, res) =>
    res.json(await admin.createAgent(req.user, req.body)),
  );
  app.post("/api/admin/agents/:id/revoke", owner, async (req, res) => {
    const aid = parse(id, req.params.id);
    await db("printer_agents").where({ id: aid }).update({ active: false });
    await audit(db, req.user, "printer.agent_revoked", aid);
    res.json({ ok: true });
  });
  app.post("/api/admin/printers/:id/test", owner, async (req, res) => {
    const p = await db("printers")
      .where({ id: parse(id, req.params.id), active: true })
      .first();
    if (!p) fail("Active printer not found.", 404);
    const [jid] = await db("print_jobs").insert({
      printer_id: p.id,
      agent_id: p.agent_id,
      receipt_type: "test",
      payload: JSON.stringify({ test: true, settings: await settings() }),
    });
    await audit(db, req.user, "printer.test", p.id, { job: jid });
    res.json({ id: jid });
  });
  app.post("/api/admin/:resource", owner, async (req, res) =>
    res.json(await admin.save(req.user, req.params.resource, null, req.body)),
  );
  app.put("/api/admin/:resource/:id", owner, async (req, res) =>
    res.json(
      await admin.save(
        req.user,
        req.params.resource,
        parse(id, req.params.id),
        req.body,
      ),
    ),
  );
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "API endpoint not found." }),
  );
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    let status = err.status || 500,
      message = err.message;
    if (err.code === "ER_DUP_ENTRY") {
      status = 409;
      message =
        "This record already exists, or the cashier already has an open shift.";
    } else if (err.code === "ER_NO_REFERENCED_ROW_2") {
      status = 400;
      message = "A selected record no longer exists.";
    }
    if (status >= 500) {
      console.error(
        new Date().toISOString(),
        req.method,
        req.path,
        err.code || err.name,
        err.message,
      );
      message =
        "The server could not complete this action. Retry safely or check the server log.";
    }
    res.status(status).json({ error: message });
  });
  return app;
}
module.exports = { createApp };
