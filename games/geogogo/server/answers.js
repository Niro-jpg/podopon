'use strict';
// Normalizzazione e confronto delle risposte: funzioni pure, senza stato.

// minuscole, senza accenni, punteggiatura e articoli iniziali; "st" diventa "saint", "&" diventa "and"
function normalizeAnswer(s) {
  let w = String(s == null ? '' : s).toLowerCase();
  w = w.normalize('NFD').replace(/[̀-ͯ]/g, '');
  w = w.replace(/&/g, ' and ').replace(/['’`´]/g, '');
  w = w.replace(/[^a-z0-9]+/g, ' ').trim();
  w = w.replace(/^(the|il|lo|la|le|l) /, '');
  w = w.replace(/\bst\b/g, 'saint');
  return w.replace(/\s+/g, ' ').trim();
}

// la risposta è giusta se, normalizzata, sta nell'elenco dei nomi accettati del paese
// (si confronta senza spazi: "cote d ivoire" e "cote divoire" sono la stessa risposta)
const squashed = new WeakMap();
function isCorrect(country, input) {
  const n = normalizeAnswer(input).replace(/ /g, '');
  if (!n || !country) return false;
  let set = squashed.get(country);
  if (!set) {
    set = new Set(country.accept.map((a) => a.replace(/ /g, '')));
    squashed.set(country, set);
  }
  return set.has(n);
}

// suggerimenti per il campo di testo: prima i nomi che iniziano con il testo, poi quelli che lo contengono
function suggest(names, input, max = 6) {
  const q = normalizeAnswer(input);
  if (q.length < 2) return [];
  const starts = [];
  const contains = [];
  for (const name of names) {
    const n = normalizeAnswer(name);
    if (n.startsWith(q) || n.split(' ').some((word) => word.startsWith(q) && word.length > 2 && n.indexOf(q) === n.indexOf(' ' + q) + 1)) starts.push(name);
    else if (n.includes(q)) contains.push(name);
  }
  return starts.concat(contains).slice(0, max);
}

module.exports = { normalizeAnswer, isCorrect, suggest };

// ---------------------------------------------------------------- suggerimenti a lettere (come skribbl)
const HINT_MAX_RATIO = 0.3;
const isLetter = (ch) => /\p{L}/u.test(ch);

// piano dei suggerimenti: ordine casuale delle lettere da svelare e istanti (frazione della durata, ultimo <= 85%)
function hintPlan(name, rng = Math.random) {
  const chars = [...name];
  const letters = [];
  chars.forEach((ch, i) => { if (isLetter(ch)) letters.push(i); });
  const max = Math.floor(letters.length * HINT_MAX_RATIO);
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  const order = letters.slice(0, max);
  const times = order.map((_, k) => (max === 1 ? 0.55 : Math.min(0.85, 0.3 + (0.55 * k) / (max - 1))));
  return { order, times };
}

// maschera: lettere nascoste = null, le altre (spazi, trattini, apostrofi, lettere svelate) visibili
function hintMask(name, order, shown) {
  const open = new Set(order.slice(0, shown));
  return [...name].map((ch, i) => (isLetter(ch) && !open.has(i) ? null : ch));
}

module.exports.hintPlan = hintPlan;
module.exports.hintMask = hintMask;
