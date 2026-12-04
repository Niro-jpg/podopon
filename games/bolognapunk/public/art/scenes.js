/* BolognaPunk: icone (risorse, statistiche, tipi di carta), illustrazioni di Dritte ed Eventi, emblemi delle associazioni.
   Tutto disegnato a pixel su griglie, nessuna immagine esterna. */
import { Grid, PAL, RES_COLORS, hash, rng, mix, shade, light, norm, badge, text35 } from './pixel.js';
import { drawBg } from './characters.js';

const NEON = [PAL.pink, PAL.cyan, PAL.mint, PAL.yellow, PAL.violet, PAL.orange];
const bgp = (top, bot, neon) => ({ top, bot, neon });

// ================================================================ ICONE RISORSE (12x12, sagome e colori distinti)
const RES_DRAW = {
  sfoglia(g) { // tortellino: anello giallo con punte
    const y = '#ffd43b', d = '#e0a800';
    g.disc(5.5, 6, 5, y); g.rect(0, 5, 2, 1, y);
    g.disc(6, 7, 2, null);
    for (let yy = 5; yy < 10; yy++) for (let xx = 4; xx < 9; xx++) if ((xx - 6) ** 2 + (yy - 7) ** 2 <= 5) g.px[yy * 12 + xx] = null;
    g.rect(1, 9, 3, 2, y); g.rect(8, 9, 3, 2, y); // le punte che si uniscono
    g.rect(3, 2, 3, 1, '#fff6c0'); g.set(2, 3, '#fff6c0'); g.rect(8, 3, 1, 3, d); g.rect(7, 8, 1, 2, d); g.rect(2, 9, 8, 1, d);
    g.outline('#a8730c');
  },
  mattoni(g) {
    const b = '#e0663f', m = '#f3d9c4';
    g.rect(0, 2, 12, 8, b); g.rect(0, 5, 12, 1, m); g.rect(0, 2, 12, 1, light(b, 0.3));
    g.rect(3, 2, 1, 3, m); g.rect(9, 2, 1, 3, m); g.rect(6, 6, 1, 4, m); g.rect(0, 9, 12, 1, shade(b, 0.25));
    g.set(1, 3, light(b, 0.4)); g.set(7, 7, light(b, 0.4)); g.outline('#7a2a14');
  },
  chip(g) {
    const p = '#cfd6e6';
    for (const i of [3, 6, 9]) { g.rect(i - 1, 0, 1, 2, p); g.rect(i - 1, 10, 1, 2, p); g.rect(0, i - 1, 2, 1, p); g.rect(10, i - 1, 2, 1, p); }
    g.rect(2, 2, 8, 8, '#1f9d6a'); g.rect(3, 3, 6, 6, '#63e6a5'); g.rect(4, 4, 4, 4, '#0f5c3d'); g.set(5, 5, '#63e6a5'); g.set(2, 2, '#ffffff');
    g.outline('#0b3a28');
  },
  vinile(g) {
    g.disc(5.5, 5.5, 5, '#1d1630'); g.ring(5.5, 5.5, 4, '#a37cf0'); g.disc(5.5, 5.5, 2, '#ff6b9a'); g.set(5, 5, '#fff4d6'); g.set(2, 2, '#ffffff'); g.set(3, 2, '#ffffff');
    g.outline('#120c2a');
  },
  crediti(g) { // gemma/gettone esagonale ciano
    const rows = [[5, 6], [4, 7], [3, 8], [2, 9], [1, 10], [1, 10], [1, 10], [1, 10], [2, 9], [3, 8], [4, 7], [5, 6]];
    rows.forEach(([a, b], y) => g.rect(a, y, b - a + 1, 1, '#5ad1ff'));
    g.rect(5, 1, 2, 2, '#c8f1ff'); g.rect(3, 4, 2, 3, '#a2e3ff'); g.rect(7, 7, 3, 3, '#2b9fd6'); g.rect(6, 9, 1, 2, '#2b9fd6');
    g.rect(5, 5, 3, 1, '#ffffff'); g.rect(5, 5, 1, 3, '#ffffff'); g.rect(5, 7, 3, 1, '#ffffff');
    g.outline('#0b4a6a');
  },
};
export function resourceGrid(id) {
  const g = new Grid(14, 14), c = new Grid(12, 12);
  if (RES_DRAW[id]) RES_DRAW[id](c);
  else { // risorsa sconosciuta: gemma colorata da hash
    const col = NEON[hash(id) % NEON.length];
    c.rect(2, 2, 8, 8, col); c.rect(3, 3, 3, 3, light(col, 0.5)); c.rect(7, 7, 3, 3, shade(col, 0.3)); c.outline(shade(col, 0.6));
  }
  return g.blit(c, 1, 1);
}
export function resourceColor(id) { return RES_COLORS[id] || NEON[hash(String(id)) % NEON.length]; }

// ================================================================ ICONE STATISTICHE (12x12)
const STAT_DRAW = {
  forza(g) { // pugno
    const s = '#ffb066', d = '#d97a26';
    g.rect(2, 2, 8, 4, s); g.rect(2, 6, 8, 5, s); g.rect(0, 6, 3, 3, s);
    g.rect(4, 2, 1, 3, d); g.rect(6, 2, 1, 3, d); g.rect(8, 2, 1, 3, d); g.rect(3, 5, 7, 1, d);
    g.rect(2, 10, 8, 1, d); g.set(3, 3, '#ffd9b3'); g.rect(1, 8, 2, 1, d);
    g.outline('#6b3510');
  },
  fama(g) { // stella
    g.sprite(['.....yy.....', '.....yy.....', '....yyyy....', 'yyyyyyyyyyyy', '.yyyyyyyyyy.', '..yyyyyyyy..', '...yyyyyy...', '...yyyyyy...', '..yyyy.yyyy.', '.yyy....yyy.', '.yy......yy.'].map((r) => r.padEnd(12, '.')), 0, 0, { y: '#ffd43b' });
    g.set(5, 3, '#fff6c0'); g.set(4, 5, '#fff6c0'); g.set(5, 4, '#fff6c0'); g.rect(6, 5, 3, 1, '#e0a800'); g.rect(5, 7, 2, 1, '#e0a800');
    g.outline('#8a6a00');
  },
  difesa(g) { // scudo
    g.rect(1, 1, 10, 6, '#5ad1ff'); for (let y = 0; y < 5; y++) g.rect(1 + y, 7 + y, 10 - 2 * y, 1, '#5ad1ff');
    g.rect(1, 1, 5, 7, '#8fe0ff'); g.rect(5, 2, 2, 8, '#fff4d6'); g.rect(2, 4, 8, 2, '#fff4d6');
    g.outline('#0b4a6a');
  },
  mossa(g) { // freccia
    g.rect(1, 5, 7, 2, '#63e6a5'); g.rect(7, 3, 1, 6, '#63e6a5'); g.rect(8, 4, 1, 4, '#63e6a5'); g.rect(9, 5, 1, 2, '#63e6a5'); g.rect(2, 5, 6, 1, '#b5f5d6'); g.outline('#0f5c3d');
  },
  pv(g) { // medaglia
    g.rect(2, 0, 2, 4, '#f0435a'); g.rect(8, 0, 2, 4, '#fff4d6'); g.rect(4, 0, 4, 3, '#f0435a');
    g.disc(5.5, 7, 4, '#ffd43b'); g.disc(5.5, 7, 2, '#e0a800'); g.set(5, 6, '#fff6c0'); g.outline('#8a6a00');
  },
  minaccia(g) { // torre di vetro
    g.rect(3, 1, 6, 10, '#5ad1ff'); g.rect(1, 5, 3, 6, '#2b9fd6'); g.rect(9, 3, 2, 8, '#8fe0ff');
    for (let y = 2; y < 11; y += 2) { g.rect(4, y, 1, 1, '#fff4d6'); g.rect(7, y, 1, 1, '#fff4d6'); }
    g.outline('#0b4a6a');
  },
};
const STAT_ALIAS = { forza: 'forza', strength: 'forza', str: 'forza', fama: 'fama', fame: 'fama', difesa: 'difesa', defense: 'difesa', defence: 'difesa', mossa: 'mossa', mosse: 'mossa', move: 'mossa', moves: 'mossa', pv: 'pv', vp: 'pv', minaccia: 'minaccia', threat: 'minaccia', gentrificazione: 'minaccia' };
export function statGrid(name) {
  const k = STAT_ALIAS[norm(name)];
  const c = new Grid(12, 12);
  if (k) STAT_DRAW[k](c);
  else { const col = NEON[hash(String(name)) % NEON.length]; c.sprite(['.....yy.....', '....yyyy....', '...yyyyyy...', '..yyyyyyyy..', '.yyyyyyyyyy.', 'yyyyyyyyyyyy', '.yyyyyyyyyy.', '..yyyyyyyy..', '...yyyyyy...', '....yyyy....', '.....yy.....', '............'], 0, 0, { y: col }); c.rect(5, 3, 1, 2, '#fff'); c.outline(shade(col, 0.6)); }
  return new Grid(14, 14).blit(c, 1, 1);
}

// ================================================================ ICONE TIPO CARTA (12x12)
export function kindGrid(kind) {
  const c = new Grid(12, 12);
  if (kind === 'action') { // lampadina: la "Dritta"
    c.disc(5.5, 4.5, 4, '#ffd43b'); c.rect(3, 8, 5, 2, '#cfd6e6'); c.rect(4, 10, 3, 1, '#9aa0b8'); c.set(4, 3, '#fff6c0'); c.set(3, 4, '#fff6c0'); c.rect(5, 5, 1, 3, '#e0a800'); c.outline('#6b5a00');
  } else if (kind === 'event') { // cartello di pericolo
    c.tri(5, 0, 10, 5, '#5ad1ff'); c.tri(5, 3, 9, 3, '#120c2a'); c.rect(5, 4, 2, 3, '#fff4d6'); c.rect(5, 8, 2, 1, '#fff4d6'); c.outline('#0b4a6a');
  } else { // testa di personaggio
    c.rect(3, 1, 6, 6, '#ffd9b8'); c.rect(2, 2, 8, 4, '#ffd9b8'); c.rect(3, 0, 6, 2, '#4a2c1a'); c.rect(1, 8, 10, 4, '#ff6b9a'); c.rect(4, 7, 4, 1, '#ffd9b8'); c.set(4, 4, '#120c2a'); c.set(7, 4, '#120c2a'); c.outline('#120c2a');
  }
  return new Grid(14, 14).blit(c, 1, 1);
}

// ================================================================ EMBLEMI DELLE ASSOCIAZIONI (24x28)
function symbol(kind, c, col) {
  const cr = PAL.cream, ink = PAL.ink, y = PAL.yellow;
  switch (kind) {
    case 'goliardi': // feluca a punta con piuma, boccale
      c.rect(1, 9, 14, 2, cr); c.rect(4, 5, 8, 4, cr); c.rect(4, 8, 8, 1, shade(cr, 0.3));
      [[12, 4], [13, 3], [14, 2], [15, 1]].forEach(([a, b]) => { c.set(a, b, cr); c.set(a, b + 1, cr); });
      c.rect(5, 2, 1, 4, y); c.set(6, 1, y); c.rect(2, 11, 1, 3, PAL.pink); c.rect(13, 11, 1, 3, PAL.cyan);
      c.rect(6, 12, 5, 4, y); c.rect(6, 12, 5, 1, cr); c.rect(11, 13, 2, 2, y); break;
    case 'ucs': // megafono + stella
      for (let x = 3; x < 13; x++) { const hh = 1 + Math.floor((x - 3) * 0.55); c.rect(x, 9 - hh, 1, 2 * hh + 1, x % 2 ? cr : y); }
      c.rect(1, 7, 3, 4, PAL.grey); c.rect(2, 11, 2, 4, cr); c.rect(12, 2, 3, 14, cr);
      c.sprite(['..1..', '11111', '.111.', '11.11'], 10, 12, { 1: y }); break;
    case 'umarell': // coppola + cantiere
      c.rect(2, 3, 12, 4, cr); c.rect(4, 2, 8, 1, cr); c.rect(9, 7, 6, 1, shade(cr, 0.3)); c.set(8, 1, cr);
      for (let x = 0; x < 16; x++) { c.set(x, 10, ((x) % 4 < 2) ? y : ink); c.set(x, 11, ((x + 1) % 4 < 2) ? y : ink); c.set(x, 13, ((x + 2) % 4 < 2) ? y : ink); c.set(x, 14, ((x + 3) % 4 < 2) ? y : ink); }
      c.rect(1, 10, 2, 6, cr); c.rect(13, 10, 2, 6, cr); break;
    case 'collina': // collina, barca a vela, sole
      c.disc(12, 3, 2, y); c.disc(8, 16, 9, '#63e6a5'); c.rect(0, 12, 16, 4, null); c.rect(0, 14, 16, 2, '#63e6a5');
      c.tri(6, 2, 9, 3, cr); c.rect(6, 9, 1, 3, cr); c.rect(3, 12, 7, 1, ink); c.rect(4, 13, 5, 1, ink); break;
    case 'mattarello': // mattarello e tortellino
      c.rect(1, 3, 3, 2, '#c9a066'); c.rect(4, 2, 9, 4, cr); c.rect(13, 3, 3, 2, '#c9a066'); c.rect(4, 2, 9, 1, '#ffffff');
      c.disc(8, 11, 4, y); c.disc(8, 12, 1, null); c.rect(3, 13, 3, 2, y); c.rect(10, 13, 3, 2, y); c.set(6, 9, '#fff6c0'); c.rect(7, 12, 2, 1, shade(y, 0.2)); break;
    case 'ruote': // ruota di bicicletta e fulmine
      c.ring(8, 8, 7, cr, 1); c.ring(8, 8, 6, cr, 1); c.disc(8, 8, 1, cr);
      [[8, 1, 8, 15], [1, 8, 15, 8], [3, 3, 13, 13], [13, 3, 3, 13]].forEach(([a, b, d, e]) => c.line(a, b, d, e, shade(cr, 0.25)));
      c.sprite(['..yy', '.yy.', 'yyyy', '..yy', '.y..'], 6, 4, { y }); c.sprite(['.yy.', '.y..'], 6, 9, { y }); break;
    case 'spritz':
      c.rect(2, 2, 12, 2, cr); c.rect(3, 4, 10, 5, '#ffa94d'); c.rect(7, 9, 2, 5, cr); c.rect(4, 14, 8, 1, cr); c.rect(11, 0, 1, 5, PAL.red); c.disc(13, 3, 1, y); break;
    case 'basket':
      c.disc(8, 8, 7, PAL.orange); c.rect(1, 8, 15, 1, ink); c.rect(8, 1, 1, 15, ink); c.line(3, 3, 5, 5, ink); c.line(12, 3, 10, 5, ink); c.line(3, 13, 5, 11, ink); c.line(12, 13, 10, 11, ink); break;
    case 'star': c.sprite(['.......11.......', '......1111......', '1111111111111111', '.11111111111111.', '..111111111111..', '...1111111111...', '...1111..1111...', '..111......111..', '..11........11..'], 0, 3, { 1: cr }); break;
    case 'bolt': c.sprite(['....1111', '...1111.', '..1111..', '.111111.', '...111..', '..111...', '.11.....'].map((r) => r.padEnd(8, '.')), 4, 2, { 1: y }); c.rect(8, 9, 4, 6, y); break;
    case 'heart': c.sprite(['.111..111.', '1111111111', '1111111111', '.11111111.', '..111111..', '...1111...', '....11....'], 3, 4, { 1: cr }); break;
    case 'tower': c.rect(6, 1, 4, 14, cr); c.tri(8, 0, 1, 2, cr); c.rect(2, 7, 3, 8, shade(cr, 0.2)); c.rect(11, 5, 3, 10, shade(cr, 0.2)); for (let yy = 4; yy < 14; yy += 3) c.set(8, yy, ink); break;
    default: c.disc(8, 8, 6, cr); c.disc(8, 8, 3, col);
  }
}
const SYM_RE = [
  ['goliardi', /goliard|feluca/], ['ucs', /\bucs\b|sociali|social|megafon|assemblea|attivist/], ['umarell', /umarell|cantier|building|watch|committee|comitat/],
  ['collina', /collin|\bhill\b|colli\b|club|bene|yacht/], ['mattarello', /mattarell|rolling|pasta|sfoglia|tortell|fraternit|brotherhood/], ['ruote', /ruote|wheel|bici|bike|rider|ciclo/],
  ['spritz', /spritz|aperitiv|posh/], ['basket', /basket|virtus|tifos|ultras/],
];
export function emblemKind(f) {
  if (f && ['goliardi', 'ucs', 'umarell', 'collina', 'mattarello', 'ruote'].includes(f.id)) return f.id; // id esatto prima della ricerca per parole
  const t = norm([f && f.id, f && f.name && (f.name.it || ''), f && f.name && (f.name.en || ''), typeof (f && f.name) === 'string' ? f.name : ''].join(' '));
  const hit = SYM_RE.find(([, re]) => re.test(t));
  if (hit) return hit[0];
  return ['star', 'bolt', 'heart', 'tower'][hash(String((f && f.id) || t)) % 4];
}
export function emblemGrid(f) {
  f = f || {};
  const col = f.colour || f.color || NEON[hash(String(f.id || 'x')) % NEON.length];
  const g = new Grid(24, 28);
  const hw = (y) => (y <= 16 ? 12 : Math.max(0, 12 - (y - 16) * 1.05));
  const shape = new Grid(24, 28);
  for (let y = 0; y < 28; y++) { const w = Math.round(hw(y)); if (w > 0) shape.rect(12 - w, y, w * 2, 1, '#fff'); }
  shape.rect(10, 0, 4, 1, null); // piccola tacca in alto
  // bordo crema, cornice scura, campo colorato
  for (let y = 0; y < 28; y++) for (let x = 0; x < 24; x++) if (shape.get(x, y)) g.set(x, y, PAL.cream);
  const inner = new Grid(24, 28);
  for (let y = 1; y < 27; y++) for (let x = 1; x < 23; x++) if (shape.get(x, y) && shape.get(x - 1, y) && shape.get(x + 1, y) && shape.get(x, y - 1) && shape.get(x, y + 1)) inner.set(x, y, col);
  for (let y = 0; y < 28; y++) for (let x = 0; x < 24; x++) if (inner.get(x, y)) { const c2 = inner.get(x, y); g.set(x, y, (x + y) % 2 === 0 && y > 20 ? shade(c2, 0.15) : c2); }
  // seconda cornice interna scura per leggibilita' del simbolo
  const sym = new Grid(16, 16);
  symbol(emblemKind(f), sym, col);
  const bg = new Grid(16, 16);
  // alone scuro attorno al simbolo
  const halo = new Grid(18, 18);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (sym.get(x, y)) halo.set(x + 1, y + 1, null);
  const dark = shade(col, 0.55);
  sym.outline(dark);
  g.blit(sym.w === 16 ? sym : sym, 4, 3);
  g.outline(PAL.ink);
  return g;
}

// ================================================================ ILLUSTRAZIONI (32x32)
function pawn(g, x, y, col, up = false, skin = '#f6c394', hair = '#4a2c1a') {
  g.rect(x + 1, y, 4, 4, skin); g.rect(x + 1, y, 4, 1, hair); g.set(x + 2, y + 2, PAL.ink); g.set(x + 4, y + 2, PAL.ink);
  g.rect(x, y + 4, 6, 6, col); g.rect(x + 1, y + 10, 2, 2, shade(col, 0.5)); g.rect(x + 3, y + 10, 2, 2, shade(col, 0.5));
  if (up) { g.rect(x - 2, y - 2, 2, 6, skin); g.rect(x + 6, y - 2, 2, 6, skin); }
}
function arrowR(g, x, y, len, c) { g.rect(x, y, len, 2, c); g.rect(x + len, y - 2, 1, 6, c); g.rect(x + len + 1, y - 1, 1, 4, c); g.rect(x + len + 2, y, 1, 2, c); }
function arrowL(g, x, y, len, c) { g.rect(x + 3, y, len, 2, c); g.rect(x + 2, y - 2, 1, 6, c); g.rect(x + 1, y - 1, 1, 4, c); g.rect(x, y, 1, 2, c); }
function tramSprite(g, x, y, col = PAL.white, stripe = PAL.red) {
  g.rect(x, y, 28, 10, col); g.rect(x, y + 7, 28, 2, stripe);
  for (let i = 0; i < 5; i++) { g.rect(x + 2 + i * 5, y + 2, 4, 4, '#2a3a6a'); g.set(x + 2 + i * 5, y + 2, '#8fb4ff'); }
  g.rect(x + 24, y + 1, 3, 6, '#2a3a6a'); g.rect(x + 27, y + 7, 1, 2, PAL.yellow);
  g.line(x + 12, y, x + 10, y - 4, PAL.grey); g.rect(x + 8, y - 4, 7, 1, PAL.grey);
  g.rect(x + 3, y + 10, 6, 2, PAL.ink); g.rect(x + 19, y + 10, 6, 2, PAL.ink);
}
function cone(g, x, y, s = 1) { g.tri(x + 3, y, y + 9, 3, PAL.orange); g.rect(x + 1, y + 4, 5, 1, PAL.white); g.rect(x + 2, y + 2, 3, 1, PAL.white); g.rect(x - 1, y + 10, 9, 2, '#d97a26'); }
function glassTower(g, x, base, w, h, c) {
  g.rect(x, base - h, w, h, c); g.rect(x, base - h, 1, h, light(c, 0.45)); g.rect(x + w - 1, base - h, 1, h, shade(c, 0.3));
  for (let y = base - h + 2; y < base - 1; y += 3) for (let xx = x + 1; xx < x + w - 1; xx += 2) g.set(xx, y, (xx + y) % 3 ? light(c, 0.6) : PAL.cream);
  g.rect(x + 1, base - h - 1, w - 2, 1, shade(c, 0.3));
}
function crane(g, x, y) { g.rect(x, y, 1, 12, PAL.yellow); g.rect(x - 6, y, 14, 1, PAL.yellow); g.line(x, y, x - 5, y + 4, PAL.yellow); g.rect(x - 6, y + 1, 1, 4, PAL.grey); g.rect(x + 7, y + 1, 2, 2, PAL.grey); g.set(x, y - 1, PAL.red); }
function coin(g, x, y, r = 2) { g.disc(x, y, r, '#ffd43b'); g.set(x - 1, y - 1, '#fff6c0'); g.set(x + r - 1, y + r - 1, '#e0a800'); }
function heart(g, x, y, c) { g.sprite(['.1.1.', '11111', '.111.', '..1..'], x, y, { 1: c }); }
function bunting(g, y, cols) { g.line(0, y, 31, y + 1, PAL.cream); for (let x = 1; x < 31; x += 4) { const c = cols[(x >> 2) % cols.length]; g.rect(x, y + 1 + Math.floor(x / 31), 3, 1, c); g.rect(x, y + 2 + Math.floor(x / 31), 3, 1, c); g.set(x + 1, y + 3 + Math.floor(x / 31), c); } }
function bigRes(g, id, x, y, f = 2) { const r = resourceGrid(id); for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) { const c = r.get(i, j); if (c) g.rect(x + i * f, y + j * f, f, f, c); } }

const ACTION = {
  swap(g, c, p) {
    pawn(g, 4, 13, PAL.pink); pawn(g, 22, 13, p && p.scope === 'own' ? PAL.pink : PAL.cyan);
    arrowR(g, 8, 8, 14, PAL.yellow); arrowL(g, 8, 24, 14, PAL.mint);
    if (p && p.bonusResource) { coin(g, 16, 17, 3); g.set(16, 15, '#fff'); }
  },
  moveCharacter(g) {
    g.disc(9, 25, 3, PAL.ink); g.disc(9, 25, 1, PAL.grey); g.disc(24, 25, 3, PAL.ink); g.disc(24, 25, 1, PAL.grey);
    g.rect(9, 22, 16, 2, PAL.mint); g.line(24, 22, 22, 9, '#cfd6e6'); g.line(25, 22, 23, 9, '#cfd6e6'); g.rect(19, 8, 6, 2, PAL.ink);
    pawn(g, 12, 10, PAL.pink); g.rect(18, 15, 5, 2, '#f6c394');
    g.rect(2, 14, 5, 1, PAL.cyan); g.rect(0, 18, 7, 1, PAL.cyan); g.rect(3, 22, 4, 1, PAL.cyan);
    g.rect(12, 22, 3, 1, PAL.white);
  },
  moveBlocker(g, c, p) {
    cone(g, 3, 12); g.rect(14, 4, 14, 18, PAL.cream); g.rect(14, 4, 14, 3, PAL.red);
    for (let y = 9; y < 19; y += 3) g.rect(16, y, 10, 1, '#c9bda0');
    g.disc(22, 21, 4, PAL.red); g.disc(22, 21, 2, PAL.cream); g.set(22, 21, PAL.red);
    if (p && p.gain) { coin(g, 7, 6, 2); }
  },
  detour(g, c, p) {
    tramSprite(g, 2, 14, PAL.white, PAL.pink);
    g.rect(25, 3, 1, 8, PAL.grey); for (let dy = -5; dy <= 5; dy++) { const h = 5 - Math.abs(dy); g.rect(25 - h, 6 + dy, h * 2 + 1, 1, PAL.yellow); }
    g.rect(23, 6, 4, 1, PAL.ink); g.rect(26, 5, 1, 3, PAL.ink); g.set(27, 6, PAL.ink); g.rect(23, 7, 1, 2, PAL.ink);
    g.rect(0, 28, 32, 1, PAL.grey);
    if (p && p.gain) coin(g, 7, 6, 2);
  },
  gainResources(g, c, p) { // piatto di tortellini in brodo
    for (let i = 0; i < 7; i++) g.rect(5 + Math.floor(i * 0.9), 19 + i, 22 - Math.floor(i * 1.8), 1, i < 2 ? PAL.cream : (i % 3 === 0 ? '#e8e4ff' : PAL.cream));
    g.rect(5, 18, 22, 1, PAL.white); g.rect(8, 22, 16, 1, PAL.blue || PAL.cyan);
    [[9, 14], [14, 12], [19, 14], [12, 16], [17, 16]].forEach(([x, y]) => { g.disc(x, y, 2, PAL.yellow); g.set(x - 1, y - 1, '#fff6c0'); g.set(x, y + 1, '#e0a800'); });
    g.rect(7, 17, 18, 2, '#f0a030');
    g.set(10, 8, PAL.cream); g.set(11, 6, PAL.cream); g.set(12, 4, PAL.cream); g.set(18, 7, PAL.cream); g.set(17, 5, PAL.cream);
    g.rect(14, 25, 4, 2, '#8c4a2a');
    badge(g, '+' + ((p && p.amount) || 2), 22, 4, PAL.ink, PAL.yellow, PAL.yellow);
  },
  monopoly(g, c, p) { // barattolo della colletta
    g.rect(8, 9, 16, 19, '#bfe9ff'); g.rect(9, 10, 14, 17, '#7fbfe0'); g.rect(8, 6, 16, 3, PAL.red); g.rect(13, 7, 6, 1, PAL.ink);
    [[12, 24], [17, 24], [14, 21], [19, 21], [12, 18], [16, 18], [20, 25]].forEach(([x, y]) => coin(g, x, y, 2));
    heart(g, 13, 11, PAL.pink); g.rect(9, 10, 1, 17, '#e6f8ff');
    if (p && p.amount) badge(g, 'x' + p.amount, 24, 24, PAL.ink, PAL.yellow, PAL.yellow);
  },
  recruitDiscount(g, c, p) {
    g.rect(6, 4, 16, 23, PAL.cream); g.rect(6, 4, 16, 4, PAL.pink); g.rect(8, 5, 8, 2, PAL.cream);
    for (let y = 10; y < 22; y += 3) g.rect(8, y, 12, 1, '#c9bda0');
    g.disc(20, 23, 5, PAL.red); g.disc(20, 23, 3, PAL.cream); g.set(19, 22, PAL.red); g.set(21, 24, PAL.red); g.line(19, 25, 21, 21, PAL.red);
    badge(g, '-' + ((p && p.amount) || 2), 22, 5, PAL.ink, PAL.mint, PAL.mint);
  },
  threatDelay(g, c, p) {
    glassTower(g, 20, 20, 5, 16, '#2b9fd6'); glassTower(g, 26, 20, 5, 11, '#5ad1ff'); glassTower(g, 15, 20, 4, 8, '#2b9fd6');
    pawn(g, 3, 14, PAL.pink, true); pawn(g, 11, 15, PAL.yellow, true, '#c98a5b'); pawn(g, 18, 20, PAL.mint, true, '#ffd9b8', '#1b1b1b');
    g.rect(2, 3, 11, 7, PAL.cream); g.rect(4, 10, 3, 2, PAL.cream); g.rect(7, 4, 1, 3, PAL.red); g.rect(7, 8, 1, 1, PAL.red);
    badge(g, '-' + ((p && p.amount) || 2), 22, 3, PAL.ink, PAL.mint, PAL.mint);
  },
  defenseBoost(g, c, p) {
    g.rect(5, 3, 1, 22, '#8a5a2b'); g.rect(26, 3, 1, 22, '#8a5a2b');
    g.rect(6, 4, 20, 10, PAL.red); g.rect(6, 4, 20, 2, light(PAL.red, 0.3)); g.rect(6, 12, 20, 2, shade(PAL.red, 0.3));
    g.sprite(['..1..', '11111', '.111.', '11.11'], 13, 6, { 1: PAL.yellow });
    pawn(g, 3, 18, PAL.pink); pawn(g, 12, 17, PAL.cyan, false, '#c98a5b'); pawn(g, 21, 18, PAL.mint, false, '#ffd9b8', '#c0392b');
    badge(g, '+' + ((p && p.amount) || 3), 1, 25, PAL.ink, PAL.cyan, PAL.cyan);
  },
  extraMoves(g, c, p) {
    g.disc(16, 12, 9, '#2b9fd6'); g.ring(16, 12, 9, PAL.white, 2);
    g.disc(16, 6, 1, PAL.white); g.rect(15, 8, 3, 5, PAL.white); g.line(15, 13, 13, 18, PAL.white); g.line(17, 13, 19, 18, PAL.white); g.line(15, 9, 12, 12, PAL.white); g.line(17, 9, 20, 11, PAL.white);
    [[8, 24], [14, 26], [20, 24], [26, 26]].forEach(([x, y]) => { g.rect(x, y, 3, 4, PAL.cream); g.rect(x, y + 4, 2, 1, PAL.cream); });
    badge(g, '+' + ((p && p.amount) || 3), 23, 2, PAL.ink, PAL.mint, PAL.mint);
    if (p && p.gain) { const k = Object.keys(p.gain)[0]; if (k) bigRes(g, k, 1, 1, 1); }
  },
  vp(g, c, p) {
    g.rect(10, 1, 4, 9, PAL.red); g.rect(18, 1, 4, 9, PAL.cream); g.rect(14, 1, 4, 7, PAL.red); g.line(11, 10, 14, 14, PAL.red); g.line(21, 10, 18, 14, PAL.cream);
    g.disc(16, 19, 9, '#ffd43b'); g.disc(16, 19, 7, '#e0a800'); g.disc(16, 19, 6, '#ffd43b');
    g.sprite(['..1..', '11111', '.111.', '11.11'], 13, 16, { 1: PAL.red }); g.set(11, 14, '#fff6c0'); g.set(12, 13, '#fff6c0');
    badge(g, '+' + ((p && p.amount) || 1), 25, 25, PAL.ink, PAL.yellow, PAL.yellow);
  },
};
const ACTION_KW = [
  [/swap|scambi|rimpasto/, 'swap'], [/monopattin|scooter|moveCharacter/, 'moveCharacter'], [/tram|devia|detour/, 'detour'], [/ordinanz|cantier|blocker/, 'moveBlocker'],
  [/pranz|nonna|tortell|gain|food/, 'gainResources'], [/collett|monopoly|donazion/, 'monopoly'], [/bando|discount|sconto/, 'recruitDiscount'], [/assemblea|delay/, 'threatDelay'],
  [/corteo|defense|difes|march/, 'defenseBoost'], [/pedonal|domenica|moves|passi/, 'extraMoves'], [/medagli|medal|\bvp\b/, 'vp'],
];

// ---- eventi
const EVENT = {
  temporale(g) { // temporale sui portici
    g.rect(0, 17, 32, 3, '#c98a5b'); g.rect(0, 17, 32, 1, '#e8c48f');
    [0, 11, 22].forEach((x) => { g.rect(x, 20, 3, 9, '#c98a5b'); g.rect(x, 20, 1, 9, '#e8c48f'); g.rect(x + 2, 20, 1, 9, '#8a5a2b'); });
    [3, 14, 25].forEach((x) => { g.rect(x, 20, 8, 1, '#8a5a2b'); g.rect(x + 1, 21, 6, 1, '#8a5a2b'); g.rect(x + 2, 22, 4, 1, '#8a5a2b'); });
    g.rect(0, 29, 32, 2, '#6a6a8a');
    // nuvola scura e fulmine
    [[2, 2, 12], [8, 0, 14], [18, 2, 12], [12, 4, 12]].forEach(([x, y, w]) => { g.rect(x, y + 1, w, 5, '#4a4a6a'); g.rect(x + 1, y, w - 2, 1, '#4a4a6a'); });
    g.rect(2, 6, 28, 2, '#3a3a5a'); g.rect(4, 3, 8, 1, '#6a6a8a');
    g.rect(22, 8, 3, 1, PAL.yellow); g.rect(20, 9, 3, 1, PAL.yellow); g.rect(19, 10, 4, 1, PAL.yellow); g.rect(21, 11, 3, 1, PAL.yellow); g.rect(19, 12, 3, 1, PAL.yellow); g.rect(18, 13, 2, 1, PAL.yellow); g.rect(18, 14, 1, 2, PAL.white);
    // pioggia
    for (let i = 0; i < 9; i++) { const x = 2 + i * 3 + (i % 2), y = 9 + (i * 5) % 7; g.set(x, y, '#8fd3ff'); g.set(x - 1, y + 1, '#8fd3ff'); g.set(x - 1, y + 2, '#5ad1ff'); }
    // persona al riparo sotto il portico
    g.rect(13, 22, 4, 4, '#ffd9b8'); g.rect(13, 22, 4, 1, '#4a2c1a'); g.rect(12, 26, 6, 3, PAL.pink);
    g.rect(2, 24, 5, 1, PAL.red); g.rect(3, 23, 3, 1, PAL.red);
  },
  navetta(g) { // navetta gratuita
    g.rect(2, 11, 28, 14, PAL.mint); g.rect(2, 11, 28, 2, light(PAL.mint, 0.4)); g.rect(2, 21, 28, 2, shade(PAL.mint, 0.3)); g.rect(3, 10, 26, 1, PAL.mint);
    for (let i = 0; i < 4; i++) { g.rect(4 + i * 6, 14, 5, 5, '#2a3a6a'); g.rect(4 + i * 6, 14, 5, 1, '#8fb4ff'); g.set(5 + i * 6, 15, '#8fb4ff'); }
    g.rect(26, 14, 3, 7, '#2a3a6a'); g.rect(28, 22, 2, 2, PAL.yellow);
    g.rect(6, 24, 6, 5, PAL.ink); g.rect(19, 24, 6, 5, PAL.ink); g.rect(8, 26, 2, 2, PAL.grey); g.rect(21, 26, 2, 2, PAL.grey);
    // cartello GRATIS sul tetto
    g.rect(8, 4, 16, 6, PAL.yellow); g.rect(8, 4, 16, 1, PAL.white); g.rect(9, 5, 14, 4, PAL.ink); g.rect(10, 6, 12, 2, PAL.yellow);
    g.set(11, 6, PAL.ink); g.set(14, 7, PAL.ink); g.set(17, 6, PAL.ink); g.set(20, 7, PAL.ink); g.rect(15, 10, 2, 1, PAL.grey);
    arrowR(g, 1, 29, 8, PAL.pink);
  },
  derby(g) { // curva del derby: sciarpe, bandiera, fumogeno
    g.rect(0, 22, 32, 10, '#25203e');
    for (let x = 0; x < 32; x += 4) { g.disc(x + 2, 24, 3, x % 8 ? '#c98a5b' : '#e2a574'); g.rect(x, 26, 5, 6, x % 8 ? PAL.red : '#1f3a6a'); }
    // bandiera rossoblu
    g.rect(5, 3, 1, 22, PAL.grey); g.rect(6, 4, 14, 10, PAL.red); for (let x = 6; x < 20; x += 4) g.rect(x, 4, 2, 10, '#1f3a6a');
    g.rect(6, 4, 14, 1, light(PAL.red, 0.3)); g.rect(12, 8, 3, 3, PAL.white);
    // sciarpe alzate
    g.rect(22, 8, 8, 2, PAL.red); g.rect(22, 10, 8, 2, '#1f3a6a'); g.rect(22, 12, 8, 2, PAL.red); g.rect(21, 8, 1, 6, PAL.white); g.rect(30, 8, 1, 6, PAL.white);
    g.rect(24, 14, 1, 8, '#c98a5b'); g.rect(27, 14, 1, 8, '#c98a5b');
    // fumogeno
    g.rect(14, 16, 2, 5, PAL.red); g.disc(15, 13, 3, '#ff9ab8'); g.disc(18, 11, 2, '#ffd0e0'); g.disc(12, 12, 2, '#ff9ab8');
  },
  volata(g) { // volata finale: due corridori testa a testa, nastro d'arrivo
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { g.rect(20 + x * 2, 2 + y * 2, 2, 2, (x + y) % 2 ? PAL.ink : PAL.white); }
    g.rect(31, 2, 1, 26, PAL.grey); g.rect(18, 2, 1, 26, PAL.grey);
    g.rect(0, 24, 32, 8, '#4a3d86'); for (let x = 0; x < 32; x += 6) g.rect(x, 28, 3, 1, PAL.white);
    g.rect(18, 20, 14, 2, PAL.red); g.rect(18, 20, 14, 1, '#ff9aa8'); // nastro
    // corridore 1 (rosa) appena avanti
    g.rect(11, 8, 5, 5, '#ffd9b8'); g.rect(11, 8, 5, 1, '#4a2c1a'); g.set(14, 10, PAL.ink); g.rect(10, 13, 7, 7, PAL.pink); g.rect(16, 14, 4, 2, '#ffd9b8'); g.rect(8, 15, 3, 2, '#ffd9b8');
    g.rect(10, 20, 3, 3, PAL.ink); g.rect(14, 19, 4, 2, PAL.ink);
    // corridore 2 (ciano) alla pari
    g.rect(3, 9, 5, 5, '#c98a5b'); g.rect(3, 9, 5, 1, '#1b1b1b'); g.set(6, 11, PAL.ink); g.rect(2, 14, 7, 7, PAL.cyan); g.rect(8, 15, 3, 2, '#c98a5b'); g.rect(0, 16, 2, 2, '#c98a5b');
    g.rect(3, 21, 3, 2, PAL.ink); g.rect(7, 20, 4, 2, PAL.ink);
    g.set(0, 12, PAL.white); g.set(1, 19, PAL.white); g.set(0, 21, PAL.white);
  },
  ola(g) { // ola allo stadio: tifosi che alzano le braccia a onda
    g.rect(0, 22, 32, 10, '#25203e'); for (let x = 0; x < 32; x += 2) g.set(x, 22, '#3d3170');
    const cols = [PAL.pink, PAL.cyan, PAL.yellow, PAL.mint, PAL.violet, PAL.orange, PAL.red, PAL.white];
    for (let i = 0; i < 8; i++) {
      const x = 2 + i * 4, up = [0, 1, 2, 3, 3, 2, 1, 0][i];
      const top = 17 - up * 3; // le braccia salgono a onda
      g.rect(x - 1, 23, 5, 9, cols[i]); // busto
      g.rect(x, 18, 3, 4, '#e2a574'); g.rect(x, 18, 3, 1, '#4a2c1a'); g.set(x, 20, PAL.ink); g.set(x + 2, 20, PAL.ink); // testa
      g.rect(x - 1, top, 1, 23 - top, cols[i]); g.rect(x + 3, top, 1, 23 - top, cols[i]); g.rect(x - 1, top, 1, 2, '#e2a574'); g.rect(x + 3, top, 1, 2, '#e2a574'); // braccia alzate (maniche + mani)
    }
    for (let i = 0; i < 6; i++) { g.set(2 + i * 5, 3 + (i * 3) % 5, PAL.yellow); g.set(3 + i * 5, 2 + (i * 3) % 5, '#fff'); }
  },
  night(g) { // notte bianca
    g.disc(25, 7, 4, '#fff1a8'); g.disc(27, 6, 3, '#1b1438'); // luna
    g.line(0, 8, 31, 11, PAL.cream); [[3, 9, PAL.pink], [9, 9, PAL.yellow], [15, 10, PAL.cyan], [21, 10, PAL.mint], [27, 11, PAL.pink]].forEach(([x, y, c]) => { g.rect(x, y, 2, 2, c); g.set(x, y + 2, shade(c, 0.3)); });
    pawn(g, 5, 15, PAL.violet); pawn(g, 14, 16, PAL.pink, true, '#c98a5b'); pawn(g, 22, 15, PAL.cyan, false, '#ffd9b8', '#c0392b');
  },
  market(g) { // mercato della terra
    for (let x = 2; x < 30; x++) g.rect(x, 8, 1, 5, (x >> 2) % 2 ? PAL.white : PAL.red);
    for (let x = 2; x < 30; x += 4) { g.rect(x, 13, 4, 1, (x >> 2) % 2 ? PAL.white : PAL.red); }
    g.rect(3, 13, 1, 15, '#8a5a2b'); g.rect(28, 13, 1, 15, '#8a5a2b');
    g.rect(4, 22, 24, 6, '#c9a066'); g.rect(4, 22, 24, 1, '#e8c48f');
    [[7, 20, PAL.red], [11, 20, PAL.red], [15, 20, '#6bbf3a'], [19, 20, PAL.orange], [23, 20, PAL.yellow]].forEach(([x, y, c]) => { g.disc(x, y, 2, c); g.set(x - 1, y - 1, light(c, 0.5)); });
    g.rect(6, 25, 20, 1, '#8a6a3a');
  },
  tech(g) { // salone dell'innovazione
    bigRes(g, 'chip', 4, 6, 2); g.rect(15, 14, 15, 10, PAL.ink); g.rect(16, 15, 13, 8, '#0f3d2a');
    g.rect(17, 16, 8, 1, PAL.mint); g.rect(17, 18, 5, 1, PAL.cyan); g.rect(17, 20, 10, 1, PAL.mint); g.rect(24, 17, 4, 2, PAL.pink); g.rect(21, 24, 3, 1, PAL.grey);
    g.line(22, 12, 22, 5, PAL.cyan); g.line(19, 10, 22, 7, PAL.cyan); g.line(25, 10, 22, 7, PAL.cyan); g.set(22, 4, PAL.yellow);
    g.rect(4, 26, 24, 1, PAL.cyan);
  },
  construction(g) { // cantieri aperti
    crane(g, 22, 3); glassTower(g, 4, 27, 8, 10, '#8a8aa0'); g.rect(4, 17, 8, 1, PAL.orange);
    for (let x = 4; x < 12; x += 2) g.rect(x, 17, 1, 10, PAL.grey);
    g.rect(22, 15, 1, 5, PAL.cream); g.rect(20, 20, 5, 3, PAL.brick);
    cone(g, 14, 18); g.rect(0, 27, 32, 1, PAL.orange);
  },
  festival(g, c, p) { bunting(g, 3, [PAL.pink, PAL.yellow, PAL.cyan, PAL.mint]); pawn(g, 4, 15, PAL.pink, true); pawn(g, 22, 15, PAL.mint, true, '#c98a5b'); if (p && p.resource && p.resource !== 'least' && RES_COLORS[p.resource]) bigRes(g, p.resource, 10, 12, 2); else { coin(g, 12, 14, 3); coin(g, 18, 16, 2); heart(g, 14, 21, PAL.pink); } if (p && p.amount) badge(g, '+' + p.amount, 25, 3, PAL.ink, PAL.yellow, PAL.yellow); },
  rising(g, c, p) { // ondata di affitti brevi: skyline di torri di vetro che sale
    [[1, 6, 8], [6, 5, 11], [11, 5, 15], [16, 5, 19], [21, 5, 23], [26, 5, 27]].forEach(([x, w, h], i) => glassTower(g, x, 27, w, h, i % 2 ? '#2b9fd6' : '#5ad1ff'));
    g.rect(0, 27, 32, 1, PAL.cyan); g.rect(25, 2, 5, 3, PAL.cream); g.rect(27, 5, 1, 3, PAL.cream); // chiavetta/lucchetto della keybox
    g.rect(29, 3, 1, 1, PAL.red);
    badge(g, '+' + ((p && p.amount) || 1), 1, 2, PAL.ink, PAL.pink, PAL.pink);
  },
  falling(g, c, p) { // comitato di quartiere: cartello contro le torri
    glassTower(g, 20, 27, 5, 9, '#4a6a8a'); glassTower(g, 26, 27, 5, 6, '#4a6a8a');
    pawn(g, 4, 14, PAL.mint, true); pawn(g, 12, 15, PAL.yellow, false, '#c98a5b');
    g.rect(2, 3, 18, 8, PAL.cream); g.rect(10, 11, 2, 4, '#8a5a2b'); g.line(7, 4, 14, 9, PAL.red); g.line(14, 4, 7, 9, PAL.red); g.line(8, 4, 15, 9, PAL.red); g.line(15, 4, 8, 9, PAL.red);
    badge(g, '-' + ((p && p.amount) || 1), 24, 3, PAL.ink, PAL.mint, PAL.mint);
  },
  concert(g, c, p) {
    g.rect(2, 14, 28, 11, '#2a2a4a'); g.rect(2, 14, 28, 2, PAL.grey); g.rect(2, 22, 28, 3, '#4a3d86');
    g.tri(8, 0, 14, 4, 'rgba' && '#fff1a8'); g.tri(16, 0, 14, 4, '#ffb3cf'); g.tri(24, 0, 14, 4, '#bfe9ff');
    g.rect(4, 17, 5, 5, PAL.ink); g.disc(6, 19, 1, PAL.grey); g.rect(23, 17, 5, 5, PAL.ink); g.disc(25, 19, 1, PAL.grey);
    g.sprite(['..1..', '11111', '.111.', '11.11'], 14, 16, { 1: PAL.yellow });
    for (let x = 1; x < 32; x += 4) { g.disc(x + 1, 28, 2, PAL.ink); if (x % 8 === 1) g.rect(x + 1, 24, 1, 3, PAL.ink); }
    badge(g, '+' + ((p && p.amount) || 1), 25, 1, PAL.ink, PAL.yellow, PAL.yellow);
  },
  welfare(g, c, p) {
    g.rect(5, 23, 22, 4, '#f6c394'); g.rect(3, 20, 4, 5, '#f6c394'); g.rect(8, 27, 16, 1, '#c98a5b'); g.rect(22, 20, 4, 3, '#f6c394');
    coin(g, 11, 9, 3); coin(g, 17, 14, 3); coin(g, 22, 8, 2); coin(g, 10, 17, 2);
    heart(g, 14, 18, PAL.pink);
    badge(g, '+' + ((p && p.amount) || 2), 1, 1, PAL.ink, PAL.yellow, PAL.yellow);
  },
  blackout(g, c, p) {
    const chip = resourceGrid((p && p.resource) || 'chip');
    for (let j = 0; j < chip.h; j++) for (let i = 0; i < chip.w; i++) { const col = chip.get(i, j); if (col) g.rect(2 + i * 2, 5 + j * 2, 2, 2, i >= 7 ? shade(col, 0.7) : col); }
    g.sprite(['...yy', '..yy.', '.yyyy', '..yy.', '.yy..', 'y....'].map((r) => r.padEnd(5, '.')), 0, 0, {});
    [[26, 2], [27, 3], [26, 4], [27, 5], [25, 6], [26, 7], [25, 8], [24, 9], [25, 10]].forEach(([x, y]) => { g.rect(x, y, 3, 1, PAL.yellow); });
    g.rect(24, 11, 3, 1, PAL.yellow); g.rect(22, 12, 4, 1, PAL.yellow); g.rect(22, 13, 2, 3, PAL.yellow);
    g.rect(0, 26, 32, 1, '#2a2a4a'); text35(g, '1', 18, 20, PAL.red); g.rect(21, 20, 1, 1, PAL.red); g.rect(21, 24, 1, 1, PAL.red); text35(g, '2', 23, 20, PAL.red);
    g.rect(21, 21, 1, 3, PAL.red);
  },
  strike(g, c, p) { // sciopero
    tramSprite(g, 2, 14, '#cfd6e6', '#8a8aa0');
    g.rect(24, 2, 1, 12, PAL.grey); g.disc(24, 6, 5, PAL.red); g.ring(24, 6, 5, PAL.white, 1); g.line(20, 10, 28, 2, PAL.white); g.line(21, 10, 28, 3, PAL.white);
    g.rect(0, 28, 32, 1, PAL.grey);
    badge(g, '-1', 2, 3, PAL.ink, PAL.red, PAL.red);
  },
  walk(g, c, p) { // T-Day
    for (let y = 22; y < 32; y += 3) g.rect(0, y, 32, 1, '#c9bda0');
    g.rect(4, 4, 1, 22, PAL.grey); g.rect(1, 3, 7, 7, '#2b9fd6'); g.rect(2, 4, 5, 1, PAL.white); g.rect(4, 4, 1, 5, PAL.white);
    pawn(g, 11, 15, PAL.pink); pawn(g, 19, 16, PAL.mint, false, '#c98a5b'); pawn(g, 26, 15, PAL.yellow, false, '#ffd9b8', '#1b1b1b');
    bunting(g, 2, [PAL.cyan, PAL.yellow, PAL.pink]);
    badge(g, '+1', 11, 6, PAL.ink, PAL.mint, PAL.mint);
  },
  fog(g) {
    glassTower(g, 4, 27, 6, 14, '#4a5a8a'); glassTower(g, 20, 27, 6, 18, '#4a5a8a'); g.rect(13, 12, 3, 15, '#4a5a8a');
    for (let y = 8; y < 28; y += 4) for (let x = 0; x < 32; x++) if ((x + y / 2) % 2 === 0 || (y % 8 === 0)) g.set(x, y, '#cfc8e8'), g.set(x, y + 1, '#b8b0dc');
    g.rect(0, 20, 32, 2, '#e6e0f8');
  },
  gain(g, c, p) {
    bunting(g, 2, [PAL.pink, PAL.yellow, PAL.cyan, PAL.mint]);
    bigRes(g, (p && p.resource) || 'sfoglia', 4, 9, 2);
    [[28, 10], [3, 24], [29, 22]].forEach(([x, y]) => { g.set(x, y, '#fff'); g.set(x - 1, y, PAL.yellow); g.set(x + 1, y, PAL.yellow); g.set(x, y - 1, PAL.yellow); g.set(x, y + 1, PAL.yellow); });
    badge(g, '+' + ((p && p.amount) || 1), 25, 17, PAL.ink, PAL.yellow, PAL.yellow);
  },
  whistle(g, c, p) {
    g.rect(2, 4, 16, 6, '#1f3a6a'); g.rect(0, 9, 18, 2, PAL.ink); g.rect(3, 2, 14, 2, '#1f3a6a'); g.rect(8, 5, 4, 4, PAL.yellow); g.set(9, 6, PAL.red); g.set(10, 6, PAL.red);
    g.ring(22, 21, 8, PAL.cream, 1); g.rect(16, 14, 1, 1, PAL.cream); cone(g, 19, 14);
    g.rect(2, 24, 6, 3, PAL.grey); g.rect(7, 23, 4, 2, PAL.grey); g.set(9, 24, PAL.ink);
    arrowR(g, 4, 17, 6, PAL.yellow);
  },
  tram(g, c, p) {
    tramSprite(g, 2, 10, PAL.white, PAL.pink); g.rect(0, 22, 32, 1, PAL.grey);
    g.rect(27, 15, 5, 1, '#fff1a8'); g.rect(29, 17, 3, 1, '#fff1a8');
    g.rect(2, 26, 28, 3, PAL.ink);
    const n = Math.max(1, Math.min(5, Math.abs((p && p.amount) || 2)));
    for (let i = 0; i < 5; i++) g.rect(3 + i * 5, 27, 4, 1, i < n ? PAL.mint : '#3d3170');
    text35(g, '?', 14, 2, PAL.yellow); g.rect(12, 1, 7, 1, null);
    badge(g, '+' + n, 2, 2, PAL.ink, PAL.mint, PAL.mint);
  },
  dig(g, c, p) { // ritrovamento archeologico
    g.rect(0, 14, 32, 18, '#8a5a2b'); for (let y = 14; y < 32; y++) for (let x = 0; x < 32; x++) if ((x * 7 + y * 13) % 9 === 0) g.set(x, y, '#6b4220'); g.rect(0, 20, 32, 1, '#a87a3c'); g.rect(0, 26, 32, 1, '#a87a3c');
    g.rect(11, 14, 10, 14, '#d9825a'); g.rect(13, 12, 6, 2, '#d9825a'); g.rect(9, 16, 2, 6, '#d9825a'); g.rect(21, 16, 2, 6, '#d9825a'); g.rect(11, 18, 10, 2, '#8a3a1a'); g.rect(11, 24, 10, 1, '#8a3a1a'); g.set(13, 16, '#f0a888');
    for (let x = 0; x < 32; x++) g.set(x, 13, ((x >> 1) % 2) ? PAL.yellow : PAL.ink);
    g.rect(3, 6, 1, 7, PAL.yellow); g.rect(28, 6, 1, 7, PAL.yellow); g.line(3, 7, 28, 7, PAL.yellow);
    badge(g, '-' + Math.abs((p && p.amount) || 3), 2, 1, PAL.ink, PAL.red, PAL.red);
  },
  excavator(g) {
    g.rect(4, 22, 14, 4, PAL.ink); g.rect(5, 23, 12, 2, PAL.grey); g.rect(6, 15, 9, 7, PAL.yellow); g.rect(8, 16, 4, 4, '#2a3a6a'); g.rect(6, 15, 9, 1, light(PAL.yellow, 0.4));
    g.line(14, 17, 22, 9, PAL.yellow); g.line(15, 17, 23, 9, PAL.yellow); g.line(22, 9, 27, 17, PAL.yellow); g.line(23, 9, 28, 17, PAL.yellow); g.rect(26, 17, 5, 3, PAL.grey);
    for (let x = 0; x < 32; x += 4) { g.rect(x, 27, 3, 2, PAL.orange); g.rect(x, 29, 3, 1, PAL.white); }
    cone(g, 22, 18);
  },
};
const EVENT_KW = [
  [/notte|night|bianca/, 'night'], [/mercato|market|terra/, 'market'], [/salone|innov|tecno|tech/, 'tech'], [/cantier|lavor|construction/, 'construction'],
  [/affitt|gentrif|rising|torri/, 'rising'], [/comitat/, 'falling'], [/concert/, 'concert'], [/welfare/, 'welfare'], [/blackout|black-out|loseHalf/, 'blackout'],
  [/sciopero|strike/, 'strike'], [/t_day|t-day|pedonal/, 'walk'], [/nebbia|fog/, 'fog'], [/sagra|tortell/, 'gain'], [/vigil/, 'whistle'], [/reperto|archeo/, 'dig'], [/tram/, 'tram'], [/lotto|excavat|ruspa/, 'excavator'],
];
const EVENT_BY_EFFECT = { threatAdvance: 'rising', threatRetreat: 'falling', piazzaVp: 'concert', catchUp: 'welfare', loseHalf: 'blackout', refreshMarket: 'fog', allGain: 'gain', resetBlocker: 'whistle', blockerAlongLine: 'excavator', presenceGain: 'festival' };
const EVENT_BG = {
  temporale: bgp('#2d2a4a', '#4a5a8a', PAL.cyan), navetta: bgp('#5ad1ff', '#fff4d6', PAL.pink), derby: bgp('#1b1438', '#7a1a3a', PAL.red), volata: bgp('#5ad1ff', '#ffd43b', PAL.pink), ola: bgp('#120c2a', '#4a2a8a', PAL.yellow),
  night: bgp('#1b1438', '#3a1a6a', PAL.pink), market: bgp('#5ad1ff', '#ffd43b', PAL.pink), tech: bgp('#0f1a2a', '#1f6a6a', PAL.mint), construction: bgp('#2d2357', '#e0663f', PAL.yellow),
  festival: bgp('#2d2357', '#d9477a', PAL.yellow), rising: bgp('#1b1438', '#7a2a6a', PAL.pink), falling: bgp('#2d3a6a', '#7aa0c0', PAL.mint), concert: bgp('#120c2a', '#4a2a8a', PAL.pink),
  welfare: bgp('#2d2357', '#7a52cc', PAL.yellow), blackout: bgp('#07040f', '#12102a', PAL.cyan), strike: bgp('#3d3a50', '#6a6a80', PAL.red), walk: bgp('#5ad1ff', '#fff4d6', PAL.pink),
  fog: bgp('#6a6a9a', '#c8c0e0', PAL.cream), gain: bgp('#2d2357', '#c06a2a', PAL.yellow), whistle: bgp('#1b1438', '#2b5aa0', PAL.yellow), tram: bgp('#1b1438', '#2a6a8a', PAL.cyan),
  dig: bgp('#2d2357', '#5a3a2a', PAL.yellow), excavator: bgp('#2d2357', '#e0a800', PAL.cyan),
};
const ACTION_BG = {
  swap: bgp('#2d2357', '#7a52cc', PAL.yellow), moveCharacter: bgp('#1b1438', '#2a9d8f', PAL.pink), moveBlocker: bgp('#2d2357', '#e0663f', PAL.yellow), detour: bgp('#1b1438', '#2b5aa0', PAL.yellow),
  gainResources: bgp('#8a5a1a', '#e0a800', PAL.pink), monopoly: bgp('#1b1438', '#4a6a9a', PAL.yellow), recruitDiscount: bgp('#2d2357', '#d9477a', PAL.mint), threatDelay: bgp('#1b1438', '#7a2a6a', PAL.cyan),
  defenseBoost: bgp('#2d2357', '#d7263d', PAL.yellow), extraMoves: bgp('#5ad1ff', '#fff4d6', PAL.pink), vp: bgp('#2d2357', '#a37cf0', PAL.yellow),
};

// illustrazione generica da hash: raggi + simbolo
function genericScene(g, seed) {
  const r = rng(seed);
  const c1 = r.pick(NEON), c2 = r.pick(NEON);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.line(16, 16, 16 + Math.cos(a) * 20, 16 + Math.sin(a) * 20, i % 2 ? shade(c1, 0.55) : shade(c2, 0.65)); }
  g.disc(16, 16, 8, c1); g.disc(16, 16, 5, c2); g.rect(15, 13, 2, 6, PAL.cream); g.rect(13, 15, 6, 2, PAL.cream);
}

// quale illustrazione per una carta. kind: 'action' | 'event'
// eventi di racers: id esatto -> scena (ha la precedenza su tutto il resto)
const EVENT_BY_ID = { nebbia: 'fog', sciopero: 'strike', concerto: 'concert', temporale: 'temporale', navetta: 'navetta', derby: 'derby', tram: 'tram', reperto: 'dig', volata: 'volata', ola: 'ola' };
export function sceneInfo(card, kind) {
  if (kind === 'event' && EVENT_BY_ID[card.id]) { const k = EVENT_BY_ID[card.id]; return { key: k, fn: EVENT[k], bg: EVENT_BG[k], p: {}, fallback: false }; }
  const eff = card.effect && typeof card.effect === 'object' ? card.effect.type : card.effect;
  const p = card.params || (card.effect && card.effect.params) || {};
  const t = norm([card.id, card.name && card.name.it, card.name && card.name.en].join(' '));
  if (kind === 'event') {
    let k = null;
    if (eff === 'produceZones') {
      const z = (p.zones || []).join(' ');
      k = /pratello|universita/.test(z) ? 'night' : /quadrilatero|colli/.test(z) ? 'market' : /tecnopolo|stazione|fiera/.test(z) ? 'tech' : /bolognina|duetorri/.test(z) ? 'construction' : null;
    } else if (eff === 'movesModifier') k = (p.delta || 0) < 0 ? 'strike' : 'walk';
    else if (eff === 'tramProgress') k = (p.amount || 0) < 0 ? 'dig' : 'tram';
    else k = EVENT_BY_EFFECT[eff] || null;
    if (!k) { const h = EVENT_KW.find(([re]) => re.test(t)); if (h) k = h[1]; }
    if (!k && eff === 'produceZones') k = 'festival';
    return { key: k, fn: k ? EVENT[k] : null, bg: k ? EVENT_BG[k] : null, p, fallback: !k };
  }
  let k = ACTION[eff] ? eff : null;
  if (eff === 'moveBlocker' && /tram|devia|detour/.test(t)) k = 'detour';
  if (!k) { const h = ACTION_KW.find(([re]) => re.test(t)); if (h) k = h[1]; }
  return { key: k, fn: k ? ACTION[k] : null, bg: k ? ACTION_BG[k] : null, p, fallback: !k };
}
export function sceneGrid(card, kind) {
  const info = sceneInfo(card, kind);
  const seed = hash(String(card.id || 'x'));
  const g = new Grid(32, 32);
  if (!info.fn) {
    genericScene(g, seed);
    return { grid: g, info };
  }
  drawBg(g, info.bg, seed);
  const fg = new Grid(32, 32);
  info.fn(fg, null, info.p);
  fg.outline(PAL.ink);
  g.blit(fg);
  return { grid: g, info };
}
