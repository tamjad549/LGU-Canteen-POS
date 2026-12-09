"use client";
import { useEffect, useState } from "react";
import AgentAccess from "./agent-access";
import {
  LayoutDashboard,
  ShoppingBasket,
  ReceiptText,
  Wallet,
  ArrowLeftRight,
  UtensilsCrossed,
  Users,
  Settings,
  Printer,
  ClipboardList,
  LogOut,
  RefreshCw,
  Menu,
  KeyRound,
  Store,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import { api, post, setCsrf, day, stamp } from "./client";
import { Button, Field, Loading, Modal } from "./components";
import Checkout from "./views/checkout";
import { Dashboard, Payments, Reports } from "./views/reports";
import { Orders, Shifts, Expenses, Collection } from "./views/operations";
import {
  Catalog,
  UsersView,
  SettingsView,
  PrintersView,
  AuditView,
} from "./views/admin";
const routes = [
  ["dashboard", "Overview", LayoutDashboard, ["OWNER"]],
  ["checkout", "Order puncher", ShoppingBasket, ["OWNER", "CASHIER"]],
  ["orders", "Orders & receipts", ReceiptText, ["OWNER", "CASHIER"]],
  ["payments", "Payment collections", Wallet, ["OWNER"]],
  ["shifts", "Shifts & cash", ArrowLeftRight, ["OWNER", "CASHIER"]],
  ["expenses", "Expenses", ClipboardList, ["OWNER"]],
  ["reports", "Reports", LayoutDashboard, ["OWNER"]],
  ["collection", "Stall collection", Store, ["OWNER", "STALL"]],
  ["catalog", "Menu & stalls", UtensilsCrossed, ["OWNER"]],
  ["users", "Team access", Users, ["OWNER"]],
  ["printers", "Printing", Printer, ["OWNER"]],
  ["audit", "Audit log", ShieldCheck, ["OWNER"]],
  ["settings", "Settings", Settings, ["OWNER"]],
];
export default function POSApp() {
  const [boot, setBoot] = useState(null),
    [checking, setChecking] = useState(true),
    [page, setPage] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [online, setOnline] = useState(true),
    [menu, setMenu] = useState(false),
    [password, setPassword] = useState(false),
    [refresh, setRefresh] = useState(0);
  async function reload() {
    const b = await api("/bootstrap");
    setBoot(b);
    setRefresh((x) => x + 1);
    return b;
  }
  function notify(message) {
    setNotice(message);
    setTimeout(() => setNotice(""), 6000);
  }
  useEffect(() => {
    api("/auth/me")
      .then(async (data) => {
        setCsrf(data.csrf);
        const b = await reload();
        const requested = location.hash.slice(1);
        setPage(
          routes.some((r) => r[0] === requested && r[3].includes(b.user.role))
            ? requested
            : b.user.role === "OWNER"
              ? "dashboard"
              : b.user.role === "STALL"
                ? "collection"
                : "checkout",
        );
      })
      .catch((e) => {
        if (e.status !== 401) setError(e.message);
      })
      .finally(() => setChecking(false));
    if ("serviceWorker" in navigator && window.isSecureContext)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    const ping = () =>
      fetch("/api/health", { cache: "no-store" })
        .then((r) => setOnline(r.ok))
        .catch(() => setOnline(false));
    const timer = setInterval(ping, 15000);
    window.addEventListener("online", ping);
    window.addEventListener("offline", ping);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", ping);
      window.removeEventListener("offline", ping);
    };
  }, []);
  useEffect(() => {
    const change = () => {
      if (
        boot &&
        routes.some(
          (r) =>
            r[0] === location.hash.slice(1) && r[3].includes(boot.user.role),
        )
      )
        setPage(location.hash.slice(1));
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [boot]);
  async function login(user) {
    try {
      const b = await reload();
      setPage(
        b.user.role === "OWNER"
          ? "dashboard"
          : b.user.role === "STALL"
            ? "collection"
            : "checkout",
      );
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  async function logout() {
    try {
      await post("/auth/logout", {});
      sessionStorage.clear();
      setBoot(null);
      setPage("");
      setCsrf("");
      location.hash = "";
    } catch (e) {
      setError(e.message);
    }
  }
  const props = {
    boot,
    reload,
    notify,
    online,
    refresh,
    onError: (e) => setError(e.message || e),
  };
  if (checking)
    return (
      <div className="splash">
        <Loading />
      </div>
    );
  if (!boot) return <Login onLogin={login} externalError={error} />;
  const views = {
    dashboard: Dashboard,
    checkout: Checkout,
    orders: Orders,
    payments: Payments,
    shifts: Shifts,
    expenses: Expenses,
    reports: Reports,
    collection: Collection,
    catalog: Catalog,
    users: UsersView,
    printers: PrintersView,
    audit: AuditView,
    settings: SettingsView,
  };
  const View = views[page] || Dashboard;
  return (
    <div className="app-shell">
      <AgentAccess user={boot.user} />
      <aside className={`sidebar ${menu ? "open" : ""}`}>
        <div className="brand">
          <span className="brand-symbol">
            <UtensilsCrossed size={24} />
          </span>
          <div>
            <strong>LGU Canteen</strong>
            <small>Orders & accounts</small>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {routes
            .filter((r) => r[3].includes(boot.user.role))
            .map(([key, label, Icon]) => (
              <a
                key={key}
                href={"#" + key}
                className={page === key ? "active" : ""}
                onClick={() => {
                  setPage(key);
                  setMenu(false);
                  setError("");
                }}
              >
                <Icon size={19} />
                {label}
              </a>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">{boot.user.name.slice(0, 1)}</div>
          <div className="user-name">
            <strong>{boot.user.name}</strong>
            <small>
              {boot.user.role === "OWNER"
                ? "Owner access"
                : boot.user.role === "STALL"
                  ? "Stall operator"
                  : "Cashier"}
            </small>
          </div>
          <button title="Sign out" aria-label="Sign out" onClick={logout}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      {menu && (
        <button
          className="sidebar-shade"
          aria-label="Close menu"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="workspace">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            Canteen <span>/</span>{" "}
            <strong>{routes.find((r) => r[0] === page)?.[1]}</strong>
          </div>
          <div className="top-actions">
            <span className={`connection ${!online ? "bad" : ""}`}>
              {online ? "Server connected" : "Connection lost"}
            </span>
            <button
              className="icon-button"
              title="Refresh data"
              aria-label="Refresh data"
              onClick={() =>
                reload()
                  .then(() => notify("Data refreshed."))
                  .catch(props.onError)
              }
            >
              <RefreshCw size={18} />
            </button>
            <button
              className="icon-button"
              title="Change password"
              aria-label="Change password"
              onClick={() => setPassword(true)}
            >
              <KeyRound size={18} />
            </button>
          </div>
        </header>
        {!online && (
          <div className="connection-banner">
            <WifiOff size={19} /> The server is unavailable. Reconnect before
            finalizing an order.
          </div>
        )}
        {error && (
          <div className="alert error" role="alert">
            {error}
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        <main
          className={
            page === "checkout" ? "content checkout-content" : "content"
          }
        >
          <View {...props} />
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {password && (
        <Password onClose={() => setPassword(false)} notify={notify} />
      )}
    </div>
  );
}
function Login({ onLogin, externalError }) {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [show, setShow] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/auth/login", { username, password });
      await onLogin();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <div className="login-brand">
        <span className="brand-symbol">
          <UtensilsCrossed size={34} />
        </span>
        <h1>LGU Canteen POS</h1>
        <p>
          Every order. Every collection.
          <br />A clear record of your day.
        </p>
        <div className="login-feature">
          <ReceiptText />
          <span>Fast orders and stall slips</span>
        </div>
        <div className="login-feature">
          <Wallet />
          <span>Separate cash and app collections</span>
        </div>
        <div className="login-feature">
          <ShieldCheck />
          <span>Access for your team</span>
        </div>
      </div>
      <form className="login-card" onSubmit={submit}>
        <span className="eyebrow">WELCOME BACK</span>
        <h2>Sign in to your workspace</h2>
        <p className="muted">Use the account created by your canteen owner.</p>
        {(error || externalError) && (
          <div className="alert error">{error || externalError}</div>
        )}
        <Field
          label="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          required
        />
        <Field
          label="Password"
          type={show ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        <label className="check">
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => setShow(e.target.checked)}
          />
          Show password
        </label>
        <Button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        <p className="setup-note">
          First installation? Run <code>npm run setup</code> on the host
          computer to create the owner account.
        </p>
      </form>
    </div>
  );
}
function Password({ onClose, notify }) {
  const [current, setCurrent] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal title="Change password" onClose={onClose}>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await post("/auth/password", { current, password });
            notify("Password updated.");
            onClose();
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {error && <div className="alert error">{error}</div>}
        <Field
          label="Current password"
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
        />
        <Field
          label="New password"
          type="password"
          minLength={12}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 12 characters."
          required
        />
        <Button disabled={busy}>Update password</Button>
      </form>
    </Modal>
  );
}
