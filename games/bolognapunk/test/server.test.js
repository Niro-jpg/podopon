'use strict';
// End-to-end: piattaforma vera + un client WebSocket umano contro i bot, una sessione intera.
const test = require('node:test');
const assert = require('node:assert');
process.env.BOLOGNAPUNK_FAST = '1'; // bot e timer velocissimi, nessun ritardo di animazione
const WebSocket = require('ws');
const { start, server } = require('../../../platform/server');

let base;
test.before(async () => { await start(0); base = `127.0.0.1:${server.address().port}`; });
test.after(() => new Promise((r) => server.close(r)));

test('i file del gioco sono serviti', async () => {
  for (const f of ['', 'app.js', 'game.js', 'style.css', 'board3d.js', 'art.js', 'r/ABCD']) {
    const res = await fetch(`http://${base}/play/bolognapunk/${f}`);
    assert.strictEqual(res.status, 200, f);
  }
  const list = await (await fetch(`http://${base}/api/games`)).json();
  const g = (list.games || list).find((x) => x.id === 'bolognapunk');
  assert.ok(g && g.tags.includes('race'));
});

test('una persona e due bot giocano una sessione intera', async () => {
  const ws = new WebSocket(`ws://${base}/play/bolognapunk/ws`);
  const msgs = [];
  let rejected = 0; let acted = -1;
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('sessione troppo lunga')), 60000);
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      msgs.push(m);
      if (m.t === 'rejected' && m.code !== 'notYourTurn' && m.code !== 'illegal') rejected++; // notYourTurn/illegal: azione fatta su una vista gia' superata (gara tra due messaggi), innocua
      if (m.t === 'state') {
        if (m.over) { clearTimeout(timer); resolve(); return; }
        if (m.legal && m.legal.length && m.seq !== acted) { acted = m.seq; ws.send(JSON.stringify({ t: 'act', id: m.seq, a: m.legal[0] })); }
      }
    });
  });
  ws.on('open', () => {
    ws.send(JSON.stringify({ t: 'hello', token: 'e2e-token-0123456789abc' }));
    ws.send(JSON.stringify({ t: 'solo', seats: 3, profile: { name: 'Tester' } }));
  });
  await done;
  ws.close();
  assert.strictEqual(rejected, 0, 'azioni legali rifiutate');
  assert.ok(msgs.some((m) => m.t === 'data' && m.racers.length === 24 && m.track.length === 40));
  const states = msgs.filter((m) => m.t === 'state');
  // passi in ordine e senza buchi
  let last = 0;
  for (const m of states) {
    if (m.steps.length) { assert.strictEqual(m.steps[0].seq, last + 1); last = m.steps[m.steps.length - 1].seq; }
  }
  // nessuna scelta segreta altrui in nessun messaggio, fino alla rivelazione
  for (const m of states) {
    if (m.view.phase === 'choose') for (const pl of m.view.players) if (pl.id !== m.you) assert.strictEqual(pl.choice, null);
    for (const st of m.steps) if (st.k === 'runnerChosen') assert.ok(!('racer' in st));
  }
  const fin = states[states.length - 1];
  assert.ok(fin.over && fin.results.scores.length === 3 && fin.results.winner !== null);
  assert.strictEqual(fin.view.phase, 'over');
  assert.ok(states.some((m) => m.steps.some((s) => s.k === 'roll' && s.animate)));
});
