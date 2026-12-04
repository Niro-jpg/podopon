// BolognaPunk board3d: costruttore di geometrie low-poly fuse in una sola mesh (colori per vertice, ombreggiatura piatta).
import * as THREE from '/vendor/three/three.module.min.js';

const PRIM = {};
function make(kind, seg) {
  let g;
  if (kind === 'box') g = new THREE.BoxGeometry(1, 1, 1);
  else if (kind === 'cyl') g = new THREE.CylinderGeometry(0.5, 0.5, 1, seg || 8);
  else if (kind === 'cone') g = new THREE.ConeGeometry(0.5, 1, seg || 6);
  else if (kind === 'frus') g = new THREE.CylinderGeometry(0.28, 0.5, 1, seg || 6);
  else if (kind === 'dome') { g = new THREE.SphereGeometry(0.5, seg || 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); g.translate(0, -0.25, 0); g.scale(1, 2, 1); }
  else {
    // prism: tetto a capanna col colmo lungo x; pyr: piramide a base quadrata
    const v = kind === 'prism'
      ? [[-.5, -.5, -.5], [-.5, -.5, .5], [-.5, .5, 0], [.5, -.5, -.5], [.5, -.5, .5], [.5, .5, 0]]
      : [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5], [0, .5, 0]];
    const f = kind === 'prism'
      ? [[0, 2, 1], [3, 4, 5], [0, 1, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 2, 5], [1, 5, 4]]
      : [[0, 2, 1], [0, 3, 2], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]];
    const p = [];
    for (const t of f) for (const i of t) p.push(...v[i]);
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    return g;
  }
  return g.index ? g.toNonIndexed() : g;
}
function prim(kind, seg) {
  const k = kind + (seg || '');
  return PRIM[k] || (PRIM[k] = make(kind, seg));
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
const _nm = new THREE.Matrix3();

export class Builder {
  constructor(seed = 1) { this.pos = []; this.nor = []; this.col = []; this.seed = seed >>> 0; }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  // base centrata in (x,z), appoggiata a y; w,h,d = dimensioni; o: {rx,ry,rz,seg,j}
  add(kind, x, y, z, w, h, d, color, o) {
    o = o || {};
    const g = prim(kind, o.seg);
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x, y + h / 2, z);
    _s.set(w, h, d);
    _m.compose(_p, _q, _s);
    _nm.getNormalMatrix(_m);
    _c.set(color);
    const j = o.j === undefined ? 0.03 : o.j;
    if (j) _c.offsetHSL(0, 0, (this.rnd() - 0.5) * j * 2);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m);
      this.pos.push(_v.x, _v.y, _v.z);
      if (N) { _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); this.nor.push(_n.x, _n.y, _n.z); } else this.nor.push(0, 1, 0);
      this.col.push(_c.r, _c.g, _c.b);
    }
    return this;
  }
  box(x, y, z, w, h, d, c, o) { return this.add('box', x, y, z, w, h, d, c, o); }
  cyl(x, y, z, w, h, d, c, o) { return this.add('cyl', x, y, z, w, h, d, c, o); }
  cone(x, y, z, w, h, d, c, o) { return this.add('cone', x, y, z, w, h, d, c, o); }
  prism(x, y, z, w, h, d, c, o) { return this.add('prism', x, y, z, w, h, d, c, o); }
  pyr(x, y, z, w, h, d, c, o) { return this.add('pyr', x, y, z, w, h, d, c, o); }
  frus(x, y, z, w, h, d, c, o) { return this.add('frus', x, y, z, w, h, d, c, o); }
  dome(x, y, z, w, h, d, c, o) { return this.add('dome', x, y, z, w, h, d, c, o); }
  get empty() { return this.pos.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat) { return new THREE.Mesh(this.geometry(), mat); }
}

export function makeMats() {
  return {
    lit: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    neon: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
}
export function disposeGeoCache() { for (const k of Object.keys(PRIM)) { PRIM[k].dispose(); delete PRIM[k]; } }
