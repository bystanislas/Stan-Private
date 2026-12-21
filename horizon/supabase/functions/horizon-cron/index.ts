// Minuteur (appelé chaque minute par pg_cron) : rappels, brief du matin, résumé du soir.
// Envoie des notifications Web Push (app fermée) et, si configuré, le résumé sur WhatsApp.
import webpush from "npm:web-push@3.6.7";
import { admin, config, localNow, dailySummary, once, waSend, langOf, tl, visionOfDay, type State } from "./shared.ts";

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== (await config("cron_secret"))) return new Response("forbidden", { status: 403 });
  webpush.setVapidDetails((await config("vapid_subject"))!, (await config("vapid_public"))!, (await config("vapid_private"))!);

  const { data: subs } = await admin.from("horizon_push_subs").select("endpoint,space_id,sub");
  const { data: links } = await admin.from("horizon_wa_links").select("phone,space_id");
  const ids = [...new Set([...(subs || []).map((s) => s.space_id), ...(links || []).map((l) => l.space_id)])];
  if (!ids.length) return new Response("idle");
  const { data: spaces } = await admin.from("horizon_spaces").select("id,state,tz").in("id", ids);

  let sent = 0;
  for (const sp of spaces || []) {
    const s: State = sp.state || {};
    const P = s.profile || {};
    const lg = langOf(s), T = (fr: string, en: string) => tl(lg, fr, en);
    const now = localNow(sp.tz);
    const today = now.date, lead = +(P.remindLead ?? 10);
    const out: { k: string; title: string; body: string; url: string }[] = [];

    for (const t of s.tasks || []) {
      if (t.done || t.due !== today || !t.time || t.remind === false) continue;
      const [h, m] = t.time.split(":").map(Number), at = h * 60 + m;
      if (now.min >= at - lead && now.min <= at + 30) out.push({ k: `t:${t.id}:${today}`, title: T(`Rappel · ${t.time}`, `Reminder · ${t.time}`), body: t.title, url: "./#/tasks" });
    }
    for (const e of s.events || []) {
      if (e.date !== today || !e.time) continue;
      const [h, m] = e.time.split(":").map(Number), at = h * 60 + m;
      if (now.min >= at - lead && now.min <= at + 30) out.push({ k: `e:${e.id}:${today}`, title: T(`Rendez-vous · ${e.time}`, `Appointment · ${e.time}`), body: e.title + (e.location ? " — " + e.location : ""), url: "./#/agenda" });
    }
    if (now.h === +(P.morningHour ?? 7)) {
      const n = (s.tasks || []).filter((t: State) => !t.done && t.due && t.due <= today).length;
      const ev = (s.events || []).filter((e: State) => e.date === today).length;
      out.push({ k: `m:${today}`, title: T("Ton plan du jour", "Your plan for today"), body: T(`${n} tâche(s), ${ev} rendez-vous. Concentre-toi sur l’essentiel.`, `${n} task(s), ${ev} appointment(s). Focus on what matters.`), url: "./#/today" });
      const v = visionOfDay(s, today);
      if (v) out.push({ k: `v:${today}`, title: `${v.emoji || "✨"} ${T("Vision du jour", "Vision of the day")} · ${v.title}`, body: (v.affirmation ? `« ${v.affirmation} »` : T("Prends 2 minutes pour la visualiser.", "Take 2 minutes to visualize it.")) + (v.step ? `\n→ ${v.step}` : ""), url: "./#/vision" });
    }
    let summary = "";
    if (now.h === +(P.summaryHour ?? 21)) {
      summary = dailySummary(s, today);
      out.push({ k: `s:${today}`, title: T("Résumé du jour prêt", "Daily summary ready"), body: T("Touchez pour le consulter et l’envoyer.", "Tap to view and send it."), url: "./#/reports?k=day" });
    }

    for (const n of out) {
      if (!(await once(sp.id, n.k))) continue;
      for (const sub of (subs || []).filter((x) => x.space_id === sp.id)) {
        try {
          await webpush.sendNotification(sub.sub, JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.k }), { TTL: 3600 });
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await admin.from("horizon_push_subs").delete().eq("endpoint", sub.endpoint);
          else console.error("push", code, String(e));
        }
      }
      if (n.k.startsWith("s:") && summary && P.waDaily !== false) {
        for (const l of (links || []).filter((x) => x.space_id === sp.id)) await waSend(l.phone, summary);
      }
    }
  }
  // Purge des clés de déduplication de plus de 3 jours
  await admin.from("horizon_push_log").delete().lt("sent_at", new Date(Date.now() - 3 * 864e5).toISOString());
  return new Response(`ok ${sent}`);
});
