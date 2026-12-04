'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../public/phys');
const C = require('../server/consts');
const { setup, run, Sim } = require('./helpers');

const hasEv = (s, e) => s.ev.some((x) => x.e === e);

test('ricochet: il colpo rimbalza una sola volta, poi si distrugge', () => {
  const { s } = setup([{ x: 3, y: 6, hull: 0 }]);
  const sh = { x: 19, y: 6.5, vx: 6.4, vy: 3, r: 0.11, bounces: 0, maxB: 1 };
  let res = 0;
  for (let i = 0; i < 60 && res === 0; i++) res = P.advanceShell(s.map, sh, 1 / 30);
  assert.strictEqual(res, 1);
  assert.ok(sh.vx < 0 && sh.vy > 0, 'vx cambia segno, vy no');
  assert.strictEqual(sh.bounces, 1);
  res = 0;
  for (let i = 0; i < 200 && res !== 2; i++) res = P.advanceShell(s.map, sh, 1 / 30);
  assert.strictEqual(res, 2, 'al secondo urto muore');
});

test('ricochet nella simulazione: arrivano gli eventi rc e sd', () => {
  const { s, tanks } = setup([{ x: 15, y: 6, hull: 0 }, { x: 3, y: 10 }]);
  Sim.step(s, { [tanks[0].id]: { aim: 0, fire: true } });
  assert.ok(s.shells.length === 1);
  s.ev.length = 0;
  run(s, 6);
  assert.ok(hasEv(s, 'rc'));
  assert.ok(hasEv(s, 'sd') || s.shells.length === 0);
});

test('i colpi si distruggono a vicenda', () => {
  const { s, tanks } = setup([{ x: 5, y: 6 }, { x: 15, y: 6 }]);
  Sim.step(s, { [tanks[0].id]: { aim: 0, fire: true }, [tanks[1].id]: { aim: Math.PI, fire: true } });
  assert.strictEqual(s.shells.length, 2);
  run(s, 1.2);
  assert.strictEqual(s.shells.length, 0);
  assert.ok(tanks.every((t) => t.alive));
});

test('un colpo uccide; lo scudo ne blocca esattamente uno', () => {
  const { s, tanks } = setup([{ x: 5, y: 6 }, { x: 9, y: 6 }]);
  const [a, b] = tanks;
  b.shield = true;
  Sim.step(s, { [a.id]: { aim: 0, fire: true } });
  run(s, 1);
  assert.ok(b.alive && !b.shield, 'scudo consumato');
  run(s, 0.6);
  Sim.step(s, { [a.id]: { aim: 0, fire: true } });
  run(s, 1);
  assert.ok(!b.alive, 'il secondo colpo uccide');
  assert.ok(s.ev.some((e) => e.e === 'kill' && e.v === b.id && e.k === a.id));
});

test('un solo colpo normale vivo alla volta, più la pausa fra gli spari', () => {
  const { s, tanks } = setup([{ x: 3, y: 6 }, { x: 3, y: 10 }]);
  const a = tanks[0];
  let peak = 0;
  for (let i = 0; i < 60; i++) { Sim.step(s, { [a.id]: { aim: 0.3, fire: true } }); peak = Math.max(peak, s.shells.filter((x) => x.owner === a.id).length); }
  assert.strictEqual(peak, 1, 'picco ' + peak);
});

test('mina: si arma dopo 1 s, scatta vicino, distrugge i blocchi rompibili', () => {
  const { s, tanks } = setup([{ x: 5.5, y: 6.5 }, { x: 10, y: 3 }], { edits: [[6, 6, 'B']] });
  const [a, b] = tanks;
  Sim.step(s, { [a.id]: { mine: true } });
  assert.strictEqual(s.mines.length, 1);
  run(s, 0.5, { [a.id]: { mx: 0, my: 0 } });
  assert.strictEqual(s.mines.length, 1, 'non ancora armata');
  assert.ok(a.alive);
  a.x = 12; a.y = 3; // si allontana
  run(s, 0.7);
  assert.strictEqual(s.mines.length, 1, 'armata ma nessuno vicino');
  b.x = 5.8; b.y = 6.5;
  run(s, 0.2);
  assert.strictEqual(s.mines.length, 0, 'scattata');
  assert.ok(!b.alive);
  assert.strictEqual(P.tileAt(s.map, 6, 6), P.TILE.FLOOR, 'blocco distrutto');
  assert.ok(hasEv(s, 'tile'));
});

test('mina: scoppia da sola dopo 8 s, massimo 2, e un colpo la fa esplodere', () => {
  const { s, tanks } = setup([{ x: 3, y: 3 }, { x: 19, y: 10 }]);
  const a = tanks[0];
  Sim.step(s, { [a.id]: { mine: true } });
  Sim.step(s, { [a.id]: { mine: true } });
  assert.strictEqual(s.mines.length, 2);
  assert.strictEqual(Sim.dropMine(s, a, false), false, 'terza mina rifiutata');
  a.x = 18; a.y = 3;
  run(s, 7.5);
  assert.strictEqual(s.mines.length, 2);
  run(s, 0.7);
  assert.strictEqual(s.mines.length, 0);
  const b = tanks[1];
  b.x = 14; b.y = 6;
  Sim.dropMine(s, b, false);
  s.mines[0].x = 8; s.mines[0].y = 6;
  a.x = 4; a.y = 6; a.reload = 0;
  Sim.step(s, { [a.id]: { aim: 0, fire: true } });
  run(s, 1);
  assert.strictEqual(s.mines.length, 0, 'mina fatta esplodere dal colpo');
});

test('power-up razzo: veloce, senza rimbalzo, poi si torna al colpo normale', () => {
  const { s, tanks } = setup([{ x: 4, y: 6 }, { x: 18, y: 2 }], { edits: [[10, 6, 'B']] });
  const a = tanks[0];
  a.pu = 'rocket';
  Sim.step(s, { [a.id]: { aim: 0, use: true } });
  assert.strictEqual(a.pu, null);
  const r = s.shells.find((x) => x.kind === 'rocket');
  assert.ok(r && r.maxB === 0 && Math.hypot(r.vx, r.vy) > C.SHELL.n.sp * 1.5);
  run(s, 1);
  assert.strictEqual(P.tileAt(s.map, 10, 6), P.TILE.FLOOR, 'l\'esplosione rompe il blocco');
  a.reload = 0;
  Sim.step(s, { [a.id]: { aim: 0, fire: true } });
  assert.ok(s.shells.some((x) => x.kind === 'n'));
});

test('power-up triplo (3 colpi) e pinball (4 rimbalzi): una volta sola', () => {
  const { s, tanks } = setup([{ x: 4, y: 6 }, { x: 18, y: 2 }]);
  const a = tanks[0];
  a.pu = 'triple';
  Sim.step(s, { [a.id]: { aim: 0, use: true } });
  assert.strictEqual(s.shells.length, 3);
  assert.strictEqual(a.pu, null);
  Sim.step(s, { [a.id]: { aim: 0, use: true } });
  assert.strictEqual(s.shells.length, 3, 'niente da usare');
  s.shells = [];
  a.pu = 'pinball';
  Sim.step(s, { [a.id]: { aim: 0.2, use: true } });
  assert.strictEqual(s.shells.filter((x) => x.kind === 'pb').length, 3);
  assert.ok(s.shells.every((x) => x.maxB === 4));
});

test('power-up laser: carica 0.6 s, trafigge due carri, si ferma ai muri', () => {
  const { s, tanks } = setup([{ x: 3, y: 6 }, { x: 8, y: 6 }, { x: 12, y: 6 }]);
  const [a, b, c] = tanks;
  a.pu = 'laser';
  Sim.step(s, { [a.id]: { aim: 0, use: true } });
  assert.ok(a.laser > 0.5 && b.alive && c.alive);
  run(s, 0.4);
  assert.ok(b.alive && c.alive, 'ancora in carica');
  run(s, 0.4);
  assert.ok(!b.alive && !c.alive, 'trafitti entrambi');
  assert.ok(a.alive && a.pu === null);
  const t2 = setup([{ x: 3, y: 6 }, { x: 14, y: 6 }], { edits: [[8, 6, '#']] });
  t2.tanks[0].pu = 'laser';
  Sim.step(t2.s, { [t2.tanks[0].id]: { aim: 0, use: true } });
  run(t2.s, 1);
  assert.ok(t2.tanks[1].alive, 'il muro ferma il raggio');
});

test('power-up scudo, turbo (5 s) e mina grande', () => {
  const { s, tanks } = setup([{ x: 3, y: 6 }, { x: 18, y: 2 }]);
  const a = tanks[0];
  a.pu = 'shield';
  Sim.step(s, { [a.id]: { use: true } });
  assert.ok(a.shield && a.pu === null);
  a.pu = 'turbo';
  Sim.step(s, { [a.id]: { use: true } });
  assert.ok(a.turbo > 4.9);
  const x0 = a.x;
  run(s, 0.8, { [a.id]: { mx: 1, my: 0 } });
  const fast = a.x - x0;
  run(s, 4.5, { [a.id]: { mx: 0, my: 0 } });
  assert.strictEqual(a.turbo, 0);
  a.x = 3; a.hull = 0;
  const x1 = a.x;
  run(s, 0.8, { [a.id]: { mx: 1, my: 0 } });
  assert.ok(fast > (a.x - x1) * 1.4, 'turbo finito: velocità normale');
  a.pu = 'bigmine';
  Sim.step(s, { [a.id]: { use: true } });
  assert.ok(s.mines.some((m) => m.big));
  assert.ok(C.MINE.bigRadius > C.MINE.radius * 1.5);
});

test('FFA: ultimo vivo vince, pareggio se muoiono insieme, la morte improvvisa chiude il round', () => {
  let { s, tanks } = setup([{ x: 3, y: 6 }, { x: 18, y: 6 }, { x: 10, y: 2 }]);
  Sim.killTank(s, tanks[0], tanks[1].id, 'shell');
  run(s, 0.5);
  assert.strictEqual(s.over, null);
  Sim.killTank(s, tanks[2], tanks[1].id, 'shell');
  run(s, 2);
  assert.deepStrictEqual(s.over, { winner: tanks[1].id, draw: false });
  ({ s, tanks } = setup([{ x: 3, y: 6 }, { x: 18, y: 6 }]));
  Sim.killTank(s, tanks[0], 0, 'x'); Sim.killTank(s, tanks[1], 0, 'x');
  run(s, 2);
  assert.strictEqual(s.over.draw, true);
  const r = setup([{ x: 3, y: 6 }, { x: 18, y: 6 }]);
  r.s.roundTime = 0.5; r.s.shrinkEvery = 0.1;
  run(r.s, 20, {});
  assert.ok(r.s.over, 'il round finisce sempre');
});

test('cooldown: si spara di nuovo solo a pausa finita E col colpo precedente sparito', () => {
  const { s, tanks } = setup([{ x: 3, y: 6 }, { x: 3, y: 10 }]);
  const a = tanks[0];
  const fire = { [a.id]: { aim: 0, fire: true } };
  Sim.step(s, fire);
  assert.ok(Math.abs(a.reload - C.FIRE_COOLDOWN_MS / 1000) < 0.05);
  run(s, 0.5, fire);
  assert.strictEqual(s.shells.filter((x) => x.owner === a.id).length, 1, 'pausa non finita');
  s.shells = [];
  run(s, 0.3, { [a.id]: { aim: 0 } });
  a.reload = 0.2;
  s.shells.push({ id: 99, owner: a.id, team: a.team, kind: 'n', x: 15, y: 9, vx: 0, vy: 0, r: 0.1, bounces: 0, maxB: 1, dmg: 1, blast: 0, age: 0, dead: false, free: false });
  run(s, 0.5, fire);
  assert.strictEqual(s.shells.length, 1, 'colpo precedente ancora vivo: niente nuovo sparo');
  s.shells = [];
  Sim.step(s, fire);
  assert.strictEqual(s.shells.length, 1, 'ora si può sparare');
});

test('il colpo speciale avvia la stessa pausa ed è esente dal limite di un colpo', () => {
  const { s, tanks } = setup([{ x: 3, y: 6 }, { x: 3, y: 10 }]);
  const a = tanks[0];
  Sim.step(s, { [a.id]: { aim: 0, fire: true } });
  a.pu = 'triple';
  Sim.step(s, { [a.id]: { aim: 0, use: true } });
  assert.strictEqual(s.shells.length, 4);
  assert.ok(a.reload > 0.9);
});

test('la pausa è configurabile dalla simulazione', () => {
  const { s } = setup([{ x: 3, y: 6 }, { x: 3, y: 10 }]);
  s.fireCd = 2;
  Sim.step(s, { [s.tanks[0].id]: { aim: 0, fire: true } });
  assert.ok(s.tanks[0].reload > 1.9);
});
