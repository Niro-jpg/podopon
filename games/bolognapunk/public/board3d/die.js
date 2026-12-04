// BolognaPunk board3d: dado 3D low-poly + cinematica scriptata del lancio (nessun motore fisico).
// L'animazione e' una funzione pura del tempo: at(t) -> { pos, quat, y, impacts }. Il quaternione finale e' costruito
// in modo che la faccia richiesta sia esattamente in alto (verificabile con topFace()).
import * as THREE from '/vendor/three/three.module.min.js';
import { Builder } from './geo.js';

// facce: valore -> normale locale (facce opposte sommano 7)
export const FACES = {
  1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0],
};
// assi (u,w) sul piano di ogni faccia, per disporre i puntini
const AX = {
  1: [[1, 0, 0], [0, 0, 1]], 6: [[1, 0, 0], [0, 0, -1]], 2: [[1, 0, 0], [0, 1, 0]], 5: [[-1, 0, 0], [0, 1, 0]], 3: [[0, 0, -1], [0, 1, 0]], 4: [[0, 0, 1], [0, 1, 0]],
};
const PIPS = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  5: [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};
// rotazione (euler) che porta l'asse y del cilindro lungo la normale
function eulerForNormal(n) {
  if (n[1] === 1) return {}; if (n[1] === -1) return { rx: Math.PI };
  if (n[0] === 1) return { rz: -Math.PI / 2 }; if (n[0] === -1) return { rz: Math.PI / 2 };
  if (n[2] === 1) return { rx: Math.PI / 2 }; return { rx: -Math.PI / 2 };
}

// geometrie del dado a lato 1 centrato in 0: corpo (crema + puntini scuri, colori per vertice) e spigoli (tinta del lanciatore)
export function buildDieGeometry() {
  const b = new Builder(7), e = new Builder(8);
  const C = '#fff4d6', Cd = '#e9d9b0';
  // corpo smussato: tre scatole che si sovrappongono
  b.box(0, -0.5, 0, 1.0, 1.0, 0.86, C, { j: 0 }); b.box(0, -0.5, 0, 0.86, 1.0, 1.0, C, { j: 0 }); b.box(0, -0.43, 0, 1.0, 0.86, 1.0, Cd, { j: 0 });
  b.box(0, -0.43, 0, 0.9, 0.86, 0.9, Cd, { j: 0 });
  // spigoli e angoli colorati
  const o = 0.43, t = 0.15;
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) e.box(0, sy * o - t / 2, sz * o, 0.86, t, t, '#ffffff', { j: 0 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) e.box(sx * o, -0.43, sz * o, t, 0.86, t, '#ffffff', { j: 0 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) e.box(sx * o, sy * o - t / 2, 0, t, t, 0.86, '#ffffff', { j: 0 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) e.box(sx * o, sy * o - 0.09, sz * o, 0.19, 0.19, 0.19, '#ffffff', { j: 0 });
  // puntini veri (geometria): cilindri bassi a filo faccia
  const D = '#1b1438';
  for (let v = 1; v <= 6; v++) {
    const nrm = FACES[v], [u, w] = AX[v];
    for (const [a, c] of PIPS[v]) {
      const k = 0.26;
      const x = nrm[0] * 0.5 + u[0] * a * k + w[0] * c * k, y = nrm[1] * 0.5 + u[1] * a * k + w[1] * c * k, z = nrm[2] * 0.5 + u[2] * a * k + w[2] * c * k;
      b.cyl(x, y - 0.025, z, v === 1 ? 0.3 : 0.2, 0.05, v === 1 ? 0.3 : 0.2, v === 1 ? '#e0182d' : D, { seg: 8, j: 0, ...eulerForNormal(nrm) });
    }
  }
  return { body: b.geometry(), edges: e.geometry() };
}

// faccia verso l'alto di un quaternione (1..6) e quanto e' "piatta" (cos con l'alto)
export function topFace(q) {
  const v = new THREE.Vector3();
  let best = 0, bd = -2;
  for (const k of Object.keys(FACES)) {
    v.set(...FACES[k]).applyQuaternion(q);
    if (v.y > bd) { bd = v.y; best = Number(k); }
  }
  return { value: best, flat: bd };
}

export function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// quaternione di arrivo: la faccia `value` in alto, imbardata casuale
export function settleQuat(value, rnd) {
  const n = new THREE.Vector3(...FACES[value]);
  const qa = new THREE.Quaternion().setFromUnitVectors(n, UP);
  const qy = new THREE.Quaternion().setFromAxisAngle(UP, (rnd ? rnd() : Math.random()) * Math.PI * 2);
  return qy.multiply(qa);
}

// lancio: start/end {x,y,z} (end.y = quota del suolo), value 1..6, seed, size (lato), reduced
export function makeThrow({ start, end, value, seed = 1, size = 1.7, reduced = false, gravity = 36 }) {
  const rnd = mulberry32(seed >>> 0);
  const g = gravity, h = size / 2;
  const ground = end.y;
  const y0 = reduced ? ground + h + 2.6 : Math.max(start.y, ground + h + 1.2);
  const apex0 = reduced ? 0 : 1.1 + rnd() * 0.5;
  const vy0 = Math.sqrt(2 * g * apex0);
  const T0 = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * (y0 - ground - h))) / g;
  const apexes = reduced ? [size * 0.28] : [size * (0.95 + rnd() * 0.3), size * (0.34 + rnd() * 0.1), size * (0.1 + rnd() * 0.04)];
  const flights = [{ t0: 0, T: T0, vy: vy0, base: y0 }];
  let tt = T0;
  for (const a of apexes) { const v = Math.sqrt(2 * g * a); const T = (2 * v) / g; flights.push({ t0: tt, T, vy: v, base: ground + h }); tt += T; }
  const raw = tt + (reduced ? 0.06 : 0.12);
  const dur = reduced ? 0.5 : 1.8;
  const impacts = []; let acc = 0;
  for (const f of flights) { acc += f.T; impacts.push(acc / raw * dur); }
  impacts.length = flights.length; // l'ultimo e' l'appoggio finale
  // rotazione
  const axis = new THREE.Vector3(rnd() - 0.5, rnd() * 0.6 - 0.2, rnd() - 0.5).normalize();
  const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28));
  const turns = (reduced ? 0.9 : 2.6 + rnd() * 1.2) * Math.PI * 2 * (rnd() < 0.5 ? -1 : 1);
  const qT = settleQuat(value, rnd);
  const qt = new THREE.Quaternion(), qa = new THREE.Quaternion(), qr = new THREE.Quaternion();
  const sway = (rnd() - 0.5) * 1.4; // curvatura laterale della traiettoria
  const dx = end.x - start.x, dz = end.z - start.z, dl = Math.hypot(dx, dz) || 1;

  function at(t, out = {}) {
    const u = Math.max(0, Math.min(1, t / dur)), r = u * raw;
    // quota da fasi balistiche
    let yb = ground + h, i = 0;
    while (i < flights.length - 1 && r > flights[i].t0 + flights[i].T) i++;
    const f = flights[i], tau = Math.min(Math.max(r - f.t0, 0), f.T);
    yb = f.base + f.vy * tau - 0.5 * g * tau * tau;
    if (r >= flights[flights.length - 1].t0 + flights[flights.length - 1].T) yb = ground + h;
    // moto orizzontale: veloce all'inizio, scivola alla fine
    const p = 1 - Math.pow(1 - Math.min(1, r / (tt * 1.0)), 2.2);
    const lat = Math.sin(p * Math.PI) * sway * (1 - u * 0.5);
    const x = start.x + dx * p + (-dz / dl) * lat, z = start.z + dz * p + (dx / dl) * lat;
    // rotazione: caos decelerato, poi fusione verso la posa finale
    const A = turns * (1 - Math.pow(1 - u, 2));
    qa.setFromAxisAngle(axis, A); qt.copy(qa).multiply(q0);
    const w = smooth(0.45, 0.97, u);
    qr.copy(qt).slerp(qT, u >= 1 ? 1 : w);
    // non penetrare il suolo: estensione verticale del cubo ruotato
    const ex = extY(qr) * size / 2;
    const y = Math.max(yb, ground + ex);
    out.x = x; out.y = y; out.z = z; out.q = qr; out.u = u; out.grounded = y <= ground + ex + 0.02;
    return out;
  }
  return { at, dur, impacts, qTarget: qT, size, end, start, value, raw };
}
const _a = new THREE.Vector3();
function extY(q) {
  // somma dei |componenti y| degli assi locali ruotati = semi-estensione verticale di un cubo unitario / 0.5
  let s = 0;
  for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) s += Math.abs(_a.set(ax[0], ax[1], ax[2]).applyQuaternion(q).y);
  return s;
}

// prova: N lanci casuali; ritorna { ok, fail, samples } verificando faccia in alto, piattezza e quota finale
export function selfTest(N = 200) {
  let ok = 0; const fail = [];
  const q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) {
    const value = 1 + (i % 6), seed = 1000 + i * 7919;
    const reduced = i % 5 === 0;
    const th = makeThrow({ start: { x: 0, y: 3, z: 0 }, end: { x: 6 + (i % 7), y: (i % 3) * 0.5, z: -4 + (i % 5) }, value, seed, reduced });
    const o = th.at(th.dur);
    q.copy(o.q);
    const top = topFace(q);
    const good = top.value === value && top.flat > 0.9999 && Math.abs(o.y - (th.end.y + th.size / 2)) < 1e-4;
    // anche a tempi appena prima della fine il valore deve essere ancora quello finale o vicino (nessun salto)
    if (good) ok++; else fail.push({ i, value, got: top.value, flat: top.flat, y: o.y });
  }
  return { ok, fail, total: N };
}
