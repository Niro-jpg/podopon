'use strict';
// Stanza di GeoGoGo: giocatori, impostazioni, domande, punteggio. Il server è l'autorità:
// la risposta non viene mai inviata ai client prima della rivelazione.
const crypto = require('crypto');
const { isCorrect, hintPlan, hintMask } = require('./answers');
const S = require('./scoring');

// GEOGOGO_FAST=1 accorcia le pause: serve solo ai test end-to-end
const FAST = process.env.GEOGOGO_FAST === '1';
const COUNTDOWN_MS = FAST ? 3000 : 3000;
const LEAD_MS = FAST ? 100 : 900; // pausa prima di ogni domanda successiva alla prima (il client mostra "domanda n")
const REVEAL_MS = FAST ? 300 : 3200;
const MAX_PLAYERS = 12;
const MODES = ['flags', 'shape', 'find', 'mix'];
const REGIONS = ['world', 'europe', 'americas', 'africa', 'asia', 'oceania'];

const OPTIONS = {
  mode: MODES,
  lang: ['en', 'it'],
  region: REGIONS,
  questions: [10, 15, 20],
  seconds: [10, 15, 20, 30],
};
const DEFAULT_SETTINGS = { mode: 'flags', lang: 'en', region: 'world', questions: 10, seconds: 20 };

function newId() {
  return crypto.randomBytes(6).toString('base64url');
}
function cleanName(name) {
  const s = String(name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  return s || 'Player';
}
function cleanAvatar(a) {
  const out = {};
  for (const k of ['color', 'eyes', 'mouth', 'acc']) {
    const v = Math.floor(Number(a && a[k]));
    out[k] = Number.isFinite(v) && v >= 0 && v < 64 ? v : 0;
  }
  return out;
}
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function freshQ() {
  return { answered: false, rank: -1, pts: 0, ms: 0, lost: 0, delta: 0, wrongTyped: 0, wrongClicks: 0, locked: false, wrongSeq: 0, cooldownUntil: 0 };
}

class Room {
  // opts: { data, now, rng, autoTimer }: per i test si possono iniettare orologio e casualità
  constructor(code, onEmpty, opts = {}) {
    this.code = code;
    this.onEmpty = onEmpty || (() => {});
    this.data = opts.data;
    this.now = opts.now || Date.now;
    this.rng = opts.rng || Math.random;
    this.autoTimer = opts.autoTimer !== false;
    this.ranked = !!opts.ranked; // partita solo in classifica: impostazioni fisse, nessun bonus ordine
    this.onRanked = opts.onRanked || null;
    this.players = new Map();
    this.hostId = null;
    this.phase = 'lobby'; // lobby | countdown | question | reveal | results
    this.settings = { ...DEFAULT_SETTINGS, ...(opts.settings || {}) };
    this.game = null; // { settings, questions:[{country, mode}], index, q }
    this.results = null;
    this.timer = null;
    this.createdAt = this.now();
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
      lastSeen: this.now(),
      inGame: false,
      score: 0,
      q: freshQ(),
      stat: { correct: 0, ms: 0, wrong: 0 },
      bucket: { t: 0, n: 0 },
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
    this.afterPresenceChange();
    this.broadcast();
  }

  pickNewHost() {
    const list = [...this.players.values()];
    const next = list.find((p) => p.connected) || list[0];
    this.hostId = next ? next.id : null;
  }

  transferHost(id) {
    if (this.players.has(id)) {
      this.hostId = id;
      this.broadcast();
    }
  }

  setConnected(p, connected, send) {
    p.connected = connected;
    p.lastSeen = this.now();
    if (send) p.send = send;
    if (!connected) p.send = () => {};
    if (!connected) this.afterPresenceChange();
    this.broadcast();
    if (connected) this.sendPhasePayload(p);
  }

  updateProfile(p, profile) {
    if (profile.name !== undefined) p.name = cleanName(profile.name);
    if (profile.avatar !== undefined) p.avatar = cleanAvatar(profile.avatar);
    this.broadcast();
  }

  afterPresenceChange() {
    if (this.phase === 'question') this.checkQuestionEnd();
  }

  // pulizia periodica: giocatori assenti da troppo tempo, host assente
  sweep(now) {
    for (const p of [...this.players.values()]) {
      if (p.connected) continue;
      const away = now - p.lastSeen;
      const inMatch = p.inGame && this.phase !== 'lobby' && this.phase !== 'results';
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
    if (this.ranked) return;
    if (this.phase !== 'lobby' && this.phase !== 'results') return;
    for (const [k, v] of Object.entries(patch || {})) {
      if (OPTIONS[k] && OPTIONS[k].includes(v)) this.settings[k] = v;
    }
    this.broadcast();
  }

  // ------------------------------------------------------------ partita
  poolFor(region) {
    return this.data.countries.filter((c) => region === 'world' || c.region === region);
  }

  buildQuestions(s) {
    const pool = shuffle(this.poolFor(s.region), this.rng);
    const total = Math.min(s.questions, pool.length);
    const modes = ['flags', 'shape', 'find'];
    return pool.slice(0, total).map((country) => ({
      country,
      mode: s.mode === 'mix' ? modes[Math.floor(this.rng() * modes.length)] : s.mode,
    }));
  }

  start() {
    if (this.phase !== 'lobby' && this.phase !== 'results') return;
    const s = { ...this.settings };
    this.game = { settings: s, questions: this.buildQuestions(s), index: -1, q: null };
    this.results = null;
    for (const p of this.players.values()) {
      p.inGame = p.connected;
      p.score = 0;
      p.q = freshQ();
      p.stat = { correct: 0, ms: 0, wrong: 0 };
    }
    this.beginQuestion(0, COUNTDOWN_MS);
    this.startTimer();
  }

  startTimer() {
    this.stopTimer();
    if (this.autoTimer) this.timer = setInterval(() => this.tick(this.now()), 100);
  }
  stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  beginQuestion(index, leadMs) {
    const g = this.game;
    const spec = g.questions[index];
    const now = this.now();
    g.index = index;
    g.q = {
      n: index + 1,
      total: g.questions.length,
      mode: spec.mode,
      country: spec.country,
      startsAt: now + leadMs,
      endsAt: now + leadMs + g.settings.seconds * 1000,
      duration: g.settings.seconds * 1000,
      order: [], // id dei giocatori nell'ordine di risposta corretta
      revealEndsAt: 0,
      hint: null,
    };
    if (spec.mode !== 'find') {
      const name = spec.country.names[g.settings.lang];
      g.q.hint = { name, ...hintPlan(name, this.rng), shown: 0 };
    }
    for (const p of this.players.values()) p.q = freshQ();
    this.phase = leadMs >= COUNTDOWN_MS ? 'countdown' : 'question';
    this.broadcast();
    for (const p of this.players.values()) this.sendPhasePayload(p);
  }

  // messaggio con il contenuto della domanda: niente codice, nome o nome del file della bandiera
  questionPayload(p) {
    const q = this.game.q;
    const c = q.country;
    const msg = { t: 'q', n: q.n, total: q.total, mode: q.mode, startsAt: q.startsAt, endsAt: q.endsAt, region: this.game.settings.region };
    if (q.mode === 'flags' || q.mode === 'find') msg.flag = this.data.flag(c.id);
    if (q.mode === 'shape') msg.shape = c.mapId;
    if (q.hint) {
      msg.mask = hintMask(q.hint.name, q.hint.order, q.hint.shown);
      if (p && p.q.answered) msg.full = q.hint.name; // chi ha già risposto vede il nome intero
    }
    return msg;
  }

  revealPayload() {
    const q = this.game.q;
    const c = q.country;
    return { t: 'rev', n: q.n, names: c.names, mapId: c.mapId, flag: this.data.flag(c.id), official: c.official };
  }

  sendPhasePayload(p) {
    if (!p.connected || !this.game || !this.game.q) return;
    if (this.phase === 'countdown' || this.phase === 'question') {
      if (p.inGame) p.send(this.questionPayload(p));
    } else if (this.phase === 'reveal') {
      if (p.inGame) p.send(this.questionPayload(p));
      p.send(this.revealPayload());
    }
  }

  activePlayers() {
    return [...this.players.values()].filter((p) => p.inGame);
  }

  tick(now) {
    const g = this.game;
    if (!g || !g.q) return;
    const q = g.q;
    if (this.phase === 'countdown' && now >= q.startsAt) {
      this.phase = 'question';
      this.broadcast();
    }
    if (this.phase === 'question' && q.hint && q.hint.shown < q.hint.order.length && now >= q.startsAt + q.hint.times[q.hint.shown] * q.duration) {
      q.hint.shown++;
      const msg = { t: 'hint', n: q.n, mask: hintMask(q.hint.name, q.hint.order, q.hint.shown) };
      for (const p of this.players.values()) if (p.inGame && p.connected && !p.q.answered) p.send(msg);
    }
    if (this.phase === 'question' && now >= q.endsAt) this.endQuestion(now);
    else if (this.phase === 'reveal' && now >= q.revealEndsAt) this.afterReveal(now);
  }

  // tutti i giocatori collegati hanno risposto o non possono più farlo
  checkQuestionEnd() {
    if (this.phase !== 'question') return;
    const live = this.activePlayers().filter((p) => p.connected);
    if (live.length === 0) return;
    if (live.every((p) => p.q.answered || p.q.locked)) this.endQuestion(this.now());
  }

  endQuestion(now) {
    const q = this.game.q;
    this.phase = 'reveal';
    q.revealEndsAt = now + REVEAL_MS;
    this.broadcast();
    for (const p of this.players.values()) this.sendPhasePayload(p);
  }

  afterReveal() {
    const g = this.game;
    if (g.index + 1 < g.questions.length) this.beginQuestion(g.index + 1, LEAD_MS);
    else this.finish(true);
  }

  finish(completed = false) {
    this.stopTimer();
    const rows = this.activePlayers().map((p) => ({
      id: p.id,
      score: p.score,
      correct: p.stat.correct,
      avgMs: p.stat.correct ? Math.round(p.stat.ms / p.stat.correct) : 0,
      wrong: p.stat.wrong,
    }));
    rows.sort((a, b) => b.score - a.score || b.correct - a.correct || (a.avgMs || 1e9) - (b.avgMs || 1e9));
    this.results = { rows, total: this.game.questions.length };
    if (this.ranked && completed && this.onRanked && rows.length === 1) {
      const p = this.players.get(rows[0].id);
      if (p) this.results.ranked = this.onRanked(p, this.game.settings.mode, rows[0]);
    }
    this.phase = 'results';
    this.broadcast();
  }

  // il host interrompe la partita
  endNow() {
    if (this.phase === 'lobby' || this.phase === 'results' || !this.game) return;
    this.finish();
  }

  toLobby() {
    if (this.phase === 'lobby') return;
    this.stopTimer();
    this.phase = 'lobby';
    this.game = null;
    this.results = null;
    for (const p of this.players.values()) {
      p.inGame = false;
      p.q = freshQ();
    }
    this.broadcast();
  }

  // ------------------------------------------------------------ risposte
  canAct(p) {
    return this.phase === 'question' && p.inGame && p.connected && this.now() >= this.game.q.startsAt && !p.q.answered && !p.q.locked;
  }

  rateOk(p, now) {
    if (now - p.bucket.t > 3000) p.bucket = { t: now, n: 0 };
    return ++p.bucket.n <= 12;
  }

  applyDelta(p, delta) {
    const r = S.applyDelta(p.score, delta);
    p.score = r.score;
    p.q.delta += r.applied;
  }

  markCorrect(p, now) {
    const q = this.game.q;
    const rank = q.order.length;
    q.order.push(p.id);
    const frac = S.timeFraction(now - q.startsAt, q.duration);
    const pts = S.correctPoints(frac, this.ranked ? 99 : rank);
    p.q.answered = true;
    p.q.rank = rank;
    p.q.pts = pts;
    p.q.ms = Math.max(0, now - q.startsAt);
    this.applyDelta(p, pts);
    p.stat.correct++;
    p.stat.ms += p.q.ms;
    return pts;
  }

  // risposta scritta (modalità flags e shape)
  submitAnswer(p, text) {
    const now = this.now();
    if (!this.canAct(p)) return;
    const q = this.game.q;
    if (q.mode !== 'flags' && q.mode !== 'shape') return;
    if (typeof text !== 'string' || !text.trim() || text.length > 80) return;
    if (!this.rateOk(p, now)) return;
    if (now < p.q.cooldownUntil) return p.send({ t: 'res', ok: null, cd: p.q.cooldownUntil - now });
    if (isCorrect(q.country, text)) {
      const pts = this.markCorrect(p, now);
      p.send({ t: 'res', ok: true, pts, rank: p.q.rank, full: q.hint && q.hint.name });
      this.broadcast();
      this.checkQuestionEnd();
    } else {
      const pen = S.typedPenalty(p.q.lost);
      p.q.lost += pen;
      p.q.wrongTyped++;
      p.q.wrongSeq++;
      p.stat.wrong++;
      const before = p.score;
      this.applyDelta(p, -pen);
      // dopo qualche errore una breve pausa scoraggia le risposte a tappeto
      const cd = p.q.wrongTyped > 3 ? Math.min(3000, 400 * (p.q.wrongTyped - 3)) : 0;
      p.q.cooldownUntil = now + cd;
      p.send({ t: 'res', ok: false, delta: p.score - before, cd });
      this.broadcast();
    }
  }

  // click sulla mappa (modalità find): id opaco del paese
  submitClick(p, mapId, seq) {
    const now = this.now();
    if (!this.canAct(p)) return;
    const q = this.game.q;
    if (q.mode !== 'find') return;
    mapId = Number(mapId);
    if (!Number.isInteger(mapId)) return;
    const hit = this.data.byMapId.get(mapId) || this.data.decorByMapId.get(mapId);
    if (!hit) return;
    if (!this.rateOk(p, now)) return;
    if (mapId === q.country.mapId) {
      const pts = this.markCorrect(p, now);
      p.send({ t: 'click', seq, ok: true, pts, rank: p.q.rank });
      this.broadcast();
      this.checkQuestionEnd();
      return;
    }
    p.q.wrongClicks++;
    p.q.wrongSeq++;
    p.q.lost += S.CLICK_PENALTY;
    p.stat.wrong++;
    const before = p.score;
    this.applyDelta(p, -S.CLICK_PENALTY);
    if (p.q.wrongClicks >= S.MAX_WRONG_CLICKS) p.q.locked = true;
    // il nome del paese sbagliato si può rivelare: non è la risposta
    const names = hit.names || { en: hit.name, it: hit.name };
    p.send({ t: 'click', seq, ok: false, delta: p.score - before, names, left: S.MAX_WRONG_CLICKS - p.q.wrongClicks });
    this.broadcast();
    this.checkQuestionEnd();
  }

  // ------------------------------------------------------------ messaggi
  snapshot() {
    const g = this.game;
    const q = g && g.q;
    const inQ = !!q && (this.phase === 'countdown' || this.phase === 'question' || this.phase === 'reveal');
    const msg = {
      t: 'room',
      code: this.code,
      hostId: this.hostId,
      now: this.now(),
      phase: this.phase,
      settings: this.settings,
      players: [...this.players.values()].map((p) => {
        const o = { id: p.id, name: p.name, avatar: p.avatar, connected: p.connected, inGame: p.inGame, score: p.score };
        if (inQ && p.inGame) {
          o.a = p.q.answered ? 1 : 0;
          o.rank = p.q.rank;
          o.pts = p.q.pts;
          o.bad = p.q.wrongSeq;
          o.lock = p.q.locked ? 1 : 0;
          o.left = p.q.wrongClicks;
          if (this.phase === 'reveal') o.d = p.q.delta;
        }
        return o;
      }),
    };
    if (inQ) {
      Object.assign(msg, { n: q.n, total: q.total, mode: q.mode, startsAt: q.startsAt, endsAt: q.endsAt, revealEndsAt: q.revealEndsAt, qSettings: g.settings });
    }
    if (this.results) msg.results = this.results;
    return msg;
  }

  broadcast() {
    const base = this.snapshot();
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      p.send({ ...base, you: p.id });
    }
  }
}

module.exports = { Room, OPTIONS, DEFAULT_SETTINGS, COUNTDOWN_MS, LEAD_MS, REVEAL_MS, MAX_PLAYERS };
