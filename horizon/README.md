# Horizon — Vision board & système d'exécution

Application web progressive (PWA) installable sur **téléphone (Android / iPhone) et ordinateur (Windows / macOS)**, hors ligne, sans abonnement ni serveur.

## Fonctionnalités

| Module | Ce qu'il fait |
|---|---|
| **Aujourd'hui** | Jauges (niveau, semaine, mois, année), score d'accomplissement /100, check-in humeur/énergie, habitudes du jour, « 3 essentiels », tâches en retard (report en 1 clic), agenda, relances, résumé du jour → WhatsApp |
| **Vision board** | Cartes photo ou dégradé par domaine de vie (8 domaines), « pourquoi », progression calculée via objectifs liés |
| **Objectifs** | Année → mois → semaine, cible chiffrée ou % manuel ou auto (tâches liées), déclinaison automatique, **report automatique des objectifs non atteints chaque mois** |
| **Tâches** | Saisie naturelle (`Appeler Awa demain 10h !! #wallet chaque semaine`), priorités, récurrences, projets, objectifs, personnes, rappels |
| **Projets** | À réaliser / en cours / réalisés, échéance (J-x), avancement auto, personnes impliquées |
| **Agenda** | Vue mois, rendez-vous, échéances, **export .ics avec alarmes natives** (Google, Apple, Outlook), import .ics, lien Google Agenda par élément |
| **Journal** | Victoires, erreurs, échecs, difficultés, doutes, questions, leçons, idées, gratitude — **dictée vocale** + **mémos audio** |
| **Personnes** | Rencontres (contexte, date), prochaine relance, boutons WhatsApp / appel |
| **Habitudes** | Grille 7 jours, séries 🔥 |
| **Rapports** | Jour / semaine / mois / année, graphique 14 jours, succès, archives auto ; envoi WhatsApp, e-mail, partage natif, copie, webhook |
| **Revues guidées** | Hebdo & mensuelle : alimentent le journal, créent les tâches de la semaine / objectifs du mois suivant |
| **Gamification** | XP, niveaux (Initié → Légende), 10 succès |

### Automatisations intégrées
- **Chaque matin** (heure réglable) : notification « plan du jour ».
- **Chaque soir** : résumé du jour généré, archivé dans le journal, notifié, envoyé au webhook.
- **Chaque lundi** : bilan de la semaine écoulée + invitation à la revue.
- **Chaque 1er du mois** : bilan mensuel, report des objectifs non atteints, revue mensuelle.
- **Chaque 1er janvier** : bilan annuel.
- **Rappels** X minutes avant chaque tâche horodatée / rendez-vous.
- **Tâches récurrentes** recréées automatiquement à la complétion.

## Lancer en local
```bash
cd horizon && python3 -m http.server 8080
# ouvrir http://localhost:8080
```

## Déployer (gratuit) et installer sur le téléphone
1. Déposer le dossier `horizon/` sur **Netlify Drop** (app.netlify.com/drop), **Cloudflare Pages** ou **Vercel** → URL HTTPS.
2. **Android / Chrome / Edge** : menu → « Installer l'application ».
3. **iPhone** : Safari → Partager → « Sur l'écran d'accueil » (requis pour les notifications sur iOS ≥ 16.4).
4. Réglages → Activer les notifications.

## Connecter WhatsApp en automatique (webhook)
Bouton WhatsApp = envoi en 1 clic (lien `wa.me`, sans configuration).
Pour un **envoi 100 % automatique**, renseigner un webhook dans Réglages. Horizon envoie un `POST` JSON :
```json
{ "app": "horizon", "event": "daily_summary|weekly_report|monthly_report|yearly_report|manual_report|test",
  "at": "ISO-8601", "title": "…", "text": "message prêt pour WhatsApp", "whatsapp": "+225…", "email": "…" }
```
Scénario type (**n8n** ou **Make**, ~10 min) : `Webhook` → `WhatsApp Business Cloud API (Send message, body = text)` ou `Twilio WhatsApp` → en option `Gmail`, `Google Sheets` (historique), `Notion`.

> Le webhook part du navigateur : il s'exécute quand l'app est ouverte (ou rouverte) à l'heure prévue. Pour un envoi garanti même app fermée, planifier le scénario côté n8n/Make (cron) — voir « Évolutions ».

## Données & confidentialité
Stockées **localement** (IndexedDB) sur l'appareil. Réglages → Sauvegarder / Restaurer (JSON incluant images et audio) pour migrer entre appareils.

## Architecture
```
horizon/
├── index.html            # shell
├── manifest.webmanifest  # installation PWA + raccourcis (Capturer, Note vocale, Rapport)
├── sw.js                 # hors-ligne + clic notification
├── css/app.css           # design system (clair/sombre auto)
└── js/
    ├── app.js            # routeur, vues, formulaires, voix, actions
    ├── core.js           # état, stats, jauges, XP, automatisations, rapports, ICS, WhatsApp, webhook
    ├── db.js             # IndexedDB (+ repli)
    ├── icons.js          # icônes SVG
    └── utils.js          # dates, formatage
```
Vanilla JS (modules ES), zéro dépendance, zéro build.

## Limites connues
- Notifications en arrière-plan app **totalement fermée** : nécessitent un serveur Web Push (non inclus). Contournement natif : export `.ics` (alarmes du calendrier du téléphone).
- Synchronisation multi-appareils temps réel : non incluse (sauvegarde/restauration manuelle).
- Dictée vocale : Chrome/Edge/Safari ; sinon, micro du clavier.

## Évolutions recommandées (par ROI)
1. **Sync cloud** Supabase (auth + Postgres + storage) → multi-appareils temps réel.
2. **Web Push** serveur (Supabase Edge Function + VAPID) → rappels app fermée.
3. **Bot WhatsApp entrant** (Cloud API) : « ajoute tâche … » par message → webhook → Horizon.
4. **Résumé IA** (API Claude) des journaux hebdo : patterns d'erreurs, doutes récurrents, recommandations.
5. **Sync Google Calendar bidirectionnelle** (OAuth).
