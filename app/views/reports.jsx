"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, Wallet, ReceiptText, Printer } from "lucide-react";
import { api, pk, day, stamp } from "../client";
import {
  Button,
  Field,
  Select,
  DateFilter,
  Export,
  Stat,
  Table,
  Loading,
  Badge,
  Empty,
} from "../components";
export function useReport(from, to, refresh, extra = {}) {
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const query = new URLSearchParams({ from, to, ...extra }).toString();
  useEffect(() => {
    let current = true;
    setError("");
    api("/reports?" + query)
      .then((d) => {
        if (current) setData(d);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [query, refresh]);
  return { data, error };
}
export function Dashboard({ boot, refresh }) {
  const { data, error } = useReport(day(), day(), refresh);
  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <Loading />;
  const s = data.summary;
  const noncash = data.collections
    .filter((m) => !m.is_cash)
    .reduce((n, m) => n + m.net, 0);
  const max = Math.max(1, ...data.stalls.map((x) => x.net_sales));
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{day()} · ASIA/KARACHI</span>
          <h1>Your canteen, today</h1>
          <p>Sales, collections, and the cost of running your day.</p>
        </div>
        <a className="button" href="#checkout">
          New order <ArrowUpRight size={18} />
        </a>
      </div>
      <div className="stat-grid">
        <Stat
          label="Net sales · before tax"
          value={pk(s.net_sales)}
          detail={`${s.orders} paid orders`}
          accent
        />
        <Stat
          label="Cash collections · net"
          value={pk(
            data.collections
              .filter((m) => m.is_cash)
              .reduce((n, m) => n + m.net, 0),
          )}
          detail="After cash refunds"
        />
        <Stat
          label="App & bank collections · net"
          value={pk(noncash)}
          detail="Recorded manually"
        />
        <Stat
          label="Expenses recorded"
          value={pk(s.total_expenses)}
          detail="Operating + food purchases"
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Collections by method</h2>
              <p className="muted">Recorded collections, not wallet balances</p>
            </div>
            <Wallet size={22} />
          </div>
          <div className="collection-list">
            {data.collections
              .filter((m) => m.active || m.gross || m.refunds)
              .map((m) => (
                <div key={m.id}>
                  <span className="method-mark">{m.name.slice(0, 1)}</span>
                  <div>
                    <strong>{m.name}</strong>
                    <small>{m.transactions} payments</small>
                  </div>
                  <b>{pk(m.net)}</b>
                </div>
              ))}
          </div>
          <a className="panel-link" href="#payments">
            View payment records <ArrowUpRight size={16} />
          </a>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Sales by stall</h2>
              <p className="muted">Net sales excluding tax</p>
            </div>
            <ReceiptText size={22} />
          </div>
          {data.stalls.length ? (
            <div className="bars">
              {data.stalls.map((s) => (
                <div key={s.id}>
                  <div>
                    <strong>{s.name}</strong>
                    <span>{pk(s.net_sales)}</span>
                  </div>
                  <div className="bar-track">
                    <span
                      style={{
                        width: (Math.max(0, s.net_sales) / max) * 100 + "%",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Your first sale starts the picture">
              Stall totals appear here after checkout.
            </Empty>
          )}
        </section>
      </div>
      <section className="panel">
        <div className="panel-head">
          <h2>Top items today</h2>
          <a href="#reports">
            All reports <ArrowUpRight size={16} />
          </a>
        </div>
        <Table
          headers={["Item", "Stall", "Sold", "Refunded", "Net sales"]}
          rows={data.items
            .slice(0, 6)
            .map((i) => [
              <strong>{i.name}</strong>,
              i.stall_name,
              i.qty,
              i.refund_qty,
              pk(i.net_sales),
            ])}
        />
      </section>
      <div className="insight-row">
        <span>
          <Printer size={18} />
          {boot.printers.filter((p) => p.active).length} configured printers
        </span>
        <span>
          {boot.config.collection_mode === "digital"
            ? "Digital stall collection enabled"
            : "Paper slip collection enabled"}
        </span>
        <span>Business currency: PKR</span>
      </div>
    </>
  );
}
export function Payments({ boot, refresh, onError }) {
  const [from, setFrom] = useState(day()),
    [to, setTo] = useState(day()),
    [method, setMethod] = useState(""),
    [cashier, setCashier] = useState(""),
    [shift, setShift] = useState(""),
    [users, setUsers] = useState([]),
    [ledger, setLedger] = useState([]),
    [page, setPage] = useState(1);
  const extra = {
    ...(cashier ? { cashier_id: cashier } : {}),
    ...(shift ? { shift_id: shift } : {}),
  };
  const { data, error } = useReport(from, to, refresh, extra);
  const query = {
    from,
    to,
    ...extra,
    ...(method ? { method_id: method } : {}),
  };
  useEffect(() => {
    api("/admin/users").then(setUsers).catch(onError);
  }, []);
  useEffect(() => {
    let current = true;
    api("/payment-ledger?" + new URLSearchParams({ ...query, page }))
      .then((d) => {
        if (current) setLedger(d);
      })
      .catch(onError);
    return () => {
      current = false;
    };
  }, [from, to, method, cashier, shift, page, refresh]);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">MONEY RECORDS</span>
          <h1>Payment collections</h1>
          <p>Separate records for cash, wallets, and bank transfers.</p>
        </div>
        <Export type="payments" query={query} />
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
        <Select
          label="Cashier / refund actor"
          value={cashier}
          onChange={(e) => {
            setCashier(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All employees</option>
          {users.map((u) => (
            <option value={u.id} key={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
        <Field
          label="Shift ID (optional)"
          type="number"
          min="1"
          value={shift}
          onChange={(e) => {
            setShift(e.target.value);
            setPage(1);
          }}
        />
      </DateFilter>
      {error && <div className="alert error">{error}</div>}
      {data ? (
        <>
          <div className="stat-grid">
            <Stat
              accent
              label="Overall net collections"
              value={pk(data.collections.reduce((n, m) => n + m.net, 0))}
            />
            <Stat
              label="Cash · net"
              value={pk(
                data.collections
                  .filter((m) => m.is_cash)
                  .reduce((n, m) => n + m.net, 0),
              )}
            />
            <Stat
              label="Apps & banks · net"
              value={pk(
                data.collections
                  .filter((m) => !m.is_cash)
                  .reduce((n, m) => n + m.net, 0),
              )}
            />
            <Stat
              label="Refunds paid"
              value={pk(data.collections.reduce((n, m) => n + m.refunds, 0))}
            />
          </div>
          <section className="panel">
            <div className="panel-head">
              <h2>Method summary</h2>
              <Export type="collections" query={{ from, to, ...extra }} />
            </div>
            <Table
              headers={[
                "Payment method",
                "Collections",
                "Refunds through method",
                "Net collections",
                "Payments",
              ]}
              rows={data.collections
                .filter((m) => m.active || m.gross || m.refunds)
                .map((m) => [
                  <strong>{m.name}</strong>,
                  pk(m.gross),
                  pk(m.refunds),
                  <strong>{pk(m.net)}</strong>,
                  m.transactions,
                ])}
            />
          </section>
        </>
      ) : (
        <Loading />
      )}
      <section className="panel">
        <div className="panel-head">
          <h2>Transaction ledger</h2>
          <Select
            label="Filter method"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All methods</option>
            {boot.methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
        <Table
          headers={[
            "Date & time",
            "Order",
            "Method at transaction",
            "Type",
            "Amount",
            "Employee / shift",
            "Reference",
          ]}
          rows={ledger.map((p) => [
            stamp(p.created_at),
            p.order_number,
            p.method_name,
            <Badge tone={p.type === "refund" ? "amber" : "green"}>
              {p.type}
            </Badge>,
            pk(p.amount),
            `${p.cashier_name} / ${p.shift_id || "—"}`,
            p.reference || "—",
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
            disabled={ledger.length < 100}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </section>
      <p className="muted fine">
        Payments are manually confirmed. These records do not include account
        opening balances, external deposits, provider fees, or wallet
        withdrawals.
      </p>
    </>
  );
}
export function Reports({ refresh }) {
  const [from, setFrom] = useState(day()),
    [to, setTo] = useState(day());
  const { data, error } = useReport(from, to, refresh);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">OWNER REPORTING</span>
          <h1>Sales & performance</h1>
          <p>
            Profit estimates and operational totals for your selected period.
          </p>
        </div>
        <Button secondary onClick={() => window.print()}>
          <Printer size={17} />
          Print report
        </Button>
      </div>
      <DateFilter {...{ from, to, setFrom, setTo }}>
        <Export type="summary" query={{ from, to }} />
      </DateFilter>
      {error && <div className="alert error">{error}</div>}
      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="stat-grid">
            <Stat
              accent
              label="Net sales excluding tax"
              value={pk(data.summary.net_sales)}
            />
            <Stat
              label="Estimated cost of goods"
              value={pk(data.summary.estimated_cogs)}
            />
            <Stat
              label="Estimated gross profit"
              value={pk(data.summary.estimated_gross_profit)}
            />
            <Stat
              label="Estimated operating profit"
              value={pk(data.summary.estimated_operating_profit)}
            />
          </div>
          {data.summary.missing_cost_qty > 0 && (
            <div className="alert warning">
              Costs are missing for {data.summary.missing_cost_qty} of{" "}
              {data.summary.sold_qty} sold units. Profit estimates are
              incomplete and may be overstated.
            </div>
          )}
          <section className="panel">
            <div className="panel-head">
              <h2>Profit reconciliation</h2>
            </div>
            <Table
              headers={["Metric", "Amount"]}
              rows={[
                ["Gross item sales", pk(data.summary.gross)],
                ["Less discounts", pk(data.summary.discounts)],
                ["Refunds including tax", pk(data.summary.refunds)],
                ["Net sales excluding tax", pk(data.summary.net_sales)],
                ["Net tax collected (separate)", pk(data.summary.tax)],
                [
                  "Estimated cost of goods sold",
                  pk(data.summary.estimated_cogs),
                ],
                ["Operating expenses", pk(data.summary.operating_expenses)],
                [
                  "Estimated operating profit",
                  pk(data.summary.estimated_operating_profit),
                ],
                [
                  "Food purchases (cash spending; not subtracted twice)",
                  pk(data.summary.food_purchases),
                ],
              ]}
            />
            <p className="panel-note">
              Costs are captured when a sale is made. Refunds reverse estimated
              cost only when food is explicitly restocked. This is an
              operational estimate, not a full accounting statement.
            </p>
          </section>
          <section className="panel">
            <div className="panel-head">
              <h2>Item performance</h2>
              <Export type="items" query={{ from, to }} />
            </div>
            <Table
              headers={[
                "Item",
                "Stall",
                "Sold",
                "Refunded",
                "Net sales",
                "Estimated cost",
              ]}
              rows={data.items.map((i) => [
                i.name,
                i.stall_name,
                i.qty,
                i.refund_qty,
                pk(i.net_sales),
                pk(i.cogs),
              ])}
            />
          </section>
          <div className="dashboard-grid">
            <section className="panel">
              <div className="panel-head">
                <h2>Stalls</h2>
                <Export type="stalls" query={{ from, to }} />
              </div>
              <Table
                headers={["Stall", "Net units", "Net sales"]}
                rows={data.stalls.map((s) => [s.name, s.qty, pk(s.net_sales)])}
              />
            </section>
            <section className="panel">
              <div className="panel-head">
                <h2>Cashier sales</h2>
              </div>
              <Table
                headers={["Cashier", "Orders", "Original sales incl. tax"]}
                rows={data.cashiers.map((c) => [c.name, c.orders, pk(c.total)])}
              />
            </section>
          </div>
          <div className="dashboard-grid">
            <section className="panel">
              <div className="panel-head">
                <h2>Hourly sales</h2>
              </div>
              <Table
                headers={["Hour · Pakistan time", "Sales incl. tax"]}
                rows={data.hourly.map((h) => [
                  `${String(h.hour).padStart(2, "0")}:00`,
                  pk(h.total),
                ])}
              />
            </section>
            <section className="panel">
              <div className="panel-head">
                <h2>Expense categories</h2>
                <Export type="expenses" query={{ from, to }} />
              </div>
              <Table
                headers={["Category", "Treatment", "Amount"]}
                rows={data.expenseCategories.map((e) => [
                  e.category,
                  e.kind === "operating" ? "Operating" : "Food purchase",
                  pk(e.amount),
                ])}
              />
            </section>
          </div>
        </>
      )}
    </>
  );
}
