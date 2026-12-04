'use strict';
// Test della classifica globale: persistenza, sostituzione del migliore, rank e partite in classifica.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Leaderboard, KEEP, SHOW } = require('../server/leaderboard');
const { Room, COUNTDOWN_MS, REVEAL_MS, LEAD_MS } = require('../server/room');
const { loadData } = require('../server/data');

const data = loadData(path.join(__dirname, '..', 'data'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gg-lb-'));
const entry = (name, score) => ({ name, avatar: { color: 1 }, score, correct: 5, avgMs: 4000 });

test('persistenza: scrittura atomica e ricaricamento', () => {
  const dir = tmp();
  const file = path.join(dir, 'sub', 'geogogo', 'leaderboard.json');
  const a = new Leaderboard(file, { delay: 10 });
  a.submit('tok-a-0123456789abcdef', 'flags', entry('Ann', 5000));
  a.submit('tok-b-0123456789abcdef', 'flags', entry('Bob', 7000));
  a.flush();
  assert.ok(fs.existsSync(file));
  assert.ok(!fs.readdirSync(path.dirname(file)).some((f) => f.endsWith('.tmp')), 'nessun file temporaneo rimasto');
  assert.ok(!fs.readFileSync(file, 'utf8').includes('tok-a'), 'il token non è salvato in chiaro');
  const b = new Leaderboard(file);
  assert.deepStrictEqual(b.view('tok-a-0123456789abcdef', 'flags').top.map((e) => e.name), ['Bob', 'Ann']);
});

test('file corrotto: parte vuota e conserva .bak', () => {
  const dir = tmp();
  const file = path.join(dir, 'lb.json');
  fs.writeFileSync(file, '{not json');
  const lb = new Leaderboard(file);
  assert.strictEqual(lb.view(null, 'flags').total, 0);
  assert.ok(fs.existsSync(file + '.bak'));
  const missing = new Leaderboard(path.join(dir, 'nope', 'x.json'));
  assert.strictEqual(missing.view(null, 'mix').total, 0);
});

test('una sola voce per giocatore e modalità: il risultato migliore sostituisce', () => {
  const lb = new Leaderboard(path.join(tmp(), 'lb.json'));
  const t = 'tok-a-0123456789abcdef';
  assert.strictEqual(lb.submit(t, 'shape', entry('Ann', 3000)).record, true);
  assert.strictEqual(lb.submit(t, 'shape', entry('Ann', 2000)).record, false);
  assert.strictEqual(lb.view(t, 'shape').best, 3000);
  const r = lb.submit(t, 'shape', entry('Ann', 4000));
  assert.strictEqual(r.record, true);
  assert.strictEqual(r.total, 1);
  assert.strictEqual(lb.submit(t, 'find', entry('Ann', 100)).total, 1, 'modalità separate');
  assert.strictEqual(lb.submit(t, 'bogus', entry('Ann', 1)), null);
});

test('rank, top 20 mostrati e 100 conservati, nomi ripuliti', () => {
  const lb = new Leaderboard(path.join(tmp(), 'lb.json'));
  for (let i = 0; i < 130; i++) lb.submit('tok-' + String(i).padStart(4, '0') + '-0123456789', 'mix', entry(i === 0 ? '<b>Evil</b>\n' + 'x'.repeat(40) : 'P' + i, 1000 + i * 10));
  const v = lb.view('tok-0129-0123456789', 'mix');
  assert.strictEqual(v.rank, 1);
  assert.strictEqual(v.total, KEEP);
  assert.strictEqual(v.top.length, SHOW);
  assert.ok(v.top[0].me);
  assert.strictEqual(lb.view('tok-0000-0123456789', 'mix').rank, null, 'fuori dai primi 100');
  const worst = lb.data.mix.find((e) => /Evil|b/.test(e.name) && e.name.length > 10);
  assert.ok(!worst || (worst.name.length <= 16 && !/[<>]/.test(worst.name)));
  const solo = lb.submit('tok-evil-0123456789ab', 'mix', entry('<script>' + 'y'.repeat(30), 99999));
  assert.ok(solo.top[0].name.length <= 16 && !/[<>]/.test(solo.top[0].name));
  const tie = new Leaderboard(path.join(tmp(), 'lb.json'));
  tie.submit('tok-1-0123456789abcdef', 'flags', entry('First', 500));
  tie.submit('tok-2-0123456789abcdef', 'flags', entry('Second', 500));
  assert.strictEqual(tie.view('tok-1-0123456789abcdef', 'flags').rank, 1);
});

function play(ranked, onRanked) {
  const clock = { t: 5e6 };
  const room = new Room('SOLO', () => {}, { data, ranked, onRanked, now: () => clock.t, autoTimer: false, settings: { mode: 'flags', questions: 10, seconds: 15, region: 'world' } });
  const p = room.addPlayer('tok-solo-0123456789abc', { name: 'Solo' }, () => {});
  const step = (ms) => { clock.t += ms; room.tick(clock.t); };
  room.start();
  step(COUNTDOWN_MS + 10);
  return { room, p, step };
}

function finishAll(g, answer) {
  let guard = 0;
  while (g.room.phase !== 'results' && guard++ < 500) {
    if (g.room.phase === 'question' && answer && !g.p.q.answered) g.room.submitAnswer(g.p, g.room.game.q.country.names.en);
    g.step(500);
  }
}

test('partita in classifica: salva una sola voce, senza bonus ordine; non in classifica non salva nulla', () => {
  const lb = new Leaderboard(path.join(tmp(), 'lb.json'));
  let calls = 0;
  const hook = (p, mode, row) => { calls++; return lb.submit(p.token, mode, { name: p.name, avatar: p.avatar, score: row.score, correct: row.correct, avgMs: row.avgMs }); };
  const g = play(true, hook);
  g.room.submitAnswer(g.p, g.room.game.q.country.names.en);
  assert.ok(g.p.q.pts <= 1000, 'nessun bonus primo: ' + g.p.q.pts);
  finishAll(g, true);
  assert.strictEqual(calls, 1);
  assert.strictEqual(lb.data.flags.length, 1);
  assert.ok(g.room.results.ranked.record && g.room.results.ranked.rank === 1);
  assert.strictEqual(lb.data.flags[0].correct, 10);

  // interrotta dal host: niente
  const g2 = play(true, hook);
  g2.room.submitAnswer(g2.p, g2.room.game.q.country.names.en);
  g2.room.endNow();
  assert.strictEqual(calls, 1);

  // stanza normale: niente, e le impostazioni sono modificabili
  const g3 = play(false, hook);
  finishAll(g3, true);
  assert.strictEqual(calls, 1);
  assert.strictEqual(g3.room.results.ranked, undefined);

  // ranked: impostazioni bloccate
  const g4 = play(true, hook);
  g4.room.toLobby();
  g4.room.updateSettings({ questions: 20 });
  assert.strictEqual(g4.room.settings.questions, 10);
  assert.ok(REVEAL_MS && LEAD_MS);
});
