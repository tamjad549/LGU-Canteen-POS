let csrf = "";
export function setCsrf(value) {
  csrf = value;
}
export async function api(path, options = {}) {
  const method = options.method || "GET";
  if (method !== "GET" && !csrf) {
    const r = await fetch("/api/auth/csrf", { credentials: "same-origin" });
    const data = await r.json();
    csrf = data.csrf;
  }
  const res = await fetch("/api" + path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(method !== "GET" ? { "X-CSRF-Token": csrf } : {}),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || "Request failed.");
    err.status = res.status;
    throw err;
  }
  if (data.csrf) csrf = data.csrf;
  return data;
}
export const post = (url, body) => api(url, { method: "POST", body });
export const put = (url, body) => api(url, { method: "PUT", body });
export const pk = (cents = 0) =>
  new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 2,
  }).format(Number(cents) / 100);
export const amount = (cents = 0) => (Number(cents) / 100).toFixed(2);
export const day = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const stamp = (value) =>
  value
    ? new Intl.DateTimeFormat("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(
        new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z"),
      )
    : "—";
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
export const bool = (x) => !!Number(x);
