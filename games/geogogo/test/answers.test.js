'use strict';
// Test di normalizzazione, confronto e suggerimenti.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { normalizeAnswer, isCorrect, suggest } = require('../server/answers');
const { loadData } = require('../server/data');
const scoring = require('../server/scoring');

const data = loadData(path.join(__dirname, '..', 'data'));

test('normalizza maiuscole, accenti e punteggiatura', () => {
  assert.strictEqual(normalizeAnswer("  Côte d'Ivoire "), 'cote divoire');
  assert.strictEqual(normalizeAnswer('The Gambia'), 'gambia');
  assert.strictEqual(normalizeAnswer('St. Lucia'), 'saint lucia');
  assert.strictEqual(normalizeAnswer('Bosnia & Herzegovina'), 'bosnia and herzegovina');
  assert.strictEqual(normalizeAnswer(null), '');
});

test('accetta nomi inglesi, italiani e alias', () => {
  const ci = data.byId.get('CI');
  for (const s of ["côte d'ivoire", 'Ivory Coast', 'costa d\'avorio', 'COSTA DAVORIO', 'cote d ivoire']) assert.ok(isCorrect(ci, s), s);
  assert.ok(!isCorrect(ci, 'Ghana'));
  const us = data.byId.get('US');
  for (const s of ['USA', 'United States', 'Stati Uniti', 'united states of america', 'u.s.a.']) assert.ok(isCorrect(us, s), s);
  const cz = data.byId.get('CZ');
  assert.ok(isCorrect(cz, 'Czech Republic') && isCorrect(cz, 'Cechia') && isCorrect(cz, 'repubblica ceca'));
  assert.ok(isCorrect(data.byId.get('DE'), 'germania') && isCorrect(data.byId.get('DE'), 'Germany'));
  assert.ok(isCorrect(data.byId.get('GB'), 'UK'));
  assert.ok(isCorrect(data.byId.get('KN'), 'St Kitts and Nevis') || isCorrect(data.byId.get('KN'), 'Saint Kitts and Nevis'));
});

test('stringa vuota o paese ignoto non sono mai corretti', () => {
  assert.ok(!isCorrect(data.byId.get('FR'), ''));
  assert.ok(!isCorrect(data.byId.get('FR'), '   '));
  assert.ok(!isCorrect(null, 'france'));
});

test('suggerimenti: servono due lettere, massimo sei, prima il prefisso', () => {
  const names = data.countries.map((c) => c.names.en);
  assert.deepStrictEqual(suggest(names, 'a'), []);
  const s = suggest(names, 'ge');
  assert.ok(s.length > 0 && s.length <= 6);
  assert.ok(s.includes('Germany') && s.includes('Georgia'));
  assert.ok(s[0].toLowerCase().startsWith('ge'));
  const it = data.countries.map((c) => c.names.it);
  assert.ok(suggest(it, 'giapp').includes('Giappone'));
  assert.ok(suggest(names, 'zealand').includes('New Zealand'));
});

test('i dati hanno ~195 paesi con bandiera e nomi in due lingue', () => {
  assert.ok(data.countries.length >= 190 && data.countries.length <= 200);
  for (const c of data.countries) {
    assert.ok(c.names.en && c.names.it, c.id);
    assert.ok(data.flag(c.id).startsWith('<svg'), `bandiera ${c.id}`);
    assert.ok(!/flag-icons-/.test(data.flag(c.id)), `id della bandiera ${c.id}`);
    assert.ok(c.accept.includes(normalizeAnswer(c.names.en)) && c.accept.includes(normalizeAnswer(c.names.it)), c.id);
  }
});

test('punteggio: base, velocità e bonus ordine', () => {
  assert.strictEqual(scoring.correctPoints(1, 5), 1000);
  assert.strictEqual(scoring.correctPoints(0, 5), 400);
  assert.strictEqual(scoring.correctPoints(0.5, 5), 700);
  assert.strictEqual(scoring.correctPoints(1, 0), 1150);
  assert.strictEqual(scoring.correctPoints(1, 1), 1075);
  assert.strictEqual(scoring.correctPoints(1, 2), 1025);
  assert.strictEqual(scoring.correctPoints(1, 3), 1000);
  assert.strictEqual(scoring.correctPoints(-3, 5), 400);
  assert.strictEqual(scoring.timeFraction(5000, 20000), 0.75);
  assert.strictEqual(scoring.timeFraction(99999, 20000), 0);
});

test('penalità: 25 a errore, al massimo 100 per domanda, mai sotto zero', () => {
  let lost = 0;
  const seq = [];
  for (let i = 0; i < 6; i++) {
    const p = scoring.typedPenalty(lost);
    lost += p;
    seq.push(p);
  }
  assert.deepStrictEqual(seq, [25, 25, 25, 25, 0, 0]);
  assert.deepStrictEqual(scoring.applyDelta(10, -100), { score: 0, applied: -10 });
  assert.deepStrictEqual(scoring.applyDelta(500, 300), { score: 800, applied: 300 });
});
