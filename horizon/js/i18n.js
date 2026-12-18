// Langue de l'interface (fr / en).
// - L(fr, en) : texte bilingue explicite (rapports, notifications, contenu généré).
// - tr(fr)    : traduction d'une chaîne d'interface via le dictionnaire EN (js/i18n-en.js).
// - translateDom(root) : traduit les textes et attributs d'un fragment rendu (vue, feuille, toast).
import { EN, EN_RX } from './i18n-en.js';

let lang = 'fr';
export const getLang = () => lang;
export const detectLang = () => (/^fr\b/i.test(navigator.language || 'fr') ? 'fr' : 'en');
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'fr';
  document.documentElement.lang = lang;
}
export const L = (fr, en) => (lang === 'en' ? en : fr);
export const locale = () => (lang === 'en' ? 'en-US' : 'fr-FR');

export function tr(s) {
  if (lang !== 'en' || s == null) return s;
  const str = String(s), t = str.trim();
  if (!t) return str;
  let out = EN[t];
  if (out == null) {
    for (const [re, rep] of EN_RX) {
      if (re.test(t)) { out = t.replace(re, typeof rep === 'function' ? rep : rep); break; }
    }
  }
  if (out == null) return str;
  return str.replace(t, () => out);
}

// Zones jamais traduites : saisies et contenus de l'utilisateur, rapports déjà générés dans la bonne langue.
const SKIP = 'textarea,pre,code,script,style,.md,.item-title,figcaption h3,figcaption p,.jitem p,.word b,[data-notr]';
const ATTRS = ['placeholder', 'title', 'aria-label', 'data-q'];
export function translateDom(root) {
  if (lang !== 'en' || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
  const els = root.querySelectorAll ? root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(',')) : [];
  for (const el of els) {
    if (el.closest('[data-notr]')) continue;
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
  }
}
