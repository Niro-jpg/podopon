/* BolognaPunk 2027: modulo grafico delle carte (ES module). Tutto pixel-art procedurale in SVG: nessuna immagine, nessuna richiesta di rete.
   Interfaccia: cardEl, racerKind, portraitSVG, portraitInfo, emblemSVG, pawnIcon, kindIcon, RECIPE_NAMES.
   cardEl(card, { size:'sm'|'md'|'lg', lang:'it'|'en', kind:'racer'|'event', owner:{colour,faction}, status:[{icon,label}], factions }).
   Funzioni pure: nessun effetto collaterale globale (solo cache locali dei risultati). La pagina collega da se' cards.css. */
import { Grid, PAL } from './art/pixel.js';
import { portraitGrid, characterSpec, pawnGrid, RECIPES } from './art/characters.js';
import { sceneGrid, sceneInfo, kindGrid, emblemGrid, emblemKind } from './art/scenes.js';

export const RECIPE_NAMES = RECIPES.map((r) => r.name);

const KIND_COLORS = { racer: PAL.pink, event: PAL.cyan };
// i 10 effetti degli eventi (events.json)
const EVENT_EFFECTS = new Set(['leaderBack', 'lastForward', 'allForward', 'allBack', 'backHalfForward', 'drawerForward', 'freeSites', 'leaderSkip', 'swapTop2', 'olaRoll']);
const LABELS = {
  it: { power: 'POTERE', event: 'EVENTO' },
  en: { power: 'POWER', event: 'EVENT' },
};

const memo = new Map();
const cached = (key, fn) => { if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); };
const sized = (svg, w, h = w) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `);

// testo localizzato: accetta stringa oppure {it,en}
function tr(v, lang) {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  return v[lang] != null ? String(v[lang]) : (v.it != null ? String(v.it) : (v.en != null ? String(v.en) : ''));
}

// 'racer' (ha un `power`) oppure 'event' (ha un effect.type tra i 10 eventi)
export function racerKind(card) {
  if (!card) return 'racer';
  if (card.kind === 'racer' || card.kind === 'event') return card.kind;
  if (card.power) return 'racer';
  const eff = card.effect && typeof card.effect === 'object' ? card.effect.type : card.effect;
  if (EVENT_EFFECTS.has(eff)) return 'event';
  return card.effect ? 'event' : 'racer';
}
export const detectKind = racerKind;

// ---------------------------------------------------------------- SVG
export function portraitSVG(card, kind) {
  card = card || {};
  const k = kind === 'event' ? 'event' : (kind === 'racer' || kind === 'character' ? 'racer' : racerKind(card));
  return cached('p:' + k + ':' + (card.id || JSON.stringify(card.name)), () => sized((k === 'racer' ? portraitGrid(card) : sceneGrid(card, 'event').grid).svg('class="bp-portrait"'), 96));
}
// informazioni di debug: ricetta usata e se e' un fallback generico
export function portraitInfo(card, kind) {
  card = card || {};
  const k = kind === 'event' ? 'event' : (kind === 'racer' || kind === 'character' ? 'racer' : racerKind(card));
  if (k === 'racer') { const r = characterSpec(card); return { kind: k, recipe: r.name, fallback: r.fallback }; }
  const s = sceneInfo(card, 'event');
  return { kind: k, recipe: s.key || 'generico', fallback: s.fallback };
}
export function emblemSVG(faction, size = 48) {
  const f = typeof faction === 'string' ? { id: faction } : (faction || {});
  return cached('e:' + (f.id || '') + (f.colour || f.color || '') + ':' + size, () => sized(emblemGrid(f).svg('class="bp-emblem"'), size, Math.round(size * 28 / 24)));
}
export function kindIcon(kind, size = 16) { return cached('k:' + kind + ':' + size, () => sized(kindGrid(kind === 'racer' ? 'character' : kind).svg('class="bp-ico bp-ico-kind"'), size)); }
export function pawnIcon(card, size = 24) { card = card || {}; return cached('w:' + (card.id || '') + ':' + size, () => sized(pawnGrid(card).svg('class="bp-ico bp-ico-pawn"'), size)); }

// ---------------------------------------------------------------- DOM
function svgHolder(tag, cls, svg) { const el = document.createElement(tag); el.className = cls; el.innerHTML = svg; return el; }
function mk(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

// distintivo del proprietario: bordo col colore delle pedine + stemma della fazione
function ownerBadge(owner, facMap, lang) {
  const ow = mk('span', 'bp-owner');
  if (owner.colour) ow.style.setProperty('--bp-own', owner.colour);
  if (owner.faction) {
    let fo = owner.faction;
    if (typeof fo === 'string') fo = Object.assign({ id: fo }, (Array.isArray(facMap) ? facMap.find((q) => q.id === fo) : (facMap || {})[fo]) || {});
    ow.insertAdjacentHTML('beforeend', emblemSVG(fo, 24));
    const nm = tr(fo.name, lang) || fo.id;
    if (nm) ow.title = nm;
  }
  return ow;
}

function statusRow(list) {
  const row = mk('div', 'bp-status');
  list.forEach((st) => {
    const chip = mk('span', 'bp-chip');
    if (st.icon) { const ic = mk('span', 'bp-chip-ico'); if (/^\s*<svg/i.test(st.icon)) ic.innerHTML = st.icon; else ic.textContent = st.icon; chip.appendChild(ic); }
    if (st.label) chip.appendChild(mk('span', 'bp-chip-lab', st.label));
    if (st.title) chip.title = st.title;
    row.appendChild(chip);
  });
  return row;
}

// Carta di un corridore o di un evento.
//   opts.size: 'sm' (ritratto + nome) | 'md' (+ potere) | 'lg' (tutto, per telefono)
//   opts.lang: 'it' | 'en'      opts.kind: 'racer' | 'event' (altrimenti dedotto)
//   opts.owner: { colour, faction }   opts.status: [{ icon, label, title? }]   opts.factions: mappa o array fazioni (per i nomi)
export function cardEl(card, opts = {}) {
  card = card || {};
  const lang = opts.lang === 'en' ? 'en' : 'it';
  const kind = opts.kind === 'event' ? 'event' : (opts.kind === 'racer' || opts.kind === 'character' ? 'racer' : racerKind(card));
  const size = ['sm', 'md', 'lg'].includes(opts.size) ? opts.size : 'md';
  const el = document.createElement('div');
  el.className = `bp-card bp-k-${kind} bp-sz-${size}`;
  el.dataset.id = card.id == null ? '' : String(card.id);
  el.dataset.kind = kind;
  el.style.setProperty('--bp-k', KIND_COLORS[kind] || PAL.pink);
  const own = opts.owner && (opts.owner.colour || opts.owner.faction) ? opts.owner : null;

  const name = tr(card.name, lang) || String(card.id || '');
  const text = tr(card.text, lang);
  const flavour = tr(card.flavour, lang);

  // testata: nome grande (+ distintivo proprietario)
  const head = mk('div', 'bp-head');
  head.appendChild(mk('span', 'bp-name', name));
  if (own) head.appendChild(ownerBadge(own, opts.factions, lang));
  el.appendChild(head);

  // ritratto / illustrazione
  el.appendChild(svgHolder('div', 'bp-art', portraitSVG(card, kind)));

  if (size !== 'sm' && text) {
    const box = mk('div', 'bp-power');
    box.appendChild(mk('span', 'bp-power-label', kind === 'event' ? LABELS[lang].event : LABELS[lang].power));
    box.appendChild(mk('p', 'bp-power-text', text));
    el.appendChild(box);
  }
  if (size === 'lg' && flavour) el.appendChild(mk('p', 'bp-flavour', flavour));
  if (Array.isArray(opts.status) && opts.status.length) el.appendChild(statusRow(opts.status));

  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', [name, size === 'sm' ? '' : text].filter(Boolean).join(': '));
  return el;
}

export { Grid, emblemKind };
