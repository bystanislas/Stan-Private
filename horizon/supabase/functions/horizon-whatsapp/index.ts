// Bot WhatsApp (WhatsApp Business Cloud API) : pilote Horizon par message, en français ou en anglais (profile.lang).
// GET = vérification du webhook Meta ; POST = messages entrants.
import { admin, config, env, localNow, parseQuick, dailySummary, mutate, waSend, uid, langOf, tl, shortDate, type State } from "./shared.ts";
import { ask, engine, jarvisQuota, quotaMsg } from "./jarvis.ts";

const HELP = {
  fr: `*Horizon — commandes*
• ajoute <tâche>  ex : ajoute Appeler Awa demain 10h !!
• tâches  → la liste du jour (numérotée)
• fait <n°>  → coche la tâche n°
• note / victoire / erreur / échec / difficulté / doute / question / leçon / idée <texte>
• résumé  → le bilan du jour
• grâce <texte>  → « Seigneur, je te rends grâce pour… » (Merveilles de Dieu)
• jarvis <question>  → ton assistant IA (ou écris simplement ta question)
• connexion  → lien pour ouvrir ton espace sur un autre appareil
• english  → passer en anglais
• aide`,
  en: `*Horizon — commands*
• add <task>  e.g. add Call Awa tomorrow 10am !!
• tasks  → today's list (numbered)
• done <#>  → check off task #
• note / win / mistake / failure / difficulty / doubt / question / lesson / idea <text>
• summary  → today's recap
• thanks <text>  → “Lord, I thank you for…” (God’s wonders)
• jarvis <question>  → your AI assistant (or just type your question)
• login  → link to open your space on another device
• français  → switch to French
• help`,
};

// Types de journal acceptés (FR et EN) → identifiant interne.
const JT: Record<string, string> = {
  note: "note", victoire: "victoire", erreur: "erreur", "échec": "echec", echec: "echec", "difficulté": "difficulte", difficulte: "difficulte", doute: "doute", question: "question", "leçon": "lecon", lecon: "lecon", "idée": "idee", idee: "idee", gratitude: "gratitude",
  win: "victoire", mistake: "erreur", error: "erreur", failure: "echec", fail: "echec", difficulty: "difficulte", doubt: "doute", lesson: "lecon", idea: "idee",
};
const JT_LABEL: Record<string, [string, string]> = { note: ["Note", "Note"], victoire: ["Victoire", "Win"], erreur: ["Erreur", "Mistake"], echec: ["Échec", "Failure"], difficulte: ["Difficulté", "Difficulty"], doute: ["Doute", "Doubt"], question: ["Question", "Question"], lecon: ["Leçon", "Lesson"], idee: ["Idée", "Idea"], gratitude: ["Gratitude", "Gratitude"] };

async function verifySignature(req: Request, raw: string) {
  const secret = env("WA_APP_SECRET");
  if (!secret) return true;
  const sig = req.headers.get("x-hub-signature-256") || "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  return sig === "sha256=" + [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const todayList = (s: State, today: string) =>
  (s.tasks || []).filter((t: State) => !t.done && t.due && t.due <= today)
    .sort((a: State, b: State) => (a.due + (a.time || "99")).localeCompare(b.due + (b.time || "99")) || b.priority - a.priority);

/** Liaison sécurisée : le code à 6 chiffres affiché dans l'app, envoyé depuis ce WhatsApp, prouve la possession du numéro. */
async function tryLinkCode(from: string, text: string) {
  const m = /^(?:lier|relier|link|code)?\s*(\d{6})$/i.exec(text.trim());
  if (!m) return false;
  const { data: c } = await admin.from("horizon_wa_codes").select("space_id,expires_at,skey").eq("code", m[1]).maybeSingle();
  if (!c || new Date(c.expires_at) < new Date()) {
    await waSend(from, "Code invalide ou expiré. Génère un nouveau code dans l’app (Réglages → Bot WhatsApp).\nInvalid or expired code. Generate a new one in the app (Settings → WhatsApp bot).");
    return true;
  }
  await admin.from("horizon_wa_codes").delete().eq("code", m[1]);
  await admin.from("horizon_wa_links").delete().eq("space_id", c.space_id);
  await admin.from("horizon_wa_links").upsert({ phone: from, space_id: c.space_id, skey: c.skey }, { onConflict: "phone" });
  const s = await mutate(c.space_id, (st) => { (st.profile ||= {}).whatsapp = "+" + from; });
  const lang = langOf(s);
  await waSend(from, tl(lang, "✅ WhatsApp relié à ton espace Horizon.\n\n", "✅ WhatsApp linked to your Horizon space.\n\n") + HELP[lang]);
  return true;
}

async function handle(from: string, text: string) {
  if (await tryLinkCode(from, text)) return;
  const { data: link } = await admin.from("horizon_wa_links").select("space_id,skey").eq("phone", from).maybeSingle();
  if (!link) {
    return waSend(from, "Ce numéro n’est pas encore relié à Horizon.\nDans l’app : Réglages → Bot WhatsApp → « Relier mon WhatsApp », puis envoie ici le code à 6 chiffres affiché.\n\n" +
      "This number isn’t linked to Horizon yet.\nIn the app: Settings → WhatsApp bot → “Link my WhatsApp”, then send the 6-digit code here.");
  }
  const { data: sp } = await admin.from("horizon_spaces").select("tz,state").eq("id", link.space_id).single();
  const space = { id: link.space_id as string, tz: sp!.tz as string };
  const now = localNow(sp!.tz);
  let lang = langOf(sp!.state);
  const T = (fr: string, en: string) => tl(lang, fr, en);
  const msg = text.trim();
  const [first, ...rest] = msg.split(/\s+/);
  const cmd = first.toLowerCase().replace(/[:,.!]$/, "");
  const arg = rest.join(" ").trim();

  // Changement de langue (synchronisé avec l'app)
  if (["english", "anglais", "français", "francais", "french"].includes(cmd) && !arg) {
    lang = ["english", "anglais"].includes(cmd) ? "en" : "fr";
    await mutate(link.space_id, (s) => { (s.profile ||= {}).lang = lang; });
    return waSend(from, T("✅ Langue : français.", "✅ Language: English.") + "\n\n" + HELP[lang]);
  }

  if (["aide", "help", "menu", "?"].includes(cmd)) return waSend(from, HELP[lang]);

  // Connexion par WhatsApp : lien à usage unique (10 min) pour ouvrir son espace sur un autre appareil.
  if (["connexion", "connecter", "login", "connect", "lien", "link"].includes(cmd) && !arg) {
    if (!link.skey) return waSend(from, T("Pour activer la connexion par WhatsApp, relie ton WhatsApp une fois de plus : app → Réglages → « Relier mon WhatsApp », puis envoie le code ici.", "To turn on WhatsApp login, link your WhatsApp once more: app → Settings → “Link my WhatsApp”, then send the code here."));
    const b = crypto.getRandomValues(new Uint8Array(24));
    const token = [...b].map((x) => "abcdefghijkmnpqrstuvwxyz23456789"[x % 32]).join("");
    await admin.from("horizon_login_tokens").insert({ token, skey: link.skey });
    const url = `${(await config("app_url")) || "https://horizon-vision-board.vercel.app/"}#/settings?login=${token}`;
    return waSend(from, T(`🔐 Ton lien de connexion Horizon (valable 10 min, une seule fois) :\n${url}\n\nNe le transfère à personne : il ouvre ton espace.`, `🔐 Your Horizon login link (valid 10 min, single use):\n${url}\n\nDon’t forward it: it opens your space.`));
  }

  if (["ajoute", "ajouter", "tâche", "tache", "+", "add", "task", "todo"].includes(cmd) && arg) {
    let created: State;
    await mutate(link.space_id, (s) => {
      const p = parseQuick(arg, s, now.date, now.wd);
      created = { id: uid(), created: new Date().toISOString(), ...p, done: false, remind: true, people: [], goalId: "", via: "whatsapp" };
      (s.tasks ||= []).unshift(created);
    });
    const c = created!;
    return waSend(from, `✅ ${T("Ajoutée", "Added")} : *${c.title}*\n📅 ${shortDate(lang, c.due)}${c.time ? T(" à ", " at ") + c.time : ""}${c.priority > 1 ? T(" · priorité ", " · priority ") + (c.priority === 3 ? T("critique", "critical") : T("haute", "high")) : ""}`);
  }

  if (["tâches", "taches", "liste", "aujourd'hui", "aujourdhui", "today", "tasks", "list"].includes(cmd)) {
    const { data } = await admin.from("horizon_spaces").select("state").eq("id", link.space_id).single();
    const list = todayList(data!.state, now.date);
    if (!list.length) return waSend(from, T("Aucune tâche ouverte pour aujourd’hui. 🎯", "No open tasks for today. 🎯"));
    return waSend(from, T("*Aujourd’hui*\n", "*Today*\n") + list.slice(0, 15).map((t: State, i: number) => `${i + 1}. ${t.title}${t.time ? " (" + t.time + ")" : ""}${t.due < now.date ? " ⚠️" : ""}`).join("\n") + T("\n\nRéponds « fait 2 » pour cocher.", "\n\nReply “done 2” to check one off."));
  }

  if (["fait", "done", "ok", "fini", "check"].includes(cmd) && /^\d+$/.test(arg)) {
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
    return waSend(from, title ? T(`🎉 Bravo ! *${title}* terminée.`, `🎉 Well done! *${title}* completed.`) : T("Numéro introuvable. Envoie « tâches » pour la liste.", "Number not found. Send “tasks” for the list."));
  }

  if (JT[cmd] && arg) {
    const type = JT[cmd];
    await mutate(link.space_id, (s) => {
      (s.journal ||= []).unshift({ id: uid(), type, date: now.date, text: arg, created: new Date().toISOString(), via: "whatsapp" });
      s.xp = (s.xp || 0) + 5;
    });
    return waSend(from, `📝 ${JT_LABEL[type][lang === "en" ? 1 : 0]} ${T("enregistrée dans ton journal.", "saved to your journal.")}`);
  }

  // Merveilles de Dieu : « grâce … » → carnet d'action de grâce du mois
  if (["grâce", "grace", "grâces", "graces", "merveille", "thanks", "praise"].includes(cmd) && arg) {
    const text = arg.replace(/^\s*(seigneur|lord)[\s,]*(je te rends gr[aâ]ce|i thank you|thank you)\s*(pour|for)?\s*[:,….]*\s*/i, "").trim() || arg;
    let n = 0;
    await mutate(link.space_id, (s) => {
      (s.graces ||= []).unshift({ id: uid(), date: now.date, text, created: new Date().toISOString(), via: "whatsapp" });
      n = s.graces.filter((g: State) => g.date?.slice(0, 7) === now.date.slice(0, 7)).length;
      s.xp = (s.xp || 0) + 5;
    });
    return waSend(from, T(`🙏 Gloire à Dieu ! « Seigneur, je te rends grâce pour ${text} »\n${n} merveille(s) notée(s) ce mois-ci.`, `🙏 Glory to God! “Lord, I thank you for ${text}”\n${n} wonder(s) written this month.`));
  }

  if (["résumé", "resume", "bilan", "rapport", "summary", "recap", "report"].includes(cmd)) {
    const { data } = await admin.from("horizon_spaces").select("state").eq("id", link.space_id).single();
    return waSend(from, dailySummary(data!.state, now.date));
  }

  // Tout le reste (ou « jarvis … ») part à Jarvis, qui peut répondre et agir.
  const question = ["jarvis", "j"].includes(cmd) ? arg : msg;
  if (!question || !engine()) return waSend(from, T("Je n’ai pas compris. 🤔\n\n", "I didn’t get that. 🤔\n\n") + HELP[lang]);
  const qr = await jarvisQuota(space.id, now.date);
  if (qr !== "ok") return waSend(from, quotaMsg(lang, qr));
  try {
    const r = await ask(space, question, "whatsapp");
    return waSend(from, r.text.replace(/\*\*/g, "*").replace(/^#+\s*/gm, ""));
  } catch (e) {
    console.error("jarvis wa", String(e));
    return waSend(from, T("Jarvis est momentanément indisponible. Réessaie dans un instant.\n\n", "Jarvis is temporarily unavailable. Try again in a moment.\n\n") + HELP[lang]);
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === env("WA_VERIFY_TOKEN");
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
        else await waSend(m.from, "Envoie un message texte (les notes vocales ne sont pas encore prises en charge).\nPlease send a text message (voice notes aren’t supported yet).");
      }
    } catch (e) { console.error("wa", String(e)); }
  })();
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(work); else await work;
  return new Response("ok");
});
