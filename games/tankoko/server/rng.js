'use strict';
// Generatore pseudo-casuale deterministico (mulberry32): lo stato è un solo intero, così la simulazione è riproducibile.
function next(s) {
  s.rs = (s.rs + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rs ^ (s.rs >>> 15), 1 | s.rs);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (s, n) => Math.floor(next(s) * n);
const pick = (s, arr) => arr[int(s, arr.length)];
const range = (s, a, b) => a + next(s) * (b - a);
function shuffle(s, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// piccolo oggetto con lo stato { rs } a partire da un seme intero
const make = (seed) => ({ rs: seed | 0 });
module.exports = { next, int, pick, range, shuffle, make };
