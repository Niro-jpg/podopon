/* BolognaPunk: primitive pixel-art condivise (griglia di pixel -> SVG a pixel netti). Nessun effetto collaterale globale. */

// tavolozza della piattaforma
export const PAL = {
  ink: '#120c2a', indigo: '#1b1438', panel: '#2d2357', panel2: '#3d3170', edge: '#4a3d86',
  cream: '#fff4d6', pink: '#ff6b9a', yellow: '#ffd43b', mint: '#63e6a5', cyan: '#5ad1ff',
  violet: '#a37cf0', orange: '#ffa94d', red: '#f0435a', white: '#ffffff', grey: '#9aa0b8', brick: '#e0663f',
};

export const RES_COLORS = { sfoglia: '#ffd43b', mattoni: '#e0663f', chip: '#63e6a5', vinile: '#a37cf0', crediti: '#5ad1ff' };

// hash FNV-1a e generatore deterministico (mulberry32)
export function hash(str) {
  let h = 2166136261;
  str = String(str);
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.pick = (a) => a[Math.floor(f() * a.length) % a.length];
  f.int = (n) => Math.floor(f() * n);
  return f;
}

// utilita' colore
const hex2 = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
export function mix(a, b, t) {
  const A = hex2(a), B = hex2(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export const shade = (c, t = 0.22) => mix(c, '#120c2a', t);
export const light = (c, t = 0.3) => mix(c, '#ffffff', t);

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

// testo "normalizzato" per le parole chiave (senza accenti, minuscolo)
export function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

export class Grid {
  constructor(w, h = w) { this.w = w; this.h = h; this.px = new Array(w * h).fill(null); }
  set(x, y, c) { x |= 0; y |= 0; if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; return this; }
  get(x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? null : this.px[y * this.w + x]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  // sprite da righe di caratteri; '.' = trasparente; pal mappa carattere -> colore
  sprite(rows, ox, oy, pal, flip = false) {
    rows.forEach((row, y) => {
      const r = flip ? [...row].reverse() : [...row];
      r.forEach((ch, x) => { if (ch !== '.' && ch !== ' ' && pal[ch]) this.set(ox + x, oy + y, pal[ch]); });
    });
    return this;
  }
  disc(cx, cy, r, c) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.set(cx + x, cy + y, c); return this; }
  ring(cx, cy, r, c, t = 1) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = x * x + y * y; if (d <= r * r + r * 0.6 && d > (r - t) * (r - t) + (r - t) * 0.6) this.set(cx + x, cy + y, c); } return this; }
  line(x0, y0, x1, y1, c) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    for (;;) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; } }
    return this;
  }
  // triangolo pieno con base orizzontale in basso, apice (ax, ay)
  tri(ax, ay, baseY, halfW, c) { const hgt = baseY - ay; for (let y = 0; y <= hgt; y++) { const hw = Math.round(halfW * y / Math.max(1, hgt)); this.rect(ax - hw, ay + y, hw * 2 + 1, 1, c); } return this; }
  blit(o, ox = 0, oy = 0) { for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const c = o.px[y * o.w + x]; if (c) this.set(ox + x, oy + y, c); } return this; }
  // contorno scuro esterno (4 vicini) attorno ai pixel pieni
  outline(c = PAL.ink) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.px[y * this.w + x]) continue;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
    }
    add.forEach(([x, y]) => this.set(x, y, c));
    return this;
  }
  // SVG a pixel netti: un <path> per colore, righe orizzontali fuse
  svg(attrs = '') {
    const by = new Map();
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const c = this.px[y * this.w + x];
        if (!c) { x++; continue; }
        let x2 = x + 1;
        while (x2 < this.w && this.px[y * this.w + x2] === c) x2++;
        if (!by.has(c)) by.set(c, []);
        by.get(c).push(`M${x} ${y}h${x2 - x}v1h-${x2 - x}z`);
        x = x2;
      }
    }
    let body = '';
    by.forEach((d, c) => { body += `<path fill="${c}" d="${d.join('')}"/>`; });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${this.h}" shape-rendering="crispEdges" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" ${attrs}>${body}</svg>`;
  }
}

// font a cifre 3x5 per badge numerici (anche + - x)
const DIG = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'], '+': ['000', '010', '111', '010', '000'], '-': ['000', '000', '111', '000', '000'],
  x: ['000', '101', '010', '101', '000'], '?': ['111', '001', '011', '000', '010'], '!': ['010', '010', '010', '000', '010'],
};
export function text35(g, str, x, y, c) {
  [...String(str)].forEach((ch, i) => { const d = DIG[ch]; if (d) d.forEach((row, j) => [...row].forEach((v, k) => { if (v === '1') g.set(x + i * 4 + k, y + j, c); })); });
}
// badge numerico con fondo e bordo (angolo in basso a destra di default)
export function badge(g, str, x, y, bg = PAL.ink, fg = PAL.cream, edge = PAL.cream) {
  const w = String(str).length * 4 + 1;
  g.rect(x - 1, y - 1, w + 2, 7, edge); g.rect(x, y, w, 5, bg); text35(g, str, x + 1, y, fg);
}
