#!/usr/bin/env node
/*
 * Genera le grafiche pixel art del sito (SVG a pixel netti) in site/public/assets/.
 *   node site/tools/make-art.js
 * Le immagini sono disegnate qui come griglie di caratteri o con cubetti isometrici,
 * così si possono ritoccare a mano senza programmi di grafica.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'public', 'assets');
fs.mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- tavolozza
const PAL = {
  k: '#1b1438', // contorno
  p: '#ff6b9a', P: '#d9477a', q: '#ff9dbd', // rosa
  y: '#ffd43b', Y: '#e0a800', // giallo
  w: '#fff4d6', W: '#e6d5a8', // crema
  g: '#63e6a5', G: '#2fb574', h: '#a8f5cf', // menta
  c: '#5ad1ff', C: '#2b9fd6', // azzurro
  v: '#a37cf0', V: '#7a52cc', u: '#c4a8ff', // viola
  n: '#2d2357', N: '#3d3170', // pannelli
  o: '#ffa94d', r: '#f0435a',
};

// ---------------------------------------------------------------- griglia di pixel -> SVG
class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Array(w * h).fill(null); }
  set(x, y, color) { if (x >= 0 && y >= 0 && x < this.w && y < this.h && color) this.px[y * this.w + x] = color; }
  sprite(rows, ox, oy, pal = PAL) {
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) this.set(ox + x, oy + y, pal[ch]); }));
  }
  rect(x, y, w, h, color) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color); }
  // cubetto isometrico 2:1: larghezza 2*s, faccia superiore alta s, lati alti hgt
  cube(cx, cy, s, hgt, top, left, right, edge = PAL.k) {
    for (let j = 0; j < s; j++) {
      const half = j < s / 2 ? (j + 1) * 2 : (s - j) * 2;
      for (let i = -half; i < half; i++) this.set(cx + i, cy + j, top);
    }
    for (let i = 0; i < s; i++) {
      const y0 = cy + Math.floor(s / 2) + Math.floor(i / 2);
      for (let j = 0; j < hgt; j++) {
        this.set(cx - s + i, y0 + j, left);
        this.set(cx + s - 1 - i, y0 + j, right);
      }
    }
    if (edge) { // spigolo centrale e bordo inferiore
      for (let j = 0; j < hgt; j++) this.set(cx, cy + s - 1 + j, edge);
    }
  }
  svg(scale = 1, bg = null) {
    let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${this.h}" width="${this.w * scale}" height="${this.h * scale}" shape-rendering="crispEdges">`;
    if (bg) out += `<rect width="${this.w}" height="${this.h}" fill="${bg}"/>`;
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const c = this.px[y * this.w + x];
        if (!c) { x++; continue; }
        let n = 1;
        while (x + n < this.w && this.px[y * this.w + x + n] === c) n++;
        out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`;
        x += n;
      }
    }
    return out + '</svg>';
  }
}
const save = (name, canvas, scale, bg) => {
  fs.writeFileSync(path.join(OUT, name), canvas.svg(scale, bg));
  console.log('ok', name);
};

// ---------------------------------------------------------------- sprite
const CANDY = [
  '................',
  '................',
  '................',
  'kk..kkkkkkkk..kk',
  'kykkpqqppyppkkyk',
  'kyykpqppyppPkyyk',
  'kyyypppyppPPyyyk',
  'kyyyppyppPPPyyyk',
  'kyykpyppPPPPkyyk',
  'kykkyppPPPPPkkyk',
  'kk..kkkkkkkk..kk',
  '................',
];
const QUESTION = [
  '.kkkkk.',
  'kyyyyyk',
  'kykkkyk',
  '.k..kyk',
  '...kyk.',
  '..kyk..',
  '..kkk..',
  '..kyk..',
  '..kkk..',
];
const STAR = ['..y..', '.yyy.', 'yyyyy', '.yyy.', '..y..'];
const SPARK = ['.w.', 'www', '.w.'];
const HEART = ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'];
const LOCK = [
  '..kkkk..',
  '.kwwwwk.',
  '.kw..wk.',
  'kkkkkkkk',
  'kyyyyyyk',
  'kyykkyyk',
  'kyykkyyk',
  'kyyyyyyk',
  'kkkkkkkk',
];
const PLAYERS = [
  '..kk....kk..',
  '.kcck..kppk.',
  '.kcck..kppk.',
  '..kk....kk..',
  '.kcck..kppk.',
  'kcccckkppppk',
  'kcccckkppppk',
  'kkkkkkkkkkkk',
];

// ---------------------------------------------------------------- logo / icone
{
  const c = new Canvas(16, 16);
  c.rect(0, 0, 16, 16, PAL.n);
  c.sprite(CANDY, 0, 2);
  save('favicon.svg', c, 16);
}
{
  const c = new Canvas(16, 12);
  c.sprite(CANDY, 0, 0);
  save('candy.svg', c, 8);
}
for (const [name, rows] of Object.entries({ star: STAR, spark: SPARK, heart: HEART, lock: LOCK, players: PLAYERS, question: QUESTION })) {
  const c = new Canvas(rows[0].length, rows.length);
  c.sprite(rows, 0, 0);
  save(`icon-${name}.svg`, c, 8);
}

// ---------------------------------------------------------------- copertine (96x64, cubetti isometrici)
function skyline(c, colors) {
  // sfondo a bande + stelline
  const [a, b] = colors;
  c.rect(0, 0, c.w, c.h, a);
  for (let y = 0; y < c.h; y += 2) for (let x = (y % 4 === 0 ? 0 : 2); x < c.w; x += 4) if (y > c.h * 0.55) c.set(x, y, b);
  [[6, 5], [20, 12], [84, 7], [70, 16], [46, 4], [90, 26], [10, 28]].forEach(([x, y]) => c.sprite(SPARK, x, y));
}

// GoBonBon: tavola di tessere isometriche con un percorso verde e la caramella sopra
{
  const c = new Canvas(96, 64);
  skyline(c, ['#2d2357', '#3d3170']);
  const s = 8;
  const sel = new Set(['0,1', '1,1', '1,2', '2,2', '3,2']);
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const cx = 48 + (gx - gy) * (s + 1);
      const cy = 22 + (gx + gy) * Math.floor((s + 1) / 2);
      const on = sel.has(`${gx},${gy}`);
      const lift = on ? 3 : 0;
      c.cube(cx, cy - lift, s, 4 + lift, on ? PAL.g : PAL.w, on ? PAL.G : PAL.W, on ? '#218a57' : '#c9b783');
    }
  }
  c.sprite(CANDY, 62, 2);
  c.sprite(STAR, 8, 40);
  save('cover-gobonbon.svg', c, 6);
}

// Prossimamente: pila di cubi con punto interrogativo
function mystery(name, top, left, right, bg) {
  const c = new Canvas(96, 64);
  skyline(c, bg);
  const s = 10;
  const put = (gx, gy, gz) => c.cube(48 + (gx - gy) * s, 30 + (gx + gy) * (s / 2) - gz * 9, s, 9, top, left, right);
  put(1, 0, 0); put(0, 1, 0); put(1, 1, 0); put(0, 0, 0);
  put(0, 0, 1); put(1, 0, 1);
  put(0, 0, 2);
  c.sprite(QUESTION, 34, 2);
  c.sprite(LOCK, 76, 48);
  save(name, c, 6);
}
mystery('cover-soon-1.svg', PAL.c, PAL.C, '#1f7fb0', ['#241a4a', '#33276b']);
mystery('cover-soon-2.svg', PAL.v, PAL.V, '#5b3aa3', ['#2a1d4f', '#3a2a6e']);
mystery('cover-soon-3.svg', PAL.o, '#d9822b', '#b3641a', ['#2b1b45', '#3b2860']);

// ---------------------------------------------------------------- piastrella di sfondo (griglia a puntini)
{
  const c = new Canvas(16, 16);
  c.set(0, 0, '#2a2052'); c.set(8, 8, '#2a2052');
  save('bg-tile.svg', c, 2);
}

// ---------------------------------------------------------------- GeoGoGo: isola di cubetti (terra/mare) con bandierina
{
  const c = new Canvas(96, 64);
  skyline(c, ['#16224a', '#1f3168']);
  const s = 7;
  const LAND = ['..gg..', '.gggg.', 'gggygg', 'ggggg.', '.ggg..', '..g...'];
  for (let gy = 0; gy < 6; gy++) {
    for (let gx = 0; gx < 6; gx++) {
      const ch = LAND[gy][gx];
      const cx = 44 + (gx - gy) * s;
      const cy = 18 + (gx + gy) * Math.floor(s / 2);
      if (ch === '.') c.cube(cx, cy + 2, s, 3, PAL.c, PAL.C, '#1f7fb0', null);
      else c.cube(cx, cy - 2, s, 7, ch === 'y' ? PAL.y : PAL.g, ch === 'y' ? PAL.Y : PAL.G, ch === 'y' ? '#b58600' : '#218a57');
    }
  }
  const FLAG = ['k.......', 'krrrwwgg', 'krrrwwgg', 'krrrwwgg', 'krrrwwgg', 'k.......', 'k.......', 'k.......', 'k.......'];
  c.sprite(FLAG, 43, 14);
  const PIN = ['.kkk.', 'kpppk', 'kpwpk', 'kpppk', '.kpk.', '..k..'];
  c.sprite(PIN, 68, 20);
  c.sprite(STAR, 10, 44);
  save('cover-geogogo.svg', c, 6);
}

// ---------------------------------------------------------------- BolognaPunk 2027: le due torri al neon sopra i portici
{
  const c = new Canvas(96, 64);
  skyline(c, ['#1a0f33', '#2a1650']);
  // luna e insegne
  c.rect(74, 6, 8, 8, PAL.y); c.rect(76, 8, 2, 2, PAL.Y);
  const s = 6;
  const put = (gx, gy, gz, top, left, right) => c.cube(46 + (gx - gy) * s, 44 + (gx + gy) * (s / 2) - gz * 6, s, 6, top, left, right);
  // portici (base)
  for (let gx = -2; gx <= 3; gx++) put(gx, 1, 0, '#6b4a8a', '#4b2f6b', '#3a2256');
  for (let gx = -2; gx <= 3; gx++) put(gx, 0, 0, '#7a5599', '#55357a', '#432763');
  // torre alta (Asinelli) e torre bassa pendente (Garisenda)
  for (let z = 1; z <= 7; z++) put(0, 0, z, z === 7 ? PAL.p : '#c96a4a', z % 2 ? '#a34f35' : '#b85a3c', '#7d3a26');
  for (let z = 1; z <= 4; z++) c.cube(46 + (2 - 0) * s + Math.floor(z / 2), 44 + (2 + 0) * (s / 2) - z * 6, s, 6, z === 4 ? PAL.c : '#c96a4a', '#a34f35', '#7d3a26');
  // neon
  c.rect(20, 46, 10, 2, PAL.p); c.rect(64, 50, 12, 2, PAL.c); c.rect(34, 54, 6, 2, PAL.g);
  c.sprite(SPARK, 8, 8); c.sprite(SPARK, 88, 30);
  save('cover-bolognapunk.svg', c, 6);
}

// ---------------------------------------------------------------- TanKoKo: carro armato isometrico a cubetti in un'arena
{
  const c = new Canvas(96, 64);
  skyline(c, ['#2b1b45', '#3b2860']);
  const U = 8; // lato di una casella in pixel
  // cubo in coordinate di griglia (anche frazionarie): z in pixel, size = mezzo lato, h = altezza
  const iso = (gx, gy, z, size, h, top, left, right, edge = PAL.k) =>
    c.cube(Math.round(46 + (gx - gy) * U), Math.round(34 + (gx + gy) * U / 2 - z), size, h, top, left, right, edge);
  for (let gy = -2; gy <= 3; gy++) for (let gx = -2; gx <= 4; gx++) iso(gx, gy, 0, U, 3, (gx + gy) % 2 ? '#4a3d86' : '#3d3170', '#2d2357', '#231a47');
  iso(4, -2, 8, U, 8, PAL.v, PAL.V, '#5b3aa3');
  iso(-2, 3, 8, U, 8, PAL.w, PAL.W, '#c9b783');
  // carro (dal fondo verso chi guarda): cingoli, scafo, torretta, canna puntata in avanti a destra
  for (const gy of [0, 1]) for (const gx of [0, 1, 2]) iso(gx, gy, 4, U, 4, '#3d3170', '#1b1438', '#120d26', null);
  for (const gy of [0, 1]) for (const gx of [0, 1, 2]) iso(gx, gy, 9, U - 1, 5, PAL.o, '#d9822b', '#b3641a', null);
  iso(1, 0.5, 16, 6, 6, '#ffd8a8', '#f08c00', '#c26a00');
  for (let k = 0; k < 7; k++) iso(1.9 + k * 0.4, 0.5, 14, 2, 3, PAL.k, PAL.k, PAL.k, null), iso(1.9 + k * 0.4, 0.5, 15, 2, 2, PAL.y, PAL.Y, '#b58600', null);
  // colpo, vampata e scintille
  iso(5.2, 0.5, 15, 3, 3, PAL.w, PAL.y, PAL.Y);
  c.sprite(STAR, 86, 36); c.sprite(SPARK, 8, 8); c.sprite(SPARK, 70, 6);
  save('cover-tankoko.svg', c, 6);
}
