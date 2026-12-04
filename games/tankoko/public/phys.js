'use strict';
// Fisica condivisa fra server e client (UMD): collisioni cerchio-vs-AABB sulla griglia, movimento dei carri,
// avanzamento dei proiettili con rimbalzo, raggi. Nessuna dipendenza: è la stessa identica logica ovunque.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PonPhys = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const TAU = Math.PI * 2;
  // tipi di cella
  const TILE = { FLOOR: 0, WALL: 1, LOW: 2, BREAK: 3, HOLE: 4, CLOSED: 5 };
  const K = {
    TANK_R: 0.36, TANK_SPEED: 2.7, TURN_RATE: 7.5, TURBO: 1.7,
    SHELL_R: 0.11,
  };
  const tankSolid = (v) => v !== 0; // tutto tranne il pavimento ferma i carri
  const shellSolid = (v) => v === 1 || v === 2 || v === 3 || v === 5; // buche e acqua: i colpi passano

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function angDiff(a, b) {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }
  function tileAt(m, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return TILE.WALL;
    return m.t[ty * m.w + tx];
  }
  // il cerchio (x,y,r) tocca una cella "solida"?
  function hitsSolid(m, x, y, r, solid) {
    const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!solid(tileAt(m, tx, ty))) continue;
        const dx = x - clamp(x, tx, tx + 1), dy = y - clamp(y, ty, ty + 1);
        if (dx * dx + dy * dy < r * r) return true;
      }
    }
    return false;
  }
  // spinge fuori dal muro l'oggetto o={x,y}; restituisce quanto è stato spostato in totale
  function pushOut(m, o, r, solid) {
    let moved = 0;
    for (let it = 0; it < 3; it++) {
      let any = false;
      const x0 = Math.floor(o.x - r), x1 = Math.floor(o.x + r), y0 = Math.floor(o.y - r), y1 = Math.floor(o.y + r);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (!solid(tileAt(m, tx, ty))) continue;
          const cx = clamp(o.x, tx, tx + 1), cy = clamp(o.y, ty, ty + 1);
          const dx = o.x - cx, dy = o.y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          any = true;
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2), p = r - d;
            o.x += (dx / d) * p; o.y += (dy / d) * p; moved += p;
          } else {
            // centro dentro la cella: esci dal lato più vicino
            const l = o.x - tx, rr = tx + 1 - o.x, t = o.y - ty, b = ty + 1 - o.y;
            const mn = Math.min(l, rr, t, b);
            if (mn === l) o.x = tx - r; else if (mn === rr) o.x = tx + 1 + r; else if (mn === t) o.y = ty - r; else o.y = ty + 1 + r;
            moved += mn + r;
          }
        }
      }
      if (!any) break;
    }
    return moved;
  }
  // sposta di (dx,dy) con scorrimento sui muri; true se ha urtato
  function moveDelta(m, o, dx, dy, r) {
    o.x += dx; o.y += dy;
    return pushOut(m, o, r, tankSolid) > 0.015;
  }
  // movimento di un carro: lo scafo gira verso la direzione desiderata e avanza lungo lo scafo
  function stepTank(m, t, mx, my, dt, mul) {
    const mag = Math.min(1, Math.hypot(mx, my));
    if (mag < 0.05) return false;
    const want = Math.atan2(my, mx);
    const d = angDiff(t.hull, want);
    const turn = K.TURN_RATE * dt * (t.turnMul || 1);
    t.hull += Math.abs(d) <= turn ? d : Math.sign(d) * turn;
    if (t.hull > Math.PI) t.hull -= TAU; else if (t.hull < -Math.PI) t.hull += TAU;
    const diff = Math.abs(angDiff(t.hull, want));
    const f = diff < 0.9 ? 1 : diff < 1.6 ? 0.35 : 0; // scafo storto: prima ruota
    const sp = K.TANK_SPEED * mag * f * (mul || 1);
    moveDelta(m, t, Math.cos(t.hull) * sp * dt, Math.sin(t.hull) * sp * dt, t.r || K.TANK_R);
    return true;
  }
  // avanza un proiettile s={x,y,vx,vy,r,bounces,maxB}: 0 niente, 1 rimbalzo, 2 distrutto contro un muro
  function advanceShell(m, s, dt) {
    const sp = Math.hypot(s.vx, s.vy);
    const n = Math.max(1, Math.ceil((sp * dt) / 0.08));
    const h = dt / n;
    let res = 0;
    for (let i = 0; i < n; i++) {
      const nx = s.x + s.vx * h, ny = s.y + s.vy * h;
      if (!hitsSolid(m, nx, ny, s.r, shellSolid)) { s.x = nx; s.y = ny; continue; }
      if (s.bounces >= s.maxB) return 2;
      const bx = hitsSolid(m, nx, s.y, s.r, shellSolid), by = hitsSolid(m, s.x, ny, s.r, shellSolid);
      s.bounces++;
      res = 1;
      if (bx || !by) s.vx = -s.vx; // anche l'angolo (nessuno dei due) inverte entrambi
      if (by || !bx) s.vy = -s.vy;
    }
    return res;
  }
  // distanza percorsa da un raggio prima di un muro (per i raggi laser e le linee di mira)
  function rayDist(m, x, y, ang, max, solid) {
    solid = solid || shellSolid;
    const c = Math.cos(ang), s = Math.sin(ang);
    for (let d = 0; d < max; d += 0.04) {
      if (solid(tileAt(m, Math.floor(x + c * d), Math.floor(y + s * d)))) return Math.max(0, d - 0.02);
    }
    return max;
  }
  // il segmento è libero per un cerchio di raggio r?
  function segClear(m, x1, y1, x2, y2, r, solid) {
    solid = solid || tankSolid;
    const d = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(d / 0.2));
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      if (hitsSolid(m, x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, r, solid)) return false;
    }
    return true;
  }
  return { TAU, TILE, K, tankSolid, shellSolid, clamp, angDiff, tileAt, hitsSolid, pushOut, moveDelta, stepTank, advanceShell, rayDist, segClear };
});
