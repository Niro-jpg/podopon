'use strict';
// Genera i dati di GeoGoGo: elenco paesi, bandiere e mappa pre-proiettata.
//   node games/geogogo/tools/build-data.js            (usa la cache in tools/.cache se c'è)
//   node games/geogogo/tools/build-data.js --refresh  (riscarica tutto)
// Fonti e licenze: vedi README.md. Richiede Node 18+ (fetch). Su reti con proxy TLS aziendale:
//   NODE_OPTIONS=--use-system-ca
const fs = require('fs');
const path = require('path');
const { normalizeAnswer } = require('../server/answers');

const ROOT = path.join(__dirname, '..');
const CACHE = path.join(__dirname, '.cache');
const DATA = path.join(ROOT, 'data');
const PUBLIC = path.join(ROOT, 'public');
const CDN = 'https://cdn.jsdelivr.net/npm';
const SRC = {
  countries: `${CDN}/world-countries@5.0.0/countries.json`,
  atlas: `${CDN}/world-atlas@2.0.2/countries-50m.json`,
  flag: (cc) => `${CDN}/flag-icons@7.2.3/flags/4x3/${cc}.svg`,
};

const MAP_W = 2000; // larghezza della mappa in unità SVG
const SIMPLIFY = 0.12; // tolleranza di Douglas-Peucker (unità SVG)
const MIN_RING_AREA = 0.6; // anelli più piccoli spariscono (a meno che siano l'unico)
const TINY_BOX = 16; // paesi il cui anello principale è più piccolo di così hanno un cerchio di tocco

// Alias a mano (oltre a nomi comuni/ufficiali/altSpellings e traduzioni).
const EXTRA = {
  US: ['America', 'USA', 'United States of America', "Stati Uniti d'America", 'Stati Uniti'],
  GB: ['UK', 'Great Britain', 'Britain', 'Regno Unito', 'Gran Bretagna', 'Inghilterra', 'England'],
  CZ: ['Czech Republic', 'Czechia', 'Cechia', 'Repubblica Ceca'],
  CI: ['Ivory Coast', "Cote d'Ivoire", "Costa d'Avorio"],
  MM: ['Burma', 'Birmania', 'Myanmar'],
  SZ: ['Swaziland', 'Eswatini'],
  MK: ['Macedonia', 'North Macedonia', 'Macedonia del Nord'],
  CV: ['Cape Verde', 'Capo Verde', 'Cabo Verde'],
  TL: ['East Timor', 'Timor Est', 'Timor-Leste'],
  CD: ['DR Congo', 'DRC', 'Congo Kinshasa', 'Democratic Republic of the Congo', 'Repubblica Democratica del Congo', 'Congo'],
  CG: ['Congo Brazzaville', 'Republic of the Congo', 'Repubblica del Congo', 'Congo'],
  VA: ['Vatican', 'Vatican City', 'Holy See', 'Vaticano', 'Citta del Vaticano', 'Santa Sede'],
  KR: ['South Korea', 'Corea del Sud', 'Korea', 'Republic of Korea'],
  KP: ['North Korea', 'Corea del Nord', 'Korea'],
  RU: ['Russia', 'Russian Federation', 'Federazione Russa'],
  AE: ['UAE', 'United Arab Emirates', 'Emirati Arabi Uniti', 'Emirati Arabi'],
  BA: ['Bosnia', 'Bosnia and Herzegovina', 'Bosnia Erzegovina', 'Bosnia ed Erzegovina'],
  ST: ['Sao Tome and Principe', 'Sao Tome e Principe', 'Sao Tome'],
  KN: ['Saint Kitts and Nevis', 'St Kitts', 'Saint Kitts e Nevis'],
  VC: ['Saint Vincent and the Grenadines', 'Saint Vincent', 'Saint Vincent e Grenadine'],
  AG: ['Antigua and Barbuda', 'Antigua e Barbuda', 'Antigua'],
  TT: ['Trinidad and Tobago', 'Trinidad e Tobago', 'Trinidad'],
  FM: ['Micronesia', 'Federated States of Micronesia'],
  BS: ['Bahamas', 'The Bahamas'],
  GM: ['Gambia', 'The Gambia'],
  NL: ['Holland', 'Olanda', 'Paesi Bassi', 'The Netherlands', 'Netherlands'],
  TR: ['Turkey', 'Turkiye', 'Turchia'],
  SY: ['Syria', 'Siria'],
  IR: ['Iran', 'Persia'],
  LA: ['Laos'],
  VN: ['Vietnam', 'Viet Nam'],
  BN: ['Brunei'],
  PS: ['Palestine', 'Palestina'],
  MD: ['Moldova', 'Moldavia'],
  BY: ['Belarus', 'Bielorussia', 'Belorussia'],
};
// Nomi inglesi da mostrare quando quello di world-countries è poco comune.
const EN_NAME = { CI: 'Ivory Coast', CD: 'DR Congo', CG: 'Congo', CZ: 'Czechia', VA: 'Vatican City', MK: 'North Macedonia', SZ: 'Eswatini', MM: 'Myanmar', TL: 'Timor-Leste' };

async function get(url, file, binary) {
  const f = path.join(CACHE, file);
  if (!process.argv.includes('--refresh') && fs.existsSync(f)) return fs.readFileSync(f);
  let buf;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    buf = Buffer.from(await res.arrayBuffer());
  } catch (err) {
    // alcune reti con proxy TLS rifiutano fetch di Node: ripiega su curl
    buf = require('child_process').execFileSync('curl', ['-sSL', '--ssl-no-revoke', '-f', url], { maxBuffer: 64 * 1024 * 1024 });
  }
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, buf);
  return binary ? buf : buf;
}

// ---------------------------------------------------------------- proiezione Equal Earth
const A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796;
const M = Math.sqrt(3) / 2;
function equalEarth(lon, lat) {
  const l = (lon * Math.PI) / 180;
  const p = (lat * Math.PI) / 180;
  const th = Math.asin(M * Math.sin(p));
  const t2 = th * th;
  const t6 = t2 * t2 * t2;
  const x = (2 * Math.sqrt(3) * l * Math.cos(th)) / (3 * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const y = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [x, y];
}

// ---------------------------------------------------------------- TopoJSON
function decodeArcs(topo) {
  const [sx, sy] = topo.transform.scale;
  const [tx, ty] = topo.transform.translate;
  return topo.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => {
      x += dx; y += dy;
      return [x * sx + tx, y * sy + ty];
    });
  });
}
function ringCoords(arcs, ring) {
  const out = [];
  for (const idx of ring) {
    const pts = idx >= 0 ? arcs[idx] : arcs[~idx].slice().reverse();
    for (let i = out.length ? 1 : 0; i < pts.length; i++) out.push(pts[i]);
  }
  return out;
}
function geomRings(arcs, g) {
  // restituisce un elenco di anelli esterni (i buchi, come i laghi, si ignorano: sono irrilevanti a questa scala)
  const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  return polys.map((poly) => ringCoords(arcs, poly[0]));
}

// Anelli che attraversano l'antimeridiano (Russia, Figi): si srotolano le longitudini e si taglia a ±180,
// così la parte oltre il bordo riappare dall'altra parte invece di tracciare una riga attraverso la mappa.
function unwrap(ring) {
  const out = [ring[0].slice()];
  for (let i = 1; i < ring.length; i++) {
    let lo = ring[i][0];
    const prev = out[i - 1][0];
    while (lo - prev > 180) lo -= 360;
    while (lo - prev < -180) lo += 360;
    out.push([lo, ring[i][1]]);
  }
  return out;
}
function clipX(poly, c, keepLess) {
  const inside = (p) => (keepLess ? p[0] <= c : p[0] >= c);
  const cut = (a, b) => { const k = (c - a[0]) / (b[0] - a[0]); return [c, a[1] + k * (b[1] - a[1])]; };
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
    if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (inside(prev)) out.push(cut(prev, cur));
  }
  return out;
}
function splitAntimeridian(ring) {
  const r = unwrap(ring);
  let mn = Infinity, mx = -Infinity;
  for (const p of r) { if (p[0] < mn) mn = p[0]; if (p[0] > mx) mx = p[0]; }
  if (mn >= -180 && mx <= 180) return [r];
  const pieces = [];
  let inner = r;
  if (mx > 180) { pieces.push(clipX(inner, 180, false).map(([lo, la]) => [lo - 360, la])); inner = clipX(inner, 180, true); }
  if (mn < -180) { pieces.push(clipX(inner, -180, true).map(([lo, la]) => [lo + 360, la])); inner = clipX(inner, -180, false); }
  pieces.push(inner);
  return pieces.filter((p) => p.length >= 3);
}

function ringArea(r) {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[(i + 1) % r.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a / 2);
}
function dp(points, tol) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0, idx = -1;
    const [ax, ay] = points[a], [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      let d2;
      if (len2 === 0) d2 = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d2 = (px - (ax + t * dx)) ** 2 + (py - (ay + t * dy)) ** 2;
      }
      if (d2 > max) { max = d2; idx = i; }
    }
    if (max > t2) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
const r1 = (n) => Math.round(n * 10) / 10;
const fmt = (n) => { const s = r1(n).toString(); return s === '-0' ? '0' : s; };

function ringPath(ring) {
  // assoluti arrotondati a 0.1, poi differenze relative (nessun accumulo di errore)
  const pts = [];
  for (const [x, y] of ring) {
    const p = [r1(x), r1(y)];
    const last = pts[pts.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
  }
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  if (pts.length < 3) return null;
  let d = `M${fmt(pts[0][0])} ${fmt(pts[0][1])}l`;
  const parts = [];
  for (let i = 1; i < pts.length; i++) parts.push(fmt(pts[i][0] - pts[i - 1][0]) + ' ' + fmt(pts[i][1] - pts[i - 1][1]));
  d += parts.join(' ').replace(/ -/g, '-') + 'z';
  return d.replace(/l(?=-)/g, 'l');
}

// ---------------------------------------------------------------- main
(async () => {
  const countriesRaw = JSON.parse((await get(SRC.countries, 'countries.json')).toString('utf8'));
  const topo = JSON.parse((await get(SRC.atlas, 'atlas.json')).toString('utf8'));

  const pool = countriesRaw.filter((c) => (c.independent || c.unMember) && c.cca2).sort((a, b) => a.cca2.localeCompare(b.cca2));
  const byNum = new Map(pool.map((c) => [c.ccn3, c]));

  // 1) proiezione di tutte le geometrie
  const arcs = decodeArcs(topo);
  const geoms = topo.objects.countries.geometries;
  const items = []; // { num, name, rings:[[x,y]...] }
  for (const g of geoms) {
    if (g.id === '010') continue; // niente Antartide
    const rings = geomRings(arcs, g).flatMap(splitAntimeridian).map((r) => r.map(([lo, la]) => equalEarth(lo, la)));
    if (!rings.length) continue;
    // alcuni paesi (es. Australia) compaiono in più geometrie con lo stesso id: si uniscono
    const same = g.id && items.find((x) => x.num === g.id);
    if (same) same.rings.push(...rings);
    else items.push({ num: g.id || '', name: (g.properties && g.properties.name) || '', rings });
  }
  // normalizza: x,y -> [0, MAP_W]
  // x: da ±180° all'equatore (indipendente dai dati); y: dai dati
  let minX = equalEarth(-180, 0)[0], maxX = equalEarth(180, 0)[0], minY = Infinity, maxY = -Infinity;
  for (const it of items) for (const r of it.rings) for (const [, y] of r) {
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const k = MAP_W / (maxX - minX);
  const norm = ([x, y]) => [(x - minX) * k, (maxY - y) * k];
  const MAP_H = Math.round((maxY - minY) * k);
  const project = (lon, lat) => norm(equalEarth(lon, lat));

  // 2) id opachi (numeri casuali ma deterministici in base all'ordine del codice paese: stabili a ogni build)
  let seed = 20240607;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const ids = [];
  for (let i = 1; i <= 600; i++) ids.push(i);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  let idCursor = 0;
  const nextId = () => ids[idCursor++];

  const mapCountries = []; // voci per map.json
  const countryOut = [];
  const decor = []; // { id, name } territori non giocabili (tabella solo server)

  // ordina: prima i territori decorativi, poi i paesi, i piccoli per ultimi (restano sopra)
  const entries = [];
  for (const it of items) {
    const c = byNum.get(it.num);
    const rings = it.rings.map((r) => r.map(norm)).filter((r) => r.length >= 3);
    const sized = rings.map((r) => ({ r, a: ringArea(r) })).sort((p, q) => q.a - p.a);
    entries.push({ it, c, sized });
  }
  // Tuvalu non ha poligono a 50m: lo aggiungiamo come un puntino
  const tv = byNum.get('798');
  if (tv && !entries.find((e) => e.c === tv)) {
    const [x, y] = project(tv.latlng[1], tv.latlng[0]);
    const rr = 1.4;
    const ring = [[x - rr, y - rr], [x + rr, y - rr], [x + rr, y + rr], [x - rr, y + rr]];
    entries.push({ it: { num: '798', name: 'Tuvalu', rings: [ring] }, c: tv, sized: [{ r: ring, a: rr * rr * 4 }] });
  }

  for (const e of entries) {
    const { c, sized, it } = e;
    const kept = sized.filter((s, i) => i === 0 || s.a >= MIN_RING_AREA);
    const paths = [];
    for (const s of kept) {
      const simp = s.a < 12 ? s.r : dp(s.r, SIMPLIFY);
      const p = ringPath(simp);
      if (p) paths.push(p);
    }
    const main = sized[0].r;
    if (!paths.length) {
      // forma troppo piccola (es. Vaticano): un puntino quadrato al suo posto
      const mx = main.reduce((t, p) => t + p[0], 0) / main.length;
      const my = main.reduce((t, p) => t + p[1], 0) / main.length;
      paths.push(ringPath([[mx - 0.8, my - 0.8], [mx + 0.8, my - 0.8], [mx + 0.8, my + 0.8], [mx - 0.8, my + 0.8]]));
    }
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const [x, y] of main) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
    const bbox = [r1(bx0), r1(by0), r1(bx1 - bx0), r1(by1 - by0)];
    const cx = r1((bx0 + bx1) / 2), cy = r1((by0 + by1) / 2);
    const id = nextId();
    const tiny = Math.max(bbox[2], bbox[3]) < TINY_BOX;
    const rec = { i: id, d: paths.join(''), b: bbox };
    if (c) rec.p = 1; // giocabile
    if (tiny) rec.t = [cx, cy];
    e.rec = rec;
    if (c) countryOut.push({ c, id, bbox, area: c.area });
    else decor.push({ id, name: it.name || 'Unknown' });
  }
  // decorativi sotto, giocabili sopra (i piccoli per ultimi)
  const recs = entries.filter((e) => e.rec).map((e) => e.rec);
  recs.sort((a, b) => (a.p || 0) - (b.p || 0) || Math.max(b.b[2], b.b[3]) - Math.max(a.b[2], a.b[3]));

  // 3) viste per regione (da riquadri lat/lon)
  const BOX = {
    world: null,
    europe: [-25, 34, 45, 72],
    americas: [-170, -57, -30, 75],
    africa: [-20, -36, 52, 38],
    asia: [25, -11, 150, 78],
    oceania: [110, -48, 180, 2],
  };
  const views = { world: [0, 0, MAP_W, MAP_H] };
  for (const [name, b] of Object.entries(BOX)) {
    if (!b) continue;
    const pts = [];
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) pts.push(project(b[0] + ((b[2] - b[0]) * i) / 8, b[1] + ((b[3] - b[1]) * j) / 8));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.max(0, Math.min(...xs)), y0 = Math.max(0, Math.min(...ys));
    views[name] = [r1(x0), r1(y0), r1(Math.min(MAP_W, Math.max(...xs)) - x0), r1(Math.min(MAP_H, Math.max(...ys)) - y0)];
  }

  fs.mkdirSync(path.join(DATA, 'flags'), { recursive: true });
  fs.writeFileSync(path.join(PUBLIC, 'map.json'), JSON.stringify({ w: MAP_W, h: MAP_H, views, c: recs }));

  // 4) countries.json (solo server) + names.json (pubblico, senza legame con gli id della mappa)
  const regionKey = { Europe: 'europe', Americas: 'americas', Africa: 'africa', Asia: 'asia', Oceania: 'oceania' };
  const out = [];
  const flagList = [];
  for (const { c, id, bbox } of countryOut) {
    const cc = c.cca2.toLowerCase();
    const en = EN_NAME[c.cca2] || c.name.common;
    const it = (c.translations.ita && c.translations.ita.common) || en;
    const raw = [c.name.common, c.name.official, en, it, c.translations.ita && c.translations.ita.official, c.cca3, ...(c.altSpellings || []).filter((s) => s.length > 2), ...(EXTRA[c.cca2] || [])];
    for (const n of Object.values(c.name.native || {})) raw.push(n.common);
    const accept = [...new Set(raw.filter(Boolean).map(normalizeAnswer).filter((s) => s.length >= 2))];
    out.push({
      id: c.cca2,
      mapId: id,
      names: { en, it },
      official: c.name.official,
      accept,
      region: regionKey[c.region] || 'asia',
      ll: c.latlng,
      area: c.area,
      cls: c.area < 2500 ? 'xs' : c.area < 30000 ? 's' : c.area < 300000 ? 'm' : 'l',
      bbox,
    });
    flagList.push(cc);
  }
  fs.writeFileSync(path.join(DATA, 'countries.json'), JSON.stringify(out));
  fs.writeFileSync(path.join(DATA, 'decor.json'), JSON.stringify(decor));

  const names = { en: [], it: [] };
  const sortBy = (l) => (a, b) => a[0].localeCompare(b[0], l);
  for (const c of out) { names.en.push([c.names.en, c.region]); names.it.push([c.names.it, c.region]); }
  names.en.sort(sortBy('en')); names.it.sort(sortBy('it'));
  fs.writeFileSync(path.join(PUBLIC, 'names.json'), JSON.stringify(names));

  // 5) bandiere
  let flagBytes = 0;
  for (const cc of flagList) {
    let svg = (await get(SRC.flag(cc), `flags/${cc}.svg`)).toString('utf8');
    svg = svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '')
      // l'id della radice (flag-icons-xx) rivelerebbe il paese a chi guarda la rete: via
      .replace(/\sid="flag-icons-[a-z-]+"/, '').trim();
    fs.writeFileSync(path.join(DATA, 'flags', `${cc}.svg`), svg);
    flagBytes += svg.length;
  }
  const mapSize = fs.statSync(path.join(PUBLIC, 'map.json')).size;
  console.log(`paesi: ${out.length}, decorativi: ${decor.length}, map.json: ${(mapSize / 1024).toFixed(0)} KB, bandiere: ${(flagBytes / 1024).toFixed(0)} KB`);
  const missing = pool.filter((c) => !countryOut.find((x) => x.c === c));
  if (missing.length) console.log('senza forma sulla mappa:', missing.map((c) => c.cca2).join(' '));
})().catch((e) => { console.error(e); process.exit(1); });
