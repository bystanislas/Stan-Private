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
1. Production : **Vercel** (projet `horizon`, dossier racine `horizon/`), relié au dépôt GitHub : chaque `git push` sur la branche de production déploie automatiquement https://horizon-vision-board.vercel.app (≈ 15 s). `.vercelignore` exclut le code serveur.
2. **Android / Chrome / Edge** : menu → « Installer l'application ».
3. **iPhone** : Safari → Partager → « Sur l'écran d'accueil » (requis pour les notifications sur iOS ≥ 16.4).
4. Réglages → Synchronisation → Activer, puis Notifications → Activer.

## Connecter WhatsApp en automatique (webhook)
Bouton WhatsApp = envoi en 1 clic (lien `wa.me`, sans configuration).
Pour un **envoi 100 % automatique**, renseigner un webhook dans Réglages. Horizon envoie un `POST` JSON :
```json
{ "app": "horizon", "event": "daily_summary|weekly_report|monthly_report|yearly_report|manual_report|test",
  "at": "ISO-8601", "title": "…", "text": "message prêt pour WhatsApp", "whatsapp": "+225…", "email": "…" }
```
Scénario type (**n8n** ou **Make**, ~10 min) : `Webhook` → `WhatsApp Business Cloud API (Send message, body = text)` ou `Twilio WhatsApp` → en option `Gmail`, `Google Sheets` (historique), `Notion`.

> Le webhook part du navigateur : il s'exécute quand l'app est ouverte (ou rouverte) à l'heure prévue. Pour un envoi garanti même app fermée, planifier le scénario côté n8n/Make (cron) — voir « Évolutions ».

## Backend en ligne (Supabase, projet `apex-agences`, tables préfixées `horizon_`)
| Brique | Rôle |
|---|---|
| `horizon_spaces` + RPC `horizon_pull` / `horizon_push` | État synchronisé par « espace » (clé secrète ≥ 24 car., seule l'empreinte SHA-256 est stockée). Verrou optimiste par version, fusion à 3 voies côté client (`js/sync.js`). |
| Realtime broadcast `hz-<hash32>` | Notifie les autres appareils à chaque écriture (latence mesurée ≈ 2 s). |
| `horizon_files` + RPC `horizon_file_*` | Photos du vision board et mémos audio (data URL, 6 Mo max). |
| Edge Function `horizon-cron` + `pg_cron` (chaque minute) | Web Push VAPID : rappels tâches/RDV, brief du matin, résumé du soir, même app fermée ; résumé WhatsApp quotidien. |
| Edge Function `horizon-whatsapp` | Webhook WhatsApp Cloud API : `ajoute …`, `tâches`, `fait 2`, entrées de journal, `résumé`, `aide`. |
| Edge Function `horizon-ai` | **Jarvis** : conversation qui agit (tâches, journal, RDV) + analyse du journal. Moteur : ANANSE / APEX IA via son serveur MCP (`apex_chat`, projet Vercel `chat`, https://apexia.apxafrica.com/api/mcp). Repli Claude si seule `ANTHROPIC_API_KEY` est définie. 100 messages + 10 analyses/jour/espace. |

Toutes les tables ont RLS activé **sans policy** : accès uniquement via les fonctions `SECURITY DEFINER` qui exigent la clé. Le client n'embarque que la clé publique `anon` (`js/config.js`).

### Secrets à saisir (Supabase → Edge Functions → Secrets)
| Secret | Pour |
|---|---|
| `ANANSE_TOKEN` | Jarvis : **même valeur** que la variable `MCP_TOKEN` du projet Vercel `chat` (ANANSE) |
| `ANTHROPIC_API_KEY` (optionnel) | Moteur de secours si ANANSE n'est pas configuré |
| `WA_TOKEN`, `WA_PHONE_ID` | Envoi WhatsApp (Meta WhatsApp Cloud API : token permanent d'utilisateur système, ID du numéro) |
| `WA_VERIFY_TOKEN` | Vérification du webhook Meta (chaîne de ton choix) |
| `WA_APP_SECRET` (optionnel) | Vérification de signature des messages entrants |

Webhook à déclarer dans l'app Meta (WhatsApp → Configuration) : `https://sksggynzyufwuzktqqww.supabase.co/functions/v1/horizon-whatsapp`, champ `messages`. Processus complet pas à pas : `GUIDE.md`, section 9. Le webhook répond 200 immédiatement et traite en arrière-plan (`EdgeRuntime.waitUntil`) pour éviter les renvois Meta.

### Redéployer les fonctions
```bash
./scripts/sync-shared.sh   # copie _shared/horizon.ts (et jarvis.ts) dans chaque fonction
supabase functions deploy horizon-cron horizon-whatsapp horizon-ai --no-verify-jwt --project-ref sksggynzyufwuzktqqww
```

## Données & confidentialité
Stockées **localement** (IndexedDB, fonctionne hors ligne). Si la synchronisation est activée, une copie est stockée dans Supabase, rattachée à l'empreinte de la clé. Sauvegarde/restauration JSON disponible en plus.

## Architecture
```
horizon/
├── index.html            # shell
├── manifest.webmanifest  # installation PWA + raccourcis (Capturer, Note vocale, Rapport)
├── GUIDE.md              # mode d'emploi (affiché dans l'app)
├── vercel.json           # en-têtes (sw.js non mis en cache)
├── sw.js                 # hors-ligne + push + clic notification
├── css/app.css           # design system (clair/sombre auto)
└── js/
    ├── app.js            # routeur, vues, formulaires, voix, actions
    ├── core.js           # état, stats, jauges, XP, automatisations, rapports, ICS, WhatsApp, webhook
    ├── sync.js           # synchro Supabase, temps réel, push, WhatsApp, IA
    ├── config.js         # URL + clé publique Supabase, clé VAPID publique
    ├── templates.js      # 8 modèles prêts à l'emploi
    ├── db.js             # IndexedDB (+ repli)
    ├── icons.js          # icônes SVG
    └── utils.js          # dates, formatage, rendu Markdown
supabase/functions/       # Edge Functions (Deno) : horizon-cron, horizon-whatsapp, horizon-ai, _shared
```
Front : Vanilla JS (modules ES), zéro dépendance, zéro build.

## Limites connues
- iPhone : notifications push uniquement si l'app est installée sur l'écran d'accueil (iOS ≥ 16.4).
- WhatsApp : hors fenêtre de 24 h, Meta exige un modèle de message approuvé pour les envois sortants (résumé quotidien). Écrire une fois par jour au bot rouvre la fenêtre.
- Conflit sur un même champ modifié hors ligne sur deux appareils : la dernière synchronisation locale gagne (les ajouts/suppressions d'éléments sont toujours fusionnés).
- Dictée vocale : Chrome/Edge/Safari ; sinon, micro du clavier.

## Évolutions recommandées (par ROI)
1. **Sync Google Calendar bidirectionnelle** (OAuth).
2. **Comptes multi-utilisateurs / partage d'objectifs** (équipe, couple, mentor).
3. **Résumé vocal** : transcription serveur des mémos audio pour l'analyse IA.
4. **Tableau de bord mentor** en lecture seule (lien partagé).
