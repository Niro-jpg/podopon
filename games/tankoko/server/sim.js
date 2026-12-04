'use strict';
// Simulazione pura di TanKoKo: step(state, inputs, dt) con RNG deterministico. Nessun I/O, nessun orologio.
const P = require('../public/phys');
const R = require('./rng');
const C = require('./consts');
const W = require('./waves');
const { tilesOf } = require('./maps');

const { TILE } = P;
const TAU = P.TAU;
let ai = null; // caricato in fondo (dipende da API)

// ------------------------------------------------------------------ creazione
// opts: { map, mode:'ffa'|'waves', seed, ff, roundTime, shrinkEvery, puEvery }
function createState(opts) {
  const mode = opts.mode === 'waves' ? 'waves' : 'ffa';
  const s = {
    rs: (opts.seed | 0) || 1, t: 0, tick: 0, mode, ff: !!opts.ff,
    mapDef: opts.map, map: tilesOf(opts.map),
    tanks: [], shells: [], mines: [], pickups: [], shocks: [],
    nextId: 1, ev: [], stats: {}, booms: [], over: null,
    roundTime: opts.roundTime || 90, shrinkEvery: opts.shrinkEvery || 1.6, shrinkRing: 0, shrinkT: 0,
    puEvery: opts.puEvery || (mode === 'waves' ? (opts.map.kind === 'zombie' ? 3.2 : 4) : 7), puT: 2, endT: -1,
    score: { pts: 0, combo: 1, comboT: 0, kills: 0 },
    wave: null, flow: new Map(), feed: [], fireCd: (opts.fireCooldownMs || C.FIRE_COOLDOWN_MS) / 1000,
  };
  if (mode === 'waves') s.wave = { n: 0, state: 'idle', queue: [], spawnT: 0, inter: 0, boss: false, mod: null, nextMod: null, nextFor: 0, died: 0, speedK: 1, gap: 0.55, recent: [], rr: 0, siegeLeft: 0, siegeSide: null, allGates: false, lastN: -1 };
  return s;
}

const emit = (s, e) => { e.tk = s.tick; s.ev.push(e); };
const aliveTanks = (s) => s.tanks.filter((t) => t.alive);

// spec: { pid, name, col, kind:'p'|'bot'|'z', et, arm, diff, x, y }
function addTank(s, spec) {
  const et = spec.et ? C.ET[spec.et] : null;
  const id = s.nextId++;
  const t = {
    id, pid: spec.pid || null, name: spec.name || '', col: spec.col | 0, kind: spec.kind || 'p', et: spec.et || null, arm: !!spec.arm,
    team: spec.kind === 'z' ? 'e' : (s.mode === 'waves' ? 'p' : id),
    x: spec.x, y: spec.y, hull: spec.hull || 0, aim: spec.hull || 0, r: et ? et.r : P.K.TANK_R,
    alive: true, hp: 1, hpMax: 1, shield: false, pu: null, turbo: 0, reload: 0, inv: 0, stun: 0, laser: 0, tele: 0, lock: 0, beamOn: false,
    speedMul: et ? et.speed / P.K.TANK_SPEED : 1, aimRate: 0, dash: null, ai: null, inp: null, st: {}, kills: 0,
    rise: spec.rise || 0, intro: spec.intro || 0, trans: 0, ph: 1, rv: 0, rvBy: 0, gone: false,
  };
  if (spec.kind === 'bot') t.ai = { type: 'bot', diff: spec.diff || 2 };
  if (spec.kind === 'z') {
    t.ai = { type: spec.et };
    if (et.boss) { t.hpMax = t.hp = Math.round(et.hp * (1 + 0.25 * Math.floor((spec.wave || 5) / 15)) * (1 + 0.35 * ((spec.players || 1) - 1))); t.aimRate = 4; }
    else if (spec.arm) t.hpMax = t.hp = 2;
    if (spec.et === 'beamer' || spec.et === 'spitter') t.aimRate = 2.2;
  }
  s.tanks.push(t);
  s.stats[id] = { kills: 0, deaths: 0, revives: 0, score: 0 };
  emit(s, { e: 'ts', id, pid: t.pid, kind: t.kind, et: t.et, arm: t.arm, col: t.col, name: t.name, r: t.r, hpMax: t.hpMax, x: t.x, y: t.y, rise: t.rise || 0, intro: t.intro || 0 });
  return t;
}

// ------------------------------------------------------------------ utilità
function hostile(s, srcTeam, tank) {
  if (srcTeam !== tank.team) return !(srcTeam === 'e' && tank.team === 'e');
  return s.mode === 'ffa' || (tank.team === 'p' && s.ff);
}
const tankById = (s, id) => s.tanks.find((t) => t.id === id) || null;
const countShells = (s, id) => s.shells.reduce((n, sh) => n + (sh.owner === id && !sh.free ? 1 : 0), 0);
const countMines = (s, id) => s.mines.reduce((n, m) => n + (m.owner === id ? 1 : 0), 0);

function setTile(s, x, y, v) {
  s.map.t[y * s.map.w + x] = v;
  emit(s, { e: 'tile', x, y, v });
}

// ------------------------------------------------------------------ danni
function killTank(s, t, killerId, cause) {
  if (!t.alive) return;
  t.alive = false; t.hp = 0; t.laser = 0; t.beamOn = false; t.tele = 0; t.dash = null;
  s.stats[t.id].deaths++;
  const killer = killerId ? tankById(s, killerId) : null;
  if (killer && killer.id !== t.id) { s.stats[killer.id].kills++; killer.kills++; }
  const isBoss = !!(t.et && C.ET[t.et].boss);
  const rec = { e: 'kill', v: t.id, k: killerId || 0, c: cause, x: t.x, y: t.y, boss: isBoss };
  t.rv = 0; t.rvBy = 0;
  if (s.mode === 'waves') {
    if (t.kind === 'p') s.wave.died++;
    else if (t.kind === 'z' && killer && killer.kind === 'p') { const r = awardKill(s, t, killer); rec.pts = r.pts; rec.cb = r.combo; }
  }
  emit(s, rec);
  s.feed.push({ v: t.id, k: killerId || 0, c: cause });
  if (t.et === 'bloater' && cause !== 'wall') s.booms.push({ x: t.x, y: t.y, r: C.ET.bloater.blast, team: 'e', owner: t.id, cause: 'bloater', chain: true });
  if (isBoss && s.mode === 'waves') bossDeath(s, t, killerId);
}

// punti per un nemico ucciso da un giocatore: base per tipo, x1.5 corazzato, x numero boss, moltiplicato per la combo di squadra
function baseScore(t) {
  let b = t.et.startsWith('boss') ? C.SCORE.boss * Number(t.et.slice(4)) : (C.SCORE[t.et] || 10);
  if (t.arm) b *= C.SCORE.armMul;
  return b;
}
function awardKill(s, t, killer) {
  const sc = s.score;
  const mul = sc.combo;
  const pts = Math.round(baseScore(t) * mul);
  sc.pts += pts; sc.kills++;
  if (s.stats[killer.id]) s.stats[killer.id].score += pts;
  sc.combo = Math.min(C.COMBO.max, sc.combo + 1);
  sc.comboT = C.COMBO.time;
  if (sc.combo !== mul && C.COMBO.marks.includes(sc.combo)) emit(s, { e: 'combo', x: sc.combo });
  return { pts, combo: mul };
}
function randomPu(s) {
  let r = R.next(s) * C.PU.reduce((a, k) => a + C.PU_WEIGHT[k], 0), ty = C.PU[0];
  for (const k of C.PU) { r -= C.PU_WEIGHT[k]; if (r <= 0) { ty = k; break; } }
  return ty;
}
// cassa a terra vicino a (x,y)
function dropCrates(s, x, y, n) {
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 40; k++) {
      const ang = R.next(s) * TAU, d = 1.1 + R.next(s) * 2.2 + k * 0.05;
      const px = Math.floor(x + Math.cos(ang) * d) + 0.5, py = Math.floor(y + Math.sin(ang) * d) + 0.5;
      if (P.tileAt(s.map, Math.floor(px), Math.floor(py)) !== TILE.FLOOR || s.pickups.some((o) => Math.hypot(o.x - px, o.y - py) < 0.9)) continue;
      const pk = { id: s.nextId++, x: px, y: py, ty: randomPu(s) };
      s.pickups.push(pk);
      emit(s, { e: 'pu', id: pk.id, x: pk.x, y: pk.y, ty: pk.ty });
      break;
    }
  }
}
// morte di un boss: spazza via i nemici minori vicini e lascia 2 casse
function bossDeath(s, t, killerId) {
  emit(s, { e: 'bossdead', id: t.id, type: t.et, x: +t.x.toFixed(2), y: +t.y.toFixed(2), r: C.BOSS_BLAST });
  for (const o of s.tanks) {
    if (!o.alive || o.kind !== 'z' || C.ET[o.et].boss) continue;
    if (Math.hypot(o.x - t.x, o.y - t.y) <= C.BOSS_BLAST) killTank(s, o, killerId, 'boom');
  }
  dropCrates(s, t.x, t.y, 2);
}
// onda d'urto morbida di fase: spinge indietro i giocatori senza ferirli
function pushBack(s, b) {
  emit(s, { e: 'push', id: b.id, x: +b.x.toFixed(2), y: +b.y.toFixed(2), r: C.BOSS_PUSH.r });
  for (const v of s.tanks) {
    if (!v.alive || v.kind === 'z') continue;
    const dx = v.x - b.x, dy = v.y - b.y, d = Math.hypot(dx, dy);
    if (d > C.BOSS_PUSH.r) continue;
    const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
    const dist = C.BOSS_PUSH.dist * (1 - 0.5 * d / C.BOSS_PUSH.r);
    for (let i = 0; i < 4; i++) P.moveDelta(s.map, v, (nx * dist) / 4, (ny * dist) / 4, v.r);
  }
}

// restituisce true se il carro è morto
function hurtTank(s, t, dmg, killerId, cause) {
  if (!t.alive || t.inv > 0 || t.intro > 0 || t.trans > 0) return false;
  if (t.shield) {
    t.shield = false; t.inv = 0.5;
    emit(s, { e: 'shield', id: t.id, on: 0 });
    return false;
  }
  t.hp -= dmg;
  if (t.hp > 0) {
    t.inv = t.hpMax > 3 ? 0.05 : 0.2; emit(s, { e: 'hit', id: t.id });
    if (t.kind === 'z' && t.et && C.ET[t.et].boss) {
      const ph = ai.bossPhase(t);
      if (ph > t.ph) {
        // cambio di fase: transizione telegrafata (invulnerabile), poi onda d'urto morbida; da qui attacca più in fretta
        t.ph = ph; t.trans = C.BOSS_TRANS; t.inv = Math.max(t.inv, C.BOSS_TRANS); t.speedMul *= 1.12;
        Object.assign(t.ai, { pat: null, stomp: 0, tel: 0 }); t.beamOn = false; t.lock = 0; t.tele = C.BOSS_TRANS;
        emit(s, { e: 'phase', id: t.id, ph, x: +t.x.toFixed(2), y: +t.y.toFixed(2), hp: t.hp });
      }
    }
    return false;
  }
  killTank(s, t, killerId, cause);
  return true;
}

// esplosione: danni in area, blocchi rompibili, reazioni a catena
function explode(s, x, y, r, o) {
  emit(s, { e: 'boom', x: +x.toFixed(2), y: +y.toFixed(2), r, b: o.cause === 'bloater' ? 1 : 0 });
  for (const t of s.tanks) {
    if (!t.alive) continue;
    const d = Math.hypot(t.x - x, t.y - y);
    if (d > r + t.r * 0.5) continue;
    if (hostile(s, o.team, t) || (o.chain && t.et === 'bloater')) hurtTank(s, t, o.dmg || 5, o.owner, o.cause || 'boom');
  }
  if (o.breaks !== false) {
    const rr = Math.ceil(r) + 1;
    for (let ty = Math.floor(y) - rr; ty <= Math.floor(y) + rr; ty++) {
      for (let tx = Math.floor(x) - rr; tx <= Math.floor(x) + rr; tx++) {
        if (tx < 1 || ty < 1 || tx >= s.map.w - 1 || ty >= s.map.h - 1) continue;
        if (s.map.t[ty * s.map.w + tx] !== TILE.BREAK) continue;
        if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= r + 0.5) setTile(s, tx, ty, TILE.FLOOR);
      }
    }
  }
  for (const m of s.mines) if (!m.dead && Math.hypot(m.x - x, m.y - y) <= r) m.fuse = 0;
}

// ------------------------------------------------------------------ proiettili
function spawnShell(s, owner, x, y, ang, kind, extra) {
  const k = C.SHELL[kind];
  const sh = {
    id: s.nextId++, owner: owner.id, team: owner.team, kind, x, y, vx: Math.cos(ang) * k.sp, vy: Math.sin(ang) * k.sp,
    r: k.r, bounces: 0, maxB: k.maxB, dmg: k.dmg, blast: k.blast, age: 0, dead: false, free: !!(extra && extra.free),
  };
  if (P.hitsSolid(s.map, x, y, sh.r, P.shellSolid)) {
    // sparato dentro un muro: si distrugge subito
    if (sh.blast) explode(s, x, y, sh.blast, { team: sh.team, owner: owner.id, cause: 'rocket' });
    return null;
  }
  s.shells.push(sh);
  emit(s, { e: 'sh', id: sh.id, o: owner.id, x: +x.toFixed(2), y: +y.toFixed(2), vx: +sh.vx.toFixed(2), vy: +sh.vy.toFixed(2), kd: kind, r: sh.r, mb: sh.maxB, fr: sh.free ? 1 : 0 });
  return sh;
}
// proiettile dalla bocca del cannone
function fireShell(s, t, ang, kind, extra) {
  const d = t.r + 0.26;
  return spawnShell(s, t, t.x + Math.cos(ang) * d, t.y + Math.sin(ang) * d, ang, kind, extra);
}

function killShell(s, sh, why) {
  if (sh.dead) return;
  sh.dead = true;
  emit(s, { e: 'sd', id: sh.id, x: +sh.x.toFixed(2), y: +sh.y.toFixed(2), w: why });
  if (sh.blast) s.booms.push({ x: sh.x, y: sh.y, r: sh.blast, team: sh.team, owner: sh.owner, cause: 'rocket' });
}

// raggio istantaneo (laser del giocatore, Beamer, boss): trafigge i carri, si ferma ai muri
function fireBeam(s, t, ang, o) {
  o = o || {};
  const ox = t.x + Math.cos(ang) * 0.3, oy = t.y + Math.sin(ang) * 0.3;
  const len = P.rayDist(s.map, ox, oy, ang, 40);
  const x2 = ox + Math.cos(ang) * len, y2 = oy + Math.sin(ang) * len;
  const hits = beamHits(s, t, ox, oy, ang, len, o.width || 0.3);
  if (!o.silent) emit(s, { e: 'beam', x: +ox.toFixed(2), y: +oy.toFixed(2), x2: +x2.toFixed(2), y2: +y2.toFixed(2), o: t.id, kd: o.kd || 'laser' });
  for (const v of hits) hurtTank(s, v, o.dmg || 4, t.id, o.cause || 'laser');
  return hits;
}
function beamHits(s, src, ox, oy, ang, len, width) {
  const c = Math.cos(ang), sn = Math.sin(ang);
  const out = [];
  for (const v of s.tanks) {
    if (!v.alive || v === src || !hostile(s, src.team, v)) continue;
    const px = v.x - ox, py = v.y - oy;
    const along = px * c + py * sn;
    if (along < -0.2 || along > len + v.r) continue;
    if (Math.abs(-px * sn + py * c) < v.r + width / 2) out.push(v);
  }
  return out;
}

// ------------------------------------------------------------------ mine e power-up
function dropMine(s, t, big) {
  if (countMines(s, t.id) >= C.MINE.max) return false;
  const m = { id: s.nextId++, x: t.x, y: t.y, owner: t.id, team: t.team, age: 0, fuse: C.MINE.fuse, big: !!big, dead: false };
  s.mines.push(m);
  emit(s, { e: 'mn', id: m.id, x: +m.x.toFixed(2), y: +m.y.toFixed(2), big: m.big ? 1 : 0, o: t.id });
  return true;
}

function usePowerup(s, t) {
  const pu = t.pu;
  if (!pu) return false;
  const a = t.aim;
  switch (pu) {
    case 'rocket': fireShell(s, t, a, 'rocket', { free: true }); break;
    case 'triple': for (const d of [-0.28, 0, 0.28]) fireShell(s, t, a + d, 'n', { free: true }); break;
    case 'pinball': for (const d of [-0.18, 0, 0.18]) fireShell(s, t, a + d, 'pb', { free: true }); break;
    case 'laser': t.laser = C.LASER_CHARGE; emit(s, { e: 'lc', id: t.id }); break;
    case 'shield': t.shield = true; emit(s, { e: 'shield', id: t.id, on: 1 }); break;
    case 'turbo': t.turbo = C.TURBO_TIME; break;
    case 'bigmine': if (!dropMine(s, t, true)) return false; break;
    default: return false;
  }
  if (pu === 'rocket' || pu === 'triple' || pu === 'pinball' || pu === 'laser') t.reload = s.fireCd; // i colpi speciali avviano la stessa pausa
  emit(s, { e: 'use', id: t.id, ty: pu });
  t.pu = null;
  return true;
}

// ------------------------------------------------------------------ spawn
function farthestSpawns(s, n) {
  const sp = s.mapDef.spawns;
  const first = R.int(s, sp.length);
  const chosen = [sp[first]];
  while (chosen.length < Math.min(n, sp.length)) {
    let best = null, bd = -1;
    for (const c of sp) {
      if (chosen.includes(c)) continue;
      const d = Math.min(...chosen.map((o) => Math.hypot(o.x - c.x, o.y - c.y)));
      if (d > bd) { bd = d; best = c; }
    }
    chosen.push(best);
  }
  return chosen;
}
function centerSpawns(s, n) {
  const cx = s.map.w / 2, cy = s.map.h / 2;
  return s.mapDef.spawns.slice().sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, n);
}
// posiziona i partecipanti (specs: lista di spec di addTank senza x,y)
function spawnParticipants(s, specs) {
  const pts = s.mode === 'ffa' ? farthestSpawns(s, specs.length) : centerSpawns(s, specs.length);
  const cx = s.map.w / 2;
  return specs.map((sp, i) => {
    const p = pts[i % pts.length];
    return addTank(s, { ...sp, x: p.x, y: p.y, hull: p.x < cx ? 0 : Math.PI });
  });
}

// rinascita automatica a fine ondata alle partenze centrali (by 0)
function reviveTank(s, t) {
  const players = s.tanks.filter((o) => o.alive && o.kind === 'p');
  const pts = centerSpawns(s, 8);
  const p = pts.find((q) => !players.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 1.2)) || pts[0];
  Object.assign(t, { alive: true, hp: 1, hpMax: 1, x: p.x, y: p.y, shield: false, pu: null, turbo: 0, laser: 0, inv: 2, stun: 0, reload: 0, rv: 0, rvBy: 0 });
  emit(s, { e: 'rev', id: t.id, x: p.x, y: p.y, by: 0 });
}

// ------------------------------------------------------------------ rianimazione fra compagni (ondate)
// un compagno vivo entro REVIVE.radius dal relitto riempie la barra (REVIVE.time s di presenza)
function updateRevive(s, dt) {
  const R_ = C.REVIVE;
  const players = s.tanks.filter((o) => o.kind === 'p');
  const living = players.filter((o) => o.alive);
  for (const t of players) {
    if (t.alive || t.gone) continue;
    if (!living.length) { t.rv = 0; t.rvBy = 0; continue; }
    const helpers = living.filter((o) => Math.hypot(o.x - t.x, o.y - t.y) <= R_.radius);
    if (helpers.length) {
      if (!t.rvBy) { t.rvBy = helpers[0].id; emit(s, { e: 'rvs', id: t.id, by: t.rvBy }); }
      else if (!helpers.some((h) => h.id === t.rvBy)) t.rvBy = helpers[0].id;
      t.rv += dt * (1 + R_.multi * (helpers.length - 1));
      if (t.rv >= R_.time) {
        const by = t.rvBy;
        Object.assign(t, { alive: true, hp: 1, hpMax: 1, shield: false, pu: null, turbo: 0, laser: 0, inv: R_.inv, stun: 0, reload: 0, rv: 0, rvBy: 0 });
        if (s.stats[by]) s.stats[by].revives++;
        emit(s, { e: 'rev', id: t.id, x: +t.x.toFixed(2), y: +t.y.toFixed(2), by });
      }
    } else { t.rvBy = 0; t.rv = Math.max(0, t.rv - dt * R_.decay); }
  }
}

// finiture di un nemico appena nato: velocità dell'ondata, introduzione dei boss
function finishSpawn(s, t, item, gate) {
  const w = s.wave;
  t.speedMul *= (w && w.speedK) || 1;
  if (C.ET[item.et].boss) {
    t.intro = C.BOSS_INTRO; t.ph = 1;
    emit(s, { e: 'bossin', id: t.id, type: item.et, name: C.BOSS_NAMES[item.et], gate });
  } else if (item.et !== 'beamer') t.inv = 0.3;
}

// Beamer: nasce direttamente su una postazione T libera ed emerge in RISE_TIME secondi
function spawnTurret(s) {
  const players = s.tanks.filter((o) => o.alive && o.kind === 'p');
  const nearP = (z) => (players.length ? Math.min(...players.map((p) => Math.hypot(p.x - z.x, p.y - z.y))) : 99);
  let cand = s.mapDef.turrets.filter((z) => !s.tanks.some((o) => o.alive && Math.hypot(o.x - z.x, o.y - z.y) < 1.2));
  if (!cand.length) return null;
  const far = cand.filter((z) => nearP(z) >= 5);
  if (far.length) cand = far;
  const z = R.pick(s, cand);
  const t = addTank(s, { kind: 'z', et: 'beamer', arm: false, x: z.x, y: z.y, hull: Math.atan2(s.map.h / 2 - z.y, s.map.w / 2 - z.x), rise: C.RISE_TIME, wave: s.wave.n });
  t.aim = t.hull;
  return t;
}

// nemico fuori dall'arena: nasce in una zona Z dell'anello esterno ed entra dai varchi
function spawnOutside(s, item) {
  const m = s.mapDef, w = s.wave;
  if (item.et === 'beamer') return spawnTurret(s);
  const players = s.tanks.filter((o) => o.alive && o.kind === 'p');
  const nearP = (x, y) => (players.length ? Math.min(...players.map((p) => Math.hypot(p.x - x, p.y - y))) : 99);
  const zs = m.zones.filter((z) => !s.tanks.some((o) => o.alive && Math.hypot(o.x - z.x, o.y - z.y) < 1));
  const gate = (z) => m.gates[z.gate];
  let cand = zs.filter((z) => nearP(z.x, z.y) >= 9 && nearP(gate(z).x, gate(z).y) >= 6);
  if (w.siegeLeft > 0 && w.siegeSide) {
    const side = cand.filter((z) => gate(z).side === w.siegeSide);
    if (side.length) cand = side; else { const any = zs.filter((z) => gate(z).side === w.siegeSide); if (any.length) cand = any; }
  }
  if (w.allGates && cand.length) {
    // orda: i varchi a rotazione, tutti insieme
    for (let k = 0; k < m.gates.length; k++) {
      const gi = (w.rr + k) % m.gates.length;
      const here = cand.filter((z) => z.gate === gi);
      if (here.length) { cand = here; w.rr = gi + 1; break; }
    }
  } else {
    const fresh = cand.filter((z) => !w.recent.includes(z.gate)); // nascite consecutive su varchi diversi
    if (fresh.length) cand = fresh;
  }
  if (!cand.length) cand = zs.slice().sort((a, b) => nearP(b.x, b.y) - nearP(a.x, a.y)).slice(0, 3);
  if (!cand.length) cand = m.zones;
  const z = R.pick(s, cand);
  w.recent.push(z.gate);
  while (w.recent.length > Math.max(1, Math.min(2, m.gates.length - 1))) w.recent.shift();
  const g = gate(z);
  const np = s.tanks.filter((o) => o.kind === 'p').length;
  const t = addTank(s, { kind: 'z', et: item.et, arm: item.arm, x: z.x, y: z.y, hull: Math.atan2(g.dy, g.dx), wave: w.n, players: np });
  finishSpawn(s, t, item, z.gate);
  emit(s, { e: 'gate', i: z.gate });
  return t;
}

function spawnEnemy(s, item) {
  if (s.mapDef.kind === 'zombie' && s.mapDef.gates.length) return spawnOutside(s, item);
  const players = s.tanks.filter((o) => o.alive && o.kind === 'p');
  const zones = s.mapDef.zones;
  const score = (z) => (players.length ? Math.min(...players.map((p) => Math.hypot(p.x - z.x, p.y - z.y))) : 99);
  let cand = zones.filter((z) => score(z) >= 6 && !s.tanks.some((o) => o.alive && Math.hypot(o.x - z.x, o.y - z.y) < 1));
  if (!cand.length) cand = zones.slice().sort((a, b) => score(b) - score(a)).slice(0, 2);
  const z = R.pick(s, cand);
  const np = s.tanks.filter((o) => o.kind === 'p').length;
  const t = addTank(s, { kind: 'z', et: item.et, arm: item.arm, x: z.x, y: z.y, hull: R.next(s) * TAU, wave: s.wave.n, players: np });
  finishSpawn(s, t, item, -1);
  return t;
}

// ------------------------------------------------------------------ ondate
function startWave(s, n) {
  const w = s.wave;
  const np = s.tanks.filter((t) => t.kind === 'p').length || 1;
  w.n = n; w.state = 'active'; w.boss = W.isBossWave(n);
  const mod = w.nextFor === n ? w.nextMod : W.pickMod(s, n);
  w.nextFor = 0; w.nextMod = null;
  w.mod = mod;
  w.queue = W.compose(s, n, np, mod, { turrets: (s.mapDef.turrets || []).length });
  w.spawnT = 0; w.total = w.queue.length;
  const ma = Math.round((6 + Math.floor(n / 2) + 2 * np) * 1.5);
  w.maxAlive = mod === 'horde' ? Math.min(60, Math.round(ma * 1.6)) : Math.min(36, ma);
  w.speedK = (mod === 'night' ? 1.15 : 1) * (n > 20 ? 1 + Math.min(0.45, 0.012 * (n - 20)) : 1);
  w.gap = mod === 'horde' ? 0.25 : 0.55;
  w.allGates = mod === 'horde';
  w.siegeSide = mod === 'siege' ? ['n', 's', 'w', 'e'][R.int(s, 4)] : null;
  w.siegeLeft = mod === 'siege' ? Math.ceil(w.total / 2) : 0;
  w.recent = []; w.rr = 0; w.died = 0; w.lastN = -1;
  for (const t of s.tanks) if (t.kind === 'p' && !t.alive && !t.gone) reviveTank(s, t);
  emit(s, { e: 'wave', n, boss: w.boss ? 1 : 0, total: w.total, mod, name: mod ? C.MOD_NAMES[mod] : null });
}

function updateWaves(s, dt) {
  const w = s.wave, sc = s.score;
  const players = s.tanks.filter((t) => t.kind === 'p');
  const anyAlive = players.some((t) => t.alive);
  if (w.state === 'idle') { startWave(s, 1); return; }
  sc.comboT = Math.max(0, sc.comboT - dt);
  if (sc.comboT <= 0 && sc.combo > 1) sc.combo = 1;
  if (!anyAlive && w.state !== 'over') {
    w.state = 'over';
    s.over = { gameOver: true, wave: w.n };
    emit(s, { e: 'gameover', wave: w.n });
    return;
  }
  updateRevive(s, dt);
  if (w.state === 'active') {
    const enemies = s.tanks.filter((t) => t.alive && t.kind === 'z');
    w.spawnT -= dt;
    if (w.queue.length && w.spawnT <= 0 && enemies.length < w.maxAlive) {
      spawnEnemy(s, w.queue.shift());
      if (w.siegeLeft > 0) w.siegeLeft--;
      w.spawnT = w.gap;
    }
    const left = enemies.length;
    if (!w.queue.length && left > 0 && left <= 3 && left !== w.lastN) { w.lastN = left; emit(s, { e: 'last', left, ids: enemies.map((t) => t.id) }); }
    if (!w.queue.length && !enemies.length) {
      const flawless = w.died === 0;
      const bonus = w.n * C.SCORE.clear * (flawless ? 2 : 1);
      sc.pts += bonus;
      w.state = 'clear'; w.inter = w.boss ? 7 : 5;
      emit(s, { e: 'clear', n: w.n, bonus, flawless: flawless ? 1 : 0 });
      w.nextFor = w.n + 1; w.nextMod = W.pickMod(s, w.n + 1);
      emit(s, { e: 'intermission', next: w.n + 1, boss: W.isBossWave(w.n + 1) ? 1 : 0, mod: w.nextMod, name: w.nextMod ? C.MOD_NAMES[w.nextMod] : null, secs: w.inter });
    }
  } else if (w.state === 'clear') {
    w.inter -= dt;
    if (w.inter <= 0) {
      s.tanks = s.tanks.filter((t) => t.alive || t.kind === 'p'); // via i rottami dei nemici
      s.shells = []; s.shocks = [];
      startWave(s, w.n + 1);
    }
  }
}

// ------------------------------------------------------------------ FFA: fine round e morte improvvisa
function updateFfa(s, dt) {
  if (s.t >= s.roundTime && s.shrinkRing < Math.ceil(Math.max(s.map.w, s.map.h) / 2)) {
    s.shrinkT -= dt;
    if (s.shrinkT <= 0) {
      s.shrinkT = s.shrinkEvery;
      const k = ++s.shrinkRing;
      emit(s, { e: 'ring', k });
      for (let y = 0; y < s.map.h; y++) {
        for (let x = 0; x < s.map.w; x++) {
          if (Math.min(x, y, s.map.w - 1 - x, s.map.h - 1 - y) !== k) continue;
          const v = s.map.t[y * s.map.w + x];
          if (v !== TILE.WALL && v !== TILE.CLOSED) setTile(s, x, y, TILE.CLOSED);
        }
      }
      for (const t of s.tanks) if (t.alive && P.hitsSolid(s.map, t.x, t.y, t.r * 0.8, (v) => v === TILE.CLOSED)) killTank(s, t, 0, 'wall');
      s.mines = s.mines.filter((m) => P.tileAt(s.map, Math.floor(m.x), Math.floor(m.y)) !== TILE.CLOSED);
    }
  }
  const alive = aliveTanks(s);
  if (alive.length <= 1 && s.endT < 0) s.endT = 1.2; // piccola pausa: lascia vedere gli ultimi colpi
  if (s.endT >= 0) {
    s.endT -= dt;
    if (s.endT <= 0) {
      const now = aliveTanks(s);
      s.over = now.length === 1 ? { winner: now[0].id, draw: false } : { winner: 0, draw: true };
      emit(s, { e: 'over', w: s.over.winner });
    }
  }
}

// ------------------------------------------------------------------ power-up a terra
function updatePickups(s, dt) {
  s.puT -= dt;
  const np = s.tanks.filter((t) => t.kind === 'p').length || 1;
  const max = s.mode === 'waves' ? (s.mapDef.kind === 'zombie' ? Math.min(10, 4 + 2 * np) : 5) : Math.min(4, Math.floor(s.mapDef.spots.length / 2));
  if (s.puT <= 0) {
    s.puT = s.puEvery * (0.8 + R.next(s) * 0.4);
    if (s.pickups.length < max) {
      const free = s.mapDef.spots.filter((p) => !s.pickups.some((o) => o.x === p.x && o.y === p.y) && P.tileAt(s.map, Math.floor(p.x), Math.floor(p.y)) === TILE.FLOOR);
      if (free.length) {
        const p = R.pick(s, free);
        const ty = randomPu(s);
        const pk = { id: s.nextId++, x: p.x, y: p.y, ty };
        s.pickups.push(pk);
        emit(s, { e: 'pu', id: pk.id, x: pk.x, y: pk.y, ty });
      }
    }
  }
  for (const t of s.tanks) {
    if (!t.alive || t.kind === 'z' || t.pu) continue;
    const i = s.pickups.findIndex((p) => Math.hypot(p.x - t.x, p.y - t.y) < 0.6);
    if (i < 0) continue;
    const [pk] = s.pickups.splice(i, 1);
    t.pu = pk.ty;
    emit(s, { e: 'pg', id: pk.id, by: t.id, ty: pk.ty });
  }
}

// ------------------------------------------------------------------ passo di simulazione
function cleanInput(i) {
  i = i || {};
  let mx = +i.mx || 0, my = +i.my || 0;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  if (!isFinite(mx) || !isFinite(my)) { mx = 0; my = 0; }
  return { mx, my, aim: isFinite(+i.aim) ? +i.aim : null, fire: !!i.fire, mine: !!i.mine, use: !!i.use, boom: false };
}

function step(s, inputs, dt) {
  dt = dt || C.DT;
  if (s.over) return;
  s.t += dt; s.tick++;
  inputs = inputs || {};
  for (const t of s.tanks) {
    if (!t.alive) continue;
    t.inp = t.ai ? ai.think(s, t, dt, API) : cleanInput(inputs[t.id]);
  }
  for (const t of s.tanks) if (t.alive) updateTank(s, t, t.inp, dt);
  separate(s);
  touches(s);
  updatePickups(s, dt);
  updateMines(s, dt);
  updateShells(s, dt);
  updateShocks(s, dt);
  // esplosioni in coda (anche a catena, con un tetto per sicurezza)
  for (let n = 0; s.booms.length && n < 60; n++) { const b = s.booms.shift(); explode(s, b.x, b.y, b.r, b); }
  if (s.mode === 'waves') updateWaves(s, dt); else updateFfa(s, dt);
}

function updateTank(s, t, inp, dt) {
  t.reload = Math.max(0, t.reload - dt);
  t.inv = Math.max(0, t.inv - dt);
  t.turbo = Math.max(0, t.turbo - dt);
  if (inp.aim != null) {
    if (t.aimRate) {
      const d = P.angDiff(t.aim, inp.aim), m = t.aimRate * dt;
      t.aim += Math.abs(d) <= m ? d : Math.sign(d) * m;
    } else t.aim = inp.aim;
  }
  if (t.stun > 0) { t.stun -= dt; return; }
  if (t.dash) {
    const d = t.dash;
    d.t -= dt;
    const blocked = P.moveDelta(s.map, t, d.dx * d.sp * dt, d.dy * d.sp * dt, t.r);
    t.hull = Math.atan2(d.dy, d.dx);
    if (blocked || d.t <= 0) { t.dash = null; if (blocked) { t.stun = C.ET.charger.stun; emit(s, { e: 'stun', id: t.id }); } }
  } else if (t.tele <= 0 || t.et === 'boss1') {
    P.stepTank(s.map, t, inp.mx, inp.my, dt, t.speedMul * (t.turbo > 0 ? P.K.TURBO : 1));
  }
  if (t.laser > 0) {
    t.laser -= dt;
    if (t.laser <= 0) { t.laser = 0; fireBeam(s, t, t.aim, { kd: 'laser' }); }
  }
  if (inp.boom && t.et === 'bloater') { killTank(s, t, t.id, 'self'); return; }
  if (t.kind === 'z') return;
  if (inp.fire && t.reload <= 0 && countShells(s, t.id) < C.MAX_SHELLS) {
    t.reload = s.fireCd;
    fireShell(s, t, t.aim, 'n');
  }
  if (inp.mine) dropMine(s, t, false);
  if (inp.use) usePowerup(s, t);
}

// i carri non si sovrappongono (i nemici fra loro si spingono più dolcemente)
function separate(s) {
  const ts = s.tanks.filter((t) => t.alive);
  for (let i = 0; i < ts.length; i++) {
    for (let j = i + 1; j < ts.length; j++) {
      const a = ts[i], b = ts[j];
      const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.001, p = (min - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
      P.pushOut(s.map, a, a.r, P.tankSolid); P.pushOut(s.map, b, b.r, P.tankSolid);
    }
  }
}

// nemici "da contatto": shambler, charger in corsa, boss gigante
function touches(s) {
  for (const t of s.tanks) {
    if (!t.alive || t.kind !== 'z' || !C.ET[t.et].touch || t.stun > 0 || t.intro > 0) continue;
    if (t.et === 'charger' && !t.dash) continue;
    for (const v of s.tanks) {
      if (!v.alive || v.kind === 'z' || !hostile(s, 'e', v)) continue;
      if (Math.hypot(v.x - t.x, v.y - t.y) < t.r + v.r + 0.02) hurtTank(s, v, 1, t.id, 'touch');
    }
  }
}

function updateMines(s, dt) {
  for (const m of s.mines) {
    m.age += dt;
    m.fuse -= dt;
    if (m.age >= C.MINE.arm) {
      const trg = m.big ? 1.3 : C.MINE.trigger;
      for (const t of s.tanks) {
        if (t.alive && Math.hypot(t.x - m.x, t.y - m.y) < trg && hostile(s, m.team, t)) { m.fuse = 0; break; }
      }
    }
  }
  for (const m of s.mines) {
    if (m.fuse > 0 || m.dead) continue;
    m.dead = true;
    emit(s, { e: 'mx', id: m.id });
    s.booms.push({ x: m.x, y: m.y, r: m.big ? C.MINE.bigRadius : C.MINE.radius, team: m.team, owner: m.owner, cause: 'mine', dmg: 5 });
  }
  s.mines = s.mines.filter((m) => !m.dead);
}

function updateShells(s, dt) {
  for (const sh of s.shells) {
    if (sh.dead) continue;
    sh.age += dt;
    if (sh.age > 12) { killShell(s, sh, 'ttl'); continue; }
    const r = P.advanceShell(s.map, sh, dt);
    if (r === 2) { killShell(s, sh, 'wall'); continue; }
    if (r === 1) emit(s, { e: 'rc', id: sh.id, x: +sh.x.toFixed(2), y: +sh.y.toFixed(2), vx: +sh.vx.toFixed(2), vy: +sh.vy.toFixed(2), b: sh.bounces });
    // contro i carri
    for (const t of s.tanks) {
      if (!t.alive) continue;
      const d = Math.hypot(t.x - sh.x, t.y - sh.y);
      if (d >= t.r + sh.r) continue;
      if (!hostile(s, sh.team, t)) continue;
      if (sh.owner === t.id && sh.age < 0.15 && sh.bounces === 0) continue;
      if (t.inv > 0 && !t.shield) continue;
      if (sh.blast) { killShell(s, sh, 'tank'); break; }
      hurtTank(s, t, sh.dmg, sh.owner, sh.kind === 'n' || sh.kind === 'pb' ? 'shell' : sh.kind);
      killShell(s, sh, 'tank');
      break;
    }
    if (sh.dead) continue;
    for (const m of s.mines) {
      if (!m.dead && Math.hypot(m.x - sh.x, m.y - sh.y) < 0.4) { m.fuse = 0; killShell(s, sh, 'mine'); break; }
    }
  }
  // proiettili contro proiettili
  const live = s.shells.filter((x) => !x.dead);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (a.dead || b.dead || a.owner === b.owner) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + 0.04) { killShell(s, a, 'shell'); killShell(s, b, 'shell'); }
    }
  }
  s.shells = s.shells.filter((x) => !x.dead);
}

// onde d'urto dei boss: fascia in espansione, fermata dai muri (ci si ripara dietro)
function updateShocks(s, dt) {
  for (const k of s.shocks) {
    k.r += k.sp * dt;
    for (const v of s.tanks) {
      if (!v.alive || v.kind === 'z') continue;
      const dx = v.x - k.x, dy = v.y - k.y, d = Math.hypot(dx, dy);
      if (Math.abs(d - k.r) > 0.45 + v.r) continue;
      if (P.rayDist(s.map, k.x, k.y, Math.atan2(dy, dx), d, P.shellSolid) < d - 0.1) continue;
      hurtTank(s, v, 1, k.o, 'shock');
    }
  }
  s.shocks = s.shocks.filter((k) => k.r < k.max);
}

// tutto ciò che serve a un nuovo client per ricostruire la scena
function snapshotEvents(s) {
  const ev = [];
  for (const t of s.tanks) ev.push({ e: 'ts', id: t.id, pid: t.pid, kind: t.kind, et: t.et, arm: t.arm, col: t.col, name: t.name, r: t.r, hpMax: t.hpMax, x: t.x, y: t.y });
  for (const sh of s.shells) ev.push({ e: 'sh', id: sh.id, o: sh.owner, x: sh.x, y: sh.y, vx: sh.vx, vy: sh.vy, kd: sh.kind, r: sh.r, mb: sh.maxB, b: sh.bounces, fr: sh.free ? 1 : 0 });
  for (const m of s.mines) ev.push({ e: 'mn', id: m.id, x: m.x, y: m.y, big: m.big ? 1 : 0, o: m.owner });
  for (const p of s.pickups) ev.push({ e: 'pu', id: p.id, x: p.x, y: p.y, ty: p.ty });
  return ev;
}
const tileRows = (s) => { const r = []; for (let y = 0; y < s.map.h; y++) r.push(Array.from(s.map.t.subarray(y * s.map.w, (y + 1) * s.map.w)).join('')); return r; };

const API = { P, R, C, emit, pushBack, fireShell, fireBeam, beamHits, dropMine, usePowerup, hurtTank, killTank, explode, spawnEnemy, hostile, tankById, countShells, addTank };
ai = require('./ai');

module.exports = {
  createState, addTank, step, startWave, reviveTank, spawnParticipants, hurtTank, killTank, explode, fireShell, fireBeam, dropMine, usePowerup,
  spawnEnemy, snapshotEvents, tileRows, updateRevive, awardKill, baseScore, hostile, aliveTanks, tankById, cleanInput, API, TILE,
};
