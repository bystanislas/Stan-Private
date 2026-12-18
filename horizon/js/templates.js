// Bibliothèque de modèles : plans prêts à l'emploi, dates relatives à aujourd'hui.
import { uid, ymd, addDays, isoWeek, monthKey, startOfWeek } from './utils.js';
import { getLang, L } from './i18n.js';
import { TPL_EN } from './templates-en.js';

/** Texte du modèle dans la langue courante (source FR → EN). */
const tx = (s) => (s && getLang() === 'en' ? TPL_EN[s] ?? s : s);

const day = (n) => ymd(addDays(new Date(), n));
const mon = (w = 0) => ymd(addDays(startOfWeek(new Date()), 7 * w)); // lundi de la semaine +w
const year = () => String(new Date().getFullYear());

/*
 * Mini-DSL : V(vision), G(goal), P(project), T(task), H(habit), J(journal).
 * Les liens se font par clé locale (key) puis sont résolus en ids réels.
 */
const TPL = [
  {
    id: 'entrepreneur', name: 'Entrepreneur — lancer et rentabiliser', icon: 'zap', color: '#0F766E',
    desc: 'De l’offre au premier client puis à 1 M de CA mensuel : prospection quotidienne, pipeline, chiffres hebdo.',
    data: {
      visions: [{ key: 'v1', title: 'Une entreprise rentable et autonome', area: 'carriere', why: 'Créer de la valeur, des emplois et ma liberté.' }, { key: 'v2', title: 'Revenus récurrents solides', area: 'finances', why: 'Ne plus dépendre d’un seul client.' }],
      goals: [
        { key: 'g1', title: 'Atteindre 1 000 000 FCFA de CA mensuel récurrent', horizon: 'year', area: 'finances', visionId: 'v2', target: 1000000, current: 0 },
        { key: 'g2', title: 'Signer 10 clients', horizon: 'year', area: 'carriere', visionId: 'v1', target: 10, current: 0 },
        { key: 'g3', title: 'Décrocher le premier client', horizon: 'month', area: 'carriere', visionId: 'v1' },
        { key: 'g4', title: 'Contacter 20 prospects', horizon: 'week', area: 'carriere', target: 20, current: 0 },
      ],
      projects: [{ key: 'p1', title: 'Lancement de l’offre', status: 'doing', due: 30, area: 'carriere', desc: 'Offre claire, page de vente, 20 prospects, 1er client.' }],
      tasks: [
        { title: 'Définir le client idéal et son problème n°1', due: 0, priority: 3, projectId: 'p1', goalId: 'g3' },
        { title: 'Rédiger l’offre : promesse, prix, garantie', due: 1, priority: 2, projectId: 'p1', goalId: 'g3' },
        { title: 'Créer la page de vente / WhatsApp Business', due: 3, projectId: 'p1', goalId: 'g3' },
        { title: 'Lister 50 prospects qualifiés', due: 2, projectId: 'p1', goalId: 'g3' },
        { title: 'Prospection : 5 messages personnalisés', due: 1, time: '09:00', recur: 'daily', goalId: 'g4' },
        { title: 'Relancer les prospects sans réponse', due: 4, time: '16:00', recur: 'weekly' },
        { title: 'Revue des chiffres : CA, pipeline, trésorerie', due: 'mon1', time: '08:00', recur: 'weekly', priority: 2 },
      ],
      habits: [{ title: 'Prospection 30 min' }, { title: 'Contenu LinkedIn / WhatsApp' }],
    },
  },
  {
    id: 'finances', name: 'Finances personnelles & épargne', icon: 'chart', color: '#B7791F',
    desc: 'Budget, épargne automatique, fonds d’urgence de 6 mois et premiers investissements.',
    data: {
      visions: [{ key: 'v1', title: 'Sécurité et liberté financière', area: 'finances', why: 'Dormir tranquille et saisir les opportunités.' }],
      goals: [
        { key: 'g1', title: 'Constituer un fonds d’urgence de 6 mois', horizon: 'year', area: 'finances', visionId: 'v1', target: 6, current: 0 },
        { key: 'g2', title: 'Épargner 20 % de mes revenus', horizon: 'month', area: 'finances', visionId: 'v1' },
        { key: 'g3', title: 'Investir chaque mois (BRVM, immobilier, business)', horizon: 'year', area: 'finances', visionId: 'v1', target: 12, current: 0 },
      ],
      projects: [{ key: 'p1', title: 'Mise en place du système financier', status: 'todo', due: 14, area: 'finances' }],
      tasks: [
        { title: 'Lister toutes mes dépenses du mois dernier', due: 0, priority: 2, projectId: 'p1' },
        { title: 'Créer le budget 50 / 30 / 20', due: 1, projectId: 'p1', goalId: 'g2' },
        { title: 'Ouvrir un compte épargne séparé', due: 3, projectId: 'p1', goalId: 'g1' },
        { title: 'Programmer un virement automatique d’épargne', due: 4, projectId: 'p1', goalId: 'g2', priority: 2 },
        { title: 'Point budget de la semaine', due: 'mon1', time: '19:00', recur: 'weekly' },
        { title: 'Virement épargne + investissement', due: 2, recur: 'monthly', priority: 2, goalId: 'g3' },
      ],
      habits: [{ title: 'Noter mes dépenses' }],
    },
  },
  {
    id: 'sante', name: 'Santé & forme — 90 jours', icon: 'flame', color: '#2F855A',
    desc: 'Programme de 12 semaines : sport, sommeil, hydratation, alimentation et bilan médical.',
    data: {
      visions: [{ key: 'v1', title: 'Énergie et santé de fer', area: 'sante', why: 'Tenir mes ambitions sur la durée.' }],
      goals: [
        { key: 'g1', title: 'Courir 10 km sans m’arrêter', horizon: 'year', area: 'sante', visionId: 'v1', due: 90 },
        { key: 'g2', title: '12 séances de sport ce mois', horizon: 'month', area: 'sante', visionId: 'v1', target: 12, current: 0 },
        { key: 'g3', title: '3 séances de sport cette semaine', horizon: 'week', area: 'sante', target: 3, current: 0 },
      ],
      projects: [{ key: 'p1', title: 'Programme 90 jours', status: 'doing', due: 90, area: 'sante' }],
      tasks: [
        { title: 'Prendre RDV pour un bilan médical complet', due: 0, priority: 2, projectId: 'p1' },
        { title: 'Mesures de départ : poids, tour de taille, photo', due: 0, projectId: 'p1' },
        { title: 'Séance de sport (course / renfo)', due: 1, time: '06:30', recur: 'daily', goalId: 'g1' },
        { title: 'Préparer les repas de la semaine', due: 'mon1', time: '18:00', recur: 'weekly' },
        { title: 'Pesée et mesures', due: 'mon1', time: '07:00', recur: 'weekly' },
      ],
      habits: [{ title: 'Sport 30 min' }, { title: 'Boire 2 L d’eau' }, { title: 'Dormir 7 h' }, { title: 'Zéro sucre ajouté' }],
    },
  },
  {
    id: 'projet30', name: 'Lancement de projet — méthode 30 jours', icon: 'flag', color: '#5A67D8',
    desc: '4 semaines balisées : cadrage, construction, test, lancement. Idéal pour une app, un produit ou un événement.',
    data: {
      goals: [{ key: 'g1', title: 'Lancer le projet en 30 jours', horizon: 'month', area: 'carriere', due: 30 }],
      projects: [{ key: 'p1', title: 'Mon projet (à renommer)', status: 'doing', due: 30, area: 'carriere', desc: 'Résultat attendu, indicateur de succès, budget.' }],
      tasks: [
        { title: 'S1 · Définir objectif, cible, budget, indicateur de succès', due: 1, priority: 3, projectId: 'p1', goalId: 'g1' },
        { title: 'S1 · Lister les tâches et les ressources nécessaires', due: 2, projectId: 'p1', goalId: 'g1' },
        { title: 'S1 · Identifier les partenaires / prestataires', due: 4, projectId: 'p1', goalId: 'g1' },
        { title: 'S2 · Construire la version 1', due: 10, priority: 2, projectId: 'p1', goalId: 'g1' },
        { title: 'S2 · Point d’avancement avec l’équipe', due: 12, time: '17:00', projectId: 'p1', goalId: 'g1' },
        { title: 'S3 · Tester avec 5 utilisateurs', due: 18, projectId: 'p1', goalId: 'g1' },
        { title: 'S3 · Corriger et finaliser', due: 21, projectId: 'p1', goalId: 'g1' },
        { title: 'S4 · Préparer la communication de lancement', due: 25, projectId: 'p1', goalId: 'g1' },
        { title: 'S4 · LANCEMENT', due: 30, priority: 3, time: '10:00', projectId: 'p1', goalId: 'g1' },
        { title: 'Bilan post-lancement et leçons', due: 33, projectId: 'p1' },
      ],
    },
  },
  {
    id: 'carriere', name: 'Carrière & compétences', icon: 'trophy', color: '#2B6CB0',
    desc: 'Monter en compétence, obtenir une certification, développer son réseau et sa visibilité.',
    data: {
      visions: [{ key: 'v1', title: 'Expert reconnu dans mon domaine', area: 'perso', why: 'Choisir mes missions et mes revenus.' }],
      goals: [
        { key: 'g1', title: 'Obtenir une certification clé', horizon: 'year', area: 'perso', visionId: 'v1', due: 120 },
        { key: 'g2', title: 'Rencontrer 2 personnes stratégiques par semaine', horizon: 'week', area: 'relations', target: 2, current: 0 },
        { key: 'g3', title: 'Publier 8 contenus ce mois', horizon: 'month', area: 'carriere', visionId: 'v1', target: 8, current: 0 },
      ],
      projects: [{ key: 'p1', title: 'Portfolio / profil LinkedIn premium', status: 'todo', due: 21, area: 'carriere' }],
      tasks: [
        { title: 'Choisir la certification et le planning de révision', due: 1, priority: 2, goalId: 'g1' },
        { title: 'Session d’étude 1 h', due: 1, time: '20:00', recur: 'daily', goalId: 'g1' },
        { title: 'Refaire titre, résumé et photo LinkedIn', due: 3, projectId: 'p1' },
        { title: 'Rassembler 3 études de cas', due: 7, projectId: 'p1' },
        { title: 'Contacter 2 personnes de mon réseau cible', due: 'mon1', time: '11:00', recur: 'weekly', goalId: 'g2' },
        { title: 'Publier un contenu', due: 2, time: '08:00', recur: 'weekly', goalId: 'g3' },
      ],
      habits: [{ title: 'Lecture 20 min' }, { title: 'Apprentissage 1 h' }],
    },
  },
  {
    id: 'voyage', name: 'Voyage / expatriation', icon: 'sun', color: '#C05621',
    desc: 'Documents, budget, billets, logement, checklist départ : rien n’est oublié, tout est daté.',
    data: {
      visions: [{ key: 'v1', title: 'Le voyage / la nouvelle vie', area: 'loisirs', why: 'Découvrir, grandir, ouvrir mon réseau.' }],
      goals: [{ key: 'g1', title: 'Budget voyage réuni', horizon: 'year', area: 'loisirs', visionId: 'v1', target: 1500000, current: 0 }],
      projects: [{ key: 'p1', title: 'Préparation du départ', status: 'doing', due: 60, area: 'loisirs' }],
      tasks: [
        { title: 'Vérifier la validité du passeport (6 mois mini)', due: 0, priority: 3, projectId: 'p1' },
        { title: 'Constituer le dossier de visa', due: 5, priority: 2, projectId: 'p1' },
        { title: 'Comparer et réserver les billets', due: 10, projectId: 'p1' },
        { title: 'Réserver le logement', due: 14, projectId: 'p1' },
        { title: 'Vaccins et assurance voyage', due: 20, projectId: 'p1' },
        { title: 'Prévenir la banque, prévoir carte internationale', due: 40, projectId: 'p1' },
        { title: 'Valise et checklist départ', due: 58, projectId: 'p1' },
        { title: 'Versement épargne voyage', due: 3, recur: 'monthly', goalId: 'g1' },
      ],
    },
  },
  {
    id: 'famille', name: 'Famille & relations', icon: 'heart', color: '#B83280',
    desc: 'Du temps de qualité planifié, des proches appelés, des moments importants jamais oubliés.',
    data: {
      visions: [{ key: 'v1', title: 'Une famille unie et des amitiés fortes', area: 'famille', why: 'Le succès n’a de sens que partagé.' }],
      goals: [
        { key: 'g1', title: 'Un moment de qualité en famille chaque semaine', horizon: 'month', area: 'famille', visionId: 'v1', target: 4, current: 0 },
        { key: 'g2', title: 'Un voyage en famille cette année', horizon: 'year', area: 'famille', visionId: 'v1' },
      ],
      tasks: [
        { title: 'Soirée / sortie en famille', due: 'mon1+5', time: '18:00', recur: 'weekly', goalId: 'g1' },
        { title: 'Appeler mes parents', due: 2, time: '19:30', recur: 'weekly' },
        { title: 'Noter les anniversaires importants dans l’agenda', due: 1 },
        { title: 'Prendre des nouvelles d’un ami', due: 4, recur: 'weekly' },
        { title: 'Choisir la destination du voyage familial', due: 30, goalId: 'g2' },
      ],
      habits: [{ title: 'Temps sans téléphone avec les proches' }],
    },
  },
  {
    id: 'annee', name: 'Planification annuelle — 12 mois', icon: 'calendar', color: '#0F3D33',
    desc: 'Un objectif par grand domaine de vie + les rituels de revue hebdo, mensuelle et trimestrielle.',
    data: {
      visions: [
        { key: 'v1', title: 'Business', area: 'carriere' }, { key: 'v2', title: 'Argent', area: 'finances' },
        { key: 'v3', title: 'Santé', area: 'sante' }, { key: 'v4', title: 'Relations & famille', area: 'famille' },
        { key: 'v5', title: 'Développement personnel', area: 'perso' }, { key: 'v6', title: 'Spiritualité & sens', area: 'spirit' },
      ],
      goals: [
        { title: 'Objectif business de l’année (à préciser)', horizon: 'year', area: 'carriere', visionId: 'v1' },
        { title: 'Objectif financier de l’année (à chiffrer)', horizon: 'year', area: 'finances', visionId: 'v2' },
        { title: 'Objectif santé de l’année', horizon: 'year', area: 'sante', visionId: 'v3' },
        { title: 'Objectif relationnel de l’année', horizon: 'year', area: 'famille', visionId: 'v4' },
        { title: 'Lire 12 livres', horizon: 'year', area: 'perso', visionId: 'v5', target: 12, current: 0 },
        { title: 'Objectif spirituel de l’année', horizon: 'year', area: 'spirit', visionId: 'v6' },
      ],
      tasks: [
        { title: 'Revue hebdomadaire (Horizon → Revue)', due: 'mon1', time: '08:00', recur: 'weekly', priority: 2 },
        { title: 'Revue mensuelle + nouveaux objectifs du mois', due: 'month1', time: '09:00', recur: 'monthly', priority: 2 },
        { title: 'Sauvegarder mes données Horizon', due: 'mon1+6', time: '20:00', recur: 'weekly' },
        { title: 'Mettre à jour le vision board', due: 'month1', recur: 'monthly' },
      ],
      habits: [{ title: 'Check-in du matin' }, { title: 'Journal du soir' }],
    },
  },
];

export const TEMPLATES = TPL.map(({ data, name, desc, ...meta }) => ({
  ...meta,
  get name() { return tx(name); },
  get desc() { return tx(desc); },
  counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
  get data() { return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.map((o) => ({ ...o, title: tx(o.title) }))])); },
}));

function resolveDue(d) {
  if (d == null) return '';
  if (typeof d === 'number') return day(d);
  const m = /^mon(\d)(?:\+(\d))?$/.exec(d);
  if (m) return ymd(addDays(startOfWeek(new Date()), 7 * +m[1] + (+m[2] || 0)));
  if (d === 'month1') { const n = new Date(); return ymd(new Date(n.getFullYear(), n.getMonth() + 1, 1)); }
  return d;
}

/** Construit les entités du modèle, avec des ids neufs et des liens résolus. */
export function buildTemplate(id) {
  const t = TPL.find((x) => x.id === id);
  if (!t) return null;
  const now = new Date(), created = now.toISOString(), map = {};
  const D = t.data, out = { visions: [], goals: [], projects: [], tasks: [], habits: [], journal: [] };
  const mk = (o) => { const nid = uid(); if (o.key) map[o.key] = nid; return nid; };
  (D.visions || []).forEach((v) => out.visions.push({ id: mk(v), created, title: tx(v.title), area: v.area, why: tx(v.why) || '' }));
  (D.projects || []).forEach((p) => out.projects.push({ id: mk(p), created, title: tx(p.title), status: p.status || 'todo', area: p.area, desc: tx(p.desc) || '', due: resolveDue(p.due), people: [] }));
  (D.goals || []).forEach((g) => {
    const period = g.horizon === 'year' ? year() : g.horizon === 'month' ? monthKey(now) : isoWeek(now);
    out.goals.push({ id: mk(g), created, title: tx(g.title), horizon: g.horizon, period, area: g.area, visionId: map[g.visionId] || '', target: g.target ?? null, current: g.current ?? null, progress: 0, due: resolveDue(g.due) });
  });
  (D.tasks || []).forEach((x) => out.tasks.push({ id: uid(), created, title: tx(x.title), due: resolveDue(x.due), time: x.time || '', priority: x.priority || 1, recur: x.recur || 'none', projectId: map[x.projectId] || '', goalId: map[x.goalId] || '', done: false, remind: true, people: [] }));
  (D.habits || []).forEach((h) => out.habits.push({ id: uid(), created, title: tx(h.title), log: {} }));
  out.journal.push({ id: uid(), created, type: 'note', date: ymd(now), text: L(`Modèle « ${t.name} » appliqué. Adapte les titres, dates et cibles à ta situation.`, `Template “${tx(t.name)}” applied. Adapt titles, dates and targets to your situation.`) });
  return out;
}
export { mon };
