// BolognaPunk 2027: tabellone 3D low-poly "pixel art" per il gioco dell'oca (three.js r170, nessun addon).
// Render a bassa risoluzione ingrandito con image-rendering:pixelated; nomi, numeri e icone sono DOM nitido proiettato da ancore 3D.
//
//   createBoard(containerEl, { track, spaceKinds, zones, lang, reducedMotion, onPick, force2d, me, colors })
//     -> { setState(view), rollDie({value|values, by, sides}) -> Promise, playStep(step) -> Promise,
//          focus({racer}|{space}|'leader'|'all'), follow(racerId|null), setHighlights({spaces,racers}), setLang(l),
//          pointOf({racer}|{space}), fit(), resize(), dispose(), usingWebGL }
//   onPick({ kind:'space', id:i, space:i }) | ({ kind:'racer', id, racer:id })
//   view = { racers:[{id, owner, name:{it,en}?, type, tags?, space, place?, status?:{stuck,skip,shield,boost}, color?}],
//            you, seatColors?, tokens?:[{kind, space, owner?}] }
import * as THREE from '/vendor/three/three.module.min.js';
import { makeMats, disposeGeoCache, Builder } from './board3d/geo.js';
import { buildRacer } from './board3d/landmarks.js';
import { buildToken } from './board3d/props.js';
import { buildWorld, TOPY } from './board3d/world.js';
import { chooseRows, TILE, SP } from './board3d/layout.js';
import { buildDieGeometry, makeThrow, topFace, mulberry32 } from './board3d/die.js';
import * as UI from './board3d/ui.js';
import { createFallback } from './board3d/fallback2d.js';
import { mockData } from './board3d/mock.js';

export { mockData };
const FPS = 30;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

// normalizza i dati (accetta {spaces}|array, array|{kinds}, array|{zones}); se mancano usa il finto
export function normalizeData(opts) {
  const arr = (v, key) => (Array.isArray(v) ? v : (v && Array.isArray(v[key]) ? v[key] : null));
  let spaces = arr(opts.track, 'spaces'), kindsArr = arr(opts.spaceKinds, 'kinds') || arr(opts.spaceKinds, 'spaces'), zones = arr(opts.zones, 'zones');
  if (!spaces || spaces.length < 4) { const m = mockData(); spaces = m.track.spaces; kindsArr = kindsArr || m.spaceKinds; zones = zones || m.zones; }
  zones = (zones || []).filter((z) => z && z.id);
  const kinds = {}; for (const k of kindsArr || []) if (k && k.id) kinds[k.id] = k;
  const n = spaces.length;
  const spaceZone = spaces.map((s, i) => {
    if (s && s.zone) return s.zone;
    const z = zones.find((q) => Number.isFinite(q.from) && Number.isFinite(q.to) && i >= q.from && i <= q.to);
    return z ? z.id : null;
  });
  const sane = spaces.map((s, i) => ({ i: s && s.i != null ? s.i : i, kind: (s && s.kind) || 'normal', zone: spaceZone[i], name: s && s.name }));
  sane[0].kind = sane[0].kind === 'normal' ? 'start' : sane[0].kind;
  sane[n - 1].kind = sane[n - 1].kind === 'normal' ? 'finish' : sane[n - 1].kind;
  // collina: zona di San Luca (o l'ultima)
  const last = spaceZone[n - 1];
  const hz = zones.find((z) => /sanluca|luca|santuar|sanctuar/i.test(z.id + ' ' + (z.landmark || ''))) || zones.find((z) => z.id === last);
  let hillCount = 7;
  if (hz && Number.isFinite(hz.from) && Number.isFinite(hz.to)) hillCount = hz.to - hz.from + 1;
  else if (last) { let c = 0; for (let i = n - 1; i >= 0 && spaceZone[i] === last; i--) c++; hillCount = c; }
  hillCount = Math.max(7, Math.min(10, hillCount));
  const hillZone = hz && /sanluca|luca|santuar|sanctuar/i.test(hz.id + ' ' + (hz.landmark || '')) ? hz.id : null;
  return { spaces: sane, kinds, zones, n, spaceZone, hillCount, hillZone };
}

export function createBoard(container, opts = {}) {
  UI.injectCSS();
  if (opts.force2d || !webglAvailable()) return createFallback(container, opts, normalizeData(opts));
  const before = new Set(container.children);
  try { return createGL(container, opts); } catch (err) {
    for (const c of [...container.children]) if (!before.has(c)) c.remove();
    console.warn('board3d: WebGL non disponibile, uso il ripiego 2D', err);
    return createFallback(container, opts, normalizeData(opts));
  }
}

const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const smooth01 = (k) => k * k * (3 - 2 * k);
const Y = new THREE.Vector3(0, 1, 0);

function createGL(container, opts) {
  const reduced = !!opts.reducedMotion;
  let lang = opts.lang || 'en';
  const onPick = typeof opts.onPick === 'function' ? opts.onPick : () => {};
  const wrap = mk('div', 'bb-wrap');
  const canvas = document.createElement('canvas');
  const ov = mk('div', 'bb-ov');
  wrap.append(canvas, ov);
  container.appendChild(wrap);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
    if (!renderer.getContext()) throw new Error('no webgl');
  } catch (e) { wrap.remove(); throw e; }
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 5, 400);
  scene.add(new THREE.AmbientLight(0x9a8ee6, 2.1));
  const sun = new THREE.DirectionalLight(0xffe0c8, 2.6);
  sun.position.set(-30, 50, 36);
  scene.add(sun);
  const mats = makeMats();
  const disposables = [mats.lit, mats.neon];
  const track = (o) => { disposables.push(o); return o; };
  const beamMat = track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));

  const D = normalizeData(opts);
  const N = D.n;
  let world = null, rowsNow = 0;
  let view = {}, you = opts.me != null ? opts.me : null;
  let W = 1, H = 1, px = 2, aspect = 1;
  let dirty = true, stateSeq = 0, userSeq = 0;

  // ------------------------------------------------------------ etichette DOM
  let labels = { zones: [], nums: [], icons: [], banners: [] };
  const spaceKindName = (k) => UI.loc((D.kinds[k] || {}).name, lang, k);
  function clearLabels() { for (const g of Object.values(labels)) for (const l of g) l.el.remove(); labels = { zones: [], nums: [], icons: [], banners: [] }; }
  function buildLabels() {
    clearLabels();
    for (const l of world.landmarks) {
      const el = mk('div', 'bb-l'); const nm = mk('div', 'bb-zn'); el.appendChild(nm); ov.appendChild(el);
      labels.zones.push({ el, nm, anchor: l.anchor, def: l.def, w: 0, h: 0 });
    }
    for (const l of world.numLabels) { const el = mk('div', 'bb-l'); const c = mk('div', 'bb-sn'); c.textContent = String(D.spaces[l.i].i); el.appendChild(c); ov.appendChild(el); labels.nums.push({ el, anchor: l.anchor }); }
    for (const l of world.iconLabels) {
      const el = mk('div', 'bb-l'); const c = mk('div', 'bb-ic'); c.style.setProperty('--c', l.style.color); c.innerHTML = UI.glyphSvg(l.style.glyph, l.style.color, 18); el.appendChild(c); ov.appendChild(el);
      labels.icons.push({ el, anchor: l.anchor, i: l.i });
    }
    for (const l of world.banners) { const el = mk('div', 'bb-l'); const c = mk('div', 'bb-bn'); c.style.setProperty('--c', l.color); el.appendChild(c); ov.appendChild(el); labels.banners.push({ el, c, anchor: l.anchor, finish: l.finish }); }
    updateLabelText();
  }
  function updateLabelText() {
    for (const l of labels.zones) l.nm.textContent = UI.zoneName(l.def, lang);
    for (const l of labels.banners) l.c.textContent = lang === 'it' ? (l.finish ? 'ARRIVO' : 'VIA!') : (l.finish ? 'FINISH' : 'START');
    measureLabels();
  }
  function measureLabels() { for (const l of labels.zones) { l.w = l.nm.offsetWidth; l.h = l.nm.offsetHeight; } dirty = true; }

  // ------------------------------------------------------------ mondo
  const hitTargets = [];
  const landmarkMovers = [];
  function rebuildHits() { hitTargets.length = 0; if (world) hitTargets.push(...world.hits); for (const r of racers.values()) hitTargets.push(r.hit); }
  function buildAll(rows) {
    if (world) { scene.remove(world.group); world.dispose(); }
    rowsNow = rows;
    world = buildWorld(D, rows, mats, beamMat);
    scene.add(world.group);
    landmarkMovers.length = 0;
    for (const l of world.landmarks) for (const m of l.movers) landmarkMovers.push(m);
    buildLabels();
    rebuildHits();
    for (const r of racers.values()) r.placed = false;
    layoutRacers(true); layoutTokens(true);
  }

  // ------------------------------------------------------------ corridori
  const racers = new Map();
  const geoCache = new Map();
  const ringGeo = track(new THREE.RingGeometry(0.55, 0.8, 10).rotateX(-Math.PI / 2));
  const arrowGeo = track(new THREE.ConeGeometry(0.3, 0.62, 4).rotateX(Math.PI));
  const bubbleGeo = track(new THREE.IcosahedronGeometry(1, 0));
  const arrowMat = track(new THREE.MeshBasicMaterial({ color: 0xffd43b }));
  const bubbleMat = track(new THREE.MeshBasicMaterial({ color: 0x5ad1ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
  const PBASE = 1.2; // scala base dei corridori
  const HATC = ['#1b1438', '#fff4d6', '#4a3d86', '#7a4a3a', '#e0182d', '#2f5f9f'];
  const SKIN = ['#f5d0a8', '#e0a97c', '#b9794e', '#8a5a3a'];
  const PROPC = ['#ff8a3d', '#63e6a5', '#c9a0ff', '#5ad1ff'];
  function racerLook(r) {
    const h = UI.hash(String(r.type) + (Array.isArray(r.tags) ? r.tags.join(',') : ''));
    return { hat: h % 6, hatCol: HATC[(h >> 4) % HATC.length], skin: SKIN[(h >> 8) % SKIN.length], prop: (h >> 11) % 4, propCol: PROPC[(h >> 14) % PROPC.length] };
  }
  function racerGeo(color, look) {
    const key = [color, look.hat, look.hatCol, look.skin, look.prop, look.propCol].join('|');
    let g = geoCache.get(key);
    if (!g) {
      const b = new Builder(3), n = new Builder(4);
      buildRacer(b, n, color, look);
      g = { lit: track(b.geometry()), neon: n.empty ? null : track(n.geometry()) };
      geoCache.set(key, g);
    }
    return g;
  }
  const nameOf = (r) => UI.loc(r.name, lang, String(r.type != null ? r.type : r.id));
  function createRacer(d) {
    const color = UI.ownerColor(view, d.owner, opts, d.color);
    const look = racerLook(d);
    const g = racerGeo(color, look);
    const root = new THREE.Group(), body = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    body.add(new THREE.Mesh(g.lit, mat)); if (g.neon) body.add(new THREE.Mesh(g.neon, mats.neon));
    root.add(body);
    const ringMat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.05; root.add(ring);
    const arrow = new THREE.Mesh(arrowGeo, arrowMat); arrow.visible = false; root.add(arrow);
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat); bubble.visible = false; bubble.position.y = 0.9; root.add(bubble);
    const hit = new THREE.Mesh(boxGeo, hitMat); hit.scale.set(1.5, 2.6, 1.5); hit.position.y = 1.0; hit.userData = { kind: 'racer', id: d.id }; root.add(hit);
    scene.add(root);
    const chip = mk('div', 'bb-l'); const rc = mk('div', 'bb-rc'); const nm = mk('div', 'nm'); const st = mk('div', 'st');
    rc.append(st, nm); chip.appendChild(rc); ov.appendChild(chip);
    const R = { id: d.id, owner: d.owner, type: d.type, d, color, look, root, body, mat, ringMat, ring, arrow, bubble, hit, chip, rc, nm, st, stKey: '',
      space: d.space | 0, prevSpace: null, place: null, status: {}, home: new THREE.Vector3(), pos: new THREE.Vector3(), override: null, sc: 1, scaleSlot: 1, face: 0, faceT: 0,
      lift: 0, flash: 0, flashCol: 0xffffff, hl: false, dead: false, placed: false, jump: 0, ph: Math.random() * 6 };
    racers.set(d.id, R);
    return R;
  }
  function killRacer(R) { R.dead = true; scene.remove(R.root); R.chip.remove(); R.mat.dispose(); R.ringMat.dispose(); racers.delete(R.id); }
  function getRacer(ref) {
    if (ref == null) return null;
    if (typeof ref === 'object') ref = ref.id != null ? ref.id : ref.racer;
    if (racers.has(ref)) return racers.get(ref);
    for (const r of racers.values()) if (String(r.id) === String(ref)) return r;
    return null;
  }
  const rackOf = (by) => { const r = getRacer(by); if (r) return r; for (const q of racers.values()) if (String(q.owner) === String(by)) return q; return null; };

  // posizioni: centro casella + scostamento locale (x lungo il percorso, z verso l'interno)
  const loc2w = (f, lx, lz, out) => out.set(f.pos.x + Math.cos(f.ry) * lx + Math.sin(f.ry) * lz, f.pos.y, f.pos.z - Math.sin(f.ry) * lx + Math.cos(f.ry) * lz);
  const SLOTS = {
    1: [[0, 0.2]], 2: [[-0.5, 0.2], [0.5, 0.2]], 3: [[-0.55, -0.1], [0.55, -0.1], [0, 0.72]], 4: [[-0.5, -0.1], [0.5, -0.1], [-0.5, 0.75], [0.5, 0.75]],
    5: [[-0.65, -0.2], [0, -0.2], [0.65, -0.2], [-0.35, 0.72], [0.35, 0.72]], 6: [[-0.65, -0.2], [0, -0.2], [0.65, -0.2], [-0.65, 0.72], [0, 0.72], [0.65, 0.72]],
  };
  const SLOTSC = { 1: 1, 2: 0.9, 3: 0.78, 4: 0.74, 5: 0.64, 6: 0.62 };
  const tileCenter = (i, out) => { const f = world.frames[clamp(i | 0, 0, N - 1)]; return out.set(f.pos.x - f.nx * 0.1, f.pos.y, f.pos.z - f.nz * 0.1); };
  function layoutRacers(snap) {
    if (!world) return;
    const by = {};
    for (const R of racers.values()) {
      if (R.place >= 1 && R.place <= 3) {
        const p = world.podium[R.place - 1]; R.home.copy(p.pos); R.scaleSlot = 0.9; R.faceT = p.ry; continue;
      }
      const s = clamp(R.space | 0, 0, N - 1); (by[s] = by[s] || []).push(R);
    }
    for (const s of Object.keys(by)) {
      const arr = by[s].sort((a, b) => (Number(a.owner) - Number(b.owner)) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
      const cnt = Math.min(6, arr.length), f = world.frames[s];
      arr.forEach((R, k) => {
        const slot = SLOTS[Math.min(6, arr.length)][Math.min(k, 5)]; loc2w(f, slot[0], slot[1], R.home); R.scaleSlot = SLOTSC[cnt];
        if (k >= 6) R.home.y += 0.6 * (k - 5);
        // guarda lungo il percorso (verso la casella successiva)
        const nx = Math.min(N - 1, +s + 1), g = world.frames[nx];
        R.faceT = Math.atan2(g.pos.x - f.pos.x || f.tx, g.pos.z - f.pos.z || f.tz);
      });
    }
    for (const R of racers.values()) { if (snap || !R.placed) { R.pos.copy(R.home); R.face = R.faceT; R.placed = true; } }
    dirty = true; wake();
  }

  // ------------------------------------------------------------ segnalini generici
  const tokens = new Map();
  function layoutTokens(snap) {
    if (!world) return;
    for (const t of tokens.values()) {
      const f = world.frames[clamp(t.space | 0, 0, N - 1)];
      loc2w(f, 0.8, -0.65, t.home);
      if (snap || !t.placed) { t.pos.copy(t.home); t.placed = true; }
    }
  }
  function syncTokens(list) {
    const seen = new Set();
    for (const d of list) {
      const key = d.kind + ':' + (d.owner != null ? d.owner : '');
      seen.add(key);
      let t = tokens.get(key);
      if (!t) {
        const { b, n } = buildToken(String(d.kind)); const g = new THREE.Group();
        const lm = b.mesh(mats.lit); const nm = n.empty ? null : n.mesh(mats.neon); g.add(lm); if (nm) g.add(nm);
        g.scale.setScalar(1.2); scene.add(g);
        t = { key, kind: d.kind, g, geos: [lm.geometry, nm && nm.geometry], space: d.space, home: new THREE.Vector3(), pos: new THREE.Vector3(), override: null, placed: false };
        tokens.set(key, t);
      }
      t.space = d.space | 0;
    }
    for (const [k, t] of [...tokens]) if (!seen.has(k)) { scene.remove(t.g); for (const g of t.geos) g && g.dispose(); tokens.delete(k); }
    layoutTokens(false);
  }

  // ------------------------------------------------------------ camera
  const cs = { az: 0.3, tilt: 0.8, zoom: 1, tx: 0, ty: 0.5, tz: 0 };
  let baseHalf = 30;
  let swayOn = false, swayAz = 0; // nessuna rotazione: angolo fisso
  const DEF = { az: 0.3, tilt: 0.8 };
  const shake = { amp: 0, ox: 0, oy: 0 };
  let userLock = false, followId = null, focusId = null, trackTarget = null;
  function applyCam() {
    const az = cs.az + swayAz, ce = Math.cos(cs.tilt);
    const rx = Math.cos(az), rz = -Math.sin(az);
    const sx = shake.ox * rx, sz = shake.ox * rz;
    cam.position.set(cs.tx + sx + Math.sin(az) * ce * 150, cs.ty + shake.oy + Math.sin(cs.tilt) * 150, cs.tz + sz + Math.cos(az) * ce * 150);
    cam.lookAt(cs.tx + sx, cs.ty + shake.oy, cs.tz + sz);
    const hh = baseHalf / cs.zoom, hw = hh * aspect;
    cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.near = 5; cam.far = 400;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  }
  const tmpV = new THREE.Vector3();
  function computeFit() {
    const sv = { ...cs }, sw = swayAz, sh = { ...shake };
    const s = world.slab;
    Object.assign(cs, { az: DEF.az, tilt: DEF.tilt, tx: s.cx, ty: 0.5, tz: s.cz, zoom: 1 });
    swayAz = 0; shake.ox = shake.oy = 0; baseHalf = 30; applyCam();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const x of [s.x0, s.x1]) for (const z of [s.z0, s.z1]) for (const y of [-2.4, world.hill.H + 4.2]) {
      tmpV.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
      x0 = Math.min(x0, tmpV.x); x1 = Math.max(x1, tmpV.x); y0 = Math.min(y0, tmpV.y); y1 = Math.max(y1, tmpV.y);
    }
    const half = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / aspect) * 1.05;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const t = new THREE.Vector3(s.cx, 0.5, s.cz).addScaledVector(right, cx).addScaledVector(up, cy);
    Object.assign(cs, sv); swayAz = sw; Object.assign(shake, sh);
    return { half, tx: t.x, ty: t.y, tz: t.z };
  }
  let defCam = { half: 30, tx: 0, ty: 0.5, tz: 0 };
  function refit(resetView) {
    defCam = computeFit(); baseHalf = defCam.half;
    if (resetView) Object.assign(cs, { az: DEF.az, tilt: DEF.tilt, zoom: 1, tx: defCam.tx, ty: defCam.ty, tz: defCam.tz });
    applyCam(); dirty = true;
  }
  let camAnim = null;
  function camTo(to, dur = 0.5) {
    const from = { ...cs };
    const full = { az: cs.az, tilt: cs.tilt, zoom: cs.zoom, tx: cs.tx, ty: cs.ty, tz: cs.tz, ...to };
    if (reduced) { Object.assign(cs, full); dirty = true; wake(); return; }
    let d = full.az - from.az; d = Math.atan2(Math.sin(d), Math.cos(d));
    camAnim = { t: 0, dur, from, to: full, d };
    wake();
  }
  function fit() {
    swayOn = false; userLock = false; followId = null; focusId = null; trackTarget = null;
    const a = computeFit(); defCam = a; baseHalf = a.half;
    camTo({ az: DEF.az, tilt: DEF.tilt, zoom: 1, tx: a.tx, ty: a.ty, tz: a.tz }, 0.45);
  }
  function stepCamAnim(dt) {
    if (!camAnim) return;
    camAnim.t += dt; const k = easeOut(Math.min(1, camAnim.t / camAnim.dur)), f = camAnim.from, t = camAnim.to;
    cs.az = f.az + camAnim.d * k; for (const key of ['tilt', 'zoom', 'tx', 'ty', 'tz']) cs[key] = f[key] + (t[key] - f[key]) * k;
    if (camAnim.t >= camAnim.dur) camAnim = null;
  }
  const groundRight = () => new THREE.Vector3(Math.cos(cs.az), 0, -Math.sin(cs.az));
  const groundFwd = () => new THREE.Vector3(-Math.sin(cs.az), 0, -Math.cos(cs.az));
  const ppu = () => H / (2 * baseHalf / cs.zoom);
  const followZoom = () => clamp(baseHalf / (aspect < 0.85 ? 11.5 : 9.5), 1, 6);
  function clampTarget() { const s = world.slab; cs.tx = clamp(cs.tx, s.x0, s.x1); cs.tz = clamp(cs.tz, s.z0, s.z1); }
  function zoomAt(f, clientX, clientY) {
    const r = wrap.getBoundingClientRect();
    const nxx = ((clientX - r.left) / r.width) * 2 - 1, nyy = -(((clientY - r.top) / r.height) * 2 - 1);
    const hh0 = baseHalf / cs.zoom, hw0 = hh0 * aspect;
    cs.zoom = clamp(cs.zoom * f, 0.75, 7);
    const hh1 = baseHalf / cs.zoom, hw1 = hh1 * aspect;
    cs.tx += groundRight().x * nxx * (hw0 - hw1) + groundFwd().x * nyy * (hh0 - hh1) / Math.sin(cs.tilt);
    cs.tz += groundRight().z * nxx * (hw0 - hw1) + groundFwd().z * nyy * (hh0 - hh1) / Math.sin(cs.tilt);
    clampTarget(); dirty = true; wake();
  }
  function panBy(dx, dy) {
    const k = 1 / ppu(), r = groundRight(), f = groundFwd();
    cs.tx += -r.x * dx * k + f.x * dy * k / Math.sin(cs.tilt); cs.tz += -r.z * dx * k + f.z * dy * k / Math.sin(cs.tilt);
    clampTarget(); dirty = true; wake();
  }

  // ------------------------------------------------------------ interazione
  const raycaster = new THREE.Raycaster();
  function pickAt(clientX, clientY) {
    const r = wrap.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1)), cam);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (!hits.length) return null;
    const rh = hits.find((h) => h.object.userData.kind === 'racer'), sh = hits.find((h) => h.object.userData.kind === 'space');
    if (rh && (!sh || rh.distance < sh.distance + 6)) return { kind: 'racer', id: rh.object.userData.id, racer: rh.object.userData.id };
    if (sh) return { kind: 'space', id: sh.object.userData.id, space: sh.object.userData.id };
    return null;
  }
  const ptrs = new Map();
  let moved = false, startPt = null, lastTap = null, pinch = null;
  const touch = () => { userSeq++; userLock = true; swayOn = false; swayAz = 0; camAnim = null; };
  const onDown = (e) => {
    try { wrap.setPointerCapture(e.pointerId); } catch { /* */ }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) { moved = false; startPt = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; }
    else { moved = true; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
  };
  const onMove = (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size >= 2 && pinch) {
      touch();
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (pinch.d > 0) zoomAt(d / pinch.d, cx, cy);
      panBy(cx - pinch.cx, cy - pinch.cy);
      pinch = { d, cx, cy }; return;
    }
    if (!moved && Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y) < 7) return;
    touch();
    if (!moved) wrap.classList.add('bb-drag');
    moved = true;
    panBy(dx, dy); // la camera non ruota: il trascinamento sposta soltanto
  };
  const onUp = (e) => {
    const had = ptrs.delete(e.pointerId);
    try { wrap.releasePointerCapture(e.pointerId); } catch { /* */ }
    if (ptrs.size < 2) pinch = null;
    wrap.classList.remove('bb-drag');
    if (!had || ptrs.size > 0 || moved || !startPt) return;
    const now = performance.now();
    if (now - startPt.t > 700) return;
    if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 28) { lastTap = null; fit(); return; }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) onPick(hit);
  };
  const onCancel = (e) => { ptrs.delete(e.pointerId); pinch = null; wrap.classList.remove('bb-drag'); };
  const onWheel = (e) => { e.preventDefault(); touch(); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), e.clientX, e.clientY); };
  const onCtx = (e) => e.preventDefault();
  wrap.addEventListener('pointerdown', onDown); wrap.addEventListener('pointermove', onMove); wrap.addEventListener('pointerup', onUp);
  wrap.addEventListener('pointercancel', onCancel); wrap.addEventListener('wheel', onWheel, { passive: false }); wrap.addEventListener('contextmenu', onCtx);
  wrap.addEventListener('dblclick', fit);
  // pulsanti + / - (zoom limitato)
  const zb = mk('div', 'bb-zoom');
  for (const [t, f] of [['+', 1.35], ['−', 1 / 1.35]]) {
    const b = mk('button', 'bb-zb'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', f > 1 ? 'zoom in' : 'zoom out');
    b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('pointerup', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); touch(); const r = wrap.getBoundingClientRect(); zoomAt(f, r.left + r.width / 2, r.top + r.height / 2); });
    b.addEventListener('dblclick', (e) => e.stopPropagation());
    zb.appendChild(b);
  }
  wrap.appendChild(zb);

  // ------------------------------------------------------------ animazioni di base
  const tweens = [], fx = [];
  const fxMats = {};
  const fxMat = (c) => fxMats[c] || (fxMats[c] = track(new THREE.MeshBasicMaterial({ color: c })));
  function anim(dur, fn, delay = 0) { return new Promise((res) => { tweens.push({ t: -delay, dur: Math.max(0.001, dur), fn, res }); wake(); }); }
  function burst(pos, color, count = 8, speed = 4, life = 0.7, size = 0.28, up = 3) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(boxGeo, fxMat(color)); m.scale.setScalar(size);
      const a = (i / count) * Math.PI * 2 + Math.random();
      m.position.copy(pos).add(new THREE.Vector3(0, 0.6, 0));
      scene.add(m);
      fx.push({ m, v: new THREE.Vector3(Math.cos(a) * speed * (0.4 + Math.random() * 0.6), 1.5 + Math.random() * up, Math.sin(a) * speed * (0.4 + Math.random() * 0.6)), life, t: 0, s0: size });
    }
    wake();
  }
  function stepFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; f.v.y -= 14 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += dt * 5; f.m.scale.setScalar(Math.max(0.01, f.s0 * (1 - f.t / f.life)));
      if (f.t >= f.life) { scene.remove(f.m); fx.splice(i, 1); }
    }
  }
  function stepTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const t = tweens[i]; t.t += dt;
      if (t.t < 0) continue;
      const k = Math.min(1, t.t / t.dur);
      try { t.fn(k); } catch (e) { /* animazione cosmetica */ }
      if (k >= 1) { tweens.splice(i, 1); t.res(); }
    }
  }
  const css = (c) => new THREE.Color(c).getHex();
  function ringFx(pos, color, dur = 0.7, maxR = 3.2) {
    const m = new THREE.MeshBasicMaterial({ color: css(color), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(ringGeo, m); mesh.position.copy(pos).setY(pos.y + 0.12); scene.add(mesh);
    return anim(dur, (k) => { mesh.scale.setScalar(0.5 + k * maxR); m.opacity = 0.9 * (1 - k); if (k >= 1) { scene.remove(mesh); m.dispose(); } });
  }
  function popIcon(R, glyph, color, text) {
    const el = mk('div', 'bb-l'); const c = mk('div', 'bb-ic bb-pop'); c.style.setProperty('--c', color); c.innerHTML = UI.glyphSvg(glyph, color, 18);
    if (text) { const t = mk('span', 'bb-fly'); t.textContent = text; c.appendChild(t); }
    el.appendChild(c); ov.appendChild(el);
    const rec = { el, R, t: 0 }; popups.push(rec); wake();
    return new Promise((res) => setTimeout(() => { el.remove(); const i = popups.indexOf(rec); if (i >= 0) popups.splice(i, 1); res(); }, reduced ? 250 : 900));
  }
  const popups = [];

  // ------------------------------------------------------------ passi del motore
  const hopY = 0.95;
  function scrollToRacer(R) { trackTarget = R.override || R.pos; }
  function stepMove(st) {
    const R = getRacer(st.racer); if (!R) return Promise.resolve();
    const from = clamp(st.from != null ? st.from : R.space, 0, N - 1), to = clamp(st.to != null ? st.to : R.space, 0, N - 1);
    if (from === to) return Promise.resolve();
    const dir = to > from ? 1 : -1, idxs = [];
    for (let i = from; ; i += dir) { idxs.push(i); if (i === to) break; }
    const hops = idxs.length - 1, per = hops <= 5 ? 0.15 : hops <= 10 ? 0.1 : Math.max(0.045, 1.0 / hops);
    const seq = stateSeq, col = st.why === 'power' ? 0xc9a0ff : st.why === 'space' ? css(world.frames[from].style ? world.frames[from].style.color : '#ffd43b') : 0;
    const pos = new THREE.Vector3(); R.override = pos; tileCenter(from, pos);
    const a = new THREE.Vector3(), b = new THREE.Vector3(); let lastHop = -1;
    scrollToRacer(R);
    return anim(hops * per, (k) => {
      if (R.dead) return;
      const hp = Math.min(hops - 1e-6, k * hops), j = Math.floor(hp), f = hp - j;
      tileCenter(idxs[j], a); tileCenter(idxs[j + 1], b);
      pos.lerpVectors(a, b, f); pos.y = a.y + (b.y - a.y) * f + Math.sin(Math.PI * f) * hopY;
      R.faceT = Math.atan2(b.x - a.x, b.z - a.z);
      if (j !== lastHop) { lastHop = j; if (j > 0 && hops <= 10) burst(a, 0xfff4d6, 3, 1.6, 0.35, 0.2, 1); }
      if (col && Math.random() < 0.7) { const m = new THREE.Mesh(boxGeo, fxMat(col)); m.scale.setScalar(0.3); m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5, (Math.random() - 0.5) * 0.4)); scene.add(m); fx.push({ m, v: new THREE.Vector3(0, 0.4, 0), life: 0.5, t: 0, s0: 0.3 }); }
      if (k >= 1) { burst(b, 0xfff4d6, 5, 2, 0.4, 0.22, 1.5); }
    }).then(() => {
      R.override = null; if (trackTarget === pos) trackTarget = null;
      if (!R.dead && seq === stateSeq) { R.prevSpace = R.space; R.space = to; layoutRacers(false); }
    });
  }
  function stepSwap(st) {
    const A = getRacer(st.a), B = getRacer(st.b); if (!A || !B) return Promise.resolve();
    const seq = stateSeq;
    const done = A.prevSpace === B.space && B.prevSpace === A.space;
    const sa = new THREE.Vector3(), sb = new THREE.Vector3(), ea = new THREE.Vector3(), eb = new THREE.Vector3();
    if (done) { world && tileCenter(A.prevSpace, sa); tileCenter(B.prevSpace, sb); ea.copy(A.home); eb.copy(B.home); } else { sa.copy(A.pos); sb.copy(B.pos); ea.copy(B.pos); eb.copy(A.pos); }
    const pa = new THREE.Vector3(), pb = new THREE.Vector3(); A.override = pa; B.override = pb;
    const side = new THREE.Vector3().subVectors(sb, sa); side.set(-side.z, 0, side.x).normalize();
    scrollToRacer(A);
    return anim(0.85, (k) => {
      const s = Math.sin(Math.PI * k);
      pa.lerpVectors(sa, ea, easeOut(k)); pa.y += s * 2.6; pa.addScaledVector(side, s * 1.2);
      pb.lerpVectors(sb, eb, easeOut(k)); pb.y += s * 1.0; pb.addScaledVector(side, -s * 1.2);
      A.ring.rotation.y = k * 12; B.ring.rotation.y = -k * 12;
      if (k >= 1) { ringFx(ea, A.color, 0.5, 2); ringFx(eb, B.color, 0.5, 2); }
    }).then(() => {
      A.override = null; B.override = null; A.ring.rotation.y = 0; B.ring.rotation.y = 0;
      if (seq === stateSeq && !done) { const t = A.space; A.prevSpace = A.space; B.prevSpace = B.space; A.space = B.space; B.space = t; layoutRacers(false); }
    });
  }
  function stepPower(st) {
    const R = getRacer(st.racer); if (!R) return Promise.resolve();
    const p = R.pos.clone(); scrollToRacer(R);
    burst(p, css(R.color), 12, 3.4, 0.8, 0.3, 4);
    ringFx(p, '#c9a0ff', 0.75, 3.4); ringFx(p, '#fff4d6', 0.55, 2.2);
    return anim(0.7, (k) => { R.flash = Math.sin(k * Math.PI * 3) > 0 ? 1 : 0.2; R.flashCol = 0xc9a0ff; R.jump = Math.abs(Math.sin(k * Math.PI * 2)) * 0.6; if (k >= 1) { R.flash = 0; R.jump = 0; } });
  }
  // lampo su una casella
  const flashMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const flashMesh = new THREE.Mesh(boxGeo, flashMat); flashMesh.visible = false; scene.add(flashMesh);
  function stepSpace(st) {
    const i = clamp(st.space != null ? st.space : (getRacer(st.racer) || { space: 0 }).space, 0, N - 1);
    const f = world.frames[i], style = f.style, col = style ? style.color : '#ffd43b';
    const P = world.props[i];
    flashMesh.position.set(f.pos.x, f.pos.y + 0.1, f.pos.z); flashMesh.rotation.y = f.ry; flashMesh.scale.set(TILE.l + 0.6, 0.5, TILE.w + 0.6); flashMesh.visible = true; flashMat.color.set(col);
    burst(f.pos, css(col), 6, 2.6, 0.7, 0.26, 3);
    return anim(reduced ? 0.2 : 0.95, (k) => {
      flashMat.opacity = Math.max(0, Math.sin(Math.PI * k * 2)) * 0.6 * (1 - k * 0.5);
      if (P && P.inner) {
        const s = Math.sin(Math.PI * k);
        P.inner.position.y = (P.anim === 'bob' ? 0 : 0) + s * 0.5; P.inner.scale.setScalar(1 + s * 0.28); if (P.anim !== 'spin') P.inner.rotation.y = s * 0.15;
        if (k >= 1) { P.inner.position.y = 0; P.inner.scale.setScalar(1); P.inner.rotation.y = 0; }
      }
      if (k >= 1) { flashMesh.visible = false; flashMat.opacity = 0; }
    });
  }
  function stepStatus(st, k) {
    const R = getRacer(st.racer); if (!R) return Promise.resolve();
    if (k === 'stuck') { R.status = { ...R.status, stuck: true }; return popIcon(R, 'st_stuck', '#ff6b9a'); }
    if (k === 'skip') { R.status = { ...R.status, skip: true }; return popIcon(R, 'st_skip', '#9aa3c8'); }
    R.status = { ...R.status, stuck: false, skip: false };
    burst(R.pos, 0xfff4d6, 8, 2.6, 0.6, 0.22, 3); return popIcon(R, 'st_boost', '#63e6a5');
  }
  const CONF = ['#ff6b9a', '#5ad1ff', '#ffd43b', '#63e6a5', '#ff8a3d', '#c9a0ff', '#fff4d6'];
  function stepFinish(st) {
    const R = getRacer(st.racer); if (!R) return Promise.resolve();
    const place = st.place != null ? st.place : R.place || 1;
    const seq = stateSeq;
    const from = R.pos.clone(); scrollToRacer(R);
    const slot = place >= 1 && place <= 3 ? world.podium[place - 1].pos : null;
    const to = slot || R.home.clone();
    const pos = new THREE.Vector3().copy(from); R.override = pos;
    for (let i = 0; i < 36; i++) burst(from, css(CONF[i % CONF.length]), 1, 3.2, 1.1, 0.26, 6);
    return anim(0.9, (k) => {
      pos.lerpVectors(from, to, easeOut(k)); pos.y = from.y + (to.y - from.y) * easeOut(k) + Math.sin(Math.PI * k) * 3.2;
      R.faceT = Math.PI; R.jump = 0;
      if (k >= 1) { for (let i = 0; i < 24; i++) burst(to, css(CONF[i % CONF.length]), 1, 3, 1.0, 0.24, 5); ringFx(to, '#ffd43b', 0.8, 3); }
    }).then(() => { R.override = null; if (trackTarget === pos) trackTarget = null; if (seq === stateSeq) { R.place = place; layoutRacers(false); } });
  }
  function stepTeleport(st) {
    const R = getRacer(st.racer); if (!R) return Promise.resolve();
    const from = clamp(st.from != null ? st.from : R.space, 0, N - 1), to = clamp(st.to != null ? st.to : R.space, 0, N - 1); const seq = stateSeq;
    const pos = new THREE.Vector3(); R.override = pos; tileCenter(from, pos); scrollToRacer(R);
    burst(pos, 0x5ad1ff, 10, 3, 0.7, 0.28, 4); ringFx(pos, '#5ad1ff', 0.6, 2.6);
    return anim(0.3, (k) => { R.sc = Math.max(0.02, 1 - k); R.rot = k * 10; })
      .then(() => { tileCenter(to, pos); burst(pos, 0x5ad1ff, 10, 3, 0.7, 0.28, 4); ringFx(pos, '#5ad1ff', 0.6, 2.6); return anim(0.35, (k) => { R.sc = Math.max(0.02, k); R.rot = (1 - k) * 8; }); })
      .then(() => { R.sc = 1; R.rot = 0; R.override = null; if (trackTarget === pos) trackTarget = null; if (!R.dead && seq === stateSeq) { R.prevSpace = R.space; R.space = to; layoutRacers(false); } });
  }
  function stepSlide(st) {
    const R = getRacer(st.racer); if (!R) return Promise.resolve();
    const from = clamp(st.from != null ? st.from : R.space, 0, N - 1), to = clamp(st.to != null ? st.to : R.space, 0, N - 1); const seq = stateSeq;
    if (from === to) return Promise.resolve();
    const dir = to > from ? 1 : -1, hops = Math.abs(to - from), pos = new THREE.Vector3(); R.override = pos;
    const a = new THREE.Vector3(), b = new THREE.Vector3(); scrollToRacer(R);
    return anim(clamp(0.25 + hops * 0.04, 0.3, 0.9), (k) => {
      const p = easeOut(k) * hops, j = Math.min(hops - 1, Math.floor(p)), f = p - j;
      tileCenter(from + dir * j, a); tileCenter(from + dir * (j + 1), b);
      pos.lerpVectors(a, b, f); R.faceT = Math.atan2(b.x - a.x, b.z - a.z);
      const m = new THREE.Mesh(boxGeo, fxMat(0xff6b9a)); m.scale.setScalar(0.3); m.position.copy(pos).add(new THREE.Vector3(0, 0.4, 0)); scene.add(m); fx.push({ m, v: new THREE.Vector3(0, 0.3, 0), life: 0.45, t: 0, s0: 0.3 });
    }).then(() => { R.override = null; if (trackTarget === pos) trackTarget = null; if (!R.dead && seq === stateSeq) { R.prevSpace = R.space; R.space = to; layoutRacers(false); } });
  }
  function stepToken(st) {
    let t = null; for (const q of tokens.values()) if (String(q.kind) === String(st.kind)) { t = q; break; }
    const to = clamp(st.space != null ? st.space : st.to, 0, N - 1);
    if (!t) { syncTokens([...tokens.values()].map((q) => ({ kind: q.kind, space: q.space })).concat([{ kind: st.kind, space: to }])); return Promise.resolve(); }
    const from = t.pos.clone(), end = new THREE.Vector3(); loc2w(world.frames[to], 0.8, -0.65, end); const seq = stateSeq;
    const pos = new THREE.Vector3(); t.override = pos; trackTarget = pos;
    return anim(0.8, (k) => { pos.lerpVectors(from, end, easeOut(k)); pos.y = from.y + (end.y - from.y) * k + Math.sin(Math.PI * k) * 2.4; })
      .then(() => { t.override = null; if (trackTarget === pos) trackTarget = null; if (seq === stateSeq) { t.space = to; layoutTokens(false); } });
  }
  function playStep(st) {
    if (!st || reduced) {
      // senza animazioni il risultato passa comunque dallo stato: nulla da fare
      return Promise.resolve();
    }
    const k = st.k || st.type || st.kind_ || st.ev;
    try {
      switch (k) {
        case 'move': return stepMove(st);
        case 'swap': return stepSwap(st);
        case 'power': return stepPower(st);
        case 'space': return stepSpace(st);
        case 'stuck': case 'skip': case 'free': return stepStatus(st, k);
        case 'finish': return stepFinish(st);
        case 'teleport': return stepTeleport(st);
        case 'slide': return stepSlide(st);
        case 'token': return stepToken(st);
        case 'roll': case 'die': return rollDie({ value: st.value != null ? st.value : st.roll != null ? st.roll : st.d, values: st.values, by: st.racer != null ? st.racer : st.by, sides: st.sides });
        default: return Promise.resolve();
      }
    } catch (e) { return Promise.resolve(); }
  }

  // ------------------------------------------------------------ stato
  let hlSpaces = new Set(), hlRacers = new Set();
  function setState(v) {
    if (!v) return;
    view = v; stateSeq++;
    const y = v.you != null ? v.you : (v.me != null ? v.me : (v.seat != null ? v.seat : null));
    if (y != null) you = y;
    const list = Array.isArray(v.racers) ? v.racers : [];
    const seen = new Set();
    for (const d of list) {
      if (!d || d.id == null) continue;
      seen.add(d.id);
      let R = racers.get(d.id);
      const colorNow = UI.ownerColor(v, d.owner, opts, d.color);
      if (R && (R.color !== colorNow || R.type !== d.type)) { const old = R; killRacer(old); R = null; }
      const sp = clamp(d.space | 0, 0, N - 1);
      if (!R) { R = createRacer(d); R.space = sp; hitTargets.push(R.hit); }
      else if (R.space !== sp) { R.prevSpace = R.space; R.space = sp; }
      R.owner = d.owner; R.d = d; R.type = d.type; R.place = d.place != null && d.place > 0 ? d.place : null; R.status = d.status || {};
    }
    for (const R of [...racers.values()]) if (!seen.has(R.id)) { const i = hitTargets.indexOf(R.hit); if (i >= 0) hitTargets.splice(i, 1); killRacer(R); }
    layoutRacers(false);
    syncTokens(Array.isArray(v.tokens) ? v.tokens : []);
    updateRacerChips(); applyHighlights(); dirty = true; wake();
  }
  function updateRacerChips() {
    for (const R of racers.values()) {
      R.rc.className = 'bb-rc' + (String(R.owner) === String(you) ? ' you' : '') + (R.hl ? ' hl' : '') + ((R.id === followId || R.id === focusId) ? ' full' : '');
      const full = R.id === followId || R.id === focusId;
      const nm = nameOf(R.d || R);
      R.nm.textContent = full ? nm : (nm[0] || '?').toUpperCase();
      R.nm.style.background = R.color;
      const keys = ['stuck', 'skip', 'shield', 'boost'].filter((k) => R.status && R.status[k]);
      const key = keys.join();
      if (key !== R.stKey) {
        R.stKey = key;
        R.st.innerHTML = keys.map((k) => UI.glyphSvg(k === 'stuck' ? 'st_stuck' : k === 'skip' ? 'st_skip' : k === 'shield' ? 'st_shield' : 'st_boost', k === 'stuck' ? '#ff6b9a' : k === 'skip' ? '#9aa3c8' : k === 'shield' ? '#5ad1ff' : '#63e6a5', 12)).join('');
      }
    }
  }
  const hlFrameGeo = (() => { const b = new Builder(1); for (const [x, z, w, d] of [[0, 1.3, 2.9, 0.16], [0, -1.3, 2.9, 0.16], [1.3, 0, 0.16, 2.9], [-1.3, 0, 0.16, 2.9]]) b.box(x, 0, z, w, 0.12, d, '#ffffff', { j: 0 }); return track(b.geometry()); })();
  const hlMat = track(new THREE.MeshBasicMaterial({ color: 0x63e6a5, transparent: true, opacity: 0.8, depthWrite: false }));
  const hlMeshes = [];
  function applyHighlights() {
    const want = [...hlSpaces].filter((i) => i >= 0 && i < N);
    while (hlMeshes.length < want.length) { const m = new THREE.Mesh(hlFrameGeo, hlMat); scene.add(m); hlMeshes.push(m); }
    hlMeshes.forEach((m, k) => {
      const i = want[k]; m.visible = i != null;
      if (i != null) { const f = world.frames[i]; m.position.set(f.pos.x, f.pos.y + 0.05, f.pos.z); m.rotation.y = f.ry; m.scale.set((TILE.l + 0.55) / 2.9 * 1.0 + 0.0, 1, (TILE.w + 0.45) / 2.9); }
    });
    for (const R of racers.values()) R.hl = hlRacers.has(R.id) || hlRacers.has(String(R.id)) || hlRacers.has(Number(R.id));
    updateRacerChips(); dirty = true; wake();
  }
  function setHighlights(h) { hlSpaces = new Set((h && h.spaces) || []); hlRacers = new Set((h && h.racers) || []); applyHighlights(); }

  // ------------------------------------------------------------ camera: focus / follow
  function leaderRacer() { let best = null; for (const R of racers.values()) if (!best || R.space > best.space || (R.place && R.place < (best.place || 99))) best = R; return best; }
  function camOnPoint(p, zoom, dur = 0.6) { camTo({ tx: p.x, ty: p.y, tz: p.z, zoom: zoom || followZoom() }, dur); }
  function focus(q) {
    userLock = false; swayOn = false; followId = null; focusId = null; trackTarget = null;
    if (q === 'all' || q == null) { fit(); updateRacerChips(); return; }
    if (q === 'leader') { const L = leaderRacer(); if (L) { focusId = L.id; camOnPoint(L.pos); } updateRacerChips(); return; }
    if (q.racer != null) { const R = getRacer(q.racer); if (R) { focusId = R.id; camOnPoint(R.pos, q.zoom); } }
    else if (q.space != null) { const f = world.frames[clamp(q.space | 0, 0, N - 1)]; camOnPoint(f.pos, q.zoom); }
    updateRacerChips();
  }
  function follow(id) {
    userLock = false; focusId = null; trackTarget = null;
    if (id == null) { followId = null; updateRacerChips(); return; }
    const R = getRacer(id); followId = R ? R.id : null; swayOn = false;
    if (R) camTo({ zoom: followZoom() }, 0.5);
    updateRacerChips(); wake();
  }

  // ------------------------------------------------------------ dado
  const dieGeo = buildDieGeometry(); track(dieGeo.body); track(dieGeo.edges);
  const dust = (p, big) => burst(new THREE.Vector3(p.x, p.y - 0.1, p.z), 0xcfc6e6, big ? 9 : 5, big ? 2.6 : 1.6, 0.5, big ? 0.34 : 0.24, 1.4);
  const toScreen = (v, out) => { tmpV.copy(v).project(cam); out.x = (tmpV.x * 0.5 + 0.5) * W; out.y = (-tmpV.y * 0.5 + 0.5) * H; out.vis = tmpV.z < 1; return out; };
  const inView = (v, mx, myT, myB) => { toScreen(v, _s); return _s.x > W * mx && _s.x < W * (1 - mx) && _s.y > H * myT && _s.y < H * (1 - myB); };
  const _s = { x: 0, y: 0 };
  function pickDieSpot(from, taken, seed, needView, clr = 2.7) {
    const rnd = mulberry32(seed >>> 0), s = world.slab, h = world.hill;
    let best = null;
    const cand = new THREE.Vector3();
    for (let k = 0; k < 420; k++) {
      const ang = rnd() * Math.PI * 2, dist = 4 + rnd() * (k < 260 ? 13 : 28);
      const x = from.x + Math.cos(ang) * dist, z = from.z + Math.sin(ang) * dist;
      if (x < s.x0 + 2.5 || x > s.x1 - 2.5 || z < s.z0 + 2.5 || z > s.z1 - 2.5) continue;
      if (Math.hypot(x - h.cx, z - h.cz) < h.r + 3.4) continue;
      let ok = true, minRoad = 1e9;
      for (const p of world.roadPts) { const d = Math.hypot(p.x - x, p.z - z); if (d < minRoad) minRoad = d; if (d < clr) { ok = false; break; } }
      if (!ok) continue;
      for (const l of world.landmarks) if (Math.hypot(l.center.x - x, l.center.z - z) < 4.7) { ok = false; break; }
      if (!ok) continue;
      for (const o of world.obstacles) if (Math.hypot(o.x - x, o.z - z) < o.r + 1.5) { ok = false; break; }
      if (!ok) continue;
      for (const t of taken) if (Math.hypot(t.x - x, t.z - z) < 2.6) { ok = false; break; }
      if (!ok) continue;
      cand.set(x, 0, z);
      const vis = inView(cand, 0.14, 0.2, 0.2);
      if (needView && !vis) continue;
      const sc = dist + (vis ? 0 : 40);
      if (!best || sc < best.sc) best = { x, y: 0, z, sc, vis };
    }
    return best;
  }
  let activeDice = 0;
  function rollDie(o = {}) {
    if (!world) return Promise.resolve();
    const sides = o.sides || 6;
    const vals = (Array.isArray(o.values) && o.values.length ? o.values : [o.value != null ? o.value : 1 + Math.floor(Math.random() * 6)]).slice(0, 2).map((v) => clamp(Math.round(Number(v) || 1), 1, 99));
    const roller = rackOf(o.by);
    const startBase = roller ? (roller.override || roller.pos).clone() : new THREE.Vector3(cs.tx, 0, cs.tz);
    const color = roller ? roller.color : UI.ownerColor(view, o.by, opts);
    const seed0 = o.seed != null ? o.seed : (Math.random() * 1e9) | 0;
    const rd = reduced || !!o.reduced;
    // dimensione del dado: cresce quando la vista e' lontana per restare leggibile
    const size = 1.7 * clamp((baseHalf / cs.zoom) / 14, 1, 2.6);
    const taken = [], spots = [];
    for (let i = 0; i < vals.length; i++) {
      const clr = 1.5 + size * 0.75;
      let sp = pickDieSpot(startBase, taken, seed0 + i * 17, true, clr) || pickDieSpot(startBase, taken, seed0 + i * 17, true, clr * 0.8) || pickDieSpot(startBase, taken, seed0 + i * 17, false, clr * 0.8) || pickDieSpot(startBase, taken, seed0 + i * 17, false, 2.4);
      if (!sp) sp = { x: startBase.x + 4 + i * 2.5, y: 0, z: startBase.z + 3 };
      taken.push(sp); spots.push(sp);
    }
    // camera: assicura che l'area di atterraggio sia visibile
    const saved = { ...cs }, seqUser = userSeq;
    let panned = false;
    {
      const mid = new THREE.Vector3(); spots.forEach((s) => mid.add(new THREE.Vector3(s.x, 0, s.z))); mid.multiplyScalar(1 / spots.length);
      const need = !inView(mid, 0.1, 0.16, 0.16) || !inView(startBase, 0.06, 0.12, 0.12);
      if (need && !o.noCamera) {
        const c = new THREE.Vector3().addVectors(mid, startBase).multiplyScalar(0.5);
        const span = Math.hypot(mid.x - startBase.x, mid.z - startBase.z);
        const zoomOk = cs.zoom * clamp((baseHalf / cs.zoom * 1.1) / Math.max(7, span * 0.75), 0.4, 1);
        panned = true; camTo({ tx: c.x, ty: 0.5, tz: c.z, zoom: Math.min(cs.zoom, Math.max(1, zoomOk)) }, 0.35);
      }
    }
    // dadi
    const dice = vals.map((value, i) => {
      const sh = clamp(value, 1, 6) === value ? value : ((value - 1) % 6) + 1;
      const start = new THREE.Vector3(startBase.x, startBase.y + 2.6 * (roller ? roller.sc : 1) + 0.6, startBase.z);
      const dir = new THREE.Vector3(spots[i].x - start.x, 0, spots[i].z - start.z).normalize();
      start.addScaledVector(dir, 0.7); start.x += (i ? 0.5 : -0.2);
      const th = makeThrow({ start, end: { x: spots[i].x, y: 0, z: spots[i].z }, value: sh, seed: seed0 + i * 7919, size, reduced: rd });
      const g = new THREE.Group();
      const body = new THREE.Mesh(dieGeo.body, mats.lit), em = new THREE.MeshLambertMaterial({ color: new THREE.Color(color), flatShading: true });
      const edges = new THREE.Mesh(dieGeo.edges, em);
      g.add(body, edges); g.scale.setScalar(size); g.visible = false; scene.add(g);
      const numEl = mk('div', 'bb-l'); const nc = mk('div', 'bb-big'); nc.textContent = String(value); numEl.appendChild(nc); ov.appendChild(numEl); numEl.style.display = 'none';
      return { th, g, em, numEl, nc, value, shown: false, impact: 0, spot: spots[i] };
    });
    const dur = dice[0].th.dur, hold = rd ? 0.6 : 0.85, out = 0.28, total = dur + hold + out;
    activeDice++; wake();
    const freeze = o.freezeAt != null ? Number(o.freezeAt) : null;
    const cleanup = () => {
      for (const d of dice) { scene.remove(d.g); d.em.dispose(); d.numEl.remove(); }
      activeDice--;
      if (panned && userSeq === seqUser && !o.noCamera && !followId) camTo({ tx: saved.tx, ty: saved.ty, tz: saved.tz, zoom: saved.zoom }, 0.5);
    };
    const run = new Promise((res) => {
      const stepAt = (t) => {
        for (const d of dice) {
          const s = d.th.at(Math.min(t, d.th.dur));
          d.g.visible = true; d.g.position.set(s.x, s.y, s.z); d.g.quaternion.copy(s.q);
          while (d.impact < d.th.impacts.length && t >= d.th.impacts[d.impact]) {
            const last = d.impact === d.th.impacts.length - 1;
            dust({ x: s.x, y: d.spot.y + 0.1, z: s.z }, d.impact === 0 || last);
            shake.amp = Math.max(shake.amp, d.impact === 0 ? 0.5 : last ? 0.12 : 0.28 - d.impact * 0.06);
            d.impact++;
          }
          if (t >= d.th.dur) {
            if (!d.shown) { d.shown = true; d.numEl.style.display = ''; d.nc.className = 'bb-big in'; d.settleInfo = settleInfo(d); if (typeof o.onSettle === 'function') { try { o.onSettle(d.settleInfo); } catch { /* */ } } }
            if (t > dur + hold) { const kk = clamp((t - dur - hold) / out, 0, 1); d.g.scale.setScalar(size * (1 - kk * 0.97)); if (kk > 0 && d.nc.className.indexOf('out') < 0) d.nc.className = 'bb-big out'; }
          }
        }
      };
      if (freeze != null) { stepAt(freeze); wake(); window.__dieFrozen = { release: () => { cleanup(); res({ values: vals }); } }; dirty = true; return; }
      anim(total, (k) => stepAt(k * total)).then(() => { cleanup(); res({ values: vals, sum: vals.reduce((a, b) => a + b, 0) }); });
    });
    const sidesNote = sides; void sidesNote;
    window.__lastDice = dice;
    return run;
  }
  // faccia che guarda in alto letta dalla matrice del mondo dell'oggetto reale
  function settleInfo(d) {
    d.g.updateMatrixWorld(true);
    const m3 = new THREE.Matrix4().extractRotation(d.g.matrixWorld), v = new THREE.Vector3();
    let best = 0, by = -2;
    for (const k of [1, 2, 3, 4, 5, 6]) {
      const n = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0] }[k];
      v.set(n[0], n[1], n[2]).applyMatrix4(m3); if (v.y > by) { by = v.y; best = k; }
    }
    return { top: best, flat: by, requested: d.value, ok: best === (((d.value - 1) % 6) + 1), y: d.g.position.y, size: d.th.size };
  }

  // ------------------------------------------------------------ overlay (etichette, chip, numeri del dado)
  const pv = new THREE.Vector3();
  function proj(x, y, z, out) { pv.set(x, y, z).project(cam); out.x = (pv.x * 0.5 + 0.5) * W; out.y = (-pv.y * 0.5 + 0.5) * H; out.z = pv.z; return out; }
  let curU = 0;
  const rects = [];
  const sc = { x: 0, y: 0, z: 0 };
  function placeEl(el, s, anchorY = '-100%') { el.style.transform = `translate(${Math.round(s.x)}px,${Math.round(s.y)}px) translate(-50%,${anchorY})`; el.style.zIndex = String(1000 + Math.round(s.y)); }
  function updateOverlay() {
    const ppuV = ppu();
    const uq = Math.round(clamp(TILE.w * ppuV / 34, 0.62, 1.35) * 20) / 20;
    if (uq !== curU) { curU = uq; wrap.style.setProperty('--u', String(uq)); measureLabels(); }
    rects.length = 0;
    // nomi di zona: nascosti quando troppo piccoli o sovrapposti
    for (const l of labels.zones) {
      proj(l.anchor.x, l.anchor.y, l.anchor.z, sc);
      const r = { l: sc.x - l.w / 2, r: sc.x + l.w / 2, t: sc.y - l.h, b: sc.y };
      let show = ppuV > 3.6;
      if (show) for (const q of rects) { const w = Math.min(r.r, q.r) - Math.max(r.l, q.l), h = Math.min(r.b, q.b) - Math.max(r.t, q.t); if (w > 0 && h > 0) { show = false; break; } }
      l.el.style.display = show ? '' : 'none';
      if (show) { rects.push(r); placeEl(l.el, sc); l.el.style.zIndex = '900'; }
    }
    for (const l of labels.nums) { proj(l.anchor.x, l.anchor.y, l.anchor.z, sc); l.el.style.display = ppuV > 2.4 ? '' : 'none'; placeEl(l.el, sc); }
    for (const l of labels.icons) { proj(l.anchor.x, l.anchor.y, l.anchor.z, sc); placeEl(l.el, sc); l.el.style.zIndex = String(1500 + Math.round(sc.y)); }
    for (const l of labels.banners) { proj(l.anchor.x, l.anchor.y, l.anchor.z, sc); placeEl(l.el, sc); }
    for (const R of racers.values()) {
      const p = R.root.position; proj(p.x, p.y + 2.35 * R.sc * R.curScale, p.z, sc);
      R.chip.style.display = R.root.visible ? '' : 'none';
      placeEl(R.chip, sc); R.chip.style.zIndex = String(3000 + Math.round(sc.y));
    }
    for (const pu of popups) { const p = pu.R.root.position; proj(p.x, p.y + 3.4 * (pu.R.curScale || 1), p.z, sc); placeEl(pu.el, sc); pu.el.style.zIndex = '5000'; }
    const dice = window.__lastDice;
    if (dice && activeDice > 0) for (const d of dice) if (d.shown) { proj(d.g.position.x, d.g.position.y + d.th.size * 1.2, d.g.position.z, sc); placeEl(d.numEl, sc); d.numEl.style.zIndex = '6000'; }
  }

  // ------------------------------------------------------------ ciclo di rendering
  let t0 = performance.now(), lastT = 0, raf = 0, active = true, visible = true, fpsTime = 0;
  function needsLoop() {
    return tweens.length || fx.length || camAnim || followId || trackTarget || swayOn || activeDice > 0 || shake.amp > 0.002 || popups.length || hlSpaces.size || hlRacers.size || dirty;
  }
  function wake() { if (!raf && active) raf = requestAnimationFrame(frame); }
  const faceDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  function frame(ts) {
    raf = 0;
    if (!active) return;
    if (lastT && ts - lastT < 1000 / FPS - 3) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(0.1, lastT ? (ts - lastT) / 1000 : 0.016); lastT = ts;
    const time = (ts - t0) / 1000;
    stepTweens(dt); stepFx(dt); stepCamAnim(dt);
    // camera: segue/mantiene in vista
    if (!userLock && !camAnim) {
      const fr = followId != null ? getRacer(followId) : null;
      const tgt = fr ? (fr.override || fr.pos) : null;
      if (tgt) {
        const k = Math.min(1, dt * 5); cs.tx += (tgt.x - cs.tx) * k; cs.tz += (tgt.z - cs.tz) * k; cs.ty += (tgt.y - cs.ty) * k;
        const fz = followZoom(); cs.zoom += (fz - cs.zoom) * Math.min(1, dt * 3);
      } else if (trackTarget) {
        applyCam(); proj(trackTarget.x, trackTarget.y, trackTarget.z, sc);
        const mx = W * 0.2, my = H * 0.22;
        if (sc.x < mx || sc.x > W - mx || sc.y < my || sc.y > H - my) { const k = Math.min(1, dt * 4); cs.tx += (trackTarget.x - cs.tx) * k; cs.tz += (trackTarget.z - cs.tz) * k; cs.ty += (trackTarget.y - cs.ty) * k; }
      }
    }
    clampTarget();
    swayAz = 0;
    // scossa della camera agli impatti
    if (shake.amp > 0.002) { shake.amp *= Math.pow(0.02, dt); shake.ox = (Math.random() - 0.5) * shake.amp; shake.oy = (Math.random() - 0.5) * shake.amp; } else { shake.amp = 0; shake.ox = shake.oy = 0; }
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    hlMat.opacity = 0.45 + 0.5 * pulse;
    // props animati
    for (const k of Object.keys(world.props)) {
      const P = world.props[k];
      if (!P.anim) continue;
      if (P.anim === 'spin') P.inner.rotation.y = time * 1.6 + P.i; else if (P.anim === 'bob') P.inner.position.y = Math.sin(time * 2.4 + P.i) * 0.15 + 0.15 + (P.inner.userData.fy || 0); else if (P.anim === 'pulse') P.inner.scale.setScalar(1 + Math.sin(time * 4 + P.i) * 0.04);
      for (const m of P.movers) if (m.kind === 'wave') m.mesh.position.x = Math.sin(time * 2.2) * 0.22;
    }
    for (const m of landmarkMovers) {
      const tt = time * m.speed + (m.phase || 0);
      if (m.kind === 'slide') m.g.position.x = (tt % 1.2) - 0.6;
      else if (m.kind === 'orbit') { m.g.position.set(m.cx + m.rx * Math.cos(tt), 0.0, m.cz + m.rz * Math.sin(tt)); m.g.rotation.y = -Math.atan2(m.rz * Math.cos(tt), -m.rx * Math.sin(tt)); }
      else if (m.kind === 'sway') { const v = Math.sin(tt) * m.amp; if (m.ax === 'x') { m.g.rotation.x = v; m.g.rotation.z = Math.cos(tt * 0.7) * m.amp * 0.5; } else { m.g.rotation.z = v; m.g.rotation.x = Math.cos(tt * 0.7) * m.amp * 0.5; } m.g.visible = false; }
    }
    // corridori
    for (const R of racers.values()) {
      let base;
      if (R.override) base = R.override;
      else {
        const dx = R.home.x - R.pos.x, dy = R.home.y - R.pos.y, dz = R.home.z - R.pos.z;
        if (dx * dx + dz * dz > 11 || Math.abs(dy) > 1.2) R.pos.copy(R.home);
        else { const k = Math.min(1, dt * 14); R.pos.x += dx * k; R.pos.y += dy * k; R.pos.z += dz * k; }
        base = R.pos;
      }
      if (R.override) R.pos.copy(R.override);
      R.face += faceDelta(R.face, R.faceT) * Math.min(1, dt * 12);
      const target = R.scaleSlot * (R.override ? 1 : 1);
      R.curScale = R.curScale == null ? target : R.curScale + (target - R.curScale) * Math.min(1, dt * 10);
      const bob = R.hl ? Math.abs(Math.sin(time * 6 + R.ph)) * 0.4 : 0;
      R.root.position.set(base.x, base.y + bob + R.jump, base.z);
      R.root.rotation.y = R.face + (R.rot || 0);
      const s = PBASE * R.curScale * R.sc;
      R.body.scale.setScalar(s);
      R.ring.scale.setScalar(R.curScale * 0.9); R.ring.visible = R.sc > 0.1;
      const isYou = String(R.owner) === String(you);
      R.arrow.visible = isYou; if (isYou) { R.arrow.position.y = (2.35 + Math.abs(Math.sin(time * 5)) * 0.35) * PBASE * R.curScale + 0.9; R.arrow.rotation.y = time * 2; R.arrow.scale.setScalar(Math.max(0.8, R.curScale)); }
      const sh = !!(R.status && R.status.shield);
      R.bubble.visible = sh; if (sh) { R.bubble.scale.setScalar(1.25 * R.curScale * (1 + Math.sin(time * 4) * 0.04)); R.bubble.rotation.y = time; }
      const f = R.flash || (R.hl ? 0.15 + 0.2 * pulse : 0);
      R.mat.emissive.setHex(R.flash ? R.flashCol : 0xffd43b); R.mat.emissiveIntensity = f;
    }
    for (const t of tokens.values()) { const p = t.override || t.pos; if (!t.override) { t.pos.lerp(t.home, Math.min(1, dt * 8)); } t.g.position.set(p.x, p.y + (t.override ? 0 : 0.1 + Math.sin(time * 3) * 0.1), p.z); t.g.rotation.y = time * 0.8; }
    applyCam();
    renderer.render(scene, cam);
    updateOverlay();
    dirty = false;
    if (needsLoop()) raf = requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------ dimensioni
  function resize() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    W = w; H = h; aspect = w / h;
    if (aspect < 0.85) { DEF.az = 0.14; DEF.tilt = 1.12; } else { DEF.az = 0.2; DEF.tilt = 0.86; }
    px = w > 1500 ? 3 : 2;
    renderer.setSize(Math.max(1, Math.ceil(w / px)), Math.max(1, Math.ceil(h / px)), false);
    const rows = chooseRows(N, D.hillCount, aspect);
    if (rows !== rowsNow) { buildAll(rows); refit(true); }
    else refit(!firstFit);
    firstFit = true;
    measureLabels(); dirty = true; wake();
  }
  let firstFit = false;
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  if (ro) ro.observe(wrap);
  const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; setActive(); }) : null;
  if (io) io.observe(wrap);
  const onVis = () => setActive();
  document.addEventListener('visibilitychange', onVis);
  function setActive() { const a = visible && !document.hidden; if (a !== active) { active = a; if (a) { lastT = 0; wake(); } } }
  window.addEventListener('resize', resize);
  resize();
  if (!world) { W = W || 800; H = H || 600; buildAll(3); refit(true); }

  function pointOf(q) {
    const r = wrap.getBoundingClientRect(); const s = { x: 0, y: 0, z: 0 };
    if (q && q.racer != null) { const R = getRacer(q.racer); if (!R) return null; proj(R.root.position.x, R.root.position.y + 1.2, R.root.position.z, s); }
    else if (q && q.space != null) { const f = world.frames[clamp(q.space | 0, 0, N - 1)]; proj(f.pos.x, f.pos.y + 0.5, f.pos.z, s); }
    else return null;
    return { x: r.left + s.x, y: r.top + s.y };
  }
  function dispose() {
    active = false; if (raf) cancelAnimationFrame(raf); raf = 0;
    ro && ro.disconnect(); io && io.disconnect();
    document.removeEventListener('visibilitychange', onVis); window.removeEventListener('resize', resize);
    for (const t of tweens.splice(0)) t.res();
    for (const R of [...racers.values()]) { R.mat.dispose(); R.ringMat.dispose(); }
    racers.clear();
    for (const t of tokens.values()) for (const g of t.geos) g && g.dispose();
    if (world) world.dispose();
    for (const d of disposables) { try { d.dispose(); } catch { /* */ } }
    for (const m of Object.values(fxMats)) m.dispose();
    disposeGeoCache(); geoCache.clear();
    renderer.dispose(); try { renderer.forceContextLoss(); } catch { /* */ }
    wrap.remove();
  }

  // funzione di verifica: N lanci veri (stessa funzione di cinematica, stessa catena di trasformazioni)
  function verifyDie(n = 200) {
    let ok = 0; const fail = [];
    for (let i = 0; i < n; i++) {
      const value = 1 + (i % 6), seed = 77 + i * 104729;
      const from = new THREE.Vector3(world.slab.cx + (i % 7), 1, world.slab.cz);
      const sp = pickDieSpot(from, [], seed, false) || { x: 0, y: 0, z: 0 };
      const th = makeThrow({ start: { x: from.x, y: 3.5, z: from.z }, end: { x: sp.x, y: 0, z: sp.z }, value, seed, size: 1.7, reduced: i % 4 === 0 });
      const g = new THREE.Group(); g.add(new THREE.Mesh(dieGeo.body, mats.lit)); g.scale.setScalar(1.7);
      const s = th.at(th.dur); g.position.set(s.x, s.y, s.z); g.quaternion.copy(s.q);
      const info = settleInfo({ g, value, th });
      if (info.ok && info.flat > 0.9999 && Math.abs(s.y - 0.85) < 1e-3) ok++; else fail.push({ i, value, top: info.top, flat: info.flat, y: s.y });
      // a meta' lancio il dado non deve mai stare sotto il suolo
      for (let q = 0; q <= 20; q++) { const m = th.at(th.dur * q / 20); if (m.y < 0.84) { fail.push({ i, value, why: 'sotto il suolo', y: m.y }); break; } }
    }
    return { ok, total: n, fail: fail.slice(0, 5) };
  }

  const api = {
    usingWebGL: true,
    setState, rollDie, playStep, focus, follow, setHighlights, pointOf, fit, resize, dispose,
    setLang(l) { lang = l || lang; updateLabelText(); updateRacerChips(); wake(); },
    setYou(s) { you = s; dirty = true; wake(); },
    zoomBy(f) { touch(); const r = wrap.getBoundingClientRect(); zoomAt(f, r.left + r.width / 2, r.top + r.height / 2); },
    _debug: {
      verifyDie, cam: cs, world: () => world, racers, spots: () => world.landmarks.map((l) => l.id),
      setCam(o) { userLock = true; swayOn = false; Object.assign(cs, o); dirty = true; wake(); },
      frameAll() { draw(); },
      // avanza a mano il tempo (per i test senza rAF affidabile)
      pump(sec) { let ts = lastT || performance.now(); const n = Math.ceil(sec * FPS); for (let i = 0; i < n; i++) { ts += 1000 / FPS; if (raf) { cancelAnimationFrame(raf); raf = 0; } frame(ts); } },
      state: () => ({ racers: racers.size, rows: rowsNow, n: N, zoom: cs.zoom, px, tweens: tweens.length, dice: activeDice }),
    },
  };
  function draw() { applyCam(); renderer.render(scene, cam); updateOverlay(); }
  return api;
}
