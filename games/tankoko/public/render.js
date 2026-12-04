// TanKoKo: rendering 3D low-poly con three.js (ortografica inclinata). Nessun addon: geometrie unite a mano.
import * as THREE from '/vendor/three/three.module.min.js';

const P = window.PonPhys;
const TAU = Math.PI * 2;
const PU_NAMES = ['rocket', 'triple', 'pinball', 'laser', 'shield', 'turbo', 'bigmine'];
export const PU_COLORS = { rocket: '#ff6b6b', triple: '#ffd43b', pinball: '#5ad1ff', laser: '#ff6b9a', shield: '#63e6a5', turbo: '#ffa94d', bigmine: '#a37cf0' };

// finestra visibile (celle) per le mappe grandi: oltre BIG_W x BIG_H la telecamera segue un punto
export const WIN = { w: 24, h: 14, bigW: 26, bigH: 16 };

// ------------------------------------------------------------------ icone pixel art dei power-up (16x16)
const ICONS = {
  rocket: [['#e8e4ff', 3, 6, 9, 4], ['#ff6b6b', 3, 6, 6, 4], ['#fff4d6', 12, 7, 2, 2], ['#ffd43b', 2, 3, 4, 3], ['#ffd43b', 2, 10, 4, 3], ['#ffa94d', 0, 7, 3, 2]],
  triple: [['#fff4d6', 1, 7, 11, 2], ['#fff4d6', 1, 2, 10, 2], ['#fff4d6', 1, 12, 10, 2], ['#ffd43b', 12, 6, 3, 4], ['#ffd43b', 11, 1, 3, 4], ['#ffd43b', 11, 11, 3, 4]],
  pinball: [['#5ad1ff', 5, 2, 6, 12], ['#5ad1ff', 2, 5, 12, 6], ['#5ad1ff', 3, 3, 10, 10], ['#fff4d6', 5, 5, 3, 3], ['#2b9fd6', 8, 10, 4, 3]],
  laser: [['#6a6a88', 0, 4, 4, 8], ['#ff6b9a', 4, 6, 12, 4], ['#fff4d6', 4, 7, 12, 2]],
  shield: [['#63e6a5', 2, 2, 12, 7], ['#63e6a5', 3, 9, 10, 2], ['#63e6a5', 5, 11, 6, 2], ['#7af0b8', 7, 13, 2, 1], ['#fff4d6', 6, 4, 4, 5], ['#2fb574', 2, 2, 12, 1]],
  turbo: [['#ffd43b', 8, 0, 4, 3], ['#ffd43b', 6, 3, 4, 3], ['#ffd43b', 4, 6, 8, 3], ['#ffd43b', 6, 9, 4, 3], ['#ffa94d', 4, 12, 4, 3], ['#fff4d6', 8, 1, 2, 2]],
  bigmine: [['#44445a', 4, 4, 8, 8], ['#44445a', 3, 5, 10, 6], ['#44445a', 7, 1, 2, 3], ['#44445a', 7, 12, 2, 3], ['#44445a', 1, 7, 3, 2], ['#44445a', 12, 7, 3, 2], ['#ff6b6b', 6, 6, 4, 4], ['#a37cf0', 4, 4, 2, 2]],
};
const iconCache = {};
export function puIconCanvas(type) {
  if (iconCache[type]) return iconCache[type];
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  for (const [col, x, y, w, h] of ICONS[type] || []) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  iconCache[type] = c;
  return c;
}
const iconUrls = {};
export function puIconUrl(type) { return iconUrls[type] || (iconUrls[type] = puIconCanvas(type).toDataURL()); }

// ------------------------------------------------------------------ geometrie: scatole con colori per vertice
const SHADE = { py: 1, ny: 0.5, px: 0.84, nx: 0.7, pz: 0.92, nz: 0.76 };
const FACES = [
  ['px', [1, 0, 0], [0, 1, 0], [0, 0, 1]], ['nx', [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  ['py', [0, 1, 0], [0, 0, 1], [1, 0, 0]], ['ny', [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ['pz', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['nz', [0, 0, -1], [0, 1, 0], [1, 0, 0]],
];
const tmpC = new THREE.Color();
// boxes: [cx, cy, cz, w, h, d, colore, ruotaY?]
function mergeBoxes(boxes) {
  const pos = [], nor = [], col = [], idx = [];
  for (const b of boxes) {
    const [cx, cy, cz, w, h, d, color, rot] = b;
    tmpC.set(color);
    const half = [w / 2, h / 2, d / 2];
    const cs = rot ? Math.cos(rot) : 1, sn = rot ? Math.sin(rot) : 0;
    for (const [name, n, u, v] of FACES) {
      const base = pos.length / 3;
      const m = SHADE[name];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        let x = cx, y = cy, z = cz;
        const lx = n[0] * half[0] + u[0] * half[0] * su + v[0] * half[0] * sv;
        const ly = n[1] * half[1] + u[1] * half[1] * su + v[1] * half[1] * sv;
        const lz = n[2] * half[2] + u[2] * half[2] * su + v[2] * half[2] * sv;
        x += lx * cs + lz * sn; y += ly; z += -lx * sn + lz * cs;
        pos.push(x, y, z);
        nor.push(n[0] * cs + n[2] * sn, n[1], -n[0] * sn + n[2] * cs);
        col.push(tmpC.r * m, tmpC.g * m, tmpC.b * m);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
const scaleBoxes = (list, s) => list.map(([x, y, z, w, h, d, c, r]) => [x * s, y * s, z * s, w * s, h * s, d * s, c, r]);

// ------------------------------------------------------------------ modelli dei carri (avanti = +X)
// slot: tint (colorato col giocatore), fixed, glow (luminoso) per lo scafo; t* per la torretta
function tankModel(et, arm) {
  const M = { tint: [], fixed: [], glow: [], tTint: [], tFixed: [], tGlow: [] };
  const tracks = (len, col, y = 0.14, off = 0.34, ww = 0.16) => {
    for (const s of [-1, 1]) {
      M.fixed.push([0, y, s * off, len, 0.26, ww, col]);
      for (let i = -2; i <= 2; i++) M.fixed.push([i * len * 0.2, y + 0.14, s * off, len * 0.09, 0.05, ww + 0.02, '#555568']);
    }
  };
  if (!et) { // carro del giocatore: colore dell'avatar
    M.tint.push([0, 0.27, 0, 0.78, 0.24, 0.54, '#ffffff'], [0.38, 0.23, 0, 0.14, 0.16, 0.46, '#e8e8e8'], [-0.4, 0.3, 0, 0.1, 0.16, 0.5, '#d0d0d0']);
    tracks(0.92, '#2c2c3a');
    M.fixed.push([-0.34, 0.62, 0.22, 0.035, 0.5, 0.035, '#3a3a48']);
    M.tint.push([-0.34, 0.8, 0.3, 0.035, 0.16, 0.16, '#ffffff']);
    M.tTint.push([0, 0.5, 0, 0.44, 0.22, 0.4, '#ffffff'], [-0.12, 0.5, 0, 0.14, 0.26, 0.44, '#e0e0e0']);
    M.tFixed.push([0.4, 0.52, 0, 0.58, 0.11, 0.11, '#3a3a48'], [0.7, 0.52, 0, 0.1, 0.15, 0.15, '#22222c'], [0.02, 0.64, 0.05, 0.14, 0.05, 0.14, '#565668']);
    return M;
  }
  const boss = et.startsWith('boss');
  const base = boss ? et.replace('boss', '') : null;
  const kind = boss ? { 1: 'shambler', 2: 'spitter', 3: 'beamer' }[base] : et;
  switch (kind) {
    case 'shambler':
      M.fixed.push([0, 0.27, 0, 0.8, 0.3, 0.6, '#5f8f3c'], [0.38, 0.2, 0, 0.1, 0.14, 0.5, '#4a7230']);
      for (const z of [-0.2, -0.07, 0.07, 0.2]) M.fixed.push([0.45, 0.16, z, 0.08, 0.1, 0.05, '#e9e5a8']); // denti
      tracks(0.9, '#27382a');
      M.tFixed.push([-0.02, 0.52, 0, 0.46, 0.24, 0.42, '#6faa4a'], [-0.14, 0.7, 0.1, 0.18, 0.14, 0.2, '#527e36'], [0.36, 0.38, 0.27, 0.5, 0.1, 0.1, '#4a7a30'], [0.36, 0.38, -0.27, 0.5, 0.1, 0.1, '#4a7a30'], [0.64, 0.38, 0.27, 0.1, 0.14, 0.14, '#e9e5a8'], [0.64, 0.38, -0.27, 0.1, 0.14, 0.14, '#e9e5a8']);
      M.tGlow.push([0.24, 0.58, 0.12, 0.06, 0.1, 0.1, '#d6ff3d'], [0.24, 0.58, -0.12, 0.06, 0.1, 0.1, '#d6ff3d']);
      break;
    case 'spitter':
      M.fixed.push([0, 0.27, 0, 0.78, 0.26, 0.56, '#7a4fb5'], [-0.3, 0.46, 0, 0.3, 0.2, 0.4, '#a06bdc']);
      tracks(0.9, '#2a2140');
      M.tFixed.push([0, 0.5, 0, 0.42, 0.22, 0.38, '#8d5cc9'], [0.38, 0.5, 0, 0.5, 0.15, 0.15, '#4b2f78'], [-0.06, 0.7, 0, 0.26, 0.2, 0.26, '#b987f0']);
      M.tGlow.push([0.66, 0.5, 0, 0.08, 0.2, 0.2, '#9dff5a'], [0.14, 0.6, 0.2, 0.05, 0.07, 0.07, '#9dff5a'], [0.14, 0.6, -0.2, 0.05, 0.07, 0.07, '#9dff5a']);
      if (base === '2') M.tFixed.push([0.4, 0.5, 0.2, 0.5, 0.12, 0.12, '#4b2f78'], [0.4, 0.5, -0.2, 0.5, 0.12, 0.12, '#4b2f78']);
      break;
    case 'bloater':
      M.fixed.push([0, 0.32, 0, 0.82, 0.38, 0.82, '#8fb04a'], [0, 0.6, 0, 0.62, 0.26, 0.62, '#a4c458'], [0, 0.8, 0, 0.36, 0.16, 0.36, '#bcd86a']);
      tracks(0.8, '#2b3a22', 0.14, 0.4, 0.14);
      M.glow.push([0.3, 0.5, 0.28, 0.12, 0.12, 0.12, '#ff5a3d'], [-0.2, 0.62, -0.3, 0.12, 0.12, 0.12, '#ff5a3d'], [0.05, 0.9, 0.1, 0.1, 0.1, 0.1, '#ffb347'], [-0.35, 0.4, 0.3, 0.1, 0.1, 0.1, '#ffb347'], [0.38, 0.62, -0.2, 0.1, 0.1, 0.1, '#ff5a3d']);
      M.tGlow.push([0.3, 0.7, 0.1, 0.08, 0.1, 0.1, '#ffee55'], [0.3, 0.7, -0.1, 0.08, 0.1, 0.1, '#ffee55']);
      break;
    case 'charger':
      M.fixed.push([0, 0.22, 0, 1.0, 0.22, 0.56, '#5a2f78'], [0.42, 0.18, 0, 0.2, 0.14, 0.48, '#44245c'], [-0.1, 0.4, 0, 0.5, 0.16, 0.44, '#6c3a8e']);
      tracks(0.98, '#241a34', 0.12, 0.33, 0.14);
      M.tFixed.push([0.52, 0.36, 0.22, 0.4, 0.09, 0.09, '#ebe3c4'], [0.52, 0.36, -0.22, 0.4, 0.09, 0.09, '#ebe3c4'], [0.74, 0.44, 0.22, 0.12, 0.09, 0.09, '#ebe3c4'], [0.74, 0.44, -0.22, 0.12, 0.09, 0.09, '#ebe3c4']);
      M.tGlow.push([0.4, 0.5, 0.12, 0.06, 0.08, 0.1, '#ff3b3b'], [0.4, 0.5, -0.12, 0.06, 0.08, 0.1, '#ff3b3b']);
      break;
    case 'beamer':
      M.fixed.push([0, 0.18, 0, 0.84, 0.36, 0.84, '#3a2f5a'], [0, 0.4, 0, 0.6, 0.1, 0.6, '#52408a']);
      for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) M.fixed.push([x, 0.1, z, 0.14, 0.2, 0.14, '#241c3c']);
      M.tFixed.push([0, 0.66, 0, 0.46, 0.3, 0.46, '#5b47a0'], [-0.2, 0.9, 0.14, 0.08, 0.22, 0.04, '#7a64c4'], [-0.2, 0.9, -0.14, 0.08, 0.22, 0.04, '#7a64c4'], [0.3, 0.66, 0, 0.3, 0.14, 0.14, '#3a2f5a']);
      M.tGlow.push([0.5, 0.66, 0, 0.1, 0.2, 0.2, '#5ae8ff'], [0.2, 0.76, 0, 0.06, 0.06, 0.34, '#ff6bd6']);
      break;
    default: break;
  }
  if (boss) {
    M.tFixed.push([0, 1.0, 0.18, 0.1, 0.22, 0.1, '#e03a5a'], [0, 1.0, -0.18, 0.1, 0.22, 0.1, '#e03a5a'], [0, 1.1, 0, 0.1, 0.3, 0.1, '#e03a5a']);
    M.tGlow.push([0.3, 0.8, 0.14, 0.08, 0.1, 0.1, '#ff3b3b'], [0.3, 0.8, -0.14, 0.08, 0.1, 0.1, '#ff3b3b']);
  }
  if (arm) {
    M.fixed.push([0, 0.45, 0, 0.5, 0.06, 0.62, '#9a9ab0'], [0.3, 0.32, 0, 0.08, 0.2, 0.64, '#8a8aa0']);
    M.tFixed.push([0, 0.66, 0, 0.3, 0.05, 0.46, '#a8a8c0']);
  }
  return M;
}

// ------------------------------------------------------------------ renderer
export function createRenderer(container) {
  let gl;
  try {
    gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  gl.setPixelRatio(1); // pixel art 3D: si disegna a bassa risoluzione e il CSS ingrandisce a pixel netti
  gl.domElement.style.imageRendering = 'pixelated';
  const gfx = { px: 'normal', low: false };
  const PX_TARGET = { chunky: 360, normal: 490, fine: 760 }; // pixel interni sul lato lungo dell'arena
  let pxSize = 1;
  gl.setClearColor(0x1b1438);
  container.appendChild(gl.domElement);
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xfff1dd, 0x4a3d86, 1.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(-5, 12, 6);
  scene.add(sun);
  const cam = new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 100);

  const matFixed = new THREE.MeshLambertMaterial({ vertexColors: true });
  const matGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const tintMats = new Map();
  const tintMat = (hex) => { let m = tintMats.get(hex); if (!m) { m = new THREE.MeshLambertMaterial({ vertexColors: true, color: hex }); tintMats.set(hex, m); } return m; };

  // ---- stato della mappa
  let map = null, W = 22, H = 13;
  const world = new THREE.Group();
  scene.add(world);
  let floorTex = null, floorMesh = null, decalTex = null, decalCtx = null, decalMesh = null, decalDirty = false, decalFade = 0;
  let TS = 32, DS = 24; // dimensione texel per cella (ridotta sulle mappe grandi)
  const wallGeo = {
    1: mergeBoxes([[0.5, 0.5, 0.5, 1, 1, 1, '#e9dcba'], [0.5, 1.02, 0.5, 1.06, 0.1, 1.06, '#fff2d0'], [0.5, 0.12, 0.5, 1.03, 0.2, 1.03, '#cbb98f']]),
    2: mergeBoxes([[0.5, 0.25, 0.5, 1, 0.5, 1, '#9fd3bd'], [0.5, 0.52, 0.5, 1.04, 0.06, 1.04, '#c5efdc']]),
    3: mergeBoxes([[0.5, 0.4, 0.5, 1, 0.8, 1, '#d9783a'], [0.5, 0.2, 0.5, 1.02, 0.05, 1.02, '#a9511f'], [0.5, 0.45, 0.5, 1.02, 0.05, 1.02, '#a9511f'], [0.5, 0.7, 0.5, 1.02, 0.05, 1.02, '#a9511f'], [0.5, 0.82, 0.5, 1.04, 0.05, 1.04, '#f09a5c']]),
    5: mergeBoxes([[0.5, 0.5, 0.5, 1, 1, 1, '#c0304a'], [0.5, 1.02, 0.5, 1.06, 0.1, 1.06, '#ff6b7e'], [0.5, 0.5, 0.5, 1.03, 0.14, 1.03, '#2a1020']]),
  };
  const wallMesh = {};
  for (const k of [1, 2, 3, 5]) {
    const m = new THREE.InstancedMesh(wallGeo[k], matFixed, 1800);
    m.count = 0;
    m.frustumCulled = false;
    world.add(m);
    wallMesh[k] = m;
  }

  // pseudo-casuale deterministico per cella (crepe, macchie)
  const hash = (x, y, k) => { let n = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  function paintFloor() {
    const c = floorTex.image, g = c.getContext('2d');
    const gr = map.g; // righe di caratteri (se presenti): ',' fuori, 'G' cancello, 'T' torretta
    const zom = !!map.zombie;
    // anello esterno: distanza dall'arena (per scurire e nebbia)
    let ax0 = 0, ay0 = 0, ax1 = W - 1, ay1 = H - 1;
    if (zom && gr) {
      ax0 = W; ay0 = H; ax1 = -1; ay1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (gr[y][x] !== ',' && gr[y][x] !== 'Z') { ax0 = Math.min(ax0, x); ax1 = Math.max(ax1, x); ay0 = Math.min(ay0, y); ay1 = Math.max(ay1, y); }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = map.t[y * W + x];
        const ch = gr ? gr[y][x] : '';
        const even = (x + y) % 2 === 0;
        const px = x * TS, py = y * TS, u = TS / 32;
        if (ch === ',' || ch === 'Z') { // terreno esterno: fango verde-marcio con crepe
          const d = Math.max(ax0 - x, x - ax1, ay0 - y, y - ay1);
          g.fillStyle = even ? '#2b3320' : '#313a24';
          g.fillRect(px, py, TS, TS);
          g.fillStyle = 'rgba(88,110,40,.22)';
          for (let i = 0; i < 3; i++) g.fillRect(px + hash(x, y, i) * (TS - 8 * u), py + hash(x, y, i + 5) * (TS - 6 * u), 8 * u, 4 * u);
          g.strokeStyle = 'rgba(10,14,6,.55)'; g.lineWidth = Math.max(1, u * 1.5);
          g.beginPath();
          let cx = px + hash(x, y, 9) * TS, cy = py + hash(x, y, 10) * TS;
          g.moveTo(cx, cy);
          for (let i = 0; i < 3; i++) { cx += (hash(x, y, 20 + i) - 0.5) * TS * 0.7; cy += (hash(x, y, 30 + i) - 0.5) * TS * 0.7; g.lineTo(cx, cy); }
          g.stroke();
          g.fillStyle = `rgba(6,10,4,${0.12 + 0.13 * Math.min(2, d - 1 < 0 ? 0 : d - 1)})`;
          g.fillRect(px, py, TS, TS);
          continue;
        }
        g.fillStyle = even ? '#33295f' : '#3a3069';
        g.fillRect(px, py, TS, TS);
        g.fillStyle = 'rgba(255,255,255,.04)';
        g.fillRect(px, py, TS, Math.max(1, 2 * u)); g.fillRect(px, py, Math.max(1, 2 * u), TS);
        if (v === 4) {
          g.fillStyle = '#17306a'; g.fillRect(px, py, TS, TS);
          g.fillStyle = '#2a58a8';
          const o = ((x * 7 + y * 3) % 5) * 3;
          g.fillRect(px + 4 * u + (o % 7) * u, py + 8 * u, 10 * u, 3 * u); g.fillRect(px + 14 * u, py + (20 - o % 5) * u, 12 * u, 3 * u);
          g.fillStyle = '#0e2048'; g.fillRect(px, py + TS - 3 * u, TS, 3 * u);
        }
        if (ch === 'G') { // cancello: strisce di pericolo
          g.save(); g.beginPath(); g.rect(px, py, TS, TS); g.clip();
          g.fillStyle = '#2a2236'; g.fillRect(px, py, TS, TS);
          g.fillStyle = '#e8b422';
          for (let i = -TS; i < TS * 2; i += TS / 2) { g.beginPath(); g.moveTo(px + i, py + TS); g.lineTo(px + i + TS / 4, py + TS); g.lineTo(px + i + TS / 4 + TS, py); g.lineTo(px + i + TS, py); g.closePath(); g.fill(); }
          g.fillStyle = 'rgba(20,10,40,.28)'; g.fillRect(px, py, TS, TS);
          g.restore();
        } else if (ch === 'T') { // punto torretta: cerchio crepato
          g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = Math.max(1, 2 * u);
          g.beginPath(); g.arc(px + TS / 2, py + TS / 2, TS * 0.38, 0, TAU); g.stroke();
          g.strokeStyle = 'rgba(8,4,28,.5)';
          g.beginPath(); g.moveTo(px + TS * 0.2, py + TS * 0.3); g.lineTo(px + TS * 0.5, py + TS * 0.5); g.lineTo(px + TS * 0.45, py + TS * 0.8); g.moveTo(px + TS * 0.5, py + TS * 0.5); g.lineTo(px + TS * 0.82, py + TS * 0.6); g.stroke();
        }
      }
    }
    // ombre morbide accanto ai muri (la luce arriva da in alto a sinistra)
    g.fillStyle = 'rgba(8,4,28,.34)';
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = map.t[y * W + x];
        if (v !== 1 && v !== 3 && v !== 5 && v !== 2) continue;
        const sz = (v === 2 ? 7 : 12) * TS / 32;
        g.fillRect((x + 1) * TS, y * TS + sz, sz, TS);
        g.fillRect(x * TS + sz, (y + 1) * TS, TS, sz);
      }
    }
    if (zom) { // vignettatura: nebbia verso il bordo esterno
      const gg = g.createRadialGradient(W * TS / 2, H * TS / 2, Math.min(W, H) * TS * 0.28, W * TS / 2, H * TS / 2, Math.hypot(W, H) * TS * 0.5);
      gg.addColorStop(0, 'rgba(10,20,6,0)'); gg.addColorStop(1, 'rgba(10,22,6,.5)');
      g.fillStyle = gg; g.fillRect(0, 0, W * TS, H * TS);
    }
    floorTex.needsUpdate = true;
  }
  function rebuildWalls() {
    const d = new THREE.Object3D();
    const cnt = { 1: 0, 2: 0, 3: 0, 5: 0 };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = map.t[y * W + x];
        const m = wallMesh[v];
        if (!m) continue;
        d.position.set(x, 0, y);
        d.updateMatrix();
        m.setMatrixAt(cnt[v], d.matrix);
        const sh = 0.92 + ((x * 13 + y * 7) % 9) * 0.02;
        tmpC.setRGB(sh, sh, sh);
        m.setColorAt(cnt[v], tmpC);
        cnt[v]++;
      }
    }
    for (const k of [1, 2, 3, 5]) {
      wallMesh[k].count = cnt[k];
      wallMesh[k].instanceMatrix.needsUpdate = true;
      if (wallMesh[k].instanceColor) wallMesh[k].instanceColor.needsUpdate = true;
    }
  }

  // ---- oggetti dinamici: carri
  const tanks = new Map();
  const blobs = [];
  const blobGeo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x0a0620, transparent: true, opacity: 0.38, depthWrite: false });
  const shieldGeo = new THREE.IcosahedronGeometry(0.62, 1);
  const shieldMat = new THREE.MeshBasicMaterial({ color: 0x63e6ff, transparent: true, opacity: 0.28, depthWrite: false });
  const spriteMats = {};
  const spriteMat = (type) => {
    if (spriteMats[type]) return spriteMats[type];
    const t = new THREE.CanvasTexture(puIconCanvas(type));
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    return (spriteMats[type] = new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  };
  const modelCache = new Map();
  function modelGeos(et, arm) {
    const key = (et || 'p') + (arm ? 'a' : '');
    let m = modelCache.get(key);
    if (m) return m;
    const M = tankModel(et, arm);
    const boss = et && et.startsWith('boss');
    const sc = boss ? { boss1: 2.5, boss2: 2.1, boss3: 2.1 }[et] : 1;
    const mk = (list) => (list.length ? mergeBoxes(sc === 1 ? list : scaleBoxes(list, sc)) : null);
    m = { tint: mk(M.tint), fixed: mk(M.fixed), glow: mk(M.glow), tTint: mk(M.tTint), tFixed: mk(M.tFixed), tGlow: mk(M.tGlow), sc };
    modelCache.set(key, m);
    return m;
  }
  // fari (cono additivo che sfuma) e aloni degli occhi dei nemici per la modalita notte
  const coneGeo = (() => {
    const pos = [], col = [], idx = [], N = 12, L = 5.6, A = 0.4;
    pos.push(0, 0, 0); col.push(0.42, 0.38, 0.22);
    for (let i = 0; i <= N; i++) { const a = -A + (2 * A * i) / N; pos.push(Math.cos(a) * L, 0, Math.sin(a) * L); col.push(0, 0, 0); if (i) idx.push(0, i, i + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  })();
  const coneMat = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const glowSpriteMat = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    gr.addColorStop(0, 'rgba(190,255,90,.95)'); gr.addColorStop(0.4, 'rgba(120,255,60,.35)'); gr.addColorStop(1, 'rgba(120,255,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  })();
  const night = { on: false, k: 0 };
  function setNight(on) { night.on = !!on; }
  function makeTank(meta) {
    const g = modelGeos(meta.et, meta.arm);
    const root = new THREE.Group();
    const hull = new THREE.Group(), turret = new THREE.Group();
    const col = meta.hex || '#ffffff';
    const add = (grp, geo, mat) => { if (geo) { const m = new THREE.Mesh(geo, mat); grp.add(m); } };
    add(hull, g.tint, tintMat(col)); add(hull, g.fixed, matFixed); add(hull, g.glow, matGlow);
    add(turret, g.tTint, tintMat(col)); add(turret, g.tFixed, matFixed); add(turret, g.tGlow, matGlow);
    root.add(hull, turret);
    const blob = new THREE.Mesh(blobGeo, blobMat);
    blob.scale.setScalar((meta.r || 0.36) * 1.5);
    blob.position.y = 0.02;
    blob.visible = true; blobs.push(blob);
    root.add(blob);
    let cone = null, eye = null;
    if (!meta.et) { cone = new THREE.Mesh(coneGeo, coneMat); cone.position.set(0.5, 0.07, 0); cone.visible = false; cone.renderOrder = 1; turret.add(cone); }
    else { eye = new THREE.Sprite(glowSpriteMat); eye.scale.set(0.9, 0.9, 1); eye.position.set(0.3, 0.62, 0); eye.visible = false; turret.add(eye); }
    const shield = new THREE.Mesh(shieldGeo, shieldMat);
    shield.position.y = 0.4; shield.visible = false;
    shield.scale.setScalar(Math.max(1, (meta.r || 0.36) / 0.36));
    root.add(shield);
    const spr = new THREE.Sprite(spriteMat('rocket'));
    spr.scale.set(0.5, 0.5, 1); spr.position.y = 1.25; spr.visible = false;
    root.add(spr);
    world.add(root);
    return { root, hull, turret, shield, spr, cone, eye, puType: null, flash: 0, meta, wob: Math.random() * 6, lastTread: null };
  }
  function syncTanks(list, time) {
    const seen = new Set();
    for (const t of list) {
      let o = tanks.get(t.id);
      if (!o) { o = makeTank(t.meta); tanks.set(t.id, o); }
      seen.add(t.id);
      o.root.visible = true;
      let y = 0;
      const et = t.meta.et;
      if (et === 'shambler' || et === 'boss1') y = Math.abs(Math.sin(time * 6 + o.wob)) * 0.04;
      o.root.position.set(t.x, y, t.y);
      o.hull.rotation.y = -t.hull;
      o.turret.rotation.y = -t.aim;
      let s = 1;
      if (et === 'bloater') s = 1 + Math.sin(time * 5 + o.wob) * 0.06;
      if (o.flash > 0) s *= 1 + o.flash * 0.6;
      o.root.scale.setScalar(s);
      if (t.flags & 16 && et) o.root.position.x += Math.sin(time * 50) * 0.02; // trema durante il preavviso
      const blink = (t.flags & 256) && !(t.flags & 2) && Math.floor(time * 14) % 2 === 0;
      o.hull.visible = o.turret.visible = !blink;
      if (o.cone) o.cone.visible = night.k > 0.05;
      if (o.eye) o.eye.visible = night.k > 0.05;
      o.shield.visible = !!(t.flags & 2);
      if (o.shield.visible) o.shield.rotation.y = time * 2;
      if (t.pu) {
        const type = PU_NAMES[t.pu - 1];
        if (o.puType !== type) { o.puType = type; o.spr.material = spriteMat(type); }
        o.spr.visible = true;
        o.spr.position.y = 1.2 + Math.sin(time * 4) * 0.05;
      } else o.spr.visible = false;
      o.pose = { x: t.x, y: t.y, hull: t.hull };
    }
    for (const [id, o] of tanks) if (!seen.has(id)) o.root.visible = false;
  }
  function dropTank(id) { const o = tanks.get(id); if (o) { world.remove(o.root); tanks.delete(id); } }
  function resetTanks() { for (const id of [...tanks.keys()]) dropTank(id); }

  // ---- relitti (giocatori morti nelle ondate)
  const wreckGeoF = mergeBoxes([[0, 0.14, 0, 0.82, 0.24, 0.58, '#2e2a36'], [0.06, 0.3, 0.04, 0.42, 0.16, 0.36, '#3b3744'], [-0.3, 0.2, 0.2, 0.3, 0.12, 0.2, '#4a2f2a'], [0.3, 0.12, -0.26, 0.4, 0.1, 0.12, '#1c1a22']]);
  const wreckGeoT = mergeBoxes([[0.36, 0.28, 0.1, 0.14, 0.1, 0.34, '#ffffff'], [-0.2, 0.36, -0.1, 0.3, 0.05, 0.16, '#ffffff']]);
  const wrecks = new Map();
  const heartCol = document.createElement('canvas');
  function syncWrecks(list, time, dt) {
    const seen = new Set();
    for (const w of list) {
      seen.add(w.id);
      let o = wrecks.get(w.id);
      if (!o) {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(wreckGeoF, matFixed), new THREE.Mesh(wreckGeoT, tintMat(w.hex || '#ffffff')));
        g.rotation.y = (w.id * 2.3) % 6.28;
        world.add(g);
        o = { g, sm: 0 };
        wrecks.set(w.id, o);
      }
      o.g.position.set(w.x, 0, w.y);
      o.sm -= dt;
      if (o.sm <= 0 && !gfx.low) { o.sm = 0.14 + Math.random() * 0.1; spawn(w.x + rnd(-0.2, 0.2), 0.35, w.y + rnd(-0.2, 0.2), rnd(-0.1, 0.1), rnd(0.7, 1.2), rnd(-0.1, 0.1), rnd(0.9, 1.5), 0.2, 0.5, 0x6a6678, 0); }
      if (w.prog > 0 && Math.random() < 0.35) spawn(w.x + rnd(-0.4, 0.4), 0.3, w.y + rnd(-0.4, 0.4), 0, rnd(1, 2), 0, 0.5, 0.1, 0.01, 0x63e6a5, 0);
    }
    for (const [id, o] of wrecks) if (!seen.has(id)) { world.remove(o.g); wrecks.delete(id); }
  }

  // ---- proiettili, mine, casse
  const shellMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), 160);
  shellMesh.frustumCulled = false; shellMesh.count = 0;
  world.add(shellMesh);
  const shellOut = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: 0x120a2a }), 160);
  shellOut.frustumCulled = false; shellOut.count = 0; shellOut.renderOrder = -1;
  world.add(shellOut);
  const mineMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.34, 0.14, 8), new THREE.MeshLambertMaterial({ color: 0xffffff }), 40);
  mineMesh.frustumCulled = false; mineMesh.count = 0;
  world.add(mineMesh);
  const crateGeo = mergeBoxes([[0, 0.2, 0, 0.5, 0.4, 0.5, '#ffffff'], [0, 0.42, 0, 0.56, 0.06, 0.56, '#ffffff']]);
  const crates = [];
  const SHELL_COL = { n: 0xfff4d6, pb: 0x5ad1ff, rocket: 0xff7a3d, e: 0x9dff5a, b: 0xff4bd0 };
  const dummy = new THREE.Object3D();
  const col3 = new THREE.Color();
  function syncShells(list) {
    let n = 0;
    for (const s of list) {
      if (n >= 160) break;
      const k = s.kd;
      const big = k === 'rocket' ? 2.6 : k === 'b' ? 2.2 : 2.0;
      dummy.position.set(s.x, 0.42, s.y);
      dummy.rotation.set(0, -s.ang, 0);
      dummy.scale.set(s.r * big * (k === 'rocket' ? 1.9 : 1), s.r * big, s.r * big);
      dummy.updateMatrix();
      shellMesh.setMatrixAt(n, dummy.matrix);
      dummy.scale.multiplyScalar(1.45); dummy.position.y = 0.4; dummy.updateMatrix();
      shellOut.setMatrixAt(n, dummy.matrix);
      col3.setHex(SHELL_COL[k] || 0xffffff);
      shellMesh.setColorAt(n, col3);
      n++;
    }
    shellMesh.count = n; shellOut.count = n; shellOut.instanceMatrix.needsUpdate = true;
    shellMesh.instanceMatrix.needsUpdate = true;
    if (shellMesh.instanceColor) shellMesh.instanceColor.needsUpdate = true;
  }
  function syncMines(list, time) {
    let n = 0;
    for (const m of list) {
      if (n >= 40) break;
      dummy.position.set(m.x, 0.07, m.y);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(m.big ? 1.7 : 1);
      dummy.updateMatrix();
      mineMesh.setMatrixAt(n, dummy.matrix);
      const blink = m.armed ? (Math.floor(time * (m.fuse < 2 ? 14 : 4)) % 2 === 0) : false;
      col3.setHex(!m.armed ? 0x777790 : blink ? 0xff3b3b : 0x3a3a52);
      mineMesh.setColorAt(n, col3);
      n++;
    }
    mineMesh.count = n;
    mineMesh.instanceMatrix.needsUpdate = true;
    if (mineMesh.instanceColor) mineMesh.instanceColor.needsUpdate = true;
  }
  function syncCrates(list, time) {
    while (crates.length < list.length) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(crateGeo, tintMat('#ffffff'));
      const spr = new THREE.Sprite(spriteMat('rocket'));
      spr.scale.set(0.62, 0.62, 1); spr.position.y = 0.78;
      g.add(body, spr);
      world.add(g);
      crates.push({ g, body, spr, type: null });
    }
    crates.forEach((c, i) => {
      const p = list[i];
      c.g.visible = !!p;
      if (!p) return;
      if (c.type !== p.type) { c.type = p.type; c.body.material = tintMat(PU_COLORS[p.type]); c.spr.material = spriteMat(p.type); }
      c.g.position.set(p.x, 0.08 + Math.sin(time * 3 + p.x) * 0.04, p.y);
      c.g.rotation.y = time * 1.2 + p.y;
    });
  }

  // ---- linee (raggi, mirino, preavvisi)
  const lineGeo = new THREE.BoxGeometry(1, 0.02, 1);
  const lines = [];
  for (let i = 0; i < 28; i++) {
    const m = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
    m.visible = false; m.renderOrder = 2;
    world.add(m);
    lines.push(m);
  }
  function setLines(list) {
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i], l = list[i];
      if (!l) { m.visible = false; continue; }
      const dx = l.x2 - l.x1, dy = l.y2 - l.y1, len = Math.hypot(dx, dy);
      m.visible = len > 0.01;
      m.position.set((l.x1 + l.x2) / 2, l.h || 0.1, (l.y1 + l.y2) / 2);
      m.rotation.y = -Math.atan2(dy, dx);
      m.scale.set(len, l.h ? 1.5 : 1, l.w);
      m.material.color.setHex(l.color);
      m.material.opacity = l.a == null ? 1 : l.a;
    }
  }

  // ---- particelle (istanze) e anelli
  const NP = 700;
  const pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), NP);
  pMesh.frustumCulled = false; pMesh.count = 0;
  world.add(pMesh);
  const P_ = { n: 0, x: new Float32Array(NP), y: new Float32Array(NP), z: new Float32Array(NP), vx: new Float32Array(NP), vy: new Float32Array(NP), vz: new Float32Array(NP), life: new Float32Array(NP), max: new Float32Array(NP), s0: new Float32Array(NP), s1: new Float32Array(NP), rot: new Float32Array(NP), spin: new Float32Array(NP), g: new Float32Array(NP), col: new Uint32Array(NP) };
  function spawn(x, y, z, vx, vy, vz, life, s0, s1, color, grav) {
    if (P_.n >= NP || (gfx.low && !spawn.force)) return;
    const i = P_.n++;
    P_.x[i] = x; P_.y[i] = y; P_.z[i] = z; P_.vx[i] = vx; P_.vy[i] = vy; P_.vz[i] = vz; P_.life[i] = life; P_.max[i] = life;
    P_.s0[i] = s0; P_.s1[i] = s1; P_.col[i] = color; P_.g[i] = grav || 0; P_.rot[i] = Math.random() * 6; P_.spin[i] = (Math.random() - 0.5) * 10;
  }
  function stepParticles(dt) {
    let n = P_.n;
    for (let i = 0; i < n;) {
      P_.life[i] -= dt;
      if (P_.life[i] <= 0) {
        n--;
        for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'life', 'max', 's0', 's1', 'rot', 'spin', 'g', 'col']) P_[k][i] = P_[k][n];
        continue;
      }
      P_.vy[i] -= P_.g[i] * dt;
      P_.x[i] += P_.vx[i] * dt; P_.y[i] = Math.max(0.02, P_.y[i] + P_.vy[i] * dt); P_.z[i] += P_.vz[i] * dt;
      P_.rot[i] += P_.spin[i] * dt;
      const f = 1 - P_.life[i] / P_.max[i];
      const s = P_.s0[i] + (P_.s1[i] - P_.s0[i]) * f;
      dummy.position.set(P_.x[i], P_.y[i], P_.z[i]);
      dummy.rotation.set(P_.rot[i] * 0.6, P_.rot[i], 0);
      dummy.scale.setScalar(Math.max(0.001, s));
      dummy.updateMatrix();
      pMesh.setMatrixAt(i, dummy.matrix);
      col3.setHex(P_.col[i]);
      pMesh.setColorAt(i, col3);
      i++;
    }
    P_.n = n;
    pMesh.count = n;
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
  }
  const ringGeo = new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2);
  const rings = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.position.y = 0.08;
    world.add(m);
    rings.push({ m, t: 0, dur: 1, r: 1, active: false });
  }
  function ring(x, y, r, color, dur, start) {
    const o = rings.find((q) => !q.active) || rings[0];
    o.active = true; o.t = 0; o.dur = dur || 0.5; o.r = r; o.start = start == null ? 0.25 : start;
    o.m.position.x = x; o.m.position.z = y; o.m.material.color.setHex(color); o.m.visible = true;
  }
  function stepRings(dt) {
    for (const o of rings) {
      if (!o.active) continue;
      o.t += dt;
      const f = o.t / o.dur;
      if (f >= 1) { o.active = false; o.m.visible = false; continue; }
      o.m.scale.setScalar(Math.max(0.05, o.r * (o.start + f * (1 - o.start))));
      o.m.material.opacity = 0.9 * (1 - f);
    }
  }

  // ---- effetti
  const rnd = (a, b) => a + Math.random() * (b - a);
  const fx = {
    muzzle(x, y, ang, color) {
      for (let i = 0; i < 6; i++) {
        const a = ang + rnd(-0.35, 0.35), sp = rnd(1.5, 4);
        spawn(x, 0.45, y, Math.cos(a) * sp, rnd(0, 0.6), Math.sin(a) * sp, rnd(0.12, 0.25), 0.16, 0.02, i % 2 ? 0xffd43b : (color || 0xfff4d6), 0);
      }
    },
    boom(x, y, r, big, color) {
      const n = big ? 34 : 24;
      const cols = [0xffd43b, 0xffa94d, 0xff6b3d, 0x3a2f4a, 0xfff4d6];
      if (color) cols.splice(0, 3, color, color, 0xdfff7a);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = rnd(1.5, 5.5 + r * 1.5), up = rnd(1, 5);
        spawn(x, 0.3, y, Math.cos(a) * sp, up, Math.sin(a) * sp, rnd(0.45, 0.95), rnd(0.15, 0.34), 0.02, cols[(Math.random() * cols.length) | 0], 11);
      }
      for (let i = 0; i < 7; i++) {
        const a = Math.random() * TAU, d = Math.random() * r * 0.5;
        spawn(x + Math.cos(a) * d, 0.3, y + Math.sin(a) * d, 0, rnd(0.4, 1.4), 0, rnd(0.3, 0.55), rnd(0.5, 0.9) * (0.6 + r * 0.25), 0.05, 0xfff1b0, 0);
      }
      ring(x, y, r, color || 0xffd43b, 0.45);
      scorch(x, y, r * 0.45);
    },
    puff(x, y, color) { for (let i = 0; i < 5; i++) { const a = Math.random() * TAU; spawn(x, 0.4, y, Math.cos(a) * 1.5, rnd(0.3, 1.2), Math.sin(a) * 1.5, rnd(0.15, 0.3), 0.1, 0.01, color || 0xfff4d6, 4); } },
    trail(x, y, color) { spawn(x, 0.4, y, rnd(-0.2, 0.2), 0, rnd(-0.2, 0.2), 0.28, 0.1, 0.01, color || 0xfff4d6, 0); },
    spark(x, y, color) { for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, sp = rnd(1, 3); spawn(x, 0.5, y, Math.cos(a) * sp, rnd(0.5, 2), Math.sin(a) * sp, 0.3, 0.1, 0.01, color || 0xffffff, 6); } },
    ring,
    flash(id) { const o = tanks.get(id); if (o) o.flash = 0.18; },
  };
  let shakeAmp = 0;
  function shake(a) { if (reduce) return; shakeAmp = Math.min(0.5, Math.max(shakeAmp, a)); }

  // ---- decalcomanie (cingoli, bruciature)
  function tread(x, y, ang) {
    if (!decalCtx) return;
    const g = decalCtx;
    g.fillStyle = 'rgba(8,4,28,.34)';
    const c = Math.cos(ang), s = Math.sin(ang);
    for (const o of [-0.3, 0.3]) {
      const px = (x - s * o) * DS, py = (y + c * o) * DS;
      g.save(); g.translate(px, py); g.rotate(ang); const q = DS / 24; g.fillRect(-3 * q, -2 * q, 6 * q, 4 * q); g.restore();
    }
    decalDirty = true;
  }
  function scorch(x, y, r) {
    if (!decalCtx) return;
    const g = decalCtx;
    const grd = g.createRadialGradient(x * DS, y * DS, 1, x * DS, y * DS, r * DS * 1.3);
    grd.addColorStop(0, 'rgba(6,2,20,.5)'); grd.addColorStop(1, 'rgba(6,2,20,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x * DS, y * DS, r * DS * 1.3, 0, TAU); g.fill();
    decalDirty = true;
  }

  // ---- mappa, cancelli e telecamera
  const gates = []; // {cx,cz,dx,dz,flash,glow,mat,plane}
  const gateGeo = mergeBoxes([[0, 0.45, 0, 0.36, 0.9, 0.36, '#6b6482'], [0, 0.95, 0, 0.5, 0.12, 0.5, '#4a4460']]);
  const gateSignGeo = mergeBoxes([[0, 1.18, 0, 0.3, 0.26, 0.3, '#ffcf4a'], [0, 1.18, 0, 0.12, 0.3, 0.34, '#fff4c0']]);
  let gateTex = null;
  function gradTex() {
    if (gateTex) return gateTex;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,200,60,0)'); gr.addColorStop(0.55, 'rgba(255,200,60,.85)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    gateTex = new THREE.CanvasTexture(c);
    return gateTex;
  }
  const gateRoot = new THREE.Group();
  world.add(gateRoot);
  function buildGates(list) {
    for (const o of gates) { o.mat.dispose(); o.plane.material.dispose(); }
    gates.length = 0; gateRoot.clear();
    for (const q of list || []) {
      const dx = q.dx || 0, dy = q.dy || 0;
      const cx = Number.isInteger(q.x) ? q.x + 0.5 : q.x, cz = Number.isInteger(q.y) ? q.y + 0.5 : q.y;
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xb0a090 });
      const px = -dy, pz = dx; // perpendicolare all'ingresso
      const grp = new THREE.Group();
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(gateGeo, matFixed), sign = new THREE.Mesh(gateSignGeo, mat);
        post.position.set(cx + px * s * 1.75, 0, cz + pz * s * 1.75); sign.position.copy(post.position);
        grp.add(post, sign);
      }
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gradTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.2 }));
      plane.position.set(cx - dx * 0.2, 0.03, cz - dy * 0.2);
      plane.rotation.y = dy !== 0 ? (dy > 0 ? 0 : Math.PI) : (dx > 0 ? -Math.PI / 2 : Math.PI / 2);
      grp.add(plane);
      gateRoot.add(grp);
      gates.push({ cx, cz, dx, dz: dy, flash: 0, glow: 0, mat, plane, t: Math.random() * 6 });
    }
  }
  function stepGates(dt, time) {
    for (const g of gates) {
      g.flash = Math.max(0, g.flash - dt); g.glow = Math.max(0, g.glow - dt);
      const pulse = 0.5 + 0.5 * Math.sin(time * 4 + g.t);
      const f = Math.min(1, g.flash / 1.2), gl = Math.min(1, g.glow);
      g.plane.material.opacity = 0.16 + 0.1 * pulse + 0.7 * f + 0.35 * gl * pulse;
      const k = 0.65 + 0.35 * Math.max(f, gl * pulse);
      g.mat.color.setRGB(k, k * (0.85 + 0.15 * f), k * (0.55 + 0.45 * f));
    }
  }
  function gateFlash(i, big) {
    const g = gates[i];
    if (!g) return;
    g.flash = big ? 2 : 1.2;
    const rn = (a, b) => a + Math.random() * (b - a);
    for (let n = 0; n < (big ? 36 : 16); n++) { // polvere e nebbia verde
      const along = (Math.random() - 0.5) * 3.2, out = Math.random() * 1.5;
      const x = g.cx - g.dz * along - g.dx * out, y = g.cz + g.dx * along - g.dz * out;
      spawn(x, 0.3, y, -g.dx * rn(0.2, 1.2) + rn(-0.3, 0.3), rn(0.2, 0.8), -g.dz * rn(0.2, 1.2) + rn(-0.3, 0.3), rn(0.8, 1.6), 0.4, big ? 1.8 : 1.2, n % 3 ? 0x5d6b3c : 0x8a9a5a, -0.1);
    }
    if (big) for (let n = 0; n < 24; n++) { // detriti
      const a = Math.random() * TAU;
      spawn(g.cx, 0.5, g.cz, Math.cos(a) * rn(1, 4) + g.dx * 2, rn(2, 5), Math.sin(a) * rn(1, 4) + g.dz * 2, rn(0.6, 1.1), 0.22, 0.05, n % 2 ? 0xe9dcba : 0x6b6482, 12);
    }
  }
  function gateGlow(i, sec) { const g = gates[i]; if (g) g.glow = Math.max(g.glow, sec || 3); }

  function setMap(m) {
    const big = m.w > WIN.bigW || m.h > WIN.bigH;
    map = { w: m.w, h: m.h, t: Uint8Array.from(m.t), g: m.grid && m.grid.length === m.h ? m.grid : null, zombie: m.kind === 'zombie', big };
    W = m.w; H = m.h;
    TS = big ? 20 : 32; DS = big ? 14 : 24;
    if (floorMesh) { world.remove(floorMesh); floorTex.dispose(); }
    if (decalMesh) { world.remove(decalMesh); decalTex.dispose(); }
    const fc = document.createElement('canvas');
    fc.width = W * TS; fc.height = H * TS;
    floorTex = new THREE.CanvasTexture(fc);
    floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.magFilter = THREE.NearestFilter; floorTex.minFilter = THREE.LinearFilter;
    floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: floorTex }));
    floorMesh.position.set(W / 2, 0, H / 2);
    world.add(floorMesh);
    const dc = document.createElement('canvas');
    dc.width = W * DS; dc.height = H * DS;
    decalCtx = dc.getContext('2d');
    decalTex = new THREE.CanvasTexture(dc);
    decalTex.colorSpace = THREE.SRGBColorSpace;
    decalMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, depthWrite: false }));
    decalMesh.position.set(W / 2, 0.012, H / 2);
    world.add(decalMesh);
    buildGates(m.gates);
    paintFloor();
    rebuildWalls();
    P_.n = 0;
    focus.x = cur.x = W / 2; focus.y = cur.y = H / 2; cur.vx = cur.vy = 0;
    layout();
  }
  function setTile(x, y, v) {
    if (!map) return;
    map.t[y * W + x] = v;
    paintFloor();
    rebuildWalls();
  }

  // ---- telecamera: segue un punto (molla smorzata criticamente, zona morta di 1 cella)
  const view = { portrait: false, right: [1, 0], fwd: [0, -1], az: 0 };
  const EL = 0.96; // inclinazione (rad) della telecamera sul piano
  const focus = { x: 0, y: 0 }, cur = { x: 0, y: 0, vx: 0, vy: 0 }, camPos = { x: 0, y: 0 };
  const camOff = new THREE.Vector3();
  const lim = { rLo: 0, rHi: 0, fLo: 0, fHi: 0, Rmin: 0, Rmax: 0, Fmin: 0, Fmax: 0 };
  let vw = 1, vh = 1, padTop = 46, padBottom = 8;
  const forcePortrait = /[?&]forcePortrait=1/.test(location.search); // debug: layout verticale anche su finestra larga
  function layout() {
    const r = container.getBoundingClientRect();
    vw = Math.max(1, r.width); vh = Math.max(1, r.height);
    if (!map) { gl.setSize(vw, vh, false); return; }
    view.portrait = forcePortrait || vw / vh < 0.9;
    const az = view.portrait ? Math.PI / 2 : 0;
    view.az = az;
    view.right = [Math.cos(az), -Math.sin(az)];
    view.fwd = [-Math.sin(az), -Math.cos(az)];
    const cx = W / 2, cz = H / 2;
    const dist = 40;
    const ce = Math.cos(EL), se = Math.sin(EL);
    camOff.set(Math.sin(az) * ce * dist, se * dist, Math.cos(az) * ce * dist);
    cam.position.set(cx + camOff.x, camOff.y, cz + camOff.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(cx, 0, cz);
    cam.updateMatrixWorld();
    // estensioni da inquadrare (con muri alti) nello spazio della telecamera: tutta l'arena, o la finestra sulle mappe grandi
    const rx = view.right[0], rz = view.right[1];
    const ex = map.big ? WIN.w / 2 : W / 2, ez = map.big ? WIN.h / 2 : H / 2;
    let minR = 1e9, maxR = -1e9, minU = 1e9, maxU = -1e9;
    for (const x of [-ex, ex]) for (const z of [-ez, ez]) for (const y of [0, 1.1]) {
      const R_ = x * rx + z * rz;
      const U = (x * view.fwd[0] + z * view.fwd[1]) * se + y * ce;
      minR = Math.min(minR, R_); maxR = Math.max(maxR, R_); minU = Math.min(minU, U); maxU = Math.max(maxU, U);
    }
    const mar = 0.35;
    minR -= mar; maxR += mar; minU -= mar; maxU += mar;
    const availH = Math.max(80, vh - padTop - padBottom);
    // unità per pixel: la scala più piccola che fa stare tutto
    const upp = Math.max((maxR - minR) / vw, (maxU - minU) / availH);
    const halfW = (upp * vw) / 2;
    const midR = (minR + maxR) / 2, midU = (minU + maxU) / 2;
    const yc = padTop + availH / 2; // centro dell'area utile (in pixel dall'alto)
    cam.left = midR - halfW; cam.right = midR + halfW;
    cam.top = midU + yc * upp; cam.bottom = cam.top - vh * upp;
    cam.near = 0.1; cam.far = 120;
    cam.updateProjectionMatrix();
    R.scale = 1 / upp; // pixel per cella (sul piano)
    // dimensione del pixel: la finestra visibile deve risolversi in ~420-560 pixel interni sul lato lungo
    const arenaPx = Math.max((maxR - minR) / upp, 1);
    pxSize = Math.max(1, Math.round(arenaPx / (PX_TARGET[gfx.px] || 490)));
    gl.setSize(Math.max(1, Math.floor(vw / pxSize)), Math.max(1, Math.floor(vh / pxSize)), false);
    gl.domElement.style.width = '100%'; gl.domElement.style.height = '100%';
    // limiti per non mostrare mai oltre il bordo della mappa (coordinate R = destra, F = avanti)
    lim.rLo = cam.left; lim.rHi = cam.right; lim.fLo = cam.bottom / se; lim.fHi = cam.top / se;
    lim.Rmin = 1e9; lim.Rmax = -1e9; lim.Fmin = 1e9; lim.Fmax = -1e9;
    for (const x of [0, W]) for (const z of [0, H]) {
      const R_ = x * rx + z * rz, F_ = x * view.fwd[0] + z * view.fwd[1];
      lim.Rmin = Math.min(lim.Rmin, R_); lim.Rmax = Math.max(lim.Rmax, R_); lim.Fmin = Math.min(lim.Fmin, F_); lim.Fmax = Math.max(lim.Fmax, F_);
    }
    placeCam();
  }
  const clampAx = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  // posiziona la telecamera su `cur` (limitato alla mappa); solo traslazione: il frustum resta fisso
  function placeCam() {
    if (!map) return;
    let x = cur.x, z = cur.y;
    if (map.big) {
      const rx = view.right[0], rz = view.right[1], fx = view.fwd[0], fz = view.fwd[1];
      const R_ = clampAx(x * rx + z * rz, lim.Rmin - lim.rLo, lim.Rmax - lim.rHi);
      const F_ = clampAx(x * fx + z * fz, lim.Fmin - lim.fLo, lim.Fmax - lim.fHi);
      x = R_ * rx + F_ * fx; z = R_ * rz + F_ * fz;
    } else { x = W / 2; z = H / 2; }
    cam.position.set(x + camOff.x, camOff.y, z + camOff.z);
    cam.updateMatrixWorld();
    camPos.x = x; camPos.y = z;
  }
  function setFocus(x, y) { focus.x = x; focus.y = y; }
  function snapFocus(x, y) { focus.x = cur.x = x; focus.y = cur.y = y; cur.vx = cur.vy = 0; placeCam(); }
  const DEAD = 1, OMEGA = 5.5;
  function updateCamera(dt) {
    if (!map || !map.big) return;
    dt = Math.min(dt, 0.05);
    let ex = focus.x - cur.x, ey = focus.y - cur.y;
    const d = Math.hypot(ex, ey);
    const k = d > DEAD ? (d - DEAD) / d : 0; // zona morta: l'errore utile parte dopo 1 cella
    ex *= k; ey *= k;
    cur.vx += (OMEGA * OMEGA * ex - 2 * OMEGA * cur.vx) * dt; cur.vy += (OMEGA * OMEGA * ey - 2 * OMEGA * cur.vy) * dt;
    cur.x += cur.vx * dt; cur.y += cur.vy * dt;
    placeCam();
  }
  const R = {};
  const ro = new ResizeObserver(() => layout());
  ro.observe(container);

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  function worldToScreen(x, y, h) {
    v1.set(x, h || 0, y).project(cam);
    return { x: (v1.x * 0.5 + 0.5) * vw, y: (-v1.y * 0.5 + 0.5) * vh };
  }
  function screenToWorld(px, py) {
    const nx = (px / vw) * 2 - 1, ny = -(py / vh) * 2 + 1;
    v1.set(nx, ny, -1).unproject(cam); v2.set(nx, ny, 1).unproject(cam);
    const t = -v1.y / (v2.y - v1.y);
    return { x: v1.x + (v2.x - v1.x) * t, y: v1.z + (v2.z - v1.z) * t };
  }
  // angoli dello schermo proiettati a terra (per il rettangolo della minimappa)
  function visibleCorners() { return [[0, 0], [vw, 0], [vw, vh], [0, vh]].map(([x, y]) => screenToWorld(x, y)); }
  // direzione dello schermo (dx destra, dy giù) -> direzione nel mondo
  function screenDirToWorld(dx, dy) {
    const x = view.right[0] * dx - view.fwd[0] * dy, y = view.right[1] * dx - view.fwd[1] * dy;
    const m = Math.hypot(x, y) || 1;
    return { x: x / m, y: y / m, m: Math.hypot(dx, dy) };
  }
  // scostamento a terra (verso il basso dello schermo) per barre sotto il carro
  const downGround = () => [-view.fwd[0], -view.fwd[1]];

  let last = 0, shakeT = 0;
  function render(dt, time) {
    for (const o of tanks.values()) if (o.flash > 0) o.flash = Math.max(0, o.flash - dt);
    const wallDt = Math.min(1, (performance.now() - (night.t || performance.now())) / 1000); night.t = performance.now(); // tempo reale: a pochi fps la dissolvenza non rallenta
    night.k += ((night.on ? 1 : 0) - night.k) * Math.min(1, wallDt * 2);
    if (Math.abs(night.k) > 0.001 || night.on) {
      hemi.intensity = 1.55 - 1.15 * night.k; sun.intensity = 1.7 - 1.4 * night.k;
      if (floorMesh) floorMesh.material.color.setScalar(1 - 0.62 * night.k);
      if (decalMesh) decalMesh.material.opacity = 1;
    }
    stepGates(dt, time);
    updateCamera(dt);
    if (decalDirty) { decalTex.needsUpdate = true; decalDirty = false; }
    decalFade += dt;
    if (decalFade > 2 && decalCtx) { decalFade = 0; decalCtx.globalCompositeOperation = 'destination-out'; decalCtx.fillStyle = 'rgba(0,0,0,.02)'; decalCtx.fillRect(0, 0, W * DS, H * DS); decalCtx.globalCompositeOperation = 'source-over'; decalTex.needsUpdate = true; }
    stepParticles(dt);
    stepRings(dt);
    if (shakeAmp > 0.001) {
      shakeT += dt;
      shakeAmp *= Math.pow(0.02, dt);
      world.position.set((Math.random() - 0.5) * shakeAmp, 0, (Math.random() - 0.5) * shakeAmp);
    } else world.position.set(0, 0, 0);
    gl.render(scene, cam);
    last = time;
  }

  Object.assign(R, {
    gl, scene, setMap, setTile, layout, render, syncTanks, dropTank, resetTanks, syncShells, syncMines, syncCrates, setLines, fx, shake, tread,
    visibleCorners, setFocus, snapFocus, updateCamera, setNight, syncWrecks, gateFlash, gateGlow, gateInfo: (i) => gates[i] || null, WIN,
    gfx, setGfx(o) { Object.assign(gfx, o); for (const b of blobs) b.visible = !gfx.low; layout(); },
    worldToScreen, screenToWorld, screenDirToWorld, downGround, view, tanks, canvas: gl.domElement, setPad(t, b) { padTop = t; padBottom = b; layout(); },
    dispose() { ro.disconnect(); gl.dispose(); gl.domElement.remove(); },
    info() { return { calls: gl.info.render.calls, tris: gl.info.render.triangles, particles: P_.n, last }; },
  });
  // getter vivi (Object.assign li avrebbe valutati una sola volta)
  Object.defineProperties(R, { big: { get: () => !!(map && map.big) }, camPos: { get: () => camPos }, night: { get: () => night }, pxSize: { get: () => pxSize }, mapData: { get: () => map } });
  return R;
}
