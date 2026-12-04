'use strict';
// Classifica globale del gioco solo: un file JSON, scritto in modo atomico e con ritardo.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MODES = ['flags', 'shape', 'find', 'mix'];
const KEEP = 100;
const SHOW = 20;

// cartella dei dati scrivibili: PODOPON_DATA_DIR oppure <radice del progetto>/var
function defaultFile() {
  const dir = process.env.PODOPON_DATA_DIR || path.join(__dirname, '..', '..', '..', 'var');
  return path.join(dir, 'geogogo', 'leaderboard.json');
}

// il token del giocatore è un segreto: si salva solo un hash
const keyOf = (token) => crypto.createHash('sha256').update('geogogo:' + String(token)).digest('hex').slice(0, 24);

class Leaderboard {
  constructor(file = defaultFile(), opts = {}) {
    this.file = file;
    this.delay = opts.delay ?? 600;
    this.now = opts.now || Date.now;
    this.timer = null;
    this.dirty = false;
    this.data = { flags: [], shape: [], find: [], mix: [] };
    this.load();
  }

  load() {
    let raw;
    try {
      raw = fs.readFileSync(this.file, 'utf8');
    } catch {
      return; // file assente: si parte da zero
    }
    try {
      const j = JSON.parse(raw);
      for (const m of MODES) {
        if (Array.isArray(j[m])) {
          this.data[m] = j[m].filter((e) => e && typeof e.key === 'string' && Number.isFinite(e.score)).slice(0, KEEP);
          this.sort(m);
        }
      }
    } catch {
      try { fs.writeFileSync(this.file + '.bak', raw); } catch { /* */ }
      this.data = { flags: [], shape: [], find: [], mix: [] };
    }
  }

  sort(mode) {
    this.data[mode].sort((a, b) => b.score - a.score || String(a.date).localeCompare(String(b.date)));
  }

  // salva il risultato (un solo posto per giocatore e modalità: vince il migliore)
  submit(token, mode, entry) {
    if (!MODES.includes(mode)) return null;
    const key = keyOf(token);
    const list = this.data[mode];
    const clean = {
      key,
      name: String(entry.name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) || 'Player',
      avatar: entry.avatar || {},
      score: Math.max(0, Math.floor(entry.score)),
      correct: Math.max(0, Math.floor(entry.correct)),
      avgMs: Math.max(0, Math.floor(entry.avgMs || 0)),
      date: new Date(this.now()).toISOString(),
    };
    const old = list.find((e) => e.key === key);
    let record = false;
    if (!old) {
      list.push(clean);
      record = true;
    } else if (clean.score > old.score) {
      list.splice(list.indexOf(old), 1, clean);
      record = true;
    } else if (old.name !== clean.name) old.name = clean.name;
    this.sort(mode);
    if (list.length > KEEP) list.length = KEEP;
    this.touch();
    return { record, ...this.view(token, mode), score: clean.score };
  }

  // classifica pubblica (senza chiavi) con la riga del chiamante segnata
  view(token, mode) {
    const key = token == null ? null : keyOf(token);
    const list = this.data[mode] || [];
    const idx = key ? list.findIndex((e) => e.key === key) : -1;
    return {
      mode,
      top: list.slice(0, SHOW).map((e) => ({ name: e.name, avatar: e.avatar, score: e.score, correct: e.correct, avgMs: e.avgMs, date: e.date, me: e.key === key })),
      total: list.length,
      rank: idx >= 0 ? idx + 1 : null,
      best: idx >= 0 ? list[idx].score : null,
    };
  }

  // ---- scrittura atomica con ritardo
  touch() {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, this.delay);
    if (this.timer.unref) this.timer.unref();
  }

  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.dirty) return;
    this.dirty = false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      console.error('geogogo: impossibile salvare la classifica:', err.message);
      this.dirty = true;
    }
  }
}

module.exports = { Leaderboard, MODES, KEEP, SHOW, keyOf };
