// Utilitaires purs : dates (locale), DOM, formatage.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
export const startOfWeek = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-W${pad(w)}`;
}
export const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const F = (o) => new Intl.DateTimeFormat('fr-FR', o);
export const fDay = (s) => F({ weekday: 'short', day: 'numeric', month: 'short' }).format(parseYmd(s));
export const fShort = (s) => F({ day: 'numeric', month: 'short' }).format(parseYmd(s));
export const fLong = (d) => F({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
export const fMonth = (d) => F({ month: 'long', year: 'numeric' }).format(d);
export const fWeekday = (d) => F({ weekday: 'long' }).format(d);
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function relDay(s) {
  const n = daysBetween(ymd(), s);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  if (n === -1) return 'Hier';
  if (n > 1 && n < 7) return cap(fWeekday(parseYmd(s)));
  return fDay(s);
}
export function countdown(s) {
  const n = daysBetween(ymd(), s);
  if (n === 0) return "Aujourd'hui";
  return n > 0 ? `J-${n}` : `${-n} j de retard`;
}
export const initials = (n) => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
export const nf = (n) => new Intl.NumberFormat('fr-FR').format(n);
