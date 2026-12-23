// Synchronisation multi-appareils (Supabase) : fusion à 3 voies, temps réel, fichiers, notifications push, WhatsApp, IA.
// L'espace est identifié par une clé secrète ; le serveur n'en stocke que l'empreinte SHA-256.
import { SUPABASE_URL, SUPABASE_ANON, VAPID_PUBLIC } from './config.js';
import { getLang } from './i18n.js';
import { kvGet, kvSet, blobGet, blobSet, blobKeys } from './db.js';
import * as C from './core.js';

const H = { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON, 'Content-Type': 'application/json' };
const clone = (x) => JSON.parse(JSON.stringify(x ?? null));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let cfg = null; // { key, version }
let hooks = {};
let applying = false, busy = false, again = false, pushT = null, ws = null, wsTopic = '', hb = null, ref = 0;
export const status = { state: 'off', at: null, error: '' };
const setStatus = (state, error = '') => { status.state = state; status.error = error; if (state === 'ok') status.at = new Date(); hooks.onStatus?.(); };

async function rpc(fn, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/* ---------- Fusion à 3 voies ---------- */
const hasIds = (a) => Array.isArray(a) && a.length > 0 && a.every((x) => x && typeof x === 'object' && 'id' in x);
export function merge(b, l, r, path = '') {
  if (path === 'xp') return b == null ? Math.max(+l || 0, +r || 0) : (+b || 0) + ((+l || 0) - (+b || 0)) + ((+r || 0) - (+b || 0));
  if (same(l, r)) return clone(l);
  if (l === undefined) return b !== undefined && same(r, b) ? undefined : clone(r);
  if (r === undefined) return b !== undefined && same(l, b) ? undefined : clone(l);
  if ((hasIds(l) || hasIds(r)) && Array.isArray(l) && Array.isArray(r)) {
    const B = new Map((Array.isArray(b) ? b : []).map((x) => [x.id, x])), R = new Map(r.map((x) => [x.id, x])), L = new Set(l.map((x) => x.id));
    const out = [];
    for (const x of r) if (!L.has(x.id) && !B.has(x.id)) out.push(clone(x)); // ajouts distants
    for (const x of l) { const m = merge(B.get(x.id), x, R.get(x.id), path + '[]'); if (m !== undefined) out.push(m); }
    for (const x of r) if (!L.has(x.id) && B.has(x.id) && !same(x, B.get(x.id))) out.push(clone(x)); // supprimé ici mais modifié ailleurs : on garde
    return out;
  }
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (isObj(l) && isObj(r)) {
    const o = {}, bb = isObj(b) ? b : {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const m = merge(bb[k], l[k], r[k], path ? path + '.' + k : k); if (m !== undefined) o[k] = m; }
    return o;
  }
  if (b === undefined) return clone(r); // pas d'historique commun : l'existant en ligne fait foi
  return same(l, b) ? clone(r) : clone(l); // conflit : la modification locale gagne
}

/* ---------- Clé ---------- */
export function newKey() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(30));
  return [...b].map((x) => A[x % 32]).join('').match(/.{5}/g).join('-');
}
const normKey = (k) => (k || '').trim().toUpperCase().replace(/\s+/g, '');
async function topicFor(key) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('horizon:' + key));
  return 'hz-' + [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
export const enabled = () => !!cfg?.key;
export const key = () => cfg?.key || '';
export const pairLink = () => `${location.origin}${location.pathname}#/settings?sync=${encodeURIComponent(cfg?.key || '')}`;

/* ---------- Cycle de synchro ---------- */
export async function syncNow() {
  if (!cfg?.key || !navigator.onLine) return;
  if (busy) { again = true; return; }
  busy = true; setStatus('sync');
  try {
    for (let i = 0; i < 4; i++) {
      const base = await kvGet('syncBase');
      const local = clone(C.S);
      const rows = await rpc('horizon_pull', { p_key: cfg.key });
      const remote = rows?.[0] || { state: {}, version: 0 };
      let next = local;
      if (+remote.version !== +cfg.version) next = merge(cfg.version ? base ?? undefined : undefined, local, remote.state || {});
      else if (base && same(local, base)) break; // rien de neuf
      const res = (await rpc('horizon_push', { p_key: cfg.key, p_state: next, p_base: +remote.version, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone }))?.[0];
      if (!res?.ok) continue; // quelqu'un a écrit entre-temps : on recommence
      cfg.version = +res.version; await kvSet('sync', cfg); await kvSet('syncBase', next);
      if (!same(next, local)) { applying = true; try { C.replaceState(next); } finally { applying = false; } }
      announce(cfg.version);
      break;
    }
    await syncFiles();
    setStatus('ok');
  } catch (e) {
    setStatus('error', String(e.message || e));
  } finally {
    busy = false;
    if (again) { again = false; setTimeout(syncNow, 300); }
  }
}
function schedule() { if (applying || !cfg?.key) return; clearTimeout(pushT); pushT = setTimeout(syncNow, 1500); }

/* ---------- Fichiers (photos du vision board, mémos audio) ---------- */
const toDataURL = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
async function syncFiles() {
  const remote = new Set(((await rpc('horizon_file_list', { p_key: cfg.key })) || []).map((x) => (typeof x === 'string' ? x : x.horizon_file_list)));
  const local = new Set(await blobKeys());
  for (const k of local) if (!remote.has(k)) { const b = await blobGet(k); if (b && b.size < 4_000_000) await rpc('horizon_file_put', { p_key: cfg.key, p_name: k, p_data: await toDataURL(b) }); }
  let got = 0;
  for (const k of remote) if (!local.has(k)) { const d = await rpc('horizon_file_get', { p_key: cfg.key, p_name: k }); if (d) { await blobSet(k, await (await fetch(d)).blob()); got++; } }
  if (got) hooks.onFiles?.();
}

/* ---------- Temps réel (Supabase Realtime, protocole Phoenix) ---------- */
function connect() {
  if (!cfg?.key || !wsTopic) return;
  try { ws?.close(); } catch {}
  ws = new WebSocket(`${SUPABASE_URL.replace('https', 'wss')}/realtime/v1/websocket?apikey=${SUPABASE_ANON}&vsn=1.0.0`);
  const send = (topic, event, payload) => ws?.readyState === 1 && ws.send(JSON.stringify({ topic, event, payload, ref: String(++ref) }));
  ws.onopen = () => {
    send('realtime:' + wsTopic, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false }, access_token: SUPABASE_ANON });
    clearInterval(hb); hb = setInterval(() => send('phoenix', 'heartbeat', {}), 25_000);
  };
  ws.onmessage = (m) => {
    let d; try { d = JSON.parse(m.data); } catch { return; }
    if (d.event === 'broadcast' && d.payload?.event === 'updated' && +d.payload.payload?.version > +cfg?.version) syncNow();
  };
  ws.onclose = () => { clearInterval(hb); if (cfg?.key) setTimeout(connect, 4000 + Math.random() * 4000); };
  announce.send = (v) => send('realtime:' + wsTopic, 'broadcast', { type: 'broadcast', event: 'updated', payload: { version: v } });
}
function announce(v) { announce.send?.(v); }

/* ---------- API publique ---------- */
export async function init(h = {}) {
  hooks = h;
  cfg = await kvGet('sync');
  C.onChange(schedule);
  window.addEventListener('online', syncNow);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  setInterval(syncNow, 120_000); // filet de sécurité si le temps réel est coupé
  if (cfg?.key) {
    wsTopic = await topicFor(cfg.key); connect(); await syncNow();
    // Garde les automatisations serveur branchées : abonnement push de cet appareil + numéro WhatsApp (peut venir d'un autre appareil).
    if ('Notification' in window && Notification.permission === 'granted') subscribePush().catch(() => {});
    linkWhatsApp(C.S.profile.whatsapp).catch(() => {});
  }
}

/** Active la synchro avec une clé (nouvelle ou existante). */
export async function enable(k) {
  k = normKey(k);
  if (k.length < 24) throw new Error('Clé trop courte');
  cfg = { key: k, version: 0 };
  await kvSet('sync', cfg); await kvSet('syncBase', null);
  wsTopic = await topicFor(k); connect();
  await syncNow();
  if (status.state === 'error') throw new Error(status.error);
  await linkWhatsApp(C.S.profile.whatsapp).catch(() => {});
  if ('Notification' in window && Notification.permission === 'granted') await subscribePush().catch(() => {});
}
export async function disable() {
  cfg = null; await kvSet('sync', null); await kvSet('syncBase', null);
  try { ws?.close(); } catch {} ws = null; setStatus('off');
}

const b64u = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4), raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
/** Abonne cet appareil aux notifications push (rappels même application fermée). */
export async function subscribePush() {
  if (!cfg?.key) throw new Error('Active d’abord la synchronisation');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Push non supporté sur ce navigateur (sur iPhone : installe l’app sur l’écran d’accueil)');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) }));
  await rpc('horizon_sub_save', { p_key: cfg.key, p_sub: sub.toJSON() });
  await kvSet('pushOn', true);
  return true;
}
export const pushOn = () => kvGet('pushOn');

/** Associe le numéro WhatsApp à l'espace (bot : « ajoute … », « tâches », « fait 2 »…). */
export async function linkWhatsApp(phone) { if (cfg?.key) await rpc('horizon_wa_link', { p_key: cfg.key, p_phone: phone || '' }); }

/** Code à 6 chiffres (15 min) à envoyer depuis son WhatsApp au bot : prouve la possession du numéro. */
export async function waCode() { if (!cfg?.key) throw new Error('Active d’abord la synchronisation'); return String(await rpc('horizon_wa_code', { p_key: cfg.key })).replace(/\D/g, ''); }

/** Délie WhatsApp et efface la clé conservée côté serveur. */
export async function waUnlink() { if (cfg?.key) await rpc('horizon_wa_unlink', { p_key: cfg.key }); }

/** Échange un lien de connexion WhatsApp (usage unique) contre la clé de l'espace. */
export async function redeemLogin(token) { const k = await rpc('horizon_login_redeem', { p_token: token }); return typeof k === 'string' ? k : (k?.horizon_login_redeem || ''); }

/** Conversation avec Jarvis (moteur ANANSE / APEX IA). L'échange est enregistré dans l'espace. */
export async function jarvis(message, id) {
  if (!cfg?.key) throw new Error('Active la synchronisation (Réglages) pour parler à Jarvis');
  await syncNow();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/horizon-ai`, { method: 'POST', headers: H, body: JSON.stringify({ key: cfg.key, mode: 'chat', message, id, lang: getLang() }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Erreur ${r.status}`);
  return j;
}

/** État des automatisations côté serveur (Jarvis, bot WhatsApp, appareils push). */
export async function automationStatus() {
  if (!cfg?.key) return null;
  const r = await fetch(`${SUPABASE_URL}/functions/v1/horizon-ai`, { method: 'POST', headers: H, body: JSON.stringify({ key: cfg.key, mode: 'status', lang: getLang() }) });
  return r.ok ? r.json() : null;
}

/** Analyse IA du journal (serveur). */
export async function analyze(days = 30) {
  if (!cfg?.key) throw new Error('Active la synchronisation pour utiliser l’analyse IA');
  await syncNow();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/horizon-ai`, { method: 'POST', headers: H, body: JSON.stringify({ key: cfg.key, days, lang: getLang() }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Erreur ${r.status}`);
  return j;
}
