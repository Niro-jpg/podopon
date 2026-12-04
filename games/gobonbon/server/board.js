'use strict';
// Generazione griglie e risolutore (trova tutte le parole valide sulla griglia).

// Frequenze delle lettere (circa %) per lingua, leggermente ritoccate per il gioco.
// La "q" diventa sempre la tessera "qu".
const FREQ = {
  it: { a: 11.7, b: 0.9, c: 4.5, d: 3.7, e: 11.8, f: 1.0, g: 1.6, h: 0.8, i: 11.3, l: 6.5, m: 2.5, n: 6.9, o: 9.8, p: 3.0, q: 0.4, r: 6.4, s: 5.0, t: 5.6, u: 3.0, v: 2.1, z: 0.6 },
  en: { a: 8.2, b: 1.5, c: 2.8, d: 4.3, e: 12.0, f: 2.2, g: 2.0, h: 3.5, i: 7.0, j: 0.15, k: 0.8, l: 4.0, m: 2.4, n: 6.8, o: 7.5, p: 1.9, q: 0.15, r: 6.0, s: 7.0, t: 7.0, u: 2.8, v: 1.0, w: 2.0, x: 0.15, y: 1.8, z: 0.1 },
  es: { a: 12.5, b: 1.4, c: 4.7, d: 5.9, e: 13.0, f: 0.7, g: 1.0, h: 0.7, i: 6.3, j: 0.45, l: 5.0, m: 3.2, n: 6.7, ñ: 0.35, o: 8.7, p: 2.5, q: 0.6, r: 6.9, s: 8.0, t: 4.6, u: 3.9, v: 0.9, x: 0.2, y: 0.9, z: 0.5 },
  fr: { a: 7.6, b: 0.9, c: 3.3, d: 3.7, e: 13.0, f: 1.1, g: 0.9, h: 0.7, i: 7.5, j: 0.5, l: 5.5, m: 3.0, n: 7.1, o: 5.8, p: 3.0, q: 0.8, r: 6.6, s: 7.9, t: 7.2, u: 6.0, v: 1.8, x: 0.4, y: 0.3, z: 0.2 },
  de: { a: 6.5, b: 1.9, c: 2.7, d: 5.1, e: 15.0, f: 1.7, g: 3.0, h: 4.6, i: 7.6, j: 0.3, k: 1.4, l: 3.4, m: 2.5, n: 9.8, o: 2.6, p: 0.8, r: 7.0, s: 7.3, t: 6.2, u: 4.2, v: 0.8, w: 1.9, z: 1.1, ä: 0.6, ö: 0.3, ü: 0.7 },
};

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'ä', 'ö', 'ü']);
const VOWEL_RATIO = {
  it: [0.375, 0.5], es: [0.375, 0.5],
  en: [0.31, 0.45], fr: [0.31, 0.47], de: [0.31, 0.45],
};

const adjCache = new Map();
function neighbors(size) {
  let adj = adjCache.get(size);
  if (adj) return adj;
  adj = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const list = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < size && cc >= 0 && cc < size) list.push(rr * size + cc);
        }
      }
      adj.push(list);
    }
  }
  adjCache.set(size, adj);
  return adj;
}

function randomCells(lang, size) {
  const freq = FREQ[lang];
  const letters = Object.keys(freq);
  const n = size * size;
  const [vMin, vMax] = VOWEL_RATIO[lang];
  const minV = Math.round(n * vMin), maxV = Math.round(n * vMax);
  for (let attempt = 0; attempt < 200; attempt++) {
    const counts = {};
    const cells = [];
    let vowels = 0;
    while (cells.length < n) {
      let total = 0;
      const avail = [];
      for (const l of letters) {
        const isV = VOWELS.has(l);
        const max = freq[l] < 1.5 ? 1 : isV ? (size >= 5 ? 4 : 3) : (size >= 5 ? 3 : 2);
        if ((counts[l] || 0) >= max) continue;
        if (isV && vowels >= maxV) continue;
        avail.push(l);
        total += freq[l];
      }
      let x = Math.random() * total;
      let pick = avail[avail.length - 1];
      for (const l of avail) {
        x -= freq[l];
        if (x <= 0) { pick = l; break; }
      }
      counts[pick] = (counts[pick] || 0) + 1;
      if (VOWELS.has(pick)) vowels++;
      cells.push(pick === 'q' ? 'qu' : pick);
    }
    if (vowels >= minV && vowels <= maxV) return cells;
  }
  throw new Error('impossibile generare la griglia');
}

// Tutte le parole (>= minLen lettere) formabili sulla griglia.
function solve(wl, cells, size, minLen) {
  const adj = neighbors(size);
  const cellBytes = cells.map((c) => Buffer.from(c, 'latin1'));
  const q = Buffer.alloc(cells.length * 2 + 4);
  const visited = new Uint8Array(cells.length);
  const found = new Set();

  function dfs(idx, qlen, lo, hi) {
    const cb = cellBytes[idx];
    for (let k = 0; k < cb.length; k++) q[qlen + k] = cb[k];
    qlen += cb.length;
    const start = wl.lowerBound(q, qlen, lo, hi);
    if (start >= hi || !wl.startsWith(start, q, qlen)) return;
    const end = wl.prefixEnd(q, qlen, start, hi);
    const exact = wl.cmp(start, q, qlen) === 0;
    if (exact && qlen >= minLen) found.add(q.toString('latin1', 0, qlen));
    if (exact && end - start === 1) return;
    visited[idx] = 1;
    for (const nb of adj[idx]) if (!visited[nb]) dfs(nb, qlen, start, end);
    visited[idx] = 0;
  }

  for (let i = 0; i < cells.length; i++) dfs(i, 0, 0, wl.count);
  return found;
}

// Genera diverse griglie e ne sceglie una ricca di parole (ma non sempre la migliore).
function generateBoard(wl, lang, size, minLen, candidates = 24) {
  const options = [];
  for (let i = 0; i < candidates; i++) {
    const cells = randomCells(lang, size);
    const words = solve(wl, cells, size, minLen);
    options.push({ cells, words });
  }
  options.sort((a, b) => b.words.size - a.words.size);
  const top = options.slice(0, Math.max(1, Math.ceil(candidates / 4)));
  return top[Math.floor(Math.random() * top.length)];
}

// Ricerca di un percorso per una parola digitata (usata anche lato client, qui per i test).
function findPath(cells, size, word) {
  const adj = neighbors(size);
  const used = new Uint8Array(cells.length);
  const path = [];
  function go(idx, pos) {
    const c = cells[idx];
    if (!word.startsWith(c, pos)) return false;
    used[idx] = 1;
    path.push(idx);
    const np = pos + c.length;
    if (np === word.length) return true;
    for (const nb of adj[idx]) if (!used[nb] && go(nb, np)) return true;
    used[idx] = 0;
    path.pop();
    return false;
  }
  for (let i = 0; i < cells.length; i++) if (go(i, 0)) return path;
  return null;
}

// Percorso della parola che passa sul maggior numero di tessere "speciali" (oro, oggetti).
// null se la parola non è formabile.
function bestPath(cells, size, word, special) {
  const adj = neighbors(size);
  const used = new Uint8Array(cells.length);
  const path = [];
  let best = null;
  let bestK = -1;
  function go(idx, pos, count) {
    const c = cells[idx];
    if (!word.startsWith(c, pos)) return;
    const k = count + (special && special.has(idx) ? 1 : 0);
    path.push(idx);
    const np = pos + c.length;
    if (np === word.length) {
      if (k > bestK) {
        bestK = k;
        best = path.slice();
      }
    } else {
      used[idx] = 1;
      for (const nb of adj[idx]) if (!used[nb]) go(nb, np, k);
      used[idx] = 0;
    }
    path.pop();
  }
  for (let i = 0; i < cells.length; i++) go(i, 0, 0);
  return best;
}

// Il percorso inviato dal client è valido per questa parola? (tessere adiacenti, non ripetute)
function validPath(cells, size, word, path) {
  if (!Array.isArray(path) || !path.length || path.length > cells.length) return false;
  const seen = new Set();
  let s = '';
  for (let k = 0; k < path.length; k++) {
    const i = path[k];
    if (!Number.isInteger(i) || i < 0 || i >= cells.length || seen.has(i)) return false;
    if (k > 0) {
      const a = path[k - 1];
      if (Math.abs(Math.floor(a / size) - Math.floor(i / size)) > 1 || Math.abs((a % size) - (i % size)) > 1) return false;
    }
    seen.add(i);
    s += cells[i];
  }
  return s === word;
}

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function wordPoints(len) {
  if (len <= 4) return 1;
  if (len === 5) return 2;
  if (len === 6) return 3;
  if (len === 7) return 5;
  return 11;
}

// Secondi bonus in modalità Sopravvivenza
function timeBonus(len) {
  if (len <= 3) return 2;
  if (len === 4) return 4;
  if (len === 5) return 6;
  if (len === 6) return 9;
  if (len === 7) return 12;
  return 15;
}

module.exports = {
  FREQ, generateBoard, solve, findPath, neighbors, wordPoints, timeBonus, randomCells, bestPath, validPath, shuffled,
};
