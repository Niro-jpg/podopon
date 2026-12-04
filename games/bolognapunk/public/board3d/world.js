// BolognaPunk board3d: costruzione della scena statica (isola, percorso, caselle, monumenti, collina, cancelli, podio).
// Restituisce un oggetto "world" con gruppo three, posizioni delle caselle, ancore per le etichette DOM e ostacoli
// (usati per scegliere dove atterra il dado).
import * as THREE from '/vendor/three/three.module.min.js';
import { Builder } from './geo.js';
import { landmarkFor, tree, lamp } from './landmarks.js';
import { PAL, hash } from './ui.js';
import { SP, TILE, LM, RH, buildPath, placeLandmarks } from './layout.js';
import { styleFor, buildGate, buildPodium, PODIUM, buildHillTop, buildHillSupport } from './props.js';

export const TOPY = 0.46; // quota della superficie della casella sopra la base
const OZ = -0.98;
const TINTS = ['#3b2f6e', '#2f4a73', '#2f6a62', '#5b3b73', '#73503b', '#3d5f3d', '#733b52', '#5b5b2f'];
function zoneTint(id, idx) {
  const t = String(id).toLowerCase();
  if (/colli|luca/.test(t)) return '#2f6b4f';
  if (/casalecchio|reno|navile/.test(t)) return '#2f5a8a';
  if (/stazione/.test(t)) return '#3a4a6a';
  if (/piazza|quadrilatero/.test(t)) return '#6b4a4a';
  return TINTS[idx % TINTS.length];
}

export function buildWorld(data, rows, mats, beamMat) {
  const { n, hillCount, hillZone, spaceZone, kinds, zones } = data;
  const path = buildPath(n, hillCount, rows);
  const group = new THREE.Group();
  const geos = [];
  const mesh = (b, mat, parent) => { if (b.empty) return null; const g = b.geometry(); geos.push(g); const m = new THREE.Mesh(g, mat); (parent || group).add(m); return m; };
  const zoneIndex = {}; zones.forEach((z, i) => { zoneIndex[z.id] = i; });

  // ---- frames delle caselle
  const frames = path.pts.map((p) => {
    const fx = -p.nx, fz = -p.nz;
    return { p, pos: new THREE.Vector3(p.x, p.y + TOPY, p.z), ry: Math.atan2(fx, fz), ryPath: Math.atan2(-p.tz, p.tx), nx: p.nx, nz: p.nz, tx: p.tx, tz: p.tz };
  });

  // ---- statico: strada, caselle
  const sb = new Builder(11), sn = new Builder(12);
  frames.forEach((f, i) => {
    const sp = data.spaces[i] || {};
    const zid = spaceZone[i];
    const tint = zoneTint(zid || 'x', zoneIndex[zid] || 0);
    if (f.p.kind !== 'hill') sb.box(f.p.x, 0, f.p.z, SP + 0.2, 0.08, TILE.w + 0.8, tint, { ry: f.ry, j: 0.02 });
    const kind = sp.kind || 'normal';
    f.kind = kind;
    f.style = (kind === 'normal') ? null : styleFor(kind, kinds[kind]);
    const alt = i % 2 === 0;
    const plate = kind === 'normal' ? (alt ? '#d9d0fb' : '#b4a8ee') : f.style.color;
    sb.box(f.p.x, f.p.y, f.p.z, TILE.l, 0.34, TILE.w, kind === 'normal' ? '#4a3d86' : '#2d2357', { ry: f.ry, j: 0 });
    sb.box(f.p.x, f.p.y + 0.34, f.p.z, TILE.l - 0.22, 0.12, TILE.w - 0.22, plate, { ry: f.ry, j: kind === 'normal' ? 0 : 0.03 });
    if (kind !== 'normal' && f.style.key !== 'start' && f.style.key !== 'finish') sn.box(f.p.x, f.p.y + 0.46, f.p.z, TILE.l - 0.7, 0.02, TILE.w - 0.7, '#ffffff', { ry: f.ry, j: 0 });
  });
  const hillPts = path.pts.filter((p) => p.kind === 'hill');
  buildHillSupport(sb, sn, hillPts, path.hill);
  buildHillTop(sb, sn, path.hill);

  // ---- monumenti
  const placed = placeLandmarks(path, spaceZone, hillZone);
  const landmarks = [];
  for (const o of placed) {
    const def = zones.find((z) => z.id === o.id); if (!def) continue;
    const b = new Builder(hash(o.id)), nn = new Builder(hash(o.id) ^ 0x5bd1);
    const tint = zoneTint(o.id, zoneIndex[o.id] || 0);
    b.box(0, -0.08, -1.3, 8.7, 0.1, 6.5, tint, { j: 0.02 });
    const extra = { movers: [], sign: null };
    const labelY = landmarkFor(def)(b, nn, { h: 1, id: o.id, seed: hash(o.id), z: def, extra }) || 4;
    const g = new THREE.Group();
    mesh(b, mats.lit, g); mesh(nn, mats.neon, g);
    const movers = extra.movers.map((m) => {
      const mg = new THREE.Group(); const me = m.b.mesh(m.lit ? mats.lit : mats.neon); geos.push(me.geometry); mg.add(me);
      if (m.beam) me.material = beamMat;
      mg.position.set(m.x || 0, m.y || 0, m.z || 0); g.add(mg); return { ...m, g: mg };
    });
    g.position.set(o.x, 0, o.z); g.rotation.y = o.ry; g.scale.setScalar(LM);
    group.add(g);
    const c = new THREE.Vector3(-0.4 * LM, 0, -1.4 * LM).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.ry).add(new THREE.Vector3(o.x, 0, o.z));
    landmarks.push({ id: o.id, def, group: g, movers, anchor: new THREE.Vector3(o.x, Math.min(labelY, 6.4) * LM + 0.4, o.z).add(new THREE.Vector3(0, 0, -1.2 * LM).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.ry)), center: c, sign: extra.sign, ry: o.ry, org: new THREE.Vector3(o.x, 0, o.z) });
  }

  // ---- prop delle caselle speciali + cancelli
  const props = {};
  const iconLabels = [], numLabels = [], banners = [];
  frames.forEach((f, i) => {
    const st = f.style;
    if (st && st.prop) {
      const pb = new Builder(500 + i), pn = new Builder(900 + i);
      const res = st.prop(pb, pn) || {};
      const pg = new THREE.Group(); pg.position.copy(f.pos); pg.rotation.y = res.pathFrame ? f.ryPath : f.ry;
      const inner = new THREE.Group(); pg.add(inner);
      if (res.anim) inner.position.z = OZ;
      const off = res.anim ? -OZ : 0;
      const l = mesh(pb, mats.lit, inner), ne = mesh(pn, mats.neon, inner);
      if (l) l.position.z = off; if (ne) ne.position.z = off;
      const movers = (res.movers || []).map((m) => { const me = m.b.mesh(m.lit ? mats.lit : mats.neon); geos.push(me.geometry); pg.add(me); return { ...m, mesh: me }; });
      group.add(pg);
      props[i] = { group: pg, inner, anim: res.anim || null, movers, baseY: 0, i };
      const ax = res.pathFrame ? f.pos.x : f.pos.x + f.nx * 0.98, az = res.pathFrame ? f.pos.z : f.pos.z + f.nz * 0.98;
      iconLabels.push({ i, style: st, anchor: new THREE.Vector3(ax, f.pos.y + (res.pathFrame ? 1.2 : 2.9), az) });
    }
    if (i > 0 && i % 5 === 0 && i < n - 1) numLabels.push({ i, anchor: new THREE.Vector3(f.pos.x - f.nx * 0.45, f.pos.y + 0.75, f.pos.z - f.nz * 0.45) });
  });
  for (const [idx, finish] of [[0, false], [n - 1, true]]) {
    const f = frames[idx];
    const b = new Builder(70 + idx), nn = new Builder(71 + idx);
    const style = f.style || styleFor(finish ? 'finish' : 'start');
    buildGate(b, nn, style.color, finish);
    const g = new THREE.Group(); g.position.copy(f.pos); g.rotation.y = f.ryPath;
    mesh(b, mats.lit, g); mesh(nn, mats.neon, g); group.add(g);
    banners.push({ i: idx, finish, color: style.color, anchor: new THREE.Vector3(f.pos.x, f.pos.y + 5.0, f.pos.z) });
  }

  // ---- podio vicino al santuario
  const h = path.hill, pf = frames[n - 1].p;
  const phi = Math.PI / 2 + 0.3; // podio sul lato rivolto alla camera, davanti al santuario
  const pCenter = new THREE.Vector3(h.cx + Math.cos(phi) * 2.2, h.H, h.cz + Math.sin(phi) * 2.2);
  const pRy = Math.atan2(Math.cos(phi), Math.sin(phi));
  {
    const b = new Builder(81), nn = new Builder(82); buildPodium(b, nn);
    const g = new THREE.Group(); g.position.copy(pCenter); g.rotation.y = pRy; mesh(b, mats.lit, g); mesh(nn, mats.neon, g); group.add(g);
  }
  const podium = PODIUM.map((p) => ({ place: p.place, h: p.h, pos: new THREE.Vector3(p.dx, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), pRy).add(pCenter).setY(h.H + p.h), ry: pRy }));

  // ---- isola
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  const grow = (x, z, r) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); };
  for (const p of path.poly) grow(p.x, p.z, 3.4);
  for (const l of landmarks) grow(l.center.x, l.center.z, 5);
  grow(h.cx, h.cz, RH + 2.8);
  const pad = 2.2; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  const slab = { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
  sb.box(slab.cx, -1.9, slab.cz, slab.w, 1.9, slab.d, '#241c4a', { j: 0 });
  sb.box(slab.cx, -2.3, slab.cz, slab.w - 1.2, 0.5, slab.d - 1.2, '#1d1640', { j: 0 });
  sb.box(slab.cx, -0.1, slab.cz, slab.w + 0.4, 0.14, slab.d + 0.4, '#3d3170', { j: 0 });
  sb.box(slab.cx, -0.04, slab.cz, slab.w - 0.6, 0.06, slab.d - 0.6, '#2b2154', { j: 0 });
  for (const [x, z, w, d] of [[slab.cx, z0, slab.w, 0.1], [slab.cx, z1, slab.w, 0.1], [x0, slab.cz, 0.1, slab.d], [x1, slab.cz, 0.1, slab.d]]) sn.box(x, -0.8, z, w + (w < 1 ? 0 : 0), 0.1, d, '#5ad1ff', { j: 0 });
  // scacchiera tenue sul suolo
  const CS = 8; let ci = 0;
  for (let x = x0 + 1; x < x1 - 1; x += CS) { for (let z = z0 + 1; z < z1 - 1; z += CS) { if ((ci++) % 2) sb.box(Math.min(x + CS / 2, x1 - 1.2) - 0, 0.0, Math.min(z + CS / 2, z1 - 1.2), Math.min(CS, x1 - 1 - x), 0.03, Math.min(CS, z1 - 1 - z), '#30275f', { j: 0 }); } ci++; }
  // rocce sotto l'isola
  const rb = new Builder(5);
  rb.cone(slab.cx, -8.2, slab.cz, slab.w * 0.5, 5.4, slab.d * 0.5, '#3d3170', { seg: 4, ry: Math.PI / 4, rx: Math.PI });
  rb.cone(slab.cx + slab.w * 0.2, -7, slab.cz - slab.d * 0.1, slab.w * 0.2, 3.4, slab.d * 0.2, '#4a3d86', { seg: 4, rx: Math.PI });
  rb.cone(slab.cx - slab.w * 0.24, -6.6, slab.cz + slab.d * 0.12, slab.w * 0.16, 3, slab.d * 0.16, '#2d2357', { seg: 4, rx: Math.PI });
  mesh(rb, mats.lit);

  // ---- ostacoli per il dado + decorazioni
  const roadPts = [];
  for (let i = 0; i < path.poly.length; i += 12) roadPts.push(path.poly[i]);
  const obstacles = [];
  const rnd = (() => { let s = 4242; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; })();
  const nearRoad = (x, z) => { let m = 1e9; for (const p of roadPts) { const d = Math.hypot(p.x - x, p.z - z); if (d < m) m = d; } return m; };
  const nearLm = (x, z) => { let m = 1e9; for (const l of landmarks) { const d = Math.hypot(l.center.x - x, l.center.z - z); if (d < m) m = d; } return m; };
  const db = new Builder(31), dn = new Builder(32);
  // lampioni lungo il lato interno
  frames.forEach((f, i) => {
    if (i % 3 !== 1 || f.p.kind === 'hill') return;
    const x = f.pos.x - f.nx * 2.0, z = f.pos.z - f.nz * 2.0;
    lamp(db, dn, x, z, [PAL.pink, PAL.cyan, PAL.yellow, PAL.mint][(i >> 1) % 4], 1.9);
    obstacles.push({ x, z, r: 0.7 });
  });
  // alberi nei vuoti
  for (let k = 0; k < 120 && obstacles.length < 60; k++) {
    const x = x0 + 2 + rnd() * (slab.w - 4), z = z0 + 2 + rnd() * (slab.d - 4);
    if (nearRoad(x, z) < 3.9 || nearLm(x, z) < 5.9) continue;
    if (Math.hypot(x - h.cx, z - h.cz) < RH + 3.5) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue;
    db.box(x, 0, z, 0.3, 1.0, 0.3, '#8a5a3a', { j: 0 }); db.cone(x, 0.8, z, 1.7, 2.2, 1.7, k % 3 ? '#3f8a5a' : '#2f6b4f', { seg: 5 });
    obstacles.push({ x, z, r: 1.1 });
  }
  mesh(db, mats.lit); mesh(dn, mats.neon);
  mesh(sb, mats.lit); mesh(sn, mats.neon);

  // ---- bersagli per il tocco
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1); geos.push(boxGeo);
  const hits = [];
  frames.forEach((f, i) => {
    const m = new THREE.Mesh(boxGeo, hitMat); m.scale.set(TILE.l + 0.4, 1.2, TILE.w + 0.3);
    m.position.set(f.p.x, f.p.y + 0.4, f.p.z); m.rotation.y = f.ry; m.userData = { kind: 'space', id: i };
    group.add(m); hits.push(m);
  });

  return {
    group, path, frames, props, landmarks, slab, podium, hill: h, hillPts, obstacles, roadPts, hits, iconLabels, numLabels, banners, hitMat,
    hillTop: new THREE.Vector3(h.cx, h.H, h.cz),
    dispose() { for (const g of geos) g.dispose(); hitMat.dispose(); },
  };
}
