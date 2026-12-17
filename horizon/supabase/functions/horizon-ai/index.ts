// Jarvis (moteur ANANSE / APEX IA) : conversation (mode "chat") et analyse du journal (mode "analyze").
// Authentification par clé de synchronisation. Quotas : 100 messages et 10 analyses par jour et par espace.
import { cors, json, spaceByKey, localNow, addDaysStr, type State } from "./shared.ts";
import { ask, complete, engine, quota } from "./jarvis.ts";

const SYSTEM = `Tu es Jarvis, coach exécutif senior et bienveillant mais exigeant. Tu analyses le journal de bord personnel d'un entrepreneur (victoires, erreurs, échecs, difficultés, doutes, questions, leçons, idées), ses objectifs, ses tâches et ses check-ins d'humeur/énergie.
Réponds en français, en Markdown sobre (titres ##, listes), sans flatterie ni généralités. Appuie chaque constat sur des éléments précis du journal (cite brièvement). Si les données sont maigres, dis-le et donne quand même 3 actions utiles.
Structure obligatoire :
## Synthèse (3 phrases max)
## Erreurs et échecs récurrents (schémas, causes probables)
## Doutes et questions en suspens (et comment les trancher)
## Forces et victoires à capitaliser
## Énergie et humeur (corrélations observées)
## Alignement avec les objectifs (écarts)
## 5 recommandations concrètes pour les 7 prochains jours (verbe d'action, mesurable)
## Question à te poser cette semaine`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const { key, days = 30, mode = "analyze", message, id } = await req.json().catch(() => ({}));
  const sp = await spaceByKey(key);
  if (!sp) return json({ error: "Clé de synchronisation invalide ou espace introuvable." }, 401);
  if (!engine()) return json({ error: "Jarvis n’est pas encore connecté : ajoute le secret ANANSE_TOKEN dans Supabase → Edge Functions → Secrets." }, 503);
  const now = localNow(sp.tz);

  if (mode === "chat") {
    const q = String(message || "").trim().slice(0, 4000);
    if (!q) return json({ error: "Message vide." }, 400);
    if (!(await quota(sp.id, `jv:${now.date}:`, 100))) return json({ error: "Limite de 100 messages par jour atteinte." }, 429);
    try { return json(await ask(sp, q, "app", typeof id === "string" ? id.slice(0, 40) : undefined)); }
    catch (e) { console.error("jarvis", String(e)); return json({ error: String((e as Error).message || e) }, 502); }
  }

  if (!(await quota(sp.id, `ai:${now.date}:`, 10))) return json({ error: "Limite de 10 analyses par jour atteinte. Réessaie demain." }, 429);

  const s: State = sp.state || {};
  const from = addDaysStr(now.date, -Math.min(180, Math.max(7, +days)));
  const journal = (s.journal || []).filter((j: State) => j.date >= from && j.type !== "resume")
    .map((j: State) => `[${j.date}] ${j.type.toUpperCase()} : ${j.text}`).join("\n");
  const goals = (s.goals || []).filter((g: State) => !g.carried)
    .map((g: State) => `- (${g.horizon} ${g.period}) ${g.title}${g.target ? ` — ${g.current ?? 0}/${g.target}` : g.progress ? ` — ${g.progress} %` : ""}`).join("\n");
  const tasks = s.tasks || [];
  const doneN = tasks.filter((t: State) => t.done && t.doneAt && t.doneAt.slice(0, 10) >= from).length;
  const late = tasks.filter((t: State) => !t.done && t.due && t.due < now.date).map((t: State) => `- ${t.title} (prévue ${t.due})`).slice(0, 25).join("\n");
  const checkins = Object.entries(s.checkins || {}).filter(([d]) => d >= from).map(([d, c]) => `${d}: humeur ${(c as State).mood ?? "-"}/5, énergie ${(c as State).energy ?? "-"}/5`).join("\n");

  const prompt = `Période analysée : ${from} → ${now.date}.
Mot de l'année : ${s.profile?.word || "—"} · Intention : ${s.profile?.yearTheme || "—"}

<journal>
${journal || "(vide)"}
</journal>

<objectifs>
${goals || "(aucun)"}
</objectifs>

<execution>
Tâches terminées sur la période : ${doneN}
Tâches en retard :
${late || "(aucune)"}
</execution>

<checkins>
${checkins || "(aucun)"}
</checkins>`;

  try {
    const text = await complete(SYSTEM, prompt, "deep");
    return json({ text, from, to: now.date });
  } catch (e) {
    console.error("ai", String(e));
    return json({ error: String((e as Error).message || e) }, 502);
  }
});
