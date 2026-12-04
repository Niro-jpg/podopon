'use strict';
// Composizione delle ondate zombie: puro, dipende solo da numero ondata, giocatori, modificatore e RNG.
const R = require('./rng');

const COST = { shambler: 1, spitter: 2, bloater: 2, charger: 3, beamer: 3 };
const UNLOCK = { shambler: 1, spitter: 2, bloater: 3, charger: 4, beamer: 6 };
const WEIGHT = { shambler: 5, spitter: 3, bloater: 3, charger: 2, beamer: 1.5 };
const MODS = ['horde', 'siege', 'night', 'armoured', 'bloater', 'snipers'];

const isBossWave = (n) => n > 0 && n % 5 === 0;
const bossType = (n) => 'boss' + ((Math.floor(n / 5) - 1) % 3 + 1);

// modificatore dell'ondata (al massimo uno; nessuno prima dell'ondata 3 e mai nelle ondate boss); RNG con seme
function pickMod(s, n) {
  if (n < 3 || isBossWave(n)) return null;
  if (R.next(s) < 0.45) return null;
  return MODS[R.int(s, MODS.length)];
}

// dopo l'ondata 20 numero e velocità dei nemici crescono piano piano
const scale = (n) => (n > 20 ? 1 + 0.04 * (n - 20) : 1);

function compose(s, n, players, mod, opts) {
  opts = opts || {};
  const boss = isBossWave(n);
  if (boss) mod = null;
  let budget = (4 + n * 2.2 + (players - 1) * 3) * 1.25 * scale(n);
  if (boss) budget *= 0.35;
  if (mod === 'snipers') budget *= 0.8;
  const types = Object.keys(COST).filter((t) => n >= UNLOCK[t]);
  let list = [];
  let guard = 0;
  while (budget >= 1 && list.length < 60 && guard++ < 300) {
    const ok = types.filter((t) => COST[t] <= budget);
    if (!ok.length) break;
    let tot = 0;
    for (const t of ok) tot += WEIGHT[t];
    let r = R.next(s) * tot, pick = ok[0];
    for (const t of ok) { r -= WEIGHT[t]; if (r <= 0) { pick = t; break; } }
    budget -= COST[pick];
    const arm = n >= 7 && pick !== 'beamer' && R.next(s) < Math.min(0.5, (n - 6) * 0.08);
    list.push({ et: pick, arm });
  }
  // modificatori
  if (mod === 'horde') list = Array.from({ length: Math.min(80, list.length * 2) }, () => ({ et: 'shambler', arm: false })); // doppio, solo shambler
  else if (mod === 'armoured') {
    const f = list.filter((x) => x.et !== 'beamer');
    list = f.slice(0, Math.max(1, Math.ceil(f.length * 0.6))).map((x) => ({ et: x.et, arm: true })); // meno, ma tutti corazzati
  } else if (mod === 'bloater') {
    const cnt = Math.max(4, Math.round(((4 + n * 2.2 + (players - 1) * 3) * 1.25 * scale(n)) / 2));
    list = Array.from({ length: Math.min(40, cnt) }, () => ({ et: 'bloater', arm: n >= 8 && R.next(s) < 0.25 }));
  } else if (mod === 'snipers') {
    const extra = Math.max(1, opts.turrets == null ? 6 : opts.turrets);
    for (let i = 0; i < extra; i++) list.unshift({ et: 'beamer', arm: false, nest: true }); // un Beamer su ogni postazione T
  }
  if (boss) {
    if (n >= 15) list.unshift({ et: bossType(n + 5), boss: true }); // dall'ondata 15 due boss diversi
    list.unshift({ et: bossType(n), boss: true });
  }
  return list;
}

module.exports = { compose, pickMod, isBossWave, bossType, COST, MODS };
