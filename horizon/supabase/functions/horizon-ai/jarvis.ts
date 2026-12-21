// Jarvis : assistant personnel d'Horizon. Moteur = ANANSE / Jarvis (APEX IA, serveur MCP `apex_chat`),
// repli sur Claude si seule ANTHROPIC_API_KEY est configurée. Connaît le planning, les objectifs et le journal,
// répond en conversation et agit (tâches, journal, rendez-vous) via un bloc d'actions JSON exécuté ici.
// Partagé par horizon-ai (app) et horizon-whatsapp (bot). Copié en `jarvis.ts` par scripts/sync-shared.sh.
import Anthropic from "npm:@anthropic-ai/sdk@1.22.0";
import { admin, config, env, mutate, parseQuick, localNow, addDaysStr, uid, langOf, tl, type Lang, type State } from "./shared.ts";

export const MODEL = "claude-opus-5-5";
const ANANSE_URL = Deno.env.get("ANANSE_MCP_URL") || "https://apexia.apxafrica.com/api/mcp";

/** Moteur disponible : ANANSE (gratuit, APEX IA) prioritaire, sinon Claude. */
export const engine = () => (env("ANANSE_TOKEN") ? "ananse" : env("ANTHROPIC_API_KEY") ? "claude" : null);

/** Génère une réponse texte. `depth` : rapide (conversation) ou approfondi (analyse). */
export async function complete(system: string, user: string, depth: "chat" | "deep" = "chat", lang: Lang = "fr"): Promise<string> {
  const T = (fr: string, en: string) => tl(lang, fr, en);
  const e = engine();
  if (e === "ananse") {
    const r = await fetch(ANANSE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: "Bearer " + env("ANANSE_TOKEN") },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "apex_chat", arguments: { prompt: `${system}\n\n---\n\n${user}`, mode: depth === "deep" ? "deep" : "balanced", lang } } }),
      signal: AbortSignal.timeout(140_000),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) throw new Error(T("Jeton ANANSE refusé (ANANSE_TOKEN ≠ MCP_TOKEN du projet Vercel « chat »).", "ANANSE token rejected (ANANSE_TOKEN ≠ MCP_TOKEN of the Vercel “chat” project)."));
    if (!r.ok || j.error) throw new Error(T("ANANSE indisponible : ", "ANANSE unavailable: ") + (j.error?.message || r.status));
    // deno-lint-ignore no-explicit-any
    const text = (j.result?.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n").trim();
    if (j.result?.isError) throw new Error(text.replace(/^⚠️\s*/, "") || "Erreur ANANSE");
    return text;
  }
  if (e === "claude") {
    const msg = await new Anthropic({ apiKey: env("ANTHROPIC_API_KEY") }).beta.messages.create({
      model: MODEL, max_tokens: 16000, output_config: { effort: depth === "deep" ? "medium" : "low" },
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      system, messages: [{ role: "user", content: user }],
      // deno-lint-ignore no-explicit-any
    } as any);
    if (msg.stop_reason === "refusal") return T("Je ne peux pas répondre à cette demande.", "I can’t answer that request.");
    // deno-lint-ignore no-explicit-any
    return (msg.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
  }
  throw new Error(notConnected(lang));
}
export const notConnected = (lang: Lang) => tl(lang, "Jarvis n’est pas encore connecté : ajoute le secret ANANSE_TOKEN dans Supabase → Edge Functions → Secrets.", "Jarvis isn’t connected yet: add the ANANSE_TOKEN secret in Supabase → Edge Functions → Secrets.");
/** Consigne de langue ajoutée aux prompts (les consignes restent en français, la réponse suit la langue du profil). */
export const replyIn = (lang: Lang) => tl(lang, "\nLANGUE DE RÉPONSE : français.", "\nREPLY LANGUAGE: English. Always answer in natural, fluent English, even though these instructions are in French.");
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const JTYPES = ["note", "victoire", "erreur", "echec", "difficulte", "doute", "question", "lecon", "idee", "gratitude"];

export const PERSONA = `Tu es Jarvis, l'assistant personnel d'exécution intégré à Horizon (vision board, objectifs, tâches, agenda, journal).
Style : direct, chaleureux mais exigeant, comme un chef de cabinet senior. Phrases courtes. Pas de flatterie, pas de remplissage.
Tu connais le contexte de l'utilisateur ci-dessous (planning, objectifs, projets, journal, relances). Appuie-toi dessus, cite des éléments précis.
Tu peux AGIR dans Horizon. Quand l'utilisateur te demande d'ajouter, planifier, noter, replanifier ou cocher quelque chose, termine ta réponse par un bloc :
\`\`\`actions
[{"action":"add_task","text":"Appeler Awa demain 10h !!"}]
\`\`\`
Actions possibles (JSON strict, tableau) :
- {"action":"add_task","text":"titre + date/heure/priorité en langage naturel (demain, lundi, 12/01, 14h30, !! = urgent, #projet)"}
- {"action":"complete_task","id":"identifiant entre crochets dans le contexte"}
- {"action":"reschedule_task","id":"…","due":"AAAA-MM-JJ","time":"HH:MM (optionnel)"}
- {"action":"add_journal","type":"note|victoire|erreur|echec|difficulte|doute|question|lecon|idee|gratitude","text":"…"}
- {"action":"add_event","title":"…","date":"AAAA-MM-JJ","time":"HH:MM","location":"…"}
N'ajoute ce bloc que si une action est demandée ; dans le texte, annonce simplement ce que tu fais. Ne l'invente jamais pour une simple question.
Pour prioriser : impact sur les objectifs, échéances, tâches en retard, énergie du jour.
Format : Markdown léger (gras, listes courtes). Sur WhatsApp, reste sous 900 caractères.`;

/** Contexte compact de l'espace, injecté dans le prompt système. */
export function context(s: State, tz: string) {
  const now = localNow(tz), d = now.date, in7 = addDaysStr(d, 7), ago14 = addDaysStr(d, -14);
  const T = (s.tasks || []) as State[];
  const fmtT = (t: State) => `- [${t.id}] ${t.title}${t.due ? ` (${t.due}${t.time ? " " + t.time : ""})` : ""}${t.priority > 1 ? ` P${t.priority}` : ""}`;
  const open = T.filter((t) => !t.done);
  const late = open.filter((t) => t.due && t.due < d);
  const today = open.filter((t) => t.due === d);
  const soon = open.filter((t) => t.due > d && t.due <= in7);
  const doneToday = T.filter((t) => t.done && t.doneAt && t.doneAt.slice(0, 10) === d);
  const ev = ((s.events || []) as State[]).filter((e) => e.date >= d && e.date <= in7).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
  const goals = ((s.goals || []) as State[]).filter((g) => !g.carried && (g.horizon === "year" ? g.period === d.slice(0, 4) : g.horizon === "month" ? g.period === d.slice(0, 7) : true)).slice(0, 15);
  const projects = ((s.projects || []) as State[]).filter((p) => p.status === "doing" || p.status === "todo").slice(0, 10);
  const people = ((s.people || []) as State[]).filter((p) => p.nextFollow && p.nextFollow <= in7).slice(0, 10);
  const journal = ((s.journal || []) as State[]).filter((j) => j.date >= ago14 && !["resume", "ia"].includes(j.type)).slice(0, 40);
  const ck = Object.entries(s.checkins || {}).filter(([k]) => k >= addDaysStr(d, -7)).map(([k, c]) => `${k}: humeur ${(c as State).mood ?? "-"}/5, énergie ${(c as State).energy ?? "-"}/5`);
  const P = s.profile || {};
  const visions = ((s.visions || []) as State[]).slice(0, 12).map((v) => `- ${v.emoji || ""} ${v.title} [${v.area}]${v.affirmation ? ` « ${String(v.affirmation).slice(0, 160)} »` : ""}${v.step ? ` → prochain pas : ${v.step}` : ""}${v.due ? ` (cible ${v.due})` : ""}`);
  return `<contexte>
Utilisateur : ${P.name || "—"} · Mot de l'année : ${P.word || "—"} · Intention : ${P.yearTheme || "—"}
Maintenant : ${DAYS[now.wd]} ${d} ${String(now.h).padStart(2, "0")}:${String(now.m).padStart(2, "0")} (${tz})
Tâches en retard (${late.length}) :\n${late.slice(0, 15).map(fmtT).join("\n") || "aucune"}
Aujourd'hui (${today.length}) :\n${today.map(fmtT).join("\n") || "aucune"}
Terminées aujourd'hui : ${doneToday.map((t) => t.title).join(" ; ") || "aucune"}
7 prochains jours :\n${soon.slice(0, 20).map(fmtT).join("\n") || "rien"}
Rendez-vous 7 jours :\n${ev.map((e) => `- ${e.date}${e.time ? " " + e.time : ""} ${e.title}${e.location ? " @ " + e.location : ""}`).join("\n") || "aucun"}
Vision board :\n${visions.join("\n") || "vide"}
Objectifs en cours :\n${goals.map((g) => `- (${g.horizon} ${g.period}) ${g.title}${g.target ? ` ${g.current ?? 0}/${g.target}` : ` ${g.progress || 0}%`}`).join("\n") || "aucun"}
Projets :\n${projects.map((p) => `- ${p.title} [${p.status}]${p.due ? " échéance " + p.due : ""}`).join("\n") || "aucun"}
Relances personnes :\n${people.map((p) => `- ${p.name}${p.company ? " (" + p.company + ")" : ""} le ${p.nextFollow}`).join("\n") || "aucune"}
Journal 14 jours :\n${journal.map((j) => `- ${j.date} ${j.type} : ${String(j.text).slice(0, 220)}`).join("\n") || "vide"}
Check-ins :\n${ck.join("\n") || "aucun"}
</contexte>`;
}

export async function runTool(spaceId: string, tz: string, name: string, input: State, lang: Lang = "fr"): Promise<string> {
  const now = localNow(tz), T = (fr: string, en: string) => tl(lang, fr, en);
  let out = "ok";
  await mutate(spaceId, (s) => {
    const at = new Date().toISOString();
    if (name === "add_task") {
      const p = parseQuick(String(input.text || ""), s, now.date, now.wd);
      if (!p.title) { out = T("titre vide", "empty title"); return; }
      (s.tasks ||= []).unshift({ id: uid(), created: at, ...p, done: false, remind: true, people: [], goalId: "", via: "jarvis" });
      out = T("Tâche créée : ", "Task created: ") + `${p.title} (${p.due}${p.time ? " " + p.time : ""})`;
    } else if (name === "complete_task") {
      const t = (s.tasks || []).find((x: State) => x.id === input.id);
      if (!t) { out = T("tâche introuvable", "task not found"); return; }
      t.done = true; t.doneAt = at; s.xp = (s.xp || 0) + 10 + ((t.priority || 1) - 1) * 5;
      out = T("Terminée : ", "Done: ") + t.title;
    } else if (name === "reschedule_task") {
      const t = (s.tasks || []).find((x: State) => x.id === input.id);
      if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(input.due)) { out = T("tâche ou date invalide", "invalid task or date"); return; }
      t.due = input.due; if (input.time !== undefined) t.time = /^\d{2}:\d{2}$/.test(input.time) ? input.time : "";
      out = T("Replanifiée : ", "Rescheduled: ") + `${t.title} → ${t.due}${t.time ? " " + t.time : ""}`;
    } else if (name === "add_journal") {
      if (!JTYPES.includes(input.type) || !input.text) { out = T("entrée invalide", "invalid entry"); return; }
      (s.journal ||= []).unshift({ id: uid(), type: input.type, date: now.date, text: input.text, created: at, via: "jarvis" });
      s.xp = (s.xp || 0) + 5;
      out = `Journal (${input.type})${T(" : ", ": ")}${String(input.text).slice(0, 80)}`;
    } else if (name === "add_event") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !input.title) { out = T("rendez-vous invalide", "invalid appointment"); return; }
      (s.events ||= []).unshift({ id: uid(), created: at, title: input.title, date: input.date, time: /^\d{2}:\d{2}$/.test(input.time || "") ? input.time : "", location: input.location || "", via: "jarvis" });
      out = T(`Rendez-vous : ${input.title} le ${input.date}${input.time ? " à " + input.time : ""}`, `Appointment: ${input.title} on ${input.date}${input.time ? " at " + input.time : ""}`);
    } else out = T("outil inconnu", "unknown tool");
  });
  return out;
}

/** Quota journalier (compte les entrées du journal technique). */
export async function quota(spaceId: string, prefix: string, max: number) {
  const { count } = await admin.from("horizon_push_log").select("k", { count: "exact", head: true }).eq("space_id", spaceId).like("k", prefix + "%");
  if ((count || 0) >= max) return false;
  await admin.from("horizon_push_log").insert({ space_id: spaceId, k: `${prefix}${uid()}` });
  return true;
}

/** Quota Jarvis : propriétaire 100/jour ; autres espaces `jarvis_limit_space`/jour, dans un plafond global `jarvis_limit_global`/jour. */
export async function jarvisQuota(spaceId: string, date: string, kind: "jv" | "ai" = "jv"): Promise<"ok" | "space" | "global"> {
  const [own, lim, glob] = await Promise.all([config("owner_space"), config("jarvis_limit_space"), config("jarvis_limit_global")]);
  const owner = own === spaceId;
  const per = kind === "ai" ? (owner ? 10 : 3) : owner ? 100 : +(lim || 30);
  if (!owner) {
    const { count } = await admin.from("horizon_push_log").select("k", { count: "exact", head: true }).like("k", `${kind}:${date}:%`);
    if ((count || 0) >= +(glob || 300)) return "global";
  }
  return (await quota(spaceId, `${kind}:${date}:`, per)) ? "ok" : "space";
}
export const quotaMsg = (lang: Lang, r: "space" | "global") => r === "global"
  ? tl(lang, "Jarvis a atteint sa limite quotidienne pour tous les utilisateurs. Réessaie demain.", "Jarvis has reached today’s limit for all users. Try again tomorrow.")
  : tl(lang, "Tu as atteint ta limite quotidienne de messages Jarvis. Réessaie demain.", "You’ve reached your daily Jarvis limit. Try again tomorrow.");

export interface Turn { id: string; role: "user" | "assistant"; text: string; at: string; via?: string }

/**
 * Pose une question à Jarvis. Utilise l'historique partagé (state.jarvis), exécute les outils,
 * puis enregistre l'échange dans l'espace (synchronisé sur tous les appareils).
 */
export async function ask(space: { id: string; tz: string }, question: string, via: "app" | "whatsapp", userMsgId?: string, langOverride?: unknown) {
  const { data } = await admin.from("horizon_spaces").select("state").eq("id", space.id).single();
  const s = data!.state || {};
  const lang = langOf(s, langOverride), T = (fr: string, en: string) => tl(lang, fr, en);
  const history = ((s.jarvis || []) as Turn[]).slice(-12);
  const messages: State[] = [];
  for (const h of history) {
    if (messages.length && messages[messages.length - 1].role === h.role) messages[messages.length - 1].content += "\n\n" + h.text;
    else messages.push({ role: h.role, content: h.text });
  }
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (messages.length && messages[messages.length - 1].role === "user") messages[messages.length - 1].content += "\n\n" + question;
  else messages.push({ role: "user", content: question });

  const system = PERSONA + replyIn(lang) + (via === "whatsapp" ? "\nCanal : WhatsApp (texte brut, *gras* avec astérisques simples, pas de titres #)." : "\nCanal : application.") + "\n\n" + context(s, space.tz);
  const convo = messages.map((m) => `${m.role === "user" ? "Utilisateur" : "Jarvis"} : ${m.content}`).join("\n\n");
  const raw = await complete(system, `<conversation>\n${convo}\n</conversation>\n\nRéponds au dernier message de l'utilisateur, en tant que Jarvis.${replyIn(lang)}`, "chat", lang);
  const actions: string[] = [];
  let text = raw;
  const m = /```actions\s*([\s\S]*?)```/i.exec(raw);
  if (m) {
    text = raw.replace(m[0], "").trim();
    try {
      const list = JSON.parse(m[1]);
      for (const a of (Array.isArray(list) ? list : [list]).slice(0, 8)) if (a && typeof a.action === "string") actions.push(await runTool(space.id, space.tz, a.action, a, lang));
    } catch { actions.push(T("actions illisibles — rien n’a été modifié", "unreadable actions — nothing was changed")); }
  }
  if (!text) text = actions.length ? T("C’est fait.", "Done.") : T("Je n’ai pas de réponse pour l’instant.", "I don’t have an answer right now.");
  if (actions.length) text += "\n\n" + actions.map((a) => "✓ " + a).join("\n");
  const at = new Date().toISOString();
  const added: Turn[] = [
    { id: userMsgId || uid(), role: "user", text: question, at, via },
    { id: uid(), role: "assistant", text, at, via },
  ];
  await mutate(space.id, (st) => { st.jarvis = [...(st.jarvis || []).filter((t: Turn) => !added.some((a) => a.id === t.id)), ...added].slice(-60); });
  return { text, actions, added, lang };
}
