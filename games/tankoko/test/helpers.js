'use strict';
// Utilità dei test: arene vuote 22x13 con modifiche puntuali.
const { parseMap } = require('../server/maps');
const Sim = require('../server/sim');

// edits: [[x, y, carattere], ...]
function arena(edits = []) {
  const g = [];
  for (let y = 0; y < 13; y++) {
    let row = '';
    for (let x = 0; x < 22; x++) row += x === 0 || y === 0 || x === 21 || y === 12 ? '#' : '.';
    g.push(row.split(''));
  }
  const put = (x, y, c) => { g[y][x] = c; };
  [[2, 2], [19, 2], [2, 10], [19, 10], [2, 6], [19, 6], [10, 2], [11, 10]].forEach(([x, y], i) => put(x, y, String(i + 1)));
  [[6, 3], [15, 3], [6, 9], [15, 9], [10, 6]].forEach(([x, y]) => put(x, y, 'P'));
  [[1, 1], [20, 1], [1, 11], [20, 11]].forEach(([x, y]) => put(x, y, 'Z'));
  for (const [x, y, c] of edits) put(x, y, c);
  return parseMap({ id: 't', name: { en: 't', it: 't' }, grid: g.map((r) => r.join('')) });
}
// stato con carri piazzati a mano (specs: {x,y,...})
function setup(specs, { mode = 'ffa', edits = [], seed = 1, ff = false } = {}) {
  const s = Sim.createState({ map: arena(edits), mode, seed, ff, roundTime: 999 });
  const tanks = specs.map((sp) => Sim.addTank(s, { kind: 'p', name: 'p', hull: 0, ...sp }));
  s.puT = 1e9; // niente power-up casuali
  return { s, tanks };
}
function run(s, seconds, inputs) {
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n && !s.over; i++) Sim.step(s, typeof inputs === 'function' ? inputs(i) : inputs || {});
}
module.exports = { arena, setup, run, Sim };
