'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadMaps, validateMap, parseMap } = require('../server/maps');

const maps = loadMaps();
test('ci sono almeno 8 mappe con id unico e layout distinti', () => {
  assert.ok(maps.length >= 8);
  assert.strictEqual(new Set(maps.map((m) => m.id)).size, maps.length);
  assert.strictEqual(new Set(maps.map((m) => m.grid.join(''))).size, maps.length);
});
for (const m of maps) {
  test(`mappa ${m.id}: nomi en/it, bordi chiusi, partenze e zone raggiungibili, simmetria`, () => {
    assert.deepStrictEqual(validateMap(m), []);
  });
}
test('la validazione segnala bordo aperto e partenza isolata', () => {
  const g = maps[0].grid.map((r) => r.split(''));
  g[0][5] = '.';
  for (let y = 1; y < 12; y++) g[y][4] = '#';
  const m = parseMap({ id: 'x', name: { en: 'x', it: 'x' }, grid: g.map((r) => r.join('')) });
  const errs = validateMap(m);
  assert.ok(errs.some((e) => e.includes('bordo')));
  assert.ok(errs.some((e) => e.includes('raggiungibile')));
});
