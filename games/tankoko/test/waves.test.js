'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../public/phys');
const AI = require('../server/ai');
const W = require('../server/waves');
const C = require('../server/consts');
const R = require('../server/rng');
const { setup, run, Sim } = require('./helpers');

const enemy = (s, et, x, y, extra) => Sim.addTank(s, { kind: 'z', et, x, y, ...extra });
const wavesState = (n = 1, edits) => {
  const r = setup([{ x: 3, y: 6 }, { x: 3, y: 9 }], { mode: 'waves', edits });
  return r;
};

test('ondata: i nemici compaiono, a ondata pulita c\'è la pausa, poi i morti rinascono', () => {
  const { s, tanks } = wavesState();
  run(s, 0.1);
  assert.strictEqual(s.wave.n, 1);
  run(s, 6);
  assert.ok(s.tanks.some((t) => t.kind === 'z'), 'nemici in campo');
  s.wave.queue = [];
  for (const t of s.tanks) if (t.kind === 'z') Sim.killTank(s, t, tanks[0].id, 'shell');
  Sim.killTank(s, tanks[1], 0, 'x');
  run(s, 0.2);
  assert.strictEqual(s.wave.state, 'clear');
  assert.ok(!tanks[1].alive);
  run(s, 6);
  assert.strictEqual(s.wave.n, 2);
  assert.ok(tanks[1].alive, 'rinato all\'inizio dell\'ondata');
  assert.strictEqual(s.over, null);
});

test('game over quando muoiono tutti i giocatori, con statistiche', () => {
  const { s, tanks } = wavesState();
  run(s, 0.1);
  Sim.killTank(s, tanks[0], 0, 'x');
  assert.strictEqual(s.over, null, 'uno vivo: si continua');
  Sim.killTank(s, tanks[1], 0, 'x');
  run(s, 0.1);
  assert.deepStrictEqual(s.over, { gameOver: true, wave: 1 });
  assert.ok(s.stats[tanks[0].id]);
});

test('difficoltà: più nemici con ondata e giocatori; boss ogni 5 ondate con meno scagnozzi', () => {
  const st = { rs: 3 };
  const n1 = W.compose(st, 1, 1).length, n9 = W.compose(st, 9, 1).length, n9b = W.compose(st, 9, 4).length;
  assert.ok(n9 > n1 && n9b > n9);
  const b5 = W.compose(st, 5, 1);
  assert.strictEqual(b5[0].et, 'boss1');
  assert.strictEqual(W.compose(st, 10, 1)[0].et, 'boss2');
  assert.strictEqual(W.compose(st, 15, 1)[0].et, 'boss3');
  assert.ok(b5.length < W.compose(st, 6, 1).length);
  assert.ok(W.compose(st, 12, 1).some((e) => e.arm), 'varianti corazzate nelle ondate tarde' );
});

test('shambler: uccide al contatto', () => {
  const { s, tanks } = setup([{ x: 8, y: 6 }], { mode: 'waves' });
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 1;
  enemy(s, 'shambler', 14, 6);
  run(s, 6);
  assert.ok(!tanks[0].alive);
});

test('charger: ricarica 0.8 s con linea, poi scatta veloce e si stordisce contro il muro', () => {
  const { s, tanks } = setup([{ x: 4, y: 6 }], { mode: 'waves' });
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 1;
  tanks[0].shield = true; tanks[0].inv = 99;
  const c = enemy(s, 'charger', 10, 6);
  c.ai.cd = 0;
  let wind = 0, x0 = null, dashStart = -1, maxSp = 0, stunned = false, last = c.x;
  for (let i = 0; i < 150; i++) {
    Sim.step(s, {});
    if (c.tele > 0) { wind++; if (x0 === null) x0 = c.x; }
    if (c.dash && dashStart < 0) { dashStart = i; tanks[0].x = 18; tanks[0].y = 11; }
    if (c.dash) maxSp = Math.max(maxSp, Math.abs(c.x - last) * 30);
    if (c.stun > 0) stunned = true;
    last = c.x;
  }
  assert.ok(wind >= 20 && wind <= 28, 'preavviso ~0.8 s: ' + wind);
  assert.ok(Math.abs(c.x - x0) < 3.5 + 8);
  assert.ok(maxSp > 6, 'scatto veloce ' + maxSp);
  assert.ok(stunned, 'stordito dopo l\'urto');
});

test('beamer: blocca la mira per 1 s, poi spara un raggio letale', () => {
  const { s, tanks } = setup([{ x: 12, y: 6 }], { mode: 'waves' });
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 1;
  const b = enemy(s, 'beamer', 4, 6);
  b.ai.cd = 0; b.aim = 0;
  let lockedAt = -1;
  for (let i = 0; i < 120 && tanks[0].alive; i++) {
    Sim.step(s, {});
    if (b.tele > 0 && lockedAt < 0) lockedAt = i;
  }
  assert.ok(lockedAt >= 0, 'fase di blocco');
  assert.ok(!tanks[0].alive, 'colpito dal raggio');
  const beam = s.ev.find((e) => e.e === 'beam');
  assert.ok(beam && beam.kd === 'beamer');
  const beforeFire = s.ev.length;
  assert.ok(beforeFire > 0);
});

test('bloater: esplode vicino al giocatore e a catena con altri bloater', () => {
  const { s, tanks } = setup([{ x: 6, y: 6 }], { mode: 'waves' });
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 1;
  const a = enemy(s, 'bloater', 10, 6), b = enemy(s, 'bloater', 20, 11);
  run(s, 4);
  assert.ok(!a.alive && !tanks[0].alive, 'blast al contatto');
  assert.ok(s.ev.some((e) => e.e === 'boom' && e.b === 1));
  const t2 = setup([{ x: 2, y: 11 }], { mode: 'waves' });
  t2.s.wave.state = 'active'; t2.s.wave.queue = []; t2.s.wave.n = 1;
  t2.s.puT = 1e9;
  const c1 = enemy(t2.s, 'bloater', 14, 4), c2 = enemy(t2.s, 'bloater', 15.2, 4);
  c1.ai.cd = c2.ai.cd = 99;
  c1.speedMul = c2.speedMul = 0;
  Sim.killTank(t2.s, c1, t2.tanks[0].id, 'shell');
  run(t2.s, 0.2);
  assert.ok(!c2.alive, 'reazione a catena');
  assert.ok(b);
});

test('boss: salute, fasi e colpi che lo danneggiano', () => {
  const { s, tanks } = setup([{ x: 3, y: 6 }], { mode: 'waves' });
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 5;
  tanks[0].inv = 999;
  const boss = enemy(s, 'boss1', 14, 6, { wave: 5, players: 1 });
  assert.strictEqual(boss.hp, boss.hpMax);
  assert.ok(boss.hpMax >= 20);
  assert.strictEqual(AI.bossPhase(boss), 1);
  boss.hp = Math.floor(boss.hpMax * 0.5);
  assert.strictEqual(AI.bossPhase(boss), 2);
  boss.hp = Math.floor(boss.hpMax * 0.2);
  assert.strictEqual(AI.bossPhase(boss), 3);
  boss.hp = boss.hpMax;
  boss.inv = 0;
  Sim.hurtTank(s, boss, 1, tanks[0].id, 'shell');
  assert.strictEqual(boss.hp, boss.hpMax - 1);
  assert.ok(boss.alive);
  boss.inv = 0;
  Sim.hurtTank(s, boss, 5, tanks[0].id, 'rocket');
  assert.strictEqual(boss.hp, boss.hpMax - 6);
  // in fase 2 il gigante evoca zombie e batte il suolo con un'onda d'urto
  boss.hp = Math.floor(boss.hpMax * 0.5);
  boss.inv = 999;
  boss.ai.sumCd = 0; boss.ai.stompCd = 0;
  let shock = false, minions = 0;
  for (let i = 0; i < 200; i++) { Sim.step(s, {}); if (s.shocks.length) shock = true; }
  minions = s.tanks.filter((t) => t.et === 'shambler').length;
  assert.ok(shock, 'onda d\'urto');
  assert.ok(minions >= 1, 'scagnozzi evocati');
});

test('boss 2 e 3: schemi di attacco con telegrafo', () => {
  for (const [et, check] of [['boss2', (s) => s.shells.some((x) => x.kind === 'b')], ['boss3', (s, b) => b.beamOn || s.ev.some((e) => e.e === 'beam')]]) {
    const { s, tanks } = setup([{ x: 3, y: 6 }], { mode: 'waves' });
    s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 10;
    tanks[0].inv = 999;
    const boss = enemy(s, et, 15, 6, { wave: 10, players: 1 });
    boss.ai.cdp = 0;
    let tele = false, ok = false;
    for (let i = 0; i < 260 && !ok; i++) { Sim.step(s, {}); if (boss.tele > 0) tele = true; ok = check(s, boss); }
    assert.ok(tele && ok, et);
  }
});

test('percorso: uno shambler raggiunge il giocatore aggirando un muro', () => {
  const wall = [];
  for (let y = 1; y < 11; y++) wall.push([10, y, '#']); // varco solo in basso
  const { s, tanks } = setup([{ x: 4, y: 3 }], { mode: 'waves', edits: wall });
  s.wave.state = 'active'; s.wave.queue = []; s.wave.n = 1;
  tanks[0].inv = 999;
  const z = enemy(s, 'shambler', 17, 3);
  let reached = false;
  for (let i = 0; i < 30 * 25 && !reached; i++) { Sim.step(s, {}); reached = Math.hypot(z.x - tanks[0].x, z.y - tanks[0].y) < 1; }
  assert.ok(reached, 'raggiunto');
  const f = AI.field(s, 4, 3);
  assert.ok(f.dist[3 * 22 + 17] > 14, 'il percorso passa dal varco');
});

test('il carro non attraversa i muri ed è deterministico con lo stesso seme', () => {
  const a = setup([{ x: 3, y: 6 }], { seed: 42 }), b = setup([{ x: 3, y: 6 }], { seed: 42 });
  for (let i = 0; i < 60; i++) { Sim.step(a.s, { 1: { mx: -1, my: 0 } }); Sim.step(b.s, { 1: { mx: -1, my: 0 } }); }
  assert.ok(a.tanks[0].x >= 1 + P.K.TANK_R - 0.01);
  assert.strictEqual(a.tanks[0].x, b.tanks[0].x);
  assert.strictEqual(R.int({ rs: 7 }, 100), R.int({ rs: 7 }, 100));
});

test('le opzioni di pausa sono un\'unica costante', () => {
  assert.ok(C.COOLDOWN_OPTIONS.includes(C.FIRE_COOLDOWN_MS));
  assert.strictEqual(C.MAX_SHELLS, 1);
});
