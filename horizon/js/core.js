// Cœur métier : état, persistance, statistiques, gamification, automatisations, rapports, intégrations.
import { kvGet, kvSet } from './db.js';
import { uid, ymd, parseYmd, addDays, addMonths, startOfWeek, isoWeek, monthKey, pct, pad, fLong, fMonth, fShort, nf } from './utils.js';

export const AREAS = [
  { id: 'carriere', label: 'Carrière & Business', color: '#0F766E' },
  { id: 'finances', label: 'Finances', color: '#B7791F' },
  { id: 'sante', label: 'Santé & Énergie', color: '#2F855A' },
  { id: 'relations', label: 'Relations', color: '#C05621' },
  { id: 'famille', label: 'Famille', color: '#B83280' },
  { id: 'perso', label: 'Développement perso', color: '#5A67D8' },
  { id: 'spirit', label: 'Spiritualité', color: '#6B46C1' },
  { id: 'loisirs', label: 'Voyages & Loisirs', color: '#2B6CB0' },
];
export const area = (id) => AREAS.find((a) => a.id === id) || AREAS[0];

export const JTYPES = {
  note: { label: 'Note', icon: 'note', color: '#64748B' },
  victoire: { label: 'Victoire', icon: 'trophy', color: '#0F766E' },
  erreur: { label: 'Erreur', icon: 'alert', color: '#C2410C' },
  echec: { label: 'Échec', icon: 'xcircle', color: '#B91C1C' },
  difficulte: { label: 'Difficulté', icon: 'mountain', color: '#B45309' },
  doute: { label: 'Doute', icon: 'help', color: '#7C3AED' },
  question: { label: 'Question', icon: 'help', color: '#2563EB' },
  lecon: { label: 'Leçon apprise', icon: 'bulb', color: '#CA8A04' },
  idee: { label: 'Idée', icon: 'sparkles', color: '#0891B2' },
  gratitude: { label: 'Gratitude', icon: 'heart', color: '#DB2777' },
  resume: { label: 'Résumé auto', icon: 'sparkles', color: '#0F3D33' },
  ia: { label: 'Analyse Jarvis', icon: 'sparkles', color: '#7C3AED' },
};

const DEFAULT = () => ({
  version: 1,
  onboarded: false,
  profile: { name: '', whatsapp: '', email: '', morningHour: 7, summaryHour: 21, remindLead: 10, webhook: '', theme: 'auto', word: '', yearTheme: '', autoWebhook: true },
  visions: [], goals: [], projects: [], tasks: [], events: [], journal: [], people: [], habits: [],
  checkins: {}, reviews: {}, reports: [],
  xp: 0,
  meta: { lastDay: null, lastWeek: null, lastMonth: null, lastYear: null, summaryDone: null, morningDone: null, notified: {} },
});

export let S = DEFAULT();
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
let saveTimer;
export function commit() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => kvSet('state', JSON.parse(JSON.stringify(S))), 120);
  listeners.forEach((fn) => fn());
}
export async function load() {
  const saved = await kvGet('state');
  const d = DEFAULT();
  S = saved ? { ...d, ...saved, profile: { ...d.profile, ...saved.profile }, meta: { ...d.meta, ...saved.meta } } : d;
  return S;
}
export function replaceState(next) { S = { ...DEFAULT(), ...next }; commit(); }
export const byId = (col, id) => S[col].find((x) => x.id === id);
export function upsert(col, obj) {
  const i = S[col].findIndex((x) => x.id === obj.id);
  if (i >= 0) S[col][i] = { ...S[col][i], ...obj };
  else S[col].unshift({ id: uid(), created: new Date().toISOString(), ...obj });
  commit();
  return i >= 0 ? S[col][i] : S[col][0];
}
export function remove(col, id) { S[col] = S[col].filter((x) => x.id !== id); commit(); }

/* ---------- Gamification ---------- */
const TITLES = ['Initié', 'Apprenti', 'Bâtisseur', 'Stratège', 'Accompli', 'Visionnaire', 'Maître', 'Légende'];
export function levelInfo(xp = S.xp) {
  const level = Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2);
  const base = 50 * level * (level - 1), next = 50 * (level + 1) * level;
  return { level, xp, base, next, progress: pct(xp - base, next - base), title: TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))] };
}
let levelUpHook = () => {};
export const onLevelUp = (fn) => (levelUpHook = fn);
export function addXP(n) {
  const before = levelInfo().level;
  S.xp = Math.max(0, S.xp + n);
  const after = levelInfo().level;
  if (after > before) levelUpHook(after);
}

/* ---------- Tâches ---------- */
export function toggleTask(id) {
  const t = byId('tasks', id);
  if (!t) return;
  t.done = !t.done;
  t.doneAt = t.done ? new Date().toISOString() : null;
  const gain = 10 + (t.priority - 1) * 5;
  addXP(t.done ? gain : -gain);
  if (t.done && t.recur && t.recur !== 'none' && !t.spawned) {
    const base = t.due ? parseYmd(t.due) : new Date();
    const next = t.recur === 'daily' ? addDays(base, 1) : t.recur === 'weekly' ? addDays(base, 7) : new Date(base.getFullYear(), base.getMonth() + 1, base.getDate());
    t.spawned = true;
    S.tasks.unshift({ ...t, id: uid(), done: false, doneAt: null, spawned: false, due: ymd(next), created: new Date().toISOString() });
  }
  autoCompleteProject(t.projectId);
  commit();
  return t.done;
}
function autoCompleteProject(pid) {
  const p = pid && byId('projects', pid);
  if (!p) return;
  const pr = projectProgress(p);
  if (pr === 100 && p.status !== 'done') { p.status = 'done'; p.doneAt = ymd(); addXP(100); }
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
/** Saisie naturelle : « Appeler Awa demain 10h !! #Projet chaque semaine » */
export function parseQuick(text) {
  let t = ' ' + text + ' ', due = null, time = null, priority = 1, projectId = null, recur = 'none';
  const now = new Date();
  const rx = (re, fn) => { t = t.replace(re, (...m) => { fn(...m); return ' '; }); };
  rx(/\s(!{1,2})(?=\s)/, (m, b) => (priority = b.length + 1));
  rx(/\s#(\S+)/, (m, p) => {
    const k = p.toLowerCase();
    const pr = S.projects.find((x) => x.title.toLowerCase().replace(/\s+/g, '').startsWith(k));
    if (pr) projectId = pr.id;
  });
  rx(/\s(chaque jour|tous les jours|quotidien(?:ne)?)(?=\s)/i, () => (recur = 'daily'));
  rx(/\s(chaque semaine|toutes les semaines|hebdo(?:madaire)?)(?=\s)/i, () => (recur = 'weekly'));
  rx(/\s(chaque mois|tous les mois|mensuel(?:le)?)(?=\s)/i, () => (recur = 'monthly'));
  rx(/\s(?:à\s)?(\d{1,2})(?:h|:)(\d{2})?(?=\s)/i, (m, h, mi) => { if (+h < 24) time = `${pad(+h)}:${mi || '00'}`; });
  rx(/\saujourd'?hui(?=\s)/i, () => (due = ymd(now)));
  rx(/\sapr[eè]s-demain(?=\s)/i, () => (due = ymd(addDays(now, 2))));
  rx(/\sdemain(?=\s)/i, () => (due = ymd(addDays(now, 1))));
  rx(new RegExp('\\s(?:ce\\s|le\\s)?(' + DAYS.join('|') + ')(?:\\sprochain)?(?=\\s)', 'i'), (m, d) => {
    const n = (DAYS.indexOf(d.toLowerCase()) - now.getDay() + 7) % 7 || 7;
    due = ymd(addDays(now, n));
  });
  rx(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m, d, mo, y) => {
    let yy = y ? (+y < 100 ? 2000 + +y : +y) : now.getFullYear();
    let x = new Date(yy, +mo - 1, +d);
    if (!y && x < new Date(now.getFullYear(), now.getMonth(), now.getDate())) x = new Date(yy + 1, +mo - 1, +d);
    due = ymd(x);
  });
  rx(/\sle\s(\d{1,2})(?=\s)/i, (m, d) => {
    let x = new Date(now.getFullYear(), now.getMonth(), +d);
    if (x < new Date(now.getFullYear(), now.getMonth(), now.getDate())) x = new Date(now.getFullYear(), now.getMonth() + 1, +d);
    due = ymd(x);
  });
  if (time && !due) due = ymd(now);
  return { title: t.replace(/\s+/g, ' ').trim(), due, time, priority, projectId, recur };
}

/* ---------- Progression ---------- */
export function projectProgress(p) {
  const ts = S.tasks.filter((t) => t.projectId === p.id && !(t.recur !== 'none' && t.spawned && t.done));
  if (!ts.length) return p.status === 'done' ? 100 : p.progress || 0;
  return pct(ts.filter((t) => t.done).length, ts.length);
}
export function goalProgress(g) {
  const ts = S.tasks.filter((t) => t.goalId === g.id);
  if (ts.length) return pct(ts.filter((t) => t.done).length, ts.length);
  if (g.target && g.target > 0 && g.current != null) return Math.min(100, pct(g.current, g.target));
  return g.progress || 0;
}
export function visionProgress(v) {
  const gs = S.goals.filter((g) => g.visionId === v.id);
  return gs.length ? Math.round(gs.reduce((a, g) => a + goalProgress(g), 0) / gs.length) : null;
}
export const periodKey = (h, d = new Date()) => (h === 'year' ? String(d.getFullYear()) : h === 'month' ? monthKey(d) : isoWeek(d));
export const goalsOf = (h, key) => S.goals.filter((g) => g.horizon === h && g.period === key);
const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

export function rangeStats(a, b) {
  const planned = S.tasks.filter((t) => t.due && t.due >= a && t.due <= b);
  const done = planned.filter((t) => t.done).length;
  const doneAny = S.tasks.filter((t) => t.done && t.doneAt && ymd(new Date(t.doneAt)) >= a && ymd(new Date(t.doneAt)) <= b);
  return { planned: planned.length, done, pct: pct(done, planned.length), accomplished: doneAny };
}
export function weekRange(d = new Date()) { const s = startOfWeek(d); return [ymd(s), ymd(addDays(s, 6))]; }
export function monthRange(d = new Date()) { return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))]; }
export function yearRange(d = new Date()) { return [`${d.getFullYear()}-01-01`, `${d.getFullYear()}-12-31`]; }

export function habitStreak(h) {
  let n = 0, d = new Date();
  if (!h.log[ymd(d)]) d = addDays(d, -1);
  while (h.log[ymd(d)]) { n++; d = addDays(d, -1); }
  return n;
}
export function habitWeekRate() {
  if (!S.habits.length) return null;
  let ok = 0, tot = 0;
  for (let i = 0; i < 7; i++) { const k = ymd(addDays(new Date(), -i)); S.habits.forEach((h) => { tot++; if (h.log[k]) ok++; }); }
  return pct(ok, tot);
}

/** Jauges du tableau de bord */
export function gauges(d = new Date()) {
  const w = rangeStats(...weekRange(d)), m = rangeStats(...monthRange(d)), y = rangeStats(...yearRange(d));
  const gw = avg(goalsOf('week', periodKey('week', d)).map(goalProgress));
  const gm = avg(goalsOf('month', periodKey('month', d)).map(goalProgress));
  const gy = avg(goalsOf('year', periodKey('year', d)).map(goalProgress));
  const blend = (a, b) => (a == null ? b : b == null ? a : Math.round(a * 0.5 + b * 0.5));
  const week = blend(w.planned ? w.pct : null, gw) ?? 0;
  const month = blend(m.planned ? m.pct : null, gm) ?? 0;
  const year = blend(gy, y.planned ? y.pct : null) ?? 0;
  const jDays = new Set(S.journal.filter((j) => j.date >= ymd(addDays(d, -6))).map((j) => j.date)).size;
  const hab = habitWeekRate();
  const parts = [[week, 0.4], [month, 0.25], [hab, 0.2], [pct(jDays, 7), 0.15]].filter(([v]) => v != null);
  const wsum = parts.reduce((a, [, k]) => a + k, 0);
  const score = Math.round(parts.reduce((a, [v, k]) => a + v * k, 0) / (wsum || 1));
  return { week, month, year, score, w, m, y, hab, jDays };
}

/** Succès (calculés, non stockés) */
export function badges() {
  const done = S.tasks.filter((t) => t.done).length;
  const best = Math.max(0, ...S.habits.map(habitStreak));
  return [
    { id: 'first', label: 'Premier pas', desc: '1ʳᵉ tâche terminée', ok: done >= 1 },
    { id: 't50', label: 'Machine d’exécution', desc: '50 tâches terminées', ok: done >= 50 },
    { id: 't250', label: 'Inarrêtable', desc: '250 tâches terminées', ok: done >= 250 },
    { id: 'proj', label: 'Livreur', desc: '1 projet réalisé', ok: S.projects.some((p) => p.status === 'done') },
    { id: 'streak7', label: 'Régularité', desc: 'Série de 7 jours', ok: best >= 7 },
    { id: 'streak30', label: 'Discipline', desc: 'Série de 30 jours', ok: best >= 30 },
    { id: 'review', label: 'Lucidité', desc: '1ʳᵉ revue réalisée', ok: Object.keys(S.reviews).length > 0 },
    { id: 'journal', label: 'Introspection', desc: '30 entrées de journal', ok: S.journal.length >= 30 },
    { id: 'network', label: 'Réseau', desc: '20 personnes enregistrées', ok: S.people.length >= 20 },
    { id: 'vision', label: 'Visionnaire', desc: '6 visions sur le board', ok: S.visions.length >= 6 },
  ];
}

/* ---------- Rapports ---------- */
export function buildReport(kind, ref = new Date()) {
  const [a, b] = kind === 'day' ? [ymd(ref), ymd(ref)] : kind === 'week' ? weekRange(ref) : kind === 'month' ? monthRange(ref) : yearRange(ref);
  const st = rangeStats(a, b);
  const g = gauges(ref);
  const lv = levelInfo();
  const inRange = (s) => s >= a && s <= b;
  const jr = S.journal.filter((j) => inRange(j.date) && j.type !== 'resume');
  const count = (t) => jr.filter((j) => j.type === t).length;
  const title = kind === 'day' ? `Résumé du ${fLong(parseYmd(a))}` : kind === 'week' ? `Bilan semaine ${isoWeek(ref).split('-W')[1]} (${fShort(a)} → ${fShort(b)})` : kind === 'month' ? `Bilan de ${fMonth(ref)}` : `Bilan annuel ${ref.getFullYear()}`;
  const L = [`*HORIZON — ${title}*`, ''];
  L.push(`✅ Tâches : ${st.accomplished.length} accomplie(s)${st.planned ? ` · ${st.done}/${st.planned} planifiées (${st.pct} %)` : ''}`);
  const h = kind === 'day' ? 'week' : kind === 'year' ? 'year' : kind;
  const gs = goalsOf(h, periodKey(h, ref));
  if (gs.length) L.push(`🎯 Objectifs (${h === 'week' ? 'semaine' : h === 'month' ? 'mois' : 'année'}) : ${avg(gs.map(goalProgress))} % en moyenne`);
  if (g.hab != null) L.push(`🔥 Habitudes (7 j) : ${g.hab} %`);
  L.push(`📈 Score d’accomplissement : ${g.score}/100 · Niveau ${lv.level} (${lv.title}) · ${nf(lv.xp)} XP`);
  const projDone = S.projects.filter((p) => p.doneAt && inRange(p.doneAt));
  if (projDone.length) L.push(`🏁 Projets réalisés : ${projDone.map((p) => p.title).join(', ')}`);
  if (jr.length) L.push(`📝 Journal : ${count('victoire')} victoire(s), ${count('erreur') + count('echec')} erreur(s)/échec(s), ${count('difficulte')} difficulté(s), ${count('doute') + count('question')} doute(s)/question(s)`);
  const met = S.people.filter((p) => p.metAt && inRange(p.metAt));
  if (met.length) L.push(`🤝 Personnes rencontrées : ${met.map((p) => p.name).join(', ')}`);
  if (st.accomplished.length) { L.push('', '*Accomplissements*'); st.accomplished.slice(0, 10).forEach((t) => L.push(`• ${t.title}`)); }
  const wins = jr.filter((j) => j.type === 'victoire');
  if (wins.length) { L.push('', '*Victoires*'); wins.slice(0, 6).forEach((j) => L.push(`• ${j.text}`)); }
  const lessons = jr.filter((j) => ['lecon', 'erreur', 'echec', 'difficulte'].includes(j.type));
  if (lessons.length) { L.push('', '*Difficultés & leçons*'); lessons.slice(0, 6).forEach((j) => L.push(`• ${JTYPES[j.type].label} : ${j.text}`)); }
  const late = S.tasks.filter((t) => !t.done && t.due && t.due < ymd() );
  if (late.length) { L.push('', `*En retard (${late.length})*`); late.slice(0, 5).forEach((t) => L.push(`• ${t.title}`)); }
  const nextDay = ymd(addDays(parseYmd(b), 1));
  const upcoming = S.tasks.filter((t) => !t.done && t.due === (kind === 'day' ? nextDay : t.due) && t.due >= nextDay).sort(byDue).slice(0, 5);
  if (upcoming.length) { L.push('', kind === 'day' ? '*Demain*' : '*À venir*'); upcoming.forEach((t) => L.push(`• ${t.title}${t.due ? ' — ' + fShort(t.due) : ''}${t.time ? ' ' + t.time : ''}`)); }
  return { kind, title, text: L.join('\n'), stats: { ...st, score: g.score }, range: [a, b] };
}
export const byDue = (x, y) => (x.due || '9999').localeCompare(y.due || '9999') || (x.time || '99').localeCompare(y.time || '99') || y.priority - x.priority;

export function archiveReport(r) {
  S.reports.unshift({ id: uid(), kind: r.kind, title: r.title, text: r.text, created: new Date().toISOString() });
  S.reports = S.reports.slice(0, 200);
}

/* ---------- Intégrations ---------- */
export function waLink(text, phone = S.profile.whatsapp) {
  const p = String(phone || '').replace(/[^\d]/g, '');
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}
export function gcalLink({ title, date, time, end, notes, location }) {
  const d = date.replace(/-/g, '');
  let dates;
  if (time) {
    const s = `${d}T${time.replace(':', '')}00`;
    const [h, m] = (end || time).split(':').map(Number);
    const e = end ? `${d}T${pad(h)}${pad(m)}00` : `${d}T${pad((h + 1) % 24)}${pad(m)}00`;
    dates = `${s}/${e}`;
  } else dates = `${d}/${ymd(addDays(parseYmd(date), 1)).replace(/-/g, '')}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, details: notes || 'Créé avec Horizon', location: location || '' });
  return `https://calendar.google.com/calendar/render?${q}`;
}
const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
export function buildICS(items) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Horizon//Vision & Execution//FR', 'CALSCALE:GREGORIAN'];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  for (const it of items) {
    if (!it.date) continue;
    const d = it.date.replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:${it.id}@horizon`, `DTSTAMP:${stamp}`, `SUMMARY:${icsEsc(it.title)}`);
    if (it.time) {
      L.push(`DTSTART:${d}T${it.time.replace(':', '')}00`);
      const [h, m] = (it.end || it.time).split(':').map(Number);
      L.push(`DTEND:${d}T${it.end ? pad(h) + pad(m) : pad((h + 1) % 24) + pad(m)}00`);
    } else { L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${ymd(addDays(parseYmd(it.date), 1)).replace(/-/g, '')}`); }
    if (it.location) L.push(`LOCATION:${icsEsc(it.location)}`);
    if (it.notes) L.push(`DESCRIPTION:${icsEsc(it.notes)}`);
    if (it.rrule) L.push(`RRULE:${it.rrule}`);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(it.title)}`, `TRIGGER:-PT${it.time ? S.profile.remindLead || 10 : 0}M`, 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}
export function calendarItems() {
  const RR = { daily: 'FREQ=DAILY', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY' };
  return [
    ...S.events.map((e) => ({ ...e })),
    ...S.tasks.filter((t) => !t.done && t.due).map((t) => ({ id: t.id, title: '✔ ' + t.title, date: t.due, time: t.time, notes: t.notes, rrule: !t.spawned && RR[t.recur] })),
    ...S.projects.filter((p) => p.due && p.status !== 'done').map((p) => ({ id: p.id, title: '🏁 Échéance : ' + p.title, date: p.due })),
    ...S.people.filter((p) => p.nextFollow).map((p) => ({ id: p.id + 'f', title: '🤝 Relancer ' + p.name, date: p.nextFollow })),
  ];
}
export function parseICS(text) {
  const out = [];
  const lines = text.replace(/\r\n[ \t]/g, '').split(/\r?\n/);
  let cur = null;
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = {};
    else if (l === 'END:VEVENT' && cur) { if (cur.date) out.push(cur); cur = null; }
    else if (cur) {
      const i = l.indexOf(':'); if (i < 0) continue;
      const key = l.slice(0, i).split(';')[0], val = l.slice(i + 1).replace(/\\n/g, '\n').replace(/\\([,;\\])/g, '$1');
      if (key === 'SUMMARY') cur.title = val;
      if (key === 'LOCATION') cur.location = val;
      if (key === 'DESCRIPTION') cur.notes = val;
      if (key === 'DTSTART' || key === 'DTEND') {
        const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
        if (!m) continue;
        let date = `${m[1]}-${m[2]}-${m[3]}`, time = m[4] ? `${m[4]}:${m[5]}` : null;
        if (m[4] && val.endsWith('Z')) { const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])); date = ymd(dt); time = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`; }
        if (key === 'DTSTART') { cur.date = date; cur.time = time; } else cur.end = time;
      }
    }
  }
  return out;
}

export async function postWebhook(event, payload) {
  const url = S.profile.webhook;
  if (!url) return false;
  try {
    await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ app: 'horizon', event, at: new Date().toISOString(), whatsapp: S.profile.whatsapp, email: S.profile.email, ...payload }) });
    return true;
  } catch { return false; }
}

export async function notify(title, body, url = './#/today', tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url } });
    else new Notification(title, { body, tag });
    return true;
  } catch { return false; }
}

/* ---------- Automatisations (exécutées à l'ouverture + chaque minute) ---------- */
export function runAutomations(hooks = {}) {
  const now = new Date(), today = ymd(now), m = S.meta, P = S.profile;
  let changed = false;
  const week = isoWeek(now), month = monthKey(now), year = String(now.getFullYear());

  // Nouvelle semaine → bilan auto de la semaine écoulée + invitation à la revue
  if (m.lastWeek && m.lastWeek !== week) {
    const r = buildReport('week', addDays(now, -7));
    archiveReport(r); postWebhook('weekly_report', { title: r.title, text: r.text });
    notify('Bilan de la semaine prêt', 'Fais ta revue hebdo en 3 minutes.', './#/review?k=week', 'week');
    m.pendingReview = { ...(m.pendingReview || {}), week: isoWeek(addDays(now, -7)) };
    changed = true;
  }
  // Nouveau mois → bilan mensuel + report automatique des objectifs non atteints
  if (m.lastMonth && m.lastMonth !== month) {
    const prev = addMonths(now, -1);
    const r = buildReport('month', prev);
    archiveReport(r); postWebhook('monthly_report', { title: r.title, text: r.text });
    goalsOf('month', monthKey(prev)).forEach((g) => {
      if (goalProgress(g) < 100 && !g.carried) {
        g.carried = true;
        S.goals.unshift({ ...g, id: uid(), period: month, carried: false, carriedFrom: g.period, created: now.toISOString() });
      }
    });
    notify('Nouveau mois, nouveau cycle', 'Objectifs non atteints reportés. Fais ta revue mensuelle.', './#/review?k=month', 'month');
    m.pendingReview = { ...(m.pendingReview || {}), month: monthKey(prev) };
    changed = true;
  }
  if (m.lastYear && m.lastYear !== year) {
    const r = buildReport('year', new Date(+year - 1, 11, 31));
    archiveReport(r); postWebhook('yearly_report', { title: r.title, text: r.text });
    changed = true;
  }
  if (m.lastWeek !== week || m.lastMonth !== month || m.lastYear !== year || m.lastDay !== today) {
    Object.assign(m, { lastWeek: week, lastMonth: month, lastYear: year, lastDay: today });
    for (const k of Object.keys(m.notified)) if (k < ymd(addDays(now, -2))) delete m.notified[k];
    changed = true;
  }

  // Brief du matin
  if (now.getHours() >= P.morningHour && m.morningDone !== today && now.getHours() < 12) {
    const todays = S.tasks.filter((t) => !t.done && t.due && t.due <= today);
    const ev = S.events.filter((e) => e.date === today);
    const fol = S.people.filter((p) => p.nextFollow && p.nextFollow <= today);
    notify('Ton plan du jour', `${todays.length} tâche(s), ${ev.length} rendez-vous${fol.length ? `, ${fol.length} relance(s)` : ''}. Concentre-toi sur l’essentiel.`, './#/today', `m:${today}`);
    m.morningDone = today; changed = true;
  }
  // Résumé automatique du soir
  if (now.getHours() >= P.summaryHour && m.summaryDone !== today) {
    const r = buildReport('day', now);
    archiveReport(r);
    S.journal.unshift({ id: uid(), type: 'resume', date: today, text: r.text, created: now.toISOString() });
    if (P.autoWebhook) postWebhook('daily_summary', { title: r.title, text: r.text });
    notify('Résumé du jour prêt', `${r.stats.accomplished.length} accomplissement(s) · score ${r.stats.score}/100. Touchez pour l’envoyer sur WhatsApp.`, './#/reports?k=day', `s:${today}`);
    m.summaryDone = today; changed = true;
  }
  // Rappels de tâches / rendez-vous à l'heure
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const lead = +P.remindLead || 0;
  const due = [
    ...S.tasks.filter((t) => !t.done && t.due === today && t.time && t.remind !== false).map((t) => ({ k: 't' + t.id, title: t.title, time: t.time, url: './#/tasks' })),
    ...S.events.filter((e) => e.date === today && e.time).map((e) => ({ k: 'e' + e.id, title: e.title, time: e.time, url: './#/agenda' })),
  ];
  m.notified[today] = m.notified[today] || {};
  for (const it of due) {
    const [h, mi] = it.time.split(':').map(Number);
    const at = h * 60 + mi - lead;
    if (nowMin >= at && nowMin <= h * 60 + mi + 30 && !m.notified[today][it.k]) {
      m.notified[today][it.k] = 1;
      notify(`Rappel · ${it.time}`, it.title, it.url, `${it.k[0]}:${it.k.slice(1)}:${today}`); // même tag que le push serveur → pas de doublon
      hooks.toast?.(`Rappel ${it.time} — ${it.title}`);
      changed = true;
    }
  }
  if (changed) commit();
}

/* ---------- Données d'exemple ---------- */
export function seedDemo() {
  const d = (n) => ymd(addDays(new Date(), n));
  const now = new Date();
  const P = (o) => ({ id: uid(), created: now.toISOString(), ...o });
  const v1 = P({ title: 'Liberté financière', area: 'finances', why: 'Choisir mes projets, sécuriser ma famille, investir en Afrique.' });
  const v2 = P({ title: 'Entreprise leader en fintech', area: 'carriere', why: 'Construire une marque panafricaine qui crée de l’emploi.' });
  const v3 = P({ title: 'Énergie & santé de fer', area: 'sante', why: 'Tenir le rythme sur 20 ans.' });
  const v4 = P({ title: 'Voyager sur 5 continents', area: 'loisirs', why: 'Ouvrir mon esprit et mon réseau.' });
  const g1 = P({ title: 'Atteindre 50 M FCFA de CA', horizon: 'year', period: String(now.getFullYear()), area: 'finances', visionId: v1.id, target: 50000000, current: 18500000 });
  const g2 = P({ title: 'Lancer l’app wallet en bêta', horizon: 'year', period: String(now.getFullYear()), area: 'carriere', visionId: v2.id, progress: 45 });
  const g3 = P({ title: 'Signer 3 nouveaux clients', horizon: 'month', period: monthKey(now), area: 'carriere', visionId: v2.id, target: 3, current: 1 });
  const g4 = P({ title: 'Sport 4x / semaine', horizon: 'week', period: isoWeek(now), area: 'sante', visionId: v3.id, target: 4, current: 2 });
  const pr1 = P({ title: 'Wallet mobile money', status: 'doing', due: d(45), area: 'carriere', desc: 'MVP Orange Money / Wave / MTN.' });
  const pr2 = P({ title: 'Site vitrine agence', status: 'todo', due: d(20), area: 'carriere' });
  const pr3 = P({ title: 'Formation automatisation', status: 'done', due: d(-10), doneAt: d(-12), area: 'perso' });
  const pe1 = P({ name: 'Awa Diallo', company: 'Banque partenaire', context: 'Rencontrée au forum fintech de Dakar', metAt: d(-6), phone: '', nextFollow: d(0), tags: 'investisseur' });
  const pe2 = P({ name: 'Kofi Mensah', company: 'Dev freelance', context: 'Recommandé par Yao', metAt: d(-20), phone: '', nextFollow: d(3) });
  const T = (title, due, o = {}) => P({ title, due, done: false, priority: 1, recur: 'none', ...o });
  return {
    onboarded: true,
    visions: [v1, v2, v3, v4],
    goals: [g1, g2, g3, g4],
    projects: [pr1, pr2, pr3],
    people: [pe1, pe2],
    tasks: [
      T('Finaliser le pitch deck investisseurs', d(0), { priority: 3, time: '10:00', projectId: pr1.id, goalId: g2.id }),
      T('Appeler Awa pour le partenariat', d(0), { priority: 2, time: '15:30', people: [pe1.id] }),
      T('Séance de sport', d(0), { recur: 'daily', time: '06:30' }),
      T('Valider les maquettes du wallet', d(1), { projectId: pr1.id, goalId: g2.id }),
      T('Brief rédaction site vitrine', d(2), { projectId: pr2.id }),
      T('Relancer facture client Abidjan', d(-1), { priority: 2 }),
      T('Intégration API Wave', d(-3), { projectId: pr1.id, done: true, doneAt: new Date(Date.now() - 2 * 864e5).toISOString() }),
      T('Revue de trésorerie', d(0), { recur: 'weekly', done: true, doneAt: now.toISOString() }),
    ],
    events: [P({ title: 'Rendez-vous banque', date: d(1), time: '11:00', end: '12:00', location: 'Plateau' }), P({ title: 'Call équipe produit', date: d(0), time: '17:00' })],
    journal: [
      P({ type: 'victoire', date: d(-1), text: 'Premier client signé sur l’offre automatisation.' }),
      P({ type: 'erreur', date: d(-2), text: 'Devis envoyé sans conditions de paiement → retard d’encaissement.' }),
      P({ type: 'lecon', date: d(-2), text: 'Toujours exiger 50 % d’acompte avant démarrage.' }),
      P({ type: 'doute', date: d(-3), text: 'Faut-il lever des fonds maintenant ou bootstrapper 6 mois de plus ?' }),
    ],
    habits: [
      P({ title: 'Sport', log: { [d(0)]: true, [d(-1)]: true, [d(-2)]: true, [d(-4)]: true } }),
      P({ title: 'Lecture 20 min', log: { [d(-1)]: true, [d(-2)]: true, [d(-3)]: true } }),
      P({ title: 'Prière / méditation', log: { [d(0)]: true, [d(-1)]: true, [d(-2)]: true, [d(-3)]: true, [d(-4)]: true } }),
    ],
    xp: 420,
  };
}
