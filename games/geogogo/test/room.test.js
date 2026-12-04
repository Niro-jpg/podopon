'use strict';
// Test della logica di stanza con orologio finto: nessun timer, nessuna rete.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Room, COUNTDOWN_MS, REVEAL_MS } = require('../server/room');
const { loadData } = require('../server/data');

const data = loadData(path.join(__dirname, '..', 'data'));

function setup(settings = {}, names = ['Alice', 'Bob']) {
  const clock = { t: 1000000 };
  let seed = 7;
  const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const room = new Room('TEST', () => {}, { data, now: () => clock.t, rng, autoTimer: false });
  const log = [];
  const players = names.map((name) => {
    const msgs = [];
    const p = room.addPlayer('token-' + name + '-1234567890', { name }, (m) => msgs.push(m));
    log.push(msgs);
    return p;
  });
  room.updateSettings({ questions: 10, seconds: 20, ...settings });
  return { room, clock, players, log, advance(ms) { clock.t += ms; room.tick(clock.t); } };
}

function openQuestion(env) {
  env.room.start();
  env.advance(COUNTDOWN_MS + 10);
  assert.strictEqual(env.room.phase, 'question');
  return env.room.game.q;
}

test('punti per risposta corretta e bonus ai primi tre', () => {
  const env = setup({ mode: 'flags' }, ['A', 'B', 'C', 'D']);
  const q = openQuestion(env);
  const [a, b, c, d] = env.players;
  const name = q.country.names.en;
  env.room.submitAnswer(a, name); // primo, ~tempo pieno
  assert.ok(a.q.pts >= 1140 && a.q.pts <= 1150, 'primo: ' + a.q.pts);
  env.advance(10000);
  env.room.submitAnswer(b, q.country.names.it); // secondo a metà tempo (circa)
  assert.ok(Math.abs(b.q.pts - (700 + 75)) <= 5, 'secondo: ' + b.q.pts);
  env.room.submitAnswer(c, name);
  assert.ok(c.q.pts >= 700 + 25 - 6 && c.q.pts <= 700 + 25, 'terzo: ' + c.q.pts);
  env.room.submitAnswer(d, name);
  assert.ok(d.q.pts < 710 && d.q.pts > 690, 'quarto senza bonus: ' + d.q.pts);
  assert.deepStrictEqual([a.q.rank, b.q.rank, c.q.rank, d.q.rank], [0, 1, 2, 3]);
  assert.strictEqual(a.score, a.q.pts);
  assert.strictEqual(env.room.phase, 'reveal', 'tutti hanno risposto: domanda finita in anticipo');
});

test('risposte sbagliate: -25 ciascuna, massimo -100, mai sotto zero', () => {
  const env = setup({ mode: 'flags' }, ['A', 'B']);
  const q = openQuestion(env);
  const [a, b] = env.players;
  const right = q.country.names.en;
  env.room.submitAnswer(b, right); // B guadagna punti
  const bScore = b.score;
  for (let i = 0; i < 4; i++) {
    env.room.submitAnswer(a, 'Nonexistentland' + i);
    env.advance(3000); // oltre la pausa dopo troppi errori
    if (env.room.phase !== 'question') break;
  }
  assert.strictEqual(a.score, 0, 'parte da 0: non scende sotto zero');
  assert.strictEqual(a.q.delta, 0);
  assert.strictEqual(b.score, bScore);

  // seconda domanda: A con punti, poi 6 errori -> perde 100 al massimo
  const env2 = setup({ mode: 'flags', seconds: 30 }, ['A']);
  const q2 = openQuestion(env2);
  const a2 = env2.players[0];
  env2.room.submitAnswer(a2, q2.country.names.en);
  env2.advance(REVEAL_MS + 1000);
  assert.strictEqual(env2.room.phase, 'question');
  const before = a2.score;
  assert.ok(before > 1000);
  env2.advance(1000);
  for (let i = 0; i < 7; i++) {
    env2.room.submitAnswer(a2, 'zzz' + i);
    env2.advance(4000);
  }
  assert.strictEqual(a2.q.lost, 100);
  assert.strictEqual(a2.score, before - 100);
});

test('click: -100 a errore, tre errori bloccano, risposta giusta incassa', () => {
  const env = setup({ mode: 'find' }, ['A', 'B']);
  const q = openQuestion(env);
  const [a, b] = env.players;
  const wrong = data.countries.filter((c) => c.mapId !== q.country.mapId).slice(0, 3);
  const got = [];
  a.send = (m) => { if (m.t === 'click') got.push(m); };
  env.room.submitClick(b, q.country.mapId, 1); // B ha già punti da perdere
  assert.ok(b.score > 0);
  // A parte da zero: l'errore costa 0 ma conta
  env.room.submitClick(a, wrong[0].mapId, 1);
  assert.strictEqual(got[0].ok, false);
  assert.strictEqual(got[0].names.en, wrong[0].names.en, 'il nome del paese cliccato si può rivelare');
  assert.strictEqual(got[0].left, 2);
  env.room.submitClick(a, wrong[1].mapId, 2);
  assert.ok(!a.q.locked);
  env.room.submitClick(a, wrong[2].mapId, 3);
  assert.ok(a.q.locked, 'bloccato dopo 3 errori');
  assert.strictEqual(env.room.phase, 'reveal', 'B ha risposto, A è bloccato: fine anticipata');
  env.room.submitClick(a, q.country.mapId, 4);
  assert.ok(!a.q.answered, 'bloccato non può più rispondere');
});

test('click sbagliato toglie 100 ai punti guadagnati', () => {
  const env = setup({ mode: 'find' }, ['A']);
  const q1 = openQuestion(env);
  const a = env.players[0];
  env.room.submitClick(a, q1.country.mapId, 1);
  env.advance(REVEAL_MS + 1000);
  env.advance(1000);
  const base = a.score;
  const other = data.countries.find((c) => c.mapId !== env.room.game.q.country.mapId);
  env.room.submitClick(a, other.mapId, 2);
  assert.strictEqual(a.score, base - 100);
  assert.strictEqual(a.q.delta, -100);
});

test('id sconosciuti o modalità sbagliata vengono ignorati', () => {
  const env = setup({ mode: 'find' }, ['A']);
  openQuestion(env);
  const a = env.players[0];
  env.room.submitClick(a, 999999, 1);
  env.room.submitClick(a, 'abc', 1);
  env.room.submitAnswer(a, 'france');
  assert.strictEqual(a.score, 0);
  assert.ok(!a.q.answered && a.q.wrongClicks === 0);
});

test('la domanda finisce allo scadere del tempo e il gioco arriva ai risultati', () => {
  const env = setup({ mode: 'flags', questions: 10, seconds: 10 }, ['Solo']);
  env.room.start();
  env.advance(COUNTDOWN_MS + 10);
  let guard = 0;
  while (env.room.phase !== 'results' && guard++ < 200) env.advance(1000);
  assert.strictEqual(env.room.phase, 'results');
  assert.strictEqual(env.room.results.total, 10);
  assert.strictEqual(env.room.results.rows[0].score, 0);
});

test('non si risponde prima dell\'inizio e a domanda scaduta', () => {
  const env = setup({ mode: 'flags' }, ['A']);
  env.room.start();
  const a = env.players[0];
  env.room.submitAnswer(a, env.room.game.q.country.names.en);
  assert.ok(!a.q.answered, 'durante il conto alla rovescia');
  env.advance(COUNTDOWN_MS + 10);
  env.advance(20000);
  assert.strictEqual(env.room.phase, 'reveal');
  env.room.submitAnswer(a, env.room.game.q.country.names.en);
  assert.ok(!a.q.answered);
});

test('un giocatore scollegato non blocca la fine anticipata', () => {
  const env = setup({ mode: 'flags' }, ['A', 'B']);
  const q = openQuestion(env);
  env.room.setConnected(env.players[1], false);
  env.room.submitAnswer(env.players[0], q.country.names.en);
  assert.strictEqual(env.room.phase, 'reveal');
});

test('chi entra a partita in corso aspetta; host cambia se l\'host esce', () => {
  const env = setup({ mode: 'flags' }, ['A', 'B']);
  openQuestion(env);
  const late = env.room.addPlayer('late-token-12345678901', { name: 'Late' }, () => {});
  assert.strictEqual(late.inGame, false);
  assert.ok(!env.room.canAct(late));
  const host = env.room.hostId;
  env.room.removePlayer(host);
  assert.notStrictEqual(env.room.hostId, host);
  assert.ok(env.room.players.has(env.room.hostId));
});

test('regione: le domande vengono solo da quella regione; mix usa più modalità', () => {
  const env = setup({ mode: 'mix', region: 'oceania', questions: 20 }, ['A']);
  env.room.start();
  const qs = env.room.game.questions;
  assert.ok(qs.length <= 14 && qs.length >= 10);
  assert.ok(qs.every((x) => x.country.region === 'oceania'));
  assert.strictEqual(new Set(qs.map((x) => x.country.id)).size, qs.length, 'senza ripetizioni');
  const env2 = setup({ mode: 'mix', questions: 20 }, ['A']);
  env2.room.start();
  assert.ok(new Set(env2.room.game.questions.map((x) => x.mode)).size >= 2);
});

// serializza ogni messaggio ricevuto dal client durante la domanda (prima della rivelazione)
test('nessuna fuga della risposta prima della rivelazione', () => {
  for (const mode of ['flags', 'shape', 'find']) {
    const env = setup({ mode, questions: 10 }, ['Alice', 'Bob']);
    env.room.start();
    env.advance(COUNTDOWN_MS + 10);
    const q = env.room.game.q;
    const c = q.country;
    // un errore di Bob e una richiesta di stato: tutto ciò che il client riceve finora
    env.room.submitAnswer(env.players[1], 'definitely wrong');
    const wrongOther = data.countries.find((x) => x.mapId !== c.mapId);
    env.room.submitClick(env.players[1], wrongOther.mapId, 1);
    env.room.setConnected(env.players[0], true, (m) => env.log[0].push(m)); // riconnessione: rimanda la domanda
    const seen = env.log.flat();
    assert.ok(seen.some((m) => m.t === 'q'));
    assert.ok(!seen.some((m) => m.t === 'rev'), 'nessuna rivelazione ancora');
    const text = JSON.stringify(seen);
    const flagSvg = data.flag(c.id);
    // togli l'SVG della bandiera (grafica, non testo) e controlla il resto
    const rest = text.split(JSON.stringify(flagSvg).slice(1, -1)).join('');
    for (const n of [c.names.en, c.names.it, c.official]) assert.ok(!rest.includes(n), `${mode}: nome ${n}`);
    assert.ok(!flagSvg || !/flag-icons|\bid="[a-z]{2}"/i.test(flagSvg), 'la bandiera non contiene il codice');
    // nessun campo stringa uguale al codice paese
    const walk = (v, key) => {
      if (typeof v === 'string' && key !== 'flag' && key !== 'name') assert.notStrictEqual(v.toLowerCase(), c.id.toLowerCase(), `${mode}: campo ${key} = codice paese`);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
    };
    walk(seen, '');
    if (mode === 'shape') {
      const sh = seen.find((m) => m.t === 'q');
      assert.strictEqual(sh.flag, undefined, 'forma: niente bandiera');
      assert.strictEqual(typeof sh.shape, 'number');
    } else {
      assert.strictEqual(seen.find((m) => m.t === 'q').shape, undefined);
    }
    // l'id opaco non coincide con un codice ISO numerico del paese
    assert.ok(!('ccn3' in (seen.find((m) => m.t === 'q'))));
    // dopo la fine: la rivelazione c'è
    env.advance(25000);
    assert.ok(env.log.flat().some((m) => m.t === 'rev' && m.names.en === c.names.en));
  }
});

test('suggerimenti a lettere: massimo 30%, punteggiatura conservata, deterministico, mai prima dei tempi', () => {
  const { hintPlan, hintMask } = require('../server/answers');
  const seeded = () => { let x = 42; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; };
  const name = "Côte d'Ivoire";
  const a = hintPlan(name, seeded());
  const b = hintPlan(name, seeded());
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.order.length, Math.floor(11 * 0.3)); // 11 lettere
  assert.ok(a.times.every((x) => x <= 0.85) && a.times.every((x, i) => i === 0 || x > a.times[i - 1]));
  const m0 = hintMask(name, a.order, 0);
  assert.strictEqual(m0.length, [...name].length);
  assert.strictEqual(m0[4], ' ');
  assert.strictEqual(m0[5], null);
  assert.strictEqual(m0[6], "'");
  assert.ok(m0.every((c, i) => c === null || !/\p{L}/u.test([...name][i]) ));
  const m3 = hintMask(name, a.order, a.order.length);
  assert.strictEqual(m3.filter((c) => c === null).length, 11 - a.order.length);
  assert.strictEqual(hintPlan('Chad', seeded()).order.length, 1);
  assert.strictEqual(hintPlan('Fiji', seeded()).order.length, 1);
  assert.strictEqual(hintPlan('Peru', seeded()).order.length, 1);
  assert.strictEqual(hintPlan('Oman'.slice(0, 3), seeded()).order.length, 0);
});

test('le maschere arrivano con la domanda e si svelano col tempo, senza nome intero', () => {
  const env = setup({ mode: 'flags', seconds: 20 }, ['A', 'B']);
  env.room.start();
  const q = env.room.game.q;
  const [a, b] = env.players;
  const first = env.log[0].find((m) => m.t === 'q');
  assert.ok(Array.isArray(first.mask) && first.mask.filter((c) => c === null).length === [...q.hint.name].filter((c) => /\p{L}/u.test(c)).length);
  assert.strictEqual(first.full, undefined);
  env.advance(COUNTDOWN_MS + 10);
  env.advance(20000 * 0.9);
  const hints = env.log[0].filter((m) => m.t === 'hint');
  assert.strictEqual(hints.length, q.hint.order.length);
  const last = hints[hints.length - 1];
  assert.ok(!last.mask.join('').includes(q.hint.name));
  // chi risponde riceve il nome intero; il riconnesso con risposta lo riceve con la domanda
  env.room.submitAnswer(a, q.country.names.it);
  const res = env.log[0].find((m) => m.t === 'res' && m.ok);
  assert.strictEqual(res.full, q.hint.name);
  env.room.setConnected(a, true, (m) => env.log[0].push(m));
  assert.strictEqual(env.log[0].filter((m) => m.t === 'q').pop().full, q.hint.name);
  assert.strictEqual(env.log[1].filter((m) => m.t === 'q').pop().full, undefined);
  // modalità click: nessuna maschera
  const e2 = setup({ mode: 'find' }, ['A']);
  e2.room.start();
  assert.strictEqual(e2.log[0].find((m) => m.t === 'q').mask, undefined);
});

test('map.json pubblico non contiene nomi o codici', () => {
  const m = require('../public/map.json');
  const text = JSON.stringify(m);
  assert.ok(!/"(name|cca2|ccn3|iso)"/.test(text));
  for (const c of data.countries) {
    const rec = m.c.find((x) => x.i === c.mapId);
    assert.ok(rec && rec.p, c.id);
  }
  assert.ok(!text.includes('Italy') && !text.includes('France'));
  assert.ok(Buffer.byteLength(text) < 900 * 1024);
});
