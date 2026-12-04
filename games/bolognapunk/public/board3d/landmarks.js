// BolognaPunk board3d: monumenti low-poly per ogni zona + pedine + cantiere del tram.
// Sistema di coordinate locale: il piano della zona e' 8.4 x 8.4 centrato in (0,0), suolo a y=0, il fronte (verso la camera) e' +z.
// I monumenti stanno nella parte posteriore (z da -4 a +1.2, x da -4 a +2.4); la fascia davanti (z > 1.4) e' riservata alle pedine,
// l'angolo x > 3 serve al cantiere. Ogni funzione disegna su b (luce, ombreggiata) e n (neon, senza luce) e restituisce
// l'altezza consigliata per l'etichetta DOM.
import { PAL } from './ui.js';
import { Builder } from './geo.js';

const K = {
  brick: '#c96a4a', brickD: '#a34f35', brickL: '#dd8560', cream: '#fff4d6', stone: '#d9c9a8', rose: '#e8a79a', dark: '#1b1438',
  glass: '#2f5f9f', glassD: '#244a80', steel: '#7d86a8', steelD: '#5b6490', wood: '#8a5a3a', green: '#2f6b4f', greenL: '#3f8a5a',
  greenD: '#1f5a3e', roof: '#a34f35', warm: '#ffd98a', ochre: '#d9a35a',
};
const LAMP = ['#ff6b9a', '#5ad1ff', '#ffd43b', '#63e6a5'];

// finestre: file di finestrelle su una faccia (face 'z' = rivolta a +z, 'x' = rivolta a +x). Alcune accese (neon), le altre scure.
function wins(b, n, face, cx, y0, cz, cols, rows, dx, dy, lit = 0.55, colors = [K.warm, K.warm, K.cream, PAL.cyan], ws = 0.26) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const o = (c - (cols - 1) / 2) * dx;
      const x = face === 'z' ? cx + o : cx, z = face === 'z' ? cz : cz + o, y = y0 + r * dy;
      const on = b.rnd() < lit;
      const col = colors[Math.floor(b.rnd() * colors.length)];
      const wx = face === 'z' ? ws : 0.06, wz = face === 'z' ? 0.06 : ws;
      if (on) n.box(x + (face === 'x' ? 0.03 : 0), y, z + (face === 'z' ? 0.03 : 0), wx, ws * 1.25, wz, col, { j: 0 });
      else b.box(x + (face === 'x' ? 0.03 : 0), y, z + (face === 'z' ? 0.03 : 0), wx, ws * 1.25, wz, K.dark, { j: 0 });
    }
  }
}

// portico: aperture scure ad arco sulla faccia +z di un muro
function arches(b, cx, y, z, count, bay, h, color = K.dark) {
  for (let i = 0; i < count; i++) {
    const x = cx + (i - (count - 1) / 2) * bay;
    b.box(x, y, z + 0.03, bay * 0.62, h * 0.7, 0.06, color, { j: 0 });
    b.cyl(x, y + h * 0.7, z + 0.03, bay * 0.62, 0.06, bay * 0.62, color, { rx: Math.PI / 2, seg: 8, j: 0 });
  }
}

export function lamp(b, n, x, z, col = PAL.pink, h = 1.5) {
  b.box(x, 0, z, 0.12, h, 0.12, K.steelD, { j: 0 });
  n.box(x, h, z, 0.34, 0.2, 0.34, col, { j: 0 });
}

export function tree(b, x, z, s = 1) {
  b.box(x, 0, z, 0.16 * s, 0.5 * s, 0.16 * s, K.wood, { j: 0 });
  b.cone(x, 0.4 * s, z, 0.8 * s, 1.0 * s, 0.8 * s, K.greenL, { seg: 5 });
}

// ---------------------------------------------------------------- monumenti
function duetorri(b, n, c) {
  // basso corpo di portici sul retro
  b.box(-1.0, 0, -3.5, 6.6, 1.1, 0.9, K.stone);
  b.prism(-1.0, 1.1, -3.5, 6.6, 0.5, 1.0, K.brickD);
  arches(b, -1.0, 0, -3.04, 8, 0.8, 1.1);
  // Asinelli: alta e dritta
  const ax = -2.2, az = -2.0;
  b.box(ax, 0, az, 1.4, 1.2, 1.4, K.brickD);
  b.box(ax, 1.2, az, 1.2, 6.6, 1.2, K.brick);
  for (let i = 0; i < 6; i++) b.box(ax, 1.9 + i * 1.1, az, 1.3, 0.12, 1.3, K.brickD, { j: 0 });
  b.box(ax, 7.8, az, 1.7, 0.45, 1.7, K.brickD);
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) b.box(ax + dx, 8.25, az + dz, 0.3, 0.3, 0.3, K.brickD, { j: 0 });
  b.pyr(ax, 8.25, az, 1.2, 0.9, 1.2, K.roof);
  for (let i = 0; i < 5; i++) n.box(ax, 2.2 + i * 1.15, az + 0.62, 0.2, 0.34, 0.06, K.warm, { j: 0 });
  n.box(ax, 9.0, az, 0.1, 0.5, 0.1, PAL.pink, { j: 0 });
  // Garisenda: corta e pendente
  const gx = 0.5, gz = -2.1;
  b.box(gx, 0, gz, 1.5, 0.8, 1.5, K.brickD);
  for (let i = 0; i < 8; i++) {
    b.box(gx + i * 0.07, 0.8 + i * 0.5, gz, 1.3 - i * 0.015, 0.52, 1.3 - i * 0.015, i % 3 === 0 ? K.brickD : K.brick);
    if (i > 0 && i % 2 === 0) n.box(gx + i * 0.07, 0.95 + i * 0.5, gz + 0.66, 0.2, 0.3, 0.06, K.warm, { j: 0 });
  }
  b.box(gx + 0.56, 4.8, gz, 1.5, 0.35, 1.5, K.brickD);
  b.pyr(gx + 0.56, 5.15, gz, 1.1, 0.55, 1.1, K.roof);
  // ponte neon tra le torri
  n.box((ax + gx + 0.3) / 2, 0.08, -0.4, 5, 0.04, 0.12, PAL.cyan, { j: 0 });
  return 6.4;
}

function piazza(b, n) {
  // lastricato a scacchi
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) b.box(-3.0 + i * 1.2, 0, -1.0 + j * 0.9, 1.2, 0.04, 0.9, '#5b4a9c', { j: 0 });
  // San Petronio: facciata a meta' rivestita e a meta' in mattoni
  b.box(-1.7, 0, -2.7, 4.6, 2.3, 2.6, K.brick);
  b.prism(-1.7, 2.3, -2.7, 4.6, 0.9, 2.6, K.roof);
  b.box(-1.7, 0, -1.36, 4.6, 1.3, 0.12, K.rose);
  b.box(-1.7, 1.3, -1.36, 4.6, 0.12, 0.14, K.stone, { j: 0 });
  b.box(-1.7, 1.42, -1.38, 3.2, 1.0, 0.1, K.brickL);
  b.box(-1.7, 2.4, -1.4, 1.6, 0.5, 0.1, K.brickL);
  for (const px of [-2.9, -1.7, -0.5]) {
    b.box(px, 0, -1.28, 0.7, 1.0, 0.08, K.dark, { j: 0 });
    b.cyl(px, 1.0, -1.28, 0.7, 0.08, 0.7, K.dark, { rx: Math.PI / 2, seg: 8, j: 0 });
  }
  n.cyl(-1.7, 1.75, -1.3, 0.55, 0.05, 0.55, PAL.pink, { rx: Math.PI / 2, seg: 8, j: 0 });
  // campanile e torre dell'orologio
  b.box(0.95, 0, -2.9, 0.9, 3.4, 0.9, K.brickD);
  b.pyr(0.95, 3.4, -2.9, 1.1, 0.9, 1.1, K.roof);
  n.box(0.95, 2.6, -2.43, 0.3, 0.3, 0.06, K.warm, { j: 0 });
  // fontana del Nettuno
  b.cyl(1.7, 0, 0.0, 1.9, 0.4, 1.9, K.stone, { seg: 10 });
  n.cyl(1.7, 0.4, 0.0, 1.6, 0.05, 1.6, PAL.cyan, { seg: 10, j: 0 });
  b.cyl(1.7, 0.4, 0.0, 0.3, 0.9, 0.3, K.stone, { seg: 6 });
  b.box(1.7, 1.3, 0.0, 0.34, 0.6, 0.3, '#3a6a5a');
  b.box(1.95, 1.25, 0.0, 0.05, 0.9, 0.05, K.stone, { j: 0 });
  return 4.3;
}

function sanluca(b, n) {
  // collina a gradoni
  b.box(0, 0, -1.4, 8.0, 0.8, 5.2, K.green);
  b.box(-0.2, 0.8, -2.0, 6.6, 0.8, 4.0, K.greenL);
  b.box(-0.4, 1.6, -2.7, 5.0, 0.8, 2.6, '#4fa86a');
  // portico che sale: arcate a quote crescenti
  const N = 7;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const x = 1.9 - t * 2.4, z = 1.0 - t * 3.4, y = t * 2.4;
    b.box(x - 0.34, y, z, 0.14, 0.9, 0.2, K.rose, { j: 0 });
    b.box(x + 0.34, y, z, 0.14, 0.9, 0.2, K.rose, { j: 0 });
    b.box(x, y + 0.85, z, 0.84, 0.16, 0.34, K.brick);
    b.box(x, y + 1.0, z, 0.9, 0.06, 0.4, K.roof, { j: 0 });
    n.box(x, y + 0.8, z + 0.02, 0.4, 0.05, 0.05, PAL.pink, { j: 0 });
  }
  // santuario rotondo con cupola
  const sx = -1.0, sy = 2.4, sz = -2.8;
  b.cyl(sx, sy, sz, 2.4, 1.3, 2.4, K.cream, { seg: 10 });
  b.cyl(sx, sy + 1.3, sz, 2.6, 0.18, 2.6, K.rose, { seg: 10 });
  b.dome(sx, sy + 1.45, sz, 2.2, 1.2, 2.2, K.brickL, { seg: 10 });
  b.cyl(sx, sy + 2.6, sz, 0.35, 0.4, 0.35, K.cream, { seg: 6 });
  n.box(sx, sy + 3.0, sz, 0.1, 0.5, 0.1, PAL.yellow, { j: 0 });
  n.box(sx, sy + 3.25, sz, 0.34, 0.1, 0.1, PAL.yellow, { j: 0 });
  for (let i = 0; i < 5; i++) n.box(sx + Math.cos(i * 1.2 + 1.4) * 1.2, sy + 0.5, sz + Math.sin(i * 1.2 + 1.4) * 1.2, 0.2, 0.34, 0.2, K.warm, { j: 0 });
  tree(b, 3.4, -2.8, 1.1); tree(b, 3.2, -0.6, 0.9); tree(b, -3.5, -0.6, 1.0);
  return 6.0;
}

function colli(b, n) {
  const hill = (x, z, w, d, lay) => {
    for (let i = 0; i < lay; i++) b.box(x, i * 0.7, z, w - i * 1.0, 0.72, d - i * 0.8, [K.green, K.greenL, '#4fa86a'][i % 3]);
  };
  hill(-2.2, -2.3, 3.8, 3.4, 3);
  hill(1.0, -2.6, 3.0, 2.8, 2);
  hill(-0.6, 0.0, 2.2, 1.6, 2);
  // cipressi
  for (const [x, z, y, s] of [[-2.9, -2.3, 2.1, 1.4], [-1.4, -3.0, 0.7, 1.2], [1.2, -2.8, 1.4, 1.3], [2.1, -2.3, 0.7, 1.0], [-1.0, 0.1, 1.4, 1.0], [0.0, -0.1, 1.4, 0.9], [-3.4, -0.4, 0, 1.1]]) {
    b.cone(x, y, z, 0.55 * s, 1.9 * s, 0.55 * s, K.greenD, { seg: 5 });
  }
  // villa sulla cima
  b.box(-1.9, 2.1, -2.3, 1.4, 0.8, 1.0, K.cream);
  b.pyr(-1.9, 2.9, -2.3, 1.8, 0.7, 1.4, K.roof);
  n.box(-1.9, 2.3, -1.78, 0.22, 0.3, 0.06, K.warm, { j: 0 });
  n.box(-1.5, 2.3, -1.78, 0.22, 0.3, 0.06, K.warm, { j: 0 });
  // casetta in basso
  b.box(1.5, 1.4, -2.6, 0.9, 0.6, 0.8, K.stone);
  b.pyr(1.5, 2.0, -2.6, 1.2, 0.5, 1.0, K.roof);
  return 4.2;
}

function stazione(b, n) {
  // fabbricato viaggiatori con torre dell'orologio
  b.box(-0.8, 0, -3.0, 5.8, 1.6, 1.6, K.stone);
  b.box(-0.8, 1.6, -3.0, 6.0, 0.18, 1.8, K.brickD);
  arches(b, -0.8, 0, -2.18, 7, 0.78, 1.0);
  b.box(-0.8, 1.6, -3.0, 1.3, 1.8, 1.3, K.brick);
  b.pyr(-0.8, 3.4, -3.0, 1.6, 0.8, 1.6, K.roof);
  n.cyl(-0.8, 2.3, -2.33, 0.6, 0.05, 0.6, K.cream, { rx: Math.PI / 2, seg: 8, j: 0 });
  n.box(-0.8, 3.0, -2.35, 1.0, 0.18, 0.06, PAL.pink, { j: 0 });
  // pensilina sui binari
  b.box(-0.8, 0, -0.5, 6.6, 0.12, 2.6, '#6a5fb0', { j: 0 });
  for (const x of [-3.6, -1.9, -0.2, 1.5, 2.6]) { b.box(x, 0, -1.7, 0.14, 1.5, 0.14, K.steelD, { j: 0 }); b.box(x, 0, 0.7, 0.14, 1.5, 0.14, K.steelD, { j: 0 }); }
  b.box(-0.8, 1.5, -0.5, 6.6, 0.14, 2.8, K.steel);
  n.box(-0.8, 1.45, 0.92, 6.6, 0.06, 0.06, PAL.cyan, { j: 0 });
  for (const z of [-1.1, 0.1]) {
    b.box(-0.8, 0.12, z, 6.6, 0.06, 0.1, K.steel, { j: 0 });
    for (let i = 0; i < 17; i++) b.box(-3.9 + i * 0.4, 0.1, z, 0.12, 0.04, 0.5, K.wood, { j: 0 });
  }
  // treno fermo
  b.box(-1.2, 0.2, -0.5, 3.4, 0.7, 0.8, '#d8d2ee');
  b.box(-1.2, 0.5, -0.5, 3.4, 0.14, 0.82, PAL.pink, { j: 0 });
  b.box(0.7, 0.2, -0.5, 0.6, 0.7, 0.8, PAL.cyan);
  for (let i = 0; i < 5; i++) n.box(-2.3 + i * 0.6, 0.55, -0.08, 0.34, 0.24, 0.05, K.warm, { j: 0 });
  return 4.4;
}

function tecnopolo(b, n) {
  const blocks = [[-2.6, -2.6, 2.6, 4.6, 2.2, K.glass], [-0.2, -2.2, 2.2, 3.2, 2.0, K.glassD], [1.6, -2.8, 1.8, 2.0, 1.6, '#3a74b8']];
  for (const [x, z, w, h, d, col] of blocks) {
    b.box(x, 0, z, w, h * 0.5, d, col);
    b.box(x + 0.15, h * 0.5, z, w - 0.3, h * 0.3, d - 0.3, col);
    b.box(x + 0.3, h * 0.8, z, w - 0.6, h * 0.2, d - 0.6, col);
    for (let r = 0; r < Math.floor(h / 0.7); r++) n.box(x, 0.35 + r * 0.7, z + d / 2 + 0.03, w - 0.3, 0.1, 0.05, r % 2 ? PAL.cyan : '#8fe3ff', { j: 0 });
    n.box(x - w / 2, 0, z + d / 2, 0.08, h * 0.9, 0.08, PAL.pink, { j: 0 });
  }
  // antenna / parabola
  b.box(-2.6, 4.6, -2.6, 0.14, 0.9, 0.14, K.steelD, { j: 0 });
  b.cone(-2.6, 5.3, -2.6, 0.9, 0.35, 0.9, K.cream, { seg: 8, rx: 0.6 });
  n.box(-2.6, 5.5, -2.6, 0.18, 0.18, 0.18, '#ff3050', { j: 0 });
  // server box
  b.box(2.1, 0, -0.2, 0.9, 0.7, 0.7, K.steel);
  n.box(2.1, 0.3, 0.17, 0.5, 0.06, 0.05, PAL.mint, { j: 0 });
  return 5.8;
}

function fiera(b, n) {
  // padiglione a volta
  b.box(-1.0, 0, -1.2, 5.0, 1.0, 2.4, K.steel);
  b.cyl(-1.0, -1.5, -1.2, 2.4, 5.0, 2.4, K.steelD, { rz: Math.PI / 2, seg: 8 });
  for (let i = 0; i < 4; i++) n.box(-2.6 + i * 1.1, 0.3, -0.0, 0.7, 0.4, 0.05, i % 2 ? PAL.yellow : PAL.pink, { j: 0 });
  // torri della Fiera
  for (const [x, z, h] of [[-3.0, -3.2, 6.2], [-1.2, -3.4, 5.0], [1.0, -3.0, 5.6]]) {
    b.box(x, 0, z, 1.1, h, 1.1, K.glass);
    b.box(x, h, z, 1.3, 0.25, 1.3, K.steelD, { j: 0 });
    for (let r = 0; r < Math.floor(h / 0.6); r++) if (b.rnd() < 0.8) n.box(x, 0.35 + r * 0.6, z + 0.56, 0.8, 0.12, 0.05, b.rnd() < 0.3 ? PAL.yellow : '#8fe3ff', { j: 0 });
    n.box(x, h + 0.25, z, 0.9, 0.12, 0.9, PAL.yellow, { j: 0 });
  }
  // bandiere
  for (const x of [1.8, 2.4]) { b.box(x, 0, 0.4, 0.08, 2.4, 0.08, K.steelD, { j: 0 }); n.box(x + 0.2, 1.6, 0.4, 0.4, 0.7, 0.04, x > 2 ? PAL.cyan : PAL.pink, { j: 0 }); }
  return 6.4;
}

function quadrilatero(b, n) {
  // case di fondo
  b.box(-2.3, 0, -3.5, 3.0, 2.6, 1.0, K.brickD);
  b.prism(-2.3, 2.6, -3.5, 3.0, 0.6, 1.2, K.roof);
  b.box(0.7, 0, -3.5, 3.0, 2.0, 1.0, K.rose);
  b.prism(0.7, 2.0, -3.5, 3.0, 0.6, 1.2, K.brick);
  wins(b, n, 'z', -2.3, 0.9, -2.99, 4, 2, 0.7, 0.9);
  wins(b, n, 'z', 0.7, 0.8, -2.99, 4, 1, 0.7, 0.9);
  // bancarelle con tendoni a strisce
  const cols = [PAL.pink, PAL.cyan, PAL.yellow, PAL.mint, PAL.orange, PAL.violet];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const x = -2.6 + c * 1.9, z = -1.8 + r * 1.8;
      b.box(x, 0, z, 1.4, 0.5, 0.8, K.wood);
      b.box(x - 0.6, 0.5, z - 0.3, 0.07, 1.0, 0.07, K.steelD, { j: 0 });
      b.box(x + 0.6, 0.5, z - 0.3, 0.07, 1.0, 0.07, K.steelD, { j: 0 });
      const col = cols[(r * 3 + c) % cols.length];
      for (let s = 0; s < 4; s++) b.box(x - 0.52 + s * 0.35, 1.3, z, 0.35, 0.1, 1.2, s % 2 ? K.cream : col, { rx: -0.35, j: 0 });
      b.box(x - 0.3, 0.5, z + 0.05, 0.25, 0.25, 0.25, '#e0653f');
      b.box(x + 0.1, 0.5, z + 0.05, 0.25, 0.25, 0.25, '#ffd43b');
      b.box(x + 0.45, 0.5, z + 0.05, 0.2, 0.2, 0.2, '#63e6a5');
    }
  }
  // luci appese
  n.box(-0.2, 2.1, -0.6, 5.6, 0.05, 0.05, PAL.yellow, { j: 0 });
  return 3.5;
}

function universita(b, n) {
  // palazzo con colonne e murales
  b.box(-1.6, 0, -2.8, 4.6, 2.2, 2.4, K.ochre);
  b.box(-1.6, 2.2, -2.8, 4.8, 0.2, 2.6, K.brickD);
  b.prism(-1.6, 2.4, -2.8, 4.8, 0.8, 2.6, K.roof);
  for (let i = 0; i < 5; i++) b.box(-3.4 + i * 0.9, 0, -1.5, 0.22, 2.0, 0.22, K.stone, { j: 0 });
  b.box(-1.6, 2.0, -1.5, 4.2, 0.2, 0.3, K.stone, { j: 0 });
  b.box(-1.6, 0, -1.62, 3.8, 1.8, 0.1, K.brickD);
  arches(b, -1.6, 0, -1.54, 4, 0.9, 1.4, K.dark);
  // murales
  const mur = [PAL.pink, PAL.cyan, PAL.yellow, PAL.mint];
  for (let i = 0; i < 4; i++) n.box(0.82, 0.4 + (i % 2) * 0.8, -3.2 + i * 0.5, 0.05, 0.6, 0.4, mur[i], { j: 0 });
  // palco con casse e fari
  b.box(1.7, 0, 0.0, 2.2, 0.45, 1.5, K.steelD);
  b.box(0.7, 0.45, -0.55, 0.14, 1.9, 0.14, K.steel, { j: 0 });
  b.box(2.7, 0.45, -0.55, 0.14, 1.9, 0.14, K.steel, { j: 0 });
  b.box(1.7, 2.3, -0.55, 2.2, 0.14, 0.14, K.steel, { j: 0 });
  b.box(0.8, 0.45, 0.3, 0.5, 0.9, 0.5, K.dark); b.box(2.6, 0.45, 0.3, 0.5, 0.9, 0.5, K.dark);
  n.box(1.2, 2.1, -0.4, 0.22, 0.2, 0.22, PAL.pink, { j: 0 }); n.box(1.7, 2.1, -0.4, 0.22, 0.2, 0.22, PAL.cyan, { j: 0 }); n.box(2.2, 2.1, -0.4, 0.22, 0.2, 0.22, PAL.yellow, { j: 0 });
  return 3.9;
}

function pratello(b, n) {
  // osterie colorate in fila
  const cols = [PAL.pink, PAL.cyan, PAL.yellow, PAL.mint, PAL.violet];
  for (let i = 0; i < 5; i++) {
    const x = -3.2 + i * 1.25, h = 2.0 + (i % 3) * 0.6;
    b.box(x, 0, -3.0, 1.15, h, 1.8, cols[i]);
    b.prism(x, h, -3.0, 1.2, 0.5, 1.9, i % 2 ? K.brickD : K.dark, { ry: 0 });
    b.box(x, 0, -2.08, 0.6, 0.8, 0.06, K.dark, { j: 0 });
    wins(b, n, 'z', x, 1.0, -2.09, 2, Math.max(1, Math.floor((h - 0.9) / 0.6)), 0.5, 0.55, 0.7);
  }
  // insegna "birra"
  n.box(-1.3, 1.0, -2.05, 0.6, 0.2, 0.06, '#ffd43b', { j: 0 });
  // piccolo palco col disco in vinile
  b.box(1.4, 0, -0.1, 1.9, 0.4, 1.3, K.steelD);
  b.box(0.6, 0.4, -0.6, 0.1, 1.5, 0.1, K.steel, { j: 0 }); b.box(2.2, 0.4, -0.6, 0.1, 1.5, 0.1, K.steel, { j: 0 });
  b.box(1.4, 1.8, -0.6, 1.7, 0.1, 0.1, K.steel, { j: 0 });
  n.cyl(1.4, 0.95, -0.55, 0.7, 0.06, 0.7, PAL.violet, { rx: Math.PI / 2, seg: 10, j: 0 });
  // lucine tra le case
  n.box(-1.0, 2.7, -1.5, 5.4, 0.05, 0.05, PAL.pink, { j: 0 });
  lamp(b, n, -3.6, 0.8, PAL.yellow, 1.3); lamp(b, n, 0.1, 0.9, PAL.cyan, 1.3);
  return 4.0;
}

function bolognina(b, n) {
  // condomini con balconi e finestre
  const bl = [[-2.9, -2.4, 1.8, 3.8, 2.0, '#7d6fb8'], [-0.6, -2.7, 2.2, 2.8, 1.6, '#6a5fa0'], [1.6, -2.4, 1.6, 3.4, 1.8, '#8a7cc2']];
  for (const [x, z, w, h, d, col] of bl) {
    b.box(x, 0, z, w, h, d, col);
    b.box(x, h, z, w + 0.1, 0.12, d + 0.1, K.dark, { j: 0 });
    wins(b, n, 'z', x, 0.6, z + d / 2 + 0.0, Math.max(2, Math.round(w / 0.55)), Math.floor((h - 0.6) / 0.62), 0.5, 0.62, 0.6);
  }
  // murale rosa sul fianco
  n.box(-1.99, 0.7, -2.4, 0.05, 1.8, 1.4, '#ff6b9a', { j: 0 });
  n.box(-1.99, 1.2, -2.4, 0.05, 0.5, 0.6, PAL.cyan, { j: 0 });
  // gru da cantiere
  b.box(-0.3, 0, -0.3, 0.25, 3.8, 0.25, PAL.yellow);
  b.box(0.7, 3.8, -0.3, 3.0, 0.2, 0.2, PAL.yellow);
  b.box(-0.9, 3.8, -0.3, 0.8, 0.3, 0.3, K.steelD);
  b.box(1.9, 2.8, -0.3, 0.06, 1.0, 0.06, K.dark, { j: 0 });
  b.box(1.9, 2.5, -0.3, 0.4, 0.3, 0.4, K.brickD);
  n.box(-0.3, 4.0, -0.3, 0.2, 0.2, 0.2, '#ff3050', { j: 0 });
  return 5.0;
}

function indipendenza(b, n) {
  // palazzi coi portici sul retro
  b.box(-1.0, 0, -3.4, 6.8, 2.0, 1.2, K.rose);
  b.box(-1.0, 2.0, -3.4, 7.0, 0.2, 1.4, K.brickD);
  arches(b, -1.0, 0, -2.78, 8, 0.85, 1.2);
  wins(b, n, 'z', -1.0, 1.45, -2.79, 8, 1, 0.85, 0.6, 0.65);
  // viale illuminato
  b.box(-0.8, 0, -1.3, 6.6, 0.05, 1.7, '#241c4a', { j: 0 });
  for (let i = 0; i < 7; i++) n.box(-3.6 + i * 0.95, 0.06, -1.3, 0.5, 0.03, 0.1, K.cream, { j: 0 });
  n.box(-0.8, 0.06, -0.5, 6.6, 0.03, 0.06, PAL.pink, { j: 0 });
  n.box(-0.8, 0.06, -2.1, 6.6, 0.03, 0.06, PAL.cyan, { j: 0 });
  for (let i = 0; i < 4; i++) { lamp(b, n, -3.2 + i * 1.9, -0.35, LAMP[i % 4], 1.7); lamp(b, n, -3.2 + i * 1.9, -2.25, LAMP[(i + 2) % 4], 1.7); }
  tree(b, 2.2, -0.2, 0.9);
  return 3.3;
}

function generic(b, n, c) {
  const h = Math.max(1, c.h || 1);
  const cols = [K.brick, K.stone, K.rose, '#7d6fb8', K.ochre];
  const k = (c.seed >>> 3) % cols.length;
  const bl = [[-2.6, -2.4, 2.2, 1.6 + h * 0.8, 2.0], [-0.2, -2.8, 2.4, 1.2 + h * 0.5, 1.8], [2.0, -2.2, 1.6, 2 + h * 0.6, 1.8]];
  bl.forEach(([x, z, w, hh, d], i) => {
    b.box(x, 0, z, w, hh, d, cols[(k + i) % cols.length]);
    b.prism(x, hh, z, w + 0.1, 0.5, d + 0.1, K.brickD);
    wins(b, n, 'z', x, 0.7, z + d / 2, Math.max(2, Math.round(w / 0.6)), Math.max(1, Math.floor((hh - 0.7) / 0.7)), 0.55, 0.7, 0.6);
  });
  return 3.6 + h * 0.4;
}

// Pilastro: lungo condominio curvo a gradoni, parabole, mercatino con murale e campo da basket
function pilastro(b, n) {
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = -0.9 + (i / (N - 1)) * 1.8; // arco
    const x = -0.6 + Math.sin(a) * 4.0, z = -0.3 - Math.cos(a) * 3.2;
    const h = 2.2 + (i % 3) * 0.7 + (i > 2 && i < 6 ? 0.8 : 0);
    b.box(x, 0, z, 1.35, h, 1.2, i % 2 ? '#8a7cc2' : '#7a6cb0', { ry: -a * 0.9 });
    b.box(x, h, z, 1.4, 0.1, 1.25, K.dark, { ry: -a * 0.9, j: 0 });
    // finestrelle: file sulla faccia frontale (approssimata con piccoli neon)
    for (let r = 0; r < Math.floor(h / 0.55); r++) for (let c = -1; c <= 1; c++) {
      if (b.rnd() < 0.6) n.box(x + c * 0.38 * Math.cos(a), 0.4 + r * 0.55, z + 0.62 * Math.cos(a) + c * 0.38 * Math.sin(a), 0.2, 0.22, 0.05, b.rnd() < 0.2 ? PAL.cyan : K.warm, { j: 0, ry: -a * 0.9 });
    }
    if (i % 3 === 1) b.cone(x + 0.3, h + 0.1, z, 0.5, 0.25, 0.5, K.cream, { seg: 6, rx: 0.5, j: 0 });
  }
  // mercatino con murale
  b.box(2.3, 0, -3.3, 0.12, 1.8, 2.0, K.brickD);
  for (let i = 0; i < 3; i++) n.box(2.4, 0.3 + (i % 2) * 0.7, -3.9 + i * 0.7, 0.05, 0.5, 0.5, [PAL.pink, PAL.mint, PAL.yellow][i], { j: 0 });
  for (let i = 0; i < 2; i++) {
    const x = 1.6 + i * 0.9, z = -1.0;
    b.box(x, 0, z, 0.8, 0.45, 0.5, K.wood);
    b.box(x, 1.0, z, 0.9, 0.08, 0.7, i ? PAL.cyan : PAL.orange, { rx: -0.3, j: 0 });
    b.box(x - 0.36, 0.45, z - 0.2, 0.05, 0.6, 0.05, K.steelD, { j: 0 });
  }
  // campo da basket
  b.box(-0.6, 0, 0.0, 2.6, 0.04, 1.3, '#d8744a', { j: 0 });
  n.box(-0.6, 0.05, 0.0, 2.3, 0.02, 0.05, K.cream, { j: 0 });
  b.box(-1.85, 0.0, 0.0, 0.06, 1.0, 0.06, K.steelD, { j: 0 });
  b.box(0.65, 0.0, 0.0, 0.06, 1.0, 0.06, K.steelD, { j: 0 });
  return 4.4;
}

// Borgo Panigale: capannone a dente di sega, ciminiera con striscia neon rossa, pista di prova, moto rosse (senza marchi)
function borgo(b, n, c) {
  for (let i = 0; i < 4; i++) {
    b.box(-2.9 + i * 1.3, 0, -3.0, 1.3, 1.5, 2.2, K.steel);
    b.prism(-2.9 + i * 1.3, 1.5, -3.0, 1.3, 0.8, 2.2, i % 2 ? K.steelD : K.steel, { ry: Math.PI / 2 });
    n.box(-2.9 + i * 1.3, 1.9, -1.88, 0.9, 0.3, 0.05, '#8fe3ff', { j: 0 });
  }
  // ciminiera / torre insegna
  b.box(2.0, 0, -3.2, 0.9, 5.2, 0.9, K.brickD);
  n.box(2.0, 3.9, -2.73, 0.5, 4.0, 0.05, '#ff2a3c', { j: 0 });
  n.box(2.0, 5.2, -3.2, 0.3, 0.3, 0.3, '#ff2a3c', { j: 0 });
  // emblema a scudo (parodia "Scudati"): riquadro + punta rivolta in basso
  n.box(1.2, 2.6, -2.7, 0.6, 0.3, 0.06, '#fff4d6', { j: 0 });
  n.pyr(1.2, 2.1, -2.7, 0.6, 0.5, 0.06, '#fff4d6', { rx: Math.PI, j: 0 });
  n.box(1.2, 2.3, -2.66, 0.3, 0.3, 0.04, '#ff2a3c', { j: 0 });
  // pista di prova ovale
  b.box(-0.5, 0, -0.1, 4.0, 0.03, 1.9, '#201a40', { j: 0 });
  b.box(-0.5, 0.0, -0.1, 2.3, 0.06, 0.6, '#3a6a4a', { j: 0 });
  n.box(-0.5, 0.05, -1.0, 3.8, 0.02, 0.05, K.cream, { j: 0 });
  n.box(-0.5, 0.05, 0.8, 3.8, 0.02, 0.05, K.cream, { j: 0 });
  // tre moto rosse parcheggiate (sagome minuscole)
  for (const [x, z, r] of [[1.3, -0.2, 0.3], [1.9, 0.1, -0.2], [2.5, -0.3, 0.1]]) {
    b.box(x, 0.12, z, 0.7, 0.18, 0.2, '#e0182d', { ry: r, j: 0 });
    b.box(x + 0.18, 0.3, z, 0.25, 0.18, 0.2, '#e0182d', { ry: r, j: 0 });
    b.cyl(x - 0.28, 0.0, z, 0.3, 0.2, 0.08, K.dark, { rx: Math.PI / 2, seg: 6, j: 0 });
    b.cyl(x + 0.3, 0.0, z, 0.3, 0.2, 0.08, K.dark, { rx: Math.PI / 2, seg: 6, j: 0 });
  }
  if (c && c.extra) {
    const mb = new Builder(41);
    mb.box(0, 0.12, 0, 0.7, 0.18, 0.2, '#e0182d', { j: 0 }); mb.box(0.18, 0.3, 0, 0.25, 0.18, 0.2, '#e0182d', { j: 0 });
    mb.cyl(-0.28, 0.0, 0, 0.3, 0.2, 0.08, '#1b1438', { rx: Math.PI / 2, seg: 6, j: 0 }); mb.cyl(0.3, 0.0, 0, 0.3, 0.2, 0.08, '#1b1438', { rx: Math.PI / 2, seg: 6, j: 0 });
    c.extra.movers.push({ b: mb, lit: true, kind: 'orbit', cx: -0.5, cz: -0.1, rx: 1.7, rz: 0.75, speed: 0.9, phase: 0 });
    c.extra.movers.push({ b: mb, lit: true, kind: 'orbit', cx: -0.5, cz: -0.1, rx: 1.7, rz: 0.75, speed: 0.9, phase: 3.1 });
    c.extra.sign = { text: 'SCUDATI', x: 2.0, y: 5.6, z: -3.2, color: '#ff2a3c' };
  }
  return 5.4;
}

// Casalecchio: arena coperta a cupola a coste, fiume con chiusa (briglia) e schiuma, ponticello, parco con ombrelloni
function casalecchio(b, n, c) {
  // arena: strati ovali sovrapposti, a bande alternate (tetto a coste)
  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const k = Math.cos((i / layers) * Math.PI / 2 * 0.95);
    b.cyl(-0.4, i * 0.33, -2.9, 5.6 * k + 0.4, 0.33, 2.9 * k + 0.3, i % 2 ? '#6a5fb0' : '#4a3d86', { seg: 12 });
  }
  b.cyl(-0.4, layers * 0.33, -2.9, 1.0, 0.25, 0.8, '#9aa3c8', { seg: 8 });
  // pensilina d'ingresso + insegna al neon
  b.box(-0.4, 0, -1.3, 2.2, 0.8, 0.8, K.steelD); b.box(-0.4, 0.8, -1.3, 2.6, 0.14, 1.0, K.steel);
  n.box(-0.4, 0.2, -0.88, 1.6, 0.4, 0.05, '#ff6b9a', { j: 0 });
  n.box(-0.4, 2.6, -1.9, 3.0, 0.3, 0.06, '#ff6b9a', { j: 0 });
  // fiume (acqua + chiusa)
  const water = new Builder(51);
  for (let i = -4; i <= 4; i++) water.box(i * 1.2, 0.07, -0.55, 0.7, 0.03, 0.12, '#bfe8ff', { j: 0 });
  for (let i = -4; i <= 4; i++) water.box(i * 1.2 + 0.5, 0.07, -0.1, 0.6, 0.03, 0.1, '#bfe8ff', { j: 0 });
  if (c && c.extra) c.extra.movers.push({ b: water, lit: false, kind: 'slide', amp: 0.6, speed: 0.9 });
  n.box(0, 0.0, -0.4, 8.0, 0.05, 1.4, '#2a5fa8', { j: 0 });
  b.box(0, 0.0, -1.25, 8.2, 0.3, 0.2, K.stone, { j: 0 }); b.box(0, 0.0, 0.45, 8.2, 0.3, 0.2, K.stone, { j: 0 });
  for (let i = 0; i < 3; i++) { b.box(-2.3 + i * 0.35, 0.05, -0.4, 0.3, 0.1 + i * 0.1, 1.4, K.stone, { j: 0 }); n.box(-2.3 + i * 0.35, 0.18 + i * 0.1, -0.4, 0.1, 0.05, 1.4, '#ffffff', { j: 0 }); }
  for (let i = 0; i < 4; i++) n.box(-1.6 + i * 0.3, 0.1, -0.4 + (i % 2 ? 0.3 : -0.3), 0.3, 0.12, 0.3, '#ffffff', { j: 0 });
  // ponticello
  b.box(2.3, 0.35, -0.4, 1.0, 0.12, 2.0, K.wood); b.box(1.8, 0.4, -0.4, 0.06, 0.4, 2.0, K.steelD, { j: 0 }); b.box(2.8, 0.4, -0.4, 0.06, 0.4, 2.0, K.steelD, { j: 0 });
  // parco con alberi, asciugamani e ombrelloni
  b.box(-0.6, 0, 0.85, 8.0, 0.03, 0.8, '#2f6b4f', { j: 0 });
  tree(b, -3.4, 0.9, 1.0); tree(b, 3.4, 0.9, 1.0); tree(b, -3.4, -2.0, 0.9);
  [[-1.4, '#ff6b9a'], [0.2, '#ffd43b'], [1.1, '#5ad1ff']].forEach(([x, col], i) => {
    b.box(x, 0.03, 0.9, 0.6, 0.03, 0.35, col, { j: 0 });
    if (i !== 1) { b.box(x + 0.35, 0.03, 0.8, 0.04, 0.7, 0.04, K.steelD, { j: 0 }); b.cone(x + 0.35, 0.65, 0.8, 0.8, 0.22, 0.8, col, { seg: 6, j: 0 }); }
  });
  if (c && c.extra) {
    const bm = new Builder(52); bm.cone(0, 0, 0, 0.9, 6.5, 0.9, '#cfeaff', { seg: 5, rx: Math.PI, j: 0 });
    c.extra.movers.push({ b: bm, lit: false, kind: 'sway', x: -1.6, y: 1.8, z: -2.9, amp: 0.45, speed: 1.1, phase: 0, beam: true, ax: 'z' });
    c.extra.movers.push({ b: bm, lit: false, kind: 'sway', x: 0.8, y: 1.8, z: -2.9, amp: 0.45, speed: 1.3, phase: 2, beam: true, ax: 'x' });
    c.extra.sign = { text: 'UNIPOLLO ARENA', x: -0.4, y: 3.3, z: -1.9, color: '#ff6b9a' };
  }
  return 4.2;
}

// la Barca: stadio ovale con gradinate, prato con linee bianche, riflettori e torre in mattoni; dietro "il Treno", lungo condominio curvo
function barca(b, n, c) {
  // il Treno: lungo blocco basso leggermente curvo
  const N = 11;
  for (let i = 0; i < N; i++) {
    const t = (i / (N - 1)) * 2 - 1, x = t * 3.7, z = -3.55 + t * t * 0.55;
    b.box(x, 0, z, 0.82, 1.4, 0.7, i % 2 ? '#7a6cb0' : '#8a7cc2', { ry: -t * 0.18 });
    for (let r = 0; r < 2; r++) for (let k = -1; k <= 1; k += 2) if (b.rnd() < 0.7) n.box(x + k * 0.2, 0.45 + r * 0.5, z + 0.36, 0.14, 0.2, 0.05, K.warm, { j: 0, ry: -t * 0.18 });
  }
  // stadio
  const sx = -0.6, sz = -0.6;
  b.box(sx, 0, sz, 5.4, 0.12, 3.4, '#2f7a4a', { j: 0 });
  n.box(sx, 0.13, sz, 3.9, 0.02, 2.0, '#3fae63', { j: 0 });
  n.box(sx, 0.15, sz, 0.05, 0.02, 2.0, '#ffffff', { j: 0 });
  n.box(sx, 0.15, sz - 1.0, 3.9, 0.02, 0.05, '#ffffff', { j: 0 }); n.box(sx, 0.15, sz + 1.0, 3.9, 0.02, 0.05, '#ffffff', { j: 0 });
  n.box(sx - 1.95, 0.15, sz, 0.05, 0.02, 2.0, '#ffffff', { j: 0 }); n.box(sx + 1.95, 0.15, sz, 0.05, 0.02, 2.0, '#ffffff', { j: 0 });
  n.cyl(sx, 0.15, sz, 0.7, 0.02, 0.7, '#ffffff', { seg: 8, j: 0 });
  for (let t = 0; t < 3; t++) {
    const w = 5.4 - t * 0.0, hh = 0.5 + t * 0.45;
    const o = t * 0.45;
    b.box(sx, 0.12, sz - 1.7 - o / 2, 5.6 + o, hh, 0.5 + o / 2, t % 2 ? '#8a7cc2' : '#a79ad8');
    b.box(sx, 0.12, sz + 1.7 + o / 2, 5.6 + o, hh, 0.5 + o / 2, t % 2 ? '#8a7cc2' : '#a79ad8');
    b.box(sx - 2.7 - o / 2, 0.12, sz, 0.5 + o / 2, hh, 3.4, t % 2 ? '#8a7cc2' : '#a79ad8');
    b.box(sx + 2.7 + o / 2, 0.12, sz, 0.5 + o / 2, hh, 3.4, t % 2 ? '#8a7cc2' : '#a79ad8');
  }
  // riflettori
  for (const [x, z] of [[sx - 3.2, sz - 2.3], [sx + 3.2, sz - 2.3], [sx - 3.2, sz + 1.4], [sx + 3.2, sz + 1.4]]) {
    b.box(x, 0, z, 0.14, 3.6, 0.14, K.steelD, { j: 0 });
    n.box(x, 3.6, z, 0.7, 0.35, 0.3, '#fffbe0', { j: 0 });
  }
  // torre in mattoni (torre di Maratona)
  b.box(3.4, 0, -1.5, 0.9, 3.8, 0.9, K.brick); b.box(3.4, 3.8, -1.5, 1.1, 0.3, 1.1, K.brickD); b.pyr(3.4, 4.1, -1.5, 0.9, 0.6, 0.9, K.roof);
  for (let i = 0; i < 3; i++) n.box(3.4, 1.2 + i * 0.9, -1.04, 0.2, 0.4, 0.05, K.warm, { j: 0 });
  if (c && c.extra) {
    const bm = new Builder(53); bm.cone(0, 0, 0, 0.8, 5.5, 0.8, '#fffbe0', { seg: 5, rx: Math.PI, j: 0 });
    c.extra.movers.push({ b: bm, lit: false, kind: 'sway', x: sx - 3.2, y: 3.7, z: sz - 2.3, amp: 0.35, speed: 0.9, phase: 0, beam: true, ax: 'x' });
    c.extra.movers.push({ b: bm, lit: false, kind: 'sway', x: sx + 3.2, y: 3.7, z: sz - 2.3, amp: 0.35, speed: 1.1, phase: 2, beam: true, ax: 'x' });
  }
  return 4.6;
}

// plot decorativo senza zona: parco con alberi oppure pezzo di canale
export function buildDecor(b, n, seed) {
  if (seed % 2) {
    b.box(0, 0, 0, 8.0, 0.05, 8.0, '#2f6b4f', { j: 0.02 });
    for (let i = 0; i < 8; i++) tree(b, -3 + (i % 4) * 2 + (i > 3 ? 1 : 0), -2.6 + Math.floor(i / 4) * 2.4, 1.1 + (i % 3) * 0.2);
    b.box(0, 0.05, 1.2, 8.0, 0.03, 0.7, '#6a5fa0', { j: 0 });
    lamp(b, n, -3, 1.2, PAL.mint, 1.2); lamp(b, n, 3, 1.2, PAL.pink, 1.2);
  } else {
    b.box(0, 0, 0, 8.0, 0.05, 8.0, '#4a3d86', { j: 0.02 });
    n.box(0, 0.05, 0, 8.0, 0.04, 2.2, '#2d6fa0', { j: 0 });
    n.box(0, 0.08, 0, 8.0, 0.02, 0.1, PAL.cyan, { j: 0 });
    b.box(0, 0.0, 1.5, 8.0, 0.35, 0.2, K.stone, { j: 0 }); b.box(0, 0.0, -1.5, 8.0, 0.35, 0.2, K.stone, { j: 0 });
    b.box(0, 0.0, 0, 1.0, 0.45, 2.6, K.brick);
    tree(b, -3, 3, 0.9); tree(b, 3, -3, 0.9);
  }
}

export const LANDMARKS = { casalecchio, barca, pilastro, borgo, borgopanigale: borgo, duetorri, piazza, sanluca, colli, stazione, tecnopolo, fiera, quadrilatero, universita, pratello, bolognina, indipendenza };

// scelta del monumento: per id, poi per effetto speciale, poi generico
export function landmarkFor(z) {
  if (LANDMARKS[z.id]) return LANDMARKS[z.id];
  const txt = (z.id + ' ' + JSON.stringify(z.name || '') + ' ' + (z.landmark || '')).toLowerCase();
  if (/pilastro/.test(txt)) return pilastro;
  if (/casalecchio|arena|reno/.test(txt)) return casalecchio;
  if (/barca|stadi/.test(txt)) return barca;
  if (/panigale|factory|fabbrica|moto/.test(txt)) return borgo;
  if (/tower|torri/.test(txt)) return duetorri;
  if (/station|stazione/.test(txt)) return stazione;
  const eff = z.special && z.special.effect;
  if (eff === 'assembly') return piazza;
  if (eff === 'pilgrimage') return sanluca;
  if (eff === 'transit') return stazione;
  if (eff === 'tradeHub') return fiera;
  if (eff === 'sevenIncome') return pratello;
  return generic;
}

// zoccolo comune: suolo, fascia pedine, bordo colorato della risorsa, lampioni
export function buildPad(b, n, resHex, id) {
  b.box(0, -0.5, 0, 8.4, 0.5, 8.4, '#3d3170', { j: 0 });
  b.box(0, -0.04, 0, 8.0, 0.04, 8.0, '#4a3d86', { j: 0.02 });
  b.box(0, -0.04, 2.9, 8.0, 0.06, 2.5, '#2d2357', { j: 0 });
  for (let i = -3; i <= 3; i++) b.box(i * 1.1, 0, 2.9, 0.05, 0.02, 2.5, '#3d3170', { j: 0 });
  n.box(0, -0.2, 4.2, 8.4, 0.12, 0.08, resHex, { j: 0 });
  n.box(0, -0.2, -4.2, 8.4, 0.12, 0.08, resHex, { j: 0 });
  n.box(-4.2, -0.2, 0, 0.08, 0.12, 8.4, resHex, { j: 0 });
  n.box(4.2, -0.2, 0, 0.08, 0.12, 8.4, resHex, { j: 0 });
  for (const sx of [-3.85, 3.85]) lamp(b, n, sx, 3.85, sx < 0 ? PAL.pink : PAL.cyan, 1.2);
}

// ---------------------------------------------------------------- pedine
// geometria di una pedina (alta circa 1.7): corpo a tronco, testa, cappello in base alla variante
export function buildPawn(b, n, color, hat, hatCol) {
  b.cyl(0, 0.0, 0, 1.15, 0.03, 1.15, '#120d28', { j: 0, seg: 8 });
  b.frus(0, 0.04, 0, 0.9, 0.95, 0.9, color, { seg: 6, j: 0.02 });
  b.cyl(0, 0.32, 0, 0.7, 0.1, 0.7, '#fff4d6', { seg: 6, j: 0 });
  b.box(0, 0.98, 0, 0.5, 0.46, 0.5, '#f5d0a8', { j: 0.02 });
  b.box(-0.12, 1.14, 0.26, 0.07, 0.09, 0.04, '#1b1438', { j: 0 });
  b.box(0.12, 1.14, 0.26, 0.07, 0.09, 0.04, '#1b1438', { j: 0 });
  switch (hat % 6) {
    case 0: b.box(0, 1.4, 0, 0.58, 0.16, 0.58, hatCol); b.box(0, 1.4, 0.34, 0.5, 0.05, 0.22, hatCol, { j: 0 }); break;
    case 1: b.cone(0, 1.42, 0, 0.58, 0.62, 0.58, hatCol, { seg: 5 }); break;
    case 2: b.cyl(0, 1.4, 0, 0.62, 0.05, 0.62, hatCol, { seg: 7, j: 0 }); b.cyl(0, 1.44, 0, 0.38, 0.42, 0.38, hatCol, { seg: 7 }); break;
    case 3: for (let i = 0; i < 4; i++) n.box(0, 1.4 + (i % 2) * 0.05, -0.18 + i * 0.12, 0.1, 0.3 - i * 0.03, 0.1, i % 2 ? PAL.pink : PAL.cyan, { j: 0 }); break;
    case 4: b.dome(0, 1.38, 0, 0.62, 0.34, 0.62, hatCol, { seg: 7 }); break;
    default: b.box(0, 1.42, 0, 0.06, 0.4, 0.06, K.steelD, { j: 0 }); n.box(0, 1.8, 0, 0.18, 0.16, 0.18, PAL.yellow, { j: 0 }); break;
  }
}

// cantiere del tram: transenne, coni, una scavatrice e un pezzo di binario (circa 2.4 x 2.4)
export function buildBlocker(b, n) {
  b.box(0, 0, 0, 2.5, 0.08, 2.4, '#3a3258', { j: 0 });
  for (let i = 0; i < 4; i++) {
    b.box(-0.9 + i * 0.6, 0.25, 1.05, 0.5, 0.18, 0.06, i % 2 ? K.cream : PAL.orange, { j: 0 });
    b.box(-0.9 + i * 0.6, 0.0, 1.05, 0.05, 0.43, 0.05, K.steelD, { j: 0 });
  }
  for (const [x, z] of [[-1.1, 0.7], [1.1, 0.9], [1.1, -0.9]]) {
    b.cone(x, 0.08, z, 0.34, 0.5, 0.34, PAL.orange, { seg: 5, j: 0 });
    b.cone(x, 0.3, z, 0.2, 0.12, 0.2, K.cream, { seg: 5, j: 0 });
  }
  // scavatrice
  b.box(-0.2, 0.08, -0.4, 1.3, 0.28, 0.8, K.dark);
  b.box(-0.2, 0.36, -0.4, 0.9, 0.4, 0.7, PAL.yellow);
  b.box(-0.45, 0.76, -0.4, 0.42, 0.34, 0.5, '#2f5f9f');
  b.box(0.45, 0.65, -0.4, 0.9, 0.12, 0.14, PAL.yellow, { rz: 0.5, j: 0 });
  b.box(1.0, 0.45, -0.4, 0.5, 0.1, 0.16, K.steelD, { rz: -0.9, j: 0 });
  n.box(-0.2, 0.78, -0.4, 0.14, 0.12, 0.14, '#ff8a3d', { j: 0 });
  // binario
  b.box(-0.4, 0.08, 0.15, 2.2, 0.05, 0.1, K.steel, { j: 0 });
  b.box(-0.4, 0.08, 0.5, 2.2, 0.05, 0.1, K.steel, { j: 0 });
  for (let i = 0; i < 5; i++) b.box(-1.3 + i * 0.45, 0.06, 0.32, 0.12, 0.04, 0.6, K.wood, { j: 0 });
  n.box(-1.0, 0.7, 1.05, 0.14, 0.14, 0.14, '#ff8a3d', { j: 0 });
}

// ---------------------------------------------------------------- corridori
// Variante estesa della pedina: look = { hat 0..5, hatCol, skin, prop 0..3, propCol } (alto ~1.7, fronte verso +z)
export function buildRacer(b, n, color, look) {
  const skin = look.skin || '#f5d0a8';
  b.cyl(0, 0.0, 0, 1.0, 0.03, 1.0, '#120d28', { j: 0, seg: 8 });
  b.frus(0, 0.04, 0, 0.9, 0.95, 0.9, color, { seg: 6, j: 0.02 });
  b.cyl(0, 0.32, 0, 0.7, 0.1, 0.7, '#fff4d6', { seg: 6, j: 0 });
  // braccia
  b.box(-0.5, 0.45, 0, 0.14, 0.42, 0.18, color, { j: 0 });
  b.box(0.5, 0.45, 0, 0.14, 0.42, 0.18, color, { j: 0 });
  b.box(0, 0.98, 0, 0.5, 0.46, 0.5, skin, { j: 0.02 });
  b.box(-0.12, 1.14, 0.26, 0.07, 0.09, 0.04, '#1b1438', { j: 0 });
  b.box(0.12, 1.14, 0.26, 0.07, 0.09, 0.04, '#1b1438', { j: 0 });
  b.box(0, 1.03, 0.26, 0.14, 0.04, 0.03, '#a8553f', { j: 0 });
  const hatCol = look.hatCol || '#1b1438';
  switch (look.hat % 6) {
    case 0: b.box(0, 1.4, 0, 0.58, 0.16, 0.58, hatCol); b.box(0, 1.4, 0.34, 0.5, 0.05, 0.22, hatCol, { j: 0 }); break; // coppola
    case 1: b.cone(0, 1.42, 0, 0.58, 0.62, 0.58, hatCol, { seg: 5 }); break;                                        // cappello a punta
    case 2: b.cyl(0, 1.4, 0, 0.62, 0.05, 0.62, hatCol, { seg: 7, j: 0 }); b.cyl(0, 1.44, 0, 0.38, 0.42, 0.38, hatCol, { seg: 7 }); break;
    case 3: for (let i = 0; i < 4; i++) n.box(0, 1.4 + (i % 2) * 0.05, -0.18 + i * 0.12, 0.1, 0.3 - i * 0.03, 0.1, i % 2 ? PAL.pink : PAL.cyan, { j: 0 }); break; // cresta punk
    case 4: b.dome(0, 1.38, 0, 0.62, 0.34, 0.62, hatCol, { seg: 7 }); break;
    default: b.box(0, 1.42, 0, 0.06, 0.4, 0.06, K.steelD, { j: 0 }); n.box(0, 1.8, 0, 0.18, 0.16, 0.18, PAL.yellow, { j: 0 }); break; // antenna
  }
  const pc = look.propCol || '#ff8a3d';
  switch (look.prop % 4) {
    case 1: b.box(0, 0.4, -0.38, 0.5, 0.55, 0.22, pc); break;                                  // zaino / cubo da rider
    case 2: b.box(0.62, 0.0, 0.1, 0.07, 1.3, 0.07, K.wood, { j: 0 }); b.cone(0.62, 1.3, 0.1, 0.32, 0.22, 0.32, pc, { seg: 5, j: 0 }); break; // ombrello / bastone
    case 3: n.box(-0.62, 0.7, 0.1, 0.18, 0.28, 0.06, PAL.cyan, { j: 0 }); b.box(-0.62, 0.5, 0.1, 0.07, 0.3, 0.07, K.steelD, { j: 0 }); break; // telefono luminoso
    default: break;
  }
}
