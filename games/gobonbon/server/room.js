'use strict';
const crypto = require('crypto');
const { getWordList, LANGS } = require('./dictionary');
const { generateBoard, solve, wordPoints, timeBonus, bestPath, validPath, shuffled, findPath } = require('./board');
const { normalizeWord } = require('./normalize');

const COUNTDOWN_MS = 3000;
const GRACE_MS = 400; // tolleranza per la latenza di rete
const MAX_PLAYERS = 12;

// classic    tempo fisso, vince chi fa più punti
// survival   timer personale, ogni parola aggiunge secondi
// conquest   ogni parola è di chi la trova per primo
// race       vince il primo che arriva ai punti obiettivo
// gold       le parole che passano sulle tessere d'oro valgono di più
// quake      ogni tot secondi le lettere si rimescolano
// items      ogni tanto compaiono dolcetti sulle lettere: usali in una parola per attivarli
const MODES = ['classic', 'survival', 'conquest', 'race', 'gold', 'quake', 'items'];

// Oggetti della modalità "items": pochi, visibili a tutti, li prende il primo che ci passa
// con una parola di almeno ITEM_MIN_LEN lettere.
const ITEMS = { candy: 3, lollipop: 2, ice: 2, choc: 2, magnet: 2, tornado: 2, ball: 2 };
// Un oggetto alla volta: se nessuno lo prende entro 10 s sparisce e ne compare subito un altro;
// se qualcuno lo prende, il prossimo arriva dopo qualche secondo.
const ITEM_MIN_LEN = 5;
const ITEM_LIFE_MS = 10000;
const ITEM_FIRST_MS = 6000;
const ITEM_RESPAWN_MS = 1200;
const ITEM_AFTER_COLLECT_MS = 8000;
const CANDY_POINTS = 5;
const DOUBLE_MS = 15000;
const FREEZE_MS = 6000;
const THAW_MS = 700; // ogni tocco sul ghiaccio accorcia il congelamento
const CHOC_MS = 8000;
const STEAL_POINTS = 5;
const SPIN_MS = 10000;

function pickItemType() {
  const total = Object.values(ITEMS).reduce((a, b) => a + b, 0);
  let x = Math.random() * total;
  for (const [type, w] of Object.entries(ITEMS)) {
    x -= w;
    if (x <= 0) return type;
  }
  return 'candy';
}

const OPTIONS = {
  lang: LANGS,
  mode: MODES,
  size: [4, 5],
  duration: [60, 90, 120, 180, 300],
  startTime: [30, 45, 60, 90],
  minLen: [3, 4],
  uniqueOnly: [false, true],
  target: [20, 30, 50, 80],
  quakeEvery: [20, 30, 45],
};

const DEFAULT_SETTINGS = {
  lang: 'en', mode: 'classic', size: 4, duration: 120, startTime: 45, minLen: 3, uniqueOnly: false,
  target: 30, quakeEvery: 30,
};

const PREV_BOARD_GRACE_MS = 1500; // dopo un terremoto le parole della griglia precedente valgono ancora per poco

function newId() {
  return crypto.randomBytes(6).toString('base64url');
}

function pickGold(n, count) {
  const idx = [...Array(n).keys()];
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, count).sort((a, b) => a - b);
}

function cleanName(name) {
  const s = String(name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  return s || 'Giocatore';
}

function cleanAvatar(a) {
  const out = {};
  for (const k of ['color', 'eyes', 'mouth', 'acc']) {
    const v = Math.floor(Number(a && a[k]));
    out[k] = Number.isFinite(v) && v >= 0 && v < 64 ? v : 0;
  }
  return out;
}

class Room {
  constructor(code, onEmpty) {
    this.code = code;
    this.onEmpty = onEmpty;
    this.players = new Map(); // id -> player
    this.hostId = null;
    this.phase = 'lobby'; // lobby | countdown | playing | results
    this.settings = { ...DEFAULT_SETTINGS };
    this.game = null;
    this.results = null;
    this.round = 0;
    this.timer = null;
    this.createdAt = Date.now();
  }

  // ------------------------------------------------------------ giocatori
  addPlayer(token, profile, send) {
    if (this.players.size >= MAX_PLAYERS) return null;
    const p = {
      id: newId(),
      token,
      name: cleanName(profile && profile.name),
      avatar: cleanAvatar(profile && profile.avatar),
      send,
      connected: true,
      lastSeen: Date.now(),
      inGame: false,
      words: new Map(),
      score: 0,
      alive: false,
      deadline: 0,
      survivedMs: 0,
      bucket: { t: Date.now(), n: 0 },
    };
    this.players.set(p.id, p);
    if (!this.hostId) this.hostId = p.id;
    this.broadcast();
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (this.hostId === id) this.pickNewHost();
    if (this.players.size === 0) {
      this.stopTimer();
      this.onEmpty(this);
      return;
    }
    if (this.game && (this.phase === 'playing' || this.phase === 'countdown')) this.checkEnd();
    this.broadcast();
  }

  pickNewHost() {
    const list = [...this.players.values()];
    const next = list.find((p) => p.connected) || list[0];
    this.hostId = next ? next.id : null;
  }

  setConnected(p, connected, send) {
    p.connected = connected;
    p.lastSeen = Date.now();
    if (send) p.send = send;
    if (!connected) p.send = () => {};
    this.broadcast();
  }

  updateProfile(p, profile) {
    if (profile.name !== undefined) p.name = cleanName(profile.name);
    if (profile.avatar !== undefined) p.avatar = cleanAvatar(profile.avatar);
    this.broadcast();
  }

  // pulizia periodica: giocatori disconnessi da troppo tempo, host assente
  sweep(now) {
    for (const p of [...this.players.values()]) {
      if (p.connected) continue;
      const away = now - p.lastSeen;
      const inMatch = p.inGame && (this.phase === 'playing' || this.phase === 'countdown');
      if (away > (inMatch ? 10 * 60e3 : 3 * 60e3)) this.removePlayer(p.id);
    }
    const host = this.players.get(this.hostId);
    if (host && !host.connected && now - host.lastSeen > 60e3) {
      const other = [...this.players.values()].find((p) => p.connected);
      if (other) {
        this.hostId = other.id;
        this.broadcast();
      }
    }
  }

  // ------------------------------------------------------------ impostazioni
  updateSettings(patch) {
    if (this.phase !== 'lobby' && this.phase !== 'results') return;
    for (const [k, v] of Object.entries(patch || {})) {
      if (OPTIONS[k] && OPTIONS[k].includes(v)) this.settings[k] = v;
    }
    this.broadcast();
  }

  // ------------------------------------------------------------ partita
  start() {
    if (this.phase === 'countdown' || this.phase === 'playing') return;
    const s = { ...this.settings };
    const wl = getWordList(s.lang);
    const board = generateBoard(wl, s.lang, s.size, s.minLen);
    const now = Date.now();
    const startsAt = now + COUNTDOWN_MS;
    this.round++;
    this.results = null;
    this.game = {
      settings: s,
      cells: board.cells,
      size: s.size,
      allWords: board.words, // parole valide sulla griglia attuale
      everWords: new Set(board.words), // tutte le griglie della partita (terremoto)
      prevWords: null,
      prevUntil: 0,
      version: 1,
      startsAt,
      endsAt: s.mode === 'survival' ? 0 : startsAt + s.duration * 1000,
      nextQuakeAt: s.mode === 'quake' ? startsAt + s.quakeEvery * 1000 : 0,
      gold: s.mode === 'gold' ? pickGold(board.cells.length, s.size >= 5 ? 4 : 3) : [],
      claims: new Map(), // conquista: parola -> id giocatore
      items: [], // { id, cell, type, expiresAt }
      itemSeq: 0,
      nextItemAt: s.mode === 'items' ? startsAt + ITEM_FIRST_MS : 0,
      itemCells: null,
    };
    this.game.goldSet = new Set(this.game.gold);
    if (s.mode === 'items') {
      // gli oggetti compaiono solo su lettere che fanno parte di almeno una parola da 5+ lettere
      const cells = new Set();
      for (const w of board.words) {
        if (w.length < ITEM_MIN_LEN) continue;
        const p = findPath(board.cells, s.size, w);
        if (p) p.forEach((i) => cells.add(i));
      }
      this.game.itemCells = cells.size ? [...cells] : [...board.cells.keys()];
    }
    for (const p of this.players.values()) {
      p.inGame = p.connected;
      p.words = new Map();
      p.score = 0;
      p.extra = 0; // punti da oggetti (caramelle, furti)
      p.doubleUntil = 0;
      p.frozenUntil = 0;
      p.chocUntil = 0;
      p.chocCells = [];
      p.spinUntil = 0;
      p.spinAngle = 0;
      p.thawBucket = { t: 0, n: 0 };
      p.alive = true;
      p.deadline = s.mode === 'survival' ? this.game.startsAt + s.startTime * 1000 : 0;
      p.survivedMs = 0;
    }
    this.phase = 'countdown';
    this.broadcast();
    this.stopTimer();
    this.timer = setInterval(() => this.tick(), 200);
  }

  tick() {
    const now = Date.now();
    if (!this.game) return this.stopTimer();
    if (this.phase === 'countdown' && now >= this.game.startsAt) {
      this.phase = 'playing';
      this.broadcast();
    }
    if (this.phase !== 'playing') return;
    if (this.game.settings.mode === 'survival') {
      let changed = false;
      for (const p of this.players.values()) {
        if (p.inGame && p.alive && now >= p.deadline + GRACE_MS) {
          p.alive = false;
          p.survivedMs = p.deadline - this.game.startsAt;
          changed = true;
        }
      }
      if (changed) {
        if (!this.checkEnd()) this.broadcast();
      }
    } else if (now >= this.game.endsAt + GRACE_MS) {
      this.finish();
    } else {
      if (this.game.nextQuakeAt && now >= this.game.nextQuakeAt) this.quake();
      if (this.game.settings.mode === 'items') this.tickItems(now);
    }
  }

  // Oggetti: uno alla volta. Scaduto -> ne compare subito un altro; preso -> pausa e poi un altro.
  tickItems(now) {
    const g = this.game;
    let changed = false;
    const expired = g.items.filter((it) => it.expiresAt <= now);
    if (expired.length) {
      g.items = g.items.filter((it) => it.expiresAt > now);
      g.nextItemAt = now + ITEM_RESPAWN_MS;
      changed = true;
      for (const it of expired) this.sendAll({ t: 'fx', type: 'expire', item: it });
    }
    let spawned = null;
    if (!g.items.length && now >= g.nextItemAt && now < g.endsAt - 5000) {
      const last = g.lastItemCell;
      const pool = (g.itemCells || [...g.cells.keys()]).filter((i) => i !== last);
      const free = pool.length ? pool : [...g.cells.keys()];
      const cell = free[Math.floor(Math.random() * free.length)];
      spawned = { id: ++g.itemSeq, cell, type: pickItemType(), expiresAt: now + ITEM_LIFE_MS };
      g.items.push(spawned);
      g.lastItemCell = cell;
      g.nextItemAt = Infinity; // il prossimo si decide quando questo scade o viene preso
      changed = true;
    }
    if (changed) this.broadcast();
    if (spawned) this.sendAll({ t: 'fx', type: 'spawn', item: spawned });
  }

  sendAll(msg) {
    for (const o of this.players.values()) if (o.connected) o.send(msg);
  }

  // il giocatore congelato tocca il ghiaccio per liberarsi prima
  thaw(p) {
    const now = Date.now();
    if (this.phase !== 'playing' || !(p.frozenUntil > now)) return;
    if (now - p.thawBucket.t > 1000) p.thawBucket = { t: now, n: 0 };
    if (++p.thawBucket.n > 12) return;
    p.frozenUntil -= THAW_MS;
    if (p.frozenUntil <= now) {
      p.frozenUntil = 0;
      this.broadcast();
    }
  }

  applyItem(p, item, now) {
    const { type } = item;
    const others = [...this.players.values()].filter((o) => o.inGame && o.id !== p.id);
    const fx = { t: 'fx', type, by: p.id, name: p.name, cell: item.cell };
    switch (type) {
      case 'candy':
        p.extra += CANDY_POINTS;
        p.score += CANDY_POINTS;
        fx.amount = CANDY_POINTS;
        break;
      case 'lollipop':
        p.doubleUntil = now + DOUBLE_MS;
        break;
      case 'ice':
        for (const o of others) o.frozenUntil = now + FREEZE_MS;
        break;
      case 'choc': {
        const n = this.game.cells.length;
        for (const o of others) {
          o.chocUntil = now + CHOC_MS;
          o.chocCells = pickGold(n, Math.round(n * 0.38));
        }
        break;
      }
      case 'magnet': {
        // ruba al primo in classifica (se il primo sei tu, al secondo)
        const victim = others.sort((a, b) => b.score - a.score)[0];
        if (victim) {
          const amt = Math.min(STEAL_POINTS, Math.max(0, victim.score));
          victim.score -= amt;
          victim.extra -= amt;
          p.score += amt;
          p.extra += amt;
          fx.target = victim.id;
          fx.targetName = victim.name;
          fx.amount = amt;
        }
        break;
      }
      case 'tornado':
        for (const o of others) {
          o.spinUntil = now + SPIN_MS;
          o.spinAngle = [90, 180, 270][Math.floor(Math.random() * 3)];
        }
        break;
      case 'ball': {
        // sfera magica: mostra a chi la prende il percorso di una parola lunga che non ha ancora trovato
        const g = this.game;
        const todo = [...g.allWords].filter((w) => !p.words.has(w)).sort((a, b) => b.length - a.length);
        const pick = todo.find((w) => w.length >= 6 && w.length <= 8) || todo[0];
        if (pick) p.send({ t: 'hint', w: pick, path: findPath(g.cells, g.size, pick) });
        break;
      }
      default:
        return;
    }
    this.sendAll(fx);
  }

  // Terremoto: le stesse lettere finiscono in posizioni nuove (si sceglie il rimescolamento più ricco)
  quake() {
    const g = this.game;
    const s = g.settings;
    const wl = getWordList(s.lang);
    let best = null;
    for (let i = 0; i < 5; i++) {
      const cells = shuffled(g.cells);
      const words = solve(wl, cells, g.size, s.minLen);
      if (!best || words.size > best.words.size) best = { cells, words };
    }
    g.prevWords = g.allWords;
    g.prevUntil = Date.now() + PREV_BOARD_GRACE_MS;
    g.cells = best.cells;
    g.allWords = best.words;
    for (const w of best.words) g.everWords.add(w);
    g.version++;
    g.nextQuakeAt += s.quakeEvery * 1000;
    // niente terremoti negli ultimi secondi
    if (g.nextQuakeAt > g.endsAt - 5000) g.nextQuakeAt = 0;
    this.broadcast();
  }

  checkEnd() {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return false;
    const inGame = [...this.players.values()].filter((p) => p.inGame);
    if (inGame.length === 0) {
      this.finish();
      return true;
    }
    if (this.game.settings.mode === 'survival' && !inGame.some((p) => p.alive)) {
      this.finish();
      return true;
    }
    return false;
  }

  submitWord(p, raw, clientPath) {
    const g = this.game;
    const reply = (r) => p.send({ t: 'word', ...r });
    if (this.phase !== 'playing' || !g || !p.inGame) return reply({ ok: false, reason: 'notPlaying' });
    // limite: max 12 parole/secondo
    const now = Date.now();
    if (now - p.bucket.t > 1000) p.bucket = { t: now, n: 0 };
    if (++p.bucket.n > 12) return;

    const word = normalizeWord(g.settings.lang, raw);
    if (!word) return reply({ ok: false, reason: 'invalid', w: String(raw || '').slice(0, 30) });
    const s = g.settings;
    if (s.mode === 'survival') {
      if (!p.alive || now > p.deadline + GRACE_MS) return reply({ ok: false, reason: 'timeUp', w: word });
    } else if (now > g.endsAt + GRACE_MS) {
      return reply({ ok: false, reason: 'timeUp', w: word });
    }
    if (p.frozenUntil > now) return reply({ ok: false, reason: 'frozen', w: word });
    if (word.length < s.minLen) return reply({ ok: false, reason: 'short', w: word });
    if (p.words.has(word)) return reply({ ok: false, reason: 'dup', w: word });
    const onCurrent = g.allWords.has(word);
    const onBoard = onCurrent || (g.prevWords && now <= g.prevUntil && g.prevWords.has(word));
    if (!onBoard) return reply({ ok: false, reason: 'invalid', w: word });
    if (s.mode === 'conquest') {
      const owner = g.claims.get(word);
      if (owner && owner !== p.id) {
        const o = this.players.get(owner);
        return reply({ ok: false, reason: 'taken', w: word, by: o ? o.name : '?' });
      }
    }

    // percorso: quello tracciato dal giocatore se valido, altrimenti il più vantaggioso
    let path = null;
    if (onCurrent && (s.mode === 'gold' || s.mode === 'items')) {
      const special = s.mode === 'gold' ? g.goldSet : new Set(g.items.map((it) => it.cell));
      path = validPath(g.cells, g.size, word, clientPath) ? clientPath : bestPath(g.cells, g.size, word, special);
    }

    let pts = wordPoints(word.length);
    let mult = 1;
    if (s.mode === 'gold' && path) {
      // x2 con una tessera d'oro, x3 con due, x4 con tre...
      mult = 1 + path.filter((i) => g.goldSet.has(i)).length;
    }
    if (p.doubleUntil > now) mult *= 2;
    pts *= mult;
    p.words.set(word, pts);
    p.score += pts;
    if (s.mode === 'conquest') g.claims.set(word, p.id);
    let bonus = 0;
    if (s.mode === 'survival') {
      bonus = timeBonus(word.length);
      p.deadline += bonus * 1000;
    }
    let collected = [];
    let itemMiss = false;
    if (s.mode === 'items' && path) {
      const onPath = new Set(path);
      const crossed = g.items.filter((it) => onPath.has(it.cell));
      if (crossed.length && word.length >= ITEM_MIN_LEN) {
        collected = crossed;
        g.items = g.items.filter((it) => !onPath.has(it.cell));
        g.nextItemAt = now + ITEM_AFTER_COLLECT_MS;
      } else if (crossed.length) {
        itemMiss = true; // parola troppo corta per prendere l'oggetto
      }
    }
    reply({
      ok: true, w: word, pts, mult, bonus, deadline: p.deadline,
      items: collected.map((it) => it.type), itemMiss,
    });
    for (const it of collected) this.applyItem(p, it, now);
    if (s.mode === 'race' && p.score >= s.target) {
      this.finish();
      return;
    }
    this.broadcast();
  }

  finish() {
    if (!this.game) return;
    this.stopTimer();
    const g = this.game;
    const s = g.settings;
    const now = Date.now();
    const participants = [...this.players.values()].filter((p) => p.inGame);

    // chi ha trovato cosa
    const foundBy = new Map();
    for (const p of participants) {
      for (const w of p.words.keys()) foundBy.set(w, (foundBy.get(w) || 0) + 1);
    }
    const ranking = participants.map((p) => {
      if (s.mode === 'survival' && p.alive) {
        p.survivedMs = Math.min(now, p.deadline) - g.startsAt;
        p.alive = false;
      }
      const words = [...p.words.entries()].map(([w, pts]) => {
        const shared = s.mode === 'classic' && s.uniqueOnly && participants.length > 1 && foundBy.get(w) > 1;
        return { w, pts: shared ? 0 : pts, shared };
      });
      words.sort((a, b) => b.w.length - a.w.length || a.w.localeCompare(b.w));
      p.score = words.reduce((sum, x) => sum + x.pts, 0) + (p.extra || 0);
      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        score: p.score,
        words,
        longest: words.length ? words[0].w : '',
        survivedMs: Math.max(0, p.survivedMs),
      };
    });
    ranking.sort((a, b) => (s.mode === 'survival'
      ? b.survivedMs - a.survivedMs || b.score - a.score
      : b.score - a.score || b.words.length - a.words.length));

    const allWords = [...g.everWords].sort((a, b) => b.length - a.length || a.localeCompare(b));
    this.results = {
      round: this.round,
      mode: s.mode,
      lang: s.lang,
      target: s.target,
      ranking,
      allWords,
      found: [...foundBy.keys()],
    };
    this.phase = 'results';
    this.broadcast();
  }

  endNow() {
    if (this.phase === 'playing' || this.phase === 'countdown') this.finish();
  }

  toLobby() {
    if (this.phase === 'countdown' || this.phase === 'playing') this.stopTimer();
    this.phase = 'lobby';
    this.game = null;
    for (const p of this.players.values()) {
      p.inGame = false;
      p.alive = false;
    }
    this.broadcast();
  }

  stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  // ------------------------------------------------------------ stato verso i client
  snapshot(forPlayer) {
    const g = this.game;
    const showBoard = g && (this.phase === 'playing' || this.phase === 'results');
    return {
      t: 'room',
      code: this.code,
      phase: this.phase,
      you: forPlayer.id,
      hostId: this.hostId,
      settings: this.settings,
      round: this.round,
      now: Date.now(),
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        connected: p.connected,
        inGame: p.inGame,
        score: p.score,
        count: p.words.size,
        alive: p.alive,
        deadline: p.deadline,
        survivedMs: p.survivedMs,
        doubleUntil: p.doubleUntil || 0,
        frozenUntil: p.frozenUntil || 0,
        chocUntil: p.chocUntil || 0,
        chocCells: p.chocCells || [],
        spinUntil: p.spinUntil || 0,
        spinAngle: p.spinAngle || 0,
      })),
      game: g ? {
        mode: g.settings.mode,
        lang: g.settings.lang,
        minLen: g.settings.minLen,
        target: g.settings.target,
        size: g.size,
        cells: showBoard ? g.cells : null,
        gold: showBoard ? g.gold : [],
        version: g.version,
        startsAt: g.startsAt,
        endsAt: g.endsAt,
        nextQuakeAt: g.nextQuakeAt,
        total: g.allWords.size,
        claims: g.settings.mode === 'conquest' ? [...g.claims.entries()] : null,
        items: showBoard && this.phase === 'playing' ? g.items : [],
      } : null,
      myWords: forPlayer.inGame ? [...forPlayer.words.entries()] : [],
      results: this.phase === 'results' ? this.results : null,
    };
  }

  broadcast() {
    for (const p of this.players.values()) {
      if (p.connected) p.send(this.snapshot(p));
    }
  }
}

module.exports = { Room, DEFAULT_SETTINGS, OPTIONS, ITEM_MIN_LEN, cleanName, cleanAvatar };
