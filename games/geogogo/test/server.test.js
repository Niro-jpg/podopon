'use strict';
// Test end-to-end: piattaforma vera + due client WebSocket che giocano una partita breve.
const test = require('node:test');
const assert = require('node:assert');
process.env.GEOGOGO_FAST = '1'; // pause brevi tra le domande
// la classifica vera non si tocca mai nei test
process.env.PODOPON_DATA_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'gg-e2e-'));
const WebSocket = require('ws');
const { start, server, games } = require('../../../platform/server');

let base;
let gg;
test.before(async () => {
  await start(0);
  base = `127.0.0.1:${server.address().port}`;
  gg = games.get('geogogo');
});
test.after(() => new Promise((r) => {
  for (const c of clients) c.close();
  server.close(r);
}));

const clients = [];
function client(token) {
  const ws = new WebSocket(`ws://${base}/play/geogogo/ws`);
  clients.push(ws);
  const queue = [];
  const waiters = [];
  ws.on('message', (data) => {
    const m = JSON.parse(data);
    queue.push(m);
    for (const w of [...waiters]) {
      if (w.pred(m)) {
        waiters.splice(waiters.indexOf(w), 1);
        used.add(m);
        w.resolve(m);
      }
    }
  });
  const used = new Set(); // messaggi già consegnati a un next()
  const api = {
    ws, queue,
    send: (m) => ws.send(JSON.stringify(m)),
    next(pred, ms = 20000) {
      const old = queue.find((m) => !used.has(m) && pred(m)); // già arrivato prima della chiamata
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

test('la pagina, la mappa e i nomi sono serviti; la scheda è in /api/games', async () => {
  for (const f of ['', 'map.json', 'names.json', 'app.js', 'style.css', 'r/ABCD']) {
    const res = await fetch(`http://${base}/play/geogogo/${f}`);
    assert.strictEqual(res.status, 200, f);
  }
  const list = await (await fetch(`http://${base}/api/games`)).json();
  const g = (list.games || list).find((x) => x.id === 'geogogo');
  assert.ok(g && g.status === 'live' && g.url === '/play/geogogo/');
  // i dati del server non sono pubblici
  const res = await fetch(`http://${base}/play/geogogo/countries.json`);
  assert.notStrictEqual(res.status, 200);
});

test('due giocatori: stanza, invito, partita a bandiere, risultati, rigioca', async () => {
  const host = client('host-token-1234567890');
  await host.open;
  await host.next((m) => m.t === 'hello');
  host.send({ t: 'create', profile: { name: 'Alice', avatar: { color: 2, eyes: 1, mouth: 3, acc: 4 } }, settings: { mode: 'flags', questions: 10, seconds: 10 } });
  const r1 = await host.next((m) => m.t === 'room');
  assert.match(r1.code, /^[A-Z]{4}$/);
  assert.strictEqual(r1.hostId, r1.you);

  const guest = client('guest-token-1234567890');
  await guest.open;
  await guest.next((m) => m.t === 'hello');
  guest.send({ t: 'join', code: r1.code.toLowerCase(), profile: { name: 'Bob' } });
  const g1 = await guest.next((m) => m.t === 'room' && m.players.length === 2);
  assert.notStrictEqual(g1.hostId, g1.you);

  // l'ospite non può cambiare le impostazioni né avviare
  guest.send({ t: 'settings', settings: { questions: 20 } });
  guest.send({ t: 'start' });
  await new Promise((r) => setTimeout(r, 150));
  const room = gg.rooms.get(r1.code);
  assert.strictEqual(room.settings.questions, 10);
  assert.strictEqual(room.phase, 'lobby');
  host.send({ t: 'settings', settings: { questions: 11, mode: 'nope', seconds: 10 } });
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(room.settings.questions, 10, 'valori non validi ignorati');

  // si parte: arriva la domanda senza la risposta
  host.send({ t: 'start' });
  const q = await host.next((m) => m.t === 'q');
  assert.strictEqual(q.mode, 'flags');
  assert.ok(q.flag.startsWith('<svg'));
  assert.strictEqual(q.country, undefined);
  await guest.next((m) => m.t === 'q');
  await host.next((m) => m.t === 'room' && m.phase === 'question', 20000);

  // Alice sbaglia, poi indovina; Bob non risponde
  const answer = room.game.q.country;
  host.send({ t: 'answer', w: 'zzz nonexistent' });
  const bad = await host.next((m) => m.t === 'res');
  assert.strictEqual(bad.ok, false);
  host.send({ t: 'answer', w: answer.names.it });
  const ok = await host.next((m) => m.t === 'res' && m.ok === true);
  assert.ok(ok.pts >= 1000 && ok.rank === 0);
  const live = await guest.next((m) => m.t === 'room' && m.players.some((p) => p.a === 1));
  const alice = live.players.find((p) => p.a === 1);
  assert.strictEqual(alice.rank, 0);
  assert.strictEqual(JSON.stringify(live).includes(answer.names.en), false, 'nessuna fuga nell\'istantanea');

  // Bob risponde giusto: la domanda finisce in anticipo e arriva la rivelazione
  guest.send({ t: 'answer', w: answer.names.en });
  const rev = await guest.next((m) => m.t === 'rev');
  assert.strictEqual(rev.names.en, answer.names.en);
  assert.ok(rev.flag.startsWith('<svg'));

  // aspetta la fine: 10 domande, poi i risultati. Intanto l'ospite si scollega e si ricollega con lo stesso token
  guest.ws.close();
  await new Promise((r) => setTimeout(r, 100));
  const guest2 = client('guest-token-1234567890');
  await guest2.open;
  const back = await guest2.next((m) => m.t === 'room');
  assert.ok(back.players.find((p) => p.id === back.you && p.name === 'Bob'), 'stesso token = stesso giocatore');

  // accelera: ogni domanda termina in anticipo con una risposta corretta di Alice
  const deadline = Date.now() + 90000;
  let results = null;
  while (!results && Date.now() < deadline) {
    if (room.phase === 'question' && room.game.q.n > 1 && now() >= room.game.q.startsAt) {
      const p = [...room.players.values()].find((x) => x.name === 'Alice');
      room.submitAnswer(p, room.game.q.country.names.en);
      for (const x of room.players.values()) if (x.name === 'Bob') room.submitAnswer(x, room.game.q.country.names.en);
    }
    if (room.phase === 'results') results = room.results;
    await new Promise((r) => setTimeout(r, 120));
  }
  assert.ok(results, 'la partita arriva ai risultati');
  assert.strictEqual(results.total, 10);
  assert.strictEqual(results.rows.length, 2);
  assert.ok(results.rows[0].score >= results.rows[1].score);
  const fin = await host.next((m) => m.t === 'room' && m.phase === 'results', 20000).catch(() => null);
  assert.ok(fin || room.phase === 'results');

  // solo il host può rigiocare o tornare alla stanza
  guest2.send({ t: 'lobby' });
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(room.phase, 'results');
  host.send({ t: 'lobby' });
  await host.next((m) => m.t === 'room' && m.phase === 'lobby');
  host.send({ t: 'start' });
  await host.next((m) => m.t === 'q');
  host.send({ t: 'end' });
  await host.next((m) => m.t === 'room' && m.phase === 'results');
});

test('click sulla mappa tramite WebSocket e giocatore solo', async () => {
  const solo = client('solo-token-1234567890123');
  await solo.open;
  await solo.next((m) => m.t === 'hello');
  solo.send({ t: 'create', profile: { name: 'Solo' }, settings: { mode: 'find', questions: 10, seconds: 10 } });
  const r = await solo.next((m) => m.t === 'room');
  const room = gg.rooms.get(r.code);
  solo.send({ t: 'start' });
  const q = await solo.next((m) => m.t === 'q');
  assert.strictEqual(q.mode, 'find');
  await solo.next((m) => m.t === 'room' && m.phase === 'question', 20000);
  const target = room.game.q.country;
  const other = gg.data.countries.find((c) => c.mapId !== target.mapId);
  solo.send({ t: 'click', id: other.mapId, seq: 1 });
  const wrong = await solo.next((m) => m.t === 'click');
  assert.strictEqual(wrong.ok, false);
  assert.strictEqual(wrong.names.en, other.names.en);
  solo.send({ t: 'click', id: target.mapId, seq: 2 });
  const right = await solo.next((m) => m.t === 'click' && m.seq === 2);
  assert.strictEqual(right.ok, true);
  assert.ok(right.pts >= 1000);
  const rev = await solo.next((m) => m.t === 'rev');
  assert.strictEqual(rev.mapId, target.mapId);
});

test('gioco solo in classifica: salva il risultato sul server e risponde alla richiesta', async () => {
  const c = client('rank-token-1234567890123');
  await c.open;
  await c.next((m) => m.t === 'hello');
  c.send({ t: 'solo', mode: 'flags', profile: { name: 'Ranker' } });
  const r = await c.next((m) => m.t === 'room');
  const room = gg.rooms.get(r.code);
  assert.strictEqual(room.ranked, true);
  assert.strictEqual(room.settings.questions, 15);
  assert.strictEqual(room.settings.seconds, 15);
  assert.strictEqual(room.settings.region, 'world');
  // nessuno può entrare in una stanza in classifica
  const other = client('other-token-1234567890123');
  await other.open;
  await other.next((m) => m.t === 'hello');
  other.send({ t: 'join', code: r.code, profile: { name: 'Intruder' } });
  assert.strictEqual((await other.next((m) => m.t === 'error')).code, 'roomNotFound');
  c.send({ t: 'settings', settings: { questions: 10 } });
  const deadline = Date.now() + 60000;
  const p = [...room.players.values()][0];
  while (room.phase !== 'results' && Date.now() < deadline) {
    if (room.phase === 'question' && now() >= room.game.q.startsAt && !p.q.answered) room.submitAnswer(p, room.game.q.country.names.en);
    await new Promise((x) => setTimeout(x, 100));
  }
  assert.strictEqual(room.phase, 'results');
  const fin = await c.next((m) => m.t === 'room' && m.phase === 'results' && m.results.ranked);
  assert.strictEqual(fin.results.ranked.rank, 1);
  assert.strictEqual(fin.results.ranked.record, true);
  assert.strictEqual(fin.results.ranked.top[0].me, true);
  assert.strictEqual(gg.board.data.flags.length, 1);
  await new Promise((x) => setTimeout(x, 450));
  c.send({ t: 'leaderboard', mode: 'flags' });
  const lb = await c.next((m) => m.t === 'leaderboard');
  assert.strictEqual(lb.rank, 1);
  assert.strictEqual(lb.top[0].name, 'Ranker');
  assert.ok(!JSON.stringify(lb).includes('rank-token'));
  assert.ok(gg.board.file.startsWith(process.env.PODOPON_DATA_DIR));
});

function now() { return Date.now(); }
