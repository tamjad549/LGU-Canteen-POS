"use client";
import { useEffect, useState, use } from "react";
import QRCode from "qrcode";
import { api, pk, stamp } from "../../client";
export default function ReceiptPage({ params }) {
  const { id } = use(params);
  const [order, setOrder] = useState(null),
    [error, setError] = useState(""),
    [codes, setCodes] = useState({}),
    [reprint, setReprint] = useState(false),
    [width, setWidth] = useState("80");
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    setReprint(query.has("reprint"));
    api("/orders/" + id)
      .then(async (o) => {
        const qr = {};
        for (const t of o.tickets)
          qr[t.reference] = await QRCode.toDataURL(t.reference, {
            width: 150,
            margin: 1,
            errorCorrectionLevel: "M",
          });
        setCodes(qr);
        setOrder(o);
        setWidth(o.config.paper_width);
        if (query.get("auto") === "1") setTimeout(() => window.print(), 700);
      })
      .catch((e) => setError(e.message));
  }, [id]);
  if (error)
    return (
      <div className="receipt-error">
        <h1>Receipt unavailable</h1>
        <p>{error}</p>
        <a href="/">Return to sign in</a>
      </div>
    );
  if (!order) return <p className="receipt-error">Loading saved receipt…</p>;
  return (
    <div className="receipt-page" style={{ "--paper-width": width + "mm" }}>
      <style>{`@media print { @page { size: ${width}mm auto; margin: 0; } }`}</style>
      <div className="receipt-toolbar">
        <button onClick={() => window.print()}>Print receipt & slips</button>
        <label>
          Paper width{" "}
          <select value={width} onChange={(e) => setWidth(e.target.value)}>
            <option value="80">80 mm</option>
            <option value="58">58 mm</option>
          </select>
        </label>
        <a href="/">Back to POS</a>
        <p>
          Opening the print dialog does not confirm paper output. For another
          copy, use the audited reprint action in Orders.
        </p>
      </div>
      {order.config.print_customer === "true" && (
        <article className="thermal-receipt">
          <header>
            <h2>{order.config.business_name}</h2>
            <b>CUSTOMER RECEIPT</b>
            {reprint && <h3>REPRINT</h3>}
            <div className="thermal-token">
              {String(order.token_number).padStart(4, "0")}
            </div>
            <p>
              {order.order_number}
              <br />
              {stamp(order.created_at)}
              <br />
              {order.cashier_name} · {order.terminal_name}
            </p>
          </header>
          <hr />
          {order.items.map((i) => (
            <div className="thermal-item" key={i.id}>
              <b>{i.name}</b>
              <div>
                <span>
                  {i.qty} × {pk(i.price)}
                </span>
                <span>{pk(i.gross)}</span>
              </div>
            </div>
          ))}
          <hr />
          <div className="thermal-row">
            <span>Subtotal</span>
            <span>{pk(order.gross)}</span>
          </div>
          {Number(order.discount) > 0 && (
            <div className="thermal-row">
              <span>Discount</span>
              <span>−{pk(order.discount)}</span>
            </div>
          )}
          {Number(order.tax) > 0 && (
            <div className="thermal-row">
              <span>Tax</span>
              <span>{pk(order.tax)}</span>
            </div>
          )}
          <div className="thermal-row thermal-total">
            <b>PAID TOTAL</b>
            <b>{pk(order.total)}</b>
          </div>
          <div className="thermal-row">
            <span>Payment</span>
            <b>{order.payment.method_name}</b>
          </div>
          {!!order.payment.is_cash && (
            <>
              <div className="thermal-row">
                <span>Received</span>
                <span>{pk(order.payment.tendered)}</span>
              </div>
              <div className="thermal-row">
                <span>Change</span>
                <span>{pk(order.payment.change_given)}</span>
              </div>
            </>
          )}
          {order.payment.reference && (
            <p>Reference: {order.payment.reference}</p>
          )}
          {Number(order.refunded) > 0 && (
            <h3>Refunded: {pk(order.refunded)}</h3>
          )}
          <hr />
          <p className="thermal-footer">
            {order.config.receipt_footer}
            <br />
            Customer receipt is not a separate collection entitlement.
          </p>
        </article>
      )}
      {order.config.print_stalls === "true" &&
        order.tickets.map((t) => {
          const items = order.items.filter((i) => i.stall_id === t.stall_id);
          return (
            <article className="thermal-receipt stall-slip" key={t.id}>
              <header>
                <h2>{order.config.business_name}</h2>
                <b>FOOD COLLECTION SLIP</b>
                {reprint && <h3>REPRINT</h3>}
                <h1>{items[0]?.stall_name}</h1>
                <div className="thermal-token">
                  {String(order.token_number).padStart(4, "0")}
                </div>
                <p>
                  {order.order_number}
                  <br />
                  {stamp(order.created_at)}
                  <br />
                  Cashier: {order.cashier_name}
                </p>
              </header>
              <hr />
              {items.map((i) => (
                <div className="thermal-item" key={i.id}>
                  <b>
                    {i.qty} × {i.name}
                  </b>
                  {i.note && <p>{i.note}</p>}
                  {!!i.refunded_qty && <p>Refunded qty: {i.refunded_qty}</p>}
                  {order.config.collection_mode === "digital" && (
                    <p>
                      Collected: {i.collected_qty} · Remaining:{" "}
                      {Math.max(0, i.qty - i.refunded_qty - i.collected_qty)}
                    </p>
                  )}
                </div>
              ))}
              <hr />
              {order.note && <p>Order note: {order.note}</p>}
              <div className="thermal-qr">
                <img
                  src={codes[t.reference]}
                  width={130}
                  height={130}
                  alt="Collection reference QR"
                />
                <strong>{t.reference}</strong>
              </div>
              <p className="thermal-footer">
                Present this slip at {items[0]?.stall_name}.<br />A reprint does
                not create a new collection entitlement.
              </p>
            </article>
          );
        })}
      {order.config.print_customer !== "true" &&
        order.config.print_stalls !== "true" && (
          <p className="receipt-error">
            Both receipt types are disabled. Enable them in Settings.
          </p>
        )}
    </div>
  );
}
