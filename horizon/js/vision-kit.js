// Kit du vision board : émotions, idées par domaine de vie (FR/EN), recherche d'images libres de droits.
import { L } from './i18n.js';

/* Émotions / ressentis que la vision doit procurer (repère visuel : emoji). */
export const FEELINGS = [
  { id: 'joie', e: '😄', fr: 'Joie', en: 'Joy' },
  { id: 'paix', e: '🕊️', fr: 'Paix', en: 'Peace' },
  { id: 'gratitude', e: '🙏', fr: 'Gratitude', en: 'Gratitude' },
  { id: 'fierte', e: '🦁', fr: 'Fierté', en: 'Pride' },
  { id: 'liberte', e: '🌍', fr: 'Liberté', en: 'Freedom' },
  { id: 'confiance', e: '💪', fr: 'Confiance', en: 'Confidence' },
  { id: 'serenite', e: '🌿', fr: 'Sérénité', en: 'Serenity' },
  { id: 'amour', e: '❤️', fr: 'Amour', en: 'Love' },
  { id: 'energie', e: '⚡', fr: 'Énergie', en: 'Energy' },
  { id: 'abondance', e: '💰', fr: 'Abondance', en: 'Abundance' },
  { id: 'securite', e: '🛡️', fr: 'Sécurité', en: 'Security' },
  { id: 'accomplissement', e: '🏆', fr: 'Accomplissement', en: 'Achievement' },
  { id: 'emerveillement', e: '✨', fr: 'Émerveillement', en: 'Wonder' },
  { id: 'courage', e: '🔥', fr: 'Courage', en: 'Courage' },
];
export const feeling = (id) => FEELINGS.find((f) => f.id === id);
export const feelingLabel = (f) => L(f.fr, f.en);

const I = (fr, en) => ({ fr, en });
/* Par domaine : emoji repère, recherches d'images (anglais = meilleurs résultats), idées prêtes à l'emploi. */
export const KIT = {
  carriere: {
    e: '🚀', q: ['modern office success', 'business team meeting', 'entrepreneur laptop', 'african business woman', 'conference stage'],
    ideas: [
      { t: I('Diriger une entreprise rentable et respectée', 'Run a profitable, respected company'), a: I('Je dirige une entreprise rentable qui crée de la valeur et des emplois.', 'I run a profitable company that creates value and jobs.'), w: I('Des clients fidèles, une équipe soudée, des bureaux lumineux.', 'Loyal clients, a close-knit team, bright offices.'), f: ['fierte', 'accomplissement', 'confiance'], s: I('Lister mes 10 clients idéaux', 'List my 10 ideal clients') },
      { t: I('Lancer mon produit phare', 'Launch my flagship product'), a: I('Mon produit est utilisé chaque jour par des milliers de personnes.', 'My product is used every day by thousands of people.'), w: I('Voir les premiers utilisateurs l’adopter et le recommander.', 'See the first users adopt and recommend it.'), f: ['emerveillement', 'fierte', 'energie'], s: I('Écrire la promesse du produit en une phrase', 'Write the product promise in one sentence') },
      { t: I('Être une référence dans mon domaine', 'Be a reference in my field'), a: I('On me consulte pour mon expertise et je partage avec générosité.', 'People seek my expertise and I share it generously.'), w: I('Intervenir en conférence, publier, former.', 'Speak at conferences, publish, teach.'), f: ['confiance', 'fierte', 'courage'], s: I('Publier un post utile cette semaine', 'Publish one useful post this week') },
    ],
  },
  finances: {
    e: '💰', q: ['financial freedom', 'luxury villa pool', 'savings growth', 'investment chart', 'gold coins'],
    ideas: [
      { t: I('Liberté financière', 'Financial freedom'), a: I('Mes revenus passifs couvrent toutes mes dépenses.', 'My passive income covers all my expenses.'), w: I('Choisir mes projets, aider ma famille sans stress.', 'Choose my projects, help my family stress-free.'), f: ['liberte', 'securite', 'serenite'], s: I('Calculer mes dépenses mensuelles exactes', 'Calculate my exact monthly expenses') },
      { t: I('Épargne de sécurité de 12 mois', '12-month emergency fund'), a: I('J’ai 12 mois de réserve et je dors tranquille.', 'I have 12 months of savings and I sleep peacefully.'), w: I('Un matelas solide face aux imprévus.', 'A solid cushion against the unexpected.'), f: ['securite', 'paix', 'confiance'], s: I('Mettre en place un virement automatique', 'Set up an automatic transfer') },
      { t: I('Investir dans l’immobilier', 'Invest in real estate'), a: I('Je possède des biens qui me rapportent chaque mois.', 'I own properties that pay me every month.'), w: I('Un premier immeuble locatif, puis un deuxième.', 'A first rental building, then a second.'), f: ['abondance', 'fierte', 'securite'], s: I('Visiter un bien ce mois-ci', 'Visit a property this month') },
    ],
  },
  sante: {
    e: '💪', q: ['morning run sunrise', 'healthy breakfast', 'yoga nature', 'fitness training', 'fresh fruits'],
    ideas: [
      { t: I('Énergie et santé de fer', 'Rock-solid energy and health'), a: I('Je me réveille plein d’énergie et mon corps est fort.', 'I wake up full of energy and my body is strong.'), w: I('Bouger chaque jour, bien dormir, manger frais.', 'Move daily, sleep well, eat fresh.'), f: ['energie', 'confiance', 'joie'], s: I('Marcher 30 minutes aujourd’hui', 'Walk 30 minutes today') },
      { t: I('Courir un semi-marathon', 'Run a half marathon'), a: I('Je franchis la ligne d’arrivée, fier et souriant.', 'I cross the finish line, proud and smiling.'), w: I('Sentir mon souffle, mon rythme, ma discipline.', 'Feel my breath, my pace, my discipline.'), f: ['fierte', 'courage', 'energie'], s: I('Choisir la course et m’inscrire', 'Pick the race and sign up') },
      { t: I('Un esprit calme et reposé', 'A calm, rested mind'), a: I('Je suis calme, présent et je dors profondément.', 'I am calm, present and I sleep deeply.'), w: I('10 minutes de silence chaque matin.', '10 minutes of silence every morning.'), f: ['serenite', 'paix', 'gratitude'], s: I('Couper les écrans à 22h ce soir', 'Screens off at 10pm tonight') },
    ],
  },
  relations: {
    e: '🤝', q: ['friends dinner laughing', 'networking event', 'couple sunset', 'happy friends', 'handshake partnership'],
    ideas: [
      { t: I('Un cercle d’amis et de partenaires solides', 'A strong circle of friends and partners'), a: I('Je suis entouré de personnes qui m’élèvent et que j’élève.', 'I am surrounded by people who lift me up and whom I lift up.'), w: I('Des dîners chaleureux, des alliances sincères.', 'Warm dinners, sincere alliances.'), f: ['amour', 'joie', 'gratitude'], s: I('Appeler une personne qui compte', 'Call someone who matters') },
      { t: I('Un couple épanoui', 'A fulfilling relationship'), a: I('Notre couple est complice, tendre et uni.', 'Our relationship is close, tender and united.'), w: I('Du temps de qualité, des voyages à deux.', 'Quality time, trips together.'), f: ['amour', 'paix', 'joie'], s: I('Planifier un moment à deux', 'Plan a moment together') },
    ],
  },
  famille: {
    e: '🏡', q: ['happy african family', 'family home garden', 'family dinner', 'children playing', 'beautiful family house'],
    ideas: [
      { t: I('La maison familiale de nos rêves', 'Our dream family home'), a: I('Nous vivons dans une maison lumineuse, pleine de rires.', 'We live in a bright home full of laughter.'), w: I('Un jardin, une grande table, une chambre pour chacun.', 'A garden, a big table, a room for everyone.'), f: ['securite', 'joie', 'gratitude'], s: I('Définir le budget et le quartier', 'Set the budget and the area') },
      { t: I('Être présent pour mes enfants', 'Be present for my children'), a: I('Je suis un parent présent, patient et inspirant.', 'I am a present, patient and inspiring parent.'), w: I('Des moments simples et réguliers ensemble.', 'Simple, regular moments together.'), f: ['amour', 'fierte', 'paix'], s: I('Bloquer un soir par semaine en famille', 'Block one family evening per week') },
    ],
  },
  perso: {
    e: '📚', q: ['reading books library', 'learning study', 'mountain summit', 'writing journal', 'public speaking'],
    ideas: [
      { t: I('Devenir la meilleure version de moi-même', 'Become the best version of myself'), a: I('Chaque jour, je progresse avec discipline et confiance.', 'Every day I grow with discipline and confidence.'), w: I('Lire, apprendre, oser, transmettre.', 'Read, learn, dare, share.'), f: ['confiance', 'courage', 'accomplissement'], s: I('Lire 10 pages aujourd’hui', 'Read 10 pages today') },
      { t: I('Parler couramment anglais', 'Speak fluent English'), a: I('Je parle anglais avec aisance en réunion et en voyage.', 'I speak English with ease in meetings and when travelling.'), w: I('Négocier, présenter, se faire des amis partout.', 'Negotiate, present, make friends everywhere.'), f: ['liberte', 'confiance', 'fierte'], s: I('20 minutes de pratique aujourd’hui', '20 minutes of practice today') },
    ],
  },
  spirit: {
    e: '🙏', q: ['sunrise light sky', 'peaceful church', 'prayer hands', 'calm lake morning', 'open bible'],
    ideas: [
      { t: I('Une foi vivante et profonde', 'A living, deep faith'), a: I('Je marche avec Dieu chaque jour, dans la paix et la gratitude.', 'I walk with God every day, in peace and gratitude.'), w: I('Prière du matin, lecture, service des autres.', 'Morning prayer, reading, serving others.'), f: ['paix', 'gratitude', 'serenite'], s: I('Prier 10 minutes ce matin', 'Pray 10 minutes this morning') },
      { t: I('Servir et donner', 'Serve and give'), a: I('Je donne avec joie et je vois des vies transformées.', 'I give with joy and I see lives transformed.'), w: I('Soutenir des projets, accompagner des jeunes.', 'Support projects, mentor young people.'), f: ['amour', 'gratitude', 'joie'], s: I('Choisir une cause à soutenir', 'Pick a cause to support') },
    ],
  },
  loisirs: {
    e: '✈️', q: ['tropical beach travel', 'safari africa', 'paris travel', 'airplane window view', 'mountain adventure'],
    ideas: [
      { t: I('Voyager sur les 5 continents', 'Travel to all 5 continents'), a: I('Je découvre le monde et j’en reviens inspiré.', 'I discover the world and come back inspired.'), w: I('Safari, Asie, Amériques, Europe… avec ceux que j’aime.', 'Safari, Asia, the Americas, Europe… with the people I love.'), f: ['liberte', 'emerveillement', 'joie'], s: I('Choisir la prochaine destination', 'Pick the next destination') },
      { t: I('Des vacances ressourçantes chaque année', 'Restorative holidays every year'), a: I('Je me ressource pleinement, sans culpabilité.', 'I fully recharge, guilt-free.'), w: I('Plage, lecture, famille, téléphone éteint.', 'Beach, reading, family, phone off.'), f: ['serenite', 'joie', 'paix'], s: I('Bloquer les dates de congés', 'Block the holiday dates') },
    ],
  },
};
export const kit = (area) => KIT[area] || KIT.carriere;
export const tx = (o) => (o ? L(o.fr, o.en) : '');

/** Vision du jour : même choix sur tous les appareils et côté serveur (jours depuis l'époque % nombre). */
export function visionOfDay(visions, date) {
  if (!visions?.length) return null;
  const [y, m, d] = date.split('-').map(Number);
  return visions[Math.floor(Date.UTC(y, m - 1, d) / 864e5) % visions.length];
}

/* ---------- Banque d'images libres (sans clé) : Openverse, repli Wikimedia Commons ---------- */
async function openverse(q) {
  const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=18&aspect_ratio=tall,square,wide&mature=false`, { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error('openverse ' + r.status);
  const j = await r.json();
  return (j.results || []).map((x) => ({
    thumb: x.thumbnail || x.url, url: x.url,
    credit: [x.creator, (x.license || '').toUpperCase() && `CC ${(x.license || '').toUpperCase()} ${x.license_version || ''}`.trim(), x.source].filter(Boolean).join(' · '),
    link: x.foreign_landing_url || '',
  })).filter((x) => /^https:/.test(x.url));
}
async function commons(q) {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=18&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1200&iiextmetadatafilter=Artist|LicenseShortName`;
  const r = await fetch(u, { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error('commons ' + r.status);
  const j = await r.json();
  return Object.values(j.query?.pages || {}).map((p) => {
    const ii = p.imageinfo?.[0] || {}, md = ii.extmetadata || {};
    const artist = String(md.Artist?.value || '').replace(/<[^>]+>/g, '').trim();
    return { thumb: ii.thumburl || ii.url, url: ii.thumburl || ii.url, credit: [artist, md.LicenseShortName?.value, 'Wikimedia Commons'].filter(Boolean).join(' · '), link: ii.descriptionurl || '' };
  }).filter((x) => x.url && /^https:/.test(x.url));
}
/** Cherche des images libres de droits ; renvoie [] si les deux banques échouent. */
export async function searchImages(q) {
  q = String(q || '').trim();
  if (!q) return [];
  try { const r = await openverse(q); if (r.length) return r; } catch { /* repli */ }
  try { return await commons(q); } catch { return []; }
}
