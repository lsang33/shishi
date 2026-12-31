export const dayStart = (t) => {
  const d = new Date(t);
  return d.setHours(0, 0, 0, 0);
};
export const shift = (t, n) => {
  const d = new Date(t);
  return d.setDate(d.getDate() + n);
};
export const day = (t) => [dayStart(t), shift(dayStart(t), 1)];
export const pad = (n) => String(n).padStart(2, '0');
export function key(t) {
  const d = new Date(t);
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
}
export function periods(t) {
  const d = new Date(t),
    y = d.getFullYear(),
    m = d.getMonth(),
    w = shift(dayStart(t), -((d.getDay() + 6) % 7));
  return {
    week: [w, shift(w, 7)],
    month: [+new Date(y, m, 1), +new Date(y, m + 1, 1)],
    year: [+new Date(y, 0, 1), +new Date(y + 1, 0, 1)],
  };
}
export function sum(rows, [lo, hi]) {
  let end = lo,
    total = 0;
  for (const r of rows
    .filter((r) => r.start < hi && r.end > lo)
    .sort((a, b) => a.start - b.start)) {
    total += Math.max(0, Math.min(hi, r.end) - Math.max(end, r.start));
    end = Math.max(end, r.end);
  }
  return total;
}
export function byApp(rows, span) {
  const groups = new Map();
  for (const r of rows) {
    if (!groups.has(r.app)) groups.set(r.app, []);
    groups.get(r.app).push(r);
  }
  return [...groups]
    .map(([k, v]) => [k, sum(v, span)])
    .filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1]);
}
export const label = (s) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= 32 && !/[\u0000-\u001F]/.test(s);
export const uuid = (s) =>
  typeof s === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
export const valid = (r) =>
  r &&
  uuid(r.id) &&
  label(r.app) &&
  label(r.device) &&
  Number.isSafeInteger(r.start) &&
  Number.isSafeInteger(r.end) &&
  r.start >= 946684800000 &&
  r.end < 4102444800000 &&
  r.end > r.start &&
  r.end - r.start <= 86400000;
export function clean({ id, app, device, start, end }) {
  return { id, app, device, start, end };
}
