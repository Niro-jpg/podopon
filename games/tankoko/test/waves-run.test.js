'use strict';
// Sessione WebSocket completa in modalità ondate: più ondate, rinascita, ondata boss fino in fondo e game over.
// Il test "aiuta" il server dall'interno (protegge i giocatori, elimina i nemici, accorcia le code) per non attendere minuti.
const test = require('node:test');
const assert = require('node:assert');
process.env.TANKOKO_FAST = '1';
const WebSocket = require('ws');
const { start, server, games } = require('../../../platform/server');
const Sim = require('../server/sim');

let base, tk;
const sockets = [];
test.before(async () => { await start(0); base = `127.0.0.1:${server.address().port}`; tk = games.get('tankoko'); });
test.after(() => new Promise((r) => { for (const s of sockets) s.close(); server.close(r); }));

function client(token) {
  const ws = new WebSocket(`ws://${base}/play/tankoko/ws`);
  sockets.push(ws);
  const log = [];
  const waiters = [];
  ws.on('message', (d) => { const m = JSON.parse(d); log.push(m); for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); } });
  const c = {
    ws, log,
    send: (m) => ws.send(JSON.stringify(m)),
    next: (pred, ms = 20000) => { const old = log.find(pred); if (old) return Promise.resolve(old); return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); waiters.push({ pred, resolve: (m) => { clearTimeout(t); res(m); } }); }); },
    events: () => log.filter((m) => m.t === 's').flatMap((m) => m.e),
  };
  ws.on('open', () => c.send({ t: 'hello', token }));
  return c;
}

test('ondate: avanzamento, rinascita, boss 1 sconfitto, game over con statistiche e record', async () => {
  const a = client('wave-alice-1234567890');
  await a.next((m) => m.t === 'hello');
  a.send({ t: 'create', profile: { name: 'Alice' }, settings: { mode: 'waves', cd: 500 } });
  const r = await a.next((m) => m.t === 'room');
  const b = client('wave-bob-12345678901234');
  await b.next((m) => m.t === 'hello');
  b.send({ t: 'join', code: r.code, profile: { name: 'Bob' } });
  await b.next((m) => m.t === 'room' && m.players.length === 2);
  const room = tk.rooms.get(r.code);
  a.send({ t: 'start' });
  const round = await a.next((m) => m.t === 'round');
  assert.strictEqual(round.mode, 'waves');
  assert.ok(round.consts.enemies.boss1 && round.consts.maxShells === 1);
  const alice = [...room.players.values()].find((p) => p.name === 'Alice');
  const bob = [...room.players.values()].find((p) => p.name === 'Bob');

  let bobKilled = false, bossHit = false, done = false;
  const helper = setInterval(() => {
    const s = room.sim;
    if (!s || room.phase !== 'play' || !s.wave) return;
    const ta = Sim.tankById(s, alice.tankId), tb = Sim.tankById(s, bob.tankId);
    ta.inv = 9999;
    if (!bobKilled && s.wave.n === 2 && s.wave.state === 'active') { Sim.killTank(s, tb, 0, 'test'); bobKilled = true; } else if (tb.alive) tb.inv = 9999;
    if (s.wave.queue.length > 3) s.wave.queue.length = 3; // ondate più corte
    if (s.wave.state === 'clear' && s.wave.inter > 0.1) s.wave.inter = 0.1;
    for (const t of s.tanks) {
      if (!t.alive || t.kind !== 'z') continue;
      if (t.et.startsWith('boss')) {
        // il boss ha tanti punti vita: lo colpiamo a più riprese, verificando la fase
        if (t.intro > 0 || t.trans > 0) continue; // introduzione e transizioni di fase: invulnerabile
        t.inv = 0;
        const before = t.hp;
        Sim.hurtTank(s, t, Math.ceil(t.hpMax / 3), ta.id, 'rocket');
        if (t.alive) { assert.ok(t.hp < before); bossHit = true; }
      } else if (s.wave.n >= 2 || Math.random() < 0.5) Sim.killTank(s, t, ta.id, 'shell');
    }
  }, 120);
  try {
    await a.next((m) => m.t === 's' && m.e.some((e) => e.e === 'wave' && e.n === 6), 60000);
  } finally { clearInterval(helper); }
  const ev = a.events();
  const waves = ev.filter((e) => e.e === 'wave');
  assert.deepStrictEqual(waves.map((w) => w.n).slice(0, 6), [1, 2, 3, 4, 5, 6]);
  assert.strictEqual(waves[4].boss, 1);
  assert.strictEqual(waves[5].boss, 0);
  assert.ok(ev.some((e) => e.e === 'ts' && e.et === 'boss1'), 'il boss compare');
  assert.ok(bossHit);
  assert.ok(ev.some((e) => e.e === 'kill' && e.boss), 'il boss muore');
  assert.ok(ev.filter((e) => e.e === 'clear').length >= 5);
  assert.ok(ev.some((e) => e.e === 'rev' && e.id === bob.tankId), 'Bob rinasce all\'ondata successiva');
  assert.ok(a.log.some((m) => m.t === 's' && m.w && m.w[0] >= 5));

  // game over: muoiono tutti
  const s = room.sim;
  for (const p of [alice, bob]) { const t = Sim.tankById(s, p.tankId); t.inv = 0; t.shield = false; Sim.killTank(s, t, 0, 'test'); }
  const over = await a.next((m) => m.t === 'over');
  assert.ok(over.wave >= 6);
  assert.strictEqual(over.best, over.wave);
  assert.strictEqual(over.newBest, true);
  assert.strictEqual(over.rows.length, 2);
  assert.ok(over.rows.find((x) => x.name === 'Alice').kills >= 5);
  assert.strictEqual(room.best, over.wave);
  done = true;
  assert.ok(done);
});

test('ondate: i boss 2 e 3 compaiono nelle ondate 10 e 15 (simulazione diretta)', () => {
  const { setup, run } = require('./helpers');
  for (const [n, et] of [[10, 'boss2'], [15, 'boss3']]) {
    const { s, tanks } = setup([{ x: 3, y: 6 }], { mode: 'waves' });
    run(s, 0.1);
    for (const t of s.tanks) if (t.kind === 'z') Sim.killTank(s, t, 0, 'x');
    tanks[0].inv = 9999;
    Sim.startWave(s, n);
    run(s, 2);
    assert.ok(s.tanks.some((t) => t.et === et && t.alive), et);
  }
});
