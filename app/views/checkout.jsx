"use client";
import { useEffect, useRef, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingBasket,
  Printer,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { api, post, pk, amount, uid } from "../client";
import { money, allocate, roundRatio } from "../../server/money";
import {
  Button,
  Field,
  Select,
  Check,
  Modal,
  Empty,
  Badge,
} from "../components";
export default function Checkout({ boot, reload, notify, online, onError }) {
  const [cart, setCart] = useState([]),
    [loaded, setLoaded] = useState(false),
    [search, setSearch] = useState(""),
    [stall, setStall] = useState(""),
    [category, setCategory] = useState(""),
    [discount, setDiscount] = useState("0"),
    [method, setMethod] = useState(""),
    [tendered, setTendered] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [reference, setReference] = useState(""),
    [note, setNote] = useState(""),
    [terminal, setTerminal] = useState(
      String(boot.terminals.find((t) => t.active)?.id || ""),
    ),
    [printMode, setPrintMode] = useState("browser"),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState(null),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [opening, setOpening] = useState("0"),
    [shiftModal, setShiftModal] = useState(false);
  const busyRef = useRef(false),
    storageKey = `lgu-cart-${boot.user.id}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (saved) {
        setCart(saved.cart || []);
        setPending(saved.pending || null);
        setTerminal(saved.terminal || terminal);
      }
    } catch {}
    setPrintMode(localStorage.getItem("lgu-print-mode") || "browser");
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded)
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ cart, pending, terminal }),
      );
  }, [cart, pending, terminal, loaded]);
  const selectedMethod = boot.methods.find((m) => String(m.id) === method),
    isCash = !!selectedMethod?.is_cash;
  const rows = cart
    .map((c) => ({ ...c, item: boot.items.find((i) => i.id === c.id) }))
    .filter((c) => c.item);
  let totals = { gross: 0, discount: 0, tax: 0, total: 0 };
  let totalsError = "";
  try {
    totals.gross = rows.reduce((s, c) => s + Number(c.item.price) * c.qty, 0);
    totals.discount = money(discount || "0");
    const allocated = allocate(
      Math.min(totals.discount, totals.gross),
      rows.map((c) => Number(c.item.price) * c.qty),
    );
    totals.tax = rows.reduce(
      (s, c, i) =>
        s +
        roundRatio(
          BigInt(Number(c.item.price) * c.qty - allocated[i]) *
            BigInt(money(boot.config.tax_percent || "0")),
          10000,
        ),
      0,
    );
    totals.total = totals.gross - totals.discount + totals.tax;
  } catch (e) {
    totalsError = e.message;
  }
  const visible = boot.items.filter(
    (i) =>
      i.active &&
      boot.stalls.some((s) => s.id === i.stall_id && s.active) &&
      (!stall || String(i.stall_id) === stall) &&
      (!category || String(i.category_id) === category) &&
      i.name.toLowerCase().includes(search.toLowerCase()),
  );
  function add(item) {
    if (pending || busy) return;
    const existing = cart.find((x) => x.id === item.id);
    if (item.track_stock && (existing?.qty || 0) >= item.stock) {
      setError("Available quantity reached.");
      return;
    }
    setCart(
      existing
        ? cart.map((x) => (x.id === item.id ? { ...x, qty: x.qty + 1 } : x))
        : [...cart, { id: item.id, qty: 1, note: "" }],
    );
    setError("");
  }
  function change(id, delta) {
    if (pending || busy) return;
    setCart(
      cart
        .map((x) => (x.id === id ? { ...x, qty: x.qty + delta } : x))
        .filter((x) => x.qty > 0),
    );
  }
  function finish(order) {
    setResult(order);
    setCart([]);
    setPending(null);
    setMethod("");
    setTendered("");
    setConfirmed(false);
    setReference("");
    setNote("");
    setDiscount("0");
    sessionStorage.removeItem(storageKey);
    reload().catch(onError);
  }
  async function pay(e) {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    let windowRef = null;
    try {
      if (!online) throw new Error("Reconnect before finalizing this order.");
      if (!boot.shift) throw new Error("Open your shift first.");
      if (totalsError && !pending) throw new Error(totalsError);
      if (!method && !pending) throw new Error("Select a payment method.");
      if (!isCash && !confirmed && !pending)
        throw new Error("Check receipt of payment and confirm it.");
      const payload = pending || {
        idempotency_key: uid(),
        terminal_id: Number(terminal),
        items: cart,
        discount: discount || "0",
        payment_method_id: Number(method),
        confirmed,
        tendered: tendered || "0",
        reference,
        note,
        payment_note: "",
        print_mode: printMode,
        expected_total: totals.total,
      };
      if (printMode === "browser")
        windowRef = window.open("about:blank", "lgu-receipt");
      setPending(payload);
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ cart, pending: payload, terminal }),
      );
      const order = await post("/orders", payload);
      finish(order);
      if (windowRef) windowRef.location.href = `/receipt/${order.id}?auto=1`;
      if (printMode === "agent" && !order.jobs.length)
        notify(
          "Sale saved. No automatic printer is configured; use Print receipt.",
        );
      else notify("Order saved successfully.");
    } catch (e) {
      windowRef?.close();
      setError(e.message);
      if (
        e.status === 400 ||
        e.status === 409 ||
        (e.status === 403 && e.message.includes("discount"))
      ) {
        setPending(null);
        reload().catch(() => {});
      }
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }
  async function checkPending() {
    if (!pending) return;
    setBusy(true);
    try {
      const o = await api("/orders/by-key/" + pending.idempotency_key);
      finish(o);
      notify("Recovered the saved order. Do not collect payment again.");
    } catch (e) {
      setError(
        e.status === 404
          ? "No committed sale was found. Use Retry original checkout to safely submit the same request."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">COUNTER WORKSPACE</span>
          <h1>Order puncher</h1>
        </div>
        <div className="heading-actions">
          <Badge tone={boot.shift ? "green" : "amber"}>
            {boot.shift ? `Shift #${boot.shift.id} open` : "No open shift"}
          </Badge>
          {!boot.shift && (
            <Button onClick={() => setShiftModal(true)}>Open shift</Button>
          )}
        </div>
      </div>
      <div className="pos-layout">
        <section className="menu-surface">
          <div className="menu-tools">
            <div className="search-box">
              <Search size={19} />
              <input
                aria-label="Search food items"
                placeholder="Search food or drinks…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              label="Counter"
              value={terminal}
              disabled={!!pending || busy}
              onChange={(e) => setTerminal(e.target.value)}
            >
              {boot.terminals
                .filter((t) => t.active)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </div>
          <div className="chips">
            <button
              className={!stall ? "selected" : ""}
              onClick={() => setStall("")}
            >
              All stalls
            </button>
            {boot.stalls
              .filter((s) => s.active)
              .map((s) => (
                <button
                  className={stall === String(s.id) ? "selected" : ""}
                  key={s.id}
                  onClick={() => setStall(String(s.id))}
                >
                  {s.name}
                </button>
              ))}
          </div>
          {boot.categories.some((c) => c.active) && (
            <div className="category-filter">
              <select
                aria-label="Filter by category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All categories</option>
                {boot.categories
                  .filter((c) => c.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
              <span>{visible.length} items</span>
            </div>
          )}
          <div className="item-grid">
            {visible.map((i) => {
              const disabled = !i.available || (i.track_stock && i.stock <= 0);
              const count = cart.find((x) => x.id === i.id)?.qty;
              return (
                <button
                  className={`food-item ${disabled ? "sold-out" : ""}`}
                  key={i.id}
                  disabled={disabled || !!pending || busy}
                  onClick={() => add(i)}
                >
                  <div className="food-top">
                    <span className="food-initial">
                      {i.name.slice(0, 2).toUpperCase()}
                    </span>
                    {count ? (
                      <span className="quantity-badge">{count}</span>
                    ) : (
                      <Plus size={18} />
                    )}
                  </div>
                  <strong>{i.name}</strong>
                  <small>
                    {boot.stalls.find((s) => s.id === i.stall_id)?.name}
                  </small>
                  <div className="food-bottom">
                    <b>{pk(i.price)}</b>
                    <span>
                      {disabled
                        ? "Sold out"
                        : i.track_stock
                          ? `${i.stock} left`
                          : "Available"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          {!visible.length && (
            <Empty title="No menu items">
              The owner can add food items under Menu & stalls.
            </Empty>
          )}
        </section>
        <form className="cart-panel" onSubmit={pay}>
          <div className="cart-title">
            <h2>Current order</h2>
            <span>{rows.reduce((s, r) => s + r.qty, 0)} items</span>
          </div>
          {error && (
            <div className="alert error" role="alert">
              {error}
            </div>
          )}
          {pending && (
            <div className="alert warning">
              <strong>Checkout needs confirmation</strong>
              <p>
                The request is preserved. Check whether it was saved before
                collecting payment again.
              </p>
              <Button
                type="button"
                secondary
                onClick={checkPending}
                disabled={busy}
              >
                Check saved order
              </Button>
            </div>
          )}
          <div className="cart-items">
            {rows.length ? (
              rows.map((c) => (
                <div className="cart-line" key={c.id}>
                  <div className="line-main">
                    <strong>{c.item.name}</strong>
                    <span>{pk(Number(c.item.price) * c.qty)}</span>
                  </div>
                  <div className="line-controls">
                    <span>{pk(c.item.price)} each</span>
                    <div className="stepper">
                      <button
                        type="button"
                        aria-label={`Reduce ${c.item.name}`}
                        disabled={busy || !!pending}
                        onClick={() => change(c.id, -1)}
                      >
                        <Minus size={15} />
                      </button>
                      <b>{c.qty}</b>
                      <button
                        type="button"
                        aria-label={`Add ${c.item.name}`}
                        disabled={busy || !!pending}
                        onClick={() => change(c.id, 1)}
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                  <input
                    className="item-note"
                    placeholder="Item note (optional)"
                    aria-label={`Note for ${c.item.name}`}
                    value={c.note}
                    maxLength={300}
                    disabled={busy || !!pending}
                    onChange={(e) =>
                      setCart(
                        cart.map((x) =>
                          x.id === c.id ? { ...x, note: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </div>
              ))
            ) : (
              <Empty title="Start with a food item">
                <ShoppingBasket size={32} />
                <span>Tap an item to add it to this order.</span>
              </Empty>
            )}
          </div>
          <div className="cart-bottom">
            <div className="total-line">
              <span>Subtotal</span>
              <span>{pk(totals.gross)}</span>
            </div>
            <div className="discount-line">
              <label htmlFor="discount">Discount (PKR)</label>
              <input
                id="discount"
                type="number"
                min="0"
                step="0.01"
                value={discount}
                disabled={busy || !!pending}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            {totalsError && !pending && (
              <div className="alert error" role="alert">
                {totalsError}
              </div>
            )}
            {Number(boot.config.tax_percent) > 0 && (
              <div className="total-line">
                <span>Tax ({boot.config.tax_percent}%)</span>
                <span>{pk(totals.tax)}</span>
              </div>
            )}
            <div className="grand-total">
              <span>Total payable</span>
              <strong>{pk(totals.total)}</strong>
            </div>
            <div className="payment-label">
              Select payment method <span>*</span>
            </div>
            <div className="payment-buttons">
              {boot.methods
                .filter((m) => m.active)
                .map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    disabled={busy || !!pending}
                    className={method === String(m.id) ? "selected" : ""}
                    onClick={() => {
                      setMethod(String(m.id));
                      setConfirmed(false);
                      setTendered("");
                    }}
                  >
                    {m.name}
                  </button>
                ))}
            </div>
            {isCash ? (
              <>
                <Field
                  label="Cash received (PKR)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={tendered}
                  disabled={busy || !!pending}
                  onChange={(e) => setTendered(e.target.value)}
                  required
                />
                <div className="change-line">
                  <span>Change</span>
                  <strong>
                    {pk(
                      Math.max(
                        0,
                        Math.round(Number(tendered || 0) * 100) - totals.total,
                      ),
                    )}
                  </strong>
                </div>
              </>
            ) : (
              method && (
                <>
                  <Field
                    label="Transaction reference (optional)"
                    value={reference}
                    maxLength={120}
                    disabled={busy || !!pending}
                    onChange={(e) => setReference(e.target.value)}
                  />
                  <Check
                    label="I checked receipt of payment in the receiving account."
                    checked={confirmed}
                    disabled={busy || !!pending}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />
                  <small className="muted">
                    Manually confirmed · no app integration
                  </small>
                </>
              )
            )}
            <Field
              label="Order note (optional)"
              value={note}
              maxLength={500}
              disabled={busy || !!pending}
              onChange={(e) => setNote(e.target.value)}
            />
            <Select
              label="Receipt printing"
              value={printMode}
              disabled={busy}
              onChange={(e) => {
                setPrintMode(e.target.value);
                localStorage.setItem("lgu-print-mode", e.target.value);
              }}
            >
              <option value="browser">Browser / print dialog</option>
              <option value="agent">Automatic printer agent</option>
            </Select>
            <Button
              className="pay-button"
              disabled={
                busy ||
                !online ||
                !boot.shift ||
                !rows.length ||
                (!!totalsError && !pending)
              }
            >
              <Printer size={20} />
              {busy
                ? "Saving order…"
                : pending
                  ? "Retry original checkout"
                  : "Pay & Print"}
              <ArrowRight size={19} />
            </Button>
            {!!rows.length && !pending && (
              <button
                type="button"
                className="text-button clear-cart"
                disabled={busy}
                onClick={() => {
                  if (confirm("Clear this unpaid cart?")) setCart([]);
                }}
              >
                <Trash2 size={15} />
                Clear unpaid cart
              </button>
            )}
          </div>
        </form>
      </div>
      {shiftModal && (
        <Modal title="Open your shift" onClose={() => setShiftModal(false)}>
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await post("/shifts", { opening_cash: opening });
                await reload();
                setShiftModal(false);
                notify("Shift opened.");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <p>Count the cash already in your drawer before taking orders.</p>
            <Field
              label="Opening cash (PKR)"
              type="number"
              min="0"
              step="0.01"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
              required
            />
            <Button disabled={busy}>Open shift</Button>
          </form>
        </Modal>
      )}
      {result && (
        <Modal title="Order saved" onClose={() => setResult(null)}>
          <div className="success-order">
            <CheckCircle2 size={42} />
            <span>Collection token</span>
            <strong>{String(result.token_number).padStart(4, "0")}</strong>
            <p>{result.order_number}</p>
            <h3>
              {pk(result.total)} · {result.payment.method_name}
            </h3>
            <p>
              {result.tickets.length} stall{" "}
              {result.tickets.length === 1 ? "slip" : "slips"} ·{" "}
              {result.jobs.length
                ? "Print jobs queued"
                : "Browser printing available"}
            </p>
            <a
              className="button"
              target="_blank"
              href={`/receipt/${result.id}?auto=1`}
            >
              <Printer size={18} />
              Print receipt & slips
            </a>
            <Button secondary onClick={() => setResult(null)}>
              Next customer
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
