// BolognaPunk board3d: stili e prop delle caselle speciali, cancelli, podio, collina di San Luca, segnalini.
// Sistema locale dei prop: origine al centro della casella, y=0 sulla superficie, x lungo il percorso, z verso l'interno
// della curva (il lato esterno e' -z: li' stanno i prop, cosi' il centro resta libero per i corridori).
import { PAL } from './ui.js';
import { Builder } from './geo.js';
import { tree } from './landmarks.js';

const K = { brick: '#c96a4a', brickD: '#a34f35', cream: '#fff4d6', stone: '#d9c9a8', rose: '#e8a79a', dark: '#1b1438', steel: '#7d86a8', steelD: '#5b6490', wood: '#8a5a3a', warm: '#ffd98a', roof: '#a34f35', green: '#2f6b4f', greenL: '#3f8a5a' };
const OZ = -0.98; // z dei prop sul bordo esterno

// ---------------------------------------------------------------- prop (b = lit, n = neon)
function propWorks(b, n) {
  for (const x of [-0.85, 0, 0.85]) {
    b.box(x - 0.34, 0, OZ, 0.07, 0.8, 0.07, K.steelD, { j: 0 }); b.box(x + 0.34, 0, OZ, 0.07, 0.8, 0.07, K.steelD, { j: 0 });
    for (let s = 0; s < 4; s++) { b.box(x - 0.26 + s * 0.175, 0.52, OZ + 0.02, 0.175, 0.12, 0.05, s % 2 ? K.cream : PAL.orange, { j: 0 }); b.box(x - 0.26 + s * 0.175, 0.34, OZ + 0.02, 0.175, 0.12, 0.05, s % 2 ? PAL.orange : K.cream, { j: 0 }); }
    n.box(x, 0.86, OZ, 0.16, 0.14, 0.16, '#ff8a3d', { j: 0 });
  }
  // binario del tram
  for (const dz of [-0.28, 0.0]) b.box(0, 0.0, OZ + 0.5 + dz, 2.1, 0.05, 0.07, K.steel, { j: 0 });
  for (let i = 0; i < 6; i++) b.box(-0.95 + i * 0.38, 0.0, OZ + 0.36, 0.1, 0.04, 0.5, K.wood, { j: 0 });
  b.cone(1.02, 0.0, OZ + 0.55, 0.3, 0.45, 0.3, PAL.orange, { seg: 5, j: 0 });
  return {};
}
function propPortico(b, n) {
  b.box(0, 0, OZ - 0.1, 2.3, 1.5, 0.3, K.rose);
  b.prism(0, 1.5, OZ - 0.1, 2.35, 0.45, 0.45, K.roof);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.74;
    b.box(x, 0, OZ + 0.07, 0.5, 0.82, 0.06, K.dark, { j: 0 });
    b.cyl(x, 0.82, OZ + 0.07, 0.5, 0.06, 0.5, K.dark, { rx: Math.PI / 2, seg: 8, j: 0 });
  }
  for (const x of [-1.1, -0.37, 0.37, 1.1]) b.box(x, 0, OZ + 0.1, 0.12, 1.2, 0.18, K.stone, { j: 0 });
  n.box(0, 1.28, OZ + 0.1, 2.2, 0.05, 0.05, PAL.pink, { j: 0 });
  return {};
}
function propOsteria(b, n) {
  b.box(-0.1, 0.55, OZ, 1.0, 0.08, 0.6, K.wood);
  for (const [x, z] of [[-0.55, -0.22], [0.35, -0.22], [-0.55, 0.22], [0.35, 0.22]]) b.box(x, 0, OZ + z, 0.07, 0.55, 0.07, K.wood, { j: 0 });
  b.cyl(-0.35, 0.63, OZ, 0.24, 0.42, 0.24, '#c97a2a', { seg: 7 });
  b.cyl(-0.35, 1.05, OZ, 0.14, 0.1, 0.14, '#c97a2a', { seg: 7, j: 0 });
  b.cyl(0.05, 0.63, OZ + 0.05, 0.16, 0.26, 0.16, '#cfe8ff', { seg: 6, j: 0 });
  b.cyl(0.3, 0.63, OZ - 0.05, 0.16, 0.26, 0.16, '#ff6b9a', { seg: 6, j: 0 });
  for (const x of [-0.7, 0.55]) b.cyl(x, 0, OZ - 0.45, 0.4, 0.38, 0.4, K.brickD, { seg: 6 });
  b.box(0.95, 0, OZ - 0.15, 0.08, 1.8, 0.08, K.steelD, { j: 0 });
  n.box(0.95, 1.55, OZ - 0.15, 0.3, 0.3, 0.3, '#ffd43b', { j: 0 });
  return {};
}
function propTower(b, n) {
  const x = -0.35;
  b.box(x, 0, OZ, 0.8, 0.5, 0.8, K.brickD);
  b.box(x, 0.5, OZ, 0.66, 2.0, 0.66, K.brick);
  for (let i = 0; i < 3; i++) b.box(x, 0.9 + i * 0.5, OZ, 0.72, 0.07, 0.72, K.brickD, { j: 0 });
  b.box(x, 2.5, OZ, 0.9, 0.2, 0.9, K.brickD);
  b.pyr(x, 2.7, OZ, 0.7, 0.55, 0.7, K.roof);
  for (let i = 0; i < 3; i++) n.box(x, 0.8 + i * 0.55, OZ + 0.34, 0.12, 0.26, 0.04, K.warm, { j: 0 });
  // torre pendente
  for (let i = 0; i < 5; i++) b.box(0.65 + i * 0.04, i * 0.4, OZ, 0.6, 0.42, 0.6, i % 2 ? K.brickD : K.brick);
  b.pyr(0.85, 2.0, OZ, 0.55, 0.4, 0.55, K.roof);
  n.box(x, 3.25, OZ, 0.06, 0.3, 0.06, PAL.pink, { j: 0 });
  return {};
}
function propRiver(b, n) {
  b.box(0, 0, OZ + 0.05, 2.3, 0.1, 0.9, K.stone, { j: 0 });
  n.box(0, 0.1, OZ + 0.05, 2.1, 0.04, 0.7, '#2a5fa8', { j: 0 });
  const w = new Builder(61);
  for (let i = -2; i <= 2; i++) w.box(i * 0.42, 0.15, OZ + 0.05 + (i % 2 ? 0.15 : -0.15), 0.3, 0.04, 0.07, '#bfe8ff', { j: 0 });
  b.box(1.05, 0, OZ + 0.55, 0.35, 0.18, 0.35, K.stone, { j: 0 });
  return { movers: [{ b: w, lit: false, kind: 'wave' }] };
}
function propBike(b, n) {
  const R = '#e0182d', D = '#1b1438';
  b.box(0.0, 0.34, OZ, 1.2, 0.2, 0.22, R, { j: 0 });
  b.box(0.35, 0.52, OZ, 0.5, 0.28, 0.24, R, { j: 0 });
  b.box(-0.3, 0.52, OZ, 0.4, 0.1, 0.22, D, { j: 0 });
  b.cyl(-0.55, 0.0, OZ, 0.52, 0.2, 0.52, D, { rx: Math.PI / 2, seg: 8, j: 0 });
  b.cyl(0.6, 0.0, OZ, 0.52, 0.2, 0.52, D, { rx: Math.PI / 2, seg: 8, j: 0 });
  b.box(0.7, 0.6, OZ, 0.06, 0.4, 0.5, K.steelD, { j: 0 });
  n.box(0.75, 0.72, OZ, 0.14, 0.12, 0.14, '#fff4d6', { j: 0 });
  n.box(-0.7, 0.45, OZ, 0.1, 0.1, 0.1, '#ff3050', { j: 0 });
  n.box(0, 0.05, OZ + 0.55, 1.6, 0.03, 0.06, '#ff3050', { j: 0 });
  return {};
}
function propStadium(b, n) {
  for (const x of [-0.95, 0.95]) {
    b.box(x, 0, OZ, 0.1, 2.5, 0.1, K.steelD, { j: 0 });
    n.box(x, 2.5, OZ + 0.05, 0.62, 0.34, 0.22, '#fffbe0', { j: 0 });
  }
  for (let t = 0; t < 3; t++) b.box(0, t * 0.3, OZ - 0.25 + t * 0.3 - 0.3, 1.5, 0.3, 0.3, t % 2 ? '#8a7cc2' : '#a79ad8');
  n.box(0, 0.02, OZ + 0.4, 1.5, 0.03, 0.4, '#3fae63', { j: 0 });
  n.box(0, 0.045, OZ + 0.4, 0.05, 0.02, 0.4, '#ffffff', { j: 0 });
  return {};
}
function propUni(b, n) {
  const cols = ['#ff6b9a', '#5ad1ff', '#ffd43b', '#63e6a5'];
  for (let i = 0; i < 4; i++) b.box(-0.3 + (i % 2) * 0.08, i * 0.24, OZ, 0.95 - i * 0.05, 0.24, 0.62, cols[i], { ry: i * 0.25 });
  b.box(0.8, 0, OZ, 0.3, 1.5, 0.3, K.stone);
  b.box(0.8, 1.5, OZ, 0.46, 0.16, 0.46, K.stone, { j: 0 });
  n.box(-0.3, 1.1, OZ, 0.5, 0.1, 0.5, PAL.cyan, { j: 0 });
  return {};
}
function propGem(b, n, col, col2) {
  n.pyr(0, 0.75, OZ, 0.6, 0.55, 0.6, col, { j: 0 });
  n.pyr(0, 0.2, OZ, 0.6, 0.55, 0.6, col2 || col, { rx: Math.PI, j: 0 });
  b.cyl(0, 0, OZ, 0.5, 0.12, 0.5, K.steelD, { seg: 6, j: 0 });
  return { anim: 'spin', animY: 0.5, animZ: OZ };
}
function propSwap(b, n) {
  n.pyr(-0.45, 0.75, OZ, 0.5, 0.45, 0.5, PAL.pink, { j: 0 }); n.pyr(-0.45, 0.2, OZ, 0.5, 0.45, 0.5, PAL.pink, { rx: Math.PI, j: 0 });
  n.pyr(0.45, 0.75, OZ, 0.5, 0.45, 0.5, PAL.cyan, { j: 0 }); n.pyr(0.45, 0.2, OZ, 0.5, 0.45, 0.5, PAL.cyan, { rx: Math.PI, j: 0 });
  b.cyl(0, 0, OZ, 1.5, 0.1, 0.6, K.steelD, { seg: 8, j: 0 });
  return { anim: 'spin', animY: 0.5, animZ: OZ };
}
function propPortal(b, n) {
  const R = 0.8, cy = 0.95;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.box(Math.cos(a) * R, cy + Math.sin(a) * R - 0.12, OZ, 0.62, 0.24, 0.24, k % 2 ? '#5b6490' : '#7d86a8', { rz: a + Math.PI / 2, j: 0 });
  }
  n.cyl(0, cy, OZ, 1.3, 0.05, 1.3, PAL.cyan, { rx: Math.PI / 2, seg: 10, j: 0 });
  b.box(0, 0, OZ, 1.6, 0.12, 0.5, K.steelD, { j: 0 });
  return { anim: 'pulse' };
}
function propCage(b, n) {
  const steel = '#9aa3c8';
  for (let i = 0; i < 6; i++) b.box(-0.6 + i * 0.24, 0, OZ, 0.07, 1.3, 0.07, steel, { j: 0 });
  b.box(0, 1.3, OZ, 1.5, 0.1, 0.5, K.steelD, { j: 0 });
  b.box(0, 0, OZ, 1.5, 0.08, 0.5, K.steelD, { j: 0 });
  n.box(0, 1.45, OZ, 0.14, 0.14, 0.14, '#ff3050', { j: 0 });
  return {};
}
function propChev(b, n, col, dir) {
  for (const x of [-0.5, 0.35]) {
    const tip = x + dir * 0.36;
    for (const sg of [-1, 1]) n.box((tip + (x - dir * 0.36)) / 2, 0.02, sg * 0.34, 1.0, 0.04, 0.2, col, { ry: sg * dir * Math.PI / 4, j: 0 });
  }
  return { pathFrame: true };
}
function propQuestion(b, n) {
  b.box(0, 0.5, OZ, 0.95, 0.95, 0.95, '#ffd43b');
  const P = ['###', '..#', '.#.', '...', '.#.'];
  P.forEach((r, y) => { for (let x = 0; x < 3; x++) if (r[x] === '#') n.box((x - 1) * 0.18, 0.5 + 0.17 + (4 - y) * 0.17 - 0.1, OZ + 0.49, 0.16, 0.16, 0.04, '#1b1438', { j: 0 }); });
  return { anim: 'bob', animY: 0.5 };
}

function propRails(b, n) {
  for (const z of [-0.45, 0.45]) b.box(0, 0.0, z, 2.15, 0.07, 0.08, K.steel, { j: 0 });
  for (let i = 0; i < 6; i++) b.box(-0.95 + i * 0.38, 0.0, 0, 0.12, 0.05, 1.2, K.wood, { j: 0 });
  n.box(0.0, 0.08, 0, 1.4, 0.03, 0.12, '#ff6b9a', { j: 0 });
  for (const sg of [-1, 1]) n.box(0.75, 0.09, sg * 0.2, 0.5, 0.03, 0.1, '#ff6b9a', { ry: sg * Math.PI / 4, j: 0 });
  return { pathFrame: true };
}
function propSign(b, n) {
  b.box(-0.3, 0, OZ, 0.09, 2.0, 0.09, K.steelD, { j: 0 });
  b.box(-0.3, 1.3, OZ, 0.9, 0.9, 0.08, '#2f5f9f');
  const P = ['.#.', '###', '.#.', '#.#'];
  P.forEach((r, y) => { for (let x = 0; x < 3; x++) if (r[x] === '#') n.box(-0.3 + (x - 1) * 0.2, 1.2 + (3 - y) * 0.17, OZ + 0.06, 0.16, 0.16, 0.04, '#fff4d6', { j: 0 }); });
  for (let i = 0; i < 4; i++) b.box(0.4 + i * 0.12, 0, OZ + 0.3, 0.1, 0.35, 0.1, i % 2 ? K.cream : PAL.orange, { j: 0 }); // paletti
  return {};
}
// stili per parola chiave (id + nomi + icona): ordine = priorita'
export const STYLES = [
  { key: 'rails', re: /binari|rails|tram tracks/, color: '#ff6b9a', glyph: 'rails', prop: propRails },
  { key: 'sign', re: /t-?days|pedestrian|pedon/, color: '#4f9bff', glyph: 'walk', prop: propSign },
  { key: 'works', re: /tram|works|cantier|lavori|barrier|transenn|construction|umarell/, color: '#ff8a3d', glyph: 'works', prop: propWorks },
  { key: 'portico', re: /portic|arcad|colonn/, color: '#e8a79a', glyph: 'arch', prop: propPortico },
  { key: 'osteria', re: /oster|taver|\binn\b|jug|table|tortell|mensa|\bpub\b|food|wine|vino|lambrusco|sagra|trattor|tagliatell|mortadell|cibo/, color: '#ffd43b', glyph: 'jug', prop: propOsteria },
  { key: 'tower', re: /tower|torre|torri|asinell|garisend/, color: '#c96a4a', glyph: 'tower', prop: propTower },
  { key: 'river', re: /river|fium|\breno\b|canal|navile|water|wave|\bonde?\b|acqua|alluv|waves|piena/, color: '#5ad1ff', glyph: 'wave', prop: propRiver },
  { key: 'bike', re: /factory|fabbric|moto|bike|ducat|rider|scooter|garage|officina|motor|bici/, color: '#e0182d', glyph: 'bike', prop: propBike },
  { key: 'stadium', re: /stadi|arena|flood|derby|match|partita|calcio|tifo|concert|\blight|faro|fari|reflett/, color: '#3fae63', glyph: 'light', prop: propStadium },
  { key: 'uni', re: /univers|book|libr|studi|esam|exam|scuol|\baula|biblio|thesis|laure|school/, color: '#4f7dff', glyph: 'book', prop: propUni },
  { key: 'stuck', re: /stuck|jail|prison|wait|lost|trap|cage|blocc|fermo|sleep|nap|queue|\bcoda\b|prigion|traffic|jam|skip|salta|turn lost/, color: '#9aa3c8', glyph: 'cage', prop: propCage },
  { key: 'back', re: /back|retreat|indietro|slide|slip|scivol|setback|regress|backward|pothole|buca|lose|perd/, color: '#ff3050', glyph: 'back', prop: (b, n) => propChev(b, n, '#ff3050', -1) },
  { key: 'boost', re: /boost|ahead|forward|advance|avanti|speed|fast|double|raddopp|jump|turbo|accel|sprint|tailwind|spinta|skate|dash/, color: '#63e6a5', glyph: 'boost', prop: (b, n) => propChev(b, n, '#63e6a5', 1) },
  { key: 'portal', re: /portal|teleport|shortcut|scorciat|\bbus\b|taxi|metro|train|treno|stazion|station|passage|warp/, color: '#5ad1ff', glyph: 'portal', prop: propPortal },
  { key: 'swap', re: /swap|scambio|exchange|switch|invert/, color: '#c9a0ff', glyph: 'swap', prop: propSwap },
  { key: 'star', re: /star|bonus|gift|lucky|treasure|premio|dono|reward|tesor|fortuna|surprise|power|poter/, color: '#ffd43b', glyph: 'star', prop: (b, n) => propGem(b, n, '#ffd43b', '#ff8a3d') },
];
export const GENERIC_STYLE = { key: 'generic', color: '#ff6b9a', glyph: 'question', prop: propQuestion };
export const START_STYLE = { key: 'start', color: '#63e6a5', glyph: 'gate' };
export const FINISH_STYLE = { key: 'finish', color: '#ffd43b', glyph: 'flag' };

export function styleFor(kindId, def) {
  if (kindId === 'start') return START_STYLE;
  if (kindId === 'finish') return FINISH_STYLE;
  const txt = [kindId, def && def.icon, def && def.name && (typeof def.name === 'string' ? def.name : (def.name.en + ' ' + def.name.it))].join(' ').toLowerCase();
  for (const s of STYLES) if (s.re.test(txt)) return s;
  return GENERIC_STYLE;
}

// ---------------------------------------------------------------- cancello (fronte = +x lungo il percorso)
export function buildGate(b, n, color, finish) {
  const hw = 1.85, H = 3.1;
  for (const z of [-hw, hw]) { b.box(0, 0, z, 0.26, H, 0.26, "#4a3d86"); b.box(0, H - 0.1, z, 0.5, 0.2, 0.5, '#2d2357', { j: 0 }); n.box(0, 0.4, z + (z < 0 ? -0.18 : 0.18), 0.1, H - 0.8, 0.05, color, { j: 0 }); }
  b.box(0, H, 0, 0.5, 0.45, hw * 2 + 0.5, '#2d2357');
  const cells = 9;
  for (let i = 0; i < cells; i++) {
    const z = -hw + 0.1 + (i + 0.5) * ((hw * 2 - 0.2) / cells);
    n.box(0.27, H + 0.05, z, 0.04, 0.17, (hw * 2 - 0.2) / cells - 0.02, (i % 2 === 0) ? color : '#1b1438', { j: 0 });
    n.box(0.27, H + 0.24, z, 0.04, 0.17, (hw * 2 - 0.2) / cells - 0.02, (i % 2 === 0) ? '#1b1438' : (finish ? '#fff4d6' : color), { j: 0 });
  }
  // bandierine
  for (const z of [-hw, hw]) { b.box(0, H + 0.45, z, 0.06, 0.8, 0.06, '#9aa3c8', { j: 0 }); n.box(0.0, H + 1.0, z + (z < 0 ? 0.25 : -0.25), 0.04, 0.3, 0.45, color, { j: 0 }); }
  if (finish) {
    // tappeto d'arrivo a scacchi
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) n.box(-0.2 + j * 0.4, 0.0, -1.0 + i * 0.5, 0.4, 0.03, 0.5, (i + j) % 2 ? '#fff4d6' : '#1b1438', { j: 0 });
  }
}

// ---------------------------------------------------------------- podio (3 gradini, y=0 a livello del piano)
export const PODIUM = [
  { place: 1, h: 1.15, col: '#ffd43b', dx: 0 },
  { place: 2, h: 0.8, col: '#cfd6ea', dx: -1.3 },
  { place: 3, h: 0.55, col: '#d98a4a', dx: 1.3 },
];
export function buildPodium(b, n) {
  for (const p of PODIUM) {
    b.box(p.dx, 0, 0, 1.2, p.h, 1.2, p.col);
    n.box(p.dx, p.h, 0.0, 1.0, 0.04, 1.0, '#ffffff', { j: 0 });
    n.box(p.dx, p.h * 0.5, 0.62, 0.3, 0.3, 0.04, '#1b1438', { j: 0 });
  }
}

// ---------------------------------------------------------------- collina di San Luca (mesa a terrazze + santuario)
export function buildHillTop(b, n, hill) {
  // terrazze
  const layers = 8;
  for (let k = 0; k < layers; k++) {
    const r = 3.7 - k * 0.05;
    b.cyl(hill.cx, (k * hill.H) / layers, hill.cz, r * 2, hill.H / layers + 0.02, r * 2, ['#2f6b4f', '#3f8a5a', '#4fa86a'][k % 3], { seg: 12 });
  }
  const y = hill.H;
  // santuario rotondo con cupola
  const sx = hill.cx, sz = hill.cz;
  b.cyl(sx, y, sz, 3.0, 1.5, 3.0, K.cream, { seg: 10 });
  b.cyl(sx, y + 1.5, sz, 3.3, 0.2, 3.3, K.rose, { seg: 10 });
  b.dome(sx, y + 1.7, sz, 2.8, 1.5, 2.8, '#dd8560', { seg: 10 });
  b.cyl(sx, y + 3.15, sz, 0.5, 0.5, 0.5, K.cream, { seg: 6 });
  n.box(sx, y + 3.65, sz, 0.12, 0.6, 0.12, PAL.yellow, { j: 0 });
  n.box(sx, y + 3.95, sz, 0.4, 0.12, 0.12, PAL.yellow, { j: 0 });
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4; n.box(sx + Math.cos(a) * 1.52, y + 0.5, sz + Math.sin(a) * 1.52, 0.24, 0.42, 0.24, K.warm, { j: 0 }); }
  // cipressi sul bordo
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 2.0; b.cone(sx + Math.cos(a) * 2.9, y, sz + Math.sin(a) * 3.1, 0.5, 1.7, 0.5, '#1f5a3e', { seg: 5 }); }
}

// pilastri sotto le caselle della salita + portico sul lato esterno
export function buildHillSupport(b, n, pts, hill) {
  pts.forEach((p, idx) => {
    if (p.y < 0.4) return;
    const ang = Math.atan2(p.z - hill.cz, p.x - hill.cx);
    b.box(p.x, 0, p.z, 1.5, p.y, 1.5, '#d9c9a8', { ry: -ang });
    // arco sul lato esterno
    const sd = Math.sin(ang) <= 0 ? 1 : -1; // portico dal lato lontano dalla camera: non copre le caselle
    const ox = p.x + Math.cos(ang) * 1.5 * sd, oz = p.z + Math.sin(ang) * 1.5 * sd;
    const ry = -ang + Math.PI / 2;
    const tx = Math.cos(ang + Math.PI / 2), tz = Math.sin(ang + Math.PI / 2); // tangente
    for (const s of [-1, 1]) b.box(ox + tx * s * 0.9, p.y + 0.3, oz + tz * s * 0.9, 0.2, 1.3, 0.2, '#e8a79a', { j: 0, ry });
    b.box(ox, p.y + 1.45, oz, 2.0, 0.2, 0.34, '#c96a4a', { ry });
    b.box(ox, p.y + 1.62, oz, 2.1, 0.07, 0.42, '#a34f35', { ry, j: 0 });
    n.box(ox, p.y + 1.35, oz, 1.0, 0.05, 0.05, PAL.pink, { ry, j: 0 });
  });
}

// ---------------------------------------------------------------- segnalini generici
export function buildToken(kind) {
  const b = new Builder(91), n = new Builder(92);
  if (/dog|cane|can\b/i.test(kind)) {
    b.box(0, 0.38, 0, 0.62, 0.34, 0.3, '#a0662f'); b.box(0.36, 0.52, 0, 0.3, 0.3, 0.28, '#b97a3a'); b.box(0.52, 0.5, 0, 0.14, 0.12, 0.2, '#1b1438', { j: 0 });
    b.box(0.28, 0.8, -0.1, 0.1, 0.18, 0.08, '#7a4a20', { j: 0 }); b.box(0.28, 0.8, 0.1, 0.1, 0.18, 0.08, '#7a4a20', { j: 0 });
    for (const [x, z] of [[-0.2, -0.1], [-0.2, 0.1], [0.2, -0.1], [0.2, 0.1]]) b.box(x, 0, z, 0.09, 0.4, 0.09, '#7a4a20', { j: 0 });
    b.box(-0.42, 0.55, 0, 0.3, 0.07, 0.07, '#7a4a20', { rz: 0.5, j: 0 });
    n.box(0.43, 0.6, 0.0, 0.05, 0.05, 0.05, '#ff3050', { j: 0 });
  } else {
    n.pyr(0, 0.45, 0, 0.5, 0.45, 0.5, '#ff6b9a', { j: 0 }); n.pyr(0, 0.0, 0, 0.5, 0.45, 0.5, '#c9a0ff', { rx: Math.PI, j: 0 });
  }
  return { b, n };
}
export { tree };
