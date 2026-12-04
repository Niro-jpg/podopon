'use strict';
// Genera data/maps/*.json (arene) e data/zmaps/*.json (mappe zombie) a partire da un quarto di arena (11 colonne x 7 righe) specchiato in orizzontale e verticale.
// Legenda: # muro  = muro basso  B blocco rompibile  ~ acqua/buca  S partenza  P power-up  Z zona nemici  . pavimento
const fs = require('fs');
const path = require('path');

const MAPS = [
  { id: 'yard', en: 'Training Yard', it: 'Cortile', q: [
    '###########',
    '#SZ.......P',
    '#...##.B...',
    '#.P.#...=..',
    '#...B...##.',
    '#S.........',
    '#...=..B...'] },
  { id: 'pillars', en: 'Pillar Hall', it: 'Sala dei Pilastri', q: [
    '###########',
    '#SZ.......P',
    '#.#.#.#.#..',
    '#.....P....',
    '#.#.#.#.#..',
    '#S.........',
    '#.#.#.#.#.P'] },
  { id: 'moat', en: 'Water Cross', it: "Croce d'Acqua", q: [
    '###########',
    '#SZ........',
    '#..B..~~~..',
    '#.....~.P..',
    '#..=..~~~..',
    '#S.....B...',
    '#....B.....'] },
  { id: 'fortress', en: 'Brick Fortress', it: 'Fortezza di Mattoni', q: [
    '###########',
    '#SZ.......P',
    '#...=.....B',
    '#..=..BBBB.',
    '#.....B....',
    '#S....B..P.',
    '#.....B.==='] },
  { id: 'zigzag', en: 'Zigzag Lanes', it: 'Corsie a Zigzag', q: [
    '###########',
    '#SZ.......P',
    '#...#.#....',
    '#.P..#.#...',
    '#..#..#..#.',
    '#S..#..#...',
    '#....#.....'] },
  { id: 'rooms', en: 'Four Rooms', it: 'Quattro Stanze', q: [
    '###########',
    '#SZ...P...#',
    '#..B......#',
    '#.........#',
    '#....P....#',
    '#S.........',
    '#####.#####'] },
  { id: 'maze', en: 'Little Maze', it: 'Piccolo Labirinto', q: [
    '###########',
    '#SZ.#....P.',
    '#.#.#.##.#.',
    '#.#...B..#.',
    '#.####.#...',
    '#S....P.#B.',
    '#.##.#....#'] },
  { id: 'islands', en: 'Islands', it: 'Isole', q: [
    '###########',
    '#SZ..~~...P',
    '#....~~.B..',
    '#.P........',
    '#..~~...#..',
    '#S.~~...#..',
    '#.......B.P'] },
  { id: 'spiral', en: 'Spiral Core', it: 'Cuore a Spirale', q: [
    '###########',
    '#SZ.......P',
    '#.#######..',
    '#.#.....#..',
    '#.#.###.#..',
    '#S..#P..B..',
    '#.###..===.'] },
  { id: 'bunkers', en: 'Bunkers', it: 'Bunker', q: [
    '###########',
    '#SZ.......P',
    '#..==..B...',
    '#..=...B.#.',
    '#.....P..#.',
    '#S..~~...#.',
    '#...~~..B..'] },
];

function expand(q) {
  const rows = [];
  for (let r = 0; r < 13; r++) {
    const qr = q[r <= 6 ? r : 12 - r];
    rows.push(qr + qr.split('').reverse().join(''));
  }
  return rows;
}
const out = path.join(__dirname, '..', 'data', 'maps');
fs.mkdirSync(out, { recursive: true });
for (const m of MAPS) {
  if (m.q.length !== 7 || m.q.some((r) => r.length !== 11)) throw new Error('quarto non valido: ' + m.id);
  const grid = expand(m.q);
  let n = 0;
  const g = grid.map((row) => row.split('').map((c) => (c === 'S' ? String(++n) : c)).join(''));
  fs.writeFileSync(path.join(out, m.id + '.json'), JSON.stringify({ id: m.id, name: { en: m.en, it: m.it }, kind: 'arena', grid: g }, null, 1));
}
console.log(MAPS.length + ' mappe scritte');

// ====================================================================== MAPPE ZOMBIE (50 x 31)
// Dal bordo verso l'interno: 1 muro di bordo, anello esterno di 3 celle (',' terreno, 'Z' nascita nemici),
// muro perimetrale (1 cella) con varchi 'G' larghi 3, arena interna 40x21.
// L'arena interna nasce da un QUARTO 20x11 (alto-sinistra, riga 10 = riga centrale, colonna 19 = colonna centrale
// a sinistra) specchiato in orizzontale e verticale. Gli autori disegnano il quarto con le funzioni di `c`.
// Legenda del quarto: # muro  = muro basso  B blocco rompibile (barricata)  ~ acqua  P power-up  T postazione torretta  . pavimento
// Le partenze (8) sono messe in automatico vicino al centro: (17,8) e (19,9) del quarto.
const ZW = 50, ZH = 31, QW = 20, QH = 11;
const GX0 = 4, GX1 = 45, GY0 = 4, GY1 = 26; // muro perimetrale

const ZMAPS = [
  // piazza aperta con coperture sparse
  { id: 'plaza', en: 'Open Plaza', it: 'Piazza Aperta', gates: { n: [12], w: [10] }, draw(c) {
    c.rect(1, 1, 2, 1, '='); c.set(1, 2, '='); c.rect(11, 1, 13, 1, '='); c.rect(16, 4, 17, 4, '='); c.rect(11, 9, 12, 9, '=');
    c.set(11, 3, '#'); c.set(15, 2, '#'); c.set(2, 9, '#'); c.set(2, 8, '#');
    c.set(12, 4, 'B'); c.set(5, 8, 'B'); c.set(8, 9, 'B'); c.set(15, 5, 'B'); 
    c.set(4, 3, 'T'); c.set(4, 8, 'T');
    c.set(12, 2, 'P'); c.set(9, 8, 'P'); c.set(16, 2, 'P'); c.set(1, 6, 'P');
  } },
  // complesso murato con maschio interno e barricate
  { id: 'compound', en: 'Walled Compound', it: 'Recinto Murato', gates: { n: [12], w: [10] }, draw(c) {
    c.rect(4, 3, 19, 3, '#'); c.rect(6, 3, 8, 3, '.'); // muro del recinto con varco nord
    c.rect(4, 3, 4, 10, '#'); c.rect(4, 4, 4, 6, '.'); // muro ovest con varco ovest
    c.rect(11, 7, 19, 7, '#'); c.rect(13, 7, 15, 7, '.'); c.rect(18, 7, 19, 7, '.'); // maschio: muro nord con due varchi
    c.rect(11, 7, 11, 10, '#'); c.rect(11, 9, 11, 10, '.'); // maschio: muro ovest con varco
    c.set(9, 4, 'B'); c.set(10, 4, 'B'); c.set(5, 9, 'B'); c.set(5, 10, 'B'); c.set(12, 7, 'B'); c.set(17, 7, 'B'); c.set(11, 8, 'B');
    c.set(10, 5, 'T'); c.set(5, 8, 'T');
    c.set(2, 1, 'P'); c.set(2, 9, 'P'); c.set(8, 9, 'P'); c.set(15, 5, 'P');
  } },
  // distretto dei canali: acqua con ponti
  { id: 'canals', en: 'Canal District', it: 'Distretto dei Canali', gates: { n: [12], w: [7] }, draw(c) {
    c.rect(0, 4, 19, 5, '~'); c.rect(4, 4, 8, 5, '.'); c.rect(14, 4, 18, 5, '.'); // canale orizzontale con ponti
    c.rect(9, 0, 10, 10, '~'); c.rect(9, 1, 10, 3, '.'); c.rect(9, 7, 10, 10, '.'); // canale verticale con ponti
    c.set(1, 6, '=');  c.set(3, 6, 'B'); c.set(3, 7, 'B'); c.set(12, 6, 'B'); c.set(16, 3, 'B');
    c.set(11, 3, 'T'); c.set(4, 8, 'T');
    c.set(2, 2, 'P'); c.set(12, 3, 'P'); c.set(2, 8, 'P'); c.set(16, 2, 'P'); c.set(6, 9, 'P');
  } },
  // magazzino: scaffali lunghi e corsie
  { id: 'warehouse', en: 'Warehouse Grid', it: 'Magazzino', gates: { n: [12], w: [11] }, draw(c) {
    for (const [x0, x1] of [[2, 5], [9, 19]]) { c.rect(x0, 3, x1, 4, '='); }
    c.rect(9, 9, 12, 10, '='); c.rect(2, 9, 5, 10, '=');
    c.set(10, 3, 'B'); c.set(14, 4, 'B'); c.set(3, 3, 'B'); c.set(11, 9, 'B'); c.set(3, 10, 'B');
    c.set(11, 5, 'T'); c.set(4, 8, 'T');
    c.set(1, 1, 'P'); c.set(1, 8, 'P'); c.set(7, 1, 'P'); c.set(16, 1, 'P'); c.set(13, 5, 'P');
  } },
  // cimitero: campo di piccole lapidi
  { id: 'graveyard', en: 'Graveyard', it: 'Cimitero', gates: { n: [9, 21], w: [15] }, draw(c) {
    for (const qx of [2, 6, 10, 14, 18]) for (const qy of [1, 4, 7]) { if (qx >= 13 && qy >= 6) continue; c.set(qx, qy, '#'); }
    c.rect(8, 2, 9, 3, 'B'); c.rect(12, 5, 12, 6, '='); c.rect(0, 2, 0, 3, '=');
    c.set(8, 5, 'T'); c.set(12, 5, 'T');
    c.set(4, 2, 'P'); c.set(16, 2, 'P'); c.set(8, 8, 'P'); c.set(12, 9, 'P');
  } },
  // fortezza: due mura concentriche spezzate
  { id: 'citadel', en: 'Broken Citadel', it: 'Cittadella Spezzata', gates: { n: [10], w: [15] }, draw(c) {
    c.rect(3, 3, 19, 3, '#'); c.rect(4, 3, 6, 3, '.'); c.rect(14, 3, 16, 3, '.');
    c.rect(3, 3, 3, 10, '#'); c.rect(3, 8, 3, 10, '.'); c.rect(3, 5, 3, 6, '.');
    c.set(3, 4, '#'); c.set(3, 7, 'B'); c.set(10, 3, 'B'); c.set(18, 3, 'B');
    c.rect(9, 7, 19, 7, '#'); c.rect(13, 7, 15, 7, '.'); c.rect(9, 7, 9, 10, '#'); c.rect(9, 9, 9, 10, '.');
    c.set(10, 7, 'B'); c.set(11, 7, 'B'); c.set(17, 7, 'B'); c.set(9, 8, 'B');
    c.set(8, 5, 'T'); c.set(5, 8, 'T');
    c.set(5, 5, 'P'); c.set(12, 5, 'P'); c.set(1, 1, 'P'); c.set(1, 9, 'P');
  } },
];

function buildZ(m) {
  const q = Array.from({ length: QH }, () => Array(QW).fill('.'));
  const c = {
    set(x, y, ch) { if (x < 0 || y < 0 || x >= QW || y >= QH) throw new Error(`${m.id}: fuori dal quarto ${x},${y}`); q[y][x] = ch; },
    rect(x0, y0, x1, y1, ch) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) c.set(x, y, ch); },
  };
  m.draw(c);
  c.set(17, 8, 'S'); c.set(19, 9, 'S');
  const g = Array.from({ length: ZH }, () => Array(ZW).fill('#'));
  for (let y = 1; y < ZH - 1; y++) for (let x = 1; x < ZW - 1; x++) if (x < GX0 || x > GX1 || y < GY0 || y > GY1) g[y][x] = ',';
  for (let iy = 0; iy < 21; iy++) for (let ix = 0; ix < 40; ix++) g[GY0 + 1 + iy][GX0 + 1 + ix] = q[iy <= 10 ? iy : 20 - iy][ix < 20 ? ix : 39 - ix];
  // varchi: gates.n = x (meta sinistra) -> lati N e S, specchiati; gates.w = y -> lati W ed E, specchiati
  const gates = new Map();
  const add = (side, a) => gates.set(side + a, [side, a]);
  for (const x of m.gates.n) for (const xx of [x, ZW - 1 - x]) { add('n', xx); add('s', xx); }
  for (const y of m.gates.w) for (const yy of [y, ZH - 1 - y]) { add('w', yy); add('e', yy); }
  const gl = [];
  for (const [side, a] of gates.values()) {
    if (side === 'n' || side === 's') { const y = side === 'n' ? GY0 : GY1; for (let x = a - 1; x <= a + 1; x++) g[y][x] = 'G'; gl.push({ side, x: a, y }); } else { const x = side === 'w' ? GX0 : GX1; for (let y = a - 1; y <= a + 1; y++) g[y][x] = 'G'; gl.push({ side, x, y: a }); }
  }
  // zone nemici: angoli, davanti a ogni varco e a meta' fra varchi consecutivi, lungo l'anello (linea centrale, 2 celle dal bordo)
  const R0 = 2, RX1 = ZW - 3, RY1 = ZH - 3; // linea centrale dell'anello: x 2..47, y 2..28
  const WW = RX1 - R0, HH = RY1 - R0, L = 2 * (WW + HH);
  const param = (x, y) => (y === R0 ? x - R0 : x === RX1 ? WW + (y - R0) : y === RY1 ? WW + HH + (RX1 - x) : 2 * WW + HH + (RY1 - y));
  const posAt = (s) => {
    s = ((Math.round(s) % L) + L) % L;
    if (s <= WW) return [R0 + s, R0];
    if (s <= WW + HH) return [RX1, R0 + s - WW];
    if (s <= 2 * WW + HH) return [RX1 - (s - WW - HH), RY1];
    return [R0, RY1 - (s - 2 * WW - HH)];
  };
  const pts = gl.map((o) => (o.side === 'n' ? [o.x, R0] : o.side === 's' ? [o.x, RY1] : o.side === 'w' ? [R0, o.y] : [RX1, o.y]));
  const zs = new Set();
  const zput = (x, y) => { for (const [a, b] of [[x, y], [ZW - 1 - x, y], [x, ZH - 1 - y], [ZW - 1 - x, ZH - 1 - y]]) zs.add(a + ',' + b); };
  for (const [x, y] of [[R0, R0], [RX1, R0], [R0, RY1], [RX1, RY1]]) zput(x, y);
  for (const [x, y] of pts) zput(x, y);
  const ps = pts.map((p) => param(p[0], p[1])).sort((a, b) => a - b);
  for (let i = 0; i < ps.length; i++) { const a = ps[i], b = i + 1 < ps.length ? ps[i + 1] : ps[0] + L; const [x, y] = posAt((a + b) / 2); zput(x, y); }
  for (const k of zs) { const [x, y] = k.split(',').map(Number); g[y][x] = 'Z'; }
  let n = 0;
  const rows = g.map((r) => r.map((ch) => (ch === 'S' ? String(++n) : ch)).join(''));
  return rows;
}

const zout = path.join(__dirname, '..', 'data', 'zmaps');
fs.mkdirSync(zout, { recursive: true });
for (const m of ZMAPS) {
  const grid = buildZ(m);
  fs.writeFileSync(path.join(zout, m.id + '.json'), JSON.stringify({ id: m.id, name: { en: m.en, it: m.it }, kind: 'zombie', grid }, null, 1));
}
console.log(ZMAPS.length + ' mappe zombie scritte');
