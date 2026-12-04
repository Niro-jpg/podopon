'use strict';
// Costanti di gioco di TanKoKo (unità: celle e secondi).
const TICK = 30;
const DT = 1 / TICK;

const PU = ['rocket', 'triple', 'pinball', 'laser', 'shield', 'turbo', 'bigmine'];
const PU_WEIGHT = { rocket: 3, triple: 3, pinball: 2, laser: 2, shield: 3, turbo: 2, bigmine: 2 };

// tipi di proiettile
const SHELL = {
  n: { sp: 5.4, r: 0.11, maxB: 1, dmg: 1, blast: 0 },
  rocket: { sp: 9.5, r: 0.15, maxB: 0, dmg: 5, blast: 1.5 },
  pb: { sp: 5.8, r: 0.11, maxB: 4, dmg: 1, blast: 0 },
  e: { sp: 3.6, r: 0.13, maxB: 1, dmg: 1, blast: 0 }, // sputo dello Spitter
  b: { sp: 3.9, r: 0.15, maxB: 1, dmg: 1, blast: 0 }, // colpi dei boss
};

// un solo colpo normale vivo alla volta; dopo lo sparo c e una pausa (unico punto di configurazione, in millisecondi)
const MAX_SHELLS = 1;
const FIRE_COOLDOWN_MS = 1000;
const COOLDOWN_OPTIONS = [500, 1000, 2000, 3000];
const MINE = { arm: 1, fuse: 8, trigger: 1.0, radius: 1.6, bigRadius: 3.2, max: 2 };
const LASER_CHARGE = 0.6;
const TURBO_TIME = 5;

// nemici: velocità in celle/s
const ET = {
  shambler: { speed: 1.35, r: 0.36, touch: true },
  spitter: { speed: 1.15, r: 0.36 },
  bloater: { speed: 1.95, r: 0.42, blast: 1.9 },
  charger: { speed: 1.1, r: 0.38, touch: true, wind: 0.8, dash: 7.5, dashMax: 1.3, stun: 1.2 },
  beamer: { speed: 0, r: 0.4, lock: 1.0 },
  boss1: { speed: 0.9, r: 0.95, touch: true, boss: true, hp: 28 },
  boss2: { speed: 0.75, r: 0.8, boss: true, hp: 26 },
  boss3: { speed: 0.65, r: 0.8, boss: true, hp: 26 },
};

// ondate: rianimazione fra compagni, punteggio, combo, modificatori, boss
const REVIVE = { time: 3.0, radius: 1.4, decay: 0.5, multi: 0.6, inv: 2.0 };
const COMBO = { max: 8, time: 4, marks: [3, 5, 8] };
const SCORE = { shambler: 10, spitter: 20, bloater: 20, charger: 30, beamer: 30, armMul: 1.5, boss: 500, clear: 50 };
const RISE_TIME = 1.2; // Beamer che emerge da una postazione T
const BOSS_INTRO = 3.0, BOSS_TRANS = 1.2, BOSS_PUSH = { r: 5.5, dist: 2.4 }, BOSS_BLAST = 7;
const BOSS_NAMES = {
  boss1: { en: 'Grumbold the Gravedigger', it: 'Grumbold il Becchino' },
  boss2: { en: 'Vexa the Twin Spitter', it: 'Vexa la Gemella Sputafuoco' },
  boss3: { en: 'Warden Ocula', it: 'Custode Ocula' },
};
const MOD_NAMES = {
  horde: { en: 'Horde', it: 'Orda' },
  siege: { en: 'Siege', it: 'Assedio' },
  night: { en: 'Night', it: 'Notte' },
  armoured: { en: 'Armoured column', it: 'Colonna corazzata' },
  bloater: { en: 'Bloater rush', it: 'Assalto dei Bloater' },
  snipers: { en: 'Sniper nest', it: 'Nido di cecchini' },
};

module.exports = { REVIVE, COMBO, SCORE, RISE_TIME, BOSS_INTRO, BOSS_TRANS, BOSS_PUSH, BOSS_BLAST, BOSS_NAMES, MOD_NAMES, TICK, DT, PU, PU_WEIGHT, SHELL, MAX_SHELLS, FIRE_COOLDOWN_MS, COOLDOWN_OPTIONS, MINE, LASER_CHARGE, TURBO_TIME, ET };
