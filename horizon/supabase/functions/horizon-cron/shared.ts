// Logique serveur partagée des Edge Functions Horizon.
// Source unique : copiée en `shared.ts` dans chaque fonction par scripts/sync-shared.sh.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

export const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export async function config(k: string): Promise<string | null> {
  const { data } = await admin.from("horizon_config").select("v").eq("k", k).maybeSingle();
  return data?.v ?? null;
}

export async function sha256Hex(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const keyHash = (key: string) => sha256Hex("horizon:" + key);

// deno-lint-ignore no-explicit-any
export type State = any;
export interface Space { id: string; key_hash: string; state: State; version: number; tz: string }

export async function spaceByKey(key: string): Promise<Space | null> {
  if (!key || key.length < 24) return null;
  const { data } = await admin.from("horizon_spaces").select("id,key_hash,state,version,tz").eq("key_hash", await keyHash(key)).maybeSingle();
  return data as Space | null;
}

/** Modifie l'état d'un espace avec verrou optimiste, puis prévient les appareils connectés. */
export async function mutate(spaceId: string, fn: (s: State) => void) {
  for (let i = 0; i < 4; i++) {
    const { data: sp } = await admin.from("horizon_spaces").select("state,version,key_hash").eq("id", spaceId).single();
    const s = sp!.state || {};
    fn(s);
    const { data: upd } = await admin.from("horizon_spaces")
      .update({ state: s, version: sp!.version + 1, updated_at: new Date().toISOString() })
      .eq("id", spaceId).eq("version", sp!.version).select("version");
    if (upd && upd.length) { await broadcast(sp!.key_hash, upd[0].version); return s; }
  }
  throw new Error("conflict");
}

export async function broadcast(hash: string, version: number) {
  try {
    await fetch(Deno.env.get("SUPABASE_URL") + "/realtime/v1/api/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, Authorization: "Bearer " + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") },
      body: JSON.stringify({ messages: [{ topic: "hz-" + hash.slice(0, 32), event: "updated", payload: { version } }] }),
    });
  } catch { /* non bloquant */ }
}

/* ---------- Dates dans le fuseau de l'utilisateur ---------- */
export function localNow(tz: string, d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute, min: +p.hour * 60 + +p.minute, wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
const pad = (n: number) => String(n).padStart(2, "0");
export function addDaysStr(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}
/* ---------- Langue (profile.lang : "fr" | "en") ---------- */
export type Lang = "fr" | "en";
export const langOf = (s: State, override?: unknown): Lang => (override === "en" || override === "fr" ? override : s?.profile?.lang === "en" ? "en" : "fr");
export const tl = (lang: Lang, fr: string, en: string) => (lang === "en" ? en : fr);
/** Date lisible : 17/12 (fr) ou 12/17 (en). */
export const shortDate = (lang: Lang, d: string) => { const [, m, j] = d.split("-"); return lang === "en" ? `${m}/${j}` : `${j}/${m}`; };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Saisie naturelle FR/EN (port de core.js parseQuick) ---------- */
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const DAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export function parseQuick(text: string, s: State, today: string, wd: number) {
  let t = " " + text + " ", due: string | null = null, time: string | null = null, priority = 1, projectId = "", recur = "none";
  const rx = (re: RegExp, fn: (...m: string[]) => void) => { t = t.replace(re, (...m: string[]) => { fn(...m); return " "; }); };
  rx(/\s(!{1,2})(?=\s)/, (_m, b) => (priority = b.length + 1));
  rx(/\s#(\S+)/, (_m, p) => { const pr = (s.projects || []).find((x: State) => x.title.toLowerCase().replace(/\s+/g, "").startsWith(p.toLowerCase())); if (pr) projectId = pr.id; });
  rx(/\s(chaque jour|tous les jours|quotidien(?:ne)?|every day|daily)(?=\s)/i, () => (recur = "daily"));
  rx(/\s(chaque semaine|toutes les semaines|hebdo(?:madaire)?|every week|weekly)(?=\s)/i, () => (recur = "weekly"));
  rx(/\s(chaque mois|tous les mois|mensuel(?:le)?|every month|monthly)(?=\s)/i, () => (recur = "monthly"));
  rx(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i, (_m, h, mi, ap) => { let H = +h % 12; if (ap.toLowerCase() === "pm") H += 12; if (+h <= 12) time = `${pad(H)}:${mi || "00"}`; });
  rx(/\s(?:à\s|at\s)?(\d{1,2})(?:h|:)(\d{2})?(?=\s)/i, (_m, h, mi) => { if (+h < 24) time = `${pad(+h)}:${mi || "00"}`; });
  rx(/\s(?:aujourd'?hui|today|tonight)(?=\s)/i, () => (due = today));
  rx(/\s(?:apr[eè]s-demain|the day after tomorrow|day after tomorrow)(?=\s)/i, () => (due = addDaysStr(today, 2)));
  rx(/\s(?:demain|tomorrow)(?=\s)/i, () => (due = addDaysStr(today, 1)));
  rx(/\s(?:next week|la semaine prochaine)(?=\s)/i, () => (due = addDaysStr(today, 7 - ((wd + 6) % 7))));
  rx(new RegExp("\\s(?:ce\\s|le\\s|on\\s|this\\s|next\\s)?(" + DAYS.join("|") + "|" + DAYS_EN.join("|") + ")(?:\\sprochain)?(?=\\s)", "i"), (_m, d) => {
    const k = d.toLowerCase(), i = DAYS.includes(k) ? DAYS.indexOf(k) : DAYS_EN.indexOf(k);
    due = addDaysStr(today, (i - wd + 7) % 7 || 7);
  });
  const us = langOf(s) === "en";
  rx(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (_m, a1, a2, y) => {
    const [d, mo] = us ? [a2, a1] : [a1, a2];
    const yy = y ? (+y < 100 ? 2000 + +y : +y) : +today.slice(0, 4);
    let c = `${yy}-${pad(+mo)}-${pad(+d)}`;
    if (!y && c < today) c = `${yy + 1}-${pad(+mo)}-${pad(+d)}`;
    due = c;
  });
  if (time && !due) due = today;
  return { title: t.replace(/\s+/g, " ").trim(), due: due || today, time: time || "", priority, projectId, recur };
}

/* ---------- Vision du jour : même choix que l'app (jours depuis l'époque % nombre de visions) ---------- */
export function visionOfDay(s: State, date: string) {
  const vs = (s?.visions || []) as State[];
  if (!vs.length) return null;
  const [y, m, d] = date.split("-").map(Number);
  return vs[Math.floor(Date.UTC(y, m - 1, d) / 864e5) % vs.length];
}

/* ---------- Résumé du jour (texte WhatsApp), dans la langue du profil ---------- */
export function dailySummary(s: State, today: string) {
  const lg = langOf(s), T = (fr: string, en: string) => tl(lg, fr, en);
  const tasks = s.tasks || [];
  const done = tasks.filter((t: State) => t.done && t.doneAt && t.doneAt.slice(0, 10) === today);
  const planned = tasks.filter((t: State) => t.due === today);
  const late = tasks.filter((t: State) => !t.done && t.due && t.due < today);
  const tomorrow = tasks.filter((t: State) => !t.done && t.due === addDaysStr(today, 1));
  const jr = (s.journal || []).filter((j: State) => j.date === today && j.type !== "resume");
  const out = [T(`*HORIZON — Résumé du ${shortDate(lg, today)}*`, `*HORIZON — Summary for ${shortDate(lg, today)}*`), ""];
  out.push(T(`✅ ${done.length} accomplie(s) · ${planned.filter((t: State) => t.done).length}/${planned.length} planifiées`, `✅ ${done.length} completed · ${planned.filter((t: State) => t.done).length}/${planned.length} planned`));
  if (jr.length) out.push(T(`📝 ${jr.length} entrée(s) de journal`, `📝 ${jr.length} journal entr${jr.length > 1 ? "ies" : "y"}`));
  if (done.length) { out.push("", T("*Accomplissements*", "*Accomplishments*")); done.slice(0, 10).forEach((t: State) => out.push("• " + t.title)); }
  if (late.length) { out.push("", T(`*En retard (${late.length})*`, `*Overdue (${late.length})*`)); late.slice(0, 5).forEach((t: State) => out.push("• " + t.title)); }
  if (tomorrow.length) { out.push("", T("*Demain*", "*Tomorrow*")); tomorrow.slice(0, 6).forEach((t: State) => out.push(`• ${t.title}${t.time ? " " + t.time : ""}`)); }
  const v = visionOfDay(s, addDaysStr(today, 1));
  if (v) out.push("", T("*🌟 Ta vision de demain*", "*🌟 Your vision for tomorrow*"), `${v.emoji || "✨"} ${v.title}${v.affirmation ? `\n_« ${v.affirmation} »_` : ""}${v.step ? `\n→ ${v.step}` : ""}`);
  return out.join("\n");
}

/* ---------- Secrets : nom suffixé _HORIZON prioritaire (projet Supabase partagé), espaces/retours ligne retirés ---------- */
export const env = (name: string) => (Deno.env.get(name + "_HORIZON") || Deno.env.get(name) || "").trim();
export const waReady = () => !!(env("WA_TOKEN") && env("WA_PHONE_ID"));

/* ---------- WhatsApp Cloud API ---------- */
export async function waSend(to: string, body: string) {
  const token = env("WA_TOKEN"), phoneId = env("WA_PHONE_ID");
  if (!token || !phoneId) return false;
  const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: body.slice(0, 4000) } }),
  });
  if (!r.ok) console.error("wa send", r.status, await r.text());
  return r.ok;
}

/** Numéro affiché du bot (pour le lien wa.me dans l'app). Mis en cache par instance. */
let _bot: string | null = null;
export async function botNumber() {
  if (_bot !== null) return _bot;
  const token = env("WA_TOKEN"), phoneId = env("WA_PHONE_ID");
  if (!token || !phoneId) return "";
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}?fields=display_phone_number`, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json();
    _bot = String(j.display_phone_number || "").replace(/\D/g, "");
  } catch { _bot = ""; }
  return _bot;
}

/** Ajoute une clé de déduplication ; renvoie true si elle n'existait pas encore. */
export async function once(spaceId: string, k: string) {
  const { error } = await admin.from("horizon_push_log").insert({ space_id: spaceId, k });
  return !error;
}
