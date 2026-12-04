/* BolognaPunk: generatore di ritratti pixel (32x32). Strati: sfondo, corpo, testa, volto, capelli, cappello, occhiali, cuffie, accessori, oggetti.
   Ricette scritte a mano per gli archetipi, fallback deterministico da hash per qualsiasi id nuovo. */
import { Grid, PAL, hash, rng, mix, shade, light, norm } from './pixel.js';

const SKINS = ['#ffd9b8', '#f6c394', '#e2a574', '#c98a5b', '#9b6238', '#6b4226'];
const HAIRS = ['#2a1a12', '#4a2c1a', '#8a5a2b', '#d9a441', '#c0392b', '#1b1b1b', '#cfd2dc', '#ff6b9a', '#63e6a5', '#5ad1ff', '#a37cf0'];
const NEON = [PAL.pink, PAL.cyan, PAL.mint, PAL.yellow, PAL.violet, PAL.orange];
const OUTFIT_COLS = ['#3d3170', '#7a52cc', '#2b9fd6', '#d9477a', '#2fb574', '#e0a800', '#c0392b', '#34495e', '#e67e22'];

// ---------------------------------------------------------------- sfondo: cielo a bande, skyline con le due torri, finestre al neon
export function drawBg(g, bg, seed) {
  const r = rng(seed ^ 0x9e3779b1);
  const top = bg.top, bot = bg.bot;
  for (let y = 0; y < 32; y++) {
    const band = Math.floor(y / 5);
    const t = Math.min(1, band / 5);
    for (let x = 0; x < 32; x++) {
      // riga di sfumatura a scacchi tra una banda e l'altra
      const tt = (y % 5 === 0 && (x + y) % 2 === 0) ? Math.max(0, (band - 1) / 5) : t;
      g.set(x, y, mix(top, bot, tt));
    }
  }
  for (let i = 0; i < 6; i++) g.set(r.int(32), r.int(9), i % 2 ? '#ffffff' : bg.neon);
  const far = mix(bot, PAL.ink, 0.45), near = mix(bot, PAL.ink, 0.72);
  let x = 0;
  while (x < 32) { const w = 3 + r.int(4), h = 6 + r.int(8); g.rect(x, 26 - h, w, h, far); x += w; }
  // le due torri (Asinelli alta, Garisenda bassa e pendente)
  const tx = r.pick([2, 3, 24, 25]);
  g.rect(tx, 7, 3, 20, near); g.tri(tx + 1, 3, 7, 1, near); g.set(tx + 1, 2, bg.neon);
  for (let y = 10; y < 26; y += 4) g.set(tx + 1, y, mix(near, bg.neon, 0.5));
  const gx = tx < 10 ? tx + 4 : tx - 5;
  for (let y = 0; y < 13; y++) g.rect(gx + (tx < 10 ? Math.floor(y / 6) : -Math.floor(y / 6)), 14 + y, 4, 1, shade(near, 0.1));
  // palazzi vicini con finestre al neon
  x = r.int(3) - 2;
  while (x < 32) {
    const w = 4 + r.int(4), h = 5 + r.int(9);
    g.rect(x, 28 - h, w, h, near);
    for (let wy = 28 - h + 1; wy < 27; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 2) if (r.int(3) === 0) g.set(wx, wy, r.pick([bg.neon, PAL.yellow, PAL.cyan, PAL.pink]));
    x += w + r.int(2);
  }
  g.rect(0, 27, 32, 5, shade(bot, 0.6));
  g.rect(0, 27, 32, 1, bg.neon);
  for (let i = 0; i < 32; i += 6) g.rect(i, 29, 3, 1, shade(bot, 0.4));
}

// ---------------------------------------------------------------- parti del corpo
const HEAD = ['..ssssss..', '.ssssssss.', 'ssssssssss', 'ssssssssss', 'ssssssssss', 'ssssssssss', 'ssssssssss', 'ssssssssss', '.ssssssSs.', '..SSSSSS..'];
const HX = 11, HY = 7;

function torsoBase(g, c) {
  const d = shade(c, 0.25);
  g.rect(9, 19, 14, 1, c); g.rect(7, 20, 18, 1, c); g.rect(6, 21, 20, 11, c);
  g.rect(6, 22, 2, 10, d); g.rect(24, 22, 2, 10, d);
}
function vNeck(g, s) { g.rect(14, 19, 4, 1, s.skin); g.rect(15, 20, 2, 1, s.skin); }

const OUTFITS = {
  hoodie(g, s, o) {
    torsoBase(g, o.c);
    g.rect(10, 18, 12, 2, shade(o.c, 0.3));
    vNeck(g, s); g.rect(14, 18, 4, 1, s.skin);
    g.rect(14, 21, 1, 3, PAL.cream); g.rect(17, 21, 1, 3, PAL.cream);
    g.rect(11, 27, 10, 4, shade(o.c, 0.15)); g.rect(11, 27, 10, 1, shade(o.c, 0.4));
    g.rect(6, 21, 1, 11, o.c2 || PAL.cyan); g.rect(25, 21, 1, 11, o.c2 || PAL.cyan); // striscia LED
  },
  jacket(g, s, o) {
    torsoBase(g, o.c);
    g.rect(13, 19, 6, 2, PAL.cream); g.rect(14, 21, 4, 3, PAL.cream);
    g.line(13, 19, 10, 28, shade(o.c, 0.5)); g.line(18, 19, 21, 28, shade(o.c, 0.5));
    g.rect(15, 24, 2, 8, PAL.grey);
    [[8, 20], [10, 20], [21, 20], [23, 20]].forEach(([x, y]) => g.set(x, y, '#cfd6e6'));
    const pc = o.patches || [PAL.pink, PAL.yellow, PAL.mint];
    g.rect(8, 24, 3, 3, pc[0]); g.set(9, 25, PAL.ink); g.rect(21, 26, 3, 3, pc[1]); g.rect(11, 29, 3, 2, pc[2]); g.rect(7, 28, 2, 2, pc[1]);
  },
  sweater(g, s, o) { // camicia + maglioncino pastello annodato sulle spalle
    torsoBase(g, PAL.cream);
    g.rect(13, 19, 6, 1, PAL.white); vNeck(g, s);
    g.rect(7, 20, 18, 3, o.c); g.rect(9, 19, 3, 1, o.c); g.rect(20, 19, 3, 1, o.c);
    g.rect(14, 21, 4, 3, shade(o.c, 0.2)); g.rect(15, 24, 2, 3, shade(o.c, 0.35));
    g.rect(12, 23, 2, 6, o.c); g.rect(18, 23, 2, 6, o.c);
    for (let y = 22; y < 29; y += 2) { g.set(12, y, light(o.c, 0.4)); g.set(19, y, light(o.c, 0.4)); }
  },
  apron(g, s, o) {
    torsoBase(g, o.c);
    vNeck(g, s);
    g.rect(12, 20, 8, 2, o.c2); g.rect(11, 22, 10, 10, o.c2);
    g.rect(11, 19, 1, 3, o.c2); g.rect(20, 19, 1, 3, o.c2);
    g.rect(13, 27, 6, 3, shade(o.c2, 0.18)); g.rect(13, 27, 6, 1, shade(o.c2, 0.4));
    [[14, 24], [17, 25], [12, 23], [19, 29], [8, 25], [23, 24]].forEach(([x, y]) => g.set(x, y, PAL.white)); // farina
  },
  hivis(g, s, o) {
    torsoBase(g, '#2d2357');
    vNeck(g, s);
    g.rect(8, 20, 16, 12, o.c); g.rect(10, 19, 3, 1, o.c); g.rect(19, 19, 3, 1, o.c);
    g.rect(14, 20, 4, 1, '#2d2357');
    g.rect(15, 21, 2, 11, shade(o.c, 0.3));
    g.rect(8, 24, 16, 1, '#e8eef8'); g.rect(8, 28, 16, 1, '#e8eef8');
    g.rect(11, 20, 1, 12, '#e8eef8'); g.rect(20, 20, 1, 12, '#e8eef8');
  },
  tweed(g, s, o) {
    torsoBase(g, o.c);
    for (let y = 20; y < 32; y++) for (let x = 7; x < 25; x++) if (g.get(x, y) === o.c && (x + y) % 2 === 0) g.set(x, y, light(o.c, 0.14));
    g.rect(13, 19, 6, 3, PAL.white); vNeck(g, s);
    g.line(12, 19, 13, 29, shade(o.c, 0.5)); g.line(19, 19, 18, 29, shade(o.c, 0.5));
    g.rect(14, 20, 4, 2, o.c2); g.rect(15, 22, 2, 2, o.c2); // papillon / cravatta
    g.rect(7, 27, 3, 3, shade(o.c, 0.45)); g.rect(22, 27, 3, 3, shade(o.c, 0.45)); // toppe ai gomiti
  },
  suit(g, s, o) {
    torsoBase(g, o.c);
    g.rect(13, 19, 6, 12, PAL.white); vNeck(g, s);
    g.line(12, 19, 14, 29, shade(o.c, 0.4)); g.line(19, 19, 17, 29, shade(o.c, 0.4));
    g.rect(15, 21, 2, 8, o.c2 || PAL.red);
  },
  tshirt(g, s, o) {
    torsoBase(g, o.c);
    vNeck(g, s); g.rect(13, 19, 1, 1, shade(o.c, 0.3)); g.rect(18, 19, 1, 1, shade(o.c, 0.3));
    g.sprite(['.1.1.', '11111', '.111.', '..1..'], 14, 23, { 1: o.c2 || PAL.pink });
  },
  cape(g, s, o) {
    torsoBase(g, PAL.cream);
    vNeck(g, s);
    g.rect(4, 21, 24, 11, o.c); g.rect(7, 19, 18, 2, o.c); g.rect(4, 22, 1, 10, shade(o.c, 0.3)); g.rect(27, 22, 1, 10, shade(o.c, 0.3));
    g.rect(12, 21, 8, 11, shade(o.c, 0.25));
    g.rect(14, 23, 4, 9, PAL.cream);
    g.rect(10, 19, 12, 2, PAL.cream); g.rect(14, 19, 4, 1, s.skin);
    g.rect(15, 21, 2, 2, PAL.yellow);
    g.rect(4, 30, 24, 2, o.c2 || PAL.yellow);
  },
  scarf(g, s, o) {
    torsoBase(g, o.c);
    vNeck(g, s);
    for (let x = 10; x < 22; x++) g.rect(x, 19, 1, 2, (x >> 1) % 2 ? o.c2 : PAL.white);
    for (let y = 21; y < 29; y++) g.rect(13, y, 3, 1, (y >> 1) % 2 ? o.c2 : PAL.white);
    g.rect(16, 22, 6, 6, o.c); g.sprite(['.1.', '111', '.1.'], 18, 24, { 1: PAL.white });
  },
  robe(g, s, o) {
    torsoBase(g, o.c);
    vNeck(g, s);
    [11, 15, 20].forEach((x) => g.rect(x, 22, 1, 10, shade(o.c, 0.3)));
    g.rect(6, 27, 20, 1, PAL.cream); g.rect(18, 28, 1, 4, PAL.cream); g.set(18, 31, PAL.yellow); // cordone
    g.sprite(['.222.', '21212', '.212.', '..2..'], 14, 21, { 1: '#fff1a8', 2: '#d4a017' }); // conchiglia
  },
  uniform(g, s, o) {
    torsoBase(g, o.c);
    g.rect(13, 19, 6, 1, PAL.white); vNeck(g, s);
    g.rect(14, 20, 4, 1, PAL.white);
    g.line(11, 19, 15, 25, PAL.yellow); g.line(20, 19, 16, 25, PAL.yellow); g.rect(15, 25, 2, 2, PAL.yellow); // fischietto
    [22, 25, 28].forEach((y) => { g.set(14, y, PAL.yellow); g.set(17, y, PAL.yellow); });
    g.rect(7, 20, 3, 2, PAL.yellow); g.rect(22, 20, 3, 2, PAL.yellow);
    g.rect(6, 26, 2, 3, PAL.cyan);
  },
  turtleneck(g, s, o) {
    torsoBase(g, o.c);
    g.rect(13, 17, 6, 3, o.c); g.rect(13, 17, 6, 1, shade(o.c, 0.3));
    g.rect(11, 29, 10, 2, shade(o.c, 0.3));
    g.rect(7, 20, 2, 1, o.c2 || PAL.cyan); // filo neon sulla spalla
  },
  blazer(g, s, o) { // blazer sopra maglietta con logo (startupper)
    torsoBase(g, o.c);
    g.rect(12, 19, 8, 13, o.c2 || PAL.cream); vNeck(g, s);
    g.line(11, 19, 13, 31, shade(o.c, 0.5)); g.line(20, 19, 18, 31, shade(o.c, 0.5));
    g.rect(11, 19, 2, 12, light(o.c, 0.12)); g.rect(19, 19, 2, 12, light(o.c, 0.12));
    g.sprite(['.1.', '111', '.1.'], 15, 24, { 1: PAL.pink });
    g.set(8, 24, light(o.c, 0.3)); g.set(23, 24, light(o.c, 0.3));
  },
  cardigan(g, s, o) {
    torsoBase(g, o.c);
    g.rect(13, 19, 6, 12, PAL.cream); vNeck(g, s);
    g.rect(15, 19, 2, 12, o.c);
    g.rect(12, 19, 1, 12, o.c); g.rect(19, 19, 1, 12, o.c);
    [22, 25, 28].forEach((y) => g.set(15, y, PAL.yellow));
    for (let y = 21; y < 31; y += 2) for (let x = 7; x < 12; x += 2) g.set(x, y, shade(o.c, 0.2));
  },
};

// ---------------------------------------------------------------- capelli
function hairCap(g, c) {
  const l = light(c, 0.35);
  g.rect(12, 6, 8, 1, c); g.rect(11, 7, 10, 2, c); g.rect(11, 9, 1, 2, c); g.rect(20, 9, 1, 2, c);
  g.set(13, 6, l); g.set(14, 7, l);
}
const HAIR = {
  short(g, s, c) { hairCap(g, c); },
  slick(g, s, c) { g.rect(12, 6, 8, 1, c); g.rect(11, 7, 10, 1, c); g.rect(11, 8, 6, 1, c); g.rect(11, 9, 1, 2, c); g.rect(20, 9, 1, 1, c); g.set(14, 6, light(c, 0.4)); g.set(15, 7, light(c, 0.4)); },
  long(g, s, c) { hairCap(g, c); g.rect(10, 8, 2, 13, c); g.rect(20, 8, 2, 13, c); g.rect(9, 12, 1, 8, shade(c, 0.2)); g.rect(22, 12, 1, 8, shade(c, 0.2)); },
  bob(g, s, c) { hairCap(g, c); g.rect(10, 8, 2, 7, c); g.rect(20, 8, 2, 7, c); },
  bun(g, s, c) { hairCap(g, c); g.rect(14, 3, 4, 3, c); g.rect(15, 2, 2, 1, c); g.set(15, 3, light(c, 0.4)); },
  curly(g, s, c) { hairCap(g, c); [12, 14, 16, 18].forEach((x) => g.rect(x, 5, 2, 1, c)); g.rect(10, 7, 1, 4, c); g.rect(21, 7, 1, 4, c); g.set(10, 6, c); g.set(21, 6, c); },
  mohawk(g, s, c) {
    g.rect(11, 8, 10, 1, shade(s.skin, 0.12));
    g.rect(14, 3, 4, 6, c); g.rect(15, 0, 2, 3, c); g.set(14, 2, c); g.set(17, 2, c); g.set(14, 1, c); g.set(17, 1, c);
    g.set(15, 1, light(c, 0.4));
  },
  dreads(g, s, c) {
    hairCap(g, c);
    [10, 11, 12, 19, 20, 21].forEach((x, i) => { const len = 17 + (i % 3) * 2; g.rect(x, 9, 1, len - 9, i % 2 ? c : shade(c, 0.25)); g.set(x, 13 + (i % 4) * 2, PAL.yellow); g.set(x, 17, [PAL.pink, PAL.cyan, PAL.mint][i % 3]); });
  },
  big(g, s, c) { // parrucca vistosa
    g.rect(9, 2, 14, 7, c); g.rect(11, 1, 10, 1, c); g.rect(8, 5, 1, 9, c); g.rect(23, 5, 1, 9, c);
    g.rect(9, 9, 3, 7, c); g.rect(20, 9, 3, 7, c); g.rect(12, 7, 8, 2, c);
    g.set(11, 3, light(c, 0.5)); g.set(18, 2, light(c, 0.5)); g.set(21, 6, PAL.white); g.set(10, 11, PAL.yellow);
  },
  grey(g, s, c) { hairCap(g, c); g.rect(10, 8, 1, 3, c); g.rect(21, 8, 1, 3, c); g.set(12, 5, c); g.set(19, 5, c); },
  bald(g, s, c) { g.rect(11, 9, 1, 2, c); g.rect(20, 9, 1, 2, c); g.set(14, 7, light(s.skin, 0.4)); g.set(15, 7, light(s.skin, 0.4)); },
};

// ---------------------------------------------------------------- cappelli
const HATS = {
  feluca(g, s, h) {
    const c = h.c, d = shade(c, 0.3);
    g.rect(9, 6, 14, 2, c); g.rect(12, 3, 8, 3, c); g.rect(12, 2, 8, 1, d);
    [[20, 2], [21, 2], [22, 1], [23, 1], [24, 0], [25, 0], [26, 0]].forEach(([x, y]) => g.set(x, y, c));
    g.set(27, 1, PAL.yellow); g.set(27, 0, PAL.yellow);
    g.rect(13, 1, 1, 2, PAL.yellow); g.set(14, 0, PAL.yellow); g.set(14, 1, PAL.white); // piuma
    g.rect(9, 8, 1, 6, PAL.yellow); g.rect(10, 8, 1, 4, PAL.mint); g.rect(21, 8, 1, 6, PAL.pink); g.rect(22, 8, 1, 5, PAL.cyan); // nastri colorati
    g.rect(12, 6, 8, 1, d);
    g.rect(15, 4, 2, 1, PAL.yellow);
    g.rect(6, 3, 1, 5, '#c9a066'); g.rect(5, 2, 3, 2, '#c9a066'); // cucchiaio di legno
  },
  flatcap(g, s, h) { const c = h.c; g.rect(11, 5, 10, 3, c); g.rect(12, 4, 8, 1, c); g.rect(17, 8, 6, 1, shade(c, 0.35)); g.set(15, 3, shade(c, 0.3)); for (let x = 12; x < 20; x += 2) g.set(x, 6, light(c, 0.2)); g.set(10, 8, c); g.set(11, 8, c); },
  helmet(g, s, h) { const c = h.c; g.rect(11, 4, 10, 4, c); g.rect(12, 3, 8, 1, c); g.rect(10, 6, 1, 4, c); g.rect(21, 6, 1, 4, c); g.rect(11, 5, 10, 1, h.c2 || PAL.cyan); g.set(14, 3, light(c, 0.5)); g.rect(16, 7, 5, 1, shade(c, 0.4)); g.set(10, 10, shade(c, 0.4)); g.set(21, 10, shade(c, 0.4)); },
  hardhat(g) { g.rect(11, 5, 10, 3, '#ffd43b'); g.rect(12, 4, 8, 1, '#ffd43b'); g.rect(15, 3, 2, 2, '#e0a800'); g.rect(9, 8, 14, 1, '#e0a800'); g.set(13, 5, '#fff1a8'); g.rect(11, 6, 10, 1, '#ffb02e'); },
  cap(g, s, h) { const c = h.c; g.rect(11, 4, 10, 4, c); g.rect(12, 3, 8, 1, c); g.rect(11, 7, 10, 1, shade(c, 0.35)); g.rect(12, 8, 10, 1, PAL.ink); g.rect(14, 4, 4, 2, PAL.yellow); g.set(15, 5, PAL.red); g.set(16, 5, PAL.red); },
  beanie(g, s, h) { const c = h.c; g.rect(11, 4, 10, 4, c); g.rect(12, 3, 8, 1, c); g.rect(11, 6, 10, 1, h.c2 || PAL.cream); g.disc(15, 2, 1, h.c2 || PAL.cream); for (let x = 12; x < 20; x += 2) g.set(x, 4, shade(c, 0.2)); },
  scarf(g, s, h) { const c = h.c; g.rect(11, 4, 10, 4, c); g.rect(10, 5, 12, 5, c); g.rect(10, 9, 2, 4, c); g.rect(20, 9, 2, 4, c); [[12, 5], [15, 6], [18, 5], [11, 8], [20, 8], [13, 4], [17, 4]].forEach(([x, y]) => g.set(x, y, h.c2 || PAL.cream)); g.rect(21, 12, 3, 2, c); g.set(23, 13, shade(c, 0.3)); },
  beret(g, s, h) { const c = h.c; g.rect(10, 5, 11, 2, c); g.rect(12, 4, 8, 1, c); g.rect(14, 3, 3, 1, c); g.set(15, 2, shade(c, 0.4)); g.rect(10, 7, 3, 1, shade(c, 0.3)); g.set(13, 5, light(c, 0.3)); },
  headband(g, s, h) { // fascia sudore (runner)
    const c = h.c; g.rect(10, 8, 12, 2, c); g.rect(10, 8, 12, 1, light(c, 0.3)); g.rect(21, 9, 3, 1, c); g.rect(23, 10, 1, 2, c); g.set(11, 9, shade(c, 0.3));
  },
  turban(g, s, h) { // turbante con gemma (cartomante)
    const c = h.c, d = shade(c, 0.3), a = h.c2 || PAL.yellow;
    g.rect(9, 3, 14, 6, c); g.rect(11, 1, 10, 2, c); g.rect(10, 9, 12, 1, d);
    for (let x = 9; x < 23; x += 2) { g.set(x, 4, d); g.set(x + 1, 6, d); g.set(x, 8, d); }
    g.line(10, 8, 21, 2, a); g.line(10, 9, 22, 3, shade(a, 0.25));
    g.rect(15, 5, 2, 2, PAL.cyan); g.set(15, 5, PAL.white); g.set(16, 3, a);
    g.rect(22, 9, 2, 4, c); g.rect(22, 12, 2, 1, d); g.set(10, 10, c); g.set(9, 10, c);
  },
  hood(g, s, h) { const c = h.c; g.rect(9, 3, 14, 6, c); g.rect(11, 2, 10, 1, c); g.rect(9, 9, 3, 9, c); g.rect(20, 9, 3, 9, c); g.rect(12, 7, 8, 1, shade(c, 0.5)); g.rect(11, 8, 1, 3, shade(c, 0.5)); g.rect(20, 8, 1, 3, shade(c, 0.5)); },
  bandana(g, s, h) { const c = h.c; g.rect(11, 5, 10, 3, c); g.rect(12, 4, 8, 1, c); g.rect(10, 8, 12, 1, c); for (let x = 12; x < 20; x += 2) g.set(x, 6, h.c2 || PAL.red); g.rect(21, 8, 3, 2, c); g.set(23, 10, c); },
};

// ---------------------------------------------------------------- occhiali
const GLASSES = {
  round(g, s, c = PAL.ink) { [12, 17].forEach((x) => { g.rect(x, 10, 3, 1, c); g.rect(x, 13, 3, 1, c); g.rect(x, 10, 1, 4, c); g.rect(x + 2, 10, 1, 4, c); }); g.rect(15, 11, 2, 1, c); g.set(11, 11, c); g.set(20, 11, c); },
  shades(g, s, c = PAL.ink) { g.rect(12, 10, 3, 3, c); g.rect(17, 10, 3, 3, c); g.rect(15, 10, 2, 1, c); g.set(11, 10, c); g.set(20, 10, c); g.set(12, 10, light(c, 0.7)); g.set(17, 10, light(c, 0.7)); },
  visor(g, s, c = PAL.cyan) { g.rect(10, 10, 12, 3, PAL.ink); g.rect(11, 10, 10, 2, c); g.rect(11, 12, 10, 1, shade(c, 0.35)); g.set(13, 10, '#ffffff'); g.set(14, 10, '#ffffff'); g.set(18, 11, PAL.red); g.set(19, 11, PAL.red); },
  star(g, s, c = PAL.pink) { g.rect(12, 10, 3, 3, c); g.rect(17, 10, 3, 3, c); g.set(13, 9, c); g.set(18, 9, c); g.set(11, 11, c); g.set(20, 11, c); g.rect(15, 10, 2, 1, c); g.set(13, 11, '#fff'); g.set(18, 11, '#fff'); },
};

function drawEyes(g, s) {
  const ink = PAL.ink;
  if (s.glasses === 'shades' || s.glasses === 'visor' || s.glasses === 'star') return;
  if (s.eyes === 'tired') {
    g.set(13, 12, ink); g.set(18, 12, ink); g.set(14, 12, ink); g.set(17, 12, ink);
    const bag = mix(s.skin, '#6a3fa0', 0.55); g.rect(12, 13, 3, 1, bag); g.rect(17, 13, 3, 1, bag);
  } else if (s.eyes === 'wide') { // occhi spalancati (matricola)
    g.rect(12, 10, 3, 3, PAL.white); g.rect(17, 10, 3, 3, PAL.white); g.rect(13, 11, 1, 2, ink); g.rect(18, 11, 1, 2, ink);
    g.rect(12, 9, 3, 1, ink); g.rect(17, 9, 3, 1, ink);
  } else if (s.eyes === 'sad') { // sopracciglia a tetto, sguardo basso (cantautore)
    g.set(12, 9, ink); g.set(13, 10, ink); g.set(19, 9, ink); g.set(18, 10, ink);
    g.rect(13, 12, 1, 1, ink); g.rect(18, 12, 1, 1, ink); g.set(13, 13, '#8fd3ff');
  } else if (s.eyes === 'happy') {
    g.set(12, 12, ink); g.set(13, 11, ink); g.set(14, 12, ink); g.set(17, 12, ink); g.set(18, 11, ink); g.set(19, 12, ink);
  } else { g.rect(13, 11, 1, 2, ink); g.rect(18, 11, 1, 2, ink); }
}
function drawMouth(g, s) {
  const m = '#7a2b3a', ink = PAL.ink;
  switch (s.mouth) {
    case 'grin': g.set(13, 14, ink); g.set(18, 14, ink); g.rect(14, 14, 4, 1, PAL.white); g.rect(13, 15, 6, 1, ink); break;
    case 'neutral': g.rect(14, 15, 4, 1, m); break;
    case 'o': g.rect(15, 14, 2, 2, m); break;
    case 'sad': g.rect(14, 15, 4, 1, m); g.set(13, 16, m); g.set(18, 16, m); break;
    case 'smirk': g.rect(14, 15, 3, 1, m); g.set(17, 14, m); g.set(18, 13, m); break;
    default: g.set(13, 14, m); g.rect(14, 15, 4, 1, m); g.set(18, 14, m);
  }
  if (s.blush) { const b = mix(s.skin, PAL.pink, 0.55); g.set(12, 14, b); g.set(19, 14, b); g.set(12, 13, b); g.set(19, 13, b); }
}
function drawBeard(g, s) {
  const b = s.beard; if (!b) return;
  const c = b.c || '#4a2c1a';
  if (b.type === 'moustache') { g.rect(13, 13, 6, 1, c); g.rect(12, 14, 1, 2, c); g.rect(19, 14, 1, 2, c); }
  else if (b.type === 'big') { g.rect(12, 13, 8, 1, c); g.rect(11, 14, 1, 3, c); g.rect(20, 14, 1, 3, c); g.rect(13, 12, 2, 1, c); g.rect(17, 12, 2, 1, c); }
  else if (b.type === 'goatee') { g.rect(14, 16, 4, 2, c); g.rect(14, 13, 4, 1, c); }
  else if (b.type === 'stubble') { for (let y = 13; y < 17; y++) for (let x = 12; x < 20; x += 2) if ((x + y) % 3) g.set(x + (y % 2), y, shade(s.skin, 0.28)); }
}
function drawHeadphones(g, c) {
  g.rect(10, 4, 12, 1, c); g.rect(9, 5, 1, 4, c); g.rect(22, 5, 1, 4, c);
  g.rect(8, 9, 3, 5, c); g.rect(21, 9, 3, 5, c); g.rect(9, 10, 1, 3, light(c, 0.5)); g.rect(22, 10, 1, 3, light(c, 0.5));
}

// ---------------------------------------------------------------- dietro il corpo
const BEHIND = {
  cube(g, s) { // zaino cubico da rider
    const c = s.cubeC || PAL.pink;
    g.rect(3, 12, 26, 17, c); g.rect(3, 12, 26, 2, light(c, 0.35)); g.rect(3, 27, 26, 2, shade(c, 0.35));
    g.sprite(['.11.11.', '1.1.1.1', '.11111.'], 4, 15, { 1: shade(c, 0.4) });
    g.rect(26, 14, 2, 8, shade(c, 0.3));
  },
  portico(g, s) { // portico con archi dietro al runner
    const c = '#c98a5b', d = shade(c, 0.35);
    g.rect(0, 10, 32, 4, c); g.rect(0, 10, 32, 1, light(c, 0.35));
    [0, 10, 21].forEach((x) => { g.rect(x, 14, 3, 14, c); g.rect(x, 14, 1, 14, light(c, 0.2)); g.rect(x + 2, 14, 1, 14, d); });
    [3, 13, 24].forEach((x) => { g.rect(x, 14, 7, 1, d); g.rect(x + 1, 15, 5, 1, d); g.rect(x + 2, 16, 3, 1, d); });
    for (let i = 0; i < 5; i++) g.rect(i * 6 + 2, 26 + (i % 2), 28 - i * 6, 1, '#e8c48f'); // gradini
    g.rect(0, 28, 32, 1, '#e8c48f');
  },
  bigpack(g, s) { // zaino enorme da matricola
    const c = s.packC || PAL.pink;
    g.rect(1, 6, 30, 24, c); g.rect(1, 6, 30, 2, light(c, 0.35)); g.rect(1, 28, 30, 2, shade(c, 0.35)); g.rect(2, 4, 28, 2, shade(c, 0.15));
    g.rect(2, 11, 6, 8, shade(c, 0.25)); g.rect(24, 11, 6, 8, shade(c, 0.25)); g.rect(3, 12, 4, 1, PAL.yellow); g.rect(25, 12, 4, 1, PAL.yellow);
    g.sprite(['1.1', '.1.', '1.1'], 27, 22, { 1: PAL.yellow }); g.rect(4, 22, 4, 3, PAL.cyan); // toppe
    g.rect(9, 8, 14, 2, shade(c, 0.4));
  },
  backpack(g, s) { const c = s.packC || '#e67e22'; g.rect(5, 16, 22, 14, c); g.rect(5, 16, 22, 2, light(c, 0.3)); g.rect(8, 20, 3, 8, shade(c, 0.3)); g.rect(21, 20, 3, 8, shade(c, 0.3)); },
};

// ---------------------------------------------------------------- oggetti
const PROPS = {
  dog(g) {
    const b = '#b9783f', B = '#7a4a22';
    g.rect(1, 25, 8, 4, b); g.rect(1, 25, 8, 1, light(b, 0.25)); g.rect(0, 23, 2, 3, b);
    g.rect(7, 21, 6, 6, b); g.rect(7, 20, 2, 3, B); g.rect(12, 22, 1, 3, B); g.rect(11, 23, 2, 2, '#ffd9b8');
    g.set(9, 22, PAL.ink); g.set(12, 23, PAL.ink); g.rect(10, 25, 2, 2, PAL.pink);
    g.rect(7, 26, 4, 1, PAL.grey); g.set(7, 25, '#fff'); g.set(9, 25, '#fff'); // collare con borchie
    g.rect(2, 29, 2, 2, B); g.rect(6, 29, 2, 2, B); g.rect(9, 29, 2, 2, B);
    g.rect(4, 25, 2, 2, B);
  },
  megaphone(g) {
    for (let x = 23; x < 31; x++) { const hh = 1 + Math.floor((x - 23) * 0.7); g.rect(x, 17 - hh, 1, 2 * hh + 1, x % 2 ? '#e8eef8' : PAL.pink); }
    g.rect(21, 16, 3, 3, PAL.grey); g.rect(22, 19, 2, 4, PAL.ink);
    g.set(29, 8, PAL.yellow); g.set(27, 7, PAL.yellow); g.set(31, 6, PAL.cyan);
  },
  spritz(g) {
    const gl = '#d8f3ff';
    g.rect(24, 15, 7, 1, gl); g.rect(24, 16, 1, 5, gl); g.rect(30, 16, 1, 5, gl); g.rect(25, 21, 5, 1, gl);
    g.rect(25, 17, 5, 4, '#ff7a1a'); g.rect(25, 17, 5, 1, '#ffb066');
    g.rect(27, 22, 1, 5, gl); g.rect(25, 27, 5, 1, gl);
    g.rect(28, 11, 1, 7, PAL.red); g.rect(26, 12, 1, 4, '#6b8e23'); g.set(26, 11, '#6bbf3a'); g.disc(30, 15, 1, '#ffa94d');
  },
  rolling(g) {
    const w = '#e8c48f';
    g.rect(14, 26, 3, 3, '#a8742f'); g.rect(17, 25, 10, 5, w); g.rect(17, 25, 10, 1, light(w, 0.4)); g.rect(27, 26, 3, 3, '#a8742f');
    g.rect(2, 22, 11, 9, '#fff0b8'); g.rect(2, 22, 11, 1, '#fffbe0'); for (let x = 2; x < 13; x += 3) g.rect(x, 30, 2, 1, '#e8d588'); g.rect(2, 26, 11, 1, '#f0dc90');
  },
  trolley(g) {
    g.rect(22, 16, 8, 10, '#b03030'); for (const x of [24, 27]) g.rect(x, 16, 1, 10, '#1f5a2e'); for (const y of [19, 23]) g.rect(22, y, 8, 1, '#1f5a2e');
    g.rect(20, 12, 1, 6, PAL.grey); g.rect(20, 12, 5, 1, PAL.grey);
    g.rect(22, 26, 8, 1, PAL.grey); g.disc(23, 28, 1, PAL.ink); g.disc(29, 28, 1, PAL.ink);
    g.rect(27, 12, 1, 5, '#6bbf3a'); g.rect(28, 13, 1, 3, '#2fb574'); g.rect(26, 14, 1, 2, '#2fb574');
  },
  fence(g) {
    for (let x = 0; x < 32; x++) for (let y = 25; y < 31; y++) { if (y <= 26 || y >= 29) g.set(x, y, ((x + y) % 4 < 2) ? PAL.orange : PAL.white); }
    g.rect(1, 25, 2, 7, PAL.grey); g.rect(29, 25, 2, 7, PAL.grey); g.rect(0, 31, 32, 1, PAL.ink);
    g.rect(14, 24, 4, 1, PAL.yellow); g.set(15, 23, PAL.yellow); g.set(16, 23, PAL.yellow);
  },
  laundry(g) {
    g.rect(1, 21, 9, 9, PAL.cyan); g.rect(2, 20, 7, 1, PAL.cyan); for (let x = 1; x < 10; x += 3) g.rect(x, 21, 1, 9, PAL.white);
    g.rect(4, 18, 3, 3, PAL.cream); g.rect(5, 17, 1, 1, PAL.cream); g.rect(1, 29, 9, 1, shade(PAL.cyan, 0.35));
    g.sprite(['1.1', '.1.', '1.1'], 3, 24, { 1: PAL.pink });
    g.rect(8, 21, 2, 2, '#fff');
  },
  noodles(g) {
    g.rect(24, 22, 7, 7, '#d33a3a'); g.rect(24, 22, 7, 1, '#ff6b6b'); g.rect(25, 24, 5, 2, PAL.white); g.rect(24, 21, 7, 1, '#fff'); g.rect(25, 29, 5, 1, '#8a1f1f');
    g.rect(26, 15, 1, 7, '#c9a066'); g.rect(28, 14, 1, 8, '#c9a066'); g.rect(26, 19, 4, 2, '#ffd43b');
    g.set(25, 12, PAL.cyan); g.set(29, 11, PAL.cyan); g.set(27, 10, PAL.cyan);
  },
  coffee(g) {
    g.rect(24, 22, 6, 6, PAL.white); g.rect(24, 22, 6, 1, '#6b3f1f'); g.rect(30, 23, 2, 3, PAL.white); g.rect(31, 24, 1, 1, PAL.panel); g.rect(24, 28, 6, 1, '#cfd6e6');
    g.set(26, 20, PAL.cyan); g.set(27, 19, PAL.cyan); g.set(26, 18, PAL.cyan); g.set(28, 20, PAL.cyan);
  },
  papers(g) {
    g.rect(1, 24, 10, 7, PAL.cream); g.rect(0, 22, 9, 3, '#fff'); g.rect(2, 20, 8, 3, PAL.cream); g.rect(1, 18, 7, 3, '#fff');
    g.rect(1, 27, 10, 1, '#c9bda0'); g.rect(1, 30, 10, 1, '#c9bda0');
    g.rect(9, 20, 3, 3, PAL.yellow); g.rect(3, 25, 3, 3, PAL.pink); g.rect(7, 28, 3, 2, PAL.mint);
    g.line(1, 23, 8, 23, PAL.red); g.set(4, 21, PAL.red);
  },
  guitar(g) {
    const w = '#b5651d';
    g.disc(25, 25, 4, w); g.disc(24, 21, 3, w); g.disc(25, 25, 1, PAL.ink); g.rect(24, 24, 3, 1, light(w, 0.3));
    g.rect(27, 10, 2, 11, '#6b3f1f'); g.rect(26, 7, 4, 3, PAL.ink); g.set(26, 8, PAL.yellow); g.set(29, 8, PAL.yellow);
  },
  laptop(g) {
    g.rect(19, 29, 12, 2, PAL.grey); g.rect(20, 20, 10, 9, PAL.ink); g.rect(21, 21, 8, 7, '#0f3d2a');
    g.rect(22, 22, 5, 1, PAL.mint); g.rect(22, 24, 3, 1, PAL.mint); g.rect(22, 26, 6, 1, PAL.cyan); g.rect(27, 21, 2, 2, PAL.pink);
    g.rect(19, 28, 1, 1, PAL.pink); g.rect(31, 28, 1, 1, PAL.cyan);
  },
  jug(g) {
    g.disc(26, 25, 4, '#d4a017'); g.rect(24, 22, 5, 1, '#8a5a1a'); g.rect(24, 27, 5, 1, '#8a5a1a'); g.rect(25, 17, 3, 5, '#8c2f39'); g.rect(25, 15, 3, 2, '#c9a066');
    g.set(24, 24, '#f1d36b'); g.set(25, 23, '#f1d36b'); g.rect(29, 20, 1, 5, '#d4a017');
  },
  basketball(g) {
    g.disc(26, 25, 4, '#ff7a1a'); g.rect(22, 25, 9, 1, PAL.ink); g.rect(26, 21, 1, 9, PAL.ink); g.set(24, 23, PAL.ink); g.set(28, 27, PAL.ink); g.set(24, 27, PAL.ink); g.set(28, 23, PAL.ink); g.set(25, 22, '#ffb066');
  },
  staff(g) {
    g.rect(28, 8, 1, 24, '#8a5a2b'); g.sprite(['.222.', '21212', '.212.', '..2..'], 26, 4, { 1: '#fff1a8', 2: '#d4a017' }); g.rect(26, 14, 3, 3, '#c98a3a'); g.rect(27, 13, 1, 1, '#8a5a2b');
  },
  vinyl(g) {
    g.disc(8, 24, 7, PAL.ink); g.ring(8, 24, 5, '#3d3170'); g.disc(8, 24, 2, PAL.pink); g.set(8, 24, PAL.cream); g.set(5, 20, '#fff'); g.set(6, 19, '#fff');
  },
  bike(g) {
    g.ring(6, 25, 6, PAL.cyan, 1); g.ring(6, 25, 5, PAL.ink, 1); g.disc(6, 25, 1, PAL.cream);
    g.line(6, 25, 6, 19, PAL.grey); g.line(6, 25, 11, 25, PAL.grey); g.line(6, 25, 1, 25, PAL.grey); g.line(6, 25, 9, 29, PAL.grey); g.line(6, 25, 3, 29, PAL.grey);
  },
  blueprint(g) {
    g.rect(25, 10, 5, 18, PAL.cream); g.rect(25, 10, 5, 2, '#c9bda0'); g.rect(25, 26, 5, 2, '#c9bda0'); g.rect(25, 17, 5, 2, PAL.cyan); g.set(28, 23, PAL.cyan);
  },
  bag(g) {
    g.rect(22, 19, 8, 10, '#ffe9a0'); g.rect(22, 19, 8, 1, '#fff'); g.rect(24, 16, 1, 3, '#a8742f'); g.rect(27, 16, 1, 3, '#a8742f'); g.rect(24, 16, 4, 1, '#a8742f');
    g.rect(26, 12, 2, 7, '#6bbf3a'); g.rect(25, 12, 1, 3, '#2fb574'); g.rect(28, 13, 1, 3, '#2fb574'); g.rect(23, 23, 6, 2, PAL.red);
  },
  books(g) {
    g.rect(21, 27, 10, 3, PAL.red); g.rect(22, 24, 9, 3, PAL.violet); g.rect(21, 21, 8, 3, '#2fb574'); g.rect(21, 29, 10, 1, shade(PAL.red, 0.4)); g.rect(23, 25, 7, 1, PAL.cream); g.rect(22, 22, 6, 1, PAL.cream);
  },
  tankard(g) {
    g.rect(23, 20, 7, 8, '#e0a800'); g.rect(23, 20, 7, 1, '#fff1a8'); g.rect(30, 21, 2, 5, '#e0a800'); g.rect(31, 22, 1, 3, PAL.panel);
    g.rect(23, 17, 7, 3, PAL.white); g.set(24, 16, PAL.white); g.set(27, 16, PAL.white); g.set(29, 17, PAL.white); g.rect(23, 27, 7, 1, '#8a6a00');
  },
  scanner(g) { g.rect(24, 19, 6, 10, PAL.ink); g.rect(25, 20, 4, 4, PAL.mint); g.set(26, 21, PAL.ink); g.rect(25, 26, 4, 1, PAL.red); g.rect(25, 24, 4, 1, PAL.cyan); },
  wrench(g) { g.line(24, 28, 29, 18, PAL.grey); g.line(25, 28, 30, 18, PAL.grey); g.rect(28, 14, 4, 3, PAL.grey); g.rect(29, 14, 2, 2, PAL.ink); },
  mic(g) { g.rect(26, 18, 2, 11, PAL.grey); g.disc(27, 16, 2, PAL.pink); g.set(26, 15, '#fff'); g.rect(24, 8, 1, 3, PAL.yellow); g.rect(30, 9, 1, 3, PAL.cyan); },
  lantern(g) { g.rect(25, 17, 5, 8, PAL.ink); g.rect(26, 18, 3, 6, PAL.yellow); g.rect(26, 15, 3, 2, PAL.grey); g.rect(27, 14, 1, 1, PAL.grey); },
};
PROPS.bottle = (g) => { g.rect(25, 18, 4, 10, PAL.cyan); g.rect(25, 18, 4, 1, PAL.white); g.rect(26, 16, 2, 2, PAL.white); g.rect(25, 22, 4, 3, PAL.white); g.set(26, 23, PAL.pink); g.set(27, 20, '#fff'); };
PROPS.selfie = (g) => { // telefono su asta
  g.rect(27, 14, 1, 16, PAL.grey); g.rect(24, 3, 7, 11, PAL.ink); g.rect(25, 4, 5, 8, '#2b9fd6'); g.rect(25, 4, 5, 2, '#8fe0ff'); g.rect(26, 7, 3, 3, PAL.pink); g.set(27, 12, PAL.white); g.set(24, 6, PAL.white);
};
PROPS.ringlight = (g) => { g.ring(5, 7, 5, '#fff4d6', 2); g.ring(5, 7, 3, PAL.white, 1); g.rect(4, 12, 2, 12, PAL.grey); g.rect(2, 24, 6, 1, PAL.grey); g.set(8, 3, PAL.white); };
PROPS.tortellino = (g) => { g.disc(6, 26, 4, '#f0d58c'); g.rect(2, 26, 9, 3, null); g.rect(2, 27, 9, 2, '#f0d58c'); g.rect(3, 22, 7, 2, '#f0d58c'); g.rect(4, 25, 3, 3, '#c9a550'); g.set(5, 24, '#fff'); g.set(8, 22, '#fff'); };
PROPS.rocketlaptop = (g) => { // portatile con razzo sullo schermo
  g.rect(18, 29, 14, 3, PAL.grey); g.rect(19, 19, 12, 10, PAL.ink); g.rect(20, 20, 10, 8, '#1a1a4a');
  g.rect(24, 21, 2, 5, PAL.white); g.rect(24, 21, 2, 1, PAL.red); g.set(23, 25, PAL.red); g.set(26, 25, PAL.red); g.rect(24, 26, 2, 1, PAL.yellow); g.set(24, 27, PAL.orange); g.set(21, 22, PAL.yellow); g.set(28, 24, PAL.cyan);
};
PROPS.crystal = (g) => { g.disc(26, 24, 4, '#a37cf0'); g.rect(22, 27, 9, 3, '#6b4a1a'); g.rect(23, 29, 7, 2, '#4a3010'); g.set(24, 22, PAL.white); g.set(25, 21, PAL.white); g.rect(26, 24, 2, 1, PAL.cyan); g.set(28, 26, '#d9c2ff'); };
PROPS.tarot = (g) => {
  g.rect(1, 20, 6, 9, PAL.cream); g.rect(2, 21, 4, 7, '#6b3fa0'); g.sprite(['.1.', '111', '.1.'], 2, 23, { 1: PAL.yellow });
  g.rect(5, 18, 6, 9, PAL.white); g.rect(6, 19, 4, 7, '#2b9fd6'); g.disc(8, 22, 1, PAL.yellow); g.set(8, 25, PAL.pink);
};
const PROP_KEYS = ['megaphone', 'spritz', 'coffee', 'laptop', 'books', 'tankard', 'noodles', 'guitar', 'bag', 'lantern'];

// ---------------------------------------------------------------- accessori
const ACC = {
  hearts(g) { // triplo cuore sul petto e cuoricini attorno
    const H = ['1.1', '111', '.1.'];
    g.sprite(H, 10, 22, { 1: PAL.pink }); g.sprite(H, 13, 24, { 1: PAL.violet }); g.sprite(H, 10, 26, { 1: PAL.cyan });
    const B = ['.1.1.', '11111', '.111.', '..1..'];
    g.sprite(B, 1, 6, { 1: PAL.pink }); g.sprite(B, 25, 3, { 1: PAL.violet }); g.sprite(B, 25, 14, { 1: PAL.cyan }); g.sprite(H, 3, 15, { 1: PAL.yellow });
  },
  boa(g) { for (let x = 8; x < 24; x++) g.rect(x, 18 + (x % 2), 1, 3, x % 3 ? PAL.pink : '#ffb3cf'); g.rect(8, 21, 3, 6, PAL.pink); g.set(9, 24, '#ffb3cf'); g.set(10, 22, '#ffb3cf'); },
  sparkles(g) { [[3, 4], [27, 8], [4, 18], [28, 20]].forEach(([x, y]) => { g.set(x, y, '#fff'); g.set(x - 1, y, PAL.yellow); g.set(x + 1, y, PAL.yellow); g.set(x, y - 1, PAL.yellow); g.set(x, y + 1, PAL.yellow); }); },
  likes(g) { // cuoricini che salgono dal telefono
    const H = ['1.1', '111', '.1.'];
    g.sprite(H, 21, 1, { 1: PAL.pink }); g.sprite(H, 29, 14, { 1: PAL.red }); g.sprite(H, 12, 0, { 1: PAL.pink }); g.sprite(H, 2, 18, { 1: PAL.yellow });
  },
  confetti(g) { [[2, 2, PAL.pink], [7, 5, PAL.yellow], [26, 3, PAL.cyan], [29, 8, PAL.mint], [5, 14, PAL.cyan], [28, 17, PAL.pink], [10, 1, PAL.mint], [22, 0, PAL.yellow], [1, 9, PAL.yellow], [30, 2, PAL.pink]].forEach(([x, y, c], i) => { g.rect(x, y, 2, 1, c); if (i % 2) g.set(x, y + 1, c); }); },
  lanyard(g) { g.line(12, 18, 15, 26, PAL.cyan); g.line(20, 18, 17, 26, PAL.cyan); g.rect(13, 26, 6, 5, PAL.white); g.rect(13, 26, 6, 1, PAL.red); g.rect(14, 28, 4, 1, PAL.grey); g.set(14, 27, PAL.ink); },
  bulb(g) { g.disc(26, 5, 3, PAL.yellow); g.rect(25, 9, 3, 2, PAL.grey); g.set(25, 4, PAL.white); g.set(26, 3, PAL.white); [[21, 5], [31, 5], [22, 0], [30, 0]].forEach(([x, y]) => g.set(x, y, PAL.yellow)); g.set(26, 0, PAL.yellow); },
  notes(g) { [[3, 4], [26, 6], [2, 14]].forEach(([x, y], i) => { g.rect(x, y + 3, 2, 2, PAL.cyan); g.rect(x + 1, y, 1, 4, PAL.cyan); if (i !== 1) g.set(x + 2, y, PAL.cyan); }); },
  moonstars(g) { g.disc(4, 5, 3, PAL.yellow); g.disc(6, 4, 3, '#2d2357'); g.set(26, 4, '#fff'); g.set(25, 4, PAL.yellow); g.set(27, 4, PAL.yellow); g.set(26, 3, PAL.yellow); g.set(26, 5, PAL.yellow); g.set(29, 10, '#fff'); g.set(2, 13, '#fff'); g.set(28, 16, PAL.yellow); },
  sweat(g) { [[9, 13], [22, 10], [8, 17]].forEach(([x, y]) => { g.set(x, y, '#8fe0ff'); g.set(x, y + 1, '#8fe0ff'); g.set(x, y + 2, PAL.white); }); g.line(1, 20, 6, 20, PAL.white); g.line(0, 24, 5, 24, PAL.white); }, // linee di velocita'
  facepaint(g) { g.rect(12, 12, 3, 1, PAL.red); g.rect(17, 12, 3, 1, PAL.white); g.set(12, 13, PAL.red); g.set(19, 13, PAL.white); },
  pencil(g) { g.rect(21, 6, 1, 4, PAL.yellow); g.set(21, 10, PAL.pink); },
  badgeDOC(g) { g.rect(7, 23, 5, 3, PAL.red); g.rect(8, 24, 3, 1, PAL.cream); },
  dots(g) { g.rect(24, 5, 1, 1, PAL.cream); g.rect(26, 5, 1, 1, PAL.cream); g.rect(28, 5, 1, 1, PAL.cream); },
};

// ---------------------------------------------------------------- ricette
const bgp = (top, bot, neon) => ({ top, bot, neon });
const base = (o) => Object.assign({ skin: SKINS[1], eyes: 'normal', mouth: 'smile', hair: null, hat: null, glasses: null, headphones: null, beard: null, outfit: { type: 'tshirt', c: '#3d3170', c2: PAL.pink }, acc: [], props: [], behind: null, blush: false, bg: bgp('#2d2357', '#5a2a8a', PAL.pink) }, o);

export const RECIPES = [
  // ---- ricette ad id esatto (racers.json): hanno la precedenza sul riconoscimento per nome
  { id: 'runner', name: 'runner-san-luca', re: /^$/, build: () => base({ skin: SKINS[3], mouth: 'grin', eyes: 'happy', hair: { style: 'short', c: '#1b1b1b' }, hat: { type: 'headband', c: PAL.red }, outfit: { type: 'tshirt', c: '#2fb574', c2: PAL.white }, behind: 'portico', acc: ['sweat'], props: ['bottle'], bg: bgp('#5ad1ff', '#e0663f', PAL.yellow) }) },
  { id: 'influencer', name: 'influencer', re: /^$/, build: () => base({ skin: SKINS[1], mouth: 'grin', eyes: 'happy', blush: true, hair: { style: 'long', c: '#d9a441' }, outfit: { type: 'tshirt', c: '#ff6b9a', c2: PAL.white }, acc: ['likes'], props: ['ringlight', 'selfie', 'tortellino'], bg: bgp('#2d2357', '#a37cf0', PAL.pink) }) },
  { id: 'matricola', name: 'matricola', re: /^$/, build: () => base({ skin: SKINS[0], mouth: 'o', eyes: 'wide', hair: { style: 'short', c: '#c0392b' }, outfit: { type: 'hoodie', c: '#2fb574', c2: PAL.yellow }, behind: 'bigpack', packC: PAL.pink, acc: ['lanyard', 'confetti'], bg: bgp('#2d2357', '#2b9fd6', PAL.yellow) }) },
  { id: 'startupper', name: 'startupper', re: /^$/, build: () => base({ skin: SKINS[2], mouth: 'smirk', hair: { style: 'slick', c: '#4a2c1a' }, outfit: { type: 'blazer', c: '#34495e', c2: PAL.white }, acc: ['bulb'], props: ['rocketlaptop'], bg: bgp('#1b1438', '#2b9fd6', PAL.cyan) }) },
  { id: 'cantautore', name: 'cantautore-triste', re: /^$/, build: () => base({ skin: SKINS[1], mouth: 'sad', eyes: 'sad', hair: { style: 'long', c: '#4a2c1a' }, hat: { type: 'beret', c: '#8c2f39' }, beard: { type: 'stubble' }, outfit: { type: 'scarf', c: '#4a3d86', c2: PAL.cream }, acc: ['notes'], props: ['guitar'], bg: bgp('#120c2a', '#3a2a6a', PAL.cyan) }) },
  { id: 'cartomante', name: 'cartomante', re: /^$/, build: () => base({ skin: SKINS[3], mouth: 'smirk', hat: { type: 'turban', c: '#6b3fa0', c2: PAL.yellow }, outfit: { type: 'cape', c: '#4a2a8a', c2: PAL.yellow }, acc: ['moonstars'], props: ['crystal', 'tarot'], bg: bgp('#120c2a', '#5a2a8a', PAL.violet) }) },
  { name: 'goliardo', re: /goliard|feluca|gaudeamus/, build: () => base({ skin: SKINS[1], mouth: 'grin', eyes: 'happy', hair: { style: 'short', c: '#4a2c1a' }, hat: { type: 'feluca', c: '#8b1e3f' }, outfit: { type: 'cape', c: '#8b1e3f', c2: PAL.yellow }, props: ['tankard'], acc: ['sparkles'], bg: bgp('#3a1030', '#8b1e3f', PAL.yellow) }) },
  { name: 'poliamorosa', re: /poliamor|polyam|polycule/, build: () => base({ skin: SKINS[2], mouth: 'grin', eyes: 'happy', blush: true, hair: { style: 'long', c: '#a37cf0' }, outfit: { type: 'tshirt', c: '#ff6b9a', c2: '#fff4d6' }, acc: ['hearts'], bg: bgp('#2d2357', '#ff6b9a', PAL.cyan) }) },
  { name: 'punkabbestia', re: /punk|dread|bestia/, build: () => base({ skin: SKINS[1], mouth: 'smirk', hair: { style: 'mohawk', c: PAL.pink }, outfit: { type: 'jacket', c: '#25202e', patches: [PAL.yellow, PAL.mint, PAL.pink] }, props: ['dog'], bg: bgp('#1b1438', '#7a52cc', PAL.mint) }) },
  { name: 'dj-attivista', re: /\bdj\b|centro sociale|centri sociali|attivist|activist|\bucs\b|occupa|squat/, build: () => base({ skin: SKINS[3], mouth: 'grin', hair: { style: 'short', c: '#1b1b1b' }, headphones: PAL.pink, outfit: { type: 'hoodie', c: '#d7263d', c2: PAL.cyan }, props: ['vinyl', 'megaphone'], bg: bgp('#1b1438', '#d7263d', PAL.cyan) }) },
  { name: 'fighetto-bene', re: /fighett|bologna bene|\bbene\b|posh|snob|collin|\bcolli\b|hill|spritz|yacht/, build: () => base({ skin: SKINS[0], mouth: 'smirk', hair: { style: 'slick', c: '#d9a441' }, glasses: 'shades', gc: '#2a2a3a', outfit: { type: 'sweater', c: '#ffb3cf' }, props: ['spritz'], bg: bgp('#3d5a9a', '#ffb3cf', PAL.yellow) }) },
  { name: 'umarell', re: /umarell/, build: () => base({ skin: SKINS[1], mouth: 'neutral', hair: { style: 'grey', c: '#cfd2dc' }, hat: { type: 'flatcap', c: '#7a6a52' }, glasses: 'visor', gc: PAL.cyan, beard: { type: 'stubble' }, outfit: { type: 'cardigan', c: '#6b7a3a' }, props: ['fence'], bg: bgp('#2d2357', '#e0a800', PAL.cyan) }) },
  { name: 'sfoglina', re: /sfoglin|pasta|mattarello|rolling|tortell|tagliatell/, build: () => base({ skin: SKINS[1], mouth: 'grin', eyes: 'happy', blush: true, hat: { type: 'bandana', c: '#fff4d6', c2: PAL.red }, hair: { style: 'bun', c: '#4a2c1a' }, outfit: { type: 'apron', c: '#b03030', c2: '#fff4d6' }, props: ['rolling'], bg: bgp('#8a5a1a', '#ffd43b', PAL.pink) }) },
  { name: 'zdaura', re: /zdaur|zdora|nonna|signora|granny|carrello/, build: () => base({ skin: SKINS[0], mouth: 'neutral', hair: { style: 'curly', c: '#cfd2dc' }, hat: { type: 'scarf', c: '#2fb574', c2: PAL.cream }, glasses: 'round', outfit: { type: 'cardigan', c: '#c0392b' }, props: ['trolley'], bg: bgp('#1f3a2a', '#e0a800', PAL.pink) }) },
  { name: 'dottorando-eterno', re: /dottorand|\bphd\b|ricercator|eterno|eternal/, build: () => base({ skin: SKINS[0], mouth: 'neutral', eyes: 'tired', hair: { style: 'curly', c: '#8a5a2b' }, glasses: 'round', beard: { type: 'stubble' }, outfit: { type: 'tshirt', c: '#4a3d86', c2: PAL.yellow }, props: ['papers', 'coffee'], bg: bgp('#1b1438', '#4a3d86', PAL.yellow) }) },
  { name: 'fuorisede', re: /fuorised|studente|student|matricola|esam|exam|sessione/, build: () => base({ skin: SKINS[2], mouth: 'o', eyes: 'tired', hair: { style: 'curly', c: '#2a1a12' }, behind: 'backpack', packC: '#e67e22', outfit: { type: 'hoodie', c: '#34495e', c2: PAL.yellow }, props: ['laundry', 'noodles'], bg: bgp('#2d2357', '#2b9fd6', PAL.yellow) }) },
  { name: 'professore', re: /professor|docente|\bprof\b|tweed|alma mater|cattedra/, build: () => base({ skin: SKINS[1], mouth: 'neutral', hair: { style: 'grey', c: '#cfd2dc' }, glasses: 'round', beard: { type: 'goatee', c: '#cfd2dc' }, outfit: { type: 'tweed', c: '#8a6a3a', c2: PAL.red }, props: ['books'], bg: bgp('#1b1438', '#7a3a2a', PAL.yellow) }) },
  { name: 'collaudatore', re: /collaud|test rider|test driver|pilota|motor valley/, build: () => base({ skin: SKINS[4], mouth: 'grin', hat: { type: 'helmet', c: '#d7263d', c2: PAL.yellow }, glasses: 'visor', gc: PAL.orange, outfit: { type: 'jacket', c: '#d7263d', patches: [PAL.white, PAL.yellow, PAL.cyan] }, props: ['bike'], acc: ['sparkles'], bg: bgp('#1b1438', '#d7263d', PAL.yellow) }) },
  { name: 'rider', re: /rider|fattorin|delivery|contromano|\bbici|bike|ciclist|ruote/, build: () => base({ skin: SKINS[3], mouth: 'grin', hat: { type: 'helmet', c: '#ffffff', c2: PAL.cyan }, behind: 'cube', cubeC: PAL.pink, outfit: { type: 'jacket', c: '#2b9fd6', patches: [PAL.yellow, PAL.white, PAL.pink] }, props: ['bike'], bg: bgp('#1b1438', '#2a9d8f', PAL.pink) }) },
  { name: 'hacker-tecnico', re: /hacker|tecnic|technician|tecnopolo|nerd|sviluppator|developer/, build: () => base({ skin: SKINS[1], mouth: 'smirk', hair: { style: 'short', c: '#5ad1ff' }, glasses: 'visor', gc: PAL.mint, outfit: { type: 'hoodie', c: '#1f3a3a', c2: PAL.mint }, props: ['laptop'], bg: bgp('#0f1a2a', '#1f9d6a', PAL.mint) }) },
  { name: 'vigile', re: /vigil|polizia municipale|ghisa|warden/, build: () => base({ skin: SKINS[2], mouth: 'smirk', hat: { type: 'cap', c: '#1f3a6a' }, outfit: { type: 'uniform', c: '#1f3a6a' }, props: ['scanner'], bg: bgp('#1b1438', '#2b5aa0', PAL.yellow) }) },
  { name: 'operaio-tram', re: /tramvier|autista|conducente|operaio|cantierista|tram driver|tram worker|worker|\btram\b/, build: () => base({ skin: SKINS[3], mouth: 'grin', hat: { type: 'hardhat' }, beard: { type: 'stubble' }, outfit: { type: 'hivis', c: '#ffb02e' }, props: ['wrench'], bg: bgp('#1b1438', '#e0663f', PAL.yellow) }) },
  { name: 'oste', re: /\boste\b|osteria|innkeeper|taverna|sangiovese|fiasco/, build: () => base({ skin: SKINS[1], mouth: 'grin', eyes: 'happy', blush: true, hair: { style: 'bald', c: '#4a2c1a' }, beard: { type: 'big', c: '#6b3f1f' }, outfit: { type: 'apron', c: '#f3e6c0', c2: '#8c2f39' }, props: ['jug'], bg: bgp('#3a1030', '#b0602f', PAL.yellow) }) },
  { name: 'ultras-basket', re: /tifos|ultras|basket|virtus|fortitudo|curva/, build: () => base({ skin: SKINS[2], mouth: 'grin', eyes: 'happy', hair: { style: 'short', c: '#1b1b1b' }, acc: ['facepaint'], outfit: { type: 'scarf', c: '#25202e', c2: '#25202e' }, props: ['basketball'], bg: bgp('#1b1438', '#4a4a6a', PAL.cream) }) },
  { name: 'drag', re: /drag|performer|queen|cabaret/, build: () => base({ skin: SKINS[2], mouth: 'grin', eyes: 'happy', blush: true, hair: { style: 'big', c: PAL.pink }, glasses: 'star', gc: PAL.yellow, acc: ['boa', 'sparkles'], outfit: { type: 'tshirt', c: '#7a52cc', c2: PAL.yellow }, props: ['mic'], bg: bgp('#2d1048', '#ff6b9a', PAL.yellow) }) },
  { name: 'cantautore-busker', re: /cantautor|busker|songwriter|musician|chitarr|artista di strada|bard/, build: () => base({ skin: SKINS[1], mouth: 'smile', eyes: 'happy', hair: { style: 'curly', c: '#8a5a2b' }, hat: { type: 'beanie', c: '#2fb574', c2: PAL.cream }, beard: { type: 'stubble' }, outfit: { type: 'cardigan', c: '#7a52cc' }, props: ['guitar'], acc: ['sparkles'], bg: bgp('#1b1438', '#a37cf0', PAL.yellow) }) },
  { name: 'pellegrino', re: /pellegrin|san luca|pilgrim|monaco|monk|suora|\bnun\b|prete|priest|frate/, build: () => base({ skin: SKINS[1], mouth: 'smile', hat: { type: 'hood', c: '#7a5230' }, beard: { type: 'stubble' }, outfit: { type: 'robe', c: '#7a5230' }, props: ['staff'], bg: bgp('#2d2357', '#e0a800', PAL.yellow) }) },
  { name: 'archistar', re: /archistar|architet|restaurat|archit|portici/, build: () => base({ skin: SKINS[0], mouth: 'smirk', hair: { style: 'slick', c: '#1b1b1b' }, glasses: 'round', acc: ['pencil'], outfit: { type: 'turtleneck', c: '#1b1b1b', c2: PAL.cyan }, props: ['blueprint'], bg: bgp('#1b1438', '#4a6a9a', PAL.cyan) }) },
  { name: 'residente-doc', re: /residente|resident|local|indigeno|bolognese/, build: () => base({ skin: SKINS[0], mouth: 'neutral', hair: { style: 'grey', c: '#cfd2dc' }, hat: { type: 'beret', c: '#8c2f39' }, beard: { type: 'moustache', c: '#cfd2dc' }, outfit: { type: 'cardigan', c: '#6b7a3a' }, props: ['bag'], acc: ['badgeDOC', 'dots'], bg: bgp('#2d2357', '#8c2f39', PAL.yellow) }) },
];

// ---------------------------------------------------------------- fallback da hash
function fallbackSpec(seed) {
  const r = rng(seed);
  const o = { type: r.pick(Object.keys(OUTFITS)), c: r.pick(OUTFIT_COLS), c2: r.pick(NEON), patches: [r.pick(NEON), r.pick(NEON), r.pick(NEON)] };
  const sp = base({
    skin: r.pick(SKINS), mouth: r.pick(['smile', 'grin', 'smirk', 'neutral', 'o']), eyes: r.pick(['normal', 'happy', 'tired', 'normal']),
    hair: r.int(8) === 0 ? null : { style: r.pick(Object.keys(HAIR)), c: r.pick(HAIRS) },
    outfit: o, props: [r.pick(PROP_KEYS)], blush: r.int(3) === 0,
    bg: bgp(r.pick(['#1b1438', '#2d2357', '#3a1030', '#0f1a2a']), r.pick(['#7a52cc', '#2b9fd6', '#d9477a', '#1f9d6a', '#e0663f']), r.pick(NEON)),
  });
  if (r.int(3) === 0) sp.hat = { type: r.pick(['cap', 'beanie', 'flatcap', 'beret', 'helmet']), c: r.pick(OUTFIT_COLS), c2: r.pick(NEON) };
  if (r.int(3) === 0) { sp.glasses = r.pick(['round', 'shades', 'visor']); sp.gc = r.pick([PAL.ink, PAL.cyan, PAL.pink]); }
  if (r.int(4) === 0) sp.headphones = r.pick(NEON);
  if (r.int(5) === 0) sp.beard = { type: r.pick(['moustache', 'stubble', 'goatee']), c: r.pick(HAIRS) };
  if (r.int(4) === 0) sp.acc = ['sparkles'];
  return sp;
}

// racers.json: id -> ricetta per nome (gli id non si riconoscono tutti dal nome)
const ID_ALIAS = {
  umarell: 'umarell', rider: 'rider', poliamorosa: 'poliamorosa', punkabbestia: 'punkabbestia', goliardo: 'goliardo', fighetto: 'fighetto-bene',
  collaudatore: 'collaudatore', sfoglina: 'sfoglina', oste: 'oste', dj: 'dj-attivista', vigilessa: 'vigile', tifosa: 'ultras-basket', restauratrice: 'archistar',
  professoressa: 'dottorando-eterno', fuorisede: 'fuorisede', hacker: 'hacker-tecnico', tranviere: 'operaio-tram', zdaura: 'zdaura',
};
function cardText(card) {
  const n = card.name || {};
  return norm([card.id, n.it, n.en, typeof card.name === 'string' ? card.name : '', (card.tags || []).join(' ')].join(' | '));
}
// ritorna { name, spec, fallback }
export function characterSpec(card) {
  const t = cardText(card);
  const id = norm(card.id);
  const seed = hash(String(card.id || t));
  // prima il nome visibile (it/en), poi l'id, poi i tag
  const nm = norm([card.name && card.name.it, card.name && card.name.en, typeof card.name === 'string' ? card.name : ''].join(' | '));
  // 1) id esatto (ricetta con id, oppure alias verso una ricetta per nome), 2) nome, 3) id, 4) tag
  const cid = String(card.id || '');
  const rec = RECIPES.find((x) => x.id === cid) || RECIPES.find((x) => ID_ALIAS[cid] && x.name === ID_ALIAS[cid]) || RECIPES.find((x) => x.re.test(nm)) || RECIPES.find((x) => x.re.test(id)) || RECIPES.find((x) => x.re.test(t));
  if (rec) {
    const spec = rec.build();
    const r = rng(seed);
    if (!rec.id && !/umarell|goliard|zdaur|residente|professor|fighett|poliamor/.test(rec.name) && r.int(2) === 0) spec.skin = r.pick(SKINS.slice(0, 5));
    return { name: rec.name, spec, fallback: false };
  }
  return { name: 'generico', spec: fallbackSpec(seed), fallback: true };
}

// ---------------------------------------------------------------- composizione del personaggio
export function drawCharacter(g, s) {
  const skin = s.skin;
  if (s.behind && BEHIND[s.behind]) BEHIND[s.behind](g, s);
  const o = s.outfit || { type: 'tshirt', c: '#3d3170' };
  (OUTFITS[o.type] || OUTFITS.tshirt)(g, s, o);
  g.rect(14, 17, 4, 3, shade(skin, 0.2)); // collo
  g.sprite(HEAD, HX, HY, { s: skin, S: shade(skin, 0.15) });
  g.rect(10, 11, 1, 2, skin); g.rect(21, 11, 1, 2, skin);
  drawEyes(g, s); drawMouth(g, s); drawBeard(g, s);
  if (s.hair) (HAIR[s.hair.style] || HAIR.short)(g, s, s.hair.c);
  if (s.hat) (HATS[s.hat.type] || HATS.cap)(g, s, s.hat);
  if (s.glasses) GLASSES[s.glasses](g, s, s.gc);
  if (s.headphones) drawHeadphones(g, s.headphones);
  (s.acc || []).forEach((a) => ACC[a] && ACC[a](g, s));
  (s.props || []).forEach((p) => PROPS[p] && PROPS[p](g, s));
}

export function portraitGrid(card) {
  const { spec } = characterSpec(card);
  const g = new Grid(32, 32);
  drawBg(g, spec.bg, hash(String(card.id || 'x')));
  const fg = new Grid(32, 32);
  drawCharacter(fg, spec);
  fg.outline(PAL.ink);
  g.blit(fg);
  return g;
}

// ---------------------------------------------------------------- pedina minuscola (12x12) derivata dallo spec
export function pawnGrid(card) {
  const { spec: s } = characterSpec(card);
  const g = new Grid(12, 12);
  const o = s.outfit || {};
  const body = o.type === 'apron' ? o.c2 : (o.c || '#3d3170');
  g.rect(3, 8, 6, 4, body); g.rect(2, 9, 8, 3, body);
  if (o.type === 'cape') g.rect(1, 9, 10, 3, o.c);
  g.rect(4, 3, 4, 5, s.skin); g.rect(3, 4, 6, 3, s.skin);
  g.set(4, 5, PAL.ink); g.set(7, 5, PAL.ink);
  const hc = s.hair ? s.hair.c : null;
  if (s.hat) {
    const t = s.hat.type, c = s.hat.c || PAL.yellow;
    if (t === 'feluca') { g.rect(2, 3, 8, 1, c); g.rect(4, 1, 4, 2, c); g.set(9, 0, c); g.set(10, 0, c); g.set(5, 0, PAL.yellow); }
    else if (t === 'hood') { g.rect(2, 1, 8, 4, c); g.rect(2, 5, 2, 4, c); g.rect(8, 5, 2, 4, c); g.rect(4, 4, 4, 1, shade(c, 0.5)); }
    else if (t === 'helmet' || t === 'hardhat') { g.rect(3, 1, 6, 3, c); g.rect(2, 3, 8, 1, c); g.rect(3, 2, 6, 1, PAL.cyan); }
    else { g.rect(3, 2, 6, 2, c); g.rect(2, 3, 8, 1, shade(c, 0.2)); if (t === 'beanie') g.set(6, 1, PAL.cream); if (t === 'cap') g.rect(6, 4, 4, 1, PAL.ink); }
  } else if (s.hair && s.hair.style === 'mohawk') { g.rect(5, 0, 2, 4, hc); }
  else if (hc) { g.rect(3, 2, 6, 2, hc); if (s.hair.style === 'long' || s.hair.style === 'big') { g.rect(2, 3, 1, 5, hc); g.rect(9, 3, 1, 5, hc); } if (s.hair.style === 'bun') g.rect(5, 0, 2, 2, hc); }
  if (s.glasses) g.rect(3, 5, 6, 1, s.glasses === 'visor' ? (s.gc || PAL.cyan) : s.glasses === 'shades' ? PAL.ink : PAL.cream);
  if (s.headphones) { g.rect(2, 2, 8, 1, s.headphones); g.rect(1, 4, 1, 3, s.headphones); g.rect(10, 4, 1, 3, s.headphones); }
  g.outline(PAL.ink);
  return g;
}
