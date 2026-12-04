'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/room');
const { bestPath, validPath, findPath } = require('../server/board');

function withClock(fn) {
  const real = Date.now;
  let now = real();
  Date.now = () => now;
  const clock = { advance(ms) { now += ms; } };
  try {
    return fn(clock);
  } finally {
    Date.now = real;
  }
}

function setup(settings, names = ['Anna', 'Bruno']) {
  const room = new Room('MODE', () => {});
  const inbox = new Map();
  const players = names.map((name) => {
    const msgs = [];
    const p = room.addPlayer(`tok-${name}-000000000000`, { name }, (m) => msgs.push(m));
    inbox.set(p.id, msgs);
    return p;
  });
  room.updateSettings({ lang: 'it', ...settings });
  return { room, players, inbox };
}

function startPlaying(room, clock) {
  room.start();
  room.stopTimer();
  clock.advance(3000);
  room.tick();
  assert.strictEqual(room.phase, 'playing');
}

const last = (msgs, t = 'word') => [...msgs].reverse().find((m) => m.t === t);
const wordsBy = (room, min = 3) => [...room.game.allWords].filter((w) => w.length >= min).sort((a, b) => b.length - a.length);

test('percorsi: validPath e bestPath', () => {
  const cells = ['c', 'a', 's', 'x', 'x', 'x', 'a', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'];
  assert.ok(validPath(cells, 4, 'casa', [0, 1, 2, 6]));
  assert.ok(!validPath(cells, 4, 'casa', [0, 1, 2, 1]), 'tessera ripetuta');
  assert.ok(!validPath(cells, 4, 'casa', [0, 2, 1, 6]), 'lettere nell’ordine sbagliato');
  assert.ok(!validPath(cells, 4, 'casa', 'nope'));
  const two = ['a', 'b', 'a', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'];
  assert.deepStrictEqual(bestPath(two, 4, 'ab', new Set([2])), [2, 1]);
  assert.strictEqual(bestPath(two, 4, 'zz', new Set()), null);
});

test('conquista: una parola vale solo per il primo', () => withClock((clock) => {
  const { room, players: [a, b], inbox } = setup({ mode: 'conquest' });
  startPlaying(room, clock);
  const [w] = wordsBy(room);
  room.submitWord(a, w);
  assert.ok(last(inbox.get(a.id)).ok);
  room.submitWord(b, w);
  const r = last(inbox.get(b.id));
  assert.strictEqual(r.reason, 'taken');
  assert.strictEqual(r.by, 'Anna');
  assert.deepStrictEqual(room.snapshot(b).game.claims, [[w, a.id]]);
}));

test('corsa: finisce appena qualcuno raggiunge l’obiettivo', () => withClock((clock) => {
  const { room, players: [a], inbox } = setup({ mode: 'race', target: 20 });
  startPlaying(room, clock);
  for (const w of wordsBy(room)) {
    if (room.phase !== 'playing') break;
    room.submitWord(a, w);
  }
  assert.strictEqual(room.phase, 'results');
  assert.ok(room.results.ranking[0].score >= 20);
  assert.ok(last(inbox.get(a.id), 'room').phase === 'results');
}));

test('tessere d’oro: il moltiplicatore segue il percorso tracciato', () => withClock((clock) => {
  const { room, players: [a], inbox } = setup({ mode: 'gold' });
  startPlaying(room, clock);
  const g = room.game;
  assert.strictEqual(g.gold.length, 3);
  // una parola che può passare sull'oro
  const w = wordsBy(room).find((x) => {
    const p = bestPath(g.cells, g.size, x, g.goldSet);
    return p && p.some((i) => g.goldSet.has(i));
  });
  if (!w) return; // griglia sfortunata: nessuna parola sull'oro
  const path = bestPath(g.cells, g.size, w, g.goldSet);
  const golds = path.filter((i) => g.goldSet.has(i)).length;
  room.submitWord(a, w, path);
  const r = last(inbox.get(a.id));
  assert.ok(r.ok);
  assert.strictEqual(r.mult, 1 + golds);
}));

test('terremoto: la griglia cambia e le parole vecchie valgono ancora per poco', () => withClock((clock) => {
  const { room, players: [a, b], inbox } = setup({ mode: 'quake', quakeEvery: 20, duration: 120 });
  startPlaying(room, clock);
  const g = room.game;
  const before = g.cells.join('');
  const oldWords = new Set(g.allWords);
  clock.advance(20000);
  room.tick();
  assert.strictEqual(g.version, 2);
  assert.notStrictEqual(g.cells.join(''), before);
  assert.deepStrictEqual([...g.cells].sort(), [...before.match(/qu|./g)].sort(), 'stesse lettere, posizioni nuove');
  const onlyOld = [...oldWords].filter((w) => !g.allWords.has(w));
  if (onlyOld.length >= 2) {
    room.submitWord(a, onlyOld[0]);
    assert.ok(last(inbox.get(a.id)).ok, 'vale subito dopo la scossa');
    clock.advance(2000);
    room.submitWord(b, onlyOld[1]);
    assert.strictEqual(last(inbox.get(b.id)).reason, 'invalid', 'non vale più dopo la tolleranza');
  }
  assert.ok(g.everWords.size >= oldWords.size);
}));

test('sorprese: gli oggetti compaiono, si raccolgono e fanno effetto', () => withClock((clock) => {
  const { room, players: [a, b, c], inbox } = setup({ mode: 'items', duration: 120 }, ['Anna', 'Bruno', 'Carla']);
  startPlaying(room, clock);
  const g = room.game;
  clock.advance(3000);
  room.tick();
  assert.strictEqual(g.items.length, 0, 'non subito');
  clock.advance(3500);
  room.tick();
  assert.strictEqual(g.items.length, 1, 'il primo oggetto compare dopo qualche secondo');
  assert.ok(inbox.get(c.id).some((m) => m.t === 'fx' && m.type === 'spawn'), 'tutti vengono avvisati');

  // uno alla volta: anche aspettando non ne compare un secondo
  clock.advance(5000);
  room.tick();
  assert.strictEqual(g.items.length, 1);
  // dopo 10 s senza che nessuno lo prenda sparisce e ne arriva un altro
  const firstId = g.items[0].id;
  clock.advance(5100);
  room.tick();
  assert.strictEqual(g.items.length, 0);
  assert.ok(inbox.get(a.id).some((m) => m.t === 'fx' && m.type === 'expire'));
  clock.advance(1300);
  room.tick();
  assert.strictEqual(g.items.length, 1);
  assert.notStrictEqual(g.items[0].id, firstId);

  // una parola corta che passa sull'oggetto non lo prende
  const short = wordsBy(room).filter((x) => x.length < 5).pop();
  const sp = findPath(g.cells, g.size, short);
  g.items = [{ id: 98, cell: sp[0], type: 'candy', expiresAt: Date.now() + 10000 }];
  room.submitWord(c, short, sp);
  const rs = last(inbox.get(c.id));
  assert.ok(rs.ok && rs.itemMiss);
  assert.strictEqual(g.items.length, 1, 'l’oggetto resta lì');

  // con una parola da 5+ lettere si prende (e chi arriva prima se lo tiene)
  const w = wordsBy(room, 5)[0];
  const path = findPath(g.cells, g.size, w);
  g.items = [{ id: 99, cell: path[0], type: 'ice', expiresAt: Date.now() + 10000 }];
  room.submitWord(a, w, path);
  const r = last(inbox.get(a.id));
  assert.ok(r.ok);
  assert.deepStrictEqual(r.items, ['ice']);
  assert.strictEqual(g.items.length, 0, 'preso: sparisce per tutti');
  assert.ok(b.frozenUntil > Date.now() && c.frozenUntil > Date.now());
  assert.ok(!a.frozenUntil || a.frozenUntil <= Date.now(), 'chi lo prende non si congela');
  assert.ok(inbox.get(b.id).some((m) => m.t === 'fx' && m.type === 'ice' && m.cell === path[0]));

  // caramella: +5
  g.items = [{ id: 100, cell: path[1], type: 'candy', expiresAt: Date.now() + 10000 }];
  const wc = wordsBy(room, 5).find((x) => x !== w && findPath(g.cells, g.size, x));
  const pc = require('../server/board').bestPath(g.cells, g.size, wc, new Set([path[1]]));
  if (pc.includes(path[1])) {
    room.submitWord(a, wc, pc);
    assert.strictEqual(a.extra, 5);
  }

  // un congelato non può giocare, ma può rompere il ghiaccio toccandolo
  const w2 = wordsBy(room).find((x) => x !== w && x !== wc && x !== short);
  room.submitWord(b, w2);
  assert.strictEqual(last(inbox.get(b.id)).reason, 'frozen');
  for (let i = 0; i < 9; i++) room.thaw(b);
  assert.ok(!(b.frozenUntil > Date.now()), 'Bruno si è liberato');
  assert.ok(c.frozenUntil > Date.now(), 'Carla è ancora congelata');
  room.submitWord(b, w2);
  assert.ok(last(inbox.get(b.id)).ok);
  clock.advance(6500);

  // calamita: ruba al primo in classifica
  const bBefore = b.score;
  const taken = new Set([w, wc, w2, short]);
  const w3 = wordsBy(room, 5).find((x) => !taken.has(x));
  const p3 = findPath(g.cells, g.size, w3);
  g.items = [{ id: 101, cell: p3[0], type: 'magnet', expiresAt: Date.now() + 10000 }];
  room.submitWord(c, w3, p3);
  const fx = last(inbox.get(a.id), 'fx');
  assert.strictEqual(fx.type, 'magnet');
  const victim = fx.target === a.id ? a : b;
  assert.ok(fx.amount > 0);
  if (victim === b) assert.strictEqual(b.score, bBefore - fx.amount);

  // tornado: le griglie degli altri girano
  taken.add(w3);
  const w4 = wordsBy(room, 5).find((x) => !taken.has(x));
  const p4 = findPath(g.cells, g.size, w4);
  g.items = [{ id: 103, cell: p4[0], type: 'tornado', expiresAt: Date.now() + 10000 }];
  room.submitWord(c, w4, p4);
  assert.ok(a.spinUntil > Date.now() && [90, 180, 270].includes(a.spinAngle));
  assert.ok(!(c.spinUntil > Date.now()));

  // sfera magica: suggerimento solo per chi la prende
  taken.add(w4);
  const w5 = wordsBy(room, 5).find((x) => !taken.has(x));
  const p5 = findPath(g.cells, g.size, w5);
  g.items = [{ id: 104, cell: p5[0], type: 'ball', expiresAt: Date.now() + 10000 }];
  room.submitWord(a, w5, p5);
  const hint = last(inbox.get(a.id), 'hint');
  assert.ok(hint && hint.w && !a.words.has(hint.w));
  assert.deepStrictEqual(require('../server/board').validPath(g.cells, g.size, hint.w, hint.path), true);
  assert.ok(!inbox.get(b.id).some((m) => m.t === 'hint'));

  // il punteggio finale tiene conto dei punti extra
  room.endNow();
  const ra = room.results.ranking.find((p) => p.id === a.id);
  assert.strictEqual(ra.score, ra.words.reduce((s, x) => s + x.pts, 0) + a.extra);
}));

test('lecca-lecca: punti doppi per qualche secondo', () => withClock((clock) => {
  const { room, players: [a], inbox } = setup({ mode: 'items' });
  startPlaying(room, clock);
  a.doubleUntil = Date.now() + 15000;
  const w = wordsBy(room).find((x) => x.length === 5) || wordsBy(room)[0];
  room.submitWord(a, w);
  const r = last(inbox.get(a.id));
  assert.strictEqual(r.mult, 2);
  assert.strictEqual(r.pts, 2 * ({ 3: 1, 4: 1, 5: 2, 6: 3, 7: 5 }[w.length] || 11));
}));
