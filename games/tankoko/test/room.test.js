'use strict';
const test = require('node:test');
const assert = require('node:assert');
process.env.TANKOKO_FAST = '1';
const { Room, tallyVotes } = require('../server/room');
const { loadMaps } = require('../server/maps');
const Sim = require('../server/sim');

const maps = loadMaps();

function mkRoom(n = 2, rngVals) {
  let clock = 1000;
  let i = 0;
  const room = new Room('TEST', () => {}, { maps, now: () => clock, rng: rngVals ? () => rngVals[i++ % rngVals.length] : Math.random, autoLoop: false });
  const msgs = [];
  const ps = [];
  for (let k = 0; k < n; k++) {
    const send = (m) => msgs.push([k, m]);
    send.raw = (s) => msgs.push([k, JSON.parse(s)]);
    ps.push(room.addPlayer('tok' + k + '0'.repeat(16), { name: 'P' + k, avatar: { color: 3 } }, send));
  }
  const adv = (ms) => { for (let t = 0; t < ms; t += 34) { clock += 34; room.tick(); } };
  const until = (phase, max = 8000) => { for (let t = 0; t < max && room.phase !== phase; t += 34) { clock += 34; room.tick(); } };
  return { room, ps, msgs, adv, until };
}

test('spoglio del voto: maggioranza, parità a sorte, nessun voto = a sorte', () => {
  assert.strictEqual(tallyVotes(['a', 'b', 'c'], ['b', 'b', 'c'], () => 0.9), 'b');
  assert.strictEqual(tallyVotes(['a', 'b', 'c'], ['a', 'c'], () => 0), 'a');
  assert.strictEqual(tallyVotes(['a', 'b', 'c'], ['a', 'c'], () => 0.99), 'c');
  assert.strictEqual(tallyVotes(['a', 'b', 'c'], [], () => 0.5), 'b');
  assert.strictEqual(tallyVotes(['a', 'b', 'c'], ['zzz'], () => 0.5), 'b', 'voti non validi ignorati');
});

test('round FFA: punto al vincitore, pareggio senza punti, voto della mappa e partita finale', () => {
  const { room, ps, adv, until } = mkRoom(2);
  room.settings.wins = 3;
  room.settings.bots = 0;
  assert.ok(room.start());
  assert.strictEqual(room.phase, 'countdown');
  adv(400);
  assert.strictEqual(room.phase, 'play');
  const s = room.sim;
  const [t0, t1] = ps.map((p) => Sim.tankById(s, p.tankId));
  Sim.killTank(s, t1, t0.id, 'shell');
  until('roundEnd');
  assert.strictEqual(room.phase, 'roundEnd');
  assert.strictEqual(room.res.winner, ps[0].id);
  assert.strictEqual(room.res.scores.find((r) => r.id === ps[0].id).wins, 1);
  assert.strictEqual(room.res.scores.find((r) => r.id === ps[0].id).kills, 1);
  until('vote');
  assert.strictEqual(room.phase, 'vote');
  assert.strictEqual(room.vote.cands.length, 3);
  // voto: tutti votano la stessa mappa
  const pick = room.vote.cands[1].id;
  room.castVote(ps[0], pick);
  room.castVote(ps[1], pick);
  adv(100);
  assert.strictEqual(room.phase, 'countdown');
  assert.strictEqual(room.sim.mapDef.id, pick);
  // pareggio: nessun punto
  until('play');
  for (const p of ps) Sim.killTank(room.sim, Sim.tankById(room.sim, p.tankId), 0, 'x');
  until('roundEnd');
  assert.strictEqual(room.res.draw, true);
  assert.strictEqual(room.res.winner, null);
  assert.strictEqual(room.res.scores.find((r) => r.id === ps[0].id).wins, 1);
  // fino al traguardo: 3 vittorie di P0
  for (let r = 0; r < 4 && room.phase !== 'final'; r++) {
    until('vote'); if (room.phase === 'vote') adv(700);
    until('play');
    Sim.killTank(room.sim, Sim.tankById(room.sim, ps[1].tankId), 0, 'x');
    until('roundEnd'); adv(400);
  }
  assert.strictEqual(room.phase, 'final');
  assert.strictEqual(room.final.podium[0].id, ps[0].id);
  assert.strictEqual(room.final.podium[0].wins, 3);
  room.toLobby();
  assert.strictEqual(room.phase, 'lobby');
});

test('con un solo giocatore si aggiungono bot; il host imposta la pausa fra i colpi', () => {
  const { room, ps } = mkRoom(1);
  room.settings.bots = 0;
  room.updateSettings({ cd: 2000 });
  room.updateSettings({ cd: 1234 });
  assert.strictEqual(room.settings.cd, 2000, 'valori non validi ignorati');
  assert.ok(room.start());
  assert.ok(room.sim.tanks.length >= 2);
  assert.ok(room.sim.tanks.some((t) => t.kind === 'bot'));
  assert.strictEqual(room.sim.fireCd, 2);
  assert.ok(ps[0].tankId);
});

test('ondate: game over, record della stanza e statistiche', () => {
  const { room, ps, adv, until } = mkRoom(2);
  room.updateSettings({ mode: 'waves' });
  assert.ok(room.start());
  until('play');
  adv(500);
  for (const p of ps) Sim.killTank(room.sim, Sim.tankById(room.sim, p.tankId), 0, 'x');
  adv(200);
  assert.strictEqual(room.phase, 'over');
  assert.strictEqual(room.over.wave, 1);
  assert.strictEqual(room.best, 1);
  assert.strictEqual(room.over.rows.length, 2);
});

test('input: valori ripuliti e limitati', () => {
  const { room, ps } = mkRoom(2);
  room.input(ps[0], { x: 99, y: 99, a: 'ciao', f: 1, m: 3 });
  const i = ps[0].inp;
  assert.ok(Math.hypot(i.mx, i.my) <= 1.0001);
  assert.strictEqual(i.fire, true);
  assert.strictEqual(i.mc, 3);
  for (let k = 0; k < 200; k++) room.input(ps[0], { x: 0, y: 0 });
  assert.ok(ps[0].bk.n > 90);
});
