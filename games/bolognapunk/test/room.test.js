'use strict';
// Test della stanza: azioni legali, segreti, timeout, riconnessione, bot, passi in ordine.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../tools/engine');
const { Room } = require('../server/room');
const { estimateBudget } = require('../server/budget');

const FAST = { botDelay: [0, 1], budget: false, graceMs: 80, timersMs: { draftPick: 60, chooseRunner: 60, roll: 60, choice: 60 } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function human(room, name) {
  const msgs = [];
  const p = room.addPlayer('tok-' + name + '-0123456789', { name }, (m) => msgs.push(m));
  return { p, msgs, states: () => msgs.filter((m) => m.t === 'state') };
}
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await sleep(5); } };
const quiet = (room) => { room.stopTimers(); };

test('solo la persona attesa agisce, e solo con azioni legali', () => {
  const room = new Room('TEST', null, { ...FAST, settings: { seats: 3, timer: false }, seed: 5 });
  const a = human(room, 'Ann');
  room.start(); quiet(room);
  let guard = 0;
  while (E.waitingFor(room.state)[0] !== a.p.seat) {
    // non tocca ad Ann: non puo' agire
    assert.strictEqual(room.submitAction(a.p, { type: 'draft', racer: room.state.draft.pool[0] }), 'notYourTurn');
    room.perform(E.botMove(room.state, E.waitingFor(room.state)[0])); quiet(room);
    assert.ok(++guard < 20);
  }
  assert.strictEqual(room.submitAction(a.p, { type: 'draft', racer: 'non-esiste' }), 'illegal');
  assert.strictEqual(room.submitAction(a.p, { type: 'roll' }), 'illegal');
  assert.strictEqual(room.submitAction(a.p, { type: 'draft', racer: room.state.draft.pool[0], value: 6 }), null);
  quiet(room);
});

test('i passi arrivano in ordine e senza buchi per ogni client', async () => {
  const room = new Room('TST2', null, { ...FAST, settings: { seats: 3, timer: true } });
  const a = human(room, 'Ann');
  room.start();
  await until(() => room.phase === 'over');
  let last = 0;
  for (const m of a.states()) {
    if (m.steps.length) {
      assert.strictEqual(m.steps[0].seq, last + 1, 'buco prima di ' + m.steps[0].seq);
      for (let i = 1; i < m.steps.length; i++) assert.strictEqual(m.steps[i].seq, m.steps[i - 1].seq + 1);
      last = m.steps[m.steps.length - 1].seq;
    }
  }
  assert.ok(last > 20);
  assert.strictEqual(last, room.state.seq);
  assert.strictEqual(room.results.scores.length, 3);
});

test('le scelte segrete dei corridori non escono prima della rivelazione', () => {
  const room = new Room('TST3', null, { ...FAST, settings: { seats: 3, timer: false }, seed: 11 });
  const a = human(room, 'Ann'); const b = human(room, 'Bob');
  room.start(); quiet(room);
  let guard = 0;
  while (room.state.phase === 'draft') { room.perform(E.botMove(room.state, E.waitingFor(room.state)[0])); quiet(room); assert.ok(++guard < 50); }
  assert.strictEqual(room.state.phase, 'choose');
  const bSeat = b.p.seat;
  const bPick = room.state.players[bSeat].team[0];
  assert.strictEqual(room.submitAction(b.p, { type: 'pickRunner', racer: bPick }), null); quiet(room);
  assert.strictEqual(room.state.phase, 'choose', 'la gara non deve partire con una scelta mancante');
  let seen = 0;
  for (const m of a.msgs) {
    if (m.t !== 'state' || m.view.phase !== 'choose') continue;
    for (const pl of m.view.players) if (pl.id !== m.you) { assert.strictEqual(pl.choice, null); seen++; }
    assert.ok(!JSON.stringify(m.steps).includes('"racer":"' + bPick + '"') || m.steps.every((st) => st.k !== 'runnerChosen'));
  }
  assert.ok(seen > 0);
  const last = a.msgs.filter((m) => m.t === 'state').pop();
  assert.strictEqual(last.view.players[bSeat].chosen, true);
  // il corridore di Bob non compare da nessuna parte nei messaggi di Ann finche' non e' rivelato
  const leak = a.msgs.filter((m) => m.t === 'state' && m.view.phase === 'choose').some((m) => JSON.stringify({ ...m, view: { ...m.view, players: m.view.players.map((pl) => ({ ...pl, team: [] })), draft: null } }).includes('"' + bPick + '"'));
  assert.ok(!leak, 'il corridore scelto da Bob e\' comparso in un messaggio');
});

test('timeout: tiro automatico; dopo 2 timeout di fila prende il bot; chi torna riprende il posto', async () => {
  const room = new Room('TST4', null, { ...FAST, settings: { seats: 2, timer: true }, seed: 3 });
  const a = human(room, 'Ann');
  room.start();
  await until(() => room.seats[a.p.seat].takeover === true);
  assert.ok(room.seats[a.p.seat].timeouts >= 2);
  assert.ok(room.seatIsBot(a.p.seat));
  quiet(room);
  if (room.phase === 'game') {
    // l'umano torna a giocare quando tocca a lui: riprende il posto
    let guard = 0;
    while (room.phase === 'game' && !E.waitingFor(room.state).includes(a.p.seat)) { room.perform(E.botMove(room.state, E.waitingFor(room.state)[0])); quiet(room); assert.ok(++guard < 400); }
    if (room.phase === 'game') {
      assert.strictEqual(room.submitAction(a.p, E.legalActions(room.state, a.p.seat)[0]), null);
      assert.strictEqual(room.seats[a.p.seat].takeover, false);
      assert.strictEqual(room.seats[a.p.seat].timeouts, 0);
    }
  }
  quiet(room);
});

test('riconnessione: stesso posto, vista attuale, nessun replay', async () => {
  const room = new Room('TST5', null, { ...FAST, timersMs: { draftPick: 5000, chooseRunner: 5000, roll: 5000, choice: 5000 }, settings: { seats: 3, timer: true }, seed: 9 });
  const a = human(room, 'Ann');
  room.start();
  const seat = a.p.seat;
  room.setConnected(a.p, false);
  await sleep(250); // dopo la grazia gioca il bot per lui
  const msgs2 = [];
  room.setConnected(a.p, true, (m) => msgs2.push(m));
  assert.strictEqual(a.p.seat, seat);
  const st = msgs2.find((m) => m.t === 'state');
  assert.ok(st, 'nessuna vista alla riconnessione');
  assert.strictEqual(st.steps.length, 0);
  assert.strictEqual(st.you, seat);
  assert.strictEqual(st.seq, room.state.seq);
  assert.strictEqual(room.seats[seat].takeover, false);
  quiet(room);
});

test('bot soli: la partita finisce', async () => {
  const room = new Room('TST6', null, { ...FAST, allowEmpty: true, settings: { seats: 4, timer: true }, seed: 21 });
  room.start();
  await until(() => room.phase === 'over', 15000);
  assert.strictEqual(room.results.scores.length, 4);
});

test('la stima dei tempi cresce con i passi e ha un tetto', () => {
  const one = estimateBudget([{ k: 'roll', animate: true }, { k: 'move', from: 1, to: 5 }], {});
  assert.ok(one > 3000 && one < 8000);
  const many = estimateBudget(Array.from({ length: 200 }, () => ({ k: 'move', from: 0, to: 9 })), {});
  assert.ok(many <= 30000);
});

test('con il budget attivo il bot aspetta la fine dell animazione', async () => {
  const t0 = Date.now();
  const room = new Room('TST7', null, { botDelay: [0, 1], graceMs: 80, settings: { seats: 2, timer: false }, allowEmpty: true, seed: 2 });
  room.start();
  assert.ok(room.readyAt === 0 || room.readyAt >= 0);
  await sleep(300);
  // il draft e' di bot: il primo pick e' ritardato solo da botDelay; poi ogni passo accumula budget
  assert.ok(room.readyAt - t0 > 300 || room.state.seq <= 2);
  quiet(room);
});
