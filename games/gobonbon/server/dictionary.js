'use strict';
// Liste di parole compatte: un unico Buffer (latin1) con le parole ordinate separate da '\n'
// e un indice di offset. Ricerca binaria per parole e prefissi, ~1 byte per lettera in memoria.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const LANGS = ['it', 'en', 'es', 'fr', 'de'];
const DATA_DIR = path.join(__dirname, '..', 'data', 'words');

class WordList {
  constructor(data) {
    this.buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'latin1');
    const buf = this.buf;
    let n = 1;
    for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
    this.count = n;
    // la parola i occupa [off[i], off[i+1]-1)
    this.off = new Uint32Array(n + 1);
    let k = 1;
    for (let i = 0; i < buf.length; i++) if (buf[i] === 10) this.off[k++] = i + 1;
    this.off[n] = buf.length + 1;
  }

  cmp(i, q, qlen = q.length) {
    const s = this.off[i];
    const len = this.off[i + 1] - 1 - s;
    const m = len < qlen ? len : qlen;
    const buf = this.buf;
    for (let j = 0; j < m; j++) {
      const d = buf[s + j] - q[j];
      if (d) return d;
    }
    return len - qlen;
  }

  startsWith(i, q, qlen = q.length) {
    const s = this.off[i];
    if (this.off[i + 1] - 1 - s < qlen) return false;
    const buf = this.buf;
    for (let j = 0; j < qlen; j++) if (buf[s + j] !== q[j]) return false;
    return true;
  }

  lowerBound(q, qlen = q.length, lo = 0, hi = this.count) {
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.cmp(mid, q, qlen) < 0) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  // primo indice in [lo, hi) che NON inizia con q (assumendo che lo sia il lower bound di q)
  prefixEnd(q, qlen, lo, hi) {
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.startsWith(mid, q, qlen)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  has(word) {
    const q = Buffer.from(word, 'latin1');
    const i = this.lowerBound(q);
    return i < this.count && this.cmp(i, q) === 0;
  }

  word(i) {
    return this.buf.toString('latin1', this.off[i], this.off[i + 1] - 1);
  }
}

const cache = new Map();

function getWordList(lang) {
  if (!LANGS.includes(lang)) throw new Error('lingua non supportata: ' + lang);
  let wl = cache.get(lang);
  if (!wl) {
    const t0 = Date.now();
    // file latin1 (vedi tools/build-dictionaries.js)
    wl = new WordList(zlib.gunzipSync(fs.readFileSync(path.join(DATA_DIR, `${lang}.txt.gz`))));
    cache.set(lang, wl);
    console.log(`[dizionario] ${lang}: ${wl.count} parole caricate in ${Date.now() - t0} ms`);
  }
  return wl;
}

module.exports = { WordList, getWordList, LANGS };
