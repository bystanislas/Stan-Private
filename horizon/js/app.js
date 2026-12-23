// Interface : routeur, vues, formulaires, actions, voix, PWA.
import { $, $$, uid, ymd, parseYmd, addDays, addMonths, startOfWeek, isoWeek, monthKey, esc, fDay, fShort, fLong, fMonth, relDay, countdown, daysBetween, pct, cap, initials, nf, md, weekdayInitials } from './utils.js';
import * as Sync from './sync.js';
import { TEMPLATES, buildTemplate } from './templates.js';
import { icon } from './icons.js';
import { blobGet, blobSet, blobDel, blobKeys } from './db.js';
import * as C from './core.js';
import { L as LL, tr, translateDom, setLang, getLang, detectLang, locale } from './i18n.js';
import * as VK from './vision-kit.js';
const { AREAS, JTYPES } = C;

const ui = { taskTab: 'today', goalH: 'month', goalRef: new Date(), projTab: 'doing', agRef: new Date(), agSel: ymd(), jFilter: 'all', jType: 'note', vArea: 'all', rKind: 'day', rRef: new Date(), pq: '', gYear: new Date().getFullYear(), gMonth: new Date().getMonth() };

/* ================= Rendu & routage ================= */
const NAV = [
  ['today', "Aujourd'hui", 'home'], ['jarvis', 'Jarvis', 'sparkles'], ['tasks', 'Tâches', 'check'], ['agenda', 'Agenda', 'calendar'],
  ['vision', 'Vision board', 'image'], ['goals', 'Objectifs', 'target'], ['projects', 'Projets', 'folder'],
  ['journal', 'Journal', 'book'], ['graces', 'Merveilles de Dieu', 'heart'], ['people', 'Personnes', 'users'], ['habits', 'Habitudes', 'repeat'],
  ['reports', 'Rapports', 'chart'], ['templates', 'Modèles', 'layers'], ['guide', "Mode d'emploi", 'help'], ['settings', 'Réglages', 'settings'],
];
function route() { const [n, q] = location.hash.replace(/^#\/?/, '').split('?'); return { name: n || 'today', params: Object.fromEntries(new URLSearchParams(q || '')) }; }
let lastRoute = '';
function render() {
  const { name, params } = route();
  const view = VIEWS[name] || VIEWS.today;
  const focusId = document.activeElement?.id;
  $('#view').innerHTML = `<div class="page page-${name}">${view(params)}</div>`;
  translateDom($('#view'));
  hydrate($('#view'));
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name || (a.dataset.nav === '__more' && !['today', 'tasks', 'vision'].includes(name))));
  if (lastRoute !== name) { window.scrollTo(0, 0); lastRoute = name; }
  if (focusId) $('#' + focusId)?.focus();
  document.title = tr(NAV.find((n) => n[0] === name)?.[1] || 'Horizon') + ' · Horizon';
}
function shell() {
  $('#sidebar').innerHTML = `
    <div class="brand"><img src="icons/icon.svg" alt="" width="30" height="30"><div><b>Horizon</b><small>Vision · Exécution</small></div></div>
    <button class="btn primary block" data-act="capture">${icon('plus')} Capturer</button>
    <nav>${NAV.map(([k, l, i]) => `<a href="#/${k}" data-nav="${k}">${icon(i)}<span>${l}</span></a>`).join('')}</nav>
    <div class="side-foot" id="sideLevel"></div>`;
  $('#tabbar').innerHTML = `
    <a href="#/today" data-nav="today">${icon('home', 22)}<span>Accueil</span></a>
    <a href="#/tasks" data-nav="tasks">${icon('check', 22)}<span>Tâches</span></a>
    <button class="fab" data-act="capture" aria-label="Capturer">${icon('plus', 26)}</button>
    <a href="#/vision" data-nav="vision">${icon('image', 22)}<span>Vision</span></a>
    <button data-nav="__more" data-act="more">${icon('menu', 22)}<span>Plus</span></button>`;
  translateDom($('#sidebar')); translateDom($('#tabbar'));
}
function sideLevel() {
  const L = C.levelInfo();
  const el = $('#sideLevel');
  const v = VK.visionOfDay(S().visions, ymd());
  if (el) el.innerHTML = `${v ? `<a class="side-vision" href="#/vision" data-act="openVision" data-id="${v.id}" data-notr><small>${esc(vEmoji(v))} ${LL('Vision du jour', 'Vision of the day')}</small><b>${esc(v.title)}</b>${v.affirmation ? `<i>« ${esc(v.affirmation)} »</i>` : ''}</a>` : ''}<div class="lvl"><div class="lvl-top"><span>Niveau ${L.level} · ${L.title}</span><b>${nf(L.xp)} XP</b></div><div class="bar gold"><i style="width:${L.progress}%"></i></div></div>`;
  translateDom(el);
}

/* ================= Composants ================= */
const head = (title, sub = '', actions = '') => `<header class="phead"><div><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div><div class="phead-actions">${actions}</div></header>`;
const seg = (name, cur, opts) => `<div class="seg" role="tablist">${opts.map(([v, l]) => `<button class="${v === cur ? 'on' : ''}" data-act="seg" data-k="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
const bar = (p, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;
const empty = (ic, title, txt, btn = '') => `<div class="empty">${icon(ic, 28)}<b>${title}</b><p>${txt}</p>${btn}</div>`;
const areaDot = (id) => `<span class="dot" style="background:${C.area(id).color}"></span>`;
function ring(p, label, sub, color = 'var(--accent)') {
  const r = 27, c = 2 * Math.PI * r;
  return `<div class="ring"><div class="ring-svg"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" class="ring-bg"/><circle cx="32" cy="32" r="${r}" class="ring-fg" style="stroke:${color};stroke-dasharray:${c.toFixed(1)};stroke-dashoffset:${(c * (1 - Math.min(100, p) / 100)).toFixed(1)}"/></svg><b>${p}<small>%</small></b></div><div class="ring-lbl">${label}</div><div class="ring-sub">${sub}</div></div>`;
}
function taskItem(t) {
  const p = t.projectId && C.byId('projects', t.projectId);
  const late = !t.done && t.due && t.due < ymd();
  return `<div class="item task ${t.done ? 'done' : ''}" data-act="editTask" data-id="${t.id}">
    <button class="check p${t.priority}" data-act="toggleTask" data-id="${t.id}" aria-label="${t.done ? 'Rouvrir' : 'Terminer'}">${icon('tick', 14)}</button>
    <div class="item-main"><div class="item-title">${esc(t.title)}</div>
    <div class="meta">${t.due ? `<span class="${late ? 'danger' : ''}">${relDay(t.due)}${t.time ? ' · ' + t.time : ''}</span>` : ''}${p ? `<span class="tag">${esc(p.title)}</span>` : ''}${t.recur && t.recur !== 'none' ? `<span>${icon('repeat', 12)}</span>` : ''}${t.priority > 1 ? `<span class="prio p${t.priority}">${t.priority === 3 ? 'Critique' : 'Haute'}</span>` : ''}</div></div></div>`;
}
function eventItem(e) {
  return `<div class="item" data-act="editEvent" data-id="${e.id}"><div class="time">${e.time || 'Journée'}</div><div class="item-main"><div class="item-title">${esc(e.title)}</div><div class="meta">${e.location ? esc(e.location) : ''}${e.end ? ` · jusqu’à ${e.end}` : ''}</div></div><a class="icon-btn" href="${C.gcalLink(e)}" target="_blank" rel="noopener" title="Ajouter à Google Agenda" data-stop>${icon('calendar', 18)}</a></div>`;
}
function personItem(p) {
  const fol = p.nextFollow && p.nextFollow <= ymd();
  return `<div class="item" data-act="editPerson" data-id="${p.id}"><div class="avatar">${initials(p.name)}</div><div class="item-main"><div class="item-title">${esc(p.name)}${p.company ? ` <span class="muted">· ${esc(p.company)}</span>` : ''}</div><div class="meta">${p.context ? `<span>${esc(p.context)}</span>` : ''}${p.nextFollow ? `<span class="${fol ? 'danger' : ''}">Relance ${relDay(p.nextFollow).toLowerCase()}</span>` : ''}</div></div>${p.phone ? `<a class="icon-btn wa" href="https://wa.me/${p.phone.replace(/[^\d]/g, '')}" target="_blank" rel="noopener" data-stop title="WhatsApp">${icon('wa', 18)}</a><a class="icon-btn" href="tel:${esc(p.phone)}" data-stop title="Appeler">${icon('phone', 18)}</a>` : ''}</div>`;
}
function journalItem(j) {
  const T = JTYPES[j.type] || JTYPES.note;
  return `<article class="jitem" data-act="editJournal" data-id="${j.id}"><div class="jicon" style="color:${T.color};background:color-mix(in srgb, ${T.color} 12%, transparent)">${icon(T.icon, 16)}</div><div class="item-main"><div class="meta"><b style="color:${T.color}">${T.label}</b><span>${relDay(j.date)}</span></div>${j.type === 'resume' ? `<pre class="report mini">${esc(j.text)}</pre>` : j.type === 'ia' ? `<div class="md mini">${md(j.text)}</div>` : `<p>${esc(j.text).replace(/\n/g, '<br>')}</p>`}${j.audioId ? `<audio controls preload="none" data-audio="${j.audioId}" data-stop></audio>` : ''}</div></article>`;
}
const vEmoji = (v) => v.emoji || VK.kit(v.area).e;
const vImg = (v) => (v.imgId ? `<img data-blob="${v.imgId}" alt="">` : v.imgUrl ? `<img src="${esc(v.imgUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '');
const vFeels = (v) => (v.feelings || []).map(VK.feeling).filter(Boolean);
function visionCard(v) {
  const a = C.area(v.area), pr = C.visionProgress(v), img = vImg(v), fs = vFeels(v);
  return `<figure class="vcard ${img ? 'has-img' : ''}" data-act="openVision" data-id="${v.id}" style="--c:${a.color}" data-notr>${img}<figcaption>${img ? '' : `<span class="vemoji">${esc(vEmoji(v))}</span>`}
    <div class="vtop"><span class="vtag">${img ? esc(vEmoji(v)) + ' ' : ''}${a.label}</span>${v.due ? `<span class="vtag">${countdown(v.due)}</span>` : ''}</div>
    <h3>${esc(v.title)}</h3>
    ${v.affirmation ? `<p class="vaff">« ${esc(v.affirmation)} »</p>` : v.why ? `<p>${esc(v.why)}</p>` : ''}
    ${fs.length ? `<div class="vfeel">${fs.map((f) => `<span>${f.e} ${VK.feelingLabel(f)}</span>`).join('')}</div>` : ''}
    ${v.step ? `<p class="vstep">${icon('right', 14)} ${esc(v.step)}</p>` : ''}
    ${pr != null ? `<div class="vprog">${bar(pr, 'light')}<small>${pr} %</small></div>` : ''}
  </figcaption></figure>`;
}
/** Vision du jour : bandeau compact (Aujourd'hui, menu). */
function visionToday(compact = false) {
  const v = VK.visionOfDay(S().visions, ymd());
  if (!v) return compact ? '' : `<section class="card vday empty-v" data-notr><div class="vday-b"><small>${LL('Vision du jour', 'Vision of the day')}</small><b>${LL('Crée ta première vision', 'Create your first vision')}</b><p class="muted small">${LL('Une image, une phrase au présent, une émotion : tu la reverras ici chaque jour.', 'An image, a present-tense sentence, a feeling: you will see it here every day.')}</p></div><button class="btn primary sm" data-act="newVision">${icon('plus', 16)} ${LL('Vision', 'Vision')}</button></section>`;
  const a = C.area(v.area), img = vImg(v), fs = vFeels(v);
  return `<section class="card vday ${compact ? 'compact' : ''}" style="--c:${a.color}" data-notr>
    <div class="vday-img" data-act="openVision" data-id="${v.id}">${img || `<span>${esc(vEmoji(v))}</span>`}</div>
    <div class="vday-b" data-act="openVision" data-id="${v.id}"><small>${esc(vEmoji(v))} ${LL('Vision du jour', 'Vision of the day')} · ${a.label}</small><b>${esc(v.title)}</b>${v.affirmation ? `<p class="vaff">« ${esc(v.affirmation)} »</p>` : ''}${fs.length ? `<div class="vfeel sm">${fs.map((f) => `<span>${f.e} ${VK.feelingLabel(f)}</span>`).join('')}</div>` : ''}${v.step && !compact ? `<p class="vstep">${icon('right', 14)} ${esc(v.step)}</p>` : ''}</div>
    ${compact ? '' : `<div class="vday-a"><button class="btn primary sm" data-act="visualize" data-id="${v.id}">${icon('sparkles', 16)} ${LL('Visualiser', 'Visualize')}</button>${v.step ? `<button class="btn ghost sm" data-act="visionStepTask" data-id="${v.id}">${icon('check', 16)} ${LL('Faire le pas', 'Take the step')}</button>` : ''}</div>`}
  </section>`;
}
function goalItem(g) {
  const p = C.goalProgress(g), linked = S().tasks.some((t) => t.goalId === g.id);
  return `<div class="goal" data-act="editGoal" data-id="${g.id}"><div class="goal-top">${areaDot(g.area)}<div class="item-title">${esc(g.title)}</div><b class="goal-p">${p} %</b></div>${bar(p)}<div class="meta">${g.target ? `<span>${nf(g.current || 0)} / ${nf(g.target)}</span>` : ''}${linked ? '<span>Auto · tâches liées</span>' : ''}${g.carriedFrom ? `<span class="tag">Reporté de ${g.carriedFrom}</span>` : ''}${g.due ? `<span>${countdown(g.due)}</span>` : ''}</div></div>`;
}
function projectCard(p) {
  const pr = C.projectProgress(p), n = S().tasks.filter((t) => t.projectId === p.id && !t.done).length;
  const ppl = (p.people || []).map((id) => C.byId('people', id)).filter(Boolean);
  return `<div class="card pcard" data-act="openProject" data-id="${p.id}"><div class="pc-top">${areaDot(p.area)}<b>${esc(p.title)}</b></div>${p.desc ? `<p class="muted small">${esc(p.desc)}</p>` : ''}${bar(pr)}<div class="meta"><span>${pr} %</span><span>${n} tâche(s) ouverte(s)</span>${p.due ? `<span class="${p.status !== 'done' && p.due < ymd() ? 'danger' : ''}">${p.status === 'done' ? 'Réalisé' : countdown(p.due)}</span>` : ''}</div>${ppl.length ? `<div class="avatars">${ppl.map((x) => `<span class="avatar sm" title="${esc(x.name)}">${initials(x.name)}</span>`).join('')}</div>` : ''}</div>`;
}
const S = () => C.S;

/* ================= Vues ================= */
const VIEWS = {};

VIEWS.today = () => {
  const s = S(), today = ymd(), g = C.gauges(), L = C.levelInfo();
  const hour = new Date().getHours();
  const hi = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  const late = s.tasks.filter((t) => !t.done && t.due && t.due < today).sort(C.byDue);
  const todays = s.tasks.filter((t) => t.due === today).sort((a, b) => a.done - b.done || C.byDue(a, b));
  const essentials = s.tasks.filter((t) => !t.done && t.due && t.due <= today && t.priority >= 2).sort((a, b) => b.priority - a.priority).slice(0, 3);
  const evs = s.events.filter((e) => e.date === today).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const fol = s.people.filter((p) => p.nextFollow && p.nextFollow <= today);
  const ck = s.checkins[today] || {};
  const pend = s.meta.pendingReview || {};
  const doneToday = todays.filter((t) => t.done).length;
  return `
  ${head(`${hi}${s.profile.name ? ', ' + esc(s.profile.name) : ''}`, cap(fLong(new Date())), `<button class="btn ghost" data-act="voiceNote">${icon('mic')}<span class="hide-sm">Note vocale</span></button>`)}
  ${s.profile.word ? `<div class="word">${icon('sparkles', 16)} Mot de l’année : <b>${esc(s.profile.word)}</b>${s.profile.yearTheme ? ` — ${esc(s.profile.yearTheme)}` : ''}</div>` : ''}
  ${visionToday()}
  ${pend.week || pend.month ? `<div class="banner">${icon('flag')}<div><b>Revue ${pend.month ? 'mensuelle' : 'hebdomadaire'} en attente</b><p>3 minutes pour capitaliser sur tes victoires et tes leçons.</p></div><a class="btn primary sm" href="#/review?k=${pend.month ? 'month' : 'week'}">Commencer</a></div>` : ''}
  <section class="card gauges">
    <div class="rings">
      ${ring(L.progress, `Niveau ${L.level}`, L.title, 'var(--gold)')}
      ${ring(g.week, 'Semaine', `${g.w.done}/${g.w.planned} tâches`)}
      ${ring(g.month, 'Mois', cap(fMonth(new Date()).split(' ')[0]))}
      ${ring(g.year, 'Année', String(new Date().getFullYear()), 'var(--ink-2)')}
    </div>
    <div class="score"><div class="score-top"><span>Score d’accomplissement</span><b>${g.score}<small>/100</small></b></div>${bar(g.score, 'grad')}<div class="meta"><span>${nf(L.xp)} XP · ${nf(L.next - L.xp)} XP avant le niveau ${L.level + 1}</span></div></div>
  </section>
  <div class="grid2">
    <section class="card">
      <div class="card-h"><h2>Check-in du jour</h2></div>
      <div class="checkin"><span>Humeur</span>${[1, 2, 3, 4, 5].map((n) => `<button class="pill ${ck.mood === n ? 'on' : ''}" data-act="checkin" data-k="mood" data-v="${n}">${['😞', '😕', '😐', '🙂', '😄'][n - 1]}</button>`).join('')}</div>
      <div class="checkin"><span>Énergie</span>${[1, 2, 3, 4, 5].map((n) => `<button class="pill ${ck.energy === n ? 'on' : ''}" data-act="checkin" data-k="energy" data-v="${n}">${n}</button>`).join('')}</div>
      ${s.habits.length ? `<div class="habits-row">${s.habits.map((h) => `<button class="hchip ${h.log[today] ? 'on' : ''}" data-act="habit" data-id="${h.id}">${icon('tick', 14)} ${esc(h.title)}<small>${C.habitStreak(h)}${icon('flame', 12)}</small></button>`).join('')}</div>` : `<p class="muted small">Ajoute des habitudes dans <a href="#/habits">Habitudes</a>.</p>`}
    </section>
    <section class="card">
      <div class="card-h"><h2>Les 3 essentiels</h2><span class="muted small">${doneToday}/${todays.length} faites aujourd’hui</span></div>
      ${essentials.length ? `<div class="list">${essentials.map(taskItem).join('')}</div>` : `<p class="muted small">Marque une tâche en priorité haute (!) ou critique (!!) pour la voir ici.</p>`}
    </section>
  </div>
  <section class="card">
    <div class="card-h"><h2>Aujourd’hui</h2><button class="btn ghost sm" data-act="newTask" data-due="${today}">${icon('plus', 16)} Tâche</button></div>
    ${quickAdd()}
    ${late.length ? `<div class="late"><div class="late-h"><span class="danger">${late.length} en retard</span><button class="link" data-act="rescheduleLate">Tout reporter à aujourd’hui</button></div><div class="list">${late.slice(0, 5).map(taskItem).join('')}</div></div>` : ''}
    <div class="list">${todays.map(taskItem).join('') || `<p class="muted small pad">Rien de prévu. Capture une tâche ci-dessus.</p>`}</div>
  </section>
  <div class="grid2">
    <section class="card"><div class="card-h"><h2>Agenda</h2><a class="link" href="#/agenda">Tout voir</a></div><div class="list">${evs.map(eventItem).join('') || '<p class="muted small pad">Aucun rendez-vous aujourd’hui.</p>'}</div></section>
    <section class="card"><div class="card-h"><h2>Relances</h2><a class="link" href="#/people">Réseau</a></div><div class="list">${fol.map(personItem).join('') || '<p class="muted small pad">Aucune relance due.</p>'}</div></section>
  </div>
  <section class="card summary">
    <div class="card-h"><h2>Résumé du jour</h2><span class="muted small">Auto à ${s.profile.summaryHour}h</span></div>
    <p class="muted small">Généré automatiquement chaque soir. Envoie-le sur WhatsApp, par e-mail ou à ton automatisation.</p>
    <div class="btns"><button class="btn primary" data-act="sendReport" data-k="day" data-to="wa">${icon('wa', 18)} WhatsApp</button><button class="btn ghost" data-act="go" data-href="#/reports?k=day">${icon('chart', 18)} Voir</button></div>
  </section>`;
};

function quickAdd(id = 'qa') {
  return `<form class="quick" data-quick><input id="${id}" name="q" autocomplete="off" placeholder="Ex : Appeler Awa demain 10h !! #wallet" enterkeyhint="done"><button type="button" class="icon-btn" data-act="dictate" title="Dicter">${icon('mic', 18)}</button><button class="icon-btn solid" aria-label="Ajouter">${icon('plus', 18)}</button></form>`;
}

VIEWS.tasks = () => {
  const s = S(), today = ymd(), [ws, we] = C.weekRange();
  const f = {
    today: (t) => !t.done && t.due && t.due <= today,
    week: (t) => !t.done && t.due && t.due <= we,
    upcoming: (t) => !t.done && t.due && t.due > today,
    inbox: (t) => !t.done && !t.due,
    all: (t) => !t.done,
    done: (t) => t.done,
  }[ui.taskTab];
  let list = s.tasks.filter(f);
  list = ui.taskTab === 'done' ? list.sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 100) : list.sort(C.byDue);
  const groups = {};
  list.forEach((t) => { const k = ui.taskTab === 'done' ? ymd(new Date(t.doneAt || t.created)) : t.due ? (t.due < today ? 'late' : t.due) : 'none'; (groups[k] = groups[k] || []).push(t); });
  const label = (k) => (k === 'late' ? '<span class="danger">En retard</span>' : k === 'none' ? 'Sans date' : relDay(k));
  return `${head('Tâches', `${s.tasks.filter((t) => !t.done).length} ouvertes · ${C.rangeStats(ws, we).accomplished.length} terminées cette semaine`, `<button class="btn primary" data-act="newTask">${icon('plus', 18)}<span class="hide-sm">Nouvelle</span></button>`)}
  ${quickAdd('qa2')}
  <p class="hint">Astuce : « demain », « lundi », « 25/12 », « 14h30 », « ! » haute, « !! » critique, « #projet », « chaque semaine ».</p>
  ${seg('taskTab', ui.taskTab, [['today', "Aujourd'hui"], ['week', 'Semaine'], ['upcoming', 'À venir'], ['inbox', 'Boîte'], ['all', 'Toutes'], ['done', 'Terminées']])}
  ${Object.keys(groups).length ? Object.entries(groups).map(([k, ts]) => `<section class="group"><h3 class="gh">${label(k)} <span>${ts.length}</span></h3><div class="list card flush">${ts.map(taskItem).join('')}</div></section>`).join('') : empty('check', 'Tout est sous contrôle', 'Aucune tâche dans cette vue.')}`;
};

VIEWS.vision = () => {
  const s = S(), today = ymd();
  const vs = s.visions.filter((v) => ui.vArea === 'all' || v.area === ui.vArea);
  const missing = AREAS.filter((a) => !s.visions.some((v) => v.area === a.id));
  const streak = visualStreak(), doneToday = !!(s.visualized || {})[today];
  const steps = [
    ['1', LL('Imagine', 'Imagine'), LL('Une image forte + un titre clair : ce que tu veux vivre.', 'A strong image + a clear title: what you want to live.')],
    ['2', LL('Ressens', 'Feel'), LL('Une phrase au présent (« Je… ») et les émotions que tu ressentiras.', 'A present-tense sentence (“I…”) and the feelings you will have.')],
    ['3', LL('Agis', 'Act'), LL('Un petit pas concret, une date cible, des objectifs liés.', 'One small concrete step, a target date, linked goals.')],
  ];
  return `<div data-notr>${head(LL('Vision board', 'Vision board'), s.profile.yearTheme ? esc(s.profile.yearTheme) : LL('Ce que tu construis — vu, ressenti et appliqué chaque jour.', 'What you are building — seen, felt and acted on every day.'), `${s.visions.length ? `<button class="btn ghost" data-act="visualize">${icon('sparkles', 18)}<span class="hide-sm">${LL('Visualiser', 'Visualize')}</span></button>` : ''}<button class="btn primary" data-act="newVision">${icon('plus', 18)}<span class="hide-sm">${LL('Vision', 'Vision')}</span></button>`)}
  <details class="card vhow" ${s.visions.length < 3 ? 'open' : ''}><summary><b>${icon('help', 16)} ${LL('Comment ça marche ?', 'How does it work?')}</b><span class="muted small">${LL('3 étapes · 2 minutes par jour', '3 steps · 2 minutes a day')}</span></summary>
    <div class="vsteps">${steps.map(([n, t, d]) => `<div><i>${n}</i><b>${t}</b><p>${d}</p></div>`).join('')}</div>
    <p class="muted small">${LL('Chaque jour, une « vision du jour » s’affiche sur l’accueil, dans la notification du matin et sur WhatsApp. Visualise 2 minutes, puis fais le petit pas.', 'Every day a “vision of the day” shows on Home, in the morning notification and on WhatsApp. Visualize for 2 minutes, then take the small step.')}</p></details>
  ${s.visions.length ? `<section class="card vritual"><div><b>${doneToday ? '✅ ' + LL('Visualisé aujourd’hui', 'Visualized today') : '🌅 ' + LL('Rituel du jour : 2 minutes', 'Daily ritual: 2 minutes')}</b><p class="muted small">${streak ? LL(`${streak} jour(s) de suite`, `${streak} day(s) in a row`) + ' 🔥' : LL('Visualise tes visions pour les ancrer.', 'Visualize your visions to anchor them.')}</p></div><div class="btns"><button class="btn primary sm" data-act="visualize">${icon('sparkles', 16)} ${LL('Visualiser', 'Visualize')}</button><button class="btn ghost sm" data-act="wallpaper">${icon('download', 16)} ${LL('Fond d’écran', 'Wallpaper')}</button></div></section>` : ''}
  ${s.visions.length ? `<div class="chips scroll"><button class="chip ${ui.vArea === 'all' ? 'on' : ''}" data-act="seg" data-k="vArea" data-v="all">${LL('Toutes', 'All')} · ${s.visions.length}</button>${AREAS.map((a) => { const n = s.visions.filter((v) => v.area === a.id).length; return n ? `<button class="chip ${ui.vArea === a.id ? 'on' : ''}" data-act="seg" data-k="vArea" data-v="${a.id}">${VK.kit(a.id).e} ${a.label} · ${n}</button>` : ''; }).join('')}</div>` : ''}
  ${vs.length ? `<div class="masonry">${vs.map(visionCard).join('')}</div>` : ''}
  ${missing.length ? `<section class="vstart"><h2>${s.visions.length ? LL('Complète ton board', 'Complete your board') : LL('Commence par un domaine de ta vie', 'Start with an area of your life')}</h2><p class="muted small">${LL('Une idée, une image et une affirmation te sont proposées : tu ajustes et tu enregistres.', 'An idea, an image and an affirmation are suggested: adjust and save.')}</p><div class="vstart-g">${missing.map((a) => `<button class="vst" style="--c:${a.color}" data-act="visionStart" data-area="${a.id}"><span>${VK.kit(a.id).e}</span><b>${a.label}</b><small>${esc(VK.tx(VK.kit(a.id).ideas[0].t))}</small></button>`).join('')}</div></section>` : ''}</div>`;
};
function visualStreak() {
  const m = S().visualized || {};
  let d = new Date(), n = 0;
  if (!m[ymd(d)]) d = addDays(d, -1);
  while (m[ymd(d)]) { n++; d = addDays(d, -1); }
  return n;
}

VIEWS.goals = () => {
  const h = ui.goalH, key = C.periodKey(h, ui.goalRef);
  const gs = C.goalsOf(h, key);
  const avg = gs.length ? Math.round(gs.reduce((a, g) => a + C.goalProgress(g), 0) / gs.length) : 0;
  const lbl = h === 'year' ? key : h === 'month' ? cap(fMonth(ui.goalRef)) : (() => { const s0 = startOfWeek(ui.goalRef); return `Semaine ${key.split('W')[1]} · ${fShort(ymd(s0))} → ${fShort(ymd(addDays(s0, 6)))}`; })();
  const parentH = h === 'week' ? 'month' : h === 'month' ? 'year' : null;
  return `${head('Objectifs', 'Année → mois → semaine. Les objectifs non atteints sont reportés automatiquement.', `<button class="btn primary" data-act="newGoal">${icon('plus', 18)}<span class="hide-sm">Objectif</span></button>`)}
  ${seg('goalH', h, [['year', 'Année'], ['month', 'Mois'], ['week', 'Semaine']])}
  <div class="period"><button class="icon-btn" data-act="goalNav" data-d="-1">${icon('left')}</button><b>${lbl}</b><button class="icon-btn" data-act="goalNav" data-d="1">${icon('right')}</button></div>
  <section class="card"><div class="score-top"><span>Avancement global</span><b>${avg}<small> %</small></b></div>${bar(avg, 'grad')}</section>
  ${gs.length ? `<div class="list goals">${gs.map(goalItem).join('')}</div>` : empty('target', 'Aucun objectif sur cette période', parentH ? 'Décline tes objectifs de niveau supérieur en actions concrètes.' : 'Fixe 3 à 5 objectifs majeurs pour l’année.', parentH ? `<button class="btn ghost" data-act="deriveGoals">${icon('sparkles', 18)} Importer depuis ${parentH === 'year' ? "l'année" : 'le mois'}</button>` : '')}`;
};

VIEWS.projects = () => {
  const s = S();
  const cols = [['todo', 'À réaliser'], ['doing', 'En cours'], ['done', 'Réalisés']];
  const col = (st) => s.projects.filter((p) => p.status === st).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  return `${head('Projets', `${col('doing').length} en cours · ${col('done').length} réalisés`, `<button class="btn primary" data-act="newProject">${icon('plus', 18)}<span class="hide-sm">Projet</span></button>`)}
  <div class="only-sm">${seg('projTab', ui.projTab, cols)}</div>
  <div class="kanban">${cols.map(([k, l]) => `<section class="kcol ${ui.projTab === k ? 'sel' : ''}"><h3 class="gh">${l} <span>${col(k).length}</span></h3>${col(k).map(projectCard).join('') || `<p class="muted small pad">Vide</p>`}</section>`).join('')}</div>`;
};

VIEWS.project = ({ id }) => {
  const p = C.byId('projects', id);
  if (!p) return empty('folder', 'Projet introuvable', '');
  const ts = S().tasks.filter((t) => t.projectId === id).sort((a, b) => a.done - b.done || C.byDue(a, b));
  const pr = C.projectProgress(p);
  const ppl = (p.people || []).map((x) => C.byId('people', x)).filter(Boolean);
  return `${head(esc(p.title), `${C.area(p.area).label}${p.due ? ' · échéance ' + fDay(p.due) + ' (' + countdown(p.due) + ')' : ''}`, `<button class="btn ghost" data-act="editProject" data-id="${id}">${icon('edit', 18)}<span class="hide-sm">Modifier</span></button>`)}
  <a class="back" href="#/projects">${icon('left', 16)} Projets</a>
  <section class="card"><div class="score-top"><span>Avancement</span><b>${pr}<small> %</small></b></div>${bar(pr, 'grad')}${p.desc ? `<p class="muted">${esc(p.desc)}</p>` : ''}
  <div class="seg sm">${[['todo', 'À réaliser'], ['doing', 'En cours'], ['done', 'Réalisé']].map(([v, l]) => `<button class="${p.status === v ? 'on' : ''}" data-act="projStatus" data-id="${id}" data-v="${v}">${l}</button>`).join('')}</div></section>
  <section class="card"><div class="card-h"><h2>Tâches</h2><button class="btn ghost sm" data-act="newTask" data-project="${id}">${icon('plus', 16)} Tâche</button></div><div class="list">${ts.map(taskItem).join('') || '<p class="muted small pad">Découpe ce projet en tâches concrètes.</p>'}</div></section>
  ${ppl.length ? `<section class="card"><div class="card-h"><h2>Personnes impliquées</h2></div><div class="list">${ppl.map(personItem).join('')}</div></section>` : ''}`;
};

VIEWS.agenda = () => {
  const s = S(), ref = ui.agRef, first = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const start = startOfWeek(first), today = ymd();
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), k = ymd(d);
    if (i >= 35 && d.getMonth() !== ref.getMonth()) break;
    const n = s.events.filter((e) => e.date === k).length, t = s.tasks.filter((x) => x.due === k && !x.done).length;
    const pd = s.projects.some((p) => p.due === k && p.status !== 'done');
    cells.push(`<button class="cday ${d.getMonth() !== ref.getMonth() ? 'out' : ''} ${k === today ? 'today' : ''} ${k === ui.agSel ? 'sel' : ''}" data-act="agSel" data-v="${k}"><span>${d.getDate()}</span><i>${n ? '<b class="e"></b>' : ''}${t ? '<b class="t"></b>' : ''}${pd ? '<b class="p"></b>' : ''}</i></button>`);
  }
  const sel = ui.agSel;
  const evs = s.events.filter((e) => e.date === sel).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const ts = s.tasks.filter((t) => t.due === sel).sort(C.byDue);
  const pds = s.projects.filter((p) => p.due === sel);
  return `${head('Agenda', 'Tâches, rendez-vous et échéances au même endroit.', `<button class="btn ghost" data-act="exportICS" title="Exporter vers le calendrier du téléphone">${icon('download', 18)}<span class="hide-sm">Sync calendrier</span></button><button class="btn primary" data-act="newEvent" data-date="${sel}">${icon('plus', 18)}<span class="hide-sm">Rendez-vous</span></button>`)}
  <section class="card cal"><div class="period"><button class="icon-btn" data-act="agNav" data-d="-1">${icon('left')}</button><b>${cap(fMonth(ref))}</b><button class="icon-btn" data-act="agNav" data-d="1">${icon('right')}</button></div>
  <div class="cgrid">${weekdayInitials().map((d) => `<div class="cwd">${d}</div>`).join('')}${cells.join('')}</div>
  <div class="legend"><span><b class="e"></b>Rendez-vous</span><span><b class="t"></b>Tâches</span><span><b class="p"></b>Échéance projet</span></div></section>
  <section class="card"><div class="card-h"><h2>${cap(relDay(sel))}</h2><button class="btn ghost sm" data-act="newTask" data-due="${sel}">${icon('plus', 16)} Tâche</button></div>
  <div class="list">${evs.map(eventItem).join('')}${pds.map((p) => `<div class="item" data-act="openProject" data-id="${p.id}"><div class="time">${icon('flag', 16)}</div><div class="item-main"><div class="item-title">${LL('Échéance : ', 'Deadline: ')}${esc(p.title)}</div></div></div>`).join('')}${ts.map(taskItem).join('')}${!evs.length && !ts.length && !pds.length ? '<p class="muted small pad">Journée libre.</p>' : ''}</div></section>
  <section class="card"><div class="card-h"><h2>Connexion calendrier</h2></div><p class="muted small">« Sync calendrier » génère un fichier .ics avec alarmes : ouvre-le sur ton téléphone pour l’ajouter à Google Agenda, Apple Calendrier ou Outlook (rappels natifs). Chaque rendez-vous a aussi un bouton Google Agenda direct.</p><div class="btns"><label class="btn ghost">${icon('upload', 18)} Importer un .ics<input type="file" accept=".ics,text/calendar" hidden data-change="importICS"></label></div></section>`;
};

VIEWS.journal = () => {
  const s = S();
  const types = Object.entries(JTYPES).filter(([k]) => !['resume', 'ia'].includes(k));
  const list = s.journal.filter((j) => ui.jFilter === 'all' || j.type === ui.jFilter || (ui.jFilter === 'lessons' && ['erreur', 'echec', 'difficulte', 'lecon'].includes(j.type)) || (ui.jFilter === 'doubts' && ['doute', 'question'].includes(j.type)));
  const groups = {};
  list.slice(0, 200).forEach((j) => (groups[j.date] = groups[j.date] || []).push(j));
  return `${head('Journal', 'Victoires, erreurs, échecs, difficultés, doutes, questions, leçons.', `<button class="btn ghost" data-act="aiAnalyze">${icon('sparkles', 18)}<span class="hide-sm">Analyse IA</span></button>`)}
  <section class="card composer">
    <div class="chips scroll">${types.map(([k, t]) => `<button class="chip ${ui.jType === k ? 'on' : ''}" data-act="seg" data-k="jType" data-v="${k}" style="--c:${t.color}">${icon(t.icon, 14)}${t.label}</button>`).join('')}</div>
    <form data-journal><div class="ta-wrap"><textarea id="jtext" name="text" rows="3" placeholder="${{ victoire: 'Qu’as-tu accompli ?', erreur: 'Quelle erreur, et que ferais-tu différemment ?', echec: 'Qu’est-ce qui n’a pas marché ? Pourquoi ?', difficulte: 'Quel obstacle rencontres-tu ?', doute: 'Qu’est-ce qui te fait douter ?', question: 'Quelle question te travaille ?', lecon: 'Quelle leçon retiens-tu ?', idee: 'Note ton idée…', gratitude: 'Pour quoi es-tu reconnaissant ?' }[ui.jType] || 'Écris librement…'}"></textarea></div>
    <div class="btns"><button type="button" class="btn ghost" data-act="dictate" data-target="jtext">${icon('mic', 18)} Dicter</button><button type="button" class="btn ghost" data-act="recordAudio">${icon('rec', 14)} Mémo audio</button><span class="sp"></span><button class="btn primary">Enregistrer</button></div></form>
  </section>
  <div class="chips scroll">${[['all', 'Tout'], ['victoire', 'Victoires'], ['lessons', 'Erreurs & leçons'], ['doubts', 'Doutes & questions'], ['idee', 'Idées'], ['resume', 'Résumés auto'], ['ia', 'Analyses IA']].map(([k, l]) => `<button class="chip ${ui.jFilter === k ? 'on' : ''}" data-act="seg" data-k="jFilter" data-v="${k}">${l}</button>`).join('')}</div>
  ${Object.keys(groups).length ? Object.entries(groups).map(([d, js]) => `<section class="group"><h3 class="gh">${relDay(d)}</h3><div class="card flush">${js.map(journalItem).join('')}</div></section>`).join('') : empty('book', 'Journal vide', 'Écris ou dicte ta première entrée.')}`;
};

/* ---------- Merveilles de Dieu : carnet d'action de grâce, mois par mois ---------- */
const GRACE_RX = /^\s*(seigneur|lord)[\s,]*(je te rends gr[aâ]ce|i thank you|thank you)\s*(pour|for)?\s*[:,…\.]*\s*/i;
const graceClean = (t) => t.replace(GRACE_RX, '').trim();
const monthName = (y, m) => cap(new Intl.DateTimeFormat(locale(), { month: 'long' }).format(new Date(y, m, 1)));
const gracesOf = (y) => { const by = Array.from({ length: 12 }, () => []); (S().graces || []).filter((g) => g.date?.startsWith(y + '-')).sort((a, b) => a.date.localeCompare(b.date) || (a.created || '').localeCompare(b.created || '')).forEach((g) => by[+g.date.slice(5, 7) - 1].push(g)); return by; };
function graceText(y, m) {
  const by = gracesOf(y), months = m == null ? by.map((l, i) => [i, l]).filter(([, l]) => l.length) : [[m, by[m]]];
  return [`🙏 *${LL('Merveilles de Dieu', 'God’s wonders')} — ${m == null ? y : monthName(y, m) + ' ' + y}*`, LL('Seigneur, je te rends grâce pour :', 'Lord, I thank you for:'),
    ...months.flatMap(([i, l]) => [...(m == null ? ['', `*${monthName(y, i)}*`] : ['']), ...l.map((g) => `• ${g.text}`)])].join('\n');
}
VIEWS.graces = () => {
  const y = ui.gYear, now = new Date(), cur = y === now.getFullYear() ? now.getMonth() : -1;
  const by = gracesOf(y), total = by.reduce((n, l) => n + l.length, 0), filled = by.filter((l) => l.length).length;
  const order = cur >= 0 ? [...Array(12).keys()].filter((i) => i <= cur).reverse().concat([...Array(12).keys()].filter((i) => i > cur)) : [...Array(12).keys()];
  const mSel = Math.min(Math.max(ui.gMonth, 0), 11);
  return `<div data-notr>${head(LL('Merveilles de Dieu', 'God’s wonders'), LL('Chaque mois, écris ce que Dieu a fait pour toi.', 'Each month, write down what God has done for you.'), `<button class="btn ghost" data-act="graceShare" ${total ? '' : 'disabled'}>${icon('wa', 18)}<span class="hide-sm">${LL('Partager l’année', 'Share the year')}</span></button>`)}
  <section class="card grace-hero">
    <p class="grace-pre">${LL('Seigneur, je te rends grâce pour…', 'Lord, I thank you for…')}</p>
    <form data-grace><div class="ta-wrap"><textarea id="gtext" name="text" rows="3" placeholder="${LL('la santé de ma famille, ce contrat signé, cette rencontre…', 'my family’s health, that signed contract, that meeting…')}"></textarea></div>
    <div class="btns"><select name="month" aria-label="${LL('Mois', 'Month')}" class="sel-sm">${[...Array(12).keys()].map((i) => `<option value="${i}" ${i === mSel ? 'selected' : ''}>${monthName(y, i)} ${y}</option>`).join('')}</select><button type="button" class="btn ghost" data-act="dictate" data-target="gtext">${icon('mic', 18)} ${LL('Dicter', 'Dictate')}</button><span class="sp"></span><button class="btn primary">${icon('heart', 18)} ${LL('Rendre grâce', 'Give thanks')}</button></div></form>
  </section>
  <div class="grace-year"><button class="icon-btn" data-act="graceYear" data-d="-1" aria-label="${LL('Année précédente', 'Previous year')}">${icon('left', 20)}</button><div><b>${y}</b><small>${total} ${LL(total > 1 ? 'merveilles' : 'merveille', total > 1 ? 'wonders' : 'wonder')} · ${filled}/12 ${LL('mois', 'months')}</small></div><button class="icon-btn" data-act="graceYear" data-d="1" aria-label="${LL('Année suivante', 'Next year')}">${icon('right', 20)}</button></div>
  ${bar(Math.round((filled / 12) * 100), 'gold')}
  <div class="grace-grid">${order.map((i) => { const l = by[i], future = cur >= 0 && i > cur; return `<section class="card grace-month ${i === cur ? 'now' : ''} ${future ? 'future' : ''}">
    <div class="gm-h"><h3>${monthName(y, i)}${i === cur ? ` <span class="gm-tag">${LL('ce mois', 'this month')}</span>` : ''}</h3><span class="gm-n">${l.length || ''}</span></div>
    ${l.length ? `<ul class="gm-list">${l.map((g) => `<li data-act="editGrace" data-id="${g.id}"><span class="gm-d">${+g.date.slice(8, 10)}</span><span>${esc(g.text)}</span></li>`).join('')}</ul>` : `<p class="muted small">${future ? LL('À venir…', 'Coming…') : LL('Pas encore de merveille notée.', 'No wonder written yet.')}</p>`}
    <div class="btns"><button class="btn ghost sm" data-act="graceAdd" data-m="${i}">${icon('plus', 16)} ${LL('Ajouter', 'Add')}</button>${l.length ? `<button class="btn ghost sm" data-act="graceShare" data-m="${i}">${icon('wa', 16)}</button><button class="btn ghost sm" data-act="graceCopy" data-m="${i}" aria-label="${LL('Copier', 'Copy')}">${icon('copy', 16)}</button>` : ''}</div>
  </section>`; }).join('')}</div></div>`;
};

VIEWS.people = () => {
  const q = ui.pq.toLowerCase();
  const list = S().people.filter((p) => !q || [p.name, p.company, p.context, p.tags].join(' ').toLowerCase().includes(q)).sort((a, b) => (a.nextFollow || '9').localeCompare(b.nextFollow || '9'));
  return `${head('Personnes', `${S().people.length} contacts · réseau & relances`, `<button class="btn primary" data-act="newPerson">${icon('plus', 18)}<span class="hide-sm">Personne</span></button>`)}
  <div class="search">${icon('search', 18)}<input id="pq" placeholder="Rechercher nom, entreprise, contexte…" value="${esc(ui.pq)}" data-input="pq"></div>
  ${list.length ? `<div class="list card flush">${list.map(personItem).join('')}</div>` : empty('users', 'Aucune personne', 'Note chaque rencontre clé : contexte, date, prochaine relance.')}`;
};

VIEWS.habits = () => {
  const s = S(), days = [...Array(7)].map((_, i) => addDays(new Date(), i - 6));
  return `${head('Habitudes', `Régularité 7 jours : ${C.habitWeekRate() ?? 0} %`, `<button class="btn primary" data-act="newHabit">${icon('plus', 18)}<span class="hide-sm">Habitude</span></button>`)}
  ${s.habits.length ? `<section class="card flush">${s.habits.map((h) => `<div class="habit"><div class="item-main" data-act="editHabit" data-id="${h.id}"><div class="item-title">${esc(h.title)}</div><div class="meta"><span>${icon('flame', 12)} ${C.habitStreak(h)} j</span></div></div><div class="hdays">${days.map((d) => { const k = ymd(d); return `<button class="hday ${h.log[k] ? 'on' : ''}" data-act="habit" data-id="${h.id}" data-d="${k}" title="${fDay(k)}"><small>${weekdayInitials()[(d.getDay() + 6) % 7]}</small>${icon('tick', 12)}</button>`; }).join('')}</div></div>`).join('')}</section>` : empty('repeat', 'Aucune habitude', 'Sport, lecture, prière, prospection… construis ta régularité.')}`;
};

function chart14() {
  const days = [...Array(14)].map((_, i) => ymd(addDays(new Date(), i - 13)));
  const vals = days.map((d) => S().tasks.filter((t) => t.done && t.doneAt && ymd(new Date(t.doneAt)) === d).length);
  const max = Math.max(4, ...vals), W = 560, H = 140, bw = W / 14;
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 22}" preserveAspectRatio="none" role="img" aria-label="Tâches terminées sur 14 jours">${vals.map((v, i) => { const h = Math.max(2, (v / max) * H); return `<rect x="${i * bw + 6}" y="${H - h}" width="${bw - 12}" height="${h}" rx="4" class="${days[i] === ymd() ? 'cur' : ''}"><title>${fDay(days[i])} : ${v}</title></rect>${v ? `<text x="${i * bw + bw / 2}" y="${H - h - 5}" text-anchor="middle">${v}</text>` : ''}<text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle" class="ax">${parseYmd(days[i]).getDate()}</text>`; }).join('')}</svg>`;
}

VIEWS.reports = ({ k }) => {
  if (k && ['day', 'week', 'month', 'year'].includes(k) && ui._rk !== location.hash) { ui.rKind = k; ui._rk = location.hash; }
  const r = C.buildReport(ui.rKind, ui.rRef);
  const s = S();
  return `${head('Rapports', 'Générés automatiquement chaque jour, semaine, mois et année.')}
  ${seg('rKind', ui.rKind, [['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']])}
  <div class="period"><button class="icon-btn" data-act="rNav" data-d="-1">${icon('left')}</button><b>${esc(r.title)}</b><button class="icon-btn" data-act="rNav" data-d="1">${icon('right')}</button></div>
  <div class="grid2">
    <section class="card"><pre class="report">${esc(r.text)}</pre>
    <div class="btns"><button class="btn primary" data-act="sendReport" data-k="${ui.rKind}" data-to="wa">${icon('wa', 18)} WhatsApp</button><button class="btn ghost" data-act="sendReport" data-k="${ui.rKind}" data-to="share">${icon('share', 18)} Partager</button><button class="btn ghost" data-act="sendReport" data-k="${ui.rKind}" data-to="mail">${icon('mail', 18)} E-mail</button><button class="btn ghost" data-act="sendReport" data-k="${ui.rKind}" data-to="copy">${icon('copy', 18)} Copier</button>${s.profile.webhook ? `<button class="btn ghost" data-act="sendReport" data-k="${ui.rKind}" data-to="hook">${icon('zap', 18)} Automatisation</button>` : ''}</div></section>
    <div>
      ${aiCard()}
      <section class="card"><div class="card-h"><h2>14 derniers jours</h2><span class="muted small">tâches terminées</span></div>${chart14()}</section>
      <section class="card"><div class="card-h"><h2>Succès</h2></div><div class="badges">${C.badges().map((b) => `<div class="badge ${b.ok ? 'ok' : ''}" title="${b.desc}">${icon('trophy', 18)}<b>${b.label}</b><small>${b.desc}</small></div>`).join('')}</div></section>
    </div>
  </div>
  ${s.reports.length ? `<section class="group"><h3 class="gh">Archives automatiques <span>${s.reports.length}</span></h3><div class="card flush">${s.reports.slice(0, 30).map((x) => `<div class="item" data-act="openArchive" data-id="${x.id}"><div class="time">${icon('note', 16)}</div><div class="item-main"><div class="item-title">${esc(x.title)}</div><div class="meta"><span>${fDay(ymd(new Date(x.created)))}</span></div></div></div>`).join('')}</div></section>` : ''}`;
};

VIEWS.review = ({ k = 'week' }) => {
  const isM = k === 'month';
  const key = isM ? (S().meta.pendingReview?.month || monthKey(new Date())) : (S().meta.pendingReview?.week || isoWeek(new Date()));
  const prev = S().reviews[key] || {};
  const r = C.buildReport(isM ? 'month' : 'week', isM ? parseYmd(key + '-01') : new Date());
  const F = (n, l, ph) => `<div class="field"><label class="fl">${l}</label><div class="ta-wrap"><textarea id="rv_${n}" name="${n}" rows="3" placeholder="${ph}">${esc(prev[n] || '')}</textarea><button type="button" class="mic" data-act="dictate" data-target="rv_${n}">${icon('mic', 16)}</button></div></div>`;
  return `${head(isM ? 'Revue mensuelle' : 'Revue hebdomadaire', key)}
  <a class="back" href="#/today">${icon('left', 16)} Retour</a>
  <section class="card"><details><summary>Voir le bilan chiffré</summary><pre class="report">${esc(r.text)}</pre></details></section>
  <form class="card form" data-review="${k}" data-key="${key}">
    ${F('wins', 'Victoires', 'Une par ligne')}
    ${F('mistakes', 'Erreurs & échecs', 'Ce qui n’a pas marché')}
    ${F('hard', 'Difficultés rencontrées', 'Obstacles, blocages')}
    ${F('doubts', 'Doutes & questionnements', 'Ce qui te travaille')}
    ${F('lessons', 'Leçons apprises', 'Ce que tu retiens')}
    ${F('next', isM ? 'Objectifs du mois prochain' : 'Priorités de la semaine prochaine', isM ? 'Un objectif par ligne → créés automatiquement' : 'Une par ligne → tâches créées lundi')}
    <div class="field"><label class="fl">Note de la ${isM ? 'période' : 'semaine'} : <output id="rvn">${prev.rating || 7}</output>/10</label><input type="range" name="rating" min="1" max="10" value="${prev.rating || 7}" oninput="rvn.value=this.value"></div>
    <div class="form-actions"><span class="sp"></span><button class="btn primary">Valider la revue (+50 XP)</button></div>
  </form>`;
};

VIEWS.settings = () => {
  const p = S().profile, perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `${head('Réglages', 'Profil, notifications, automatisations, sauvegarde.')}
  <form class="card form" data-settings>
    <h2>Profil</h2>
    <div class="row2"><div class="field"><label class="fl">Prénom</label><input name="name" value="${esc(p.name)}"></div><div class="field"><label class="fl">Langue · Language</label><select name="lang"><option value="fr" ${getLang() === 'fr' ? 'selected' : ''}>Français</option><option value="en" ${getLang() === 'en' ? 'selected' : ''}>English</option></select></div></div>
    <div class="field"><label class="fl">Mot de l’année</label><input name="word" value="${esc(p.word)}" placeholder="Discipline"></div>
    <div class="field"><label class="fl">Thème / intention de l’année</label><input name="yearTheme" value="${esc(p.yearTheme)}" placeholder="L’année de l’exécution"></div>
    <div class="row2"><div class="field"><label class="fl">Numéro WhatsApp (indicatif inclus)</label><input name="whatsapp" type="tel" value="${esc(p.whatsapp)}" placeholder="+225 07 00 00 00 00"></div><div class="field"><label class="fl">E-mail des rapports</label><input name="email" type="email" value="${esc(p.email)}"></div></div>
    <h2>Rythme & rappels</h2>
    <div class="row3"><div class="field"><label class="fl">Brief du matin</label><select name="morningHour">${[5, 6, 7, 8, 9].map((h) => `<option ${+p.morningHour === h ? 'selected' : ''} value="${h}">${h}h</option>`).join('')}</select></div><div class="field"><label class="fl">Résumé du soir</label><select name="summaryHour">${[18, 19, 20, 21, 22, 23].map((h) => `<option ${+p.summaryHour === h ? 'selected' : ''} value="${h}">${h}h</option>`).join('')}</select></div><div class="field"><label class="fl">Rappel avant</label><select name="remindLead">${[0, 5, 10, 15, 30, 60].map((m) => `<option ${+p.remindLead === m ? 'selected' : ''} value="${m}">${m} min</option>`).join('')}</select></div></div>
    <h2>Automatisations</h2>
    <div class="field"><label class="fl">Webhook (n8n, Make, Zapier…)</label><input name="webhook" type="url" value="${esc(p.webhook)}" placeholder="https://hook.eu1.make.com/…"><small class="muted">Reçoit les résumés quotidiens, bilans hebdo/mensuels/annuels en JSON → envoi WhatsApp auto (WhatsApp Cloud API / Twilio), e-mail, Google Sheets, Notion…</small></div>
    <label class="switch"><input type="checkbox" name="autoWebhook" ${p.autoWebhook ? 'checked' : ''}><span></span> Envoyer automatiquement le résumé quotidien au webhook</label>
    <h2>Apparence</h2>
    ${`<div class="seg sm">${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) => `<label><input type="radio" name="theme" value="${v}" data-change="theme" ${(p.theme || 'auto') === v ? 'checked' : ''} hidden>${l}</label>`).join('')}</div>`}
    <div class="form-actions"><span class="sp"></span><button class="btn primary">Enregistrer</button></div>
  </form>
  ${syncCard()}
  ${autoCard()}
  <section class="card"><h2>Connexions</h2>
    <div class="conn"><div>${icon('bell')}<div><b>Notifications</b><small>${perm === 'granted' ? (Sync.enabled() ? 'Activées · rappels même app fermée' : 'Activées (app ouverte) · active la synchro pour l’app fermée') : perm === 'denied' ? 'Bloquées dans le navigateur' : perm === 'unsupported' ? 'Non supportées ici' : 'Désactivées'}</small></div></div><button class="btn ghost sm" data-act="enableNotif">${perm === 'granted' ? 'Tester' : 'Activer'}</button></div>
    <div class="conn"><div>${icon('zap')}<div><b>Webhook</b><small>${p.webhook ? 'Configuré' : 'Non configuré'}</small></div></div><button class="btn ghost sm" data-act="testHook" ${p.webhook ? '' : 'disabled'}>Tester</button></div>
    <div class="conn"><div>${icon('calendar')}<div><b>Calendrier du téléphone</b><small>Export .ics avec alarmes natives</small></div></div><button class="btn ghost sm" data-act="exportICS">Exporter</button></div>
    <div class="conn"><div>${icon('download')}<div><b>Installer l’application</b><small>Écran d’accueil téléphone & ordinateur</small></div></div><button class="btn ghost sm" data-act="install">Installer</button></div>
  </section>
  <section class="card"><h2>Données</h2><p class="muted small">Tes données sont stockées sur cet appareil (fonctionne hors ligne)${Sync.enabled() ? ' et synchronisées en ligne' : ''}. La sauvegarde JSON reste utile comme archive.</p>
    <div class="btns"><button class="btn ghost" data-act="backup">${icon('download', 18)} Sauvegarder</button><label class="btn ghost">${icon('upload', 18)} Restaurer<input type="file" accept="application/json" hidden data-change="restore"></label><button class="btn ghost" data-act="loadDemo">${icon('sparkles', 18)} Charger l’exemple</button><button class="btn ghost danger" data-act="reset">${icon('trash', 18)} Tout effacer</button></div>
  </section>`;
};

/* ================= Synchro, IA, modèles, mode d'emploi ================= */
function syncLabel() {
  const st = Sync.status;
  const at = st.at ? ' · ' + st.at.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : '';
  return { ok: LL('À jour', 'Up to date') + at, sync: LL('Synchronisation…', 'Syncing…'), error: LL('Hors ligne ou erreur — nouvel essai automatique', 'Offline or error — retrying automatically'), off: LL('Inactive', 'Off') }[st.state];
}
function syncCard() {
  if (!Sync.enabled()) return `<section class="card"><h2>${icon('refresh', 18)} Synchronisation multi-appareils</h2>
    <p class="muted small">Mêmes données sur téléphone et ordinateur, en temps réel. Active-la aussi pour : rappels <b>même application fermée</b>, <b>bot WhatsApp</b> et <b>analyse IA</b> du journal.</p>
    <div class="btns"><button class="btn primary" data-act="syncCreate">${icon('plus', 18)} Activer sur cet appareil</button><button class="btn ghost" data-act="syncJoin">${icon('link', 18)} J’ai déjà une clé</button></div></section>`;
  const lbl = syncLabel();
  return `<section class="card"><h2>${icon('refresh', 18)} Synchronisation</h2>
    <div class="conn"><div>${icon('check')}<div><b>Active</b><small id="syncState">${lbl}</small></div></div><button class="btn ghost sm" data-act="syncNow">Synchroniser</button></div>
    <div class="field"><label class="fl">Clé secrète de ton espace</label><div class="keybox"><code>${esc(Sync.key())}</code><button class="icon-btn" data-act="syncCopy" aria-label="Copier">${icon('copy', 16)}</button></div><small class="muted">Garde-la privée : elle donne accès à toutes tes données. Sur ton autre appareil : Réglages → « J’ai déjà une clé », ou ouvre le lien d’appairage.</small></div>
    <div class="btns"><button class="btn ghost" data-act="syncLink">${icon('copy', 18)} Copier le lien d’appairage</button><a class="btn ghost" target="_blank" rel="noopener" href="${C.waLink(LL('Lien d’appairage Horizon (privé) : ', 'Horizon pairing link (private): ') + Sync.pairLink())}">${icon('wa', 18)} M’envoyer le lien</a><button class="btn ghost danger" data-act="syncOff">Désactiver ici</button></div>
    <h3 class="gh" style="margin-top:14px">Bot WhatsApp</h3>
    <div class="btns"><button class="btn primary sm" data-act="waLinkCode">${icon('wa', 16)} ${LL('Relier mon WhatsApp', 'Link my WhatsApp')}</button>${ui.autoSt?.whatsappLinked ? `<button class="btn ghost sm danger" data-act="waUnlink">${LL('Délier', 'Unlink')}</button>` : ''}</div>
    <p class="muted small" data-notr>${LL(`Numéro associé : <b>${esc(ui.autoSt?.whatsappPhone ? '+' + ui.autoSt.whatsappPhone : 'aucun')}</b>. Écris au numéro du bot : <code>ajoute Appeler Awa demain 10h</code>, <code>tâches</code>, <code>fait 2</code>, <code>idée …</code>, <code>résumé</code> — ou pose simplement ta question : <b>Jarvis</b> répond et agit.`, `Linked number: <b>${esc(ui.autoSt?.whatsappPhone ? '+' + ui.autoSt.whatsappPhone : 'none')}</b>. Message the bot number: <code>add Call Awa tomorrow 10am</code>, <code>tasks</code>, <code>done 2</code>, <code>idea …</code>, <code>summary</code> — or just ask your question: <b>Jarvis</b> answers and acts.`)}</p></section>`;
}
/** Tableau de bord des automatisations : ce qui tourne, ce qui manque, comment l'activer. */
function autoCard() {
  if (!Sync.enabled()) return `<section class="card" data-notr><h2>${icon('zap', 18)} ${LL('État des automatisations', 'Automation status')}</h2><p class="muted small">${LL('Active d’abord la synchronisation en ligne : c’est elle qui relie l’app au serveur (rappels app fermée, Jarvis, bot WhatsApp, résumé du soir). L’état de chaque automatisation s’affichera ici.', 'Turn on online sync first: it connects the app to the server (closed-app reminders, Jarvis, WhatsApp bot, evening summary). The status of each automation will show here.')}</p><div class="btns"><button class="btn primary sm" data-act="syncCreate">${icon('refresh', 16)} ${LL('Activer la synchronisation', 'Turn on sync')}</button><button class="btn ghost sm" data-act="syncJoin">${icon('link', 16)} ${LL('J’ai déjà une clé', 'I already have a key')}</button></div></section>`;
  if (!ui.autoSt && !ui.autoLoading) {
    ui.autoLoading = true;
    Sync.automationStatus().catch(() => null).then((r) => { ui.autoSt = r || { error: true }; ui.autoLoading = false; if (route().name === 'settings') render(); });
  }
  const st = ui.autoSt, p = S().profile, perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const row = (ok, title, txt) => `<div class="conn"><div><span class="st ${ok === true ? 'ok' : ok === false ? 'ko' : 'opt'}">${icon(ok === true ? 'tick' : ok === false ? 'alert' : 'help', 14)}</span><div><b>${title}</b><small>${txt}</small></div></div></div>`;
  if (!st) return `<section class="card" data-notr><h2>${icon('zap', 18)} ${LL('État des automatisations', 'Automation status')}</h2><p class="muted small">${LL('Vérification…', 'Checking…')}</p></section>`;
  if (st.error) return `<section class="card" data-notr><h2>${icon('zap', 18)} ${LL('État des automatisations', 'Automation status')}</h2><p class="muted small">${LL('Serveur injoignable pour l’instant.', 'Server unreachable right now.')}</p><div class="btns"><button class="btn ghost sm" data-act="autoRefresh">${icon('refresh', 16)} ${LL('Réessayer', 'Retry')}</button></div></section>`;
  const tzLocal = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `<section class="card" data-notr><h2>${icon('zap', 18)} ${LL('État des automatisations', 'Automation status')}</h2>
    ${row(Sync.status.state === 'error' ? false : true, LL('Synchronisation temps réel', 'Real-time sync'), syncLabel())}
    ${row(st.pushDevices > 0, LL('Rappels même app fermée', 'Reminders when the app is closed'), st.pushDevices > 0 ? LL(`${st.pushDevices} appareil(s) abonné(s) · brief ${p.morningHour}h, résumé ${p.summaryHour}h, rappels ${p.remindLead} min avant`, `${st.pushDevices} device(s) subscribed · brief ${p.morningHour}:00, summary ${p.summaryHour}:00, reminders ${p.remindLead} min before`) : perm === 'granted' ? LL('Touchez « Tester » dans Connexions pour abonner cet appareil', 'Tap “Test” under Connections to subscribe this device') : LL('Active les notifications (Connexions) sur chaque appareil', 'Turn on notifications (Connections) on each device'))}
    ${row(!!st.jarvis, 'Jarvis', st.jarvis ? LL(`Connecté · moteur ${st.jarvis === 'ananse' ? 'APEX IA (ANANSE)' : 'Claude'}`, `Connected · ${st.jarvis === 'ananse' ? 'APEX AI (ANANSE)' : 'Claude'} engine`) : LL('Secret ANANSE_TOKEN à ajouter dans Supabase (README)', 'Add the ANANSE_TOKEN secret in Supabase (README)'))}
    ${row(st.whatsappBot && st.whatsappLinked, LL('Bot WhatsApp & résumé du soir', 'WhatsApp bot & evening summary'), !st.whatsappBot ? LL('Côté serveur : secrets WA_* à configurer (Mode d’emploi §9)', 'Server side: WA_* secrets to configure (User guide §9)') : !st.whatsappLinked ? LL('Clique « Relier mon WhatsApp » (Synchronisation) et envoie le code au bot', 'Tap “Link my WhatsApp” (Sync) and send the code to the bot') : LL(`Actif · +${esc(st.whatsappPhone)}`, `Active · +${esc(st.whatsappPhone)}`))}
    ${row(p.webhook ? true : null, LL('Webhook (Make, n8n, Zapier)', 'Webhook (Make, n8n, Zapier)'), p.webhook ? LL(`Actif · ${p.autoWebhook ? 'résumé quotidien + bilans' : 'bilans uniquement'}`, `Active · ${p.autoWebhook ? 'daily summary + reviews' : 'reviews only'}`) : LL('Optionnel', 'Optional'))}
    ${row(st.tz === tzLocal, LL('Fuseau horaire', 'Time zone'), st.tz === tzLocal ? `${esc(st.tz)} · ${LL('heure serveur', 'server time')} ${esc(st.serverTime.slice(11))}` : LL(`Serveur : ${esc(st.tz)} · appareil : ${esc(tzLocal)} — touchez Synchroniser`, `Server: ${esc(st.tz)} · device: ${esc(tzLocal)} — tap Sync now`))}
    <div class="btns"><button class="btn ghost sm" data-act="autoRefresh">${icon('refresh', 16)} ${LL('Actualiser', 'Refresh')}</button></div></section>`;
}
function aiCard() {
  return `<section class="card ai-card"><div class="card-h"><h2>${icon('sparkles', 18)} Analyse du journal par Jarvis</h2></div>
    <p class="muted small">Erreurs qui reviennent, doutes en suspens, énergie, écarts avec tes objectifs et 5 recommandations concrètes pour la semaine.</p>
    <div class="btns">${[[7, '7 jours'], [30, '30 jours'], [90, '3 mois']].map(([d, l], i) => `<button class="btn ${i === 1 ? 'primary' : 'ghost'} sm" data-act="aiAnalyze" data-days="${d}">${l}</button>`).join('')}</div></section>`;
}

VIEWS.templates = () => `${head('Modèles', 'Plans prêts à l’emploi : visions, objectifs, projets, tâches et habitudes, datés à partir d’aujourd’hui.')}
  <div class="tpl-grid">${TEMPLATES.map((t) => `<article class="card tpl" style="--c:${t.color}" data-act="tplPreview" data-id="${t.id}"><div class="tpl-ic">${icon(t.icon, 20)}</div><h3>${esc(t.name)}</h3><p class="muted small">${esc(t.desc)}</p><div class="meta">${[['visions', 'visions'], ['goals', 'objectifs'], ['projects', 'projets'], ['tasks', 'tâches'], ['habits', 'habitudes']].filter(([k]) => t.counts[k]).map(([k, l]) => `<span>${t.counts[k]} ${l}</span>`).join('')}</div></article>`).join('')}</div>
  <section class="card"><p class="muted small">Un modèle <b>s’ajoute</b> à tes données (rien n’est effacé). Tu peux en combiner plusieurs, puis modifier ou supprimer chaque élément.</p></section>`;

const JV_SUGG = ['Que dois-je prioriser aujourd’hui ?', 'Planifie ma semaine', 'Fais le point sur mes objectifs du mois', 'Quelles erreurs reviennent dans mon journal ?', 'Ajoute : appeler le banquier demain 10h !!', 'Qui dois-je relancer cette semaine ?'];
VIEWS.jarvis = () => {
  const msgs = (S().jarvis || []).slice(-40);
  const pend = ui.jvPending;
  const bubble = (m) => `<div class="jv-msg ${m.role === 'user' ? 'me' : 'ai'}">${m.role === 'user' ? `<p>${esc(m.text).replace(/\n/g, '<br>')}</p>` : `<div class="md">${md(m.text)}</div>`}<small>${m.via === 'whatsapp' ? 'WhatsApp · ' : ''}${new Date(m.at).toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</small></div>`;
  return `${head('Jarvis', 'Ton assistant d’exécution (APEX IA) : il connaît ton planning, tes objectifs et ton journal, et peut agir.')}
  ${Sync.enabled() ? '' : `<section class="card"><p>Jarvis fonctionne avec la synchronisation en ligne.</p><div class="btns"><a class="btn primary" href="#/settings">Activer la synchronisation</a></div></section>`}
  <section class="card jv-thread" id="jvThread">
    ${msgs.length || pend ? msgs.map(bubble).join('') : `<div class="jv-empty">${icon('sparkles', 28)}<b>Bonjour${S().profile.name ? ' ' + esc(S().profile.name) : ''}, je suis Jarvis.</b><p class="muted">Demande-moi de prioriser, planifier, analyser ou d’ajouter des tâches. Je suis aussi sur WhatsApp.</p></div>`}
    ${pend ? `<div class="jv-msg me"><p>${esc(pend)}</p></div><div class="jv-msg ai typing"><span></span><span></span><span></span></div>` : ''}
  </section>
  <div class="chips scroll">${JV_SUGG.map((q) => `<button class="chip" data-act="jvAsk" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <form class="card jv-composer" data-jarvis><div class="ta-wrap"><textarea id="jvIn" name="q" rows="2" placeholder="Écris ou dicte à Jarvis…" ${pend ? 'disabled' : ''}></textarea><button type="button" class="mic" data-act="dictate" data-target="jvIn">${icon('mic', 16)}</button></div><div class="btns"><span class="sp"></span><button class="btn primary" ${pend ? 'disabled' : ''}>${icon('send', 16)} Envoyer</button></div></form>`;
};
async function jarvisSend(q) {
  q = (q || '').trim(); if (!q || ui.jvPending) return;
  if (!Sync.enabled()) { toast('Active la synchronisation pour parler à Jarvis'); location.hash = '#/settings'; return; }
  ui.jvPending = q; render(); scrollJv();
  try {
    const r = await Sync.jarvis(q, uid());
    const list = (S().jarvis ||= []);
    for (const m of r.added || []) if (!list.some((x) => x.id === m.id)) list.push(m);
    S().jarvis = list.slice(-60);
    ui.jvPending = null; C.commit();
  } catch (e) { ui.jvPending = null; render(); toast(e.message); }
  scrollJv();
}
function scrollJv() { setTimeout(() => { const t = $('#jvThread'); if (t) t.scrollTop = t.scrollHeight; window.scrollTo(0, document.body.scrollHeight); }, 30); }

let guideHtml = null, guideLang = null;
VIEWS.guide = () => {
  if (guideLang !== getLang()) { guideHtml = null; guideLang = getLang(); }
  if (guideHtml === null) { guideHtml = ''; fetch(LL('GUIDE.md', 'GUIDE.en.md')).then((r) => r.text()).then((t) => { guideHtml = md(t); render(); }).catch(() => { guideHtml = LL('<p>Mode d’emploi indisponible hors ligne.</p>', '<p>User guide unavailable offline.</p>'); render(); }); }
  const toc = guideHtml ? [...guideHtml.matchAll(/<h3 id="(md-\d+)">(.*?)<\/h3>/g)].map(([, id, t]) => `<a class="chip" href="javascript:void 0" data-act="mdJump" data-id="${id}">${t.replace(/<[^>]+>/g, '')}</a>`).join('') : '';
  return `${head("Mode d'emploi", 'Tout pour bien démarrer et aller loin.')}
  ${toc ? `<div class="chips scroll">${toc}</div>` : ''}
  <article class="card md">${guideHtml || '<p class="muted">Chargement…</p>'}</article>`;
};
function tplPreview(t) {
  const D = t.data, L = (arr, f) => (arr || []).map((x) => `<li>${f(x)}</li>`).join('');
  openSheet(esc(t.name), `<p class="muted">${esc(t.desc)}</p><div class="md">
    ${D.visions?.length ? `<h4>Visions</h4><ul>${L(D.visions, (v) => esc(v.title))}</ul>` : ''}
    ${D.goals?.length ? `<h4>${LL('Objectifs', 'Goals')}</h4><ul>${L(D.goals, (g) => `${esc(g.title)} <span class="muted">· ${horizonLabel(g.horizon)}</span>`)}</ul>` : ''}
    ${D.projects?.length ? `<h4>${LL('Projets', 'Projects')}</h4><ul>${L(D.projects, (p) => esc(p.title))}</ul>` : ''}
    ${D.tasks?.length ? `<h4>${LL('Tâches', 'Tasks')} (${D.tasks.length})</h4><ul>${L(D.tasks.slice(0, 8), (x) => esc(x.title) + (x.recur && x.recur !== 'none' ? ` <span class="muted">· ${LL('récurrente', 'recurring')}</span>` : ''))}${D.tasks.length > 8 ? '<li class="muted">…</li>' : ''}</ul>` : ''}
    ${D.habits?.length ? `<h4>${LL('Habitudes', 'Habits')}</h4><ul>${L(D.habits, (h) => esc(h.title))}</ul>` : ''}</div>
    <div class="form-actions"><span class="sp"></span><button class="btn ghost" data-act="closeSheet">Fermer</button><button class="btn primary" data-act="tplApply" data-id="${t.id}">${icon('plus', 18)} Appliquer ce modèle</button></div>`, { wide: true });
}
function applyTemplate(id) {
  const out = buildTemplate(id); if (!out) return false;
  for (const [k, v] of Object.entries(out)) S()[k] = [...v, ...S()[k]];
  return true;
}
let lastAI = null;
function showAI(res) {
  lastAI = res;
  openSheet('Analyse de Jarvis', `<p class="muted small">Période : ${fDay(res.from)} → ${fDay(res.to)}</p><div class="md">${md(res.text)}</div>
    <div class="form-actions"><button class="btn ghost" data-act="aiCopy">${icon('copy', 18)} Copier</button><a class="btn ghost" target="_blank" rel="noopener" href="${C.waLink(res.text.slice(0, 3500))}">${icon('wa', 18)} WhatsApp</a><span class="sp"></span><button class="btn primary" data-act="aiSave">Enregistrer dans le journal</button></div>`, { wide: true });
}
async function askKey() {
  openSheet('Rejoindre mon espace', `<form class="form" id="joinForm"><div class="field"><label class="fl">Clé secrète</label><input name="k" required autocomplete="off" autocapitalize="characters" placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"></div><p class="muted small">Les données de cet appareil seront fusionnées avec celles de l’espace.</p><div class="form-actions"><span class="sp"></span><button class="btn primary">Connecter</button></div></form>`, { focus: true });
  $('#joinForm').onsubmit = (e) => { e.preventDefault(); joinSpace(new FormData(e.target).get('k')); };
}
async function joinSpace(k) {
  toast('Connexion…');
  try { await Sync.enable(k); closeSheet(); toast('Synchronisation active'); location.hash = '#/settings'; render(); }
  catch (e) { toast('Échec : ' + e.message); }
}

/* ================= Feuilles & formulaires ================= */
function openSheet(title, body, { focus = false, wide = false } = {}) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="scrim" data-act="closeSheet"></div><div class="sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${tr(title).replace(/"/g, '&quot;')}"><div class="grab"></div><div class="sheet-h"><h3 data-notr>${tr(title)}</h3><button class="icon-btn" data-act="closeSheet" aria-label="Fermer">${icon('x')}</button></div><div class="sheet-b">${body}</div></div>`;
  translateDom(root);
  requestAnimationFrame(() => root.classList.add('open'));
  hydrate(root);
  if (focus) setTimeout(() => root.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),textarea')?.focus(), 60);
}
function closeSheet() { const r = $('#sheet-root'); r.classList.remove('open'); stopDictation(); setTimeout(() => { if (!r.classList.contains('open')) r.innerHTML = ''; }, 220); }

const opt = (arr) => arr.map(([v, l]) => ({ v, l }));
const horizonLabel = (h) => ({ year: LL('année', 'year'), month: LL('mois', 'month'), week: LL('semaine', 'week') })[h] || h;
function fieldHtml(f, vals) {
  if (f.type === 'row') return `<div class="row2">${f.fields.map((x) => fieldHtml(x, vals)).join('')}</div>`;
  const v = vals[f.name] ?? f.value ?? '';
  const lab = `<label class="fl" for="f_${f.name}">${f.label}</label>`;
  switch (f.type) {
    case 'textarea': return `<div class="field">${lab}<div class="ta-wrap"><textarea id="f_${f.name}" name="${f.name}" rows="${f.rows || 3}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea><button type="button" class="mic" data-act="dictate" data-target="f_${f.name}">${icon('mic', 16)}</button></div></div>`;
    case 'select': return `<div class="field">${lab}<select id="f_${f.name}" name="${f.name}">${f.options.map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(v) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></div>`;
    case 'chips': { const arr = v || []; return `<div class="field">${lab}<div class="chips wrap">${f.options.map((o) => `<label class="chip"><input type="checkbox" name="${f.name}" value="${esc(o.v)}" ${arr.includes(o.v) ? 'checked' : ''} hidden><span>${esc(o.l)}</span></label>`).join('') || '<span class="muted small">Aucun élément</span>'}</div></div>`; }
    case 'range': return `<div class="field"><label class="fl">${f.label} : <output>${v || 0}</output> %</label><input type="range" name="${f.name}" min="0" max="100" step="5" value="${v || 0}" oninput="this.previousElementSibling.querySelector('output').value=this.value"></div>`;
    case 'image': return `<div class="field">${lab}<label class="drop">${icon('image', 22)}<span>Choisir une photo</span><input type="file" name="${f.name}" accept="image/*" hidden data-change="previewImg"></label><img class="preview" ${vals.imgId ? `data-blob="${vals.imgId}"` : vals.imgUrl ? `src="${esc(vals.imgUrl)}"` : 'hidden'} alt=""></div>`;
    case 'check': return `<label class="switch"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}><span></span> ${f.label}</label>`;
    default: return `<div class="field">${lab}<input id="f_${f.name}" type="${f.type || 'text'}" name="${f.name}" value="${esc(v)}" placeholder="${esc(f.ph || '')}" ${f.required ? 'required' : ''} ${f.type === 'number' ? 'step="any"' : ''}></div>`;
  }
}
function openForm({ title, fields, values = {}, onSubmit, onDelete, submit = 'Enregistrer', extra = '', focus = false }) {
  const flat = fields.flatMap((f) => (f.type === 'row' ? f.fields : [f]));
  openSheet(title, `<form class="form" id="sheetForm">${fields.map((f) => fieldHtml(f, values)).join('')}${extra}<div class="form-actions">${onDelete ? `<button type="button" class="btn ghost danger" data-del>${icon('trash', 18)}</button>` : ''}<span class="sp"></span><button type="button" class="btn ghost" data-act="closeSheet">Annuler</button><button class="btn primary">${submit}</button></div></form>`, { focus });
  const form = $('#sheetForm');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = {};
    for (const f of flat) {
      if (f.type === 'chips') d[f.name] = $$(`[name="${f.name}"]:checked`, form).map((i) => i.value);
      else if (f.type === 'image') d[f.name] = form.querySelector(`[name="${f.name}"]`).files[0] || null;
      else if (f.type === 'check') d[f.name] = form.elements[f.name].checked;
      else if (f.type === 'number' || f.type === 'range') d[f.name] = form.elements[f.name].value === '' ? null : Number(form.elements[f.name].value);
      else d[f.name] = form.elements[f.name].value.trim();
    }
    if ((await onSubmit(d)) !== false) closeSheet();
  };
  if (onDelete) form.querySelector('[data-del]').onclick = () => { if (confirm(tr('Supprimer définitivement ?'))) { onDelete(); closeSheet(); } };
}

const areaOpts = () => AREAS.map((a) => ({ v: a.id, l: a.label }));
const projOpts = () => [{ v: '', l: '— Aucun —' }, ...S().projects.filter((p) => p.status !== 'done').map((p) => ({ v: p.id, l: p.title }))];
const goalOpts = () => [{ v: '', l: '— Aucun —' }, ...S().goals.filter((g) => C.goalProgress(g) < 100).map((g) => ({ v: g.id, l: `${g.title} (${horizonLabel(g.horizon)})` }))];
const peopleOpts = () => S().people.map((p) => ({ v: p.id, l: p.name }));

function taskForm(t = {}) {
  const isNew = !t.id;
  openForm({
    title: isNew ? 'Nouvelle tâche' : 'Tâche', values: { priority: 1, recur: 'none', remind: true, ...t }, focus: isNew,
    fields: [
      { name: 'title', label: 'Titre', required: true, ph: 'Que faut-il faire ?' },
      { type: 'row', fields: [{ name: 'due', label: 'Échéance', type: 'date' }, { name: 'time', label: 'Heure', type: 'time' }] },
      { type: 'row', fields: [{ name: 'priority', label: 'Priorité', type: 'select', options: opt([[1, 'Normale'], [2, 'Haute'], [3, 'Critique']]) }, { name: 'recur', label: 'Répétition', type: 'select', options: opt([['none', 'Aucune'], ['daily', 'Chaque jour'], ['weekly', 'Chaque semaine'], ['monthly', 'Chaque mois']]) }] },
      { type: 'row', fields: [{ name: 'projectId', label: 'Projet', type: 'select', options: projOpts() }, { name: 'goalId', label: 'Objectif', type: 'select', options: goalOpts() }] },
      { name: 'people', label: 'Personnes', type: 'chips', options: peopleOpts() },
      { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
      { name: 'remind', label: 'Me rappeler à l’heure prévue', type: 'check' },
    ],
    extra: !isNew && t.due ? `<div class="btns"><a class="btn ghost sm" target="_blank" rel="noopener" href="${C.gcalLink({ title: t.title, date: t.due, time: t.time, notes: t.notes })}">${icon('calendar', 16)} Google Agenda</a><a class="btn ghost sm" target="_blank" rel="noopener" href="${C.waLink(LL('Rappel : ', 'Reminder: ') + t.title + (t.due ? ' — ' + fDay(t.due) + (t.time ? ' ' + t.time : '') : ''))}">${icon('wa', 16)} WhatsApp</a></div>` : '',
    onSubmit: (d) => { d.priority = +d.priority; C.upsert('tasks', { ...t, ...d, done: t.done || false }); toast(isNew ? 'Tâche ajoutée' : 'Tâche mise à jour'); },
    onDelete: isNew ? null : () => C.remove('tasks', t.id),
  });
}
function eventForm(e = {}) {
  openForm({
    title: e.id ? 'Rendez-vous' : 'Nouveau rendez-vous', values: { date: ui.agSel, ...e }, focus: !e.id,
    fields: [{ name: 'title', label: 'Titre', required: true }, { type: 'row', fields: [{ name: 'date', label: 'Date', type: 'date', required: true }, { name: 'location', label: 'Lieu' }] }, { type: 'row', fields: [{ name: 'time', label: 'Début', type: 'time' }, { name: 'end', label: 'Fin', type: 'time' }] }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 }],
    extra: e.id ? `<div class="btns"><a class="btn ghost sm" target="_blank" rel="noopener" href="${C.gcalLink(e)}">${icon('calendar', 16)} Ajouter à Google Agenda</a></div>` : '',
    onSubmit: (d) => { C.upsert('events', { ...e, ...d }); toast('Rendez-vous enregistré'); },
    onDelete: e.id ? () => C.remove('events', e.id) : null,
  });
}
/* ================= Vision board : formulaire, fiche, visualisation, fond d'écran ================= */
let vImgs = [], vIdea = 0;
function visionForm(v = {}, preset = null) {
  const isNew = !v.id;
  const val = { area: preset?.area || v.area || AREAS[0].id, ...v };
  if (isNew && preset?.idea) Object.assign(val, preset.idea);
  const K = () => VK.kit($('#vf_area')?.value || val.area);
  const feel = val.feelings || [];
  const imgPrev = v.imgId ? `data-blob="${v.imgId}"` : val.imgUrl ? `src="${esc(val.imgUrl)}"` : 'hidden';
  const body = `<form class="form vform" id="visionForm" data-notr>
    <div class="vf-sec"><h4><i>1</i> ${LL('Imagine', 'Imagine')} <small>${LL('ce que tu veux vivre', 'what you want to live')}</small></h4>
      <div class="row2"><div class="field"><label class="fl" for="vf_area">${LL('Domaine de vie', 'Area of life')}</label><select id="vf_area" name="area">${AREAS.map((a) => `<option value="${a.id}" ${a.id === val.area ? 'selected' : ''}>${VK.kit(a.id).e} ${esc(a.label)}</option>`).join('')}</select></div>
      <div class="field vf-emo"><label class="fl" for="vf_emoji">${LL('Symbole', 'Symbol')}</label><input id="vf_emoji" name="emoji" maxlength="4" value="${esc(val.emoji || '')}" placeholder="${esc(VK.kit(val.area).e)}"></div></div>
      <div class="field"><label class="fl" for="vf_title">${LL('Ma vision (titre court, facile à retenir)', 'My vision (short, easy to remember)')}</label><input id="vf_title" name="title" required value="${esc(val.title || '')}" placeholder="${esc(LL('Ex : La maison familiale de nos rêves', 'E.g. Our dream family home'))}"></div>
      <div class="vf-ideas"><button type="button" class="btn ghost sm" id="vf_inspire">💡 ${LL('Inspire-moi', 'Inspire me')}</button><div class="chips wrap" id="vf_ideaChips"></div></div>
      <div class="field"><label class="fl">${LL('Image', 'Image')}</label>
        <div class="vf-imgbox"><img class="preview" id="vf_prev" ${imgPrev} alt="" referrerpolicy="no-referrer"><small class="muted" id="vf_credit">${esc(val.imgCredit || '')}</small></div>
        <div class="seg sm vf-tabs"><button type="button" class="on" data-t="bank">🔎 ${LL('Banque d’images', 'Image bank')}</button><button type="button" data-t="file">📷 ${LL('Ma photo', 'My photo')}</button><button type="button" data-t="url">🔗 ${LL('Lien', 'Link')}</button>${val.imgUrl || v.imgId ? `<button type="button" data-t="none">✕ ${LL('Aucune', 'None')}</button>` : ''}</div>
        <div class="vf-tab" data-p="bank"><div class="quick"><input id="vf_q" autocomplete="off" enterkeyhint="search" placeholder="${esc(LL('Cherche en anglais : beach house, office…', 'Search: beach house, office…'))}"><button type="button" class="icon-btn solid" id="vf_search" aria-label="${LL('Chercher', 'Search')}">${icon('search', 18)}</button></div><div class="chips wrap" id="vf_qChips"></div><div class="vf-grid" id="vf_results"></div><p class="muted small">${LL('Images libres de droits (Openverse, Wikimedia Commons). Le crédit de l’auteur est conservé.', 'Free-licence images (Openverse, Wikimedia Commons). The author credit is kept.')}</p></div>
        <div class="vf-tab" data-p="file" hidden><label class="drop">${icon('image', 22)}<span>${LL('Choisir une photo', 'Choose a photo')}</span><input type="file" name="img" accept="image/*" hidden id="vf_file"></label></div>
        <div class="vf-tab" data-p="url" hidden><input type="url" id="vf_url" placeholder="https://…" value="${esc(val.imgUrl || '')}"></div>
        <input type="hidden" name="imgUrl" id="vf_imgUrl" value="${esc(val.imgUrl || '')}"><input type="hidden" name="imgCredit" id="vf_imgCredit" value="${esc(val.imgCredit || '')}"><input type="hidden" id="vf_noimg" value="">
      </div>
    </div>
    <div class="vf-sec"><h4><i>2</i> ${LL('Ressens', 'Feel')} <small>${LL('comme si c’était déjà vrai', 'as if it were already true')}</small></h4>
      ${fieldHtml({ name: 'affirmation', label: LL('Mon affirmation (au présent, avec « Je »)', 'My affirmation (present tense, with “I”)'), type: 'textarea', rows: 2, ph: LL('Je vis dans une maison lumineuse, pleine de rires.', 'I live in a bright home full of laughter.') }, val)}
      <div class="field"><label class="fl">${LL('Ce que je ressentirai', 'What I will feel')}</label><div class="chips wrap vf-feel">${VK.FEELINGS.map((f) => `<label class="chip"><input type="checkbox" name="feelings" value="${f.id}" ${feel.includes(f.id) ? 'checked' : ''} hidden><span>${f.e} ${VK.feelingLabel(f)}</span></label>`).join('')}</div></div>
      ${fieldHtml({ name: 'wishes', label: LL('Mes envies et souhaits (ce que je verrai, vivrai, aurai)', 'My desires and wishes (what I will see, live, have)'), type: 'textarea', rows: 2 }, val)}
      ${fieldHtml({ name: 'why', label: LL('Pourquoi c’est important pour moi', 'Why it matters to me'), type: 'textarea', rows: 2 }, val)}
    </div>
    <div class="vf-sec"><h4><i>3</i> ${LL('Agis', 'Act')} <small>${LL('pour l’appliquer', 'to make it happen')}</small></h4>
      <div class="row2"><div class="field"><label class="fl" for="vf_step">${LL('Mon prochain petit pas', 'My next small step')}</label><input id="vf_step" name="step" value="${esc(val.step || '')}" placeholder="${esc(LL('Ex : Visiter un terrain ce mois-ci', 'E.g. Visit a plot this month'))}"></div>
      <div class="field"><label class="fl" for="vf_due">${LL('Date cible', 'Target date')}</label><input id="vf_due" type="date" name="due" value="${esc(val.due || '')}"></div></div>
      <label class="switch"><input type="checkbox" name="mkTask" ${isNew ? 'checked' : ''}><span></span> ${LL('Ajouter ce petit pas à mes tâches (aujourd’hui)', 'Add this small step to my tasks (today)')}</label>
      ${v.id ? `<div class="btns"><button type="button" class="btn ghost sm" data-act="newGoal" data-vision="${v.id}">${icon('target', 16)} ${LL('Lier un objectif', 'Link a goal')}</button></div>` : ''}
    </div>
    <div class="form-actions">${v.id ? `<button type="button" class="btn ghost danger" id="vf_del">${icon('trash', 18)}</button>` : ''}<span class="sp"></span><button type="button" class="btn ghost" data-act="closeSheet">${LL('Annuler', 'Cancel')}</button><button class="btn primary">${LL('Enregistrer', 'Save')}</button></div>
  </form>`;
  openSheet(isNew ? LL('Nouvelle vision', 'New vision') : LL('Vision', 'Vision'), body, { wide: true });
  const f = $('#visionForm'), prev = $('#vf_prev');
  const setImg = (url, credit = '') => { $('#vf_imgUrl').value = url; $('#vf_imgCredit').value = credit; $('#vf_credit').textContent = credit; $('#vf_noimg').value = url ? '' : '1'; if (url) { prev.src = url; prev.hidden = false; } else { prev.removeAttribute('src'); prev.hidden = true; } };
  const ideaChips = () => { $('#vf_ideaChips').innerHTML = K().ideas.map((x, i) => `<button type="button" class="chip" data-i="${i}">${esc(VK.tx(x.t))}</button>`).join(''); };
  const qChips = () => { $('#vf_qChips').innerHTML = K().q.map((q) => `<button type="button" class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join(''); };
  const search = async (q) => {
    q = (q ?? $('#vf_q').value).trim() || K().q[0]; $('#vf_q').value = q;
    const box = $('#vf_results'); box.innerHTML = `<p class="muted small">${LL('Recherche…', 'Searching…')}</p>`;
    vImgs = await VK.searchImages(q);
    if (!$('#vf_results')) return;
    box.innerHTML = vImgs.length ? vImgs.map((x, i) => `<button type="button" data-i="${i}" title="${esc(x.credit)}"><img src="${esc(x.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></button>`).join('') : `<p class="muted small">${LL('Aucune image trouvée (ou banque momentanément indisponible). Essaie un autre mot en anglais, ou ajoute ta photo.', 'No image found (or the bank is temporarily unavailable). Try another word, or add your own photo.')}</p>`;
  };
  const applyIdea = (x) => {
    $('#vf_title').value = VK.tx(x.t); f.elements.affirmation.value = VK.tx(x.a); f.elements.wishes.value = VK.tx(x.w); $('#vf_step').value = VK.tx(x.s);
    $$('[name="feelings"]', f).forEach((c) => { c.checked = x.f.includes(c.value); });
  };
  ideaChips(); qChips();
  $('#vf_area').onchange = () => { ideaChips(); qChips(); $('#vf_emoji').placeholder = K().e; vIdea = 0; if (!$('#vf_imgUrl').value) search(K().q[0]); };
  $('#vf_inspire').onclick = () => { const ids = K().ideas, cur = ids.findIndex((x) => VK.tx(x.t) === $('#vf_title').value.trim()); vIdea = cur >= 0 ? cur + 1 : vIdea; applyIdea(ids[vIdea++ % ids.length]); };
  $('#vf_ideaChips').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) applyIdea(K().ideas[+b.dataset.i]); };
  $('#vf_qChips').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) search(b.dataset.q); };
  $('#vf_search').onclick = () => search();
  $('#vf_q').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } };
  $('#vf_results').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const x = vImgs[+b.dataset.i]; $$('#vf_results button').forEach((y) => y.classList.toggle('on', y === b)); setImg(x.url, x.credit); $('#vf_file').value = ''; };
  $('#vf_url').oninput = (e) => { const u = e.target.value.trim(); if (/^https:\/\//.test(u)) setImg(u, ''); };
  $('#vf_file').onchange = (e) => { const file = e.target.files[0]; if (file) { prev.src = URL.createObjectURL(file); prev.hidden = false; $('#vf_imgUrl').value = ''; $('#vf_imgCredit').value = ''; $('#vf_credit').textContent = ''; } };
  $$('.vf-tabs button', f).forEach((b) => (b.onclick = () => {
    if (b.dataset.t === 'none') { setImg(''); $('#vf_file').value = ''; return; }
    $$('.vf-tabs button', f).forEach((x) => x.classList.toggle('on', x === b)); $$('.vf-tab', f).forEach((p) => (p.hidden = p.dataset.p !== b.dataset.t));
  }));
  if (!val.imgUrl && !v.imgId) search(K().q[0]);
  $('#vf_del')?.addEventListener('click', () => { if (confirm(tr('Supprimer définitivement ?'))) { if (v.imgId) blobDel(v.imgId); C.remove('visions', v.id); closeSheet(); } });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const E = f.elements, file = $('#vf_file').files[0];
    const d = { area: E.area.value, emoji: E.emoji.value.trim(), title: E.title.value.trim(), affirmation: E.affirmation.value.trim(), feelings: $$('[name="feelings"]:checked', f).map((c) => c.value), wishes: E.wishes.value.trim(), why: E.why.value.trim(), step: E.step.value.trim(), due: E.due.value, imgUrl: $('#vf_imgUrl').value, imgCredit: $('#vf_imgCredit').value };
    if (!d.title) return;
    const noImg = $('#vf_noimg').value === '1';
    const obj = C.upsert('visions', { ...v, ...d, ...(noImg || d.imgUrl ? { imgId: '' } : {}) });
    if (noImg && v.imgId) blobDel(v.imgId);
    if (file) { const id = 'img_' + obj.id; await blobSet(id, await resizeImage(file)); urlCache.delete(id); C.upsert('visions', { id: obj.id, imgId: id, imgUrl: '', imgCredit: '' }); }
    if (E.mkTask.checked && d.step) { C.upsert('tasks', { title: d.step, due: ymd(), priority: 2, recur: 'none', remind: false, done: false, notes: LL('Vision : ', 'Vision: ') + d.title }); }
    if (isNew) { C.addXP(10); C.commit(); }
    closeSheet(); toast(isNew ? LL('Vision ajoutée à ton board ✨', 'Vision added to your board ✨') : LL('Vision enregistrée', 'Vision saved'));
  };
}
function openVision(id) {
  const v = C.byId('visions', id); if (!v) return;
  const a = C.area(v.area), img = vImg(v), fs = vFeels(v), pr = C.visionProgress(v);
  const goals = S().goals.filter((g) => g.visionId === v.id);
  openSheet(`${vEmoji(v)} ${v.title}`, `<div class="vsheet" data-notr style="--c:${a.color}">
    <div class="vs-hero">${img || `<span>${esc(vEmoji(v))}</span>`}</div>
    ${v.imgCredit ? `<p class="muted tiny">📷 ${esc(v.imgCredit)}</p>` : ''}
    <div class="meta"><span>${a.label}</span>${v.due ? `<span>${LL('Cible', 'Target')} ${fShort(v.due)} · ${countdown(v.due)}</span>` : ''}${pr != null ? `<span>${pr} %</span>` : ''}</div>
    ${v.affirmation ? `<blockquote class="vs-aff">« ${esc(v.affirmation)} »</blockquote>` : ''}
    ${fs.length ? `<div class="vfeel lg">${fs.map((f) => `<span>${f.e} ${VK.feelingLabel(f)}</span>`).join('')}</div>` : ''}
    ${v.wishes ? `<h4>${LL('Mes envies & souhaits', 'My desires & wishes')}</h4><p>${esc(v.wishes).replace(/\n/g, '<br>')}</p>` : ''}
    ${v.why ? `<h4>${LL('Pourquoi', 'Why')}</h4><p>${esc(v.why).replace(/\n/g, '<br>')}</p>` : ''}
    ${v.step ? `<h4>${LL('Prochain petit pas', 'Next small step')}</h4><p class="vstep">${icon('right', 14)} ${esc(v.step)}</p>` : ''}
    ${goals.length ? `<h4>${LL('Objectifs liés', 'Linked goals')}</h4><div class="list">${goals.map(goalItem).join('')}</div>` : ''}
    <div class="btns vs-act">
      <button class="btn primary" data-act="visualize" data-id="${v.id}">${icon('sparkles', 18)} ${LL('Visualiser', 'Visualize')}</button>
      ${v.step ? `<button class="btn ghost" data-act="visionStepTask" data-id="${v.id}">${icon('check', 18)} ${LL('Ajouter le pas aux tâches', 'Add step to tasks')}</button>` : ''}
      <button class="btn ghost" data-act="newGoal" data-vision="${v.id}">${icon('target', 18)} ${LL('Lier un objectif', 'Link a goal')}</button>
      <button class="btn ghost" data-act="wallpaper" data-id="${v.id}">${icon('download', 18)} ${LL('Fond d’écran', 'Wallpaper')}</button>
      <button class="btn ghost" data-act="editVision" data-id="${v.id}">${icon('edit', 18)} ${LL('Modifier', 'Edit')}</button>
    </div></div>`, { wide: true });
}

/** Mode visualisation plein écran : diaporama, lecture à voix haute, rituel quotidien. */
let viewer = null;
function visualize(startId) {
  const list = route().name === 'vision' && ui.vArea !== 'all' ? S().visions.filter((v) => v.area === ui.vArea) : S().visions;
  const all = list.some((v) => v.id === startId) || (!startId && list.length) ? list : S().visions;
  if (!all.length) return visionForm();
  closeSheet();
  let i = Math.max(0, all.findIndex((v) => v.id === startId)), timer = null, playing = !startId, speaking = false;
  const el = document.createElement('div'); el.className = 'viewer'; el.setAttribute('data-notr', ''); document.body.appendChild(el);
  const say = (v) => { try { speechSynthesis.cancel(); if (!speaking) return; const u = new SpeechSynthesisUtterance([v.title, v.affirmation].filter(Boolean).join('. ')); u.lang = locale(); u.rate = 0.95; speechSynthesis.speak(u); } catch {} };
  const show = () => {
    const v = all[i], a = C.area(v.area), fs = vFeels(v), last = i === all.length - 1;
    el.style.setProperty('--c', a.color);
    el.innerHTML = `<div class="vw-bg">${vImg(v)}</div><div class="vw-top"><div class="vw-dots">${all.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('')}</div><button class="icon-btn" data-vw="close" aria-label="${LL('Fermer', 'Close')}">${icon('x')}</button></div>
      <div class="vw-body"><span class="vw-emo">${esc(vEmoji(v))}</span><small>${a.label}${v.due ? ' · ' + countdown(v.due) : ''}</small><h2>${esc(v.title)}</h2>${v.affirmation ? `<p class="vw-aff">« ${esc(v.affirmation)} »</p>` : ''}${fs.length ? `<div class="vfeel lg">${fs.map((f) => `<span>${f.e} ${VK.feelingLabel(f)}</span>`).join('')}</div>` : ''}${v.wishes ? `<p class="vw-w">${esc(v.wishes)}</p>` : ''}${v.step ? `<p class="vw-step">${icon('right', 16)} ${esc(v.step)}</p>` : ''}
      ${true ? `<button class="btn ${last ? 'primary' : 'ghost'} vw-done" data-vw="done">${(S().visualized || {})[ymd()] ? '✅ ' + LL('Rituel accompli aujourd’hui', 'Ritual done today') : '🙏 ' + LL('J’ai visualisé — je m’engage', 'I visualized — I commit')}</button>` : ''}</div>
      ${v.imgCredit ? `<small class="vw-credit">📷 ${esc(v.imgCredit)}</small>` : ''}
      <div class="vw-ctl"><button class="icon-btn" data-vw="prev" aria-label="${LL('Précédente', 'Previous')}">${icon('left')}</button><button class="icon-btn" data-vw="speak" aria-label="${LL('Lire à voix haute', 'Read aloud')}">${speaking ? '🔊' : '🔈'}</button><button class="icon-btn" data-vw="play" aria-label="Play">${playing ? '⏸' : '▶'}</button><button class="icon-btn" data-vw="next" aria-label="${LL('Suivante', 'Next')}">${icon('right')}</button></div>`;
    hydrate(el); say(v);
    clearTimeout(timer); if (playing && !last) timer = setTimeout(() => go(1), 9000);
  };
  const go = (n) => { const j = i + n; if (j < 0 || j >= all.length) return; i = j; show(); };
  const close = () => { clearTimeout(timer); try { speechSynthesis.cancel(); } catch {} el.remove(); document.removeEventListener('keydown', key); viewer = null; };
  const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
  el.onclick = (e) => {
    const b = e.target.closest('[data-vw]'); if (!b) return;
    const k = b.dataset.vw;
    if (k === 'close') close(); else if (k === 'next') go(1); else if (k === 'prev') go(-1);
    else if (k === 'play') { playing = !playing; show(); } else if (k === 'speak') { speaking = !speaking; show(); }
    else if (k === 'done') { markVisualized(); close(); }
  };
  let x0 = null;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); x0 = null; });
  document.addEventListener('keydown', key);
  viewer = { close }; show();
}
function markVisualized() {
  const s = S(), t = ymd(); s.visualized ||= {};
  if (s.visualized[t]) return toast(LL('Déjà fait aujourd’hui — bravo 🙌', 'Already done today — well done 🙌'));
  s.visualized[t] = true; C.addXP(5); C.commit();
  toast(LL(`Rituel accompli · ${visualStreak()} jour(s) de suite 🔥 +5 XP`, `Ritual done · ${visualStreak()} day(s) in a row 🔥 +5 XP`));
}

/** Fond d'écran téléphone (1080×2340) : une vision, ou le board complet. */
function loadImg(src) {
  return new Promise((res) => { if (!src) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}
async function visionImg(v) { return loadImg(v.imgId ? await blobURL(v.imgId) : v.imgUrl); }
function cover(ctx, im, x, y, w, h) { const k = Math.max(w / im.width, h / im.height), iw = im.width * k, ih = im.height * k; ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }
function wrap(ctx, text, x, y, maxW, lh, maxLines = 6) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && ctx.measureText(l + '…').width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l.trimEnd() + '…'; }
  for (const l of lines) { ctx.fillText(l, x, y); y += lh; }
  return y;
}
async function wallpaper(id) {
  toast(LL('Création du fond d’écran…', 'Creating wallpaper…'));
  const W = 1080, H = 2340, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), F = (w, s) => `${w} ${s}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  const grad = (col) => { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, col); g.addColorStop(1, '#0D0F12'); return g; };
  const one = id ? C.byId('visions', id) : null;
  if (one) {
    const im = await visionImg(one), a = C.area(one.area);
    ctx.fillStyle = grad(a.color); ctx.fillRect(0, 0, W, H);
    if (im) cover(ctx, im, 0, 0, W, H);
    const g = ctx.createLinearGradient(0, H * 0.3, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.85)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    let y = H * 0.56;
    ctx.font = F(400, 120); ctx.fillText(vEmoji(one), W / 2, y); y += 110;
    ctx.font = F(700, 34); ctx.globalAlpha = 0.8; ctx.fillText(a.label.toUpperCase(), W / 2, y); ctx.globalAlpha = 1; y += 90;
    ctx.font = F(800, 76); y = wrap(ctx, one.title, W / 2, y, W - 160, 88, 3) + 30;
    if (one.affirmation) { ctx.font = `italic ${F(500, 50)}`; y = wrap(ctx, `« ${one.affirmation} »`, W / 2, y, W - 180, 66, 5) + 20; }
    const fs = vFeels(one); if (fs.length) { ctx.font = F(600, 40); ctx.fillText(fs.map((f) => `${f.e} ${VK.feelingLabel(f)}`).join('   '), W / 2, y + 20); y += 90; }
    if (one.step) { ctx.font = F(600, 38); ctx.globalAlpha = 0.9; wrap(ctx, `→ ${one.step}`, W / 2, y, W - 200, 50, 2); ctx.globalAlpha = 1; }
  } else {
    const vs = S().visions.slice(0, 6), year = new Date().getFullYear();
    ctx.fillStyle = '#0D0F12'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = F(800, 72); ctx.fillText(LL(`Ma vision ${year}`, `My vision ${year}`), W / 2, 330);
    if (S().profile.word) { ctx.font = F(600, 42); ctx.fillStyle = '#D9AE5A'; ctx.fillText(`✦ ${S().profile.word} ✦`, W / 2, 400); ctx.fillStyle = '#fff'; }
    const top = 470, gap = 24, cw = (W - 3 * gap) / 2, ch = (H - top - 200 - 2 * gap) / 3;
    for (let k = 0; k < vs.length; k++) {
      const v = vs[k], x = gap + (k % 2) * (cw + gap), y = top + Math.floor(k / 2) * (ch + gap), a = C.area(v.area), im = await visionImg(v);
      ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, cw, ch, 36) : ctx.rect(x, y, cw, ch); ctx.clip();
      ctx.fillStyle = a.color; ctx.fillRect(x, y, cw, ch); if (im) cover(ctx, im, x, y, cw, ch);
      const g = ctx.createLinearGradient(0, y + ch * 0.35, 0, y + ch); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.8)'); ctx.fillStyle = g; ctx.fillRect(x, y, cw, ch);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = F(400, 64); ctx.fillText(vEmoji(v), x + 30, y + 90);
      ctx.font = F(800, 40); wrap(ctx, v.title, x + 30, y + ch - 120, cw - 60, 46, 2);
      ctx.restore();
    }
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = F(500, 34);
    const vd = VK.visionOfDay(S().visions, ymd()); if (vd?.affirmation) wrap(ctx, `« ${vd.affirmation} »`, W / 2, H - 140, W - 160, 44, 2);
  }
  const blob = await new Promise((r) => { try { c.toBlob(r, 'image/jpeg', 0.9); } catch { r(null); } });
  if (!blob) return toast(LL('Impossible de créer l’image.', 'Could not create the image.'));
  const file = new File([blob], `horizon-vision-${ymd()}.jpg`, { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Horizon' }); return; } catch { /* annulé → téléchargement */ } }
  download(file.name, blob, 'image/jpeg');
  toast(LL('Image enregistrée : définis-la comme fond d’écran.', 'Image saved: set it as your wallpaper.'));
}

function goalForm(g = {}) {
  const now = ui.goalRef;
  openForm({
    title: g.id ? 'Objectif' : 'Nouvel objectif', values: { horizon: ui.goalH, area: AREAS[0].id, progress: 0, ...g },
    fields: [
      { name: 'title', label: 'Objectif', required: true, ph: 'Résultat mesurable' },
      { type: 'row', fields: [{ name: 'horizon', label: 'Horizon', type: 'select', options: opt([['year', 'Année'], ['month', 'Mois'], ['week', 'Semaine']]) }, { name: 'area', label: 'Domaine', type: 'select', options: areaOpts() }] },
      { type: 'row', fields: [{ name: 'current', label: 'Valeur actuelle', type: 'number' }, { name: 'target', label: 'Cible (optionnel)', type: 'number' }] },
      { name: 'progress', label: 'Avancement manuel', type: 'range' },
      { type: 'row', fields: [{ name: 'visionId', label: 'Vision liée', type: 'select', options: [{ v: '', l: '— Aucune —' }, ...S().visions.map((v) => ({ v: v.id, l: v.title }))] }, { name: 'due', label: 'Échéance', type: 'date' }] },
    ],
    onSubmit: (d) => { const period = g.id && g.horizon === d.horizon ? g.period : C.periodKey(d.horizon, now); C.upsert('goals', { ...g, ...d, period }); if (!g.id) C.addXP(5); toast('Objectif enregistré'); },
    onDelete: g.id ? () => C.remove('goals', g.id) : null,
  });
}
function projectForm(p = {}) {
  openForm({
    title: p.id ? 'Projet' : 'Nouveau projet', values: { status: 'todo', area: AREAS[0].id, ...p },
    fields: [{ name: 'title', label: 'Nom du projet', required: true }, { type: 'row', fields: [{ name: 'status', label: 'Statut', type: 'select', options: opt([['todo', 'À réaliser'], ['doing', 'En cours'], ['done', 'Réalisé']]) }, { name: 'due', label: 'Échéance', type: 'date' }] }, { name: 'area', label: 'Domaine', type: 'select', options: areaOpts() }, { name: 'desc', label: 'Description / résultat attendu', type: 'textarea', rows: 2 }, { name: 'people', label: 'Personnes impliquées', type: 'chips', options: peopleOpts() }],
    onSubmit: (d) => { if (d.status === 'done' && p.status !== 'done') { d.doneAt = ymd(); C.addXP(100); } C.upsert('projects', { ...p, ...d }); toast('Projet enregistré'); },
    onDelete: p.id ? () => { C.remove('projects', p.id); location.hash = '#/projects'; } : null,
  });
}
function personForm(p = {}) {
  openForm({
    title: p.id ? esc(p.name) : 'Nouvelle personne', values: { metAt: ymd(), ...p }, focus: !p.id,
    fields: [{ type: 'row', fields: [{ name: 'name', label: 'Nom', required: true }, { name: 'company', label: 'Entreprise / rôle' }] }, { type: 'row', fields: [{ name: 'phone', label: 'Téléphone / WhatsApp', type: 'tel' }, { name: 'email', label: 'E-mail', type: 'email' }] }, { name: 'context', label: 'Contexte de la rencontre' }, { type: 'row', fields: [{ name: 'metAt', label: 'Rencontrée le', type: 'date' }, { name: 'nextFollow', label: 'Prochaine relance', type: 'date' }] }, { name: 'tags', label: 'Tags', ph: 'investisseur, client, mentor' }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 2 }],
    onSubmit: (d) => { C.upsert('people', { ...p, ...d }); if (!p.id) C.addXP(5); toast('Contact enregistré'); },
    onDelete: p.id ? () => C.remove('people', p.id) : null,
  });
}
function journalForm(j) {
  openForm({
    title: JTYPES[j.type]?.label || 'Entrée', values: j,
    fields: [{ name: 'type', label: 'Type', type: 'select', options: Object.entries(JTYPES).map(([v, t]) => ({ v, l: t.label })) }, { name: 'date', label: 'Date', type: 'date' }, { name: 'text', label: 'Texte', type: 'textarea', rows: 6 }],
    extra: `<div class="btns"><a class="btn ghost sm" target="_blank" rel="noopener" href="${C.waLink(j.text)}">${icon('wa', 16)} WhatsApp</a></div>`,
    onSubmit: (d) => C.upsert('journal', { ...j, ...d }),
    onDelete: () => { if (j.audioId) blobDel(j.audioId); C.remove('journal', j.id); },
  });
}
function graceForm(g) {
  openForm({
    title: LL('Merveille de Dieu', 'God’s wonder'), values: g,
    fields: [{ name: 'date', label: LL('Date', 'Date'), type: 'date' }, { name: 'text', label: LL('Seigneur, je te rends grâce pour…', 'Lord, I thank you for…'), type: 'textarea', rows: 5 }],
    extra: `<div class="btns"><a class="btn ghost sm" target="_blank" rel="noopener" href="${C.waLink(LL('Seigneur, je te rends grâce pour ', 'Lord, I thank you for ') + g.text)}">${icon('wa', 16)} WhatsApp</a></div>`,
    onSubmit: (d) => C.upsert('graces', { ...g, ...d, text: graceClean(d.text || g.text) }),
    onDelete: () => C.remove('graces', g.id),
  });
}
function habitForm(h = {}) {
  openForm({ title: h.id ? 'Habitude' : 'Nouvelle habitude', values: h, focus: !h.id, fields: [{ name: 'title', label: 'Habitude', required: true, ph: 'Ex : 30 min de sport' }], onSubmit: (d) => C.upsert('habits', { log: {}, ...h, ...d }), onDelete: h.id ? () => C.remove('habits', h.id) : null });
}

function captureSheet() {
  const kinds = [['task', 'Tâche', 'check'], ['journal', 'Journal', 'book'], ['event', 'Rendez-vous', 'calendar'], ['person', 'Personne', 'users'], ['project', 'Projet', 'folder'], ['goal', 'Objectif', 'target'], ['vision', 'Vision', 'image'], ['habit', 'Habitude', 'repeat'], ['grace', 'Grâce', 'heart']];
  openSheet('Capturer', `${quickAdd('qa3')}<p class="hint">Tape ou dicte : « Réunion investisseurs vendredi 15h !! »</p><div class="capture-grid">${kinds.map(([k, l, i]) => `<button class="cap" data-act="capKind" data-k="${k}">${icon(i, 22)}<span>${l}</span></button>`).join('')}</div><button class="btn ghost block" data-act="voiceNote">${icon('mic', 18)} Note vocale</button>`, { focus: true });
}
function moreSheet() {
  openSheet('Menu', `${visionToday(true)}<div class="capture-grid">${NAV.filter(([k]) => !['today', 'tasks', 'vision'].includes(k)).map(([k, l, i]) => `<a class="cap" href="#/${k}" data-act="closeSheet">${icon(i, 22)}<span>${l}</span></a>`).join('')}</div><div class="lvl card" style="margin-top:12px">${(() => { const L = C.levelInfo(); return `<div class="lvl-top"><span>Niveau ${L.level} · ${L.title}</span><b>${nf(L.xp)} XP</b></div>${bar(L.progress, 'gold')}`; })()}</div>`);
}

/* ================= Voix ================= */
let rec = null;
function stopDictation() { try { rec?.stop(); } catch {} rec = null; $$('.listening').forEach((b) => b.classList.remove('listening')); }
function dictate(target, btn) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Dictée non supportée sur ce navigateur — utilise le micro du clavier.');
  if (rec) return stopDictation();
  rec = new SR(); rec.lang = locale(); rec.interimResults = true; rec.continuous = true;
  const base = target.value ? target.value.trimEnd() + ' ' : '';
  rec.onresult = (e) => { let s = ''; for (const r of e.results) s += r[0].transcript; target.value = base + s; };
  rec.onend = () => { btn?.classList.remove('listening'); rec = null; };
  rec.onerror = () => toast('Micro indisponible (autorisation refusée ?)');
  btn?.classList.add('listening'); rec.start();
}
let mediaRec = null;
async function recordAudio(btn) {
  if (mediaRec) { mediaRec.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia) return toast('Enregistrement audio non supporté ici.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    mediaRec = new MediaRecorder(stream);
    mediaRec.ondataavailable = (e) => chunks.push(e.data);
    mediaRec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mediaRec.mimeType || 'audio/webm' });
      mediaRec = null;
      const id = 'aud_' + uid();
      await blobSet(id, blob);
      const txt = $('#jtext')?.value.trim();
      S().journal.unshift({ id: uid(), type: ui.jType, date: ymd(), text: txt || LL('Mémo audio', 'Audio memo'), audioId: id, created: new Date().toISOString() });
      C.addXP(5); C.commit(); toast('Mémo audio enregistré');
    };
    mediaRec.start();
    btn.classList.add('listening'); btn.innerHTML = `${icon('stop', 14)} ${LL('Arrêter', 'Stop')}`;
  } catch { toast('Micro refusé.'); mediaRec = null; }
}

/* ================= Médias ================= */
const urlCache = new Map();
async function blobURL(id) { if (!urlCache.has(id)) { const b = await blobGet(id); urlCache.set(id, b ? URL.createObjectURL(b) : ''); } return urlCache.get(id); }
function hydrate(root) {
  $$('[data-blob]', root).forEach(async (img) => { const u = await blobURL(img.dataset.blob); if (u) { img.src = u; img.hidden = false; } });
  $$('[data-audio]', root).forEach(async (a) => { a.src = await blobURL(a.dataset.audio); });
}
function resizeImage(file, max = 1400) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => res(b || file), 'image/jpeg', 0.84);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => res(file);
    img.src = URL.createObjectURL(file);
  });
}

/* ================= Utilitaires UI ================= */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = tr(msg); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function download(name, content, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const blobToDataURL = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copié'); } catch { toast('Copie impossible'); } }

/* ================= Actions ================= */
const A = {
  closeSheet: () => closeSheet(),
  go: (d) => (location.hash = d.href),
  capture: () => captureSheet(),
  more: () => moreSheet(),
  seg: (d) => { const keep = $('#jtext')?.value; ui[d.k] = d.v; render(); if (keep && $('#jtext')) $('#jtext').value = keep; },
  toggleTask: (d, el) => { const done = C.toggleTask(d.id); if (done) { el.closest('.task')?.classList.add('pop'); toast('Bravo ! +XP'); } },
  editTask: (d) => taskForm(C.byId('tasks', d.id)),
  newTask: (d) => taskForm({ due: d.due || (ui.taskTab === 'today' && route().name === 'tasks' ? ymd() : ''), projectId: d.project || '' }),
  rescheduleLate: () => { S().tasks.forEach((t) => { if (!t.done && t.due && t.due < ymd()) t.due = ymd(); }); C.commit(); toast('Tâches reportées à aujourd’hui'); },
  editEvent: (d) => eventForm(C.byId('events', d.id)),
  newEvent: (d) => eventForm({ date: d.date || ymd() }),
  newVision: () => visionForm(),
  editVision: (d) => { closeSheet(); setTimeout(() => visionForm(C.byId('visions', d.id)), 240); },
  openVision: (d) => openVision(d.id),
  visionStart: (d) => { const k = VK.kit(d.area); visionForm({}, { area: d.area, idea: { title: VK.tx(k.ideas[0].t), affirmation: VK.tx(k.ideas[0].a), wishes: VK.tx(k.ideas[0].w), step: VK.tx(k.ideas[0].s), feelings: k.ideas[0].f } }); },
  visualize: (d) => visualize(d.id),
  wallpaper: (d) => wallpaper(d.id),
  visionStepTask: (d) => { const v = C.byId('visions', d.id); if (!v?.step) return; C.upsert('tasks', { title: v.step, due: ymd(), priority: 2, recur: 'none', remind: false, done: false, notes: LL('Vision : ', 'Vision: ') + v.title }); closeSheet(); toast(LL('Petit pas ajouté à tes tâches du jour 💪', 'Small step added to today’s tasks 💪')); },
  newGoal: (d) => { closeSheet(); setTimeout(() => goalForm(d.vision ? { visionId: d.vision, horizon: 'year' } : {}), d.vision ? 240 : 0); },
  editGoal: (d) => goalForm(C.byId('goals', d.id)),
  goalNav: (d) => { const n = +d.d, r = ui.goalRef; ui.goalRef = ui.goalH === 'year' ? new Date(r.getFullYear() + n, 0, 1) : ui.goalH === 'month' ? addMonths(r, n) : addDays(r, 7 * n); render(); },
  deriveGoals: () => {
    const h = ui.goalH, parent = h === 'week' ? 'month' : 'year';
    const ps = C.goalsOf(parent, C.periodKey(parent, ui.goalRef)).filter((g) => C.goalProgress(g) < 100);
    if (!ps.length) return toast('Aucun objectif parent à décliner.');
    ps.forEach((g) => S().goals.unshift({ id: uid(), title: g.title, area: g.area, visionId: g.visionId, horizon: h, period: C.periodKey(h, ui.goalRef), progress: 0, created: new Date().toISOString() }));
    C.commit(); toast(`${ps.length} objectif(s) importé(s)`);
  },
  newProject: () => projectForm(),
  editProject: (d) => projectForm(C.byId('projects', d.id)),
  openProject: (d) => (location.hash = `#/project?id=${d.id}`),
  projStatus: (d) => { const p = C.byId('projects', d.id); if (d.v === 'done' && p.status !== 'done') { p.doneAt = ymd(); C.addXP(100); toast('Projet réalisé ! +100 XP'); } p.status = d.v; C.commit(); },
  newPerson: () => personForm(),
  editPerson: (d) => personForm(C.byId('people', d.id)),
  editJournal: (d) => journalForm(C.byId('journal', d.id)),
  editGrace: (d) => graceForm(C.byId('graces', d.id)),
  graceYear: (d) => { ui.gYear += +d.d; render(); },
  graceAdd: (d) => { ui.gMonth = +d.m; render(); const t = $('#gtext'); t?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => t?.focus(), 250); },
  graceShare: (d) => window.open(C.waLink(graceText(ui.gYear, d.m == null ? null : +d.m)), '_blank', 'noopener'),
  graceCopy: (d) => copy(graceText(ui.gYear, d.m == null ? null : +d.m)),
  newHabit: () => habitForm(),
  editHabit: (d) => habitForm(C.byId('habits', d.id)),
  habit: (d) => { const h = C.byId('habits', d.id), k = d.d || ymd(); if (h.log[k]) { delete h.log[k]; C.addXP(-5); } else { h.log[k] = true; C.addXP(5); } C.commit(); },
  checkin: (d) => { const k = ymd(); S().checkins[k] = { ...(S().checkins[k] || {}), [d.k]: +d.v }; C.commit(); },
  agNav: (d) => { ui.agRef = addMonths(ui.agRef, +d.d); render(); },
  agSel: (d) => { ui.agSel = d.v; render(); },
  rNav: (d) => { const n = +d.d, r = ui.rRef; ui.rRef = ui.rKind === 'day' ? addDays(r, n) : ui.rKind === 'week' ? addDays(r, 7 * n) : ui.rKind === 'month' ? addMonths(r, n) : new Date(r.getFullYear() + n, 0, 1); render(); },
  openArchive: (d) => { const r = S().reports.find((x) => x.id === d.id); openSheet(esc(r.title), `<pre class="report">${esc(r.text)}</pre><div class="btns"><a class="btn primary" target="_blank" rel="noopener" href="${C.waLink(r.text)}">${icon('wa', 18)} WhatsApp</a><button class="btn ghost" data-act="copyText" data-id="${r.id}">${icon('copy', 18)} Copier</button></div>`); },
  copyText: (d) => copy(S().reports.find((x) => x.id === d.id).text),
  sendReport: async (d) => {
    const r = C.buildReport(d.k, route().name === 'reports' ? ui.rRef : new Date());
    if (d.to === 'wa') window.open(C.waLink(r.text), '_blank', 'noopener');
    else if (d.to === 'mail') location.href = `mailto:${S().profile.email}?subject=${encodeURIComponent('Horizon — ' + r.title)}&body=${encodeURIComponent(r.text.replace(/\*/g, ''))}`;
    else if (d.to === 'copy') copy(r.text);
    else if (d.to === 'hook') toast((await C.postWebhook('manual_report', { title: r.title, text: r.text })) ? 'Envoyé à l’automatisation' : 'Échec d’envoi');
    else if (navigator.share) navigator.share({ title: r.title, text: r.text }).catch(() => {});
    else copy(r.text);
  },
  capKind: (d) => { closeSheet(); setTimeout(() => ({ task: () => taskForm(), journal: () => (location.hash = '#/journal'), event: () => eventForm({ date: ymd() }), person: () => personForm(), project: () => projectForm(), goal: () => goalForm(), vision: () => visionForm(), habit: () => habitForm(), grace: () => { ui.gMonth = new Date().getMonth(); ui.gYear = new Date().getFullYear(); location.hash = '#/graces'; setTimeout(() => $('#gtext')?.focus(), 150); } })[d.k](), 240); },
  dictate: (d, el) => { const t = d.target ? $('#' + d.target) : el.closest('form, .ta-wrap')?.querySelector('input[name=q], textarea, input'); if (t) dictate(t, el); },
  recordAudio: (d, el) => recordAudio(el),
  voiceNote: () => {
    closeSheet();
    setTimeout(() => {
      openSheet('Note vocale', `<form class="form" data-voicenote><div class="ta-wrap"><textarea id="vn" name="text" rows="5" placeholder="Parle, je transcris…"></textarea></div><div class="chips wrap">${['note', 'idee', 'victoire', 'difficulte', 'doute', 'lecon'].map((k, i) => `<label class="chip"><input type="radio" name="type" value="${k}" ${i === 0 ? 'checked' : ''} hidden><span>${JTYPES[k].label}</span></label>`).join('')}</div><div class="form-actions"><button type="button" class="btn ghost" data-act="dictate" data-target="vn">${icon('mic', 18)} Dicter</button><span class="sp"></span><button class="btn primary">Enregistrer</button></div></form>`);
      setTimeout(() => { const b = $('[data-target=vn]'); if (b) dictate($('#vn'), b); }, 300);
    }, 240);
  },
  exportICS: () => { download('horizon-agenda.ics', C.buildICS(C.calendarItems()), 'text/calendar'); toast('Ouvre le fichier pour l’ajouter à ton calendrier'); },
  enableNotif: async () => {
    if (!('Notification' in window)) return toast('Notifications non supportées. Sur iPhone : installe l’app sur l’écran d’accueil.');
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p === 'granted') { C.notify(LL('Horizon est connecté', 'Horizon is connected'), LL('Tu recevras tes rappels, brief du matin et résumé du soir.', 'You’ll get your reminders, morning brief and evening summary.')); toast('Notifications actives'); if (Sync.enabled()) Sync.subscribePush().then(() => { toast('Rappels actifs même app fermée'); ui.autoSt = null; render(); }).catch((e) => toast(e.message)); }
    render();
  },
  testHook: async () => toast((await C.postWebhook('test', { text: LL('Test de connexion Horizon ✅', 'Horizon connection test ✅') })) ? 'Requête envoyée — vérifie ton scénario' : 'Échec d’envoi'),
  install: async () => { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } else toast(/iphone|ipad/i.test(navigator.userAgent) ? 'Safari → Partager → « Sur l’écran d’accueil »' : 'Menu du navigateur → « Installer l’application »'); },
  backup: async () => {
    const blobs = {};
    for (const k of await blobKeys()) { const b = await blobGet(k); if (b) blobs[k] = await blobToDataURL(b); }
    download(`horizon-sauvegarde-${ymd()}.json`, JSON.stringify({ state: S(), blobs }), 'application/json');
  },
  loadDemo: () => { if (S().tasks.length && !confirm(tr('Ajouter les données d’exemple à tes données actuelles ?'))) return; const d = C.seedDemo(); for (const k of ['visions', 'goals', 'projects', 'people', 'tasks', 'events', 'journal', 'habits']) S()[k] = [...d[k], ...S()[k]]; S().xp += d.xp; S().onboarded = true; C.commit(); location.hash = '#/today'; toast('Exemple chargé'); },
  syncCreate: async () => { toast('Création de ton espace…'); try { await Sync.enable(Sync.newKey()); toast('Synchronisation active'); render(); } catch (e) { toast('Échec : ' + e.message); } },
  syncJoin: () => askKey(),
  syncNow: () => Sync.syncNow().then(() => { render(); toast(Sync.status.state === 'ok' ? 'À jour' : 'Synchro impossible pour l’instant'); }),
  syncCopy: () => copy(Sync.key()),
  syncLink: () => copy(Sync.pairLink()),
  syncOff: async () => { if (!confirm(tr('Désactiver la synchronisation sur cet appareil ? Les données locales sont conservées.'))) return; await Sync.disable(); render(); },
  aiAnalyze: async (d, el) => {
    if (!Sync.enabled()) { toast('Active la synchronisation (Réglages) pour utiliser Jarvis'); location.hash = '#/settings'; return; }
    const lbl = el.innerHTML; el.disabled = true; el.innerHTML = LL('Analyse en cours…', 'Analyzing…');
    try { showAI(await Sync.analyze(+d.days || 30)); } catch (e) { toast(e.message); } finally { el.disabled = false; el.innerHTML = lbl; }
  },
  jvAsk: (d) => jarvisSend(d.q),
  aiCopy: () => lastAI && copy(lastAI.text),
  aiSave: () => { if (!lastAI) return; S().journal.unshift({ id: uid(), type: 'ia', date: ymd(), text: lastAI.text, created: new Date().toISOString() }); C.commit(); closeSheet(); toast('Analyse enregistrée dans le journal'); },
  tplPreview: (d) => tplPreview(TEMPLATES.find((t) => t.id === d.id)),
  tplApply: (d) => { if (applyTemplate(d.id)) { S().onboarded = true; C.addXP(10); C.commit(); closeSheet(); location.hash = '#/today'; toast('Modèle appliqué'); } },
  onbLang: (d) => { applyLang(d.v); C.commit(); onboarding(); },
  autoRefresh: () => { ui.autoSt = null; render(); },
  waUnlink: async () => {
    if (!confirm(LL('Délier ton WhatsApp ? Le bot ne pourra plus accéder à ton espace.', 'Unlink your WhatsApp? The bot will no longer access your space.'))) return;
    try { await Sync.waUnlink(); S().profile.whatsapp = ''; C.commit(); ui.autoSt = null; toast(LL('WhatsApp délié', 'WhatsApp unlinked')); render(); } catch (e) { toast(LL('Échec : ', 'Failed: ') + e.message); }
  },
  waLinkCode: async () => {
    try {
      const [code, st] = await Promise.all([Sync.waCode(), ui.autoSt?.botNumber !== undefined ? ui.autoSt : Sync.automationStatus().catch(() => ({}))]);
      const bot = st?.botNumber || '', msg = (LL('lier ', 'link ')) + code;
      const href = bot ? `https://wa.me/${bot}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      openSheet(LL('Relier mon WhatsApp', 'Link my WhatsApp'), `<div data-notr><p>${LL('Envoie ce code au bot Horizon <b>depuis ton propre WhatsApp</b>. Il prouve que ce numéro t’appartient (valable 15 min).', 'Send this code to the Horizon bot <b>from your own WhatsApp</b>. It proves the number is yours (valid 15 min).')}</p>
        <p style="font-size:34px;font-weight:800;letter-spacing:6px;text-align:center;margin:14px 0">${esc(code)}</p>
        ${bot ? `<p class="muted small" style="text-align:center">${LL('Numéro du bot', 'Bot number')} : <b>+${esc(bot)}</b></p>` : ''}
        <div class="form-actions"><span class="sp"></span><a class="btn primary" target="_blank" rel="noopener" href="${href}">${icon('wa', 18)} ${LL('Ouvrir WhatsApp', 'Open WhatsApp')}</a></div>
        <p class="muted small">${LL('Ensuite, reviens ici : l’état passe au vert.', 'Then come back here: the status turns green.')}</p></div>`);
      ui.autoSt = null;
    } catch (e) { toast(LL('Échec : ', 'Failed: ') + e.message); }
  },
  mdJump: (d) => document.getElementById(d.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  reset: () => { if (confirm(tr('Effacer TOUTES les données de cet appareil ?')) && confirm(tr('Vraiment ? Cette action est irréversible.'))) { C.replaceState({}); location.hash = '#/today'; setTimeout(onboarding, 200); } },
};
const CHANGES = {
  theme: (el) => { S().profile.theme = el.value; applyTheme(); C.commit({ quiet: true }); },
  previewImg: (el) => { const f = el.files[0]; const img = el.closest('.field').querySelector('.preview'); if (f) { img.src = URL.createObjectURL(f); img.hidden = false; } },
  importICS: async (el) => { const f = el.files[0]; if (!f) return; const evs = C.parseICS(await f.text()); evs.forEach((e) => S().events.unshift({ id: uid(), created: new Date().toISOString(), ...e })); C.commit(); toast(`${evs.length} rendez-vous importé(s)`); },
  restore: async (el) => {
    const f = el.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.state) throw 0;
      if (!confirm(tr('Remplacer les données actuelles par cette sauvegarde ?'))) return;
      for (const [k, v] of Object.entries(data.blobs || {})) await blobSet(k, await (await fetch(v)).blob());
      urlCache.clear(); C.replaceState(data.state); toast('Sauvegarde restaurée');
    } catch { toast('Fichier de sauvegarde invalide'); }
  },
};

/* ================= Formulaires inline ================= */
function onSubmit(e) {
  const f = e.target;
  if (f.matches('[data-quick]')) {
    e.preventDefault();
    const v = f.q.value.trim(); if (!v) return;
    const p = C.parseQuick(v);
    if (!p.title) return;
    if (!p.due && route().name === 'today') p.due = ymd();
    C.upsert('tasks', { ...p, done: false, remind: true });
    f.q.value = '';
    toast(`Ajoutée${p.due ? ' · ' + relDay(p.due) : ''}${p.time ? ' ' + p.time : ''}`);
    if (f.closest('.sheet')) closeSheet();
  } else if (f.matches('[data-journal]')) {
    e.preventDefault();
    const t = f.text.value.trim(); if (!t) return;
    S().journal.unshift({ id: uid(), type: ui.jType, date: ymd(), text: t, created: new Date().toISOString() });
    C.addXP(5); stopDictation(); C.commit(); toast(`${JTYPES[ui.jType].label} enregistrée`);
  } else if (f.matches('[data-grace]')) {
    e.preventDefault(); stopDictation();
    const t = graceClean(f.text.value); if (!t) return;
    const m = +f.month.value, y = ui.gYear, now = new Date();
    const date = y === now.getFullYear() && m === now.getMonth() ? ymd() : ymd(new Date(y, m, y * 12 + m < now.getFullYear() * 12 + now.getMonth() ? new Date(y, m + 1, 0).getDate() : 1));
    S().graces = S().graces || [];
    S().graces.unshift({ id: uid(), date, text: t, created: now.toISOString() });
    ui.gMonth = y === now.getFullYear() ? now.getMonth() : m; C.addXP(5); C.commit(); toast(LL('Gloire à Dieu 🙏', 'Glory to God 🙏'));
  } else if (f.matches('[data-jarvis]')) {
    e.preventDefault(); stopDictation();
    const q = f.q.value; f.q.value = ''; jarvisSend(q);
  } else if (f.matches('[data-voicenote]')) {
    e.preventDefault(); stopDictation();
    const t = f.text.value.trim(); if (!t) return closeSheet();
    S().journal.unshift({ id: uid(), type: f.querySelector('[name=type]:checked').value, date: ymd(), text: t, created: new Date().toISOString() });
    C.addXP(5); C.commit(); closeSheet(); toast('Note enregistrée');
  } else if (f.matches('[data-settings]')) {
    e.preventDefault();
    const fd = new FormData(f), P = S().profile;
    for (const k of ['name', 'word', 'yearTheme', 'whatsapp', 'email', 'webhook']) P[k] = (fd.get(k) || '').trim();
    for (const k of ['morningHour', 'summaryHour', 'remindLead']) P[k] = +fd.get(k);
    P.autoWebhook = fd.get('autoWebhook') === 'on';
    P.theme = fd.get('theme') || 'auto';
    const langChanged = applyLang(fd.get('lang'));
    applyTheme(); C.commit(); toast('Réglages enregistrés');
    if (langChanged && Sync.enabled()) Sync.syncNow().catch(() => {});
    if (Sync.enabled()) Sync.linkWhatsApp(P.whatsapp).then(() => { ui.autoSt = null; render(); }).catch(() => {});
  } else if (f.matches('[data-review]')) {
    e.preventDefault();
    const k = f.dataset.review, key = f.dataset.key, fd = Object.fromEntries(new FormData(f));
    const first = !S().reviews[key];
    S().reviews[key] = { ...fd, rating: +fd.rating, at: new Date().toISOString() };
    const lines = (s) => (s || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const add = (type, txt) => lines(txt).forEach((t) => S().journal.unshift({ id: uid(), type, date: ymd(), text: t, created: new Date().toISOString() }));
    if (first) {
      add('victoire', fd.wins); add('erreur', fd.mistakes); add('difficulte', fd.hard); add('doute', fd.doubts); add('lecon', fd.lessons);
      if (k === 'week') { const mon = ymd(addDays(startOfWeek(new Date()), new Date().getDay() === 1 ? 0 : 7)); lines(fd.next).forEach((t) => S().tasks.unshift({ id: uid(), title: t, due: mon, priority: 2, recur: 'none', done: false, created: new Date().toISOString() })); }
      else { const nm = C.periodKey('month', addMonths(parseYmd(key + '-01'), 1)); lines(fd.next).forEach((t) => S().goals.unshift({ id: uid(), title: t, horizon: 'month', period: nm, area: AREAS[0].id, progress: 0, created: new Date().toISOString() })); }
      C.addXP(50);
    }
    if (S().meta.pendingReview) delete S().meta.pendingReview[k];
    C.commit(); toast('Revue enregistrée · +50 XP'); location.hash = '#/today';
  }
}

/* ================= Thème, PWA, onboarding ================= */
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
/** Applique le thème (auto = suit le système) + couleur de la barre d'état mobile. */
function applyTheme() {
  const t = ['light', 'dark'].includes(S().profile.theme) ? S().profile.theme : 'auto';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('hz-theme', t); localStorage.setItem('hz-lang', getLang()); } catch { /* mode privé */ }
  const dark = t === 'dark' || (t === 'auto' && darkMQ.matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0D0F12' : '#0F5E4E');
}
darkMQ.addEventListener?.('change', () => applyTheme());
/** Change la langue de l'interface (et du serveur : bot, rappels, Jarvis via profile.lang). */
function applyLang(l) {
  l = l === 'en' ? 'en' : 'fr';
  const changed = l !== getLang() || S().profile.lang !== l;
  S().profile.lang = l;
  if (l !== getLang()) { setLang(l); shell(); sideLevel(); }
  return changed;
}
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });

function onboarding() {
  openSheet('Bienvenue sur Horizon', `<div class="onb"><div class="seg sm" style="margin-bottom:10px">${[['fr', 'Français'], ['en', 'English']].map(([v, l]) => `<button type="button" class="${getLang() === v ? 'on' : ''}" data-act="onbLang" data-v="${v}">${l}</button>`).join('')}</div><p>Ton système de vie : <b>vision board, objectifs, tâches, agenda, journal, réseau et rapports automatiques</b> — sur téléphone et ordinateur.</p>
  <form class="form" id="onbForm"><div class="row2"><div class="field"><label class="fl">Ton prénom</label><input name="name" required></div><div class="field"><label class="fl">Mot de l’année</label><input name="word" placeholder="Discipline"></div></div>
  <div class="field"><label class="fl">Ton numéro WhatsApp (pour les rapports)</label><input name="whatsapp" type="tel" placeholder="+225 07 00 00 00 00"></div>
  <div class="field"><label class="fl">Point de départ</label><select name="start"><option value="demo">Exemple complet (à adapter)</option><option value="">Vide — je pars de zéro</option>${TEMPLATES.map((t) => `<option value="tpl:${t.id}">Modèle : ${esc(t.name)}</option>`).join('')}</select></div>
  <p class="small"><a href="javascript:void 0" data-act="syncJoin">J’utilise déjà Horizon sur un autre appareil →</a></p>
  <div class="form-actions"><span class="sp"></span><button class="btn primary">Commencer</button></div></form></div>`);
  $('#onbForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    Object.assign(S().profile, { name: fd.get('name').trim(), word: fd.get('word').trim(), whatsapp: fd.get('whatsapp').trim(), lang: getLang() });
    const st = fd.get('start') || '';
    if (st === 'demo') { const d = C.seedDemo(); Object.assign(S(), d); } else if (st.startsWith('tpl:')) applyTemplate(st.slice(4));
    S().onboarded = true; C.commit(); closeSheet();
    if ('Notification' in window && Notification.permission === 'default') setTimeout(() => A.enableNotif(), 500);
  };
}

/* ================= Initialisation ================= */
async function init() {
  await C.load();
  setLang(S().profile.lang || detectLang());
  applyTheme();
  shell();
  C.onChange((o) => { applyTheme(); if (o?.quiet) return; const l = S().profile.lang; if (l && l !== getLang()) { setLang(l); shell(); } render(); sideLevel(); });
  C.onLevelUp((l) => { toast(`Niveau ${l} atteint !`); C.notify(LL(`Niveau ${l} atteint`, `Level ${l} reached`), LL('Continue sur cette lancée.', 'Keep up the momentum.')); });
  document.addEventListener('click', (e) => {
    const stop = e.target.closest('[data-stop]');
    if (stop) return;
    const a = e.target.closest('[data-act]');
    if (!a || a.disabled) return;
    const fn = A[a.dataset.act];
    if (fn) { if (a.tagName === 'BUTTON' || !a.getAttribute('href')) e.preventDefault(); fn(a.dataset, a, e); }
  });
  document.addEventListener('change', (e) => { const c = e.target.dataset?.change; if (c) CHANGES[c](e.target); });
  document.addEventListener('input', (e) => { const k = e.target.dataset?.input; if (k) { ui[k] = e.target.value; render(); } });
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSheet();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); captureSheet(); }
  });
  window.addEventListener('hashchange', () => { closeSheet(); render(); });
  render(); sideLevel();
  await Sync.init({ onStatus: () => { const el = $('#syncState'); if (el) el.textContent = syncLabel(); }, onFiles: () => { urlCache.clear(); render(); } }).catch(() => {});
  const login = route().params.login;
  let joined = false;
  if (login) {
    history.replaceState(null, '', '#/settings');
    const k = await Sync.redeemLogin(login).catch(() => '');
    if (!k) toast(LL('Lien de connexion expiré ou déjà utilisé. Envoie « connexion » au bot pour en recevoir un nouveau.', 'Login link expired or already used. Send “login” to the bot for a new one.'));
    else { joined = true; if (k !== Sync.key()) { if (!Sync.key() || confirm(tr('Connecter cet appareil à ton espace Horizon synchronisé ?'))) await joinSpace(k); } else toast(LL('Cet appareil est déjà connecté à ton espace.', 'This device is already connected to your space.')); }
  }
  const pair = route().params.sync;
  if (joined) { /* déjà connecté via WhatsApp */ }
  else if (pair && pair !== Sync.key()) { history.replaceState(null, '', '#/settings'); if (confirm(tr('Connecter cet appareil à ton espace Horizon synchronisé ?'))) await joinSpace(pair); else if (!S().onboarded) onboarding(); }
  else if (!S().onboarded) onboarding();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  const tick = () => C.runAutomations({ toast });
  tick(); setInterval(tick, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); render(); } });
  const sp = new URLSearchParams(location.search);
  if (sp.get('a') === 'capture') captureSheet();
  if (sp.get('a') === 'voice') A.voiceNote();
}
init();
