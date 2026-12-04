'use strict';
// Caricamento e validazione delle mappe (griglie di caratteri) di TanKoKo: arene (22x13) e mappe zombie (50x31).
const fs = require('fs');
const path = require('path');
const { TILE } = require('../public/phys');

const W = 22, H = 13;
// mappe zombie: 1 bordo + 3 anello esterno + 1 muro perimetrale + 40x21 arena interna
const ZW = 50, ZH = 31, WALL_X0 = 4, WALL_X1 = 45, WALL_Y0 = 4, WALL_Y1 = 26;
const CH = { '#': TILE.WALL, '=': TILE.LOW, B: TILE.BREAK, '~': TILE.HOLE };

// geometria delle mappe zombie
const inWallRect = (x, y) => x >= WALL_X0 && x <= WALL_X1 && y >= WALL_Y0 && y <= WALL_Y1;
const inRing = (x, y) => x >= 1 && y >= 1 && x <= ZW - 2 && y <= ZH - 2 && !inWallRect(x, y);
const inArena = (x, y) => x > WALL_X0 && x < WALL_X1 && y > WALL_Y0 && y < WALL_Y1;

// raggruppa le celle 'G' in varchi: centro, direzione verso l'interno e lato
function parseGates(grid, w, h) {
  const seen = new Set();
  const gates = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] !== 'G' || seen.has(y * w + x)) continue;
      const st = [[x, y]];
      seen.add(y * w + x);
      const cells = [];
      while (st.length) {
        const [cx, cy] = st.pop();
        cells.push([cx, cy]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen.has(ny * w + nx) || grid[ny][nx] !== 'G') continue;
          seen.add(ny * w + nx);
          st.push([nx, ny]);
        }
      }
      const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const horizontal = y0 === y1;
      const g = { x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, len: cells.length, horizontal, straight: horizontal || x0 === x1 };
      if (horizontal) { g.dx = 0; g.dy = g.y < h / 2 ? 1 : -1; g.side = g.dy > 0 ? 'n' : 's'; } else { g.dy = 0; g.dx = g.x < w / 2 ? 1 : -1; g.side = g.dx > 0 ? 'w' : 'e'; }
      gates.push(g);
    }
  }
  return gates;
}

function parseMap(json) {
  const grid = json.grid;
  const w = grid[0].length, h = grid.length;
  const t = new Uint8Array(w * h);
  const spawns = [], spots = [], zones = [], turrets = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = grid[y][x];
      t[y * w + x] = CH[c] || 0;
      const p = { x: x + 0.5, y: y + 0.5 };
      if (c >= '1' && c <= '8') spawns.push({ ...p, n: +c });
      else if (c === 'P') spots.push(p);
      else if (c === 'Z') zones.push(p);
      else if (c === 'T') turrets.push(p);
    }
  }
  spawns.sort((a, b) => a.n - b.n);
  const gates = parseGates(grid, w, h);
  // ogni zona di nascita conosce il varco più vicino (per distribuire le nascite)
  for (const z of zones) {
    let bi = -1, bd = 1e9;
    gates.forEach((g, i) => { const d = Math.hypot(g.x - z.x, g.y - z.y); if (d < bd) { bd = d; bi = i; } });
    z.gate = bi;
  }
  return { id: json.id, name: json.name, kind: json.kind || 'arena', grid, w, h, t, spawns, spots, zones, gates, turrets };
}

function loadDir(d) {
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort()
    .map((f) => parseMap(JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))));
}
// arene (tutti contro tutti e voto)
function loadMaps(dir) { return loadDir(dir || path.join(__dirname, '..', 'data', 'maps')); }
// mappe grandi della modalità zombie
function loadZMaps(dir) { return loadDir(dir || path.join(__dirname, '..', 'data', 'zmaps')); }

// celle raggiungibili da (sx,sy); breakPass: i blocchi rompibili si possono attraversare
function flood(m, sx, sy, breakPass) {
  const seen = new Uint8Array(m.w * m.h);
  const ok = (v) => v === TILE.FLOOR || (breakPass && v === TILE.BREAK);
  const st = [[sx, sy]];
  seen[sy * m.w + sx] = 1;
  while (st.length) {
    const [x, y] = st.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || seen[ny * m.w + nx] || !ok(m.t[ny * m.w + nx])) continue;
      seen[ny * m.w + nx] = 1;
      st.push([nx, ny]);
    }
  }
  return seen;
}

// flood fill su celle (x,y) con predicato ok
function floodPred(w, h, sx, sy, ok) {
  const seen = new Uint8Array(w * h);
  if (!ok(sx, sy)) return seen;
  const st = [[sx, sy]];
  seen[sy * w + sx] = 1;
  while (st.length) {
    const [x, y] = st.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx] || !ok(nx, ny)) continue;
      seen[ny * w + nx] = 1;
      st.push([nx, ny]);
    }
  }
  return seen;
}

const norm = (c) => (c >= '1' && c <= '8' ? 'S' : c);

function validateArena(m) {
  const e = [];
  if (m.w !== W || m.h !== H) e.push(`dimensioni ${m.w}x${m.h}`);
  if (!m.id || !m.name || !m.name.en || !m.name.it) e.push('nome en/it mancante');
  for (let x = 0; x < m.w; x++) for (const y of [0, m.h - 1]) if (m.t[y * m.w + x] !== TILE.WALL) e.push(`bordo aperto in ${x},${y}`);
  for (let y = 0; y < m.h; y++) for (const x of [0, m.w - 1]) if (m.t[y * m.w + x] !== TILE.WALL) e.push(`bordo aperto in ${x},${y}`);
  if (m.spawns.length !== 8) e.push(`partenze: ${m.spawns.length}`);
  if (m.spots.length < 4) e.push('pochi power-up');
  if (m.zones.length < 4) e.push('poche zone nemiche');
  if (m.spawns.length) {
    const s0 = m.spawns[0];
    const strict = flood(m, Math.floor(s0.x), Math.floor(s0.y), false);
    for (const s of m.spawns) if (!strict[Math.floor(s.y) * m.w + Math.floor(s.x)]) e.push(`partenza ${s.n} non raggiungibile`);
    for (const z of m.zones) if (!strict[Math.floor(z.y) * m.w + Math.floor(z.x)]) e.push(`zona ${z.x},${z.y} non raggiungibile`);
    const loose = flood(m, Math.floor(s0.x), Math.floor(s0.y), true);
    for (const p of m.spots) if (!loose[Math.floor(p.y) * m.w + Math.floor(p.x)]) e.push(`power-up ${p.x},${p.y} isolato`);
  }
  for (const s of m.spawns) if (!m.spawns.some((o) => Math.abs(o.x - (m.w - s.x)) < 0.01 && Math.abs(o.y - s.y) < 0.01)) e.push('partenze non simmetriche');
  return e;
}

// mappa zombie: struttura ad anelli, varchi larghi 3, percorsi larghi dai varchi al centro
function validateZombie(m) {
  const e = [];
  if (m.kind !== 'zombie') e.push('kind non zombie');
  if (m.w !== ZW || m.h !== ZH) { e.push(`dimensioni ${m.w}x${m.h}`); return e; }
  if (!m.id || !m.name || !m.name.en || !m.name.it) e.push('nome en/it mancante');
  const ch = (x, y) => m.grid[y][x];
  for (let x = 0; x < m.w; x++) for (const y of [0, m.h - 1]) if (m.t[y * m.w + x] !== TILE.WALL) e.push(`bordo aperto in ${x},${y}`);
  for (let y = 0; y < m.h; y++) for (const x of [0, m.w - 1]) if (m.t[y * m.w + x] !== TILE.WALL) e.push(`bordo aperto in ${x},${y}`);
  // anello esterno: solo terreno; muro perimetrale: solo muro o varco; l'interno non ha ',' 'Z' 'G'
  for (let y = 1; y < m.h - 1; y++) {
    for (let x = 1; x < m.w - 1; x++) {
      const c = ch(x, y);
      if (inRing(x, y)) { if (c !== ',' && c !== 'Z') e.push(`anello: carattere '${c}' in ${x},${y}`); }
      else if (x === WALL_X0 || x === WALL_X1 || y === WALL_Y0 || y === WALL_Y1) { if (c !== '#' && c !== 'G') e.push(`muro perimetrale: '${c}' in ${x},${y}`); }
      else if (c === ',' || c === 'Z' || c === 'G') e.push(`carattere '${c}' dentro l'arena in ${x},${y}`);
    }
  }
  // varchi
  if (m.gates.length < 6 || m.gates.length > 10) e.push(`varchi: ${m.gates.length}`);
  for (const g of m.gates) if (g.len !== 3 || !g.straight) e.push(`varco ${g.x},${g.y} largo ${g.len}`);
  for (const side of ['n', 's', 'w', 'e']) if (!m.gates.some((g) => g.side === side)) e.push(`nessun varco sul lato ${side}`);
  // partenze, power-up, zone
  if (m.spawns.length !== 8) e.push(`partenze: ${m.spawns.length}`);
  for (const s of m.spawns) if (!inArena(Math.floor(s.x), Math.floor(s.y))) e.push(`partenza ${s.n} fuori dall'arena`);
  for (const s of m.spawns) if (!m.spawns.some((o) => Math.abs(o.x - (m.w - s.x)) < 0.01 && Math.abs(o.y - s.y) < 0.01)) e.push('partenze non simmetriche');
  if (m.spots.length < 10) e.push(`power-up: ${m.spots.length}`);
  for (const p of m.spots) if (!inArena(Math.floor(p.x), Math.floor(p.y))) e.push(`power-up ${p.x},${p.y} fuori dall'arena`);
  if (m.zones.length < 12) e.push(`zone nemiche: ${m.zones.length}`);
  for (const z of m.zones) if (!inRing(Math.floor(z.x), Math.floor(z.y))) e.push(`zona ${z.x},${z.y} fuori dall'anello`);
  // torrette: dentro l'arena, >= 3 celle dal muro perimetrale, vicino a un varco
  if (m.turrets.length < 6) e.push(`torrette: ${m.turrets.length}`);
  for (const t of m.turrets) {
    const ix = Math.floor(t.x) - (WALL_X0 + 1), iy = Math.floor(t.y) - (WALL_Y0 + 1);
    if (ix < 3 || iy < 3 || ix > 36 || iy > 17) e.push(`torretta ${t.x},${t.y} troppo vicina al muro`);
    if (m.gates.length && Math.min(...m.gates.map((g) => Math.hypot(g.x - t.x, g.y - t.y))) > 14) e.push(`torretta ${t.x},${t.y} lontana dai varchi`);
  }
  // raggiungibilità senza rompere blocchi
  if (m.spawns.length) {
    const s0 = m.spawns[0];
    const strict = flood(m, Math.floor(s0.x), Math.floor(s0.y), false);
    for (const s of m.spawns) if (!strict[Math.floor(s.y) * m.w + Math.floor(s.x)]) e.push(`partenza ${s.n} non raggiungibile`);
    for (const z of m.zones) if (!strict[Math.floor(z.y) * m.w + Math.floor(z.x)]) e.push(`zona ${z.x},${z.y} non raggiungibile senza rompere blocchi`);
    for (const t of m.turrets) if (!strict[Math.floor(t.y) * m.w + Math.floor(t.x)]) e.push(`torretta ${t.x},${t.y} non raggiungibile`);
    const loose = flood(m, Math.floor(s0.x), Math.floor(s0.y), true);
    for (const p of m.spots) if (!loose[Math.floor(p.y) * m.w + Math.floor(p.x)]) e.push(`power-up ${p.x},${p.y} isolato`);
  }
  // percorso largo >= 2 (blocco 2x2 libero) e largo 3 per i boss (cella con 3x3 libero) da ogni varco al centro
  const free = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && m.t[y * m.w + x] === TILE.FLOOR;
  const cell2 = (x, y) => inWallRect(x, y) && inWallRect(x + 1, y + 1) && free(x, y) && free(x + 1, y) && free(x, y + 1) && free(x + 1, y + 1);
  const cell3 = (x, y) => {
    if (!inWallRect(x, y)) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!free(x + dx, y + dy)) return false;
    return true;
  };
  const cx = m.w / 2, cy = (m.h - 1) / 2; // 25, 15
  m.gates.forEach((g, i) => {
    const gx = Math.floor(g.x), gy = Math.floor(g.y);
    const ox = g.horizontal ? gx : (g.dx > 0 ? gx : gx - 1), oy = g.horizontal ? (g.dy > 0 ? gy : gy - 1) : gy;
    const f2 = floodPred(m.w, m.h, ox, oy, cell2);
    if (!f2[cy * m.w + cx - 1] && !f2[cy * m.w + cx]) e.push(`varco ${i}: nessun percorso largo 2 verso il centro`);
    const f3 = floodPred(m.w, m.h, gx, gy, cell3);
    if (!f3[cy * m.w + cx - 1] && !f3[cy * m.w + cx]) e.push(`varco ${i}: nessun percorso largo 3 (boss) verso il centro`);
  });
  // simmetria sinistra-destra
  for (let y = 0; y < m.h; y++) {
    const r = m.grid[y].split('').map(norm).join('');
    if (r !== r.split('').reverse().join('')) { e.push(`riga ${y} non simmetrica`); break; }
  }
  return e;
}

// elenco di errori (vuoto = mappa valida)
function validateMap(m) { return m.kind === 'zombie' ? validateZombie(m) : validateArena(m); }

// dalla mappa all'oggetto {w,h,t} usato dalla fisica (copia modificabile)
const tilesOf = (m) => ({ w: m.w, h: m.h, t: Uint8Array.from(m.t) });
module.exports = { W, H, ZW, ZH, parseMap, loadMaps, loadZMaps, validateMap, flood, tilesOf, inRing, inArena };
