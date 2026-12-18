// Utilitaires purs : dates (locale), DOM, formatage.
import { L, locale } from './i18n.js';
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
const F = (o) => new Intl.DateTimeFormat(locale(), o);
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
  if (n === 0) return L("Aujourd'hui", 'Today');
  if (n === 1) return L('Demain', 'Tomorrow');
  if (n === -1) return L('Hier', 'Yesterday');
  if (n > 1 && n < 7) return cap(fWeekday(parseYmd(s)));
  return fDay(s);
}
export function countdown(s) {
  const n = daysBetween(ymd(), s);
  if (n === 0) return L("Aujourd'hui", 'Today');
  return n > 0 ? L(`J-${n}`, `D-${n}`) : L(`${-n} j de retard`, `${-n} d overdue`);
}
export const initials = (n) => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
export const nf = (n) => new Intl.NumberFormat(locale()).format(n);
/** Initiales des jours (lundi → dimanche) dans la langue courante. */
export const weekdayInitials = () => [...Array(7)].map((_, i) => F({ weekday: 'narrow' }).format(new Date(2024, 0, 1 + i)));

/** Mini-rendu Markdown (titres, listes, tableaux, citations, gras/italique/code, liens) — texte échappé d'abord. */
export function md(src) {
  const inline = (t) => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|#[^)\s]*)\)/g, (_m, l, u) => `<a href="${u}"${u[0] === '#' ? '' : ' target="_blank" rel="noopener"'}>${l}</a>`);
  const lines = String(src || '').replace(/\r/g, '').split('\n'), out = [];
  let i = 0, slug = 0;
  while (i < lines.length) {
    const L = lines[i];
    if (/^```/.test(L)) { const b = []; i++; while (i < lines.length && !/^```/.test(lines[i])) b.push(lines[i++]); i++; out.push(`<pre class="report">${esc(b.join('\n'))}</pre>`); continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(L);
    if (h) { out.push(`<h${h[1].length + 1} id="md-${++slug}">${inline(h[2])}</h${h[1].length + 1}>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(L)) { out.push('<hr>'); i++; continue; }
    if (/^\|/.test(L)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r) => !/^\|[\s:|-]+\|?$/.test(r));
      out.push(`<div class="md-table"><table><thead><tr>${cells(body[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^>\s?/.test(L)) { const b = []; while (i < lines.length && /^>\s?/.test(lines[i])) b.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${inline(b.join(' '))}</blockquote>`); continue; }
    if (/^\s*([-*]|\d+\.)\s+/.test(L)) {
      const ol = /^\s*\d+\./.test(L), items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''));
      out.push(`<${ol ? 'ol' : 'ul'}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>`); continue;
    }
    if (!L.trim()) { i++; continue; }
    const p = []; while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>|\||\s*([-*]|\d+\.)\s)/.test(lines[i])) p.push(lines[i++]);
    out.push(`<p>${inline(p.join(' '))}</p>`);
  }
  return out.join('\n');
}
