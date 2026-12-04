'use strict';
// Test end-to-end: server vero + due client WebSocket.
const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const { start, server, games } = require('../../../platform/server');

let base;
let rooms;
test.before(async () => {
  await start(0);
  base = `127.0.0.1:${server.address().port}`;
  rooms = games.get('gobonbon').rooms;
});
test.after(() => new Promise((r) => {
  for (const c of clients) c.close();
  server.close(r);
}));

const clients = [];
function client(token) {
  const ws = new WebSocket(`ws://${base}/play/gobonbon/ws`);
  clients.push(ws);
  const queue = [];
  const waiters = [];
  ws.on('message', (data) => {
    const m = JSON.parse(data);
    queue.push(m);
    for (const w of [...waiters]) {
      if (w.pred(m)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(m);
      }
    }
  });
  const api = {
    ws,
    send: (m) => ws.send(JSON.stringify(m)),
    next(pred, ms = 5000) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout in attesa di un messaggio')), ms);
        waiters.push({ pred, resolve: (m) => { clearTimeout(timer); resolve(m); } });
      });
    },
    queue,
    open: new Promise((r) => ws.on('open', r)),
  };
  api.open.then(() => api.send({ t: 'hello', token }));
  return api;
}

test('crea stanza, invito, partita classica e risultati', async () => {
  const host = client('host-token-1234567890');
  await host.open;
  await host.next((m) => m.t === 'hello');
  host.send({ t: 'create', profile: { name: 'Host', avatar: { color: 2, eyes: 1, mouth: 3, acc: 4 } } });
  const r1 = await host.next((m) => m.t === 'room');
  assert.match(r1.code, /^[A-Z]{4}$/);
  assert.strictEqual(r1.hostId, r1.you);

  const guest = client('guest-token-1234567890');
  await guest.open;
  await guest.next((m) => m.t === 'hello');
  guest.send({ t: 'join', code: r1.code.toLowerCase(), profile: { name: 'Ospite' } });
  const g1 = await guest.next((m) => m.t === 'room');
  assert.strictEqual(g1.players.length, 2);
  assert.notStrictEqual(g1.hostId, g1.you);

  // l'ospite non può cambiare impostazioni né avviare
  guest.send({ t: 'settings', settings: { size: 5 } });
  guest.send({ t: 'start' });
  host.send({ t: 'settings', settings: { lang: 'en', size: 4 } });
  const r2 = await host.next((m) => m.t === 'room' && m.settings.lang === 'en');
  assert.strictEqual(r2.settings.size, 4);
  assert.strictEqual(r2.phase, 'lobby');

  host.send({ t: 'start' });
  const cd = await guest.next((m) => m.t === 'room' && m.phase === 'countdown');
  assert.strictEqual(cd.game.cells, null, 'la griglia non va mostrata durante il conto alla rovescia');
  const playing = await guest.next((m) => m.t === 'room' && m.phase === 'playing', 6000);
  assert.strictEqual(playing.game.cells.length, 16);

  const room = rooms.get(r1.code);
  const word = [...room.game.allWords][0];
  guest.send({ t: 'word', w: word.toUpperCase() });
  const res = await guest.next((m) => m.t === 'word');
  assert.ok(res.ok, JSON.stringify(res));
  guest.send({ t: 'word', w: 'qqqqq' });
  const bad = await guest.next((m) => m.t === 'word' && !m.ok);
  assert.strictEqual(bad.reason, 'invalid');

  // riconnessione con lo stesso token: stesso giocatore, parole conservate
  guest.ws.close();
  const again = client('guest-token-1234567890');
  const back = await again.next((m) => m.t === 'room');
  assert.strictEqual(back.you, g1.you);
  assert.deepStrictEqual(back.myWords.map((x) => x[0]), [word]);

  host.send({ t: 'end' });
  const results = await again.next((m) => m.t === 'room' && m.phase === 'results');
  assert.strictEqual(results.results.ranking[0].id, g1.you);
  assert.ok(results.results.allWords.includes(word));

  host.send({ t: 'lobby' });
  await again.next((m) => m.t === 'room' && m.phase === 'lobby');
});

test('codice inesistente', async () => {
  const c = client('lost-token-12345678901');
  await c.next((m) => m.t === 'hello');
  c.send({ t: 'join', code: 'ZZZZZZ', profile: { name: 'X' } });
  const err = await c.next((m) => m.t === 'error');
  assert.strictEqual(err.code, 'roomNotFound');
});

test('i file statici, le API e i link di invito rispondono', async () => {
  for (const p of ['/play/gobonbon/', '/play/gobonbon/r/ABCD', '/play/gobonbon/app.js', '/play/gobonbon/style.css', '/api/config', '/healthz']) {
    const res = await fetch(`http://${base}${p}`);
    assert.strictEqual(res.status, 200, p);
  }
  const html = await (await fetch(`http://${base}/play/gobonbon/r/ABCD`)).text();
  assert.ok(html.includes('<base href="/play/gobonbon/">'));

  const games = await (await fetch(`http://${base}/api/games`)).json();
  const g = games.find((x) => x.id === 'gobonbon');
  assert.ok(g);
  assert.strictEqual(g.url, '/play/gobonbon/');
  for (const x of games) assert.ok(!('server' in x));

  const cfg = await (await fetch(`http://${base}/api/config`)).json();
  assert.ok(cfg.ads);

  const legacy = await fetch(`http://${base}/r/ABCD`, { redirect: 'manual' });
  assert.strictEqual(legacy.status, 302);
  assert.strictEqual(legacy.headers.get('location'), '/play/gobonbon/r/ABCD');

  const noSlash = await fetch(`http://${base}/play/gobonbon`, { redirect: 'manual' });
  assert.strictEqual(noSlash.status, 302);
});

test('protezione dal path traversal', async () => {
  for (const p of ['/play/gobonbon/../../server.js', '/play/gobonbon/%2e%2e/%2e%2e/server.js', '/%2e%2e/server.js']) {
    const res = await fetch(`http://${base}${p}`);
    assert.notStrictEqual(res.status, 200, p);
  }
});
