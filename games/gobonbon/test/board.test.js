'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { WordList, getWordList } = require('../server/dictionary');
const { solve, findPath, wordPoints, timeBonus, generateBoard, neighbors } = require('../server/board');
const { normalizeWord } = require('../server/normalize');

// risolutore "a forza bruta" per confronto: prova ogni parola del dizionario
function bruteSolve(words, cells, size, minLen) {
  return new Set(words.filter((w) => w.length >= minLen && findPath(cells, size, w)));
}

test('il risolutore trova esattamente le parole formabili', () => {
  const words = ['ali', 'lana', 'luna', 'lunare', 'nau', 'ran', 'rana', 'sole', 'tuna', 'una', 'quale', 'quali', 'aquila'].sort();
  const wl = new WordList(words.join('\n'));
  const cells = ['l', 'u', 'r', 'e', 's', 'n', 'a', 't', 'qu', 'o', 'c', 'i', 'p', 'e', 'v', 'o'];
  const got = solve(wl, cells, 4, 3);
  assert.deepStrictEqual([...got].sort(), [...bruteSolve(words, cells, 4, 3)].sort());
  assert.ok(got.has('luna'));
  assert.ok(got.has('una'));
  assert.ok(!got.has('sole'));
});

test('la tessera QU vale due lettere', () => {
  const words = ['quai', 'qui'].sort();
  const wl = new WordList(words.join('\n'));
  const cells = ['qu', 'i', 'x', 'x', 'a', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x', 'x'];
  const got = solve(wl, cells, 4, 3);
  assert.ok(got.has('qui'));
  assert.ok(got.has('quai'));
});

test('su griglie vere il risolutore coincide con la forza bruta', () => {
  const wl = getWordList('en');
  const all = [];
  for (let i = 0; i < wl.count; i++) all.push(wl.word(i));
  for (let k = 0; k < 3; k++) {
    const board = generateBoard(wl, 'en', 4, 3, 2);
    const brute = bruteSolve(all, board.cells, 4, 3);
    assert.deepStrictEqual([...board.words].sort(), [...brute].sort());
  }
});

test('WordList.has gestisce lettere speciali', () => {
  assert.ok(getWordList('it').has('casa'));
  assert.ok(getWordList('es').has('niño'));
  assert.ok(getWordList('de').has('mädchen'));
  assert.ok(!getWordList('it').has('xyzw'));
});

test('normalizzazione per lingua', () => {
  assert.strictEqual(normalizeWord('it', 'Perché'), 'perche');
  assert.strictEqual(normalizeWord('es', 'Niño'), 'niño');
  assert.strictEqual(normalizeWord('de', 'Straße'), 'strasse');
  assert.strictEqual(normalizeWord('fr', 'Cœur'), 'coeur');
  assert.strictEqual(normalizeWord('it', "l'acqua"), null);
});

test('vicini sulla griglia', () => {
  assert.deepStrictEqual(neighbors(4)[0].sort((a, b) => a - b), [1, 4, 5]);
  assert.strictEqual(neighbors(5)[12].length, 8);
});

test('punti e bonus di tempo crescono con la lunghezza', () => {
  assert.deepStrictEqual([3, 4, 5, 6, 7, 8, 12].map(wordPoints), [1, 1, 2, 3, 5, 11, 11]);
  const bonus = [3, 4, 5, 6, 7, 8].map(timeBonus);
  for (let i = 1; i < bonus.length; i++) assert.ok(bonus[i] > bonus[i - 1]);
});

test('tutte le lingue generano griglie giocabili', () => {
  for (const lang of ['it', 'en', 'es', 'fr', 'de']) {
    const wl = getWordList(lang);
    for (const size of [4, 5]) {
      const b = generateBoard(wl, lang, size, 3, 8);
      assert.strictEqual(b.cells.length, size * size);
      assert.ok(b.words.size >= 30, `${lang} ${size}x${size}: solo ${b.words.size} parole`);
    }
  }
});
