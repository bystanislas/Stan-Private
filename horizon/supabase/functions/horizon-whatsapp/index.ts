// Bot WhatsApp (WhatsApp Business Cloud API) : pilote Horizon par message.
// GET = vérification du webhook Meta ; POST = messages entrants.
import { admin, localNow, parseQuick, dailySummary, mutate, waSend, uid, type State } from "./shared.ts";
import { ask, engine, quota } from "./jarvis.ts";

const HELP = `*Horizon — commandes*
• ajoute <tâche>  ex : ajoute Appeler Awa demain 10h !!
• tâches  → la liste du jour (numérotée)
• fait <n°>  → coche la tâche n°
• note / victoire / erreur / échec / difficulté / doute / question / leçon / idée <texte>
• résumé  → le bilan du jour
• jarvis <question>  → ton assistant IA (ou écris simplement ta question)
• aide`;

const JT: Record<string, string> = { note: "note", victoire: "victoire", erreur: "erreur", "échec": "echec", echec: "echec", "difficulté": "difficulte", difficulte: "difficulte", doute: "doute", question: "question", "leçon": "lecon", lecon: "lecon", "idée": "idee", idee: "idee", gratitude: "gratitude" };

async function verifySignature(req: Request, raw: string) {
  const secret = Deno.env.get("WA_APP_SECRET");
  if (!secret) return true;
  const sig = req.headers.get("x-hub-signature-256") || "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  return sig === "sha256=" + [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const todayList = (s: State, today: string) =>
  (s.tasks || []).filter((t: State) => !t.done && t.due && t.due <= today)
    .sort((a: State, b: State) => (a.due + (a.time || "99")).localeCompare(b.due + (b.time || "99")) || b.priority - a.priority);

async function handle(from: string, text: string) {
  const { data: link } = await admin.from("horizon_wa_links").select("space_id").eq("phone", from).maybeSingle();
  if (!link) return waSend(from, "Ce numéro n’est pas encore lié à Horizon.\nOuvre l’app → Réglages → Synchronisation, renseigne ce numéro WhatsApp puis Enregistrer.");
  const { data: sp } = await admin.from("horizon_spaces").select("tz").eq("id", link.space_id).single();
  const space = { id: link.space_id as string, tz: sp!.tz as string };
  const now = localNow(sp!.tz);
  const msg = text.trim();
  const [first, ...rest] = msg.split(/\s+/);
  const cmd = first.toLowerCase().replace(/[:,.]$/, "");
  const arg = rest.join(" ").trim();

  if (["aide", "help", "menu", "?"].includes(cmd)) return waSend(from, HELP);

  if (["ajoute", "ajouter", "tâche", "tache", "+"].includes(cmd) && arg) {
    let created: State;
    await mutate(link.space_id, (s) => {
      const p = parseQuick(arg, s, now.date, now.wd);
      created = { id: uid(), created: new Date().toISOString(), ...p, done: false, remind: true, people: [], goalId: "" };
      (s.tasks ||= []).unshift(created);
    });
    return waSend(from, `✅ Ajoutée : *${created!.title}*\n📅 ${created!.due}${created!.time ? " à " + created!.time : ""}${created!.priority > 1 ? " · priorité " + (created!.priority === 3 ? "critique" : "haute") : ""}`);
  }

  if (["tâches", "taches", "liste", "aujourd'hui", "aujourdhui", "today"].includes(cmd)) {
    const { data } = await admin.from("horizon_spaces").select("state").eq("id", link.space_id).single();
    const list = todayList(data!.state, now.date);
    if (!list.length) return waSend(from, "Aucune tâche ouverte pour aujourd’hui. 🎯");
    return waSend(from, "*Aujourd’hui*\n" + list.slice(0, 15).map((t: State, i: number) => `${i + 1}. ${t.title}${t.time ? " (" + t.time + ")" : ""}${t.due < now.date ? " ⚠️" : ""}`).join("\n") + "\n\nRéponds « fait 2 » pour cocher.");
  }

  if (["fait", "done", "ok"].includes(cmd) && /^\d+$/.test(arg)) {
    let title = "";
    await mutate(link.space_id, (s) => {
      const t = todayList(s, now.date)[+arg - 1];
      if (!t) return;
      t.done = true; t.doneAt = new Date().toISOString(); title = t.title;
      s.xp = (s.xp || 0) + 10 + (t.priority - 1) * 5;
      if (t.recur && t.recur !== "none" && !t.spawned) {
        t.spawned = true;
        const [y, m, d] = (t.due || now.date).split("-").map(Number);
        const nx = t.recur === "daily" ? new Date(Date.UTC(y, m - 1, d + 1)) : t.recur === "weekly" ? new Date(Date.UTC(y, m - 1, d + 7)) : new Date(Date.UTC(y, m, d));
        s.tasks.unshift({ ...t, id: uid(), done: false, doneAt: null, spawned: false, due: nx.toISOString().slice(0, 10) });
      }
    });
    return waSend(from, title ? `🎉 Bravo ! *${title}* terminée.` : "Numéro introuvable. Envoie « tâches » pour la liste.");
  }

  if (JT[cmd] && arg) {
    await mutate(link.space_id, (s) => {
      (s.journal ||= []).unshift({ id: uid(), type: JT[cmd], date: now.date, text: arg, created: new Date().toISOString(), via: "whatsapp" });
      s.xp = (s.xp || 0) + 5;
    });
    return waSend(from, `📝 ${cmd.charAt(0).toUpperCase() + cmd.slice(1)} enregistrée dans ton journal.`);
  }

  if (["résumé", "resume", "bilan", "rapport"].includes(cmd)) {
    const { data } = await admin.from("horizon_spaces").select("state").eq("id", link.space_id).single();
    return waSend(from, dailySummary(data!.state, now.date));
  }

  // Tout le reste (ou « jarvis … ») part à Jarvis, qui peut répondre et agir.
  const question = ["jarvis", "j"].includes(cmd) ? arg : msg;
  if (!question || !engine()) return waSend(from, "Je n’ai pas compris. 🤔\n\n" + HELP);
  if (!(await quota(space.id, `jv:${now.date}:`, 100))) return waSend(from, "Limite de 100 messages Jarvis aujourd’hui atteinte.");
  try {
    const r = await ask(space, question, "whatsapp");
    return waSend(from, r.text.replace(/\*\*/g, "*").replace(/^#+\s*/gm, ""));
  } catch (e) {
    console.error("jarvis wa", String(e));
    return waSend(from, "Jarvis est momentanément indisponible. Réessaie dans un instant.\n\n" + HELP);
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === Deno.env.get("WA_VERIFY_TOKEN");
    return ok ? new Response(url.searchParams.get("hub.challenge")) : new Response("forbidden", { status: 403 });
  }
  const raw = await req.text();
  if (!(await verifySignature(req, raw))) return new Response("bad signature", { status: 401 });
  // Réponse 200 immédiate (Meta renvoie le message si le webhook tarde) ; traitement en arrière-plan.
  const work = (async () => {
    try {
      const body = JSON.parse(raw);
      for (const entry of body.entry || []) for (const ch of entry.changes || []) for (const m of ch.value?.messages || []) {
        if (m.type === "text") await handle(m.from, m.text.body);
        else await waSend(m.from, "Envoie un message texte (les notes vocales WhatsApp ne sont pas encore prises en charge).\n\n" + HELP);
      }
    } catch (e) { console.error("wa", String(e)); }
  })();
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(work); else await work;
  return new Response("ok");
});
