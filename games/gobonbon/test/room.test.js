'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/room');

// orologio finto per controllare il tempo
function withClock(fn) {
  const real = Date.now;
  let now = real();
  Date.now = () => now;
  const clock = { advance(ms) { now += ms; }, get now() { return now; } };
  try {
    return fn(clock);
  } finally {
    Date.now = real;
  }
}

function makeRoom() {
  const room = new Room('TEST', () => {});
  const inbox = new Map();
  const add = (name) => {
    const msgs = [];
    const p = room.addPlayer('tok-' + name + '-0000000000', { name, avatar: { color: 1 } }, (m) => msgs.push(m));
    inbox.set(p.id, msgs);
    return p;
  };
  return { room, add, inbox };
}

const lastWord = (msgs) => [...msgs].reverse().find((m) => m.t === 'word');

test('classica: punteggi, parole doppie, parole non valide, fine tempo', () => withClock((clock) => {
  const { room, add, inbox } = makeRoom();
  const a = add('Anna');
  const b = add('Bruno');
  room.updateSettings({ lang: 'it', mode: 'classic', duration: 60, uniqueOnly: true });
  room.start();
  room.stopTimer();
  assert.strictEqual(room.phase, 'countdown');
  room.submitWord(a, 'xxx');
  assert.strictEqual(lastWord(inbox.get(a.id)).reason, 'notPlaying');

  clock.advance(3000);
  room.tick();
  assert.strictEqual(room.phase, 'playing');

  const words = [...room.game.allWords].sort((x, y) => y.length - x.length);
  const [w1, w2] = words;
  room.submitWord(a, w1);
  assert.ok(lastWord(inbox.get(a.id)).ok);
  room.submitWord(a, w1);
  assert.strictEqual(lastWord(inbox.get(a.id)).reason, 'dup');
  room.submitWord(a, 'zzzzq');
  assert.strictEqual(lastWord(inbox.get(a.id)).reason, 'invalid');
  room.submitWord(a, 'ab');
  assert.ok(['short', 'invalid'].includes(lastWord(inbox.get(a.id)).reason));
  room.submitWord(a, w2);
  room.submitWord(b, w2); // in comune: con uniqueOnly vale 0

  clock.advance(60000 + 500);
  room.tick();
  assert.strictEqual(room.phase, 'results');
  const res = room.results;
  const ra = res.ranking.find((p) => p.id === a.id);
  const rb = res.ranking.find((p) => p.id === b.id);
  assert.ok(ra.words.find((w) => w.w === w2).shared);
  assert.strictEqual(rb.score, 0);
  assert.ok(ra.score > 0);
  assert.strictEqual(res.ranking[0].id, a.id);
  assert.strictEqual(res.allWords.length, room.game.allWords.size);
}));

test('sopravvivenza: il bonus allunga il tempo, chi finisce il tempo è eliminato', () => withClock((clock) => {
  const { room, add, inbox } = makeRoom();
  const a = add('Anna');
  const b = add('Bruno');
  room.updateSettings({ mode: 'survival', startTime: 30 });
  room.start();
  room.stopTimer();
  clock.advance(3000);
  room.tick();
  assert.strictEqual(room.phase, 'playing');
  const startDeadline = a.deadline;

  const long = [...room.game.allWords].find((w) => w.length >= 5);
  room.submitWord(a, long);
  const res = lastWord(inbox.get(a.id));
  assert.ok(res.ok);
  assert.ok(res.bonus >= 6);
  assert.strictEqual(a.deadline, startDeadline + res.bonus * 1000);

  clock.advance(30000 + 500);
  room.tick();
  assert.strictEqual(b.alive, false, 'Bruno doveva essere eliminato');
  assert.strictEqual(a.alive, true);
  assert.strictEqual(room.phase, 'playing');

  room.submitWord(b, long);
  assert.strictEqual(lastWord(inbox.get(b.id)).reason, 'timeUp');

  clock.advance(res.bonus * 1000);
  room.tick();
  assert.strictEqual(room.phase, 'results');
  assert.strictEqual(room.results.ranking[0].id, a.id);
  assert.ok(room.results.ranking[0].survivedMs > room.results.ranking[1].survivedMs);
}));

test('host: passa a un altro giocatore se esce', () => {
  const { room, add } = makeRoom();
  const a = add('Anna');
  const b = add('Bruno');
  assert.strictEqual(room.hostId, a.id);
  room.removePlayer(a.id);
  assert.strictEqual(room.hostId, b.id);
});

test('impostazioni: valori non ammessi vengono ignorati', () => {
  const { room } = makeRoom();
  room.updateSettings({ size: 9, lang: 'xx', duration: 7, mode: 'survival' });
  assert.strictEqual(room.settings.size, 4);
  assert.strictEqual(room.settings.lang, 'en');
  assert.strictEqual(room.settings.duration, 120);
  assert.strictEqual(room.settings.mode, 'survival');
});

test('chi entra durante la partita aspetta il round successivo', () => withClock((clock) => {
  const { room, add } = makeRoom();
  add('Anna');
  room.start();
  room.stopTimer();
  clock.advance(3000);
  room.tick();
  const late = add('Carlo');
  assert.strictEqual(late.inGame, false);
  room.endNow();
  assert.ok(!room.results.ranking.find((p) => p.id === late.id));
}));
