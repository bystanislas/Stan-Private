#!/usr/bin/env bash
# Copie le module serveur commun dans chaque Edge Function (le déploiement n'embarque que le dossier de la fonction).
set -euo pipefail
cd "$(dirname "$0")/../supabase/functions"
for f in horizon-cron horizon-whatsapp horizon-ai; do cp _shared/horizon.ts "$f/shared.ts"; done
for f in horizon-whatsapp horizon-ai; do cp _shared/jarvis.ts "$f/jarvis.ts"; done
echo "shared.ts synchronisé"
