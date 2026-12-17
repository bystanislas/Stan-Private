// Analyse IA du journal : erreurs récurrentes, doutes, schémas, recommandations.
// Authentification par clé de synchronisation (aucune donnée sans clé valide). Limite : 10 analyses / jour / espace.
import Anthropic from "npm:@anthropic-ai/sdk@1.22.0";
import { cors, json, spaceByKey, localNow, once, addDaysStr, type State } from "./shared.ts";

const SYSTEM = `Tu es un coach exécutif senior et bienveillant mais exigeant. Tu analyses le journal de bord personnel d'un entrepreneur (victoires, erreurs, échecs, difficultés, doutes, questions, leçons, idées), ses objectifs, ses tâches et ses check-ins d'humeur/énergie.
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
  const { key, days = 30 } = await req.json().catch(() => ({}));
  const sp = await spaceByKey(key);
  if (!sp) return json({ error: "Clé de synchronisation invalide ou espace introuvable." }, 401);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "Analyse IA non configurée : ajoute le secret ANTHROPIC_API_KEY dans Supabase → Edge Functions → Secrets." }, 503);

  const now = localNow(sp.tz);
  let allowed = false;
  for (let i = 1; i <= 10 && !allowed; i++) allowed = await once(sp.id, `ai:${now.date}:${i}`);
  if (!allowed) return json({ error: "Limite de 10 analyses par jour atteinte. Réessaie demain." }, 429);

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
    const client = new Anthropic();
    const msg = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
      // deno-lint-ignore no-explicit-any
    } as any);
    if (msg.stop_reason === "refusal") return json({ error: "L’analyse a été refusée par le modèle. Reformule ou réduis la période." }, 422);
    // deno-lint-ignore no-explicit-any
    const text = (msg.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    return json({ text, from, to: now.date });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "Clé ANTHROPIC_API_KEY invalide." }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "Service IA saturé, réessaie dans une minute." }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: `Erreur API IA (${e.status}).` }, 502);
    console.error("ai", String(e));
    return json({ error: "Erreur interne." }, 500);
  }
});
