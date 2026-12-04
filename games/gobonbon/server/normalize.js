'use strict';
// Normalizzazione delle parole per lingua: minuscole, accenti rimossi,
// tranne le lettere che nel gioco sono tessere a sé (ñ in spagnolo, ä ö ü in tedesco).

const KEEP = {
  it: '',
  en: '',
  fr: '',
  es: 'ñ',
  de: 'äöü',
};

const ALPHABET = {
  it: 'abcdefghijklmnopqrstuvwxyz',
  en: 'abcdefghijklmnopqrstuvwxyz',
  fr: 'abcdefghijklmnopqrstuvwxyz',
  es: 'abcdefghijklmnopqrstuvwxyzñ',
  de: 'abcdefghijklmnopqrstuvwxyzäöü',
};

const VALID = {};
for (const [lang, abc] of Object.entries(ALPHABET)) VALID[lang] = new RegExp(`^[${abc}]+$`);

function normalizeWord(lang, word) {
  if (!word) return null;
  let w = String(word).trim().toLowerCase();
  if (lang === 'de') w = w.replace(/ß/g, 'ss');
  if (lang === 'fr') w = w.replace(/œ/g, 'oe').replace(/æ/g, 'ae');
  const keep = KEEP[lang] || '';
  let out = '';
  for (const ch of w) {
    if (keep.includes(ch)) out += ch;
    else out += ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  return VALID[lang] && VALID[lang].test(out) ? out : null;
}

module.exports = { normalizeWord, ALPHABET };
