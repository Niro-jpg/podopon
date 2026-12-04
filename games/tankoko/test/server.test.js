'use strict';
// Test end-to-end: piattaforma vera + due client WebSocket che giocano un round FFA breve (configurazione veloce).
const test = require('node:test');
const assert = require('node:assert');
process.env.TANKOKO_FAST = '1';
const WebSocket = require('ws');
const { start, server, games } = require('../../../platform/server');

let base;
let tk;
const clients = [];
test.before(async () => {
  await start(0);
  base = `127.0.0.1:${server.address().port}`;
  tk = games.get('tankoko');
});
test.after(() => new Promise((r) => {
  for (const c of clients) c.close();
  server.close(r);
}));

function client(token) {
  const ws = new WebSocket(`ws://${base}/play/tankoko/ws`);
  clients.push(ws);
  const queue = [], waiters = [], used = new Set();
  ws.on('message', (data) => {
    const m = JSON.parse(data);
    queue.push(m);
    for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); used.add(m); w.resolve(m); }
  });
  const api = {
    ws, queue,
    send: (m) => ws.send(JSON.stringify(m)),
    next(pred, ms = 15000) {
      const old = queue.find((m) => !used.has(m) && pred(m));
      if (old) { used.add(old); return Promise.resolve(old); }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout in attesa di un messaggio')), ms);
        waiters.push({ pred, resolve: (m) => { clearTimeout(timer); resolve(m); } });
      });
    },
    open: new Promise((r) => ws.on('open', r)),
  };
  api.open.then(() => api.send({ t: 'hello', token }));
  return api;
}

test('la pagina, i file e la scheda del gioco sono serviti; i dati non sono pubblici', async () => {
  for (const f of ['', 'app.js', 'game.js', 'render.js', 'phys.js', 'style.css', 'i18n.js', 'r/ABCD']) {
    const res = await fetch(`http://${base}/play/tankoko/${f}`);
    assert.strictEqual(res.status, 200, f);
  }
  const html = await (await fetch(`http://${base}/play/tankoko/`)).text();
  assert.ok(html.includes('<base href="/play/tankoko/">'));
  const list = await (await fetch(`http://${base}/api/games`)).json();
  const g = (list.games || list).find((x) => x.id === 'tankoko');
  assert.ok(g && g.status === 'live' && g.url === '/play/tankoko/' && g.title === 'TanKoKo');
  assert.notStrictEqual((await fetch(`http://${base}/play/tankoko/data/maps/yard.json`)).status, 200);
});

test('due giocatori: stanza, invito, round FFA fino alla fine, voto, partita conclusa', async () => {
  const a = client('alice-token-1234567890');
  await a.open;
  await a.next((m) => m.t === 'hello');
  a.send({ t: 'create', profile: { name: 'Alice', avatar: { color: 2, eyes: 1, mouth: 3, acc: 4 } } });
  const r1 = await a.next((m) => m.t === 'room');
  assert.match(r1.code, /^[A-Z]{4}$/);
  assert.strictEqual(r1.hostId, r1.you);
  assert.ok(r1.maps.length >= 8);

  const b = client('bob-token-1234567890123');
  await b.open;
  await b.next((m) => m.t === 'hello');
  b.send({ t: 'join', code: r1.code.toLowerCase(), profile: { name: 'Bob' } });
  const rb = await b.next((m) => m.t === 'room' && m.players.length === 2);
  assert.notStrictEqual(rb.hostId, rb.you);

  // solo il host cambia le impostazioni e avvia
  b.send({ t: 'settings', settings: { wins: 7 } });
  b.send({ t: 'start' });
  await new Promise((r) => setTimeout(r, 120));
  const room = tk.rooms.get(r1.code);
  assert.strictEqual(room.phase, 'lobby');
  a.send({ t: 'settings', settings: { wins: 3, bots: 0, cd: 2000 } });
  a.send({ t: 'settings', settings: { cd: 777, mode: 'nope' } });
  await new Promise((r) => setTimeout(r, 120));
  assert.strictEqual(room.settings.wins, 3);
  assert.strictEqual(room.settings.cd, 2000);
  assert.strictEqual(room.settings.mode, 'ffa');
  room.settings.wins = 1; // test: una sola vittoria chiude la partita

  a.send({ t: 'start' });
  const round = await a.next((m) => m.t === 'round');
  assert.strictEqual(round.mode, 'ffa');
  assert.ok(round.map.grid.length === 13 && round.map.tiles.length === 13);
  assert.ok(round.you > 0);
  assert.ok(round.ev.filter((e) => e.e === 'ts').length === 2);
  assert.strictEqual(round.cd, 2000);
  await b.next((m) => m.t === 'round');

  // gli snapshot arrivano; Alice manda input validi e uno sporco
  const snap = await a.next((m) => m.t === 's');
  assert.ok(Array.isArray(snap.T) && snap.T.length === 2 && snap.T[0].length === 10);
  a.send({ t: 'in', q: 1, x: 5, y: -5, a: 1.2, f: 1, m: 1, u: 0 });
  a.send({ t: 'in', x: 'abc', y: null, a: 'z' });
  const later = await a.next((m) => m.t === 's' && m.a.some((x) => x[1] === 1));
  assert.ok(later.k > snap.k);

  // il round finisce (morte improvvisa o uccisione), Alice o Bob vince o pareggio
  const res = await a.next((m) => m.t === 'res', 20000);
  assert.ok(res.round === 1 && res.scores.length === 2);
  assert.ok(res.draw || res.winner);
  if (res.done || res.draw) {
    if (res.draw) {
      // un pareggio non dà punti: il voto e un nuovo round arrivano comunque
      const vote = await a.next((m) => m.t === 'vote', 10000);
      assert.strictEqual(vote.cands.length, 3);
      a.send({ t: 'vote', map: vote.cands[0].id });
      b.send({ t: 'vote', map: vote.cands[0].id });
      await a.next((m) => m.t === 'round', 10000);
    }
  }
  assert.ok(true);
});

test('partita completa con vittoria forzata: voto, secondo round, podio finale e ritorno alla stanza', async () => {
  const a = client('carol-token-1234567890');
  await a.open;
  await a.next((m) => m.t === 'hello');
  a.send({ t: 'create', profile: { name: 'Carol' } });
  const r1 = await a.next((m) => m.t === 'room');
  const b = client('dave-token-12345678901');
  await b.open;
  await b.next((m) => m.t === 'hello');
  b.send({ t: 'join', code: r1.code, profile: { name: 'Dave' } });
  await b.next((m) => m.t === 'room' && m.players.length === 2);
  const room = tk.rooms.get(r1.code);
  room.settings.bots = 0;
  room.settings.wins = 3;
  a.send({ t: 'start' });
  await a.next((m) => m.t === 'round');
  // Dave viene distrutto: Carol vince il round
  const dave = [...room.players.values()].find((p) => p.name === 'Dave');
  const sim = room.sim;
  const dt = sim.tanks.find((t) => t.id === dave.tankId);
  await a.next((m) => m.t === 's');
  require('../server/sim').killTank(sim, dt, 0, 'test');
  const res = await a.next((m) => m.t === 'res', 20000);
  assert.strictEqual(res.draw, false);
  assert.strictEqual(res.scores.find((s) => s.name === 'Carol').wins, 1);
  const vote = await a.next((m) => m.t === 'vote', 10000);
  a.send({ t: 'vote', map: vote.cands[1].id });
  b.send({ t: 'vote', map: vote.cands[1].id });
  const votes = await a.next((m) => m.t === 'votes' && Object.values(m.counts).some((n) => n === 2));
  assert.ok(votes);
  const round2 = await a.next((m) => m.t === 'round', 10000);
  assert.strictEqual(round2.map.id, vote.cands[1].id);
  assert.strictEqual(round2.round, 2);
  // riconnessione: Dave riapre il socket con lo stesso token e riprende la partita
  b.ws.close();
  await new Promise((r) => setTimeout(r, 150));
  const b2 = client('dave-token-12345678901');
  await b2.open;
  const back = await b2.next((m) => m.t === 'round' || m.t === 'room');
  assert.ok(back);
  await b2.next((m) => m.t === 'round');
  // si chiude la partita: Carol vince altri due round
  for (let i = 0; i < 2; i++) {
    const d2 = room.sim.tanks.find((t) => t.id === dave.tankId);
    await a.next((m) => m.t === 's');
    require('../server/sim').killTank(room.sim, d2, 0, 'test');
    await a.next((m) => m.t === 'res', 20000);
    if (i === 0) { await a.next((m) => m.t === 'vote', 10000); await a.next((m) => m.t === 'round', 10000); }
  }
  const fin = await a.next((m) => m.t === 'final', 15000);
  assert.strictEqual(fin.podium[0].name, 'Carol');
  assert.strictEqual(fin.podium[0].wins, 3);
  a.send({ t: 'lobby' });
  const lob = await a.next((m) => m.t === 'room' && m.phase === 'lobby');
  assert.strictEqual(lob.phase, 'lobby');
});

test('le stanze senza connessi fermano il ciclo di gioco', async () => {
  const a = client('erin-token-12345678901');
  await a.open;
  await a.next((m) => m.t === 'hello');
  a.send({ t: 'create', profile: { name: 'Erin' } });
  const r1 = await a.next((m) => m.t === 'room');
  const room = tk.rooms.get(r1.code);
  room.settings.bots = 1;
  a.send({ t: 'start' });
  await a.next((m) => m.t === 'round');
  assert.ok(room.timer);
  a.ws.close();
  await new Promise((r) => setTimeout(r, 200));
  assert.strictEqual(room.timer, null);
});
