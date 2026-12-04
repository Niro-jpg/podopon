// BolognaPunk board3d: layout del percorso (matematica pura, nessuna dipendenza: testabile in Node).
// Il percorso e' una "tartaruga": righe dritte unite da curve a U (serpentina), poi una salita a spirale (San Luca).
// Coordinate: x verso est, z verso sud (verso la camera), y in alto. Le righe corrono lungo x.
export const SP = 3.0;          // passo tra i centri delle caselle
export const TILE = { w: 2.5, l: 2.2 }; // larghezza (trasversale) e lunghezza (lungo il percorso) della casella
export const RT = 5.2;          // raggio delle curve a U
export const RH = 5.6;          // raggio della spirale in salita
export const HILL_H = 6.4;      // quota dell'ultima casella
export const LM = 0.85;         // scala dei monumenti
const STEP = 0.1;

const smooth = (t) => t * t * (3 - 2 * t);

// n caselle, hillCount = quante (ultime) caselle salgono sulla collina, rows = righe della serpentina
export function buildPath(n, hillCount, rows) {
  n = Math.max(4, n | 0);
  const K = Math.max(3, Math.min(hillCount | 0, n - 3));
  const h0 = n - K;
  const s0 = h0 * SP;
  const rowLen = (s0 - (rows - 1) * Math.PI * RT) / rows;
  const poly = []; // {x,z,y,s,tx,tz,kind,row,cx,cz,sgn}
  let x = 0, z = 0, th = 0, s = 0;
  const push = (kind, row, cx, cz, sgn) => poly.push({ x, z, y: 0, s, tx: Math.cos(th), tz: Math.sin(th), kind, row, cx, cz, sgn });
  const rowsInfo = [];
  const line = (len, kind, row) => {
    const x0 = x, z0 = z; const n2 = Math.max(1, Math.round(len / STEP));
    push(kind, row, 0, 0, 0);
    for (let i = 1; i <= n2; i++) { const d = (len * i) / n2; x = x0 + Math.cos(th) * d; z = z0 + Math.sin(th) * d; s += len / n2; push(kind, row, 0, 0, 0); }
    return { x0, z0, x1: x, z1: z };
  };
  const arc = (r, sgn, ang, kind, row) => {
    const cx = x + sgn * r * -Math.sin(th), cz = z + sgn * r * Math.cos(th);
    const th0 = th, n2 = Math.max(2, Math.round((ang * r) / STEP));
    push(kind, row, cx, cz, sgn);
    for (let i = 1; i <= n2; i++) {
      th = th0 + sgn * (ang * i) / n2;
      x = cx - sgn * r * -Math.sin(th); z = cz - sgn * r * Math.cos(th);
      s += (ang * r) / n2; push(kind, row, cx, cz, sgn);
    }
  };
  for (let r = 0; r < rows; r++) {
    rowsInfo.push(line(rowLen, 'row', r));
    if (r < rows - 1) arc(RT, r % 2 === 0 ? 1 : -1, Math.PI, 'arc', r);
  }
  const hillSgn = Math.cos(th) >= 0 ? 1 : -1; // gira verso sud (+z), fuori dalla serpentina
  const hillAng = ((n - 1 - h0) * SP) / RH + 0.0;
  const hs = s; // inizio salita
  arc(RH, hillSgn, hillAng + 0.15, 'hill', rows - 1);
  // quota lungo la salita
  const hillLen = (n - 1 - h0) * SP;
  for (const p of poly) if (p.kind === 'hill') { const t = Math.min(1, (p.s - hs) / hillLen); p.y = HILL_H * (0.5 * t + 0.5 * smooth(t)); }
  const hillC = poly[poly.length - 1];
  const hill = { cx: hillC.cx, cz: hillC.cz, r: RH, sgn: hillSgn, H: HILL_H, s0: hs, len: hillLen };
  // specchio in z: la partenza e' in basso (vicino alla camera) e la collina sta in alto, dietro: non copre nulla
  for (const p of poly) { p.z = -p.z; p.tz = -p.tz; p.cz = -p.cz; }
  hill.cz = -hill.cz;
  for (const r of rowsInfo) { r.z0 = -r.z0; r.z1 = -r.z1; }

  function at(sv) {
    // interpolazione sulla polilinea (ricerca binaria)
    sv = Math.max(0, Math.min(poly[poly.length - 1].s, sv));
    let lo = 0, hi = poly.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (poly[m].s <= sv) lo = m; else hi = m; }
    const a = poly[lo], b = poly[hi], f = b.s > a.s ? (sv - a.s) / (b.s - a.s) : 0;
    let tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const q = { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f, s: sv, tx, tz, kind: a.kind, row: a.row, cx: a.cx, cz: a.cz, sgn: a.sgn };
    // normale "esterna": nord per le righe, radiale per le curve
    if (q.kind === 'row') { q.nx = 0; q.nz = -1; } else { const dx = q.x - q.cx, dz = q.z - q.cz, l = Math.hypot(dx, dz) || 1; q.nx = dx / l; q.nz = dz / l; }
    return q;
  }
  const pts = [];
  for (let i = 0; i < n; i++) { const p = at(i * SP); p.i = i; pts.push(p); }
  return { n, K, h0, rows, rowLen, poly, pts, at, hill, rowsInfo, total: poly[poly.length - 1].s };
}

// Piazza i monumenti accanto alle rispettive tratte. spaceZone: array (n) di id zona. skipZone: id (colle).
// Restituisce [{id, x, z, ry, s}] (origine locale del monumento, ry = rotazione perche' +z locale guardi la strada)
export function placeLandmarks(path, spaceZone, skipZone) {
  const ranges = []; let cur = null;
  spaceZone.forEach((id, i) => {
    if (!id) { cur = null; return; }
    if (!cur || cur.id !== id) { cur = { id, a: i, b: i }; ranges.push(cur); } else cur.b = i;
  });
  const out = [];
  const seen = new Set();
  for (const r of ranges) {
    if (r.id === skipZone || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ id: r.id, s: ((r.a + r.b) / 2) * SP, a: r.a, b: r.b });
  }
  const off = TILE.w / 2 + 0.75 + 1.4 * LM;
  const place = (o) => {
    let q = path.at(o.s);
    if (q.kind === 'row') {
      // evita le curve a U: tieni il monumento dentro la riga (8 = mezza larghezza + margine)
      const row = path.rowsInfo[q.row], dir = Math.sign(row.x1 - row.x0) || 1, len = Math.abs(row.x1 - row.x0);
      const along = (q.x - row.x0) * dir, lim = Math.min(3.9, len / 2);
      const hasPrev = q.row > 0, hasNext = q.row < path.rows - 1;
      const lo = hasPrev ? lim : 0, hi = len - (hasNext ? lim : 0);
      const c = Math.max(lo, Math.min(hi, along));
      q = { ...q, x: row.x0 + c * dir };
    }
    if (q.kind === 'arc') {
      // curve a U: il monumento sta oltre l'apice (est/ovest), mai davanti alla strada
      const east = q.cx > path.rowLen / 2 ? 1 : -1;
      q = { ...q, nx: east, nz: 0 };
      o.x = q.cx + east * (RT + off); o.z = q.z; o.ry = Math.atan2(-east, 0); o.kind = 'arc'; o.nx = east; o.nz = 0; o.px = q.x; o.pz = q.z; return;
    }
    o.x = q.x + q.nx * off; o.z = q.z + q.nz * off; o.ry = Math.atan2(-q.nx, -q.nz); o.kind = q.kind; o.nx = q.nx; o.nz = q.nz; o.px = q.x; o.pz = q.z;
  };
  out.forEach(place);
  // separazione: sposta lungo il percorso i monumenti troppo vicini
  for (let it = 0; it < 30; it++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const A = out[i], B = out[j];
      if (Math.hypot(A.x - B.x, A.z - B.z) < 7.3) {
        const lo = Math.max(0, i === 0 ? 0 : 0), d = 0.5;
        if (A.s > B.s) { A.s += d; B.s -= d; } else { A.s -= d; B.s += d; }
        A.s = Math.max(lo, A.s); B.s = Math.max(lo, B.s); moved = true;
      }
    }
    out.forEach(place);
    if (!moved) break;
  }
  return out;
}

// scelta del numero di righe in base al rapporto d'aspetto dell'area (w/h)
export function chooseRows(n, hillCount, aspect) {
  let best = null;
  for (let r = 2; r <= 6; r++) {
    const K = Math.max(3, Math.min(hillCount | 0, n - 3));
    const rowLen = ((n - K) * SP - (r - 1) * Math.PI * RT) / r;
    if (rowLen < 2.6 * SP) continue;
    const p = buildPath(n, hillCount, r);
    const b = bounds(p);
    const W = b.x1 - b.x0 + 12, D = b.z1 - b.z0 + 12;
    const tilt = aspect < 0.85 ? 1.0 : 0.78;
    const hs = D * Math.sin(tilt) + 9 * Math.cos(tilt);
    const scale = Math.min(aspect * 1000 / W, 1000 / hs);
    if (!best || scale > best.scale) best = { rows: r, scale };
  }
  return best ? best.rows : 3;
}

export function bounds(path) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of path.poly) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const h = path.hill; x0 = Math.min(x0, h.cx - h.r - 2); x1 = Math.max(x1, h.cx + h.r + 2); z0 = Math.min(z0, h.cz - h.r - 2); z1 = Math.max(z1, h.cz + h.r + 2);
  // monumenti a nord delle righe
  z0 -= 9;
  return { x0, x1, z0, z1 };
}
