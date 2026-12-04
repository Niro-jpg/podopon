'use strict';
// Punteggio: funzioni pure, testate a parte.

const BASE = 400;
const SPEED = 600;
const RANK_BONUS = [150, 75, 25];
const TYPE_PENALTY = 25;
const TYPE_PENALTY_MAX = 100;
const CLICK_PENALTY = 100;
const MAX_WRONG_CLICKS = 3;

// frazione di tempo rimasta, tra 0 e 1
function timeFraction(elapsedMs, durationMs) {
  if (!(durationMs > 0)) return 0;
  return Math.max(0, Math.min(1, 1 - elapsedMs / durationMs));
}

// rank: 0 = primo, 1 = secondo, 2 = terzo, oltre = nessun bonus
function correctPoints(fraction, rank) {
  const f = Math.max(0, Math.min(1, fraction));
  return Math.round(BASE + SPEED * f) + (RANK_BONUS[rank] || 0);
}

// penalità per una risposta scritta sbagliata, dato quanto si è già perso su questa domanda (negativo o 0)
function typedPenalty(alreadyLost) {
  return Math.max(0, Math.min(TYPE_PENALTY, TYPE_PENALTY_MAX - alreadyLost));
}

// applica un delta senza scendere sotto zero; restituisce { score, applied }
function applyDelta(score, delta) {
  const next = Math.max(0, score + delta);
  return { score: next, applied: next - score };
}

module.exports = { BASE, SPEED, RANK_BONUS, TYPE_PENALTY, TYPE_PENALTY_MAX, CLICK_PENALTY, MAX_WRONG_CLICKS, timeFraction, correctPoints, typedPenalty, applyDelta };
