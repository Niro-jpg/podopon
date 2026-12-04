'use strict';
// Stanza di BolognaPunk 2027 (regole v3 "La Corsa"): giocatori, posti (umani o bot), fazioni, partita, timer.
// Il server e' l'autorita': accetta solo azioni presenti in legalActions() del giocatore atteso e invia SEMPRE viewFor()
// (mai lo stato grezzo) piu' i passi nuovi del log. Il tiro lo fa il motore: il client non manda mai un valore.
const crypto = require('crypto');
const E = require('../tools/engine');
const { estimateBudget } = require('./budget');

const BOT_NAMES = ['Giulia', 'Marco', 'Sofia', 'Luca', 'Elena', 'Matteo', 'Chiara', 'Paolo'];
const MAX_SPECTATORS = 12;

function seatRange() {
  const c = E.getData().config || {};
  const out = [];
  for (let i = Math.max(2, c.minPlayers || 2); i <= Math.min(6, c.maxPlayers || 6); i++) out.push(i);
  return out;
}
const factionIds = () => E.getData().factions.map((f) => f.id);

const newId = () => crypto.randomBytes(6).toString('base64url');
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
// confronto canonico di due azioni (il campo p e' sempre imposto dal server)
function canon(a) {
  const o = {};
  for (const k of Object.keys(a).sort()) if (k !== 'p') o[k] = a[k];
  return JSON.stringify(o);
}

class Room {
  /**
   * opts: { now, botDelay:[min,max] ms, timersMs:{draftPick,chooseRunner,roll,choice}, graceMs, budget:false,
   *         allowEmpty (test: parte anche senza umani), settings }
   */
  constructor(code, onEmpty, opts = {}) {
    this.code = code;
    this.onEmpty = onEmpty || (() => {});
    this.opts = opts;
    this.now = opts.now || Date.now;
    this.players = new Map();
    this.hostId = null;
    this.phase = 'lobby'; // lobby | game | over
    this.settings = { seats: 3, timer: true, ...(opts.settings || {}) };
    this.seats = []; // { playerId|null, bot, name, avatar, faction, timeouts, takeover, awayAt }
    this.state = null;
    this.timer = null;
    this.deadline = null;
    this.deadlineKind = null;
    this.deadlineKey = null;
    this.readyAt = 0;
    this.botDue = new Map();
    this.lastBudget = 0;
    this.results = null;
    this.createdAt = this.now();
  }

  // ------------------------------------------------------------ giocatori
  addPlayer(token, profile, send) {
    const spectators = [...this.players.values()].filter((p) => p.seat === null).length;
    if (this.players.size >= 6 + MAX_SPECTATORS || (this.phase !== 'lobby' && spectators >= MAX_SPECTATORS)) return null;
    const p = {
      id: newId(), token, name: cleanName(profile && profile.name), avatar: cleanAvatar(profile && profile.avatar),
      faction: null, send, connected: true, lastSeen: this.now(), seat: null, sentSeq: 0,
    };
    this.players.set(p.id, p);
    if (!this.hostId) this.hostId = p.id;
    this.broadcastRoom();
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (p.seat !== null && this.seats[p.seat]) {
      const st = this.seats[p.seat]; // il posto resta in gioco: lo gioca un bot
      st.playerId = null; st.bot = true;
    }
    if (this.hostId === id) this.pickNewHost();
    if (this.players.size === 0) { this.stopTimers(); this.onEmpty(this); return; }
    this.broadcastRoom();
    this.broadcastState([], 0);
    this.arm();
  }

  pickNewHost() {
    const list = [...this.players.values()];
    const next = list.find((p) => p.connected) || list[0];
    this.hostId = next ? next.id : null;
  }
  transferHost(id) { if (this.players.has(id)) { this.hostId = id; this.broadcastRoom(); } }

  setConnected(p, connected, send) {
    p.connected = connected;
    p.lastSeen = this.now();
    if (send) p.send = send;
    if (!connected) p.send = () => {};
    const st = p.seat !== null ? this.seats[p.seat] : null;
    if (st) {
      if (connected) { st.takeover = false; st.awayAt = null; } else st.awayAt = this.now();
    }
    this.broadcastRoom();
    if (connected) this.sendPhasePayload(p); // riconnessione: vista attuale, nessun replay
    else this.broadcastState([], 0);
    this.arm();
  }

  updateProfile(p, profile) {
    if (profile.name !== undefined) p.name = cleanName(profile.name);
    if (profile.avatar !== undefined) p.avatar = cleanAvatar(profile.avatar);
    this.broadcastRoom();
    if (this.state) this.broadcastState([], 0);
  }

  /** Scelta dell'associazione in lobby: niente doppioni tra i giocatori. null = a caso. */
  setFaction(p, id) {
    if (this.phase !== 'lobby') return;
    if (id === null) p.faction = null;
    else if (factionIds().includes(id) && ![...this.players.values()].some((q) => q !== p && q.faction === id)) p.faction = id;
    this.broadcastRoom();
  }

  sweep(now) {
    for (const p of [...this.players.values()]) {
      if (p.connected) continue;
      const away = now - p.lastSeen;
      const inMatch = p.seat !== null && this.phase === 'game';
      if (away > (inMatch ? 10 * 60e3 : 3 * 60e3)) this.removePlayer(p.id);
    }
    const host = this.players.get(this.hostId);
    if (host && !host.connected && now - host.lastSeen > 60e3) {
      const other = [...this.players.values()].find((p) => p.connected);
      if (other) { this.hostId = other.id; this.broadcastRoom(); }
    }
  }

  updateSettings(patch) {
    if (this.phase !== 'lobby') return;
    for (const [k, v] of Object.entries(patch || {})) {
      if (k === 'seats') { if (seatRange().includes(v)) this.settings.seats = v; }
      else if (k === 'timer') { if (typeof v === 'boolean') this.settings.timer = v; }
    }
    this.broadcastRoom();
  }

  /** Associazioni per posto: scelte degli umani, poi bot e indecisi con quelle rimaste (a caso). */
  assignFactions(seats) {
    const taken = new Set();
    for (const s of seats) {
      const p = s.playerId && this.players.get(s.playerId);
      if (p && p.faction && !taken.has(p.faction)) { s.faction = p.faction; taken.add(p.faction); }
    }
    const rest = factionIds().filter((f) => !taken.has(f));
    for (let i = rest.length - 1; i > 0; i--) { const j = crypto.randomInt(0, i + 1); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    for (const s of seats) if (!s.faction) s.faction = rest.shift();
  }

  botName(i) { return BOT_NAMES[(i * 3 + this.code.length) % BOT_NAMES.length]; }
  botAvatar(i) { return { color: (i * 5 + 3) % 15, eyes: (i * 3 + 1) % 10, mouth: (i * 2 + 1) % 10, acc: (i * 4 + 2) % 14 }; }

  lobbySeats() {
    const n = this.settings.seats;
    const humans = [...this.players.values()].filter((p) => p.connected).slice(0, n);
    const out = [];
    for (let i = 0; i < n; i++) {
      const h = humans[i];
      if (h) out.push({ human: true, playerId: h.id, name: h.name, avatar: h.avatar, connected: true, faction: h.faction });
      else out.push({ human: false, bot: true, name: this.botName(i), avatar: this.botAvatar(i), faction: null });
    }
    return out;
  }

  // ------------------------------------------------------------ partita
  start() {
    if (this.phase === 'game') return false;
    const n = this.settings.seats;
    const humans = [...this.players.values()].filter((p) => p.connected).slice(0, n);
    if (!humans.length && !this.opts.allowEmpty) return false;
    for (const p of this.players.values()) { p.seat = null; p.sentSeq = 0; }
    this.seats = [];
    for (let i = 0; i < n; i++) {
      const h = humans[i];
      if (h) { h.seat = i; this.seats.push({ playerId: h.id, bot: false, name: h.name, avatar: h.avatar, faction: null, timeouts: 0, takeover: false, awayAt: null }); }
      else this.seats.push({ playerId: null, bot: true, name: this.botName(i), avatar: this.botAvatar(i), faction: null, timeouts: 0, takeover: false, awayAt: null });
    }
    const used = new Set(this.seats.filter((s) => !s.bot).map((s) => s.name));
    for (const s of this.seats) {
      if (!s.bot) continue;
      let nm = s.name; let k = 0;
      while (used.has(nm)) nm = BOT_NAMES[(BOT_NAMES.indexOf(s.name) + (++k)) % BOT_NAMES.length];
      s.name = nm; used.add(nm);
    }
    this.assignFactions(this.seats);
    const seed = this.opts.seed || crypto.randomInt(1, 2 ** 31);
    this.state = E.createGame({ numPlayers: n, factions: this.seats.map((s) => s.faction) }, seed);
    this.phase = 'game';
    this.results = null;
    this.deadline = null; this.deadlineKey = null; this.readyAt = 0; this.botDue.clear();
    const steps = E.stepsSince(this.state, 0);
    this.broadcastRoom();
    this.broadcastStateWith(steps, estimateBudgetFor(this, steps), true);
    this.arm();
    return true;
  }

  toLobby() {
    this.stopTimers();
    this.phase = 'lobby';
    this.state = null;
    this.results = null;
    for (const p of this.players.values()) p.seat = null;
    this.seats = [];
    this.broadcastRoom();
  }

  rematch() {
    if (this.phase !== 'over') return false;
    this.phase = 'lobby';
    // stesse persone, stessi posti: le associazioni restano quelle scelte in lobby (gli umani le tengono)
    return this.start();
  }

  stopTimers() { if (this.timer) clearTimeout(this.timer); this.timer = null; }
  connectedCount() { let n = 0; for (const p of this.players.values()) if (p.connected) n++; return n; }

  seatHuman(seat) { const st = this.seats[seat]; return st && st.playerId ? this.players.get(st.playerId) : null; }
  /** Il posto e' giocato dal bot (posto bot, presa di controllo dopo 2 timeout, o umano via da piu' di graceMs). */
  seatIsBot(seat) {
    const st = this.seats[seat];
    if (!st) return false;
    if (st.bot || st.takeover) return true;
    const p = this.seatHuman(seat);
    return !p || (!p.connected && this.now() - (st.awayAt || 0) >= this.graceMs());
  }
  graceMs() { return this.opts.graceMs ?? this.state.cfg.timers.disconnectGrace * 1000; }
  botDelayMs() {
    const d = this.opts.botDelay || [this.state.cfg.timers.botDelay * 600, this.state.cfg.timers.botDelay * 1400];
    return d[0] + Math.random() * (d[1] - d[0]);
  }

  timerFor(s) {
    const T = s.cfg.timers; const o = this.opts.timersMs || {};
    if (s.phase === 'draft') return { ms: o.draftPick ?? T.draftPick * 1000, kind: 'draft', key: 'd' + s.draft.idx };
    if (s.phase === 'choose') return { ms: o.chooseRunner ?? T.chooseRunner * 1000, kind: 'choose', key: 'c' + s.raceNo };
    if (s.race.phase === 'choice') return { ms: o.choice ?? T.choice * 1000, kind: 'choice', key: 'x' + s.seq };
    return { ms: o.roll ?? T.roll * 1000, kind: 'roll', key: 'r' + s.seq };
  }

  /** Quando deve agire `seat` (ms assoluti) e perche'. */
  dueOf(seat) {
    const s = this.state; const st = this.seats[seat];
    const key = s.seq + ':' + seat;
    if (this.seatIsBot(seat)) {
      if (!this.botDue.has(key)) this.botDue.set(key, Math.max(this.now(), this.readyAt) + this.botDelayMs());
      return { at: this.botDue.get(key), why: 'bot' };
    }
    let at = Infinity; let why = 'timeout';
    if (this.deadline !== null) at = this.deadline;
    const p = this.seatHuman(seat);
    if (p && !p.connected) {
      const g = Math.max(this.readyAt, (st.awayAt || this.now()) + this.graceMs());
      if (g < at) { at = g; why = 'grace'; }
    }
    return { at, why };
  }

  /** Programma bot e timer in base a chi deve muovere. */
  arm() {
    this.stopTimers();
    const s = this.state;
    if (this.phase !== 'game' || !s || E.isOver(s)) { this.deadline = null; return; }
    if (this.connectedCount() === 0 && !this.opts.allowEmpty) { this.deadline = null; this.deadlineKey = null; return; } // nessuno guarda
    const tf = this.timerFor(s);
    if (tf.key !== this.deadlineKey) {
      this.deadlineKey = tf.key;
      this.deadlineKind = tf.kind;
      this.deadline = this.settings.timer ? Math.max(this.now(), this.readyAt) + tf.ms : null;
      this.broadcastState([], 0); // nuova scadenza ai client
    }
    let best = null;
    for (const w of E.waitingFor(s)) {
      const d = this.dueOf(w);
      if (d.at !== Infinity && (!best || d.at < best.at)) best = { seat: w, ...d };
    }
    if (!best) return;
    this.timer = setTimeout(() => this.fire(best.seat, best.why, s.seq), Math.max(0, best.at - this.now()));
  }

  fire(seat, why, seq) {
    const s = this.state;
    if (this.phase !== 'game' || !s || s.seq !== seq || !E.waitingFor(s).includes(seat)) { this.arm(); return; }
    let a = null;
    try { a = why === 'bot' || why === 'grace' ? E.botMove(s, seat) : E.timeoutAction(s, seat); } catch (err) { console.error('bolognapunk: errore del bot', err); }
    if (!a || !this.isLegal(s, seat, a)) a = E.legalActions(s, seat)[0];
    if (!a) { this.arm(); return; }
    const st = this.seats[seat];
    if (why === 'timeout' && st && !st.bot) {
      st.timeouts++;
      if (st.timeouts >= s.cfg.timers.timeoutsBeforeBot) st.takeover = true; // dopo due timeout di fila gioca il bot
    }
    this.perform(a);
  }

  isLegal(s, who, a) {
    const key = canon(a);
    return E.legalActions(s, who).some((x) => canon(x) === key);
  }

  /** Applica un'azione gia' validata e manda ai client vista + passi nuovi. */
  perform(action) {
    const before = this.state;
    let after;
    try { after = E.applyAction(before, action); } catch (err) { console.error('bolognapunk: azione rifiutata dal motore', err.message); return false; }
    const steps = E.stepsSince(after, before.seq);
    this.state = after;
    this.botDue.clear();
    const budget = estimateBudgetFor(this, steps);
    this.readyAt = this.now() + budget;
    if (E.isOver(after)) {
      this.phase = 'over';
      this.results = { scores: E.scores(after), winner: after.winner, races: after.results };
      this.stopTimers();
      this.deadline = null;
      this.broadcastRoom();
      this.broadcastStateWith(steps, budget);
      return true;
    }
    this.deadlineKey = null; // il prossimo arm() fissa la nuova scadenza (dopo l'animazione)
    this.deadline = null;
    this.broadcastStateWith(steps, budget);
    this.arm();
    return true;
  }

  /** Azione di un umano. Ritorna null se accettata, altrimenti il codice dell'errore. */
  submitAction(p, raw) {
    if (this.phase !== 'game' || !this.state) return 'notPlaying';
    if (p.seat === null) return 'spectator';
    const s = this.state;
    if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') return 'badAction';
    if (!E.waitingFor(s).includes(p.seat)) return 'notYourTurn';
    const a = {};
    for (const [k, v] of Object.entries(raw)) if (k !== 'p' && k !== 'value' && k !== 'auto') a[k] = v;
    a.p = p.seat;
    if (!this.isLegal(s, p.seat, a)) return 'illegal';
    const st = this.seats[p.seat];
    if (st) { st.timeouts = 0; st.takeover = false; } // chi gioca di nuovo si riprende il posto
    return this.perform(a) ? null : 'illegal';
  }

  // ------------------------------------------------------------ messaggi
  seatsPublic() {
    return this.seats.map((st, i) => {
      const p = st.playerId && this.players.get(st.playerId);
      return {
        seat: i, human: !st.bot, playerId: st.playerId, name: p ? p.name : st.name, avatar: p ? p.avatar : st.avatar,
        connected: !!(p && p.connected), bot: this.seatIsBot(i), faction: st.faction || null,
      };
    });
  }
  roomPayload(p) {
    return {
      t: 'room', code: this.code, you: p ? p.id : null, hostId: this.hostId, phase: this.phase, settings: this.settings,
      now: Date.now(), seatOptions: seatRange(), factionIds: factionIds(),
      players: [...this.players.values()].map((q) => ({ id: q.id, name: q.name, avatar: q.avatar, connected: q.connected, seat: q.seat, faction: q.faction })),
      seats: this.phase === 'lobby' ? this.lobbySeats() : this.seatsPublic(),
    };
  }
  broadcastRoom() { for (const p of this.players.values()) if (p.connected) p.send(this.roomPayload(p)); }

  /** Messaggio di stato per un giocatore: vista filtrata (niente scelte segrete altrui), azioni legali, passi nuovi. */
  statePayload(p, steps, budget, replay) {
    const s = this.state;
    const seat = p ? p.seat : null;
    const view = E.viewFor(s, seat);
    delete view.log; delete view.stats; // i passi viaggiano a parte, nel campo steps
    const msg = {
      t: 'state', seq: s.seq, fromSeq: steps.length ? steps[0].seq - 1 : s.seq, you: seat, view, steps,
      waitingFor: view.waitingFor, legal: view.legal,
      budget, readyAt: this.readyAt || null, replay: !!replay,
      deadline: this.phase === 'game' ? this.deadline : null, deadlineKind: this.deadlineKind, now: Date.now(),
      seats: this.seatsPublic(), over: this.phase === 'over',
    };
    if (this.phase === 'over' && this.results) msg.results = this.results;
    return msg;
  }
  broadcastState(steps, budget) { this.broadcastStateWith(steps || [], budget || 0); }
  broadcastStateWith(steps, budget, replay) {
    if (!this.state) return;
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      const mine = steps.filter((x) => x.seq > p.sentSeq);
      const fresh = mine.length ? mine : [];
      p.sentSeq = this.state.seq;
      p.send(this.statePayload(p, fresh, budget, replay));
    }
  }
  sendPhasePayload(p) {
    if (!p.connected) return;
    p.send(this.roomPayload(p));
    if (this.state) { p.sentSeq = this.state.seq; p.send(this.statePayload(p, [], 0, false)); }
  }
}

function estimateBudgetFor(room, steps) {
  if (room.opts.budget === false || !steps.length) return 0;
  return estimateBudget(steps, room.state.cfg.timers);
}

module.exports = { Room, canon, seatRange };
