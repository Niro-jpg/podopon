'use strict';
// Stima del tempo (ms) che un client impiega a riprodurre un gruppo di passi del log.
// Il server non fa partire il timer del prossimo giocatore (ne' muovere i bot) prima che l'animazione sia finita.
const CAP_MS = 30000;
const ONE = { power: 1900, space: 2000, event: 2300, shield: 1500, chainCap: 1100, stuck: 1900, free: 1600, skip: 1800, token: 1500, extraRoll: 1500, swap: 2000, choice: 1000 };

function estimateBudget(steps, cfg) {
  cfg = cfg || {};
  const moves = steps.filter((s) => s.k === 'move').length;
  const fast = moves > 8 ? 0.6 : 1;
  let ms = 0;
  for (const s of steps) {
    switch (s.k) {
      case 'roll': ms += s.animate ? 3600 : 1400; break;
      case 'move': ms += (550 + 210 * Math.min(12, Math.abs((s.to | 0) - (s.from | 0)))) * fast; break;
      case 'turn': ms += 650; break;
      case 'draftPick': ms += 900; break;
      case 'draftStart': ms += 300; break;
      case 'runnerChosen': ms += 300; break;
      case 'raceStart': ms += 5800; break;
      case 'finish': ms += 2300; break;
      case 'raceEnd': ms += 7200; break;
      case 'gameEnd': ms += 2500; break;
      default: ms += (ONE[s.k] || 1000) * fast;
    }
  }
  return Math.min(CAP_MS, Math.round(ms));
}
module.exports = { estimateBudget, CAP_MS };
