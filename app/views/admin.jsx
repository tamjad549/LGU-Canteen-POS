"use client";
import { useEffect, useState } from "react";
import { Plus, Settings, Printer, ShieldCheck, Copy } from "lucide-react";
import { api, post, put, pk, amount, stamp } from "../client";
import {
  Button,
  Field,
  Select,
  Check,
  Modal,
  Table,
  Badge,
  Empty,
  Loading,
} from "../components";
export function Catalog({ boot, reload, notify, onError }) {
  const [tab, setTab] = useState("items"),
    [form, setForm] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const names = {
    items: "Menu items",
    stalls: "Stalls",
    categories: "Categories",
    terminals: "Counters",
    payment_methods: "Payment methods",
  };
  const records = tab === "payment_methods" ? boot.methods : boot[tab];
  function edit(r) {
    setError("");
    setForm(
      tab === "items"
        ? {
            id: r?.id,
            name: r?.name || "",
            description: r?.description || "",
            stall_id: String(r?.stall_id || boot.stalls[0]?.id || ""),
            category_id: r?.category_id ? String(r.category_id) : "",
            price: r ? amount(r.price) : "",
            cost: r?.cost != null ? amount(r.cost) : "",
            active: r ? !!r.active : true,
            available: r ? !!r.available : true,
            track_stock: r ? !!r.track_stock : false,
            sort_order: r?.sort_order || 0,
          }
        : { id: r?.id, name: r?.name || "", active: r ? !!r.active : true },
    );
  }
  async function stock(r) {
    const qty = prompt(
      `Stock adjustment for ${r.name}. Current stock: ${r.stock}. Enter a positive or negative whole number.`,
    );
    if (qty === null) return;
    const reason = prompt("Reason for this stock adjustment?");
    if (!reason) return;
    try {
      await post(`/admin/items/${r.id}/stock`, {
        quantity: Number(qty),
        reason,
      });
      await reload();
      notify("Stock adjusted.");
    } catch (e) {
      onError(e);
    }
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id, ...body } = form;
      if (tab === "items") {
        body.stall_id = Number(body.stall_id);
        body.category_id = body.category_id ? Number(body.category_id) : null;
        body.cost = body.cost || null;
        body.sort_order = Number(body.sort_order);
      }
      await (id
        ? put(`/admin/${tab}/${id}`, body)
        : post(`/admin/${tab}`, body));
      setForm(null);
      await reload();
      notify("Saved successfully.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CANTEEN SETUP</span>
          <h1>Menu & stalls</h1>
          <p>
            Keep food, prices, availability, and collection points up to date.
          </p>
        </div>
        <Button onClick={() => edit(null)}>
          <Plus size={18} />
          Add{" "}
          {tab === "items"
            ? "item"
            : tab === "payment_methods"
              ? "payment method"
              : tab === "categories"
                ? "category"
                : tab === "terminals"
                  ? "counter"
                  : "stall"}
        </Button>
      </div>
      <div className="tabs" role="tablist">
        {Object.entries(names).map(([key, name]) => (
          <button
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "selected" : ""}
            key={key}
            onClick={() => setTab(key)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === "payment_methods" && (
        <div className="alert info">
          These names record how money was collected. Adding a method does not
          connect to a bank or payment app.
        </div>
      )}
      <section className="panel">
        <Table
          headers={
            tab === "items"
              ? [
                  "Item",
                  "Stall",
                  "Price",
                  "Estimated cost",
                  "Availability",
                  "Stock",
                  "Actions",
                ]
              : ["Name", "Status", "Actions"]
          }
          rows={records.map((r) =>
            tab === "items"
              ? [
                  <strong>{r.name}</strong>,
                  boot.stalls.find((s) => s.id === r.stall_id)?.name,
                  pk(r.price),
                  r.cost === null ? "Not entered" : pk(r.cost),
                  <Badge tone={r.active && r.available ? "green" : "amber"}>
                    {!r.active
                      ? "Inactive"
                      : r.available
                        ? "Available"
                        : "Sold out"}
                  </Badge>,
                  r.track_stock ? r.stock : "Untracked",
                  <div className="row-actions">
                    <Button secondary onClick={() => edit(r)}>
                      Edit
                    </Button>
                    {!!r.track_stock && (
                      <Button secondary onClick={() => stock(r)}>
                        Stock
                      </Button>
                    )}
                  </div>,
                ]
              : [
                  <strong>{r.name}</strong>,
                  <Badge tone={r.active ? "green" : ""}>
                    {r.active ? "Active" : "Inactive"}
                  </Badge>,
                  <Button secondary onClick={() => edit(r)}>
                    Edit
                  </Button>,
                ],
          )}
        />
      </section>
      {form && (
        <Modal
          title={`${form.id ? "Edit" : "Add"} ${names[tab].toLowerCase()}`}
          onClose={() => setForm(null)}
        >
          <form className="form-stack" onSubmit={save}>
            {error && <div className="alert error">{error}</div>}
            <Field
              label="Name"
              value={form.name}
              required
              maxLength={100}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            {tab === "items" && (
              <>
                <Field
                  label="Description (optional)"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
                <div className="form-grid">
                  <Select
                    label="Stall"
                    value={form.stall_id}
                    required
                    onChange={(e) =>
                      setForm({ ...form, stall_id: e.target.value })
                    }
                  >
                    <option value="">Select stall</option>
                    {boot.stalls.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    label="Category"
                    value={form.category_id}
                    onChange={(e) =>
                      setForm({ ...form, category_id: e.target.value })
                    }
                  >
                    <option value="">Uncategorized</option>
                    {boot.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Field
                    label="Selling price (PKR)"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.price}
                    required
                    onChange={(e) =>
                      setForm({ ...form, price: e.target.value })
                    }
                  />
                  <Field
                    label="Estimated unit cost (PKR)"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.cost}
                    hint="Leave blank if unknown; reports will disclose missing costs."
                    onChange={(e) => setForm({ ...form, cost: e.target.value })}
                  />
                </div>
                <Field
                  label="Display order"
                  type="number"
                  min="0"
                  max="9999"
                  value={form.sort_order}
                  onChange={(e) =>
                    setForm({ ...form, sort_order: e.target.value })
                  }
                />
                <Check
                  label="Available for sale"
                  checked={form.available}
                  onChange={(e) =>
                    setForm({ ...form, available: e.target.checked })
                  }
                />
                <Check
                  label="Track available quantity"
                  checked={form.track_stock}
                  onChange={(e) =>
                    setForm({ ...form, track_stock: e.target.checked })
                  }
                />
                {form.track_stock && (
                  <p className="muted">
                    After saving, use the Stock button to record an opening
                    quantity or adjustment.
                  </p>
                )}
              </>
            )}
            <Check
              label="Active"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <Button disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function UsersView({ boot, refresh, notify, onError }) {
  const [users, setUsers] = useState([]),
    [form, setForm] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = () => api("/admin/users").then(setUsers);
  useEffect(() => {
    load().catch(onError);
  }, [refresh]);
  function edit(u) {
    setError("");
    setForm(
      u
        ? { ...u, active: !!u.active, password: "" }
        : {
            name: "",
            username: "",
            password: "",
            role: "CASHIER",
            active: true,
            stall_ids: [],
          },
    );
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">PERMISSIONS</span>
          <h1>Team access</h1>
          <p>Individual accounts for owners, cashiers, and stall staff.</p>
        </div>
        <Button onClick={() => edit(null)}>
          <Plus size={18} />
          Add employee
        </Button>
      </div>
      <section className="panel">
        <Table
          headers={[
            "Name",
            "Username",
            "Role",
            "Assigned stalls",
            "Status",
            "",
          ]}
          rows={users.map((u) => [
            u.name,
            u.username,
            u.role,
            u.stall_ids
              .map((id) => boot.stalls.find((s) => s.id === id)?.name)
              .join(", ") || "—",
            <Badge tone={u.active ? "green" : ""}>
              {u.active ? "Active" : "Disabled"}
            </Badge>,
            <Button secondary onClick={() => edit(u)}>
              Edit
            </Button>,
          ])}
        />
      </section>
      {form && (
        <Modal
          title={form.id ? "Edit account" : "Create account"}
          onClose={() => setForm(null)}
        >
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const { id, created_at, ...body } = form;
                await (id
                  ? put(`/admin/users/${id}`, body)
                  : post("/admin/users", body));
                setForm(null);
                await load();
                notify("Account saved. Updated accounts must sign in again.");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {error && <div className="alert error">{error}</div>}
            <Field
              label="Full name"
              value={form.name}
              required
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Field
              label="Username"
              value={form.username}
              required
              pattern="[A-Za-z0-9_.\-]+"
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
            <Field
              label={
                form.id ? "New password (leave blank to retain)" : "Password"
              }
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required={!form.id}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <Select
              label="Role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="CASHIER">Cashier</option>
              <option value="STALL">Stall operator</option>
              <option value="OWNER">Owner / admin</option>
            </Select>
            {form.role === "STALL" && (
              <fieldset>
                <legend>Assigned stalls</legend>
                {boot.stalls.map((s) => (
                  <Check
                    key={s.id}
                    label={s.name}
                    checked={form.stall_ids.includes(s.id)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        stall_ids: e.target.checked
                          ? [...form.stall_ids, s.id]
                          : form.stall_ids.filter((id) => id !== s.id),
                      })
                    }
                  />
                ))}
              </fieldset>
            )}
            <Check
              label="Account active"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <Button disabled={busy}>{busy ? "Saving…" : "Save account"}</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function SettingsView({ boot, reload, notify }) {
  const [form, setForm] = useState({ ...boot.config }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">BUSINESS SETTINGS</span>
          <h1>Settings</h1>
          <p>Receipt branding, collection mode, and owner controls.</p>
        </div>
      </div>
      <form
        className="panel settings-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await put("/admin/settings", form);
            await reload();
            notify("Settings saved.");
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {error && <div className="alert error">{error}</div>}
        <h2>Business & receipts</h2>
        <Field
          label="Business name"
          value={form.business_name}
          maxLength={120}
          required
          onChange={(e) => setForm({ ...form, business_name: e.target.value })}
        />
        <Field
          label="Receipt footer"
          value={form.receipt_footer}
          maxLength={200}
          onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
        />
        <div className="form-grid">
          <Select
            label="Paper width"
            value={form.paper_width}
            onChange={(e) => setForm({ ...form, paper_width: e.target.value })}
          >
            <option value="80">80 mm</option>
            <option value="58">58 mm</option>
          </Select>
          <Select
            label="Stall collection mode"
            value={form.collection_mode}
            onChange={(e) =>
              setForm({ ...form, collection_mode: e.target.value })
            }
          >
            <option value="paper">Paper slips · no digital verification</option>
            <option value="digital">Digital collection confirmation</option>
          </Select>
        </div>
        <Check
          label="Print customer receipt"
          checked={form.print_customer === "true"}
          onChange={(e) =>
            setForm({ ...form, print_customer: String(e.target.checked) })
          }
        />
        <Check
          label="Print separate stall slips"
          checked={form.print_stalls === "true"}
          onChange={(e) =>
            setForm({ ...form, print_stalls: String(e.target.checked) })
          }
        />
        <h2>Pricing controls</h2>
        <div className="form-grid">
          <Field
            label="Tax percentage (0 disables tax)"
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={form.tax_percent}
            onChange={(e) => setForm({ ...form, tax_percent: e.target.value })}
            required
          />
          <Field
            label="Maximum cashier discount (%)"
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={form.cashier_discount_percent}
            onChange={(e) =>
              setForm({ ...form, cashier_discount_percent: e.target.value })
            }
            required
          />
        </div>
        <p className="muted">
          Currency: PKR · Business timezone: Asia/Karachi. Tax is applied only
          when configured. Server and database credentials are managed on the
          host computer.
        </p>
        <Button disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button>
      </form>
    </>
  );
}
export function PrintersView({ boot, refresh, notify, onError }) {
  const [data, setData] = useState(null),
    [form, setForm] = useState(null),
    [agentName, setAgentName] = useState(""),
    [token, setToken] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = () => api("/admin/printers").then(setData);
  useEffect(() => {
    load().catch(onError);
    const timer = setInterval(() => load().catch(() => {}), 15000);
    return () => clearInterval(timer);
  }, [refresh]);
  function edit(p) {
    setError("");
    setForm(
      p
        ? { ...p, active: !!p.active, stall_id: p.stall_id || "" }
        : {
            name: "",
            agent_id: "",
            terminal_id: boot.terminals[0]?.id || "",
            receipt_type: "all",
            stall_id: "",
            destination: "main",
            width: 80,
            active: true,
          },
    );
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">RECEIPT DELIVERY</span>
          <h1>Printing</h1>
          <p>
            Pair the local printer agent, map counters, and inspect print jobs.
          </p>
        </div>
        <Button onClick={() => edit(null)}>
          <Plus size={18} />
          Add printer
        </Button>
      </div>
      <div className="alert info">
        The printer agent runs on the computer connected to the receipt printer.
        Install and configure it using PRINTING-SETUP.md. Browser printing is
        available without an agent.
      </div>
      {!data ? (
        <Loading />
      ) : (
        <>
          <section className="panel">
            <div className="panel-head">
              <h2>Paired agents</h2>
            </div>
            <form
              className="inline-form"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const r = await post("/admin/agents", { name: agentName });
                  setToken(r);
                  setAgentName("");
                  await load();
                } catch (e) {
                  onError(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Field
                label="New agent name"
                placeholder="Counter PC"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                required
              />
              <Button disabled={busy}>Create pairing token</Button>
            </form>
            <Table
              headers={["Agent", "Last heartbeat", "Status", ""]}
              rows={data.agents.map((a) => [
                a.name,
                a.heartbeat_at ? stamp(a.heartbeat_at) : "Not connected",
                <Badge tone={a.active ? "green" : ""}>
                  {a.active ? "Active" : "Revoked"}
                </Badge>,
                !!a.active && (
                  <Button
                    secondary
                    danger
                    onClick={async () => {
                      if (!confirm("Revoke this printer agent’s access?"))
                        return;
                      try {
                        await post(`/admin/agents/${a.id}/revoke`, {});
                        await load();
                        notify("Agent revoked.");
                      } catch (e) {
                        onError(e);
                      }
                    }}
                  >
                    Revoke
                  </Button>
                ),
              ])}
            />
          </section>
          <section className="panel">
            <div className="panel-head">
              <h2>Printer mappings</h2>
            </div>
            <Table
              headers={[
                "Name",
                "Counter",
                "Slip type",
                "Destination key",
                "Paper",
                "Actions",
              ]}
              rows={data.printers.map((p) => [
                <>
                  {p.name} {!p.active && <Badge>Disabled</Badge>}
                </>,
                boot.terminals.find((t) => t.id === p.terminal_id)?.name,
                p.receipt_type,
                p.destination,
                `${p.width} mm`,
                <div className="row-actions">
                  <Button secondary onClick={() => edit(p)}>
                    Edit
                  </Button>
                  <Button
                    secondary
                    disabled={!p.active}
                    onClick={async () => {
                      try {
                        await post(`/admin/printers/${p.id}/test`, {});
                        await load();
                        notify("Test print queued.");
                      } catch (e) {
                        onError(e);
                      }
                    }}
                  >
                    Test
                  </Button>
                </div>,
              ])}
            />
          </section>
          <section className="panel">
            <div className="panel-head">
              <h2>Latest print jobs</h2>
              <Button secondary onClick={() => load().catch(onError)}>
                Refresh
              </Button>
            </div>
            <Table
              headers={["Job", "Order", "Type", "Status", "Details", "Created"]}
              rows={data.jobs.map((j) => [
                `#${j.id}`,
                j.order_id || "Test",
                `${j.receipt_type}${j.reprint ? " · REPRINT" : ""}`,
                <Badge
                  tone={
                    ["failed", "uncertain"].includes(j.status)
                      ? "amber"
                      : j.status === "submitted"
                        ? "green"
                        : ""
                  }
                >
                  {j.status}
                </Badge>,
                j.error || "—",
                stamp(j.created_at),
              ])}
            />
            <p className="panel-note">
              “Submitted” means the printer transport accepted the job, not that
              paper output was physically verified. For failed or uncertain
              jobs, check the printer and use an audited reprint from Orders.
            </p>
          </section>
        </>
      )}
      {token && (
        <Modal title="Save this pairing token" onClose={() => setToken(null)}>
          <div className="form-stack">
            <p>
              Shown only once. Paste this token into the printer setup command
              on the counter computer.
            </p>
            <textarea readOnly rows={3} value={token.token} />
            <Button
              secondary
              onClick={() =>
                navigator.clipboard
                  ?.writeText(token.token)
                  .then(() => notify("Token copied."))
                  .catch(() => notify("Select and copy the token manually."))
              }
            >
              <Copy size={16} />
              Copy token
            </Button>
            <Button onClick={() => setToken(null)}>I saved the token</Button>
          </div>
        </Modal>
      )}
      {form && (
        <Modal
          title={form.id ? "Edit printer mapping" : "Add printer mapping"}
          onClose={() => setForm(null)}
        >
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const { id, ...b } = form;
                b.agent_id = Number(b.agent_id);
                b.terminal_id = Number(b.terminal_id);
                b.stall_id = b.stall_id ? Number(b.stall_id) : null;
                b.width = Number(b.width);
                await (id
                  ? put(`/admin/printers/${id}`, b)
                  : post("/admin/printers", b));
                setForm(null);
                await load();
                notify("Printer mapping saved.");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {error && <div className="alert error">{error}</div>}
            <Field
              label="Printer name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Select
              label="Agent"
              required
              value={form.agent_id}
              onChange={(e) => setForm({ ...form, agent_id: e.target.value })}
            >
              <option value="">Select agent</option>
              {data?.agents
                .filter((a) => a.active)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </Select>
            <Select
              label="Counter"
              value={form.terminal_id}
              onChange={(e) =>
                setForm({ ...form, terminal_id: e.target.value })
              }
            >
              {boot.terminals.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <Select
              label="Receipts to print"
              value={form.receipt_type}
              onChange={(e) =>
                setForm({ ...form, receipt_type: e.target.value })
              }
            >
              <option value="all">Customer receipt + stall slips</option>
              <option value="customer">Customer receipt only</option>
              <option value="stall">Stall slips only</option>
            </Select>
            <Select
              label="Restrict stall slips (optional)"
              value={form.stall_id}
              onChange={(e) => setForm({ ...form, stall_id: e.target.value })}
            >
              <option value="">All stalls</option>
              {boot.stalls.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Field
              label="Local destination key"
              value={form.destination}
              required
              pattern="[A-Za-z0-9_\-]+"
              hint="Must match a key in printer/config.json; e.g. main."
              onChange={(e) =>
                setForm({ ...form, destination: e.target.value })
              }
            />
            <Select
              label="Width"
              value={form.width}
              onChange={(e) =>
                setForm({ ...form, width: Number(e.target.value) })
              }
            >
              <option value={80}>80 mm</option>
              <option value={58}>58 mm</option>
            </Select>
            <Check
              label="Active"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <Button disabled={busy}>Save mapping</Button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function AuditView({ refresh, onError }) {
  const [rows, setRows] = useState([]),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState(null);
  useEffect(() => {
    api("/admin/audit?page=" + page)
      .then(setRows)
      .catch(onError);
  }, [page, refresh]);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ACCOUNTABILITY</span>
          <h1>Audit log</h1>
          <p>Who changed what, and when.</p>
        </div>
      </div>
      <section className="panel">
        <Table
          headers={["Time", "Actor", "Action", "Target", ""]}
          rows={rows.map((r) => [
            stamp(r.created_at),
            r.actor || "Setup",
            r.action,
            r.target,
            <Button secondary onClick={() => setSelected(r)}>
              Details
            </Button>,
          ])}
        />
        <div className="pagination">
          <Button
            secondary
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span>Page {page}</span>
          <Button
            secondary
            disabled={rows.length < 100}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </section>
      {selected && (
        <Modal title={selected.action} onClose={() => setSelected(null)}>
          <pre className="audit-json">
            {JSON.stringify(JSON.parse(selected.details || "{}"), null, 2)}
          </pre>
        </Modal>
      )}
    </>
  );
}
