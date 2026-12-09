"use client";
import { useEffect, useState } from "react";
import { Plus, Printer, Search, CheckCircle2 } from "lucide-react";
import { api, post, pk, day, stamp, uid } from "../client";
import {
  Button,
  Field,
  Select,
  Check,
  Modal,
  Table,
  Loading,
  Badge,
  DateFilter,
  Empty,
  Stat,
} from "../components";
export function Orders({ boot, refresh, reload, notify, onError }) {
  const [from, setFrom] = useState(day()),
    [to, setTo] = useState(day()),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [orders, setOrders] = useState([]),
    [detail, setDetail] = useState(null),
    [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    api("/orders?" + new URLSearchParams({ from, to, search, page }))
      .then((d) => {
        if (active) setOrders(d);
      })
      .catch(onError);
    return () => {
      active = false;
    };
  }, [from, to, search, page, refresh, tick]);
  async function view(id) {
    try {
      setDetail(await api("/orders/" + id));
    } catch (e) {
      onError(e);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">SALES HISTORY</span>
          <h1>Orders & receipts</h1>
          <p>Find a sale, check its items, or reprint its original slips.</p>
        </div>
        <a className="button" href="#checkout">
          <Plus size={18} />
          New order
        </a>
      </div>
      <DateFilter
        {...{
          from,
          to,
          setFrom: (v) => {
            setFrom(v);
            setPage(1);
          },
          setTo: (v) => {
            setTo(v);
            setPage(1);
          },
        }}
      >
        <Field
          label="Order number"
          placeholder="Search order number"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </DateFilter>
      <section className="panel">
        <Table
          headers={[
            "Order / token",
            "Date & time",
            "Cashier",
            "Payment",
            "Total",
            "Status",
            "",
          ]}
          rows={orders.map((o) => [
            <strong>{o.order_number}</strong>,
            stamp(o.created_at),
            o.cashier_name,
            o.method_name,
            pk(o.total),
            <Badge tone={Number(o.refunded) ? "amber" : "green"}>
              {Number(o.refunded) === Number(o.total)
                ? "Refunded"
                : Number(o.refunded)
                  ? "Partly refunded"
                  : "Paid"}
            </Badge>,
            <Button secondary onClick={() => view(o.id)}>
              View
            </Button>,
          ])}
        />
        <div className="pagination">
          <Button
            secondary
            disabled={page === 1}
            onClick={() => setPage((x) => x - 1)}
          >
            Previous
          </Button>
          <span>Page {page}</span>
          <Button
            secondary
            disabled={orders.length < 100}
            onClick={() => setPage((x) => x + 1)}
          >
            Next
          </Button>
        </div>
      </section>
      {detail && (
        <OrderModal
          {...{ detail, boot, notify, onError }}
          onClose={() => setDetail(null)}
          updated={async () => {
            await view(detail.id);
            setTick((x) => x + 1);
            reload();
          }}
        />
      )}
    </>
  );
}
function OrderModal({ detail, boot, onClose, updated, notify, onError }) {
  const [refund, setRefund] = useState(false),
    [reason, setReason] = useState(""),
    [method, setMethod] = useState(""),
    [quantities, setQuantities] = useState({}),
    [restock, setRestock] = useState(false),
    [reference, setReference] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [refundKey] = useState(uid());
  const [reprintReason, setReprintReason] = useState(""),
    [printMode, setPrintMode] = useState("browser"),
    [correction, setCorrection] = useState(false),
    [newMethod, setNewMethod] = useState(""),
    [correctionReason, setCorrectionReason] = useState(""),
    [correctionConfirmed, setCorrectionConfirmed] = useState(false);
  async function reprint() {
    setBusy(true);
    let win;
    try {
      if (!reprintReason.trim()) throw new Error("Enter a reprint reason.");
      if (printMode === "browser")
        win = window.open("about:blank", "lgu-receipt");
      const r = await post(`/orders/${detail.id}/reprint`, {
        reason: reprintReason,
        mode: printMode,
      });
      if (win) win.location.href = `/receipt/${detail.id}?reprint=1&auto=1`;
      notify(
        printMode === "agent"
          ? `${r.queued} reprint jobs queued.`
          : "Reprint opened.",
      );
      updated();
    } catch (e) {
      win?.close();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={detail.order_number} onClose={onClose} wide>
      <div className="order-meta">
        <Badge tone="green">Paid</Badge>
        <span>{stamp(detail.created_at)}</span>
        <span>{detail.cashier_name}</span>
        <strong>
          {pk(detail.total)} · {detail.payment.method_name}
        </strong>
      </div>
      {error && <div className="alert error">{error}</div>}
      <Table
        headers={["Item", "Stall", "Qty", "Collected", "Refunded", "Total"]}
        rows={detail.items.map((i) => [
          i.name,
          i.stall_name,
          i.qty,
          detail.config.collection_mode === "digital"
            ? i.collected_qty
            : "Unverified (paper)",
          i.refunded_qty,
          pk(i.total),
        ])}
      />
      <div className="form-stack">
        <p className="muted">
          Cash received: {pk(detail.payment.tendered)} · Change:{" "}
          {pk(detail.payment.change_given)} · Refunded: {pk(detail.refunded)}
        </p>
        {detail.note && <p>Order note: {detail.note}</p>}
        <div className="form-grid">
          <Field
            label="Reprint reason"
            value={reprintReason}
            maxLength={300}
            onChange={(e) => setReprintReason(e.target.value)}
          />
          <Select
            label="Print destination"
            value={printMode}
            onChange={(e) => setPrintMode(e.target.value)}
          >
            <option value="browser">Browser print dialog</option>
            <option value="agent">Printer agent</option>
          </Select>
        </div>
        <Button secondary onClick={reprint} disabled={busy}>
          <Printer size={17} />
          Reprint original receipt & slips
        </Button>
        {boot.user.role === "OWNER" && !Number(detail.refunded) && (
          <Button secondary onClick={() => setCorrection(!correction)}>
            Correct payment method
          </Button>
        )}
        {correction && (
          <form
            className="subform"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await post(`/orders/${detail.id}/correct-payment`, {
                  idempotency_key: uid(),
                  method_id: Number(newMethod),
                  reason: correctionReason,
                  confirmed: correctionConfirmed,
                });
                setCorrection(false);
                notify("Payment method corrected with an audit record.");
                updated();
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <h3>Correct a recording mistake</h3>
            <p className="muted">
              Available only while the original shift is open and before any
              refund. The original method and amounts remain in the audit trail.
            </p>
            <Select
              label="Correct payment method"
              value={newMethod}
              required
              onChange={(e) => setNewMethod(e.target.value)}
            >
              <option value="">Select method</option>
              {boot.methods
                .filter((m) => m.active && m.id !== detail.payment.method_id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </Select>
            <Field
              label="Correction reason"
              value={correctionReason}
              required
              onChange={(e) => setCorrectionReason(e.target.value)}
            />
            <Check
              label="I checked the actual receiving account or cash drawer."
              checked={correctionConfirmed}
              onChange={(e) => setCorrectionConfirmed(e.target.checked)}
              required
            />
            <Button disabled={busy}>Record correction</Button>
          </form>
        )}
        {detail.jobs.length > 0 && (
          <div>
            <h3>Print jobs</h3>
            {detail.jobs.map((j) => (
              <p key={j.id}>
                <Badge
                  tone={
                    j.status === "failed" || j.status === "uncertain"
                      ? "amber"
                      : "green"
                  }
                >
                  {j.status}
                </Badge>{" "}
                #{j.id} · {j.receipt_type} {j.reprint ? "· REPRINT" : ""}{" "}
                {j.error && <small>{j.error}</small>}
              </p>
            ))}
          </div>
        )}
        {detail.refunds.length > 0 && (
          <>
            <h3>Refund history</h3>
            <Table
              headers={["Date", "Amount", "Paid through", "Reason"]}
              rows={detail.refunds.map((r) => [
                stamp(r.created_at),
                pk(r.amount),
                r.method_name,
                r.reason,
              ])}
            />
          </>
        )}
        {boot.user.role === "OWNER" &&
          Number(detail.refunded) < Number(detail.total) && (
            <Button secondary danger onClick={() => setRefund(!refund)}>
              {refund ? "Close refund form" : "Issue a refund"}
            </Button>
          )}
        {refund && (
          <form
            className="subform"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const items = detail.items
                  .map((i) => ({
                    id: i.id,
                    qty: Number(quantities[i.id] || 0),
                    restock,
                  }))
                  .filter((x) => x.qty > 0);
                if (!items.length)
                  throw new Error("Select at least one quantity to refund.");
                await post(`/orders/${detail.id}/refund`, {
                  idempotency_key: refundKey,
                  items,
                  method_id: Number(method),
                  reason,
                  reference,
                });
                notify("Refund recorded.");
                setRefund(false);
                updated();
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <h3>Refund original items</h3>
            {detail.items
              .filter((i) => i.qty > i.refunded_qty)
              .map((i) => (
                <Field
                  key={i.id}
                  label={`${i.name} · up to ${i.qty - i.refunded_qty}`}
                  type="number"
                  min="0"
                  max={i.qty - i.refunded_qty}
                  value={quantities[i.id] || 0}
                  onChange={(e) =>
                    setQuantities({ ...quantities, [i.id]: e.target.value })
                  }
                />
              ))}
            <Select
              label="Actual refund payment method"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              required
            >
              <option value="">Select method</option>
              {boot.methods
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </Select>
            <Field
              label="Reason"
              required
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
            <Field
              label="Refund reference (optional)"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
            <Check
              label="Return refunded food to available stock and reverse its estimated cost"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
            />
            <p className="muted">
              Owner approval is recorded under your account. Cash refunds
              require your own open shift. Do not restock food that cannot be
              resold.
            </p>
            <Button danger disabled={busy}>
              Confirm refund
            </Button>
          </form>
        )}
      </div>
    </Modal>
  );
}
export function Shifts({ boot, refresh, reload, notify, onError }) {
  const [rows, setRows] = useState([]),
    [modal, setModal] = useState(null),
    [opening, setOpening] = useState("0"),
    [counted, setCounted] = useState(""),
    [note, setNote] = useState(""),
    [move, setMove] = useState({
      shift_id: "",
      direction: "out",
      amount: "",
      reason: "",
    }),
    [entries, setEntries] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function load() {
    setRows(await api("/shifts"));
  }
  useEffect(() => {
    load().catch(onError);
  }, [refresh]);
  const open = rows.filter((r) => !r.closed_at);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (modal === "open") await post("/shifts", { opening_cash: opening });
      else if (modal === "move")
        await post("/cash-movements", {
          ...move,
          shift_id: Number(move.shift_id),
          idempotency_key: uid(),
        });
      else
        await post(`/shifts/${modal.id}/close`, {
          counted_cash: counted,
          note,
        });
      setModal(null);
      await reload();
      await load();
      notify("Shift records updated.");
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
          <span className="eyebrow">CASH CONTROL</span>
          <h1>Shifts & cash</h1>
          <p>Opening float, sales, cash movements, and the final count.</p>
        </div>
        <div className="heading-actions">
          {!boot.shift && (
            <Button
              onClick={() => {
                setError("");
                setModal("open");
              }}
            >
              Open my shift
            </Button>
          )}
          {boot.user.role === "OWNER" && (
            <Button
              secondary
              onClick={() => {
                setError("");
                setModal("move");
              }}
            >
              Cash in / out
            </Button>
          )}
        </div>
      </div>
      <div className="stat-grid">
        <Stat
          accent
          label="Your shift"
          value={boot.shift ? `#${boot.shift.id}` : "Closed"}
        />
        <Stat label="Open shifts" value={open.length} />
        <Stat
          label="Expected cash · open shifts"
          value={pk(open.reduce((s, r) => s + r.current_expected, 0))}
        />
        <Stat
          label="Closed shift differences · shown"
          value={pk(
            rows
              .filter((r) => r.closed_at)
              .reduce((s, r) => s + Number(r.difference), 0),
          )}
        />
      </div>
      <section className="panel">
        <Table
          headers={[
            "Shift",
            "Cashier",
            "Opened",
            "Opening",
            "Expected",
            "Counted / difference",
            "Actions",
          ]}
          rows={rows.map((s) => [
            `#${s.id}`,
            s.cashier_name,
            <>
              {stamp(s.created_at)}
              <br />
              <Badge tone={s.closed_at ? "" : "green"}>
                {s.closed_at ? "Closed" : "Open"}
              </Badge>
            </>,
            pk(s.opening_cash),
            pk(s.closed_at ? s.expected_cash : s.current_expected),
            s.closed_at ? (
              <>
                {pk(s.counted_cash)}
                <br />
                <Badge tone={Number(s.difference) ? "amber" : "green"}>
                  {pk(s.difference)}
                </Badge>
              </>
            ) : (
              "—"
            ),
            <div className="row-actions">
              <Button
                secondary
                onClick={async () => {
                  try {
                    setEntries({
                      shift: s,
                      rows: await api(`/shifts/${s.id}/entries`),
                    });
                  } catch (e) {
                    onError(e);
                  }
                }}
              >
                Details
              </Button>
              {!s.closed_at && (
                <Button
                  secondary
                  onClick={() => {
                    setCounted("");
                    setNote("");
                    setError("");
                    setModal(s);
                  }}
                >
                  Close
                </Button>
              )}
            </div>,
          ])}
        />
      </section>
      <p className="muted fine">
        Expected cash = opening cash + net cash sales − cash refunds + cash
        additions − cash withdrawals − drawer-paid expenses. Wallet and bank
        collections are separate.
      </p>
      {modal && (
        <Modal
          title={
            modal === "open"
              ? "Open shift"
              : modal === "move"
                ? "Record cash movement"
                : `Close shift #${modal.id}`
          }
          onClose={() => setModal(null)}
        >
          <form className="form-stack" onSubmit={save}>
            {error && <div className="alert error">{error}</div>}
            {modal === "open" ? (
              <Field
                label="Opening drawer cash (PKR)"
                type="number"
                min="0"
                step="0.01"
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
                required
              />
            ) : modal === "move" ? (
              <>
                <Select
                  label="Open shift"
                  value={move.shift_id}
                  required
                  onChange={(e) =>
                    setMove({ ...move, shift_id: e.target.value })
                  }
                >
                  <option value="">Select shift</option>
                  {open.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.id} · {s.cashier_name}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Direction"
                  value={move.direction}
                  onChange={(e) =>
                    setMove({ ...move, direction: e.target.value })
                  }
                >
                  <option value="out">Cash out / owner withdrawal</option>
                  <option value="in">Cash addition</option>
                </Select>
                <Field
                  label="Amount (PKR)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={move.amount}
                  onChange={(e) => setMove({ ...move, amount: e.target.value })}
                  required
                />
                <Field
                  label="Reason"
                  value={move.reason}
                  onChange={(e) => setMove({ ...move, reason: e.target.value })}
                  required
                />
                <p className="muted">
                  Use Expenses for purchases or bills. Do not enter the same
                  spending here again.
                </p>
              </>
            ) : (
              <>
                <p>
                  Expected drawer cash:{" "}
                  <strong>{pk(modal.current_expected)}</strong>
                </p>
                <Field
                  label="Actual counted cash (PKR)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                  required
                />
                <Field
                  label="Closing note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </>
            )}
            <Button disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </form>
        </Modal>
      )}
      {entries && (
        <Modal
          title={`Shift #${entries.shift.id} details`}
          onClose={() => setEntries(null)}
          wide
        >
          <h3>Collections and refunds by method</h3>
          <Table
            headers={["Method", "Collected", "Refunded", "Net"]}
            rows={entries.shift.methods.map((m) => [
              m.method_name,
              pk(m.collected),
              pk(m.refunded),
              pk(m.collected - m.refunded),
            ])}
          />
          <h3>Cash drawer ledger</h3>
          <Table
            headers={["Time", "Kind", "Amount", "Reason"]}
            rows={entries.rows.map((r) => [
              stamp(r.created_at),
              r.kind,
              pk(r.amount),
              r.reason || r.source,
            ])}
          />
          <p className="muted">
            Drawer detail shows the latest 500 entries. Shift totals include
            every entry.
          </p>
        </Modal>
      )}
    </>
  );
}
function nowInput() {
  const d = new Date(Date.now() + 5 * 3600000);
  return d.toISOString().slice(0, 16);
}
export function Expenses({ boot, refresh, reload, notify, onError }) {
  const [from, setFrom] = useState(day()),
    [to, setTo] = useState(day()),
    [rows, setRows] = useState([]),
    [shifts, setShifts] = useState([]),
    [form, setForm] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    setRows(await api("/expenses?" + new URLSearchParams({ from, to })));
    setShifts((await api("/shifts")).filter((s) => !s.closed_at));
  }
  useEffect(() => {
    load().catch(onError);
  }, [from, to, refresh]);
  function create() {
    setError("");
    setForm({
      idempotency_key: uid(),
      category: "Ingredients",
      kind: "food_purchase",
      amount: "",
      description: "",
      payee: "",
      funding: "drawer",
      method_id: String(boot.methods.find((m) => m.is_cash)?.id || ""),
      shift_id: String(boot.shift?.id || ""),
      occurred_at: nowInput(),
    });
  }
  async function reverse(r) {
    const reason = prompt("Reason for reversing this expense?");
    if (!reason) return;
    let shift_id;
    if (r.funding === "drawer") {
      const answer = prompt(
        "Open shift ID receiving the returned cash:",
        boot.shift?.id || "",
      );
      if (!answer) return;
      shift_id = Number(answer);
    }
    try {
      await post(`/expenses/${r.id}/reverse`, { reason, shift_id });
      await load();
      notify("Expense reversed with an audit record.");
    } catch (e) {
      onError(e);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">OUTGOINGS</span>
          <h1>Expenses</h1>
          <p>
            Record operating costs and food purchases without mixing them with
            sales.
          </p>
        </div>
        <Button onClick={create}>
          <Plus size={18} />
          Record expense
        </Button>
      </div>
      <DateFilter {...{ from, to, setFrom, setTo }} />
      <section className="panel">
        <Table
          headers={[
            "Date",
            "Category / treatment",
            "Description / payee",
            "Amount",
            "Funding / method",
            "Created by",
            "",
          ]}
          rows={rows.map((r) => [
            stamp(r.occurred_at),
            <>
              {r.category}
              <br />
              <small>
                {r.kind === "operating" ? "Operating expense" : "Food purchase"}
              </small>
            </>,
            <>
              {r.description}
              <br />
              <small>{r.payee}</small>
            </>,
            pk(r.amount),
            `${r.funding} / ${r.method_name}`,
            r.creator,
            !r.reversal_of && !rows.some((x) => x.reversal_of === r.id) ? (
              <Button secondary onClick={() => reverse(r)}>
                Reverse
              </Button>
            ) : (
              <Badge>Reversal recorded</Badge>
            ),
          ])}
        />
      </section>
      <p className="muted fine">
        Shows the latest 200 records in the selected period. Full category
        totals are available in Reports. Owner withdrawals belong in Shifts &
        cash.
      </p>
      {form && (
        <Modal title="Record expense" onClose={() => setForm(null)}>
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await post("/expenses", {
                  ...form,
                  method_id: Number(form.method_id),
                  shift_id:
                    form.funding === "drawer" ? Number(form.shift_id) : null,
                  occurred_at: form.occurred_at + ":00+05:00",
                });
                setForm(null);
                await load();
                reload();
                notify("Expense recorded.");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {error && <div className="alert error">{error}</div>}
            <div className="form-grid">
              <Field
                label="Category"
                list="expense-categories"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                required
              />
              <datalist id="expense-categories">
                {[
                  "Ingredients",
                  "Food purchases",
                  "Salaries",
                  "Rent",
                  "Utilities",
                  "Cleaning",
                  "Maintenance",
                  "Miscellaneous",
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </datalist>
              <Select
                label="Accounting treatment"
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
              >
                <option value="food_purchase">Food purchase</option>
                <option value="operating">Operating expense</option>
              </Select>
              <Field
                label="Amount (PKR)"
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
              />
              <Field
                label="Date/time · Pakistan"
                type="datetime-local"
                value={form.occurred_at}
                onChange={(e) =>
                  setForm({ ...form, occurred_at: e.target.value })
                }
                required
              />
            </div>
            <Field
              label="Description"
              value={form.description}
              maxLength={500}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              required
            />
            <Field
              label="Payee (optional)"
              value={form.payee}
              onChange={(e) => setForm({ ...form, payee: e.target.value })}
            />
            <div className="form-grid">
              <Select
                label="Funding source"
                value={form.funding}
                onChange={(e) => setForm({ ...form, funding: e.target.value })}
              >
                <option value="drawer">Cashier drawer</option>
                <option value="bank">Bank / wallet account</option>
                <option value="owner">Other owner funds</option>
              </Select>
              <Select
                label="Payment method"
                value={form.method_id}
                onChange={(e) =>
                  setForm({ ...form, method_id: e.target.value })
                }
              >
                {boot.methods
                  .filter((m) => m.active)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </Select>
            </div>
            {form.funding === "drawer" && (
              <Select
                label="Open drawer shift"
                value={form.shift_id}
                onChange={(e) => setForm({ ...form, shift_id: e.target.value })}
                required
              >
                <option value="">Select shift</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.id} · {s.cashier_name}
                  </option>
                ))}
              </Select>
            )}
            <Button disabled={busy}>
              {busy ? "Saving…" : "Record expense"}
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Collection({ boot, notify, onError, refresh }) {
  const [reference, setReference] = useState(""),
    [ticket, setTicket] = useState(null),
    [queue, setQueue] = useState([]),
    [busy, setBusy] = useState(false),
    [quantities, setQuantities] = useState({}),
    [error, setError] = useState("");
  async function load() {
    setQueue(await api("/stall-queue"));
  }
  useEffect(() => {
    load().catch(onError);
    const timer = setInterval(() => load().catch(() => {}), 20000);
    return () => clearInterval(timer);
  }, [refresh]);
  async function find(value) {
    setBusy(true);
    setError("");
    try {
      setTicket(await api("/collection/" + encodeURIComponent(value.trim())));
      setReference(value.trim());
      setQuantities({});
    } catch (e) {
      setError(e.message);
      setTicket(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">FOOD COLLECTION</span>
          <h1>Stall collection</h1>
          <p>Enter a slip reference or use a keyboard barcode scanner.</p>
        </div>
        <Badge
          tone={boot.config.collection_mode === "digital" ? "green" : "amber"}
        >
          {boot.config.collection_mode === "digital"
            ? "Digital confirmation"
            : "Paper collection"}
        </Badge>
      </div>
      <form
        className="lookup-form panel"
        onSubmit={(e) => {
          e.preventDefault();
          find(reference);
        }}
      >
        <Field
          label="Collection reference"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="Scan or enter the slip code"
          required
        />
        <Button disabled={busy}>
          <Search size={18} />
          Find slip
        </Button>
      </form>
      {error && <div className="alert error">{error}</div>}
      {ticket && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{ticket.stall_name}</h2>
              <p>
                {ticket.order_number} · {stamp(ticket.created_at)}
              </p>
            </div>
            <Badge>{ticket.reference}</Badge>
          </div>
          <Table
            headers={[
              "Item",
              "Purchased",
              "Refunded",
              "Collected",
              "Remaining",
              "Confirm quantity",
              "",
            ]}
            rows={ticket.items.map((i) => {
              const remaining = Math.max(
                0,
                i.qty - i.refunded_qty - i.collected_qty,
              );
              return [
                <>
                  {i.name}
                  <br />
                  <small>{i.note}</small>
                </>,
                i.qty,
                i.refunded_qty,
                ticket.mode === "digital" ? i.collected_qty : "Unverified",
                remaining,
                <input
                  className="small-input"
                  aria-label={`Collect quantity for ${i.name}`}
                  type="number"
                  min="1"
                  max={remaining}
                  disabled={!remaining || ticket.mode !== "digital"}
                  value={quantities[i.id] ?? remaining}
                  onChange={(e) =>
                    setQuantities({ ...quantities, [i.id]: e.target.value })
                  }
                />,
                <Button
                  disabled={busy || !remaining || ticket.mode !== "digital"}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await post("/collection/" + ticket.reference, {
                        idempotency_key: uid(),
                        item_id: i.id,
                        qty: Number(quantities[i.id] ?? remaining),
                      });
                      await find(ticket.reference);
                      notify("Food collection recorded.");
                    } catch (e) {
                      setError(e.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <CheckCircle2 size={16} />
                  Collect
                </Button>,
              ];
            })}
          />
          {ticket.mode === "paper" && (
            <p className="panel-note">
              Retain or mark the customer’s paper slip. Digital collection is
              disabled, so handover is not verified in the application.
            </p>
          )}
        </section>
      )}
      <section className="panel">
        <div className="panel-head">
          <h2>Today’s latest slips</h2>
          <Button secondary onClick={() => load().catch(onError)}>
            Refresh
          </Button>
        </div>
        <Table
          headers={["Order", "Stall", "Time", "Reference", ""]}
          rows={queue.map((t) => [
            t.order_number,
            t.stall_name,
            stamp(t.created_at),
            t.reference,
            <Button secondary onClick={() => find(t.reference)}>
              Open
            </Button>,
          ])}
        />
      </section>
    </>
  );
}
