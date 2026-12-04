'use strict';
// Intelligenza di bot (modalità a round) e nemici zombie / boss. think() restituisce l'input del carro;
// le azioni speciali (colpi, raggi) passano dalle funzioni della simulazione ricevute in `api`.
const P = require('../public/phys');
const R = require('./rng');
const C = require('./consts');

const TAU = P.TAU;
const bossPhase = (t) => { const f = t.hp / t.hpMax; return f > 0.66 ? 1 : f > 0.33 ? 2 : 3; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

// ------------------------------------------------------------------ percorsi: campo di distanze (BFS) e waypoint
// big=true: campo per i corpi grandi (boss): si passa solo per celle con 3x3 libero, così il raggio 0.95 non si incastra
function field(s, tx, ty, big) {
  const { w, h, t } = s.map;
  const key = ty * w + tx + (big ? w * h : 0);
  let f = s.flow.get(key);
  if (f && s.t - f.t < 0.5) return f;
  if (s.flow.size > 48) s.flow.clear();
  const dist = new Int16Array(w * h).fill(-1);
  const q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const clear3 = (x, y) => {
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return false;
    for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (t[yy * w + xx] !== 0) return false;
    return true;
  };
  const seed = ty * w + tx;
  dist[seed] = 0; q[qt++] = seed;
  if (big && !clear3(tx, ty)) {
    // obiettivo vicino a un muro: parte da tutte le celle libere ampie nel raggio 3
    for (let y = ty - 3; y <= ty + 3; y++) for (let x = tx - 3; x <= tx + 3; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h || dist[y * w + x] >= 0 || !clear3(x, y)) continue;
      dist[y * w + x] = 0; q[qt++] = y * w + x;
    }
  }
  while (qh < qt) {
    const c = q[qh++], cx = c % w, cy = (c / w) | 0, d1 = dist[c] + 1;
    for (let k = 0; k < 4; k++) {
      const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (dist[n] >= 0 || t[n] !== 0 || (big && !clear3(nx, ny))) continue;
      dist[n] = d1;
      q[qt++] = n;
    }
  }
  f = { t: s.t, dist };
  s.flow.set(key, f);
  return f;
}
// prossima tessera da (cx,cy) seguendo il campo, senza tagliare gli angoli
function nextTile(s, f, cx, cy) {
  const { w, h, t } = s.map;
  let best = null, bd = f.dist[cy * w + cx];
  if (bd < 0) bd = 1e9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const d = f.dist[ny * w + nx];
      if (d < 0) continue;
      if (dx && dy && (t[cy * w + nx] !== 0 || t[ny * w + cx] !== 0)) continue;
      if (d < bd || (d === bd && best && dx && dy === 0)) { bd = d; best = [nx, ny]; }
    }
  }
  return best;
}
// vettore unitario verso (tx,ty) aggirando i muri
function steer(s, t, tx, ty) {
  const r = t.r * 0.92;
  if (P.segClear(s.map, t.x, t.y, tx, ty, r)) return norm(tx - t.x, ty - t.y);
  const gx = Math.floor(tx), gy = Math.floor(ty);
  if (P.tileAt(s.map, gx, gy) !== 0) return norm(tx - t.x, ty - t.y);
  let target = null;
  for (const big of t.r > 0.5 ? [true, false] : [false]) {
    const f = field(s, gx, gy, big);
    let cx = Math.floor(t.x), cy = Math.floor(t.y);
    for (let i = 0; i < 7; i++) {
      const n = nextTile(s, f, cx, cy);
      if (!n) break;
      cx = n[0]; cy = n[1];
      const px = cx + 0.5, py = cy + 0.5;
      if (!target) target = [px, py];
      else if (P.segClear(s.map, t.x, t.y, px, py, r)) target = [px, py];
      else break;
    }
    if (target) break;
  }
  if (!target) return { x: 0, y: 0 };
  return norm(target[0] - t.x, target[1] - t.y);
}
function norm(x, y) { const d = Math.hypot(x, y) || 1; return { x: x / d, y: y / d }; }

const sight = (s, a, b) => P.segClear(s.map, a.x, a.y, b.x, b.y, 0.08, P.shellSolid);
function nearest(s, t, pred) {
  let best = null, bd = 1e9;
  for (const o of s.tanks) {
    if (!o.alive || o === t || !pred(o)) continue;
    const d = dist(t, o);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
const blank = (aim) => ({ mx: 0, my: 0, aim, fire: false, mine: false, use: false, boom: false });

// ------------------------------------------------------------------ bot della modalità a round
function thinkBot(s, t, dt, api) {
  const a = t.ai;
  const diff = a.diff;
  if (!t.aimRate) t.aimRate = 2 + diff * 1.6;
  const inp = blank(t.aim);
  a.flip = (a.flip || 0) - dt;
  if (a.flip <= 0) { a.flip = 0.7 + R.next(s) * 1.3; a.side = R.next(s) < 0.5 ? 1 : -1; }
  const tgt = nearest(s, t, (o) => api.hostile(s, t.team, o));
  if (!tgt) return inp;
  const d = dist(t, tgt);
  const los = sight(s, t, tgt);
  // mira con anticipo (dal livello 2) ed errore
  const prev = a.prev;
  a.prev = { id: tgt.id, x: tgt.x, y: tgt.y };
  let tx = tgt.x, ty = tgt.y;
  if (diff >= 2 && prev && prev.id === tgt.id) {
    const lead = Math.min(0.5, d / C.SHELL.n.sp) * (diff === 3 ? 1 : 0.6);
    tx += ((tgt.x - prev.x) / dt) * lead * 0.6; ty += ((tgt.y - prev.y) / dt) * lead * 0.6;
  }
  const err = (R.next(s) - 0.5) * (0.5 - diff * 0.12);
  const want = Math.atan2(ty - t.y, tx - t.x) + err * 0.5;
  inp.aim = want;
  // movimento
  let mv = { x: 0, y: 0 };
  const pk = !t.pu ? s.pickups.reduce((b, p) => (!b || dist(t, p) < dist(t, b) ? p : b), null) : null;
  if (pk && dist(t, pk) < 7 && (d > 4 || !los)) mv = steer(s, t, pk.x, pk.y);
  else if (!los || d > 7) mv = steer(s, t, tgt.x, tgt.y);
  else if (d < 3) { const aw = norm(t.x - tgt.x, t.y - tgt.y); mv = { x: aw.x * 0.7 - aw.y * a.side * 0.7, y: aw.y * 0.7 + aw.x * a.side * 0.7 }; }
  else mv = { x: -Math.sin(angTo(t, tgt)) * a.side, y: Math.cos(angTo(t, tgt)) * a.side };
  // schivata: colpo ostile in arrivo
  for (const sh of s.shells) {
    if (!api.hostile(s, sh.team, t) || sh.owner === t.id) continue;
    const rx = t.x - sh.x, ry = t.y - sh.y, rd = Math.hypot(rx, ry);
    if (rd > 3.8) continue; // più larga: i colpi e i carri sono più lenti
    const sp = Math.hypot(sh.vx, sh.vy) || 1;
    const along = (rx * sh.vx + ry * sh.vy) / sp;
    const perp = (-rx * sh.vy + ry * sh.vx) / sp;
    if (along > 0 && Math.abs(perp) < 0.7 && R.next(s) < 0.2 + diff * 0.25) {
      const sd = perp >= 0 ? 1 : -1;
      mv = { x: (-sh.vy / sp) * sd, y: (sh.vx / sp) * sd };
    }
  }
  inp.mx = mv.x; inp.my = mv.y;
  // fuoco, mine, power-up
  const aligned = Math.abs(P.angDiff(t.aim, want)) < 0.12;
  if (los && aligned && d < 11 && R.next(s) < (0.05 + diff * 0.05)) inp.fire = true;
  if (d < 2.6 && R.next(s) < 0.01 * diff) inp.mine = true;
  if (t.pu) {
    const u = t.pu;
    if (u === 'shield' || u === 'turbo') { if (R.next(s) < 0.02) inp.use = true; }
    else if (u === 'bigmine') { if (d < 3 && R.next(s) < 0.05) inp.use = true; }
    else if (los && aligned && d < 10 && R.next(s) < 0.08) inp.use = true;
  }
  return inp;
}

// ------------------------------------------------------------------ nemici zombie
const isPlayer = (o) => o.kind === 'p' || o.kind === 'bot';
function think(s, t, dt, api) {
  if (t.ai.type === 'bot') return thinkBot(s, t, dt, api);
  const a = t.ai;
  a.cd = Math.max(0, (a.cd == null ? 1 + R.next(s) : a.cd) - dt);
  if (t.tele > 0) t.tele = Math.max(0, t.tele - dt);
  const tgt = nearest(s, t, isPlayer);
  const inp = blank(t.aim);
  // emersione del Beamer, introduzione del boss, transizione di fase: fermi e innocui
  if (t.rise > 0) { t.rise = Math.max(0, t.rise - dt); return inp; }
  if (t.intro > 0) { t.intro = Math.max(0, t.intro - dt); if (tgt) inp.aim = angTo(t, tgt); return inp; }
  if (t.trans > 0) {
    t.trans = Math.max(0, t.trans - dt); t.tele = t.trans;
    if (t.trans <= 0) { t.tele = 0; api.pushBack(s, t); }
    return inp;
  }
  if (!tgt || t.stun > 0) return inp;
  const d = dist(t, tgt);
  const toward = angTo(t, tgt);
  switch (t.et) {
    case 'shambler': {
      const m = steer(s, t, tgt.x, tgt.y);
      inp.mx = m.x; inp.my = m.y; inp.aim = toward;
      break;
    }
    case 'bloater': {
      const m = steer(s, t, tgt.x, tgt.y);
      inp.mx = m.x; inp.my = m.y; inp.aim = toward;
      if (d < 1.45) inp.boom = true;
      break;
    }
    case 'spitter': {
      inp.aim = toward;
      const los = sight(s, t, tgt);
      if (a.shoot > 0) {
        a.shoot -= dt;
        if (a.shoot <= 0) { api.fireShell(s, t, t.aim, 'e', { free: true }); a.cd = 2.2 + R.next(s); t.tele = 0; }
        else t.tele = a.shoot;
        break;
      }
      if (d < 4) { const aw = norm(t.x - tgt.x, t.y - tgt.y); inp.mx = aw.x; inp.my = aw.y; }
      else if (d > 6.5 || !los) { const m = steer(s, t, tgt.x, tgt.y); inp.mx = m.x; inp.my = m.y; }
      if (los && a.cd <= 0 && d < 10 && Math.abs(P.angDiff(t.aim, toward)) < 0.3) { a.shoot = 0.55; t.tele = 0.55; }
      break;
    }
    case 'charger': {
      const E = C.ET.charger;
      if (a.wind > 0) {
        a.wind -= dt; t.tele = a.wind; t.hull = a.ang; t.aim = a.ang; inp.aim = a.ang;
        if (a.wind <= 0) { t.tele = 0; t.dash = { dx: Math.cos(a.ang), dy: Math.sin(a.ang), sp: E.dash, t: E.dashMax }; a.cd = 2; }
        break;
      }
      inp.aim = toward;
      const clear = P.segClear(s.map, t.x, t.y, tgt.x, tgt.y, t.r * 0.9);
      if (a.cd <= 0 && clear && d > 2.5 && d < 9) { a.wind = E.wind; a.ang = toward; t.tele = E.wind; break; }
      const m = steer(s, t, tgt.x, tgt.y);
      inp.mx = m.x; inp.my = m.y;
      break;
    }
    case 'beamer': {
      t.aimRate = 0.9;
      const los = sight(s, t, tgt);
      if (a.lock > 0) {
        a.lock -= dt; t.tele = a.lock; t.lock = 1 - a.lock / C.ET.beamer.lock; inp.aim = t.aim;
        if (a.lock <= 0) { api.fireBeam(s, t, t.aim, { width: 0.26, dmg: 1, kd: 'beamer', cause: 'beam' }); a.cd = 2.5; t.tele = 0; t.lock = 0; }
        break;
      }
      if (los && a.cd <= 0) {
        inp.aim = toward;
        if (Math.abs(P.angDiff(t.aim, toward)) < 0.07) { a.lock = C.ET.beamer.lock; t.tele = a.lock; }
      } else if (!los) inp.aim = t.aim + 0.6; // spazza lentamente l'arena
      else inp.aim = toward;
      break;
    }
    case 'boss1': bossGiant(s, t, tgt, d, dt, api, inp); break;
    case 'boss2': bossTwin(s, t, tgt, d, dt, api, inp); break;
    case 'boss3': bossWarden(s, t, tgt, d, dt, api, inp); break;
    default: break;
  }
  return inp;
}

// ------------------------------------------------------------------ boss
function minions(s) { return s.tanks.filter((o) => o.alive && o.kind === 'z' && !C.ET[o.et].boss).length; }

// boss 1: Gigashambler, insegue, evoca zombie e batte il suolo con onde d'urto (ci si ripara dietro i muri)
function bossGiant(s, t, tgt, d, dt, api, inp) {
  const a = t.ai, ph = bossPhase(t);
  inp.aim = angTo(t, tgt);
  a.stompCd = (a.stompCd == null ? 4 : a.stompCd) - dt;
  a.sumCd = (a.sumCd == null ? 7 : a.sumCd) - dt;
  if (a.stomp > 0) {
    a.stomp -= dt; t.tele = a.stomp;
    if (a.stomp <= 0) {
      t.tele = 0;
      s.shocks.push({ x: t.x, y: t.y, r: t.r, sp: 6, max: 10, o: t.id });
      api.emit(s, { e: 'shock', x: +t.x.toFixed(2), y: +t.y.toFixed(2), o: t.id });
      a.stompCd = ph === 1 ? 6 : ph === 2 ? 4.5 : 3.2;
    }
    return;
  }
  if (a.stompCd <= 0 && d < 9) { a.stomp = 1.0; t.tele = 1.0; return; }
  if (ph >= 2 && a.sumCd <= 0 && minions(s) < 6) {
    a.sumCd = ph === 2 ? 9 : 7;
    const n = ph === 2 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const ang = R.next(s) * TAU, px = t.x + Math.cos(ang) * (t.r + 0.8), py = t.y + Math.sin(ang) * (t.r + 0.8);
      if (P.hitsSolid(s.map, px, py, 0.36, P.tankSolid)) continue;
      api.addTank(s, { kind: 'z', et: 'shambler', x: px, y: py });
    }
  }
  const m = steer(s, t, tgt.x, tgt.y);
  inp.mx = m.x; inp.my = m.y;
}

// boss 2: Spitter gemello, tre schemi di proiettili (mirato, anello, spirale)
function bossTwin(s, t, tgt, d, dt, api, inp) {
  const a = t.ai, ph = bossPhase(t);
  inp.aim = angTo(t, tgt);
  if (!a.pat) {
    a.cdp = (a.cdp == null ? 2 : a.cdp) - dt;
    // si muove di lato lentamente
    a.side = a.side || 1;
    if (R.next(s) < 0.01) a.side = -a.side;
    if (d > 9 || !sight(s, t, tgt)) { const m = steer(s, t, tgt.x, tgt.y); inp.mx = m.x; inp.my = m.y; } // senza linea di tiro (o lontano) avanza, anche attraverso i varchi
    else { inp.mx = -Math.sin(inp.aim) * a.side * 0.6; inp.my = Math.cos(inp.aim) * a.side * 0.6; }
    if (a.cdp <= 0) {
      const pats = ph === 1 ? ['aim', 'ring'] : ['aim', 'ring', 'spiral'];
      a.pat = R.pick(s, pats); a.pt = 0; t.tele = 0.8; a.tel = 0.8; a.n = 0;
    }
    return;
  }
  if (a.tel > 0) { a.tel -= dt; t.tele = Math.max(0, a.tel); return; }
  a.pt += dt;
  const fast = ph === 3 ? 0.75 : 1;
  if (a.pat === 'aim') {
    if (a.pt >= a.n * 0.45 * fast && a.n < 3) {
      a.n++;
      for (const o of [-0.17, 0.17]) api.fireShell(s, t, t.aim + o, 'b', { free: true });
    }
    if (a.n >= 3 && a.pt > 1.6) { a.pat = null; a.cdp = 1.6 * fast; }
  } else if (a.pat === 'ring') {
    if (!a.n) {
      a.n = 1;
      const cnt = ph === 3 ? 18 : 14, off = R.next(s) * TAU;
      for (let i = 0; i < cnt; i++) api.fireShell(s, t, off + (i * TAU) / cnt, 'b', { free: true });
    }
    if (a.pt > (ph === 3 ? 0.9 : 99) && ph === 3 && a.n === 1) {
      a.n = 2;
      for (let i = 0; i < 18; i++) api.fireShell(s, t, (i + 0.5) * TAU / 18, 'b', { free: true });
    }
    if (a.pt > 1.4) { a.pat = null; a.cdp = 2 * fast; }
  } else if (a.pat === 'spiral') {
    inp.aim = t.aim + 3 * dt;
    if (a.pt >= a.n * 0.13) { a.n++; api.fireShell(s, t, a.pt * 2.6, 'b', { free: true }); api.fireShell(s, t, a.pt * 2.6 + Math.PI, 'b', { free: true }); }
    if (a.pt > 3.2) { a.pat = null; a.cdp = 2 * fast; }
  }
}

// boss 3: Guardiano del raggio, raggi rotanti telegrafati, raggio mirato, croce nella fase finale
function bossWarden(s, t, tgt, d, dt, api, inp) {
  const a = t.ai, ph = bossPhase(t);
  const n = ph === 3 ? 4 : 2;
  const inp0 = angTo(t, tgt);
  if (!a.pat) {
    a.cdp = (a.cdp == null ? 2 : a.cdp) - dt;
    t.beamOn = false; t.lock = 0;
    inp.aim = inp0;
    const m = steer(s, t, tgt.x, tgt.y);
    if (d > 5) { inp.mx = m.x * 0.8; inp.my = m.y * 0.8; }
    if (a.cdp <= 0) {
      a.pat = R.pick(s, ph === 1 ? ['sweep', 'lock'] : ['sweep', 'lock', 'sweep']);
      a.pt = 0; a.tel = a.pat === 'sweep' ? 1.2 : 1.0; t.tele = a.tel; a.dir = R.next(s) < 0.5 ? 1 : -1;
    }
    return;
  }
  if (a.tel > 0) {
    a.tel -= dt; t.tele = Math.max(0, a.tel);
    if (a.pat === 'lock') { inp.aim = t.aim; t.lock = 1 - a.tel / 1.0; if (a.tel <= 0) { api.fireBeam(s, t, t.aim, { width: 0.3, dmg: 1, kd: 'boss', cause: 'beam' }); t.lock = 0; a.cdp = 1.8; a.pat = null; t.tele = 0; } }
    else { inp.aim = t.aim; if (a.tel <= 0) { t.beamOn = true; t.tele = 0; } }
    if (a.pat === 'lock' && a.tel > 0) inp.aim = inp0;
    return;
  }
  // sweep: raggi letali che ruotano
  a.pt += dt;
  inp.aim = t.aim + a.dir * (ph === 3 ? 1.1 : 0.8) * dt * 1.5;
  t.beamOn = true;
  for (let k = 0; k < n; k++) {
    const ang = t.aim + (k * TAU) / n, ox = t.x + Math.cos(ang) * 0.3, oy = t.y + Math.sin(ang) * 0.3;
    const len = P.rayDist(s.map, ox, oy, ang, 40);
    for (const v of api.beamHits(s, t, ox, oy, ang, len, 0.28)) api.hurtTank(s, v, 1, t.id, 'beam');
  }
  if (a.pt > 3.4) { a.pat = null; t.beamOn = false; a.cdp = 2.2; }
}

module.exports = { think, bossPhase, field, steer, nextTile };
