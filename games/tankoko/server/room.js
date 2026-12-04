'use strict';
// Stanza di TanKoKo: lobby, partita a round (FFA) o a ondate, voto mappa, snapshot di rete.
// Il server è l'autorità: i client mandano solo input; la simulazione vive in sim.js.
const crypto = require('crypto');
const Sim = require('./sim');
const R = require('./rng');
const C = require('./consts');
const { loadZMaps } = require('./maps');

const MAX_PLAYERS = 8;
const WAVES_MAX = 4;
const COLORS = 15; // come i colori di avatar.js
const BOT_NAMES = ['Rusty', 'Bolt', 'Tinker', 'Gizmo', 'Clank', 'Sprocket', 'Rivet', 'Widget'];
const OPT = { mode: ['ffa', 'waves'], wins: [3, 5, 7], diff: [1, 2, 3] };
const DEFAULTS = { mode: 'ffa', wins: 3, bots: 1, diff: 2, map: 'random', zmap: 'random', ff: false, cd: C.FIRE_COOLDOWN_MS };

const timing = () => {
  const fast = process.env.TANKOKO_FAST === '1';
  return fast
    ? { countdown: 200, results: 300, vote: 600, roundTime: 2, shrink: 0.12, finalWait: 0 }
    : { countdown: 3000, results: 6500, vote: 10000, roundTime: 110, shrink: 2.0, finalWait: 4500 };
};

// costanti di gioco inviate al client nel messaggio 'round' (il client non deve fissare nulla a mano)
const P = require('../public/phys');
function constsMsg(cd) {
  return {
    tick: C.TICK, snapHz: 20, tankR: P.K.TANK_R, tankSpeed: P.K.TANK_SPEED, turnRate: P.K.TURN_RATE, turbo: P.K.TURBO, shellR: P.K.SHELL_R,
    shells: C.SHELL, maxShells: C.MAX_SHELLS, cooldownMs: cd, mine: C.MINE, laserCharge: C.LASER_CHARGE, turboTime: C.TURBO_TIME,
    powerups: C.PU, enemies: C.ET, shock: { speed: 6, max: 10, band: 0.45, windup: 1.0 }, invAfterShield: 0.5,
    tiles: { floor: 0, wall: 1, low: 2, breakable: 3, hole: 4, closed: 5 },
    waves: {
      revive: { time: C.REVIVE.time, radius: C.REVIVE.radius, decay: C.REVIVE.decay, multi: C.REVIVE.multi, inv: C.REVIVE.inv },
      combo: { max: C.COMBO.max, time: C.COMBO.time, marks: C.COMBO.marks }, score: C.SCORE,
      riseTime: C.RISE_TIME, bossIntro: C.BOSS_INTRO, bossTrans: C.BOSS_TRANS, bossBlast: C.BOSS_BLAST, bossPush: C.BOSS_PUSH,
      bosses: C.BOSS_NAMES, mods: C.MOD_NAMES,
    },
  };
}
const newId = () => crypto.randomBytes(6).toString('base64url');
function cleanName(n) {
  const s = String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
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

// spoglio del voto: vince la mappa più votata, a parità (o senza voti) si estrae a sorte
function tallyVotes(candidates, votes, rng) {
  const counts = new Map(candidates.map((c) => [c, 0]));
  for (const v of votes) if (counts.has(v)) counts.set(v, counts.get(v) + 1);
  const max = Math.max(...counts.values());
  const top = candidates.filter((c) => counts.get(c) === max);
  return top[Math.floor((rng || Math.random)() * top.length)];
}

class Room {
  // opts: { maps, now, rng }
  constructor(code, onEmpty, opts = {}) {
    this.code = code;
    this.onEmpty = onEmpty || (() => {});
    this.maps = opts.maps;
    this.mapById = new Map(this.maps.map((m) => [m.id, m]));
    this.zmaps = opts.zmaps || loadZMaps();
    this.zmapById = new Map(this.zmaps.map((m) => [m.id, m]));
    this.bestScore = 0; this.mapBest = new Map(); // record di punteggio della stanza e per mappa
    this.now = opts.now || Date.now;
    this.rng = opts.rng || Math.random;
    this.autoLoop = opts.autoLoop !== false;
    this.T = timing();
    this.players = new Map();
    this.hostId = null;
    this.phase = 'lobby'; // lobby | countdown | play | roundEnd | vote | final | over
    this.phaseEnd = 0;
    this.settings = { ...DEFAULTS };
    this.match = null; // { mode, table, round, target, lastMap }
    this.sim = null;
    this.timer = null;
    this.best = 0; // record di ondata della stanza
    this.res = null; this.vote = null; this.final = null; this.over = null;
    this.acc = 0; this.last = 0; this.t0 = 0; this.sentTick = -1;
    this.createdAt = this.now();
  }

  // ------------------------------------------------------------ giocatori
  addPlayer(token, profile, send) {
    if (this.players.size >= MAX_PLAYERS) return null;
    const p = {
      id: newId(), token, name: cleanName(profile && profile.name), avatar: cleanAvatar(profile && profile.avatar),
      send, connected: true, lastSeen: this.now(), tankId: 0, voted: null,
      inp: { mx: 0, my: 0, aim: 0, fire: false, mc: 0, uc: 0, lmc: 0, luc: 0, seq: 0 }, bk: { t: 0, n: 0 },
    };
    this.players.set(p.id, p);
    if (!this.hostId) this.hostId = p.id;
    this.ensureLoop();
    this.broadcastRoom();
    return p;
  }
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.killFor(p);
    if (this.hostId === id) this.pickNewHost();
    if (!this.players.size) { this.stop(); this.onEmpty(this); return; }
    this.broadcastRoom();
  }
  killFor(p) {
    if (this.sim && p.tankId) { const t = Sim.tankById(this.sim, p.tankId); if (t) { t.gone = true; if (t.alive) Sim.killTank(this.sim, t, 0, 'left'); } }
  }
  pickNewHost() {
    const list = [...this.players.values()];
    const n = list.find((p) => p.connected) || list[0];
    this.hostId = n ? n.id : null;
  }
  transferHost(id) { if (this.players.has(id)) { this.hostId = id; this.broadcastRoom(); } }
  setConnected(p, on, send) {
    p.connected = on; p.lastSeen = this.now();
    if (send) p.send = send;
    if (!on) { p.send = Object.assign(() => {}, { raw() {} }); if (this.hostId === p.id) this.pickNewHost(); } else this.ensureLoop();
    this.broadcastRoom();
    if (on) this.sendPhasePayload(p);
    if (!on && ![...this.players.values()].some((q) => q.connected)) this.stop();
  }
  updateProfile(p, pr) {
    if (pr.name !== undefined) p.name = cleanName(pr.name);
    if (pr.avatar !== undefined) p.avatar = cleanAvatar(pr.avatar);
    this.broadcastRoom();
  }
  updateSettings(s) {
    if (this.phase !== 'lobby' || !s) return;
    const o = this.settings;
    if (OPT.mode.includes(s.mode)) o.mode = s.mode;
    if (OPT.wins.includes(s.wins)) o.wins = s.wins;
    if (OPT.diff.includes(s.diff)) o.diff = s.diff;
    if (Number.isInteger(s.bots) && s.bots >= 0 && s.bots <= 7) o.bots = s.bots;
    if (s.map === 'random' || this.mapById.has(s.map)) o.map = s.map;
    if (s.zmap === 'random' || this.zmapById.has(s.zmap)) o.zmap = s.zmap;
    if (typeof s.ff === 'boolean') o.ff = s.ff;
    if (C.COOLDOWN_OPTIONS.includes(s.cd)) o.cd = s.cd;
    this.broadcastRoom();
  }

  // ------------------------------------------------------------ messaggi
  broadcastRaw(str) { for (const p of this.players.values()) if (p.connected) (p.send.raw ? p.send.raw(str) : p.send(JSON.parse(str))); }
  broadcast(msg) { this.broadcastRaw(JSON.stringify(msg)); }
  roomMsg(p) {
    const rows = this.match ? new Map(this.match.table.map((e) => [e.id, e])) : new Map();
    return {
      t: 'room', code: this.code, you: p.id, hostId: this.hostId, phase: this.phase, settings: this.settings, best: this.best,
      maps: this.maps.map((m) => ({ id: m.id, name: m.name })),
      zmaps: this.zmaps.map((m) => ({ id: m.id, name: m.name, best: this.mapBest.get(m.id) || { score: 0, wave: 0 } })),
      bestScore: this.bestScore,
      players: [...this.players.values()].map((q) => ({ id: q.id, name: q.name, avatar: q.avatar, connected: q.connected, wins: rows.has(q.id) ? rows.get(q.id).wins : 0, playing: rows.has(q.id) })),
    };
  }
  broadcastRoom() { for (const p of this.players.values()) if (p.connected) p.send(this.roomMsg(p)); }

  mapMsg(m, sim) {
    const o = { id: m.id, name: m.name, kind: m.kind || 'arena', w: m.w, h: m.h, grid: m.grid, tiles: sim ? Sim.tileRows(sim) : null };
    if (o.kind === 'zombie') o.gates = m.gates.map((g) => ({ x: g.x, y: g.y, dx: g.dx, dy: g.dy }));
    return o;
  }
  roundMsg(p) {
    const s = this.sim;
    return {
      t: 'round', mode: this.match.mode, table: this.match.table.map((e) => ({ id: e.id, name: e.name, avatar: e.avatar, col: e.col, wins: e.wins, bot: e.bot })), round: this.match.round, map: this.mapMsg(s.mapDef, s), you: p.tankId, ts: this.t0 + s.tick * 1000 / C.TICK,
      k: s.tick, until: this.phase === 'countdown' ? this.phaseEnd : 0, roundTime: s.roundTime, ev: Sim.snapshotEvents(s), ff: s.ff, cd: this.settings.cd, consts: constsMsg(this.settings.cd),
      wave: s.wave ? { n: s.wave.n, state: s.wave.state, mod: s.wave.mod, name: s.wave.mod ? C.MOD_NAMES[s.wave.mod] : null } : null,
    };
  }
  sendPhasePayload(p) {
    p.send(this.roomMsg(p));
    switch (this.phase) {
      case 'countdown': case 'play': if (this.sim) p.send(this.roundMsg(p)); break;
      case 'roundEnd': p.send(this.res); break;
      case 'vote': p.send(this.vote); p.send(this.votesMsg()); break;
      case 'final': p.send(this.final); break;
      case 'over': p.send(this.over); break;
      default: break;
    }
  }

  // ------------------------------------------------------------ partita
  humans() { return [...this.players.values()]; }
  start() {
    if (this.phase !== 'lobby' && this.phase !== 'final' && this.phase !== 'over') return false;
    const st = this.settings;
    const hs = this.humans();
    if (st.mode === 'waves' && hs.length > WAVES_MAX) { this.broadcast({ t: 'error', code: 'tooMany' }); return false; }
    const used = new Set();
    const col = (pref) => { let c = pref % COLORS; for (let i = 0; i < COLORS && used.has(c); i++) c = (c + 1) % COLORS; used.add(c); return c; };
    const table = hs.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, bot: false, wins: 0, kills: 0, col: col(p.avatar.color) }));
    if (st.mode === 'ffa') {
      let bots = Math.min(st.bots, MAX_PLAYERS - hs.length);
      if (hs.length + bots < 2) bots = 2 - hs.length;
      for (let i = 0; i < bots; i++) {
        const c = col(Math.floor(this.rng() * COLORS));
        table.push({ id: 'bot' + i, name: BOT_NAMES[i % BOT_NAMES.length], avatar: { color: c, eyes: i % 10, mouth: (i * 3) % 10, acc: 13 }, bot: true, wins: 0, kills: 0, col: c });
      }
    }
    this.match = { mode: st.mode, table, round: 0, target: st.wins, lastMap: null };
    this.startRound(st.mode === 'waves' ? (st.zmap === 'random' ? null : st.zmap) : (st.map === 'random' ? null : st.map));
    return true;
  }
  // le ondate usano solo mappe zombie, il tutti-contro-tutti solo arene
  pickMap(id, mode) {
    const waves = (mode || (this.match && this.match.mode)) === 'waves';
    const list = waves ? this.zmaps : this.maps;
    return (waves ? this.zmapById : this.mapById).get(id) || list[Math.floor(this.rng() * list.length)];
  }

  startRound(mapId) {
    const m = this.match;
    m.round++;
    const map = this.pickMap(mapId, m.mode);
    m.lastMap = map.id;
    const seed = Math.floor(this.rng() * 2 ** 31);
    const sim = Sim.createState({ map, mode: m.mode, seed, ff: this.settings.ff, fireCooldownMs: this.settings.cd, roundTime: this.T.roundTime, shrinkEvery: this.T.shrink });
    this.sim = sim;
    const specs = m.table.map((e) => ({ pid: e.id, name: e.name, col: e.col, kind: e.bot ? 'bot' : 'p', diff: this.settings.diff }));
    const tanks = Sim.spawnParticipants(sim, specs);
    const byPid = new Map(tanks.map((t) => [t.pid, t]));
    for (const p of this.players.values()) { const t = byPid.get(p.id); p.tankId = t ? t.id : 0; p.voted = null; p.inp.mc = p.inp.lmc; p.inp.uc = p.inp.luc; }
    sim.ev.length = 0;
    this.phase = 'countdown';
    this.phaseEnd = this.now() + this.T.countdown;
    this.t0 = this.phaseEnd;
    this.sentTick = -1;
    for (const p of this.players.values()) if (p.connected) p.send(this.roundMsg(p));
    this.broadcastRoom();
    this.ensureLoop();
  }

  // ------------------------------------------------------------ ciclo
  ensureLoop() {
    if (!this.autoLoop || this.timer) return;
    if (![...this.players.values()].some((p) => p.connected)) return;
    this.timer = setInterval(() => this.tick(), 1000 / C.TICK);
    this.last = this.now();
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  stopTimer() { this.stop(); }

  tick() {
    const now = this.now();
    switch (this.phase) {
      case 'countdown':
        if (now >= this.phaseEnd) { this.phase = 'play'; this.last = now; this.acc = 0; this.t0 = now; this.broadcastRoom(); }
        break;
      case 'play': this.runSim(now); break;
      case 'roundEnd': if (now >= this.phaseEnd) this.afterResults(); break;
      case 'vote': if (now >= this.phaseEnd || this.allVoted()) this.resolveVote(); break;
      case 'final': case 'over': case 'lobby': default: break;
    }
  }

  runSim(now) {
    const s = this.sim;
    this.acc += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    let n = 0;
    while (this.acc >= C.DT && n++ < 6 && !s.over) {
      this.acc -= C.DT;
      Sim.step(s, this.inputs(), C.DT);
      const want = Math.floor((s.tick * 2) / 3);
      if (want !== Math.floor(((s.tick - 1) * 2) / 3) || s.over) this.sendSnapshot();
    }
    if (s.over) this.endPlay();
  }

  inputs() {
    const out = {};
    for (const p of this.players.values()) {
      if (!p.tankId) continue;
      const i = p.inp;
      out[p.tankId] = { mx: i.mx, my: i.my, aim: i.aim, fire: i.fire, mine: i.mc !== i.lmc, use: i.uc !== i.luc };
      i.lmc = i.mc; i.luc = i.uc;
    }
    return out;
  }

  sendSnapshot() {
    const s = this.sim;
    const q = (v) => Math.round(v * 100);
    const T = [];
    for (const t of s.tanks) {
      if (!t.alive) continue;
      let f = 1;
      if (t.shield) f |= 2;
      if (t.turbo > 0) f |= 4;
      if (t.stun > 0) f |= 8;
      if (t.tele > 0) f |= 16;
      if (t.lock > 0) f |= 32;
      if (t.beamOn) f |= 64;
      if (t.laser > 0) f |= 128;
      if (t.inv > 0) f |= 256;
      const rising = t.rise > 0 ? t.rise : t.intro > 0 ? t.intro : 0;
      if (rising > 0) f |= 512;
      const ex = rising > 0 ? q(rising) : t.lock > 0 ? q(t.lock) : q(t.tele || t.laser || 0);
      T.push([t.id, q(t.x), q(t.y), q(t.hull), q(t.aim), f, t.pu ? C.PU.indexOf(t.pu) + 1 : 0, ex, t.hp, q(t.reload)]);
    }
    const D = [];
    if (s.wave) for (const t of s.tanks) if (t.kind === 'p' && !t.alive && !t.gone) D.push([t.id, q(t.x), q(t.y), Math.min(100, Math.round((t.rv / C.REVIVE.time) * 100)), t.rvBy || 0]);
    const ack = [];
    for (const p of this.players.values()) if (p.tankId) ack.push([p.tankId, p.inp.seq]);
    const msg = { t: 's', k: s.tick, ts: Math.round(this.t0 + (s.tick * 1000) / C.TICK), T, e: s.ev, a: ack };
    if (s.wave) { msg.D = D; msg.sc = [s.score.pts, s.score.combo, Math.round(s.score.comboT * 10)]; }
    if (s.wave) msg.w = [s.wave.n, s.wave.state === 'active' ? 1 : s.wave.state === 'clear' ? 2 : 0, s.tanks.filter((t) => t.alive && t.kind === 'z').length + s.wave.queue.length];
    else msg.tm = Math.round(s.t * 10);
    s.ev = [];
    this.broadcast(msg);
  }

  // ------------------------------------------------------------ fine round / partita
  endPlay() {
    const s = this.sim, m = this.match;
    this.sendSnapshot();
    const byId = new Map(m.table.map((e) => [e.id, e]));
    for (const t of s.tanks) { const e = byId.get(t.pid); if (e) e.kills += s.stats[t.id].kills; }
    if (m.mode === 'waves') {
      const wave = s.over.wave;
      const newBest = wave > this.best;
      if (newBest) this.best = wave;
      const score = s.score.pts;
      const newBestScore = score > this.bestScore;
      if (newBestScore) this.bestScore = score;
      const mb = this.mapBest.get(s.mapDef.id) || { score: 0, wave: 0 };
      const newMapBest = score > mb.score || wave > mb.wave;
      const mapBest = { score: Math.max(mb.score, score), wave: Math.max(mb.wave, wave) };
      this.mapBest.set(s.mapDef.id, mapBest);
      const rows = s.tanks.filter((t) => t.kind === 'p').map((t) => { const e = byId.get(t.pid); return { id: e.id, name: e.name, avatar: e.avatar, col: e.col, kills: s.stats[t.id].kills, revives: s.stats[t.id].revives, score: s.stats[t.id].score }; });
      this.over = { t: 'over', wave, best: this.best, newBest, score, bestScore: this.bestScore, newBestScore, map: s.mapDef.id, mapBest, newMapBest, kills: s.score.kills, rows };
      this.phase = 'over';
      this.broadcast(this.over);
      this.broadcastRoom();
      return;
    }
    const o = s.over;
    const wt = o.draw ? null : s.tanks.find((t) => t.id === o.winner);
    const we = wt ? byId.get(wt.pid) : null;
    if (we) we.wins++;
    const feed = s.feed.slice(-12).map((f) => { const v = s.tanks.find((t) => t.id === f.v), k = s.tanks.find((t) => t.id === f.k); return { v: v ? v.name : '?', k: k ? k.name : '', c: f.c }; });
    const done = m.table.find((e) => e.wins >= m.target);
    this.res = {
      t: 'res', round: m.round, draw: o.draw, winner: we ? we.id : null, feed, target: m.target, done: done ? done.id : null,
      scores: m.table.map((e) => ({ id: e.id, name: e.name, avatar: e.avatar, col: e.col, wins: e.wins, kills: e.kills })), until: this.now() + this.T.results,
    };
    this.phase = 'roundEnd';
    this.phaseEnd = this.now() + this.T.results;
    this.broadcast(this.res);
    this.broadcastRoom();
  }

  afterResults() {
    const m = this.match;
    if (m.table.some((e) => e.wins >= m.target)) {
      const podium = m.table.slice().sort((a, b) => b.wins - a.wins || b.kills - a.kills).map((e) => ({ id: e.id, name: e.name, avatar: e.avatar, col: e.col, wins: e.wins, kills: e.kills }));
      this.final = { t: 'final', podium, rounds: m.round };
      this.phase = 'final';
      this.broadcast(this.final);
      this.broadcastRoom();
      return;
    }
    this.startVote();
  }

  startVote() {
    const pool = this.maps.filter((x) => x.id !== this.match.lastMap);
    const cands = R.shuffle(R.make(Math.floor(this.rng() * 2 ** 31)), pool).slice(0, 3);
    this.vote = { t: 'vote', until: this.now() + this.T.vote, cands: cands.map((c) => ({ id: c.id, name: c.name, w: c.w, h: c.h, grid: c.grid })) };
    for (const p of this.players.values()) p.voted = null;
    this.phase = 'vote';
    this.phaseEnd = this.vote.until;
    this.broadcast(this.vote);
    this.broadcast(this.votesMsg());
    this.broadcastRoom();
  }
  votesMsg() {
    const counts = {};
    for (const c of this.vote.cands) counts[c.id] = 0;
    for (const p of this.players.values()) if (p.voted && counts[p.voted] !== undefined) counts[p.voted]++;
    return { t: 'votes', counts };
  }
  castVote(p, mapId) {
    if (this.phase !== 'vote' || !this.vote.cands.some((c) => c.id === mapId)) return;
    p.voted = mapId;
    this.broadcast(this.votesMsg());
  }
  allVoted() {
    const cs = [...this.players.values()].filter((p) => p.connected);
    return cs.length > 0 && cs.every((p) => p.voted);
  }
  resolveVote() {
    const ids = this.vote.cands.map((c) => c.id);
    const votes = [...this.players.values()].filter((p) => p.voted).map((p) => p.voted);
    const win = tallyVotes(ids, votes, this.rng);
    this.startRound(win);
  }

  toLobby() {
    this.sim = null; this.match = null; this.phase = 'lobby'; this.res = this.vote = this.final = this.over = null;
    for (const p of this.players.values()) p.tankId = 0;
    this.broadcastRoom();
  }

  // ------------------------------------------------------------ input dei client
  input(p, m) {
    const now = this.now();
    if (now - p.bk.t > 1000) { p.bk.t = now; p.bk.n = 0; }
    if (++p.bk.n > 90) return;
    const c = (v) => (Number.isFinite(+v) ? Math.max(-1, Math.min(1, +v)) : 0);
    const i = p.inp;
    i.mx = c(m.x); i.my = c(m.y);
    const mag = Math.hypot(i.mx, i.my);
    if (mag > 1) { i.mx /= mag; i.my /= mag; }
    if (Number.isFinite(+m.a)) i.aim = Math.max(-10, Math.min(10, +m.a));
    i.fire = !!m.f;
    if (Number.isInteger(m.m)) i.mc = m.m;
    if (Number.isInteger(m.u)) i.uc = m.u;
    if (Number.isInteger(m.q)) i.seq = m.q;
  }

  // ------------------------------------------------------------ pulizia
  sweep(now) {
    for (const p of [...this.players.values()]) {
      const idle = this.phase === 'lobby' ? 60e3 : 180e3;
      if (!p.connected && now - p.lastSeen > idle) this.removePlayer(p.id);
    }
  }
}

module.exports = { Room, tallyVotes, MAX_PLAYERS, DEFAULTS };
