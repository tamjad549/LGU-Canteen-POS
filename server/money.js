const MAX = 10000000000;
function money(value, label = "Amount") {
  const text = String(value ?? "").trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text))
    throw Object.assign(
      new Error(
        `${label} must be a positive number with at most two decimal places.`,
      ),
      { status: 400 },
    );
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > MAX)
    throw Object.assign(new Error(`${label} is too large.`), { status: 400 });
  return cents;
}
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum) return weights.map(() => 0);
  const parts = weights.map((w, i) => ({
    i,
    n: Number((BigInt(total) * BigInt(w)) / BigInt(sum)),
    r: (BigInt(total) * BigInt(w)) % BigInt(sum),
  }));
  let left = total - parts.reduce((a, b) => a + b.n, 0);
  const sorted = [...parts].sort((a, b) =>
    a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1,
  );
  for (let i = 0; i < left; i++) sorted[i].n++;
  return parts.map((x) => x.n);
}
function roundRatio(numerator, denominator) {
  return Number(
    (BigInt(numerator) * 2n + BigInt(denominator)) / (2n * BigInt(denominator)),
  );
}
function businessDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
function dateBounds(from = businessDate(), to = from) {
  const valid = (d) =>
    /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    !Number.isNaN(Date.parse(d + "T00:00:00+05:00")) &&
    new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
  if (!valid(from) || !valid(to) || from > to)
    throw Object.assign(new Error("Choose a valid date range."), {
      status: 400,
    });
  return [
    new Date(from + "T00:00:00+05:00"),
    new Date(new Date(to + "T00:00:00+05:00").getTime() + 86400000),
  ];
}
function csv(rows) {
  if (!rows.length) return "";
  const cell = (x) => {
    let s = x == null ? "" : String(x);
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const keys = Object.keys(rows[0]);
  return (
    "\uFEFF" +
    [keys, ...rows.map((r) => keys.map((k) => r[k]))]
      .map((r) => r.map(cell).join(","))
      .join("\r\n")
  );
}
module.exports = { money, allocate, roundRatio, businessDate, dateBounds, csv };
