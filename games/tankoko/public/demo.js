// TanKoKo: modalità demo (?demo=ffa|waves|boss|vote|results|lobby). Nessuna rete: un mini-simulatore locale
// produce gli stessi messaggi ('round', 's') del server, così si provano rendering, HUD e schermate.
import { DEMO_MAPS, ZMAPS, makeZombieMap } from './demo-maps.js';

const P = window.PonPhys;
const TAU = Math.PI * 2;
const CH = { '#': 1, '=': 2, B: 3, '~': 4 }; // ',' 'G' 'T' sono pavimento

function parse(def) {
  const w = def.grid[0].length, hh = def.grid.length;
  const t = new Uint8Array(w * hh);
  const spawns = [], spots = [];
  def.grid.forEach((row, y) => [...row].forEach((c, x) => {
    t[y * w + x] = CH[c] || 0;
    if (c >= '1' && c <= '8') spawns.push({ x: x + 0.5, y: y + 0.5 });
    if (c === 'P') spots.push({ x: x + 0.5, y: y + 0.5 });
  }));
  spawns.sort((a, b) => 0);
  def.grid.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'T') spots.push({ x: x + 0.5, y: y + 0.5 }); }));
  return { w, h: hh, t, spawns, spots, grid: def.grid, name: def.name, id: def.id, kind: def.kind || 'arena', gates: def.gates || [] };
}

const WAVE_MODES = ['waves', 'boss', 'intro', 'revive', 'night'];

export function runDemo(mode, api) {
  const { S, t, ensureGame, showScreen, showResults, showVote, applyStatic } = api;
  const q = new URLSearchParams(location.search);
  const me = 'me';
  const prof = api.store.get('zg-profile', null) || { name: 'Fox', avatar: { color: 8, eyes: 1, mouth: 2, acc: 3 } };
  const players = [
    { id: me, name: prof.name, avatar: prof.avatar, connected: true, wins: 2 },
    { id: 'p2', name: 'Panda', avatar: { color: 4, eyes: 3, mouth: 1, acc: 9 }, connected: true, wins: 1 },
    { id: 'p3', name: 'Owl', avatar: { color: 10, eyes: 5, mouth: 4, acc: 12 }, connected: true, wins: 0 },
    { id: 'p4', name: 'Rusty', avatar: { color: 6, eyes: 2, mouth: 3, acc: 13 }, connected: true, wins: 1 },
  ];
  S.me = me;
  const maps = Object.values(DEMO_MAPS);
  const zdef = makeZombieMap(q.get('zmap') || 'graveyard');
  const wavesLike = WAVE_MODES.includes(mode) || (mode === 'lobby' && q.get('mode') === 'waves') || mode === 'gameover';
  const room = {
    t: 'room', code: 'DEMO', you: me, hostId: me, phase: 'lobby', best: 7, bestScore: 48250,
    settings: { mode: wavesLike ? 'waves' : 'ffa', wins: 5, bots: 2, diff: 2, map: q.get('map') || 'random', zmap: q.get('zmap') || 'random', ff: false, cd: 1000 },
    maps: maps.map((m) => ({ id: m.id, name: m.name })),
    zmaps: q.get('nozmaps') ? undefined : Object.values(ZMAPS).map((m) => ({ id: m.id, name: m.name, best: { score: 0, wave: 0 } })),
    players,
  };
  S.room = room;
  api.applyStatic();

  if (mode === 'lobby') { showScreen('lobby'); api.renderLobby(); return; }

  // ---- mini-simulatore
  const waves = wavesLike;
  const def = waves ? zdef : (DEMO_MAPS[q.get('map') || (mode === 'vote' ? 'moat' : 'yard')] || maps[0]);
  const map = parse(def);
  const bossN = Number(q.get('boss') || 1);
  const spectate = q.get('spectate') === '1';
  const tanks = [];
  let nid = 1;
  const add = (o) => { const sp = map.spawns[(nid - 1) % map.spawns.length]; const x = { id: nid++, x: o.x ?? sp.x, y: o.y ?? sp.y, hull: 0, aim: 0, alive: true, flags: 1, pu: 0, ex: 0, hp: 1, reload: 0, wp: null, r: 0.36, ...o }; tanks.push(x); return x; };
  const ts = [];
  const mk = (o, meta) => { const tk = add(o); ts.push({ e: 'ts', id: tk.id, pid: meta.pid || null, kind: meta.kind, et: meta.et || null, arm: !!meta.arm, col: meta.col || 0, name: meta.name || '', r: tk.r, hpMax: tk.hp, x: tk.x, y: tk.y }); return tk; };
  const mine = mk({ pu: 2, reload: 0 }, { pid: me, kind: 'p', col: prof.avatar.color, name: prof.name });
  const gates = map.gates.map((g) => ({ cx: g.x, cz: g.y, dx: g.dx, dz: g.dy }));
  const inArena = (x, y) => { const c = map.grid[Math.floor(y)] && map.grid[Math.floor(y)][Math.floor(x)]; return c && c !== ',' && c !== 'Z' && c !== 'G' && c !== '#'; };
  const S_ = { score: 0, combo: 1, ct: 0, wave: mode === 'boss' || mode === 'intro' ? 5 : 7 };
  const pendLater = [];
  let panda = null, wreck = null;
  const pend = [];
  let k = 0, sid = 1000;
  const emit = (ev) => pend.push({ ...ev, tk: k });
  const zspawn = (et, gi, extra, arm, hp) => {
    const g = gates[gi % gates.length], d = 1.4 + Math.random() * 2.2, side = (Math.random() - 0.5) * 2;
    const x = g.cx - g.dx * d - g.dz * side, y = g.cz - g.dz * d + g.dx * side;
    const big = et.startsWith('boss');
    const tk = mk({ et, x, y, hull: Math.atan2(g.dz, g.dx), aim: Math.atan2(g.dz, g.dx), r: big ? ({ boss1: 0.95, boss2: 0.8, boss3: 0.8 })[et] : 0.38, hp: hp || 1, ...extra }, { kind: 'z', et, arm, name: et });
    tk.hpMax = big ? 28 : tk.hp; ts[ts.length - 1].hpMax = tk.hpMax; tk.gate = gi % gates.length;
    return tk;
  };
  if (!waves) {
    mk({ pu: 4, flags: 1 | 128, ex: 30 }, { pid: 'p2', kind: 'p', col: 4, name: 'Panda' });
    mk({ flags: 1 | 2 }, { pid: 'p3', kind: 'p', col: 10, name: 'Owl' });
    mk({ pu: 5 }, { pid: 'bot0', kind: 'bot', col: 6, name: 'Rusty' });
  } else {
    panda = mk({ pu: 1 }, { pid: 'p2', kind: 'p', col: 4, name: 'Panda' });
    mk({}, { pid: 'p3', kind: 'p', col: 10, name: 'Owl' });
    if (mode === 'boss' || mode === 'intro') {
      const b = zspawn(`boss${bossN}`, 0, { hp: 20, flags: 1 | 16, ex: 0.5 }, false, 20); b.hpMax = 28;
      zspawn('shambler', 1, {}); zspawn('shambler', 2, {});
    } else {
      zspawn('shambler', 0, {}); zspawn('shambler', 1, {}, true, 2); zspawn('spitter', 2, {}); zspawn('bloater', 3, {}); zspawn('charger', 4, { flags: 1 | 16, ex: 0.4 }); zspawn('shambler', 5, {}); zspawn('shambler', 0, {}); zspawn('spitter', 1, {}); zspawn('shambler', 4, {});
      if (mode === 'night') zspawn('beamer', 3, { flags: 1 | 32, ex: 0.6, aim: 0.3 });
    }
    mine.x = 22.5; mine.y = 13.5;
    if (spectate) mine.dead0 = true;
  }
  const rows = () => tanks.filter((x) => x.alive).map((x) => [x.id, Math.round(x.x * 100), Math.round(x.y * 100), Math.round(x.hull * 100), Math.round(x.aim * 100), x.flags, x.pu, Math.round(x.ex * 100), x.hp, Math.round(x.reload * 100)]);
  const tilesRows = () => { const r = []; for (let y = 0; y < map.h; y++) r.push(Array.from(map.t.subarray(y * map.w, (y + 1) * map.w)).join('')); return r; };
  const initEv = [...ts];
  const shells = [];
  const consts = { tick: 30, snapHz: 20, tankR: 0.36, tankSpeed: 2.24, turnRate: 6, turbo: 1.7, shellR: 0.11, shells: { n: { sp: 5.4, r: 0.11, maxB: 1, dmg: 1, blast: 0 }, e: { sp: 3.6, r: 0.13, maxB: 1, dmg: 1, blast: 0 } }, cooldownMs: 1000 };
  const roundMsg = { t: 'round', mode: waves ? 'waves' : 'ffa', round: 3, table: players.map((p, i) => ({ id: i === 0 ? me : p.id, name: p.name, avatar: p.avatar, col: [prof.avatar.color, 4, 10, 6][i], wins: p.wins })), map: { id: map.id, name: map.name, kind: map.kind, w: map.w, h: map.h, grid: map.grid, gates: map.gates, tiles: tilesRows() }, you: mine.id, ts: Date.now(), k: 0, until: 0, roundTime: 90, ev: initEv, ff: false, cd: 1000, consts, wave: waves ? { n: S_.wave, state: 'active' } : null };
  // pickup e mine decorative
  const dec = waves ? [{ x: 20.5, y: 12.5 }, { x: 29.5, y: 12.5 }, { x: 20.5, y: 18.5 }, { x: 29.5, y: 18.5 }] : map.spots.slice(0, 4);
  dec.forEach((p, i) => initEv.push({ e: 'pu', id: 900 + i, x: p.x, y: p.y, ty: ['rocket', 'laser', 'shield', 'turbo'][i] }));
  if (!waves) initEv.push({ e: 'mn', id: 950, x: map.spawns[2].x + 1.5, y: map.spawns[2].y, big: 0, o: 2, age: 4 }, { e: 'mn', id: 951, x: map.spawns[3].x - 2, y: map.spawns[3].y + 1, big: 1, o: 3, age: 0.2 });

  showScreen('game');
  const g = ensureGame();
  if (!g) return;
  g.onRound(roundMsg);
  g.G.phase = 'play';
  g.start();
  g.layoutPads();

  const rnd = (a, b) => a + Math.random() * (b - a);
  const killZ = (x, by) => {
    x.alive = false;
    const boss = x.et.startsWith('boss');
    const pts = (boss ? 500 : 20) * S_.combo;
    emit({ e: 'kill', v: x.id, k: by, c: 'shell', x: x.x, y: x.y, boss, pts, cb: S_.combo });
    S_.score += pts;
    S_.combo = Math.min(8, S_.combo + 1); S_.ct = 1;
    if (S_.combo === 3 || S_.combo === 5 || S_.combo === 8) emit({ e: 'combo', x: S_.combo });
  };
  function step(dt) {
    S_.ct -= dt / 4; if (S_.ct <= 0) { S_.ct = 0; S_.combo = 1; }
    for (const x of tanks) {
      if (!x.alive) continue;
      const foes = tanks.filter((o) => o.alive && o !== x && (waves ? (x.et ? !o.et : !!o.et) : true));
      let near = null, nd = 1e9;
      for (const o of foes) { const d = Math.hypot(o.x - x.x, o.y - x.y); if (d < nd) { nd = d; near = o; } }
      if (x.et === 'beamer') { x.reload = 0; continue; }
      const sp = x.et ? 0.55 : 0.8;
      if (x.et) {
        let tx = near ? near.x : map.w / 2, ty = near ? near.y : map.h / 2;
        if (!inArena(x.x, x.y) && x.gate != null) { const gt = gates[x.gate]; tx = gt.cx + gt.dx * 3; ty = gt.cz + gt.dz * 3; } // prima entra dal cancello
        const a = Math.atan2(ty - x.y, tx - x.x);
        P.stepTank(map, x, Math.cos(a), Math.sin(a), dt, x.et === 'boss1' ? 0.4 : 0.55);
        x.aim = near ? Math.atan2(near.y - x.y, near.x - x.x) : x.hull;
      } else {
        if (!x.wp || Math.hypot(x.wp.x - x.x, x.wp.y - x.y) < 0.6 || Math.random() < 0.004) x.wp = waves ? { x: rnd(10, map.w - 10), y: rnd(7, map.h - 7) } : { x: rnd(2, map.w - 2), y: rnd(2, map.h - 2) };
        const a = Math.atan2(x.wp.y - x.y, x.wp.x - x.x);
        P.stepTank(map, x, Math.cos(a), Math.sin(a), dt, sp);
        if (near) { const want = Math.atan2(near.y - x.y, near.x - x.x); x.aim += P.angDiff(x.aim, want) * Math.min(1, dt * 4); }
      }
      x.reload = Math.max(0, x.reload - dt);
      if (!x.et && near && x.reload <= 0 && nd < 9 && Math.random() < 0.03) {
        x.reload = 1;
        const sh = { id: sid++, x: x.x + Math.cos(x.aim) * 0.62, y: x.y + Math.sin(x.aim) * 0.62, vx: Math.cos(x.aim) * 5.4, vy: Math.sin(x.aim) * 5.4, r: 0.11, bounces: 0, maxB: 1, owner: x.id, age: 0 };
        shells.push(sh);
        emit({ e: 'sh', id: sh.id, o: x.id, x: sh.x, y: sh.y, vx: sh.vx, vy: sh.vy, kd: 'n', r: 0.11, mb: 1, fr: 0 });
      }
      if (x.et === 'spitter' && x.reload <= 0 && near && Math.random() < 0.02) {
        x.reload = 2;
        const sh = { id: sid++, x: x.x + Math.cos(x.aim) * 0.6, y: x.y + Math.sin(x.aim) * 0.6, vx: Math.cos(x.aim) * 3.6, vy: Math.sin(x.aim) * 3.6, r: 0.13, bounces: 0, maxB: 1, owner: x.id, age: 0 };
        shells.push(sh);
        emit({ e: 'sh', id: sh.id, o: x.id, x: sh.x, y: sh.y, vx: sh.vx, vy: sh.vy, kd: 'e', r: 0.13, mb: 1, fr: 1 });
      }
    }
    for (const sh of shells) {
      sh.age += dt;
      const b0 = sh.bounces;
      const r = P.advanceShell(map, sh, dt);
      if (r === 2 || sh.age > 6) { sh.dead = true; emit({ e: 'sd', id: sh.id, x: sh.x, y: sh.y, w: 'wall' }); continue; }
      if (sh.bounces !== b0) emit({ e: 'rc', id: sh.id, x: sh.x, y: sh.y, vx: sh.vx, vy: sh.vy, b: sh.bounces });
      for (const x of tanks) {
        if (!x.alive || x.id === sh.owner || Math.hypot(x.x - sh.x, x.y - sh.y) > x.r + sh.r) continue;
        if (waves && !x.et) continue; // gli alleati non muoiono nella demo a ondate
        sh.dead = true; emit({ e: 'sd', id: sh.id, x: sh.x, y: sh.y, w: 'tank' });
        x.hp -= 1;
        if (x.hp <= 0 && !x.et?.startsWith('boss')) {
          if (x.et) killZ(x, sh.owner);
          else { x.alive = false; emit({ e: 'kill', v: x.id, k: sh.owner, c: 'shell', x: x.x, y: x.y, boss: false }); setTimeout(() => revive(x), 2500); }
        }
        break;
      }
    }
    for (let i = shells.length - 1; i >= 0; i--) if (shells[i].dead) shells.splice(i, 1);
    for (let i = tanks.length - 1; i >= 0; i--) if (!tanks[i].alive && tanks[i].et) tanks.splice(i, 1);
  }
  function revive(x) { x.alive = true; x.hp = Math.max(1, x.hpMax || 1); const sp = map.spawns[x.id % map.spawns.length]; x.x = sp.x; x.y = sp.y; emit({ e: 'ts', id: x.id, pid: null, kind: 'bot', et: x.et, col: 6, name: 'Rusty', r: x.r, hpMax: 1, x: x.x, y: x.y }); }
  const aliveZ = () => tanks.filter((x) => x.et && x.alive).length;
  // zombie in arrivo dai cancelli, con evento `gate`
  let spawnT = 1.5, gi = 0;
  function spawnTick(dt) {
    if (!waves || mode === 'revive' && false) return;
    spawnT -= dt;
    if (spawnT > 0 || aliveZ() >= (mode === 'night' ? 10 : 14)) return;
    spawnT = 2.2 + Math.random() * 1.5;
    gi = (gi + 1 + ((Math.random() * 2) | 0)) % gates.length;
    emit({ e: 'gate', i: gi });
    const et = ['shambler', 'shambler', 'spitter', 'bloater', 'charger'][(Math.random() * 5) | 0];
    const z = zspawn(et, gi, {}, false, 1);
    emit({ e: 'ts', id: z.id, pid: null, kind: 'z', et, arm: false, col: 0, name: et, r: z.r, hpMax: 1, x: z.x, y: z.y });
  }

  // ---- copioni dei modi dimostrativi
  const later = (ms, fn) => setTimeout(fn, ms);
  if (waves) {
    later(600, () => emit({ e: 'wave', n: S_.wave, boss: mode === 'boss' || mode === 'intro' ? 1 : 0, total: 20, mod: mode === 'night' ? 'night' : mode === 'waves' ? 'horde' : null, name: null }));
    if (q.get('inter') === '1') {
      later(1500, () => { emit({ e: 'clear', n: S_.wave, bonus: S_.wave * 100, flawless: 1 }); emit({ e: 'intermission', next: S_.wave + 1, boss: 0, mod: 'night', name: null, secs: 7 }); });
    }
    if (q.get('last') === '1') later(1500, () => emit({ e: 'last', left: 3, ids: tanks.filter((x) => x.et && x.alive).slice(0, 3).map((x) => x.id) }));
  }
  if (mode === 'intro' || mode === 'boss') {
    later(1200, () => { const b = tanks.find((x) => x.et && x.et.startsWith('boss')); emit({ e: 'bossin', id: b.id, type: b.et, name: { en: 'THE GRAVE ENGINE', it: 'IL MOTORE FUNEBRE' }, gate: 0 }); });
    later(9000, () => { const b = tanks.find((x) => x.et && x.et.startsWith('boss')); if (b) emit({ e: 'phase', id: b.id, ph: 2, x: b.x, y: b.y, hp: b.hp }); });
  }
  let wprog = 0, reviverId = null;
  if (spectate || mode === 'revive') {
    const dead = spectate ? mine : panda;
    dead.alive = false;
    const wx = spectate ? mine.x : mine.x + 3, wy = spectate ? mine.y : mine.y + 1;
    wreck = { id: dead.id, x: wx, y: wy };
    reviverId = spectate ? panda.id : mine.id;
    if (mode === 'revive') { mine.x = wx - 1.2; mine.y = wy; mine.wp = { x: mine.x, y: mine.y }; }
  }
  if (mode === 'revive') { S_.score = 1240; S_.combo = 3; S_.ct = 1; }

  let last = performance.now(), tAcc = 0;
  setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; tAcc += dt;
    const n = Math.max(1, Math.round(dt * 30));
    for (let i = 0; i < n; i++) { k++; step(1 / 30); spawnTick(1 / 30); }
    if (wreck) { // il recupero avanza e si ripete
      wprog += dt / 3.2;
      if (wprog >= 1) {
        wprog = 0;
        const dead = tanks.find((x) => x.id === wreck.id);
        if (mode === 'revive' && dead) { dead.alive = true; emit({ e: 'rev', id: dead.id, x: wreck.x, y: wreck.y, by: reviverId }); wreck = null; later(3000, () => { const w = { x: mine.x + 3, y: mine.y }; dead.alive = false; wreck = { id: dead.id, x: w.x, y: w.y }; }); }
      }
    }
    const e = pend.splice(0);
    const snap = { t: 's', k, ts: Date.now(), T: rows(), e, a: [], w: waves ? [S_.wave, 1, aliveZ()] : undefined, tm: Math.round(k / 3) };
    if (waves) { snap.sc = [S_.score, S_.combo, Math.round(S_.ct * 40)]; snap.D = wreck ? [[wreck.id, Math.round(wreck.x * 100), Math.round(wreck.y * 100), wprog > 0.05 ? Math.round(wprog * 100) : 0, wprog > 0.05 ? reviverId : 0]] : []; }
    g.onSnapshot(snap);
  }, 50);

  if (mode === 'gameover') {
    later(700, () => api.showOver({ t: 'over', wave: 12, best: 9, newBest: true, score: 83450, bestScore: 48250, newBestScore: true, map: 'graveyard', kills: 152, rows: players.map((p, i) => ({ id: p.id, name: p.name, avatar: p.avatar, col: i, kills: [58, 41, 33, 20][i], revives: [3, 5, 1, 0][i], score: [31200, 24100, 17050, 11100][i] })) }));
  }
  if (mode === 'results') {
    setTimeout(() => showResults({ t: 'res', round: 3, draw: false, winner: me, target: 5, done: null, feed: [{ v: 'Panda', k: prof.name, c: 'shell' }, { v: 'Owl', k: 'Panda', c: 'mine' }, { v: 'Rusty', k: 'Rusty', c: 'self' }], scores: players.map((p, i) => ({ id: p.id, name: p.name, avatar: p.avatar, col: i, wins: p.wins + (i === 0 ? 1 : 0), kills: [4, 2, 1, 3][i] })) }), 300);
  }
  if (mode === 'vote') {
    setTimeout(() => {
      showVote({ t: 'vote', until: Date.now() + 7000, cands: ['fortress', 'islands', 'zigzag'].map((id) => ({ id, name: DEMO_MAPS[id].name, w: 22, h: 13, grid: DEMO_MAPS[id].grid })) });
      S.votes = { fortress: 2, islands: 1, zigzag: 0 }; S.myVote = 'islands';
      const gg = ensureGame(); if (gg) for (const el of gg.hOverlay.querySelectorAll('.vcard')) { el.classList.toggle('on', el.dataset.id === 'islands'); el.querySelector('.vc').textContent = String(S.votes[el.dataset.id]); }
    }, 300);
  }
}
