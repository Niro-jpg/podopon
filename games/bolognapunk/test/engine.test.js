'use strict';
// Fumo del motore v3: sessioni complete per 2-6 giocatori con semi fissi.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../tools/engine');

function play(n, seed) {
  let s = E.createGame({ numPlayers: n }, seed);
  let guard = 0;
  while (!E.isOver(s)) {
    assert.ok(++guard < 5000, 'sessione che non finisce');
    const w = E.waitingFor(s);
    assert.ok(w.length, 'nessuno da cui aspettare');
    s = E.applyAction(s, E.botMove(s, w[0]));
  }
  return s;
}
for (const n of [2, 3, 4, 5, 6]) {
  test('sessione completa a ' + n + ' giocatori (semi fissi)', () => {
    for (const seed of [1, 7, 42]) {
      const s = play(n, seed);
      assert.strictEqual(s.results.length, s.numRaces);
      const sc = E.scores(s);
      assert.ok(sc[0].points >= sc[sc.length - 1].points);
      assert.ok(s.winner !== null && s.winner !== undefined);
    }
  });
}
test('determinismo: stesso seme, stesso vincitore', () => {
  assert.strictEqual(play(4, 99).winner, play(4, 99).winner);
});
