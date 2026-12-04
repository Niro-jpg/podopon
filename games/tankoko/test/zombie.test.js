'use strict';
// Modalità zombie: mappe grandi con varchi, nascite nell'anello esterno, rianimazione, punteggio, modificatori, boss.
const test = require('node:test');
const assert = require('node:assert');
process.env.TANKOKO_FAST = '1';
const P = require('../public/phys');
const C = require('../server/consts');
const W = require('../server/waves');
const AI = require('../server/ai');
const Sim = require('../server/sim');
const { Room } = require('../server/room');
const { loadMaps, loadZMaps, validateMap, inRing, inArena, parseMap } = require('../server/maps');

const zmaps = loadZMaps();
const arenas = loadMaps();

// stato a ondate su una mappa zombie con n giocatori al centro, invulnerabili
function zsetup(map, n = 1, seed = 1) {
  const s = Sim.createState({ map, mode: 'waves', seed, roundTime: 999 });
  const specs = Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i, col: i, kind: 'p' }));
  const tanks = Sim.spawnParticipants(s, specs);
  s.puT = 1e9;
  for (const t of tanks) t.inv = 1e9;
  return { s, tanks };
}
const run = (s, sec, inp) => { for (let i = 0, n = Math.round(sec * 30); i < n && !s.over; i++) Sim.step(s, inp || {}); };
const evs = (s, name) => s.ev.filter((e) => e.e === name);
const flush = (s) => { const o = s.ev; s.ev = []; return o; };
const stat = (s) => { s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 3; s.wave.nextFor = 0; };

// ------------------------------------------------------------------ mappe
test('ci sono 6 mappe zombie valide e diverse, e le arene restano valide', () => {
  assert.strictEqual(zmaps.length, 6);
  assert.strictEqual(new Set(zmaps.map((m) => m.grid.join(''))).size, 6);
  for (const m of zmaps) {
    assert.deepStrictEqual(validateMap(m), [], m.id);
    assert.strictEqual(m.kind, 'zombie');
    assert.strictEqual(m.w, 50); assert.strictEqual(m.h, 31);
    assert.ok(m.gates.length >= 6 && m.gates.length <= 10);
    assert.ok(m.gates.every((g) => g.len === 3));
    assert.ok(m.zones.length >= 12 && m.turrets.length >= 6 && m.spots.length >= 10);
    assert.ok(m.name.en && m.name.it);
  }
  assert.strictEqual(arenas.length, 10);
  for (const m of arenas) { assert.deepStrictEqual(validateMap(m), [], m.id); assert.strictEqual(m.kind, 'arena'); }
  assert.ok(zmaps.every((z) => !arenas.some((a) => a.id === z.id)));
});

test('la validazione zombie segnala varco stretto, zona fuori dall\'anello e simmetria', () => {
  const m = zmaps[0];
  const g = m.grid.map((r) => r.split(''));
  g[4][11] = '#'; // varco largo 2
  g[10][20] = 'Z'; // zona dentro l'arena
  g[12][7] = 'B';
  const errs = validateMap(parseMap({ id: 'x', name: { en: 'x', it: 'x' }, kind: 'zombie', grid: g.map((r) => r.join('')) }));
  assert.ok(errs.some((e) => e.includes('varco')));
  assert.ok(errs.some((e) => e.includes('zona') || e.includes('arena')));
  assert.ok(errs.some((e) => e.includes('simmetrica')));
});

test('varchi: centro, direzione verso l\'interno, lati', () => {
  const m = zmaps[0];
  for (const g of m.gates) {
    assert.ok(Math.abs(g.dx) + Math.abs(g.dy) === 1);
    const inside = { x: g.x + g.dx * 2, y: g.y + g.dy * 2 };
    assert.ok(inArena(Math.floor(inside.x), Math.floor(inside.y)), 'la direzione guarda verso l\'arena');
  }
  assert.deepStrictEqual([...new Set(m.gates.map((g) => g.side))].sort(), ['e', 'n', 's', 'w']);
});

// ------------------------------------------------------------------ velocità
test('il carro percorre circa 2.7 celle/s e le costanti arrivano al client', () => {
  assert.strictEqual(P.K.TANK_SPEED, 2.7);
  const { s, tanks } = zsetup(zmaps[0]);
  const t = tanks[0];
  t.hull = 0;
  const x0 = t.x;
  for (let i = 0; i < 30; i++) Sim.step(s, { [t.id]: { mx: 1, my: 0 } });
  assert.ok(Math.abs(t.x - x0 - 2.7) < 0.12, 'distanza in 1 s: ' + (t.x - x0));
  assert.ok(C.ET.shambler.speed < 1.5 && C.SHELL.n.sp < 5.5 && C.ET.charger.dash <= 7.5);
  let clock = 1000;
  const room = new Room('Z', () => {}, { maps: arenas, zmaps, now: () => clock, autoLoop: false });
  const send = () => {}; send.raw = () => {};
  const p = room.addPlayer('tok' + '0'.repeat(20), { name: 'A' }, send);
  room.updateSettings({ mode: 'waves' });
  room.start();
  const r = room.roundMsg(p);
  assert.strictEqual(r.consts.tankSpeed, 2.7);
  assert.strictEqual(r.consts.shells.n.sp, 5.4);
  assert.ok(r.consts.waves.revive.time === 3 && r.consts.waves.combo.max === 8);
  assert.strictEqual(r.map.kind, 'zombie');
  assert.strictEqual(r.map.w, 50);
  assert.ok(r.map.gates.length >= 6 && ['x', 'y', 'dx', 'dy'].every((k) => k in r.map.gates[0]));
});

// ------------------------------------------------------------------ stanze: quali mappe
function mkRoom(n = 2) {
  let clock = 1000;
  const room = new Room('T', () => {}, { maps: arenas, zmaps, now: () => clock, autoLoop: false });
  const msgs = [];
  const ps = [];
  for (let k = 0; k < n; k++) {
    const send = (m) => msgs.push(m); send.raw = (str) => msgs.push(JSON.parse(str));
    ps.push(room.addPlayer('tk' + k + '0'.repeat(18), { name: 'P' + k }, send));
  }
  const adv = (ms) => { for (let t = 0; t < ms; t += 34) { clock += 34; room.tick(); } };
  return { room, ps, msgs, adv };
}

test('le ondate usano solo mappe zombie, il FFA e il voto solo arene; impostazione zmap', () => {
  const { room, msgs } = mkRoom(2);
  const rm = msgs.filter((m) => m.t === 'room').pop();
  assert.strictEqual(rm.maps.length, 10);
  assert.strictEqual(rm.zmaps.length, 6);
  assert.strictEqual(rm.settings.zmap, 'random');
  assert.ok(rm.zmaps.every((z) => z.id && z.name.en));
  assert.ok(rm.maps.every((a) => arenas.some((x) => x.id === a.id)));
  room.updateSettings({ zmap: 'nope' });
  assert.strictEqual(room.settings.zmap, 'random');
  room.updateSettings({ zmap: 'plaza', map: 'yard' });
  assert.strictEqual(room.settings.zmap, 'plaza');
  room.updateSettings({ mode: 'waves' });
  room.start();
  assert.strictEqual(room.sim.mapDef.id, 'plaza');
  room.toLobby();
  room.updateSettings({ zmap: 'random' });
  const seen = new Set();
  for (let i = 0; i < 25; i++) { room.start(); assert.strictEqual(room.sim.mapDef.kind, 'zombie'); seen.add(room.sim.mapDef.id); room.toLobby(); }
  assert.ok(seen.size >= 3, 'a sorte fra le mappe zombie');
  room.updateSettings({ mode: 'ffa', map: 'random' });
  for (let i = 0; i < 12; i++) { room.start(); assert.strictEqual(room.sim.mapDef.kind, 'arena'); assert.strictEqual(room.sim.mapDef.w, 22); room.toLobby(); }
  room.updateSettings({ mode: 'ffa', map: 'yard', wins: 3 });
  room.start();
  room.startVote();
  assert.ok(room.vote.cands.every((c) => arenas.some((a) => a.id === c.id) && c.w === 22));
});

// ------------------------------------------------------------------ nascite e percorsi
for (const m of zmaps) {
  test(`mappa ${m.id}: i nemici nascono nell'anello, entrano dai varchi e raggiungono il giocatore`, () => {
    const { s, tanks } = zsetup(m);
    const me = tanks[0];
    let reached = false, spawned = 0, inside = false;
    const seen = new Set();
    for (let i = 0; i < 30 * 70 && !reached; i++) {
      Sim.step(s, {});
      for (const e of s.ev) {
        if (e.e === 'ts' && e.kind === 'z') {
          spawned++;
          assert.ok(inRing(Math.floor(e.x), Math.floor(e.y)), `nato fuori anello ${e.x},${e.y}`);
        }
        if (e.e === 'gate') assert.ok(e.i >= 0 && e.i < m.gates.length);
      }
      s.ev.length = 0;
      for (const t of s.tanks) {
        if (!t.alive || t.kind !== 'z') continue;
        seen.add(t.id);
        if (inArena(Math.floor(t.x), Math.floor(t.y))) inside = true;
        if (Math.hypot(t.x - me.x, t.y - me.y) < t.r + me.r + 0.1) reached = true;
      }
    }
    assert.ok(spawned >= 3);
    assert.ok(inside, 'entrati nell\'arena');
    assert.ok(reached, 'raggiunto il giocatore al centro');
  });
  test(`mappa ${m.id}: il boss passa da un varco`, () => {
    for (const seed of [1, 2]) {
      const { s, tanks } = zsetup(m, 1, seed);
      s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 5; s.wave.nextFor = 0;
      const b = Sim.spawnEnemy(s, { et: 'boss1', arm: false });
      assert.ok(inRing(Math.floor(b.x), Math.floor(b.y)));
      let through = false, reached = false;
      for (let i = 0; i < 30 * 150 && !reached; i++) {
        Sim.step(s, {});
        if (inArena(Math.floor(b.x), Math.floor(b.y))) through = true;
        if (Math.hypot(b.x - tanks[0].x, b.y - tanks[0].y) < b.r + tanks[0].r + 0.1) reached = true;
        s.ev.length = 0;
      }
      assert.ok(through, `boss entrato (seme ${seed}) pos ${b.x.toFixed(1)},${b.y.toFixed(1)}`);
      assert.ok(reached, `boss arrivato al giocatore (seme ${seed}) pos ${b.x.toFixed(1)},${b.y.toFixed(1)}`);
    }
  });
}

test('boss 2 e 3 entrano nell\'arena dai varchi', () => {
  for (const et of ['boss2', 'boss3']) {
    const { s } = zsetup(zmaps[1]);
    s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 10;
    const b = Sim.spawnEnemy(s, { et });
    let through = false;
    for (let i = 0; i < 30 * 120 && !through; i++) { Sim.step(s, {}); s.ev.length = 0; through = inArena(Math.floor(b.x), Math.floor(b.y)); }
    assert.ok(through, et);
  }
});

test('nascite: si distribuiscono su varchi diversi e lontano dai giocatori', () => {
  const m = zmaps[0];
  const { s, tanks } = zsetup(m);
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 3; s.wave.nextFor = 0;
  const gates = [];
  for (let i = 0; i < 12; i++) { const t = Sim.spawnEnemy(s, { et: 'shambler' }); s.tanks.splice(s.tanks.indexOf(t), 1); gates.push(evs(s, 'gate').pop().i); s.ev.length = 0; }
  assert.ok(new Set(gates).size >= 5, 'varchi usati: ' + new Set(gates).size);
  for (let i = 1; i < gates.length; i++) assert.notStrictEqual(gates[i], gates[i - 1]);
  // un giocatore fuori dal varco 0: i nemici non nascono lì
  const g0 = m.gates[0];
  tanks[0].x = g0.x - g0.dx * 2; tanks[0].y = g0.y - g0.dy * 2;
  for (let i = 0; i < 20; i++) {
    const t = Sim.spawnEnemy(s, { et: 'shambler' });
    s.tanks.splice(s.tanks.indexOf(t), 1);
    const z = evs(s, 'gate').pop().i;
    s.ev.length = 0;
    assert.ok(Math.hypot(m.gates[z].x - tanks[0].x, m.gates[z].y - tanks[0].y) >= 6);
    assert.ok(Math.hypot(t.x - tanks[0].x, t.y - tanks[0].y) >= 9);
  }
});

test('Beamer: nasce su una postazione T, emerge per 1.2 s prima di poter bloccare la mira', () => {
  const m = zmaps[2];
  const { s, tanks } = zsetup(m);
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 7; s.wave.nextFor = 0;
  flush(s);
  const b = Sim.spawnEnemy(s, { et: 'beamer', arm: false });
  assert.ok(m.turrets.some((t) => t.x === b.x && t.y === b.y), 'su una T');
  assert.ok(Math.abs(evs(s, 'ts')[0].rise - C.RISE_TIME) < 1e-9);
  // il giocatore in linea di vista (prima direzione libera)
  for (let k = 0; k < 16; k++) {
    const ang = (k * Math.PI) / 8, px = b.x + Math.cos(ang) * 2, py = b.y + Math.sin(ang) * 2;
    if (P.tileAt(s.map, Math.floor(px), Math.floor(py)) === 0 && P.segClear(s.map, b.x, b.y, px, py, 0.3, P.shellSolid)) { tanks[0].x = px; tanks[0].y = py; b.aim = ang; break; }
  }
  b.ai.cd = 0;
  let t0 = null, lockAt = null;
  for (let i = 0; i < 150; i++) {
    Sim.step(s, {});
    if (b.rise > 0) assert.ok(b.lock === 0 && b.tele === 0, 'niente blocco mentre emerge');
    else if (t0 === null) t0 = i;
    if (b.tele > 0 && lockAt === null) lockAt = i;
  }
  assert.ok(t0 >= 34 && t0 <= 38, 'emersione ~1.2 s: ' + t0);
  assert.ok(lockAt !== null && lockAt >= t0);
  // quando tutte le T sono occupate non nascono altri Beamer
  const w = zsetup(m);
  w.s.wave.state = 'active'; w.s.wave.queue = []; w.s.wave.n = 7;
  const got = [];
  for (let i = 0; i < m.turrets.length + 3; i++) got.push(Sim.spawnEnemy(w.s, { et: 'beamer' }));
  assert.strictEqual(got.filter(Boolean).length, m.turrets.length);
});

// ------------------------------------------------------------------ rianimazione
test('rianimazione: la barra si riempie in 3 s, cala a metà velocità, il relitto riparte con invulnerabilità', () => {
  const { s, tanks } = zsetup(zmaps[0], 2);
  stat(s);
  const [a, b] = tanks;
  b.inv = 0;
  Sim.killTank(s, b, 0, 'test');
  const wx = b.x, wy = b.y;
  a.x = wx + 1.0; a.y = wy;
  flush(s);
  run(s, 1.5);
  assert.ok(Math.abs(b.rv - 1.5) < 0.1, 'barra ' + b.rv);
  assert.ok(!b.alive);
  assert.strictEqual(evs(s, 'rvs').length, 1);
  assert.strictEqual(evs(s, 'rvs')[0].by, a.id);
  a.x = wx + 5; // si allontana: la barra cala a metà velocità
  run(s, 1);
  assert.ok(Math.abs(b.rv - 1.0) < 0.1, 'decadimento ' + b.rv);
  a.x = wx + 1.0;
  run(s, 1.8);
  assert.ok(!b.alive, 'servono ancora ~2 s');
  run(s, 0.4);
  assert.ok(b.alive);
  assert.strictEqual(b.x, wx); assert.strictEqual(b.y, wy);
  assert.ok(b.inv > 1.4, 'invulnerabilità 2 s: ' + b.inv);
  const rev = evs(s, 'rev')[0];
  assert.ok(rev && rev.id === b.id && rev.by === a.id && rev.x === +wx.toFixed(2));
  assert.strictEqual(s.stats[a.id].revives, 1);
});

test('rianimazione: due soccorritori riempiono 1.6 volte più in fretta', () => {
  const t1 = zsetup(zmaps[0], 3);
  const t2 = zsetup(zmaps[0], 2);
  for (const [r, helpers] of [[t1, [r1h(t1, 0), r1h(t1, 2)]], [t2, [r1h(t2, 0)]]]) {
    stat(r.s);
    const dead = r.tanks[1];
    dead.inv = 0;
    Sim.killTank(r.s, dead, 0, 'test');
    for (const h of helpers) { h.x = dead.x + 0.5; h.y = dead.y + 0.3; }
  }
  function r1h(r, i) { return r.tanks[i]; }
  run(t1.s, 1.7);
  assert.ok(!t1.tanks[1].alive);
  run(t1.s, 0.3);
  assert.ok(t1.tanks[1].alive, 'con due aiutanti: 3/1.6 = 1.875 s');
  run(t2.s, 2.4);
  assert.ok(!t2.tanks[1].alive, 'con uno solo servono 3 s');
  run(t2.s, 0.8);
  assert.ok(t2.tanks[1].alive);
});

test('rianimazione: a fine ondata i caduti tornano alle partenze centrali; game over solo se muoiono tutti', () => {
  const { s, tanks } = zsetup(zmaps[0], 2);
  const [a, b] = tanks;
  run(s, 0.1);
  b.inv = 0;
  Sim.killTank(s, b, 0, 'test');
  a.x = b.x + 8; a.y = b.y;
  run(s, 6); // a è lontano: nessuna rianimazione, nessun game over
  assert.strictEqual(s.over, null);
  assert.ok(!b.alive);
  s.wave.queue = [];
  for (const t of s.tanks) if (t.kind === 'z') Sim.killTank(s, t, a.id, 'shell');
  flush(s);
  run(s, 0.2);
  assert.strictEqual(s.wave.state, 'clear');
  run(s, 7);
  assert.strictEqual(s.wave.n, 2);
  assert.ok(b.alive);
  const rev = s.ev.find((e) => e.e === 'rev' && e.id === b.id);
  assert.ok(rev && rev.by === 0);
  // tutti morti insieme: game over
  a.inv = 0; b.inv = 0;
  Sim.killTank(s, a, 0, 'x'); Sim.killTank(s, b, 0, 'x');
  run(s, 0.2);
  assert.ok(s.over && s.over.gameOver);
});

test('in solitaria non c\'è rianimazione: muore, game over', () => {
  const { s, tanks } = zsetup(zmaps[0], 1);
  run(s, 0.1);
  tanks[0].inv = 0;
  Sim.killTank(s, tanks[0], 0, 'x');
  run(s, 0.2);
  assert.ok(s.over && s.over.gameOver);
});

test('snapshot: relitti con progresso della barra, punteggio e combo; game over con statistiche', () => {
  const { room, ps, msgs, adv } = mkRoom(2);
  room.updateSettings({ mode: 'waves' });
  room.start();
  adv(400);
  const s = room.sim;
  const [ta, tb] = ps.map((p) => Sim.tankById(s, p.tankId));
  ta.inv = 1e9;
  Sim.killTank(s, tb, 0, 'test');
  tb.rv = 1.5; tb.rvBy = ta.id;
  msgs.length = 0;
  room.sendSnapshot();
  const sn = msgs.find((m) => m.t === 's');
  assert.deepStrictEqual(sn.D, [[tb.id, Math.round(tb.x * 100), Math.round(tb.y * 100), 50, ta.id]]);
  assert.deepStrictEqual(sn.sc, [0, 1, 0]);
  // punteggio e record
  s.score.pts = 1234; s.stats[ta.id].revives = 2;
  ta.inv = 0; ta.shield = false;
  Sim.killTank(s, ta, 0, 'test');
  adv(200);
  assert.strictEqual(room.phase, 'over');
  assert.strictEqual(room.over.score, 1234);
  assert.strictEqual(room.over.bestScore, 1234);
  assert.strictEqual(room.over.newBestScore, true);
  assert.strictEqual(room.over.mapBest.score, 1234);
  assert.strictEqual(room.over.rows.find((r) => r.revives === 2).revives, 2);
  assert.strictEqual(room.mapBest.get(s.mapDef.id).score, 1234);
  const rm = room.roomMsg(ps[0]);
  assert.strictEqual(rm.bestScore, 1234);
  assert.strictEqual(rm.zmaps.find((z) => z.id === s.mapDef.id).best.score, 1234);
});

// ------------------------------------------------------------------ punteggio e combo
test('punteggio: base per tipo, corazzati x1.5, combo +1 a uccisione (max x8), reset dopo 4 s', () => {
  const { s, tanks } = zsetup(zmaps[0]);
  stat(s);
  const k = (et, arm) => { const z = Sim.addTank(s, { kind: 'z', et, arm, x: 3, y: 3 }); flush(s); Sim.killTank(s, z, tanks[0].id, 'shell'); return evs(s, 'kill')[0]; };
  assert.strictEqual(k('shambler').pts, 10);
  assert.strictEqual(s.score.combo, 2);
  assert.strictEqual(k('shambler').pts, 20);
  const e3 = k('spitter', true); // 20 x 1.5 x combo 3
  assert.strictEqual(e3.pts, 90);
  assert.ok(evs(s, 'combo').some((e) => e.x === 4) === false);
  assert.strictEqual(s.score.combo, 4);
  k('bloater'); // x4 -> combo 5 (evento)
  assert.ok(evs(s, 'combo').some((e) => e.x === 5));
  k('charger'); k('beamer'); k('shambler');
  assert.strictEqual(s.score.combo, 8);
  assert.strictEqual(k('shambler').pts, 80, 'combo massima x8');
  assert.strictEqual(s.score.combo, 8);
  assert.strictEqual(s.score.pts, 10 + 20 + 90 + 80 + 30 * 5 + 30 * 6 + 10 * 7 + 80);
  run(s, 3.9);
  assert.strictEqual(s.score.combo, 8);
  run(s, 0.3);
  assert.strictEqual(s.score.combo, 1, 'reset dopo 4 s senza uccisioni');
  const boss = Sim.addTank(s, { kind: 'z', et: 'boss2', x: 3, y: 3, wave: 10, players: 1 });
  Sim.killTank(s, boss, tanks[0].id, 'rocket');
  assert.strictEqual(evs(s, 'kill').pop().pts, 1000, '500 x numero del boss');
  const ms = [];
  const s2 = zsetup(zmaps[0]);
  for (const kk of [3, 5, 8]) ms.push(kk);
  assert.deepStrictEqual(C.COMBO.marks, ms);
});

test('bonus fine ondata: ondata x 50, doppio se nessuno è morto', () => {
  for (const [died, mul] of [[0, 2], [1, 1]]) {
    const { s } = zsetup(zmaps[0], 2);
    run(s, 0.1);
    s.wave.queue = [];
    for (const t of s.tanks) if (t.kind === 'z') Sim.killTank(s, t, 0, 'x');
    s.wave.n = 4; s.wave.died = died;
    flush(s);
    const before = s.score.pts;
    run(s, 0.1);
    const clear = evs(s, 'clear')[0];
    assert.strictEqual(clear.bonus, 4 * 50 * mul);
    assert.strictEqual(s.score.pts - before, 200 * mul);
    assert.strictEqual(clear.flawless, died === 0 ? 1 : 0);
  }
});

// ------------------------------------------------------------------ modificatori
test('modificatori: scelta con seme, mai prima dell\'ondata 3 né nelle ondate boss, al massimo uno', () => {
  const seen = new Set();
  for (let seed = 1; seed < 300; seed++) {
    for (const n of [1, 2, 5, 10, 15, 20]) assert.strictEqual(W.pickMod({ rs: seed }, n), null);
    const m = W.pickMod({ rs: seed }, 7);
    assert.ok(m === null || W.MODS.includes(m));
    if (m) seen.add(m);
    assert.strictEqual(W.pickMod({ rs: seed }, 7), m, 'deterministico');
  }
  assert.strictEqual(seen.size, 6);
  for (const m of W.MODS) assert.ok(C.MOD_NAMES[m].en && C.MOD_NAMES[m].it);
});

test('modificatori: composizione di ogni tipo', () => {
  const st = (m, n = 9, p = 1, o) => W.compose({ rs: 11 }, n, p, m, o);
  const base = st(null);
  const horde = st('horde');
  assert.strictEqual(horde.length, base.length * 2);
  assert.ok(horde.every((e) => e.et === 'shambler'));
  const arm = st('armoured');
  assert.ok(arm.length < base.length && arm.length > 0);
  assert.ok(arm.every((e) => e.arm === true && e.et !== 'beamer'));
  const bl = st('bloater');
  assert.ok(bl.length >= 4 && bl.every((e) => e.et === 'bloater'));
  const sn = st('snipers', 9, 1, { turrets: 8 });
  assert.strictEqual(sn.filter((e) => e.et === 'beamer' && e.nest).length, 8);
  assert.ok(sn.slice(0, 8).every((e) => e.et === 'beamer'));
  assert.strictEqual(st('night').length, base.length);
  assert.strictEqual(st('siege').length, base.length);
  assert.ok(base.length > W.compose({ rs: 11 }, 9, 1, null).length - 1);
  // le ondate boss ignorano il modificatore
  assert.strictEqual(W.compose({ rs: 3 }, 10, 1, 'horde')[0].et, 'boss2');
});

test('modificatori nella simulazione: orda su tutti i varchi, assedio da un solo lato, notte +15% velocità', () => {
  const m = zmaps[0];
  const go = (mod, seed = 4) => {
    const r = zsetup(m, 1, seed);
    r.s.wave.nextFor = 7; r.s.wave.nextMod = mod;
    Sim.startWave(r.s, 7);
    return r;
  };
  let r = go('horde');
  assert.strictEqual(r.s.wave.mod, 'horde');
  const wv = evs(r.s, 'wave')[0];
  assert.strictEqual(wv.mod, 'horde'); assert.deepStrictEqual(wv.name, C.MOD_NAMES.horde);
  run(r.s, 8);
  const gates = new Set(evs(r.s, 'gate').map((e) => e.i));
  assert.ok(gates.size >= m.gates.length - 1, 'varchi usati dall\'orda: ' + gates.size);
  assert.ok(r.s.wave.maxAlive > 20);
  r = go('siege');
  const side = r.s.wave.siegeSide;
  assert.ok(['n', 's', 'w', 'e'].includes(side));
  r.s.wave.queue = r.s.wave.queue.filter((e) => e.et !== 'beamer'); // i Beamer non nascono ai varchi
  r.s.wave.siegeLeft = Math.ceil(r.s.wave.queue.length / 2);
  const half = r.s.wave.siegeLeft;
  run(r.s, 0.58 * (half + 1));
  const gs = evs(r.s, 'gate').map((e) => e.i);
  assert.ok(gs.length >= half);
  assert.ok(gs.slice(0, half).every((i) => m.gates[i].side === side), 'prima metà da un solo lato');
  r = go('night');
  assert.strictEqual(r.s.wave.speedK, 1.15);
  run(r.s, 1);
  const z = r.s.tanks.find((t) => t.kind === 'z');
  assert.ok(Math.abs(z.speedMul - (C.ET[z.et].speed / P.K.TANK_SPEED) * 1.15) < 1e-9);
  r = go('snipers');
  run(r.s, 12);
  assert.ok(r.s.tanks.filter((t) => t.et === 'beamer').length >= m.turrets.length - 1);
  r = go('armoured');
  run(r.s, 3);
  assert.ok(r.s.tanks.filter((t) => t.kind === 'z').every((t) => t.arm && t.hp === 2));
  r = go('bloater');
  run(r.s, 3);
  assert.ok(r.s.tanks.filter((t) => t.kind === 'z').every((t) => t.et === 'bloater'));
});

test('dopo l\'ondata 20 numero e velocità crescono piano', () => {
  const n = (w) => W.compose({ rs: 5 }, w, 1, null).length;
  assert.ok(n(41) >= n(21));
  const r = zsetup(zmaps[0]);
  Sim.startWave(r.s, 21); const k21 = r.s.wave.speedK;
  Sim.startWave(r.s, 40); const k40 = r.s.wave.speedK;
  assert.ok(k21 > 1 && k40 > k21 && k40 <= 1.46);
  Sim.startWave(r.s, 19);
  assert.strictEqual(r.s.wave.speedK, 1);
});

test('maxAlive +50% e intervallo fra ondate 5 s (boss 7 s) con evento intermission', () => {
  const r = zsetup(zmaps[0], 1);
  r.s.wave.nextFor = 4; r.s.wave.nextMod = null;
  Sim.startWave(r.s, 4);
  assert.strictEqual(r.s.wave.maxAlive, Math.round((6 + 2 + 2) * 1.5));
  r.s.wave.queue = [];
  for (const t of r.s.tanks) if (t.kind === 'z') Sim.killTank(r.s, t, 0, 'x');
  flush(r.s);
  run(r.s, 0.1);
  assert.ok(Math.abs(r.s.wave.inter - 5) < 0.2);
  const im = evs(r.s, 'intermission')[0];
  assert.ok(im && im.next === 5 && im.boss === 1 && im.mod === null && im.secs === 5);
  // ondata boss: pausa 7 s
  Sim.startWave(r.s, 5);
  r.s.wave.queue = [];
  for (const t of r.s.tanks) if (t.kind === 'z') Sim.killTank(r.s, t, 0, 'x');
  flush(r.s);
  run(r.s, 0.1);
  assert.ok(Math.abs(r.s.wave.inter - 7) < 0.2);
  assert.strictEqual(evs(r.s, 'intermission')[0].secs, 7);
  // il modificatore annunciato nella pausa è quello dell'ondata successiva
  const q = zsetup(zmaps[0], 1, 9);
  Sim.startWave(q.s, 6);
  q.s.wave.queue = [];
  for (const t of q.s.tanks) if (t.kind === 'z') Sim.killTank(q.s, t, 0, 'x');
  flush(q.s);
  run(q.s, 0.1);
  const ann = evs(q.s, 'intermission')[0];
  run(q.s, 6);
  assert.strictEqual(q.s.wave.n, 7);
  assert.strictEqual(q.s.wave.mod, ann.mod);
});

test('evento last quando restano al massimo 3 nemici e la coda è vuota', () => {
  const { s } = zsetup(zmaps[0]);
  Sim.startWave(s, 3);
  s.wave.queue = [];
  const zs = [1, 2, 3, 4, 5].map((i) => Sim.addTank(s, { kind: 'z', et: 'shambler', x: 2.5 + i, y: 2.5 }));
  flush(s);
  run(s, 0.1);
  assert.strictEqual(evs(s, 'last').length, 0);
  Sim.killTank(s, zs[0], 0, 'x'); Sim.killTank(s, zs[1], 0, 'x');
  flush(s);
  run(s, 0.1);
  assert.deepStrictEqual(evs(s, 'last').map((e) => e.left), [3]);
  assert.strictEqual(evs(s, 'last')[0].ids.length, 3);
  Sim.killTank(s, zs[2], 0, 'x');
  run(s, 0.1);
  assert.deepStrictEqual(evs(s, 'last').map((e) => e.left), [3, 2]);
});

// ------------------------------------------------------------------ boss
test('ondata 15 e oltre: due boss diversi; ondate 5 e 10 uno solo', () => {
  const bosses = (n) => W.compose({ rs: 2 }, n, 1, null).filter((e) => e.boss).map((e) => e.et);
  assert.deepStrictEqual(bosses(5), ['boss1']);
  assert.deepStrictEqual(bosses(10), ['boss2']);
  assert.deepStrictEqual(bosses(15), ['boss3', 'boss1']);
  assert.deepStrictEqual(bosses(20), ['boss1', 'boss2']);
  assert.deepStrictEqual(bosses(25), ['boss2', 'boss3']);
  const { s } = zsetup(zmaps[3], 1);
  Sim.startWave(s, 15);
  run(s, 3);
  const bi = evs(s, 'bossin');
  assert.strictEqual(bi.length, 2);
  assert.notStrictEqual(bi[0].type, bi[1].type);
});

test('boss: introduzione di 3 s invulnerabile e ferma, poi agisce; nome del cattivo', () => {
  const { s, tanks } = zsetup(zmaps[0]);
  Sim.startWave(s, 5);
  run(s, 0.1);
  const b = s.tanks.find((t) => t.et === 'boss1');
  const bi = evs(s, 'bossin')[0];
  assert.ok(bi && bi.id === b.id && bi.type === 'boss1' && bi.name.en && bi.name.it && bi.gate >= 0 && bi.gate < zmaps[0].gates.length);
  const x0 = b.x, y0 = b.y;
  b.inv = 0;
  const hp = b.hp;
  assert.strictEqual(Sim.hurtTank(s, b, 5, tanks[0].id, 'rocket'), false);
  assert.strictEqual(b.hp, hp, 'invulnerabile durante l\'introduzione');
  run(s, 2.7);
  assert.strictEqual(b.x, x0); assert.strictEqual(b.y, y0);
  assert.ok(b.intro > 0);
  run(s, 0.4);
  assert.strictEqual(b.intro, 0);
  b.inv = 0;
  Sim.hurtTank(s, b, 1, tanks[0].id, 'shell');
  assert.strictEqual(b.hp, hp - 1);
  run(s, 1);
  assert.ok(Math.hypot(b.x - x0, b.y - y0) > 0.3, 'ora si muove');
});

test('boss: transizioni di fase al 66% e 33% con onda morbida che spinge indietro senza uccidere', () => {
  const { s, tanks } = zsetup(zmaps[0]);
  stat(s);
  s.wave.n = 5;
  const me = tanks[0];
  const b = Sim.addTank(s, { kind: 'z', et: 'boss1', x: 24.5, y: 12.5, wave: 5, players: 1 });
  me.x = 26.5; me.y = 12.5; me.inv = 1e9;
  const hit = (n) => { b.inv = 0; Sim.hurtTank(s, b, n, me.id, 'rocket'); };
  b.hp = 19; // 67.9%
  b.ai.cd = 99;
  flush(s);
  hit(1); // 18 -> 64.3%: fase 2
  const ph2 = evs(s, 'phase');
  assert.strictEqual(ph2.length, 1);
  assert.strictEqual(ph2[0].ph, 2);
  assert.strictEqual(AI.bossPhase(b), 2);
  assert.ok(b.trans > 1);
  const hp = b.hp;
  hit(5);
  assert.strictEqual(b.hp, hp, 'invulnerabile durante la transizione');
  assert.strictEqual(evs(s, 'push').length, 0);
  const d0 = Math.hypot(me.x - b.x, me.y - b.y);
  run(s, 1.4);
  const push = evs(s, 'push');
  assert.strictEqual(push.length, 1);
  assert.ok(me.alive, 'non uccide');
  assert.ok(Math.hypot(me.x - b.x, me.y - b.y) > d0 + 1, 'giocatore spinto indietro');
  b.inv = 0; b.hp = 10; // 35.7%: ancora fase 2
  hit(0);
  assert.strictEqual(evs(s, 'phase').length, 1);
  hit(1); // 9 -> 32.1%: fase 3
  assert.strictEqual(evs(s, 'phase').pop().ph, 3);
  assert.strictEqual(b.hp, 9);
  assert.ok(b.speedMul > C.ET.boss1.speed / P.K.TANK_SPEED * 1.2);
});

test('morte del boss: spazza i nemici vicini e lascia 2 casse', () => {
  const { s, tanks } = zsetup(zmaps[0]);
  stat(s);
  const b = Sim.addTank(s, { kind: 'z', et: 'boss2', x: 24.5, y: 12.5, wave: 10, players: 1 });
  const near = Sim.addTank(s, { kind: 'z', et: 'shambler', x: 26.5, y: 12.5 });
  const far = Sim.addTank(s, { kind: 'z', et: 'shambler', x: 24.5, y: 24.5 });
  b.hp = 1; b.inv = 0;
  const crates = s.pickups.length;
  flush(s);
  Sim.hurtTank(s, b, 1, tanks[0].id, 'rocket');
  assert.ok(!b.alive && !near.alive && far.alive);
  assert.ok(evs(s, 'bossdead').length === 1);
  assert.strictEqual(s.pickups.length, crates + 2);
  assert.strictEqual(evs(s, 'pu').length, 2);
  assert.ok(evs(s, 'kill').some((e) => e.v === near.id && e.pts > 0));
});

// ------------------------------------------------------------------ prestazioni
test('prestazioni: 40 nemici sulla mappa grande (tempo medio per tick)', () => {
  const { s, tanks } = zsetup(zmaps[0], 4);
  stat(s);
  s.wave.state = 'active'; s.wave.queue = [{ et: 'shambler' }]; // la coda non finisce: l'ondata non si chiude
  const ets = ['shambler', 'spitter', 'bloater', 'charger'];
  for (let i = 0; i < 40; i++) {
    const z = zmaps[0].zones[i % zmaps[0].zones.length];
    const t = Sim.addTank(s, { kind: 'z', et: ets[i % 4], x: z.x + ((i / zmaps[0].zones.length) | 0) * 1.1, y: z.y });
    t.ai.cd = 1e9; if (t.et === 'bloater') t.ai.cd = 0;
  }
  for (let i = 0; i < 30; i++) Sim.step(s, {});
  const t0 = process.hrtime.bigint();
  const N = 300;
  for (let i = 0; i < N; i++) { Sim.step(s, {}); s.ev.length = 0; for (const t of tanks) t.inv = 1e9; }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / N;
  console.log(`# tempo medio per tick con ${s.tanks.filter((t) => t.alive && t.kind === 'z').length} nemici: ${ms.toFixed(2)} ms`);
  assert.ok(ms < 12, 'troppo lento: ' + ms);
});
