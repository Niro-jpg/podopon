'use strict';
/**
 * BolognaPunk 2027 — motore delle regole.
 *
 * Funzioni pure e deterministiche, nessuna dipendenza, CommonJS.
 *   createGame(config, seed)        -> stato iniziale
 *   legalActions(state, playerId)   -> elenco completo delle azioni legali per quel giocatore
 *   applyAction(state, action)      -> NUOVO stato (lo stato in ingresso non viene toccato); lancia Error se illegale
 *   isOver(state)                   -> true a partita finita
 *   scores(state)                   -> punteggi dettagliati per giocatore
 *   botMove(state, playerId, prof)  -> azione scelta dal bot (o null se non tocca a lui)
 *   timeoutAction(state, playerId)  -> azione automatica da applicare allo scadere del timer
 *
 * Lo stato e' un oggetto JSON serializzabile. Il generatore casuale (mulberry32) vive dentro lo stato
 * (state.rng), quindi stessa sequenza di azioni + stesso seed = stessa partita (replay e anti-cheat).
 * ATTENZIONE server: lo stato contiene informazioni nascoste (mazzi, mani, medaglie). Usa viewFor().
 *
 * Regole v2 (config.rulesVersion = 2): fazioni (state.players[p].faction), 2-6 giocatori (config.byPlayers),
 * personaggi con abilita' dogGuard / linkedPresence / forbiddenZones, affinita' di fazione, tram (state.tram),
 * 16 zone (state.activeZones: in 2 giocatori Pilastro e Borgo Panigale sono fuori gioco).
 */
const fs = require('fs');
const path = require('path');

const RES = ['sfoglia', 'mattoni', 'chip', 'vinile', 'crediti'];
const WAYS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

// ---------------------------------------------------------------------------
// Dati di gioco (caricati dai JSON in ../data, sostituibili con setData)
// ---------------------------------------------------------------------------
let DATA = null;

function readJson(dir, f) { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }

function loadData(dir) {
  const ch = readJson(dir, 'characters.json');
  return indexData({
    zones: readJson(dir, 'zones.json').zones,
    starter: ch.starter,
    characters: ch.characters,
    actions: readJson(dir, 'actions.json').cards,
    events: readJson(dir, 'events.json').events,
    config: readJson(dir, 'config.json'),
    factions: fs.existsSync(path.join(dir, 'factions.json')) ? readJson(dir, 'factions.json').factions : [],
  });
}

function indexData(d) {
  d.zoneById = {}; for (const z of d.zones) d.zoneById[z.id] = z;
  d.charById = {}; d.charById[d.starter.id] = d.starter;
  for (const c of d.characters) d.charById[c.id] = c;
  d.actionById = {}; for (const a of d.actions) d.actionById[a.id] = a;
  d.eventById = {}; for (const e of d.events) d.eventById[e.id] = e;
  d.factions = d.factions || [];
  d.factionById = {}; for (const f of d.factions) d.factionById[f.id] = f;
  // indice abilita' per tipo: abil[tipo][effetto] = params
  d.abil = {};
  for (const id of Object.keys(d.charById)) {
    d.abil[id] = {};
    for (const a of d.charById[id].abilities || []) d.abil[id][a.effect] = a.params || {};
  }
  // controllo di coerenza: adiacenze simmetriche
  for (const z of d.zones) for (const a of z.adjacent) {
    if (!d.zoneById[a] || !d.zoneById[a].adjacent.includes(z.id)) throw new Error('Adiacenza non simmetrica: ' + z.id + '-' + a);
  }
  return d;
}

function getData() { if (!DATA) DATA = loadData(path.join(__dirname, '..', 'data')); return DATA; }
function setData(d) { DATA = indexData(d); }
function reloadData(dir) { DATA = loadData(dir || path.join(__dirname, '..', 'data')); return DATA; }

// ---------------------------------------------------------------------------
// Utilita'
// ---------------------------------------------------------------------------
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function deepMerge(a, b) {
  for (const k of Object.keys(b || {})) {
    const bv = b[k];
    if (bv && typeof bv === 'object' && !Array.isArray(bv) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deepMerge(a[k], bv);
    else a[k] = clone(bv);
  }
  return a;
}
function fail(msg) { throw new Error('Azione illegale: ' + msg); }
function check(cond, msg) { if (!cond) fail(msg); }

// RNG mulberry32: lo stato del generatore e' s.rng (uint32)
function rand(s) {
  s.rng = (s.rng + 0x6D2B79F5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randInt(s, n) { return Math.floor(rand(s) * n); }
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = randInt(s, i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

function total(res) { let t = 0; for (const r of RES) t += res[r] || 0; return t; }
function canPay(res, cost) { for (const r of RES) if ((res[r] || 0) < (cost[r] || 0)) return false; return true; }
function pay(res, cost) { for (const r of RES) res[r] -= (cost[r] || 0); }
function gain(res, r, n) { res[r] = (res[r] || 0) + n; }
function costSize(cost) { let t = 0; for (const r of RES) t += cost[r] || 0; return t; }

const zdef = (id) => getData().zoneById[id];
const cdef = (type) => getData().charById[type];
const ab = (type, effect) => getData().abil[type][effect] || null;

function log(s, entry) { s.log.push(Object.assign({ turn: s.turn }, entry)); if (s.log.length > s.cfg.logMax) s.log.shift(); }

// ---------------------------------------------------------------------------
// Interrogazioni sul tabellone
// ---------------------------------------------------------------------------
function charsIn(s, z) { return s.chars.filter(c => c.zone === z); }
function countIn(s, z) { let n = 0; for (const c of s.chars) if (c.zone === z) n++; return n; }
/** Capienza effettiva: capienza stampata + bonus per numero di giocatori (config.byPlayers). */
function capacity(s, z) { return zdef(z).capacity + (z === zoneWithEffect('assembly') ? (s.cfg.piazzaCapacityBonus || 0) : (s.cfg.capacityBonus || 0)); }
function zoneFull(s, z) { return countIn(s, z) >= capacity(s, z); }
/** Zona in gioco con questo numero di giocatori? (config.inactiveZones[n]; state.activeZones) */
function zoneActive(s, z) { return !s.activeZones || s.activeZones.includes(z); }
/** Parametri del potere di fazione del giocatore p se e' di tipo effect, altrimenti null. */
function fpow(s, p, effect) {
  const f = getData().factionById[s.players[p].faction];
  if (!f || !f.power || f.power.effect !== effect) return null;
  // paramsByPlayers[n] sovrascrive i parametri base per quel numero di giocatori
  const over = f.power.paramsByPlayers && f.power.paramsByPlayers[String(s.n)];
  return over ? Object.assign({}, f.power.params || {}, over) : (f.power.params || {});
}
/** Il personaggio di tipo 'type' puo' stare nella zona? (Fighetto dei Colli: forbiddenZones) */
function typeAllowedIn(type, zid) { const fz = ab(type, 'forbiddenZones'); return !(fz && fz.zones.includes(zid)); }
/** La zona e' sorvegliata dal Cane di un avversario di p? (Punkabbestia: dogGuard) */
function dogGuarded(s, p, zid) { return s.chars.some(c => c.zone === zid && c.owner !== p && ab(c.type, 'dogGuard')); }
/** Il tram e' inaugurato e collega le due zone? */
function tramLinks(s, a, b) { return !!(s.tram && s.tram.open && s.cfg.tram.line.includes(a) && s.cfg.tram.line.includes(b) && zoneActive(s, a) && zoneActive(s, b)); }
/** Il Reno: da Casalecchio si scende gratis alle zone a valle. */
function riverFloat(c, to) { const z = zdef(c.zone); return !!(z.special && z.special.effect === 'river' && z.special.params.downstream.includes(to)); }
function ownChars(s, p) { return s.chars.filter(c => c.owner === p); }
function hasPresence(s, p, z) { return s.chars.some(c => c.owner === p && c.zone === z); }
function charByUid(s, uid) { return s.chars.find(c => c.uid === uid) || null; }
function zoneWithEffect(effect) {
  const D = getData();
  if (!D.effectZone) D.effectZone = {};
  if (!(effect in D.effectZone)) { const z = D.zones.find(x => x.special && x.special.effect === effect); D.effectZone[effect] = z ? z.id : null; }
  return D.effectZone[effect];
}

/** Tabella forza per zona: f[zona][giocatore], tie[zona][giocatore] (ha una Professoressa li'). */
function forzaTable(s) {
  const f = {}, tie = {};
  for (const z of getData().zones) { f[z.id] = new Array(s.n).fill(0); tie[z.id] = new Array(s.n).fill(false); }
  for (const c of s.chars) {
    f[c.zone][c.owner] += cdef(c.type).forza;
    if (ab(c.type, 'winsControlTies')) tie[c.zone][c.owner] = true;
  }
  // Poliamorosa: +amount Forza (solo controllo) in ogni zona adiacente dove il proprietario ha un altro personaggio
  for (const c of s.chars) {
    const lp = ab(c.type, 'linkedPresence'); if (!lp) continue;
    for (const adj of zdef(c.zone).adjacent) if (s.chars.some(o => o !== c && o.owner === c.owner && o.zone === adj)) f[adj][c.owner] += lp.amount;
  }
  return { f, tie };
}

/** Controllore di una zona: Forza strettamente maggiore e >= controlMinForza; parita' risolta dalla Professoressa. */
function controllerFrom(s, tbl, zid) {
  const z = zdef(zid);
  if (!z.controlVp) return null;
  const f = tbl.f[zid];
  let max = 0; for (const v of f) if (v > max) max = v;
  if (max < s.cfg.controlMinForza) return null;
  const tops = []; for (let p = 0; p < s.n; p++) if (f[p] === max) tops.push(p);
  if (tops.length === 1) return tops[0];
  const t2 = tops.filter(p => tbl.tie[zid][p]);
  return t2.length === 1 ? t2[0] : null;
}
function controller(s, zid) { return controllerFrom(s, forzaTable(s), zid); }

/** Punti vittoria di tutti i giocatori (incluse medaglie nascoste). */
function vpAll(s, tblIn) {
  const out = [];
  for (let p = 0; p < s.n; p++) out.push({ fama: 0, control: 0, tokens: s.players[p].vpTokens, hidden: s.players[p].hiddenVp, total: 0, zones: [] });
  for (const c of s.chars) {
    out[c.owner].fama += cdef(c.type).fama;
    const fz = ab(c.type, 'famaInZones');
    if (fz && fz.zones.includes(c.zone)) out[c.owner].fama += fz.amount;
  }
  const tbl = tblIn || forzaTable(s);
  for (const z of getData().zones) {
    const ctl = controllerFrom(s, tbl, z.id);
    if (ctl !== null) { out[ctl].control += z.controlVp; out[ctl].zones.push(z.id); }
  }
  for (const o of out) o.total = o.fama + o.control + o.tokens + o.hidden;
  return out;
}
function vp(s, p) { return vpAll(s)[p].total; }

/** Difesa di un giocatore in Piazza (assemblea) + bonus Corteo. */
function defenseOf(s, p) {
  return piazzaForce(s, p) + s.players[p].defenseBoost + factionDefense(s, p);
}
/** Forza + bonus Punkabbestia in Piazza (senza Corteo e senza potere di fazione). */
function piazzaForce(s, p) {
  const pz = zoneWithEffect('assembly');
  let d = 0;
  for (const c of s.chars) if (c.owner === p && c.zone === pz) {
    d += cdef(c.type).forza;
    const db = ab(c.type, 'defenseBonus'); if (db) d += db.amount;
  }
  return d;
}
/** Potere UCS (waveDefense): bonus se hai almeno un personaggio in Piazza. */
function factionDefense(s, p) {
  const wd = fpow(s, p, 'waveDefense');
  return wd && hasPresence(s, p, zoneWithEffect('assembly')) ? wd.amount : 0;
}
/** Forza dell'Ondata: base + perPlayer*n + growth*ondate gia' avvenute, con tetto threatMaxBase + threatMaxPerPlayer*n. */
function threatStrength(s) {
  const c = s.cfg;
  const raw = c.threatBase + c.threatPerPlayer * s.n + c.threatGrowth * s.attacks;
  return Math.min(raw, c.threatMaxBase + c.threatMaxPerPlayer * s.n);
}

/** Tasso di cambio migliore per cedere la risorsa r. */
function tradeRate(s, p, r) {
  let rate = s.cfg.bankRate;
  for (const c of s.chars) {
    if (c.owner !== p) continue;
    const z = zdef(c.zone);
    if (z.special && z.special.effect === 'tradeHub') rate = Math.min(rate, z.special.params.rate);
    const tz = ab(c.type, 'tradeZoneRate');
    if (tz && z.resource === r) rate = Math.min(rate, tz.rate);
  }
  const ft = fpow(s, p, 'tradeRate');
  if (ft && ft.resource === r && (!ft.perTurn || !s.turnState || s.turnState.factionTrades < ft.perTurn)) rate = Math.min(rate, ft.rate);
  return rate;
}
/** Tasso senza il potere di fazione (per sapere se lo scambio consuma l'uso per turno). */
function baseTradeRate(s, p, r) {
  let rate = s.cfg.bankRate;
  for (const c of s.chars) {
    if (c.owner !== p) continue;
    const z = zdef(c.zone);
    if (z.special && z.special.effect === 'tradeHub') rate = Math.min(rate, z.special.params.rate);
    const tz = ab(c.type, 'tradeZoneRate');
    if (tz && z.resource === r) rate = Math.min(rate, tz.rate);
  }
  return rate;
}

// ---------------------------------------------------------------------------
// Creazione partita
// ---------------------------------------------------------------------------
function createGame(config, seed) {
  const D = getData();
  const base = clone(D.config);
  const n0 = (config && config.numPlayers) || base.numPlayers;
  // override per numero di giocatori (config.byPlayers[n]), poi override del chiamante
  if (base.byPlayers && base.byPlayers[String(n0)]) deepMerge(base, base.byPlayers[String(n0)]);
  const cfg = deepMerge(base, config || {});
  const n = cfg.numPlayers;
  if (!(n >= cfg.minPlayers && n <= cfg.maxPlayers)) throw new Error('numPlayers deve essere tra ' + cfg.minPlayers + ' e ' + cfg.maxPlayers);
  const s = {
    game: 'bolognapunk2027', version: 2, rulesVersion: cfg.rulesVersion || 1,
    seed: (seed === undefined ? 1 : seed) >>> 0, rng: 0,
    cfg, n, vpTarget: cfg.vpTarget[String(n)],
    players: [], chars: [], nextUid: 1,
    market: [], charDeck: [], charDiscard: [],
    cardDeck: [], cardDiscard: [], eventDeck: [], eventDiscard: [],
    blocker: cfg.blockerStart, threat: 0, attacks: 0,
    phase: 'setup', setupOrder: [], setupIndex: 0,
    active: 0, round: 0, turn: 0, turnState: null, roundMods: { movesDelta: 0 },
    pending: [], lastRoll: null, lastEvent: null, lastAttack: null,
    winner: null, endReason: null, log: [],
    stats: { recruited: [], played: [], attacks: { won: 0, lost: 0 }, events: 0, pilgrimages: [] },
    tram: { progress: 0, open: false, openedRound: null },
  };
  // fazioni: config.factions in ordine di posto, altrimenti le prime n di factionsDefault
  const facs = (config && config.factions) || (cfg.factionsDefault || []).slice(0, n);
  if (D.factions.length) {
    if (facs.length !== n) throw new Error('config.factions deve avere ' + n + ' elementi');
    if (new Set(facs).size !== n) throw new Error('fazioni duplicate');
    for (const f of facs) if (!D.factionById[f]) throw new Error('fazione sconosciuta: ' + f);
  }
  s.rng = (s.seed ^ 0x9E3779B9) >>> 0;
  for (let p = 0; p < n; p++) {
    const res = {}; for (const r of RES) res[r] = cfg.startResources[r] || 0;
    const bonus = (cfg.seatBonus[String(n)] || [])[p] || {};
    for (const r of RES) res[r] += bonus[r] || 0;
    const faction = D.factions.length ? facs[p] : null;
    const fd = faction ? D.factionById[faction] : null;
    const fb = fd ? ((fd.startBonusByPlayers && fd.startBonusByPlayers[String(n)]) || fd.startBonus || {}) : {};
    for (const r of RES) res[r] += fb[r] || 0;
    s.players.push({ id: p, faction, res, hand: [], medals: [], hiddenVp: 0, vpTokens: 0, defenseBoost: 0, timeouts: 0, bot: false });
    s.stats.recruited.push({}); s.stats.played.push({}); s.stats.pilgrimages.push(0);
  }
  const inactive = (cfg.inactiveZones && cfg.inactiveZones[String(n)]) || [];
  s.activeZones = D.zones.map(z => z.id).filter(id => !inactive.includes(id));
  s.numbers = buildNumbers(s);
  for (const c of D.characters) for (let i = 0; i < c.copies + (cfg.extraCharacterCopies || 0); i++) s.charDeck.push(c.id);
  shuffle(s, s.charDeck);
  for (let i = 0; i < cfg.marketSize; i++) s.market.push(null);
  refillMarket(s);
  let k = 0;
  for (const a of D.actions) for (let i = 0; i < a.copies + (a.effect === 'vp' ? 0 : (cfg.extraActionCopies || 0)); i++) s.cardDeck.push({ uid: 'd' + (++k), type: a.id });
  shuffle(s, s.cardDeck);
  for (const e of D.events) for (let i = 0; i < e.copies; i++) s.eventDeck.push(e.id);
  shuffle(s, s.eventDeck);
  for (let p = 0; p < n; p++) {
    const f = s.players[p].faction ? D.factionById[s.players[p].faction] : null;
    for (let i = 0; i < ((f && f.startCards) || 0); i++) drawCard(s, p);
  }
  // ordine "a serpentina" per i Residenti iniziali: 0..n-1, n-1..0, ...
  for (let r = 0; r < cfg.starterCharacters; r++) {
    const seq = []; for (let p = 0; p < n; p++) seq.push(p);
    if (r % 2 === 1) seq.reverse();
    s.setupOrder.push(...seq);
  }
  s.active = s.setupOrder[0];
  return s;
}

/**
 * Gettoni numero. 'standard': quelli stampati in zones.json.
 * 'random': le coppie di gettoni (una coppia per risorsa, ogni coppia vale 6/36) vengono rimescolate tra le risorse
 * e, dentro la coppia, tra le due zone di quella risorsa. Ogni risorsa resta quindi a 6/36 di probabilita' per lancio.
 */
function buildNumbers(s) {
  const zones = getData().zones;
  const out = {}; for (const z of zones) out[z.id] = z.numbers.slice();
  if (s.cfg.board !== 'random') return out;
  const byRes = {}; for (const z of zones) if (z.resource) (byRes[z.resource] = byRes[z.resource] || []).push(z.id);
  // le risorse con lo stesso numero di zone si scambiano i gruppi di gettoni (ogni gruppo vale la stessa probabilita')
  const bySize = {};
  for (const r of Object.keys(byRes).sort()) (bySize[byRes[r].length] = bySize[byRes[r].length] || []).push(r);
  for (const size of Object.keys(bySize).sort()) {
    const res = bySize[size];
    const groups = res.map(r => byRes[r].map(id => out[id][0]));
    shuffle(s, groups);
    res.forEach((r, i) => { const g = shuffle(s, groups[i].slice()); byRes[r].forEach((id, k) => { out[id] = [g[k]]; }); });
  }
  return out;
}

function drawCharType(s) {
  if (!s.charDeck.length) { if (!s.charDiscard.length) return null; s.charDeck = shuffle(s, s.charDiscard); s.charDiscard = []; }
  return s.charDeck.pop();
}
/** Fine round: "il mercato gira". La carta nello slot 0 viene scartata, le altre scorrono a sinistra, si riempie l'ultimo slot. */
function rotateMarket(s) {
  if (!s.cfg.marketRotation || !s.market.length) return;
  const old = s.market.shift();
  if (old !== null) s.charDiscard.push(old);
  s.market.push(null);
  refillMarket(s);
}
function refillMarket(s) { for (let i = 0; i < s.market.length; i++) if (s.market[i] === null) s.market[i] = drawCharType(s); }

/** Pesca una Dritta. Le Medaglie vanno subito coperte (PV nascosti). Ritorna la carta o null. */
function drawCard(s, p) {
  const pl = s.players[p];
  if (pl.hand.length >= s.cfg.handLimit) return null;
  if (!s.cardDeck.length) { if (!s.cardDiscard.length) return null; s.cardDeck = shuffle(s, s.cardDiscard); s.cardDiscard = []; }
  const card = s.cardDeck.pop();
  const def = getData().actionById[card.type];
  if (def.effect === 'vp') { pl.medals.push(card); pl.hiddenVp += def.params.amount; }
  else pl.hand.push(card);
  return card;
}
function cardsAvailable(s) { return s.cardDeck.length + s.cardDiscard.length > 0; }

// ---------------------------------------------------------------------------
// Flusso di turno
// ---------------------------------------------------------------------------
function startTurn(s) {
  const p = s.active;
  let extra = 0;
  for (const c of s.chars) if (c.owner === p) { const em = ab(c.type, 'extraMove'); if (em) extra += em.amount; }
  const fm = fpow(s, p, 'extraMove'); if (fm) extra += fm.amount;
  for (const z of getData().zones) if (z.special && z.special.effect === 'motorValley' && hasPresence(s, p, z.id)) extra += z.special.params.extraMoves || 0;
  s.turn++;
  s.turnState = {
    movesLeft: Math.max(0, s.cfg.freeMovesPerTurn + s.roundMods.movesDelta + extra),
    cardsPlayed: 0, bought: [], refreshUsed: false, pilgrimages: 0, discount: 0, actions: 0, trades: 0, factionTrades: 0, moveIncomes: 0,
  };
  for (const c of s.chars) if (c.owner === p) { const ti = ab(c.type, 'turnIncome'); if (ti) gain(s.players[p].res, ti.resource, ti.amount); }
  s.phase = 'roll';
  // Rete di sicurezza "Ritorno a casa": chi ha meno di minCharacters personaggi piazza gratis un Residente
  const missing = s.cfg.minCharacters - ownChars(s, p).length;
  for (let i = 0; i < missing; i++) s.pending.push({ type: 'placeStarter', player: p });
  checkWin(s);
}

function checkWin(s) {
  if (s.phase === 'over' || s.phase === 'setup') return;
  const p = s.active;
  if (vp(s, p) >= s.vpTarget) { s.phase = 'over'; s.winner = p; s.endReason = 'vp'; log(s, { p, ev: 'win', vp: vp(s, p) }); }
}

function endTurn(s) {
  s.turnState = null;
  s.active = (s.active + 1) % s.n;
  if (s.active === 0) {
    s.threat += s.cfg.threatPerRound;
    checkAttack(s);
    s.round++;
    s.roundMods = { movesDelta: 0 };
    rotateMarket(s);
    advanceTram(s, s.cfg.tram ? s.cfg.tram.progressPerRound : 0);
    // "Countdown di Capodanno": dal round countdownStart il traguardo di PV scende di 1 a ogni nuovo round
    const cd = s.cfg.countdownStart[String(s.n)];
    if (cd && s.round >= cd) s.vpTarget = Math.max(s.cfg.vpTargetMin, s.vpTarget - 1);
    if (s.round > s.cfg.maxRounds) { finishByCap(s); return; }
  }
  startTurn(s);
}

/** Classifica con spareggi: PV, poi Fama, poi Forza totale sul tabellone, poi risorse, poi posto piu' alto. */
function ranking(s) {
  const v = vpAll(s);
  const arr = [];
  for (let p = 0; p < s.n; p++) {
    let forza = 0; for (const c of s.chars) if (c.owner === p) forza += cdef(c.type).forza;
    arr.push({ p, vp: v[p].total, fama: v[p].fama, forza, res: total(s.players[p].res) });
  }
  arr.sort((a, b) => b.vp - a.vp || b.fama - a.fama || b.forza - a.forza || b.res - a.res || b.p - a.p);
  return arr;
}
function finishByCap(s) { s.phase = 'over'; s.winner = ranking(s)[0].p; s.endReason = 'cap'; }

// ---------------------------------------------------------------------------
// Produzione, 7, Cantiere, eventi, minaccia
// ---------------------------------------------------------------------------
function produceZone(s, zid) {
  const z = zdef(zid);
  if (!z.resource) return;
  const blocked = s.blocker === zid;
  const got = new Array(s.n).fill(false);
  for (const c of s.chars) {
    if (c.zone !== zid) continue;
    let amt = 1;
    const pb = ab(c.type, 'prodBonus'); if (pb && pb.resource === z.resource) amt += pb.amount;
    if (blocked) {
      const ib = ab(c.type, 'ignoreBlocker');
      if (ib) amt += ib.bonus || 0;
      else if (!fpow(s, c.owner, 'ignoreBlockerAll')) amt = 0;
    }
    if (amt > 0) { gain(s.players[c.owner].res, z.resource, amt); got[c.owner] = true; }
  }
  // potere Confraternita del Mattarello (zoneProdBonus): +1 una volta per zona che produce per te
  for (let p = 0; p < s.n; p++) if (got[p]) { const zb = fpow(s, p, 'zoneProdBonus'); if (zb && zb.resource === z.resource) gain(s.players[p].res, z.resource, zb.amount); }
  if (!blocked && s.cfg.controlProdBonus) {
    const ctl = controller(s, zid);
    if (ctl !== null) gain(s.players[ctl].res, z.resource, s.cfg.controlProdBonus);
  }
}

function roll(s) {
  const d1 = 1 + randInt(s, 6), d2 = 1 + randInt(s, 6), sum = d1 + d2;
  s.lastRoll = { d1, d2, sum };
  log(s, { p: s.active, ev: 'roll', sum });
  s.phase = 'main';
  if (sum !== 7) {
    const p = s.active;
    const before = total(s.players[p].res);
    for (const z of getData().zones) if (s.numbers[z.id].includes(sum)) produceZone(s, z.id);
    const orb = fpow(s, p, 'ownRollBonus');
    if (orb && total(s.players[p].res) > before) gain(s.players[p].res, orb.resource, orb.amount);
    return;
  }
  // 7: osteria del Pratello, scarti, Cantiere, evento
  for (const z of getData().zones) {
    const si = z.special && (z.special.effect === 'sevenIncome' ? z.special.params : (z.special.params && z.special.params.sevenIncome));
    if (!si) continue;
    for (let p = 0; p < s.n; p++) if (hasPresence(s, p, z.id)) for (let i = 0; i < si.amount; i++) {
      gain(s.players[p].res, si.resource === 'least' ? leastHeld(s.players[p].res) : si.resource, 1);
    }
  }
  for (let i = 0; i < s.n; i++) {
    const p = (s.active + i) % s.n;
    const t = total(s.players[p].res);
    if (t > s.cfg.discardThreshold) s.pending.push({ type: 'discard', player: p, count: Math.floor(t / 2) });
  }
  s.pending.push({ type: 'moveBlocker', player: s.active });
  s.pending.push({ type: 'event' });
  drainPending(s);
}

/** Risolve gli elementi automatici in testa alla coda (eventi). */
function drainPending(s) {
  while (s.pending.length && s.pending[0].type === 'event') {
    s.pending.shift();
    drawEvent(s);
    if (s.phase === 'over') return;
  }
}

function blockerTargets(s) {
  return getData().zones.filter(z => z.id !== s.blocker && z.resource && zoneActive(s, z.id) && !s.chars.some(c => c.zone === z.id && ab(c.type, 'blockerImmune'))).map(z => z.id);
}
function victimsAt(s, p, zid) {
  const v = [];
  for (let q = 0; q < s.n; q++) if (q !== p && hasPresence(s, q, zid) && total(s.players[q].res) > 0) v.push(q);
  return v;
}
function checkBlockerMove(s, p, zone, victim) {
  check(blockerTargets(s).includes(zone), 'zona non valida per il Cantiere');
  const vs = victimsAt(s, p, zone);
  if (vs.length) check(vs.includes(victim), 'vittima non valida');
  else check(victim === null || victim === undefined, 'nessuna vittima possibile');
}
function doBlockerMove(s, p, zone, victim) {
  s.blocker = zone;
  if (victim !== null && victim !== undefined) {
    const vr = s.players[victim].res;
    const bag = []; for (const r of RES) for (let i = 0; i < vr[r]; i++) bag.push(r);
    const r = bag[randInt(s, bag.length)];
    vr[r]--; gain(s.players[p].res, r, 1);
    log(s, { p, ev: 'steal', from: victim });
  }
  log(s, { p, ev: 'blocker', zone });
}

function drawEvent(s) {
  if (!s.eventDeck.length) { s.eventDeck = shuffle(s, s.eventDiscard); s.eventDiscard = []; }
  const id = s.eventDeck.pop();
  s.eventDiscard.push(id);
  s.lastEvent = id; s.stats.events++;
  const e = getData().eventById[id];
  const P = e.params || {};
  log(s, { ev: 'event', id });
  switch (e.effect) {
    case 'produceZones': for (const z of P.zones) produceZone(s, z); break;
    case 'threatAdvance': s.threat += P.amount; checkAttack(s); break;
    case 'threatRetreat': s.threat = Math.max(0, s.threat - P.amount); break;
    case 'piazzaVp': {
      const d = []; for (let p = 0; p < s.n; p++) d.push(piazzaForce(s, p));
      const max = Math.max(...d);
      if (max > 0 && d.filter(x => x === max).length === 1) s.players[d.indexOf(max)].vpTokens += P.amount;
      break;
    }
    case 'catchUp': {
      const v = vpAll(s).map(x => x.total); const min = Math.min(...v);
      for (let p = 0; p < s.n; p++) if (v[p] === min) for (let i = 0; i < P.amount; i++) {
        const res = s.players[p].res;
        let best = RES[0]; for (const r of RES) if (res[r] < res[best]) best = r;
        res[best]++;
      }
      break;
    }
    case 'loseHalf': for (const pl of s.players) pl.res[P.resource] -= Math.floor(pl.res[P.resource] / 2); break;
    case 'movesModifier':
      s.roundMods.movesDelta += P.delta;
      if (s.turnState) s.turnState.movesLeft = Math.max(0, s.turnState.movesLeft + P.delta);
      break;
    case 'refreshMarket':
      for (let i = 0; i < s.market.length; i++) if (s.market[i] !== null) { s.charDiscard.push(s.market[i]); s.market[i] = null; }
      refillMarket(s); break;
    case 'allGain': for (const pl of s.players) gain(pl.res, P.resource, P.amount); break;
    case 'resetBlocker': s.blocker = P.zone; break;
    case 'tramProgress': advanceTram(s, P.amount); break;
    case 'zoneShowdown': {
      const f = new Array(s.n).fill(0);
      for (const c of s.chars) if (c.zone === P.zone) f[c.owner] += cdef(c.type).forza;
      const max = Math.max(...f);
      const top = max > 0 && f.filter(x => x === max).length === 1 ? f.indexOf(max) : null;
      if (top !== null) s.players[top].vpTokens += P.vp;
      for (let p = 0; p < s.n; p++) if (p !== top && f[p] > 0) gain(s.players[p].res, P.consolation.resource, P.consolation.amount);
      break;
    }
    case 'presenceGain':
      for (let p = 0; p < s.n; p++) if (hasPresence(s, p, P.zone)) for (let i = 0; i < P.amount; i++) {
        gain(s.players[p].res, P.resource === 'least' ? leastHeld(s.players[p].res) : P.resource, 1);
      }
      break;
    case 'blockerAlongLine': {
      const line = s.cfg.tram.line;
      const i = line.indexOf(s.blocker);
      // prossima zona della linea che produce e non e' protetta da una Vigilessa
      for (let k = 1; k <= line.length; k++) {
        const z = line[(i + k + line.length) % line.length];
        if (zdef(z).resource && !s.chars.some(c => c.zone === z && ab(c.type, 'blockerImmune'))) { s.blocker = z; break; }
      }
      break;
    }
    default: throw new Error('Effetto evento sconosciuto: ' + e.effect);
  }
}

/** Lavori del tram: avanzano a ogni fine round e con gli eventi; al traguardo il tram viene inaugurato (per sempre). */
function advanceTram(s, amount) {
  if (!s.cfg.tram || !s.tram || s.tram.open || !amount) return;
  s.tram.progress = Math.max(0, s.tram.progress + amount);
  const target = s.cfg.tram.target[String(s.n)];
  if (s.tram.progress >= target) {
    s.tram.progress = target; s.tram.open = true; s.tram.openedRound = s.round;
    log(s, { ev: 'tramOpen' });
  }
}

function checkAttack(s) { if (s.threat >= s.cfg.threatThreshold) resolveAttack(s); }

/** Ondata di Gentrificazione: confronto Difesa totale in Piazza contro Forza della minaccia. */
function resolveAttack(s) {
  const S = threatStrength(s);
  const d = []; for (let p = 0; p < s.n; p++) d.push(defenseOf(s, p));
  const D = d.reduce((a, b) => a + b, 0);
  const res = { strength: S, defense: D, perPlayer: d.slice(), success: D >= S, defender: null, evicted: [] };
  const pz = zoneWithEffect('assembly');
  if (res.success) {
    const max = Math.max(...d);
    const tops = []; for (let p = 0; p < s.n; p++) if (d[p] === max) tops.push(p);
    if (tops.length === 1) { s.players[tops[0]].vpTokens += s.cfg.defenderVp; res.defender = tops[0]; }
    else for (const p of tops) if (d[p] > 0) drawCard(s, p);
    s.stats.attacks.won++;
  } else {
    const min = Math.min(...d);
    for (let p = 0; p < s.n; p++) {
      if (d[p] !== min) continue;
      // chi ha al massimo evictionProtected personaggi non perde nulla
      if (ownChars(s, p).length <= s.cfg.evictionProtected) continue;
      const cand = s.chars.filter(c => c.owner === p && c.zone !== pz);
      if (!cand.length) continue;
      // mostFamous: si perde il personaggio con piu' Fama (poi Forza, poi reclutato per ultimo)
      // leastFamous: quello con meno Fama (poi meno Forza, poi reclutato per ultimo)
      const sign = s.cfg.eviction === 'leastFamous' ? -1 : 1;
      cand.sort((a, b) => sign * (cdef(b.type).fama - cdef(a.type).fama) || sign * (cdef(b.type).forza - cdef(a.type).forza) || b.uid - a.uid);
      const lost = cand[0];
      s.chars = s.chars.filter(c => c.uid !== lost.uid);
      if (lost.type !== getData().starter.id) s.charDiscard.push(lost.type);
      res.evicted.push({ player: p, type: lost.type, zone: lost.zone });
    }
    s.stats.attacks.lost++;
  }
  for (const pl of s.players) pl.defenseBoost = 0;
  s.threat = 0; s.attacks++;
  s.lastAttack = res;
  log(s, { ev: 'attack', success: res.success, S, D });
}

// ---------------------------------------------------------------------------
// Predicati di legalita' (condivisi da legalActions e applyAction)
// ---------------------------------------------------------------------------
function canPlaceRecruit(s, p, zid, type) {
  const z = zdef(zid);
  if (!z || !zoneActive(s, zid) || zoneFull(s, zid) || dogGuarded(s, p, zid)) return false;
  if (type && !typeAllowedIn(type, zid)) return false;
  const mine = ownChars(s, p);
  if (!mine.length) return true;
  if (z.special && z.special.params && z.special.params.arrival) return true;
  for (const c of mine) if (c.zone === zid || zdef(c.zone).adjacent.includes(zid)) return true;
  return false;
}
function canPlaceStarter(s, p, zid) { const z = zdef(zid); return !!(z && z.resource && zoneActive(s, zid) && !zoneFull(s, zid) && !hasPresence(s, p, zid)); }
/** Costo effettivo di un reclutamento per p: costo stampato meno sconto Bando e affinita' di fazione. */
function recruitPaymentFor(s, p, type) {
  const d = cdef(type);
  const aff = d.affinity && d.affinity.factions.includes(s.players[p].faction) ? d.affinity.discount : 0;
  return recruitPayment(s.players[p].res, d.cost, (s.turnState ? s.turnState.discount : 0) + aff);
}
/** Pagamento effettivo con lo sconto del Bando: prima si abbuonano le unita' che non puoi pagare, poi le altre in ordine. */
function recruitPayment(res, cost, discount) {
  const pc = {}; for (const r of RES) pc[r] = cost[r] || 0;
  let d = discount;
  for (const r of RES) while (d > 0 && pc[r] > 0 && (res[r] || 0) < pc[r]) { pc[r]--; d--; }
  for (const r of RES) while (d > 0 && pc[r] > 0) { pc[r]--; d--; }
  return pc;
}
function canMove(s, p, c, to) {
  if (!c || c.owner !== p || !zdef(to) || !zoneActive(s, to) || to === c.zone || zoneFull(s, to)) return false;
  const from = zdef(c.zone);
  if (!typeAllowedIn(c.type, to) || dogGuarded(s, p, to)) return false;
  const free = from.adjacent.includes(to) || !!ab(c.type, 'moveAnywhere') || !!(from.special && from.special.effect === 'transit' && from.special.params.moveAnywhere) || tramLinks(s, c.zone, to)
    || !!(from.special && from.special.effect === 'motorValley' && zoneDistance(c.zone, to) <= (from.special.params.reach || 1))
    || riverFloat(c, to);
  if (!free) return false;
  if (riverFloat(c, to)) return true;
  return s.turnState.movesLeft > 0 || canPay(s.players[p].res, s.cfg.extraMoveCost);
}
function canPilgrimage(s, p) {
  const z = zoneWithEffect('pilgrimage');
  return hasPresence(s, p, z) && s.turnState.pilgrimages < s.cfg.pilgrimagePerTurn && canPay(s.players[p].res, s.cfg.pilgrimageCost);
}
/** Costo di una Dritta per p (potere Goliardi: cardCost). */
function cardCostFor(s, p) { const cc = fpow(s, p, 'cardCost'); return cc ? cc.cost : s.cfg.cardCost; }
function canBuyCard(s, p) {
  const pl = s.players[p];
  return pl.hand.length < s.cfg.handLimit && cardsAvailable(s) && canPay(pl.res, cardCostFor(s, p));
}

/** Valida i parametri di una carta Dritta. */
function checkCardParams(s, p, def, a) {
  const P = def.params || {};
  switch (def.effect) {
    case 'swap': {
      const x = charByUid(s, a.a), y = charByUid(s, a.b);
      check(x && y && x.uid !== y.uid, 'personaggi non validi');
      check(x.zone !== y.zone, 'i personaggi devono essere in zone diverse');
      check(typeAllowedIn(x.type, y.zone) && typeAllowedIn(y.type, x.zone), 'il Fighetto non ci va');
      if (P.scope === 'own') check(x.owner === p && y.owner === p, 'devono essere tuoi');
      if (P.bonusResource) check(RES.includes(a.resource), 'risorsa bonus mancante');
      return;
    }
    case 'moveCharacter': {
      const c = charByUid(s, a.char);
      check(c && c.owner === p, 'personaggio non tuo');
      check(zdef(a.to) && zoneActive(s, a.to) && a.to !== c.zone && !zoneFull(s, a.to) && typeAllowedIn(c.type, a.to) && !dogGuarded(s, p, a.to), 'destinazione non valida');
      return;
    }
    case 'moveBlocker':
      if (P.adjacentOnly) check(zdef(s.blocker).adjacent.includes(a.zone), 'la Deviazione va in una zona adiacente');
      if (P.steal === false) { check(blockerTargets(s).includes(a.zone), 'zona non valida per il Cantiere'); check(a.victim === null || a.victim === undefined, 'la Deviazione non ruba'); }
      else checkBlockerMove(s, p, a.zone, a.victim);
      return;
    case 'gainResources':
      check(Array.isArray(a.resources) && a.resources.length === P.amount && a.resources.every(r => RES.includes(r)), 'risorse non valide'); return;
    case 'monopoly': check(RES.includes(a.resource), 'risorsa non valida'); return;
    case 'recruitDiscount': case 'threatDelay': case 'defenseBoost': case 'extraMoves': return;
    default: fail('carta non giocabile');
  }
}

// ---------------------------------------------------------------------------
// applyAction
// ---------------------------------------------------------------------------
function applyAction(state, action) {
  const s = clone(state);
  step(s, action);
  return s;
}

/** Variante che MUTA lo stato (usata dal simulatore per velocita'). */
function applyActionInPlace(s, action) { step(s, action); return s; }

function step(s, a) {
  check(a && typeof a.type === 'string', 'azione senza tipo');
  check(s.phase !== 'over', 'partita finita');
  const p = a.player;
  check(Number.isInteger(p) && p >= 0 && p < s.n, 'giocatore non valido');

  // 1) decisioni in sospeso (scarti dopo il 7, Cantiere)
  if (s.pending.length) {
    const pd = s.pending[0];
    check(pd.player === p && pd.type === a.type, 'in attesa di ' + pd.type + ' dal giocatore ' + pd.player);
    if (a.type === 'placeStarter') {
      check(canPlaceStarter(s, p, a.zone), 'zona non valida per il Residente');
      s.chars.push({ uid: s.nextUid++, type: getData().starter.id, owner: p, zone: a.zone });
      s.pending.shift();
    } else if (a.type === 'discard') {
      check(RES.includes(a.resource) && s.players[p].res[a.resource] > 0, 'non hai quella risorsa');
      s.players[p].res[a.resource]--;
      pd.count--;
      if (pd.count <= 0) s.pending.shift();
    } else if (a.type === 'moveBlocker') {
      checkBlockerMove(s, p, a.zone, a.victim === undefined ? null : a.victim);
      doBlockerMove(s, p, a.zone, a.victim === undefined ? null : a.victim);
      s.pending.shift();
    }
    s.players[p].timeouts = a.auto ? s.players[p].timeouts + 1 : 0;
    drainPending(s);
    checkWin(s);
    return;
  }

  check(p === s.active, 'non e\' il tuo turno');
  s.players[p].timeouts = a.auto ? s.players[p].timeouts + 1 : 0;

  // 2) preparazione
  if (s.phase === 'setup') {
    check(a.type === 'placeStarter', 'in preparazione puoi solo piazzare i Residenti');
    const z = zdef(a.zone);
    check(canPlaceStarter(s, p, a.zone), 'zona non valida per il Residente');
    s.chars.push({ uid: s.nextUid++, type: getData().starter.id, owner: p, zone: a.zone });
    const placed = ownChars(s, p).length;
    if (placed === s.cfg.starterCharacters && s.cfg.setupSecondPlacementIncome) gain(s.players[p].res, z.resource, s.cfg.setupSecondPlacementIncome);
    s.setupIndex++;
    if (s.setupIndex >= s.setupOrder.length) { s.active = 0; s.round = 1; startTurn(s); }
    else s.active = s.setupOrder[s.setupIndex];
    return;
  }

  // 3) lancio dei dadi
  if (s.phase === 'roll') {
    check(a.type === 'roll', 'devi prima lanciare i dadi');
    roll(s);
    checkWin(s);
    return;
  }

  // 4) fase principale
  const ts = s.turnState;
  const pl = s.players[p];
  if (a.type !== 'endTurn') check(ts.actions < s.cfg.maxActionsPerTurn, 'troppe azioni in questo turno');
  ts.actions++;
  switch (a.type) {
    case 'endTurn': endTurn(s); return;

    case 'recruit': {
      const type = s.market[a.slot];
      check(Number.isInteger(a.slot) && type, 'slot del mercato vuoto');
      check(ownChars(s, p).length < s.cfg.maxCharactersOnBoard, 'hai gia\' il massimo di personaggi');
      check(canPlaceRecruit(s, p, a.zone, type), 'zona non valida per il reclutamento');
      const payment = recruitPaymentFor(s, p, type);
      check(canPay(pl.res, payment), 'risorse insufficienti');
      pay(pl.res, payment);
      ts.discount = 0;
      s.chars.push({ uid: s.nextUid++, type, owner: p, zone: a.zone });
      s.market[a.slot] = null; refillMarket(s);
      s.stats.recruited[p][type] = (s.stats.recruited[p][type] || 0) + 1;
      const od = ab(type, 'onRecruitDraw'); if (od) for (let i = 0; i < od.amount; i++) drawCard(s, p);
      const em = ab(type, 'extraMove'); if (em) ts.movesLeft += em.amount;
      log(s, { p, ev: 'recruit', type, zone: a.zone });
      break;
    }
    case 'move': {
      const c = charByUid(s, a.char);
      check(canMove(s, p, c, a.to), 'spostamento non valido');
      if (riverFloat(c, a.to)) { /* il Reno porta gratis */ } else if (ts.movesLeft > 0) ts.movesLeft--; else pay(pl.res, s.cfg.extraMoveCost);
      c.zone = a.to;
      const mi = fpow(s, p, 'moveIncome');
      if (mi && ts.moveIncomes < (mi.perTurn || 1) && zdef(a.to).resource && (!mi.requireOpponent || s.chars.some(o => o.zone === a.to && o.owner !== p)) && (!mi.requireNewZone || !s.chars.some(o => o.zone === a.to && o.owner === p && o !== c))) { gain(pl.res, zdef(a.to).resource, mi.amount); ts.moveIncomes++; }
      break;
    }
    case 'dismiss': {
      const c = charByUid(s, a.char);
      check(c && c.owner === p, 'personaggio non tuo');
      s.chars = s.chars.filter(x => x.uid !== c.uid);
      if (c.type !== getData().starter.id) s.charDiscard.push(c.type);
      break;
    }
    case 'trade': {
      check(RES.includes(a.give) && RES.includes(a.get) && a.give !== a.get, 'scambio non valido');
      const rate = tradeRate(s, p, a.give);
      check(pl.res[a.give] >= rate, 'risorse insufficienti per lo scambio');
      if (rate < baseTradeRate(s, p, a.give)) ts.factionTrades++;
      pl.res[a.give] -= rate; pl.res[a.get]++; ts.trades++;
      break;
    }
    case 'buyCard': {
      check(canBuyCard(s, p), 'non puoi comprare una Dritta');
      pay(pl.res, cardCostFor(s, p));
      const card = drawCard(s, p);
      if (card) ts.bought.push(card.uid);
      break;
    }
    case 'playCard': {
      check(ts.cardsPlayed < s.cfg.cardsPlayablePerTurn, 'hai gia\' giocato una Dritta');
      const idx = pl.hand.findIndex(c => c.uid === a.card);
      check(idx >= 0, 'carta non in mano');
      check(!ts.bought.includes(a.card), 'non puoi giocare una carta comprata in questo turno');
      const card = pl.hand[idx];
      const def = getData().actionById[card.type];
      checkCardParams(s, p, def, a);
      pl.hand.splice(idx, 1); s.cardDiscard.push(card); ts.cardsPlayed++;
      s.stats.played[p][card.type] = (s.stats.played[p][card.type] || 0) + 1;
      resolveCard(s, p, def, a);
      const cpi = fpow(s, p, 'cardPlayIncome');
      if (cpi) for (let i = 0; i < cpi.amount; i++) gain(pl.res, leastHeld(pl.res), 1);
      log(s, { p, ev: 'card', type: card.type });
      break;
    }
    case 'pilgrimage': {
      check(canPilgrimage(s, p), 'pellegrinaggio non possibile');
      pay(pl.res, s.cfg.pilgrimageCost);
      pl.vpTokens++; ts.pilgrimages++; s.stats.pilgrimages[p]++;
      break;
    }
    case 'refreshMarket': {
      check(!ts.refreshUsed && canPay(pl.res, s.cfg.refreshMarketCost), 'non puoi rinnovare il mercato');
      pay(pl.res, s.cfg.refreshMarketCost);
      ts.refreshUsed = true;
      for (let i = 0; i < s.market.length; i++) if (s.market[i] !== null) { s.charDiscard.push(s.market[i]); s.market[i] = null; }
      refillMarket(s);
      break;
    }
    default: fail('tipo di azione sconosciuto: ' + a.type);
  }
  checkWin(s);
}

function resolveCard(s, p, def, a) {
  const P = def.params || {};
  const pl = s.players[p];
  switch (def.effect) {
    case 'swap': {
      const x = charByUid(s, a.a), y = charByUid(s, a.b);
      const t = x.zone; x.zone = y.zone; y.zone = t;
      if (P.bonusResource) gain(pl.res, a.resource, P.bonusResource);
      break;
    }
    case 'moveCharacter': charByUid(s, a.char).zone = a.to; break;
    case 'moveBlocker':
      doBlockerMove(s, p, a.zone, P.steal === false || a.victim === undefined ? null : a.victim);
      if (P.gain) for (const r of RES) if (P.gain[r]) gain(pl.res, r, P.gain[r]);
      break;
    case 'gainResources': for (const r of a.resources) gain(pl.res, r, 1); break;
    case 'monopoly':
      for (let q = 0; q < s.n; q++) if (q !== p) {
        const k = Math.min(P.amount, s.players[q].res[a.resource]);
        s.players[q].res[a.resource] -= k; gain(pl.res, a.resource, k);
      }
      break;
    case 'recruitDiscount': s.turnState.discount += P.amount; break;
    case 'threatDelay': s.threat = Math.max(0, s.threat - P.amount); break;
    case 'defenseBoost': pl.defenseBoost += P.amount; break;
    case 'extraMoves':
      s.turnState.movesLeft += P.amount;
      if (P.gain) for (const r of RES) if (P.gain[r]) gain(pl.res, r, P.gain[r]);
      break;
    default: throw new Error('Effetto carta sconosciuto: ' + def.effect);
  }
}

// ---------------------------------------------------------------------------
// legalActions: elenco COMPLETO delle azioni legali (per UI, validazione, bot generici)
// ---------------------------------------------------------------------------
function legalActions(s, p) {
  const out = [];
  if (s.phase === 'over') return out;
  const zones = getData().zones;
  if (s.pending.length) {
    const pd = s.pending[0];
    if (pd.player !== p) return out;
    if (pd.type === 'placeStarter') { for (const z of zones) if (canPlaceStarter(s, p, z.id)) out.push({ type: 'placeStarter', player: p, zone: z.id }); }
    else if (pd.type === 'discard') { for (const r of RES) if (s.players[p].res[r] > 0) out.push({ type: 'discard', player: p, resource: r }); }
    else if (pd.type === 'moveBlocker') pushBlockerOptions(s, p, out, { type: 'moveBlocker', player: p });
    return out;
  }
  if (p !== s.active) return out;
  if (s.phase === 'setup') {
    for (const z of zones) if (canPlaceStarter(s, p, z.id)) out.push({ type: 'placeStarter', player: p, zone: z.id });
    return out;
  }
  if (s.phase === 'roll') return [{ type: 'roll', player: p }];
  const ts = s.turnState, pl = s.players[p];
  out.push({ type: 'endTurn', player: p });
  if (ts.actions >= s.cfg.maxActionsPerTurn) return out;
  // reclutamento
  if (ownChars(s, p).length < s.cfg.maxCharactersOnBoard) {
    for (let i = 0; i < s.market.length; i++) {
      const t = s.market[i]; if (!t) continue;
      if (!canPay(pl.res, recruitPaymentFor(s, p, t))) continue;
      for (const z of zones) if (canPlaceRecruit(s, p, z.id, t)) out.push({ type: 'recruit', player: p, slot: i, zone: z.id });
    }
  }
  // spostamenti
  for (const c of ownChars(s, p)) for (const z of zones) if (canMove(s, p, c, z.id)) out.push({ type: 'move', player: p, char: c.uid, to: z.id });
  for (const c of ownChars(s, p)) out.push({ type: 'dismiss', player: p, char: c.uid });
  for (const g of RES) { const rate = tradeRate(s, p, g); if (pl.res[g] >= rate) for (const r of RES) if (r !== g) out.push({ type: 'trade', player: p, give: g, get: r }); }
  if (canBuyCard(s, p)) out.push({ type: 'buyCard', player: p });
  if (canPilgrimage(s, p)) out.push({ type: 'pilgrimage', player: p });
  if (!ts.refreshUsed && canPay(pl.res, s.cfg.refreshMarketCost)) out.push({ type: 'refreshMarket', player: p });
  // carte Dritta
  if (ts.cardsPlayed < s.cfg.cardsPlayablePerTurn) {
    const seen = new Set();
    for (const card of pl.hand) {
      if (ts.bought.includes(card.uid) || seen.has(card.type)) continue;
      seen.add(card.type);
      const def = getData().actionById[card.type], P = def.params || {};
      const base = { type: 'playCard', player: p, card: card.uid };
      switch (def.effect) {
        case 'swap':
          for (const x of s.chars) for (const y of s.chars) {
            if (x.uid >= y.uid || x.zone === y.zone) continue;
            if (!typeAllowedIn(x.type, y.zone) || !typeAllowedIn(y.type, x.zone)) continue;
            if (P.scope === 'own' && (x.owner !== p || y.owner !== p)) continue;
            if (P.bonusResource) for (const r of RES) out.push(Object.assign({}, base, { a: x.uid, b: y.uid, resource: r }));
            else out.push(Object.assign({}, base, { a: x.uid, b: y.uid }));
          }
          break;
        case 'moveCharacter':
          for (const c of ownChars(s, p)) for (const z of zones) if (z.id !== c.zone && zoneActive(s, z.id) && !zoneFull(s, z.id) && typeAllowedIn(c.type, z.id) && !dogGuarded(s, p, z.id)) out.push(Object.assign({}, base, { char: c.uid, to: z.id }));
          break;
        case 'moveBlocker':
          if (P.steal === false) { for (const z of blockerTargets(s)) if (!P.adjacentOnly || zdef(s.blocker).adjacent.includes(z)) out.push(Object.assign({}, base, { zone: z, victim: null })); }
          else pushBlockerOptions(s, p, out, base);
          break;
        case 'gainResources':
          for (let i = 0; i < RES.length; i++) for (let j = i; j < RES.length; j++) out.push(Object.assign({}, base, { resources: [RES[i], RES[j]] }));
          break;
        case 'monopoly': for (const r of RES) out.push(Object.assign({}, base, { resource: r })); break;
        default: out.push(base);
      }
    }
  }
  return out;
}
function pushBlockerOptions(s, p, out, base) {
  for (const z of blockerTargets(s)) {
    const vs = victimsAt(s, p, z);
    if (!vs.length) out.push(Object.assign({}, base, { zone: z, victim: null }));
    else for (const v of vs) out.push(Object.assign({}, base, { zone: z, victim: v }));
  }
}

function isOver(s) { return s.phase === 'over'; }

function scores(s) {
  const v = vpAll(s);
  const rank = ranking(s).map(r => r.p);
  return v.map((x, p) => ({
    player: p, faction: s.players[p].faction, vp: x.total, publicVp: x.total - x.hidden, fama: x.fama, control: x.control, tokens: x.tokens,
    hidden: x.hidden, zones: x.zones, characters: ownChars(s, p).length, resources: total(s.players[p].res),
    rank: rank.indexOf(p) + 1, winner: s.winner === p,
  }));
}

/** Vista filtrata per un giocatore (o spettatore se playerId null): nasconde mazzi, mani altrui e medaglie. */
function viewFor(s, playerId) {
  const v = clone(s);
  delete v.rng; delete v.seed;
  v.charDeck = v.charDeck.length; v.cardDeck = v.cardDeck.length; v.eventDeck = v.eventDeck.length;
  v.players.forEach((pl, p) => {
    if (p !== playerId) { pl.hand = pl.hand.length; pl.medals = pl.medals.length; pl.hiddenVp = null; }
  });
  return v;
}

/** Azione automatica allo scadere del timer (o per giocatore disconnesso). */
function timeoutAction(s, p) {
  if (s.phase === 'over') return null;
  if (s.pending.length) {
    const pd = s.pending[0];
    if (pd.player !== p) return null;
    if (pd.type === 'discard') return { type: 'discard', player: p, resource: mostAbundant(s.players[p].res), auto: true };
    return Object.assign(botMove(s, p), { auto: true });
  }
  if (p !== s.active) return null;
  if (s.phase === 'setup' || s.phase === 'roll') return Object.assign(botMove(s, p), { auto: true });
  return { type: 'endTurn', player: p, auto: true };
}
function mostAbundant(res) { let b = RES[0]; for (const r of RES) if (res[r] > res[b]) b = r; return b; }

// ---------------------------------------------------------------------------
// BOT euristico
// ---------------------------------------------------------------------------
/** Profili di peso. 'bilanciato' e' il bot standard. */
const PROFILES = {
  bilanciato: { vp: 3.0, opp: 0.6, prod: 7, defense: 1.0, pilgrim: 1.0, cards: 1.0, save: 0.6 },
  costruttore: { vp: 3.0, opp: 0.4, prod: 10, defense: 0.7, pilgrim: 0.4, cards: 0.5, save: 0.8 },
  pellegrino: { vp: 3.0, opp: 0.5, prod: 6, defense: 0.8, pilgrim: 2.2, cards: 1.6, save: 0.5 },
  difensore: { vp: 3.0, opp: 0.8, prod: 6, defense: 2.2, pilgrim: 0.8, cards: 1.0, save: 0.6 },
};

function zoneProb(s, zid) { let w = 0; for (const n of s.numbers[zid]) w += WAYS[n] || 0; return w / 36; }

/** Reddito atteso per lancio di dado del giocatore p. */
function expectedIncome(s, p, tbl) {
  let inc = 0;
  for (const c of s.chars) {
    if (c.owner !== p) continue;
    const z = zdef(c.zone);
    if (z.resource) {
      let amt = 1; const pb = ab(c.type, 'prodBonus'); if (pb && pb.resource === z.resource) amt += pb.amount;
      if (s.blocker === c.zone) { const ib = ab(c.type, 'ignoreBlocker'); amt = ib ? amt + ib.bonus : (fpow(s, p, 'ignoreBlockerAll') ? amt : 0); }
      const zb = fpow(s, p, 'zoneProdBonus'); if (zb && zb.resource === z.resource) amt += 0.5;
      inc += zoneProb(s, c.zone) * amt;
    }
    const ti = ab(c.type, 'turnIncome'); if (ti) inc += ti.amount / s.n;
  }
  for (const z of getData().zones) if (z.resource && s.blocker !== z.id && controllerFrom(s, tbl, z.id) === p) inc += zoneProb(s, z.id) * s.cfg.controlProdBonus;
  return inc;
}

function roundsToAttack(s) { return s.cfg.threatThreshold - s.threat; }

/** Valutazione della posizione dal punto di vista di p (piu' alto = meglio). */
function evalPos(s, p, W) {
  const tbl = forzaTable(s);
  const v = vpAll(s, tbl);
  let opp = 0; for (let q = 0; q < s.n; q++) if (q !== p) opp = Math.max(opp, v[q].total);
  let val = W.vp * v[p].total - W.opp * opp;
  val += W.prod * expectedIncome(s, p, tbl);
  // difesa: conta solo se l'Ondata e' vicina
  const rta = roundsToAttack(s);
  if (rta <= 2) {
    const need = Math.ceil(threatStrength(s) / s.n);
    const d = defenseOf(s, p);
    const k = rta <= 1 ? 1 : 0.5;
    val += k * W.defense * (Math.min(d, need) * 3 + Math.max(0, d - need) * 0.8);
  }
  if (hasPresence(s, p, zoneWithEffect('motorValley'))) val += 0.5;
  if (hasPresence(s, p, zoneWithEffect('community'))) val += 0.4;
  if (hasPresence(s, p, zoneWithEffect('pilgrimage'))) val += W.pilgrim * (ownChars(s, p).length >= s.cfg.maxCharactersOnBoard - 1 ? 3.5 : 1.6);
  return val;
}

function botMove(state, p, profile) {
  const s = state; // il bot NON modifica lo stato: ogni prova temporanea viene annullata
  const W = PROFILES[profile || 'bilanciato'] || PROFILES.bilanciato;
  if (s.phase === 'over') return null;
  if (s.pending.length) {
    const pd = s.pending[0];
    if (pd.player !== p) return null;
    if (pd.type === 'discard') return { type: 'discard', player: p, resource: botDiscard(s, p) };
    if (pd.type === 'placeStarter') return botSetup(s, p);
    const b = botBlocker(s, p);
    return { type: 'moveBlocker', player: p, zone: b.zone, victim: b.victim };
  }
  if (p !== s.active) return null;
  if (s.phase === 'setup') return botSetup(s, p);
  if (s.phase === 'roll') return { type: 'roll', player: p };
  if (s.turnState.actions >= s.cfg.maxActionsPerTurn - 1) return { type: 'endTurn', player: p };
  return botMain(s, p, W) || { type: 'endTurn', player: p };
}

function botSetup(s, p) {
  let best = null, bv = -1e9;
  const mine = ownChars(s, p).map(c => zdef(c.zone).resource);
  for (const z of getData().zones) {
    if (!canPlaceStarter(s, p, z.id)) continue;
    let v = zoneProb(s, z.id) * 10 + (mine.includes(z.resource) ? -1 : 0) - countIn(s, z.id) * 0.5 + (z.controlVp > 1 ? 0.3 : 0);
    if (v > bv) { bv = v; best = z.id; }
  }
  return { type: 'placeStarter', player: p, zone: best };
}

function botDiscard(s, p) {
  // scarta la risorsa piu' abbondante (a parita', l'ultima nell'ordine)
  const res = s.players[p].res; let b = null;
  for (const r of RES) if (b === null || res[r] >= res[b]) b = r;
  return b;
}

function botBlocker(s, p) {
  const v = vpAll(s).map(x => x.total);
  let best = null, bv = -1e9;
  for (const zid of blockerTargets(s)) {
    let val = 0;
    for (const c of s.chars) if (c.zone === zid) {
      const loss = zoneProb(s, zid) * (ab(c.type, 'ignoreBlocker') ? -1 : 1);
      val += c.owner === p ? -2 * loss : loss * (1 + v[c.owner] / 6);
    }
    const vs = victimsAt(s, p, zid);
    if (vs.length) val += 0.25;
    if (val > bv) { bv = val; best = zid; }
  }
  const vs = victimsAt(s, p, best);
  let victim = null;
  for (const q of vs) if (victim === null || v[q] > v[victim] || (v[q] === v[victim] && total(s.players[q].res) > total(s.players[victim].res))) victim = q;
  return { zone: best, victim };
}

/** Prova temporaneamente una modifica, valuta, e annulla. */
function tryPlacement(s, p, W, char, zone) {
  const old = char.zone; char.zone = zone;
  const v = evalPos(s, p, W);
  char.zone = old;
  return v;
}

function botMain(s, p, W) {
  const pl = s.players[p], ts = s.turnState;
  const base = evalPos(s, p, W);
  const rta = roundsToAttack(s);

  // 1) pellegrinaggio: PV immediato
  if (W.pilgrim > 0.3 && canPilgrimage(s, p)) return { type: 'pilgrimage', player: p };

  // 2) carte Dritta
  if (ts.cardsPlayed < s.cfg.cardsPlayablePerTurn) {
    const c = botCard(s, p, W, base);
    if (c) return c;
  }

  // 3) reclutamento: valuta ogni slot x zona
  const cands = [];
  const full = ownChars(s, p).length >= s.cfg.maxCharactersOnBoard;
  for (let i = 0; i < s.market.length; i++) {
    const t = s.market[i]; if (!t) continue;
    const temp = { uid: -1, type: t, owner: p, zone: null };
    s.chars.push(temp);
    let bestZ = null, bz = -1e9;
    for (const z of getData().zones) {
      if (!zoneActive(s, z.id) || zoneFull(s, z.id) || dogGuarded(s, p, z.id) || !typeAllowedIn(t, z.id) || !canPlaceRecruitTemp(s, p, z.id, temp)) continue;
      temp.zone = z.id;
      let v = evalPos(s, p, W) - base;
      temp.zone = null;
      if (v > bz) { bz = v; bestZ = z.id; }
    }
    s.chars.pop();
    if (bestZ === null) continue;
    let extra = 0;
    if (ab(t, 'onRecruitDraw')) extra += W.cards * 1.2;
    if (ab(t, 'extraMove')) extra += 0.4;
    if (ab(t, 'tradeZoneRate')) extra += 0.5;
    if (ab(t, 'defenseBonus')) extra += W.defense * 0.8;
    if (ab(t, 'dogGuard')) extra += 0.4;
    if (ab(t, 'blockerImmune')) extra += 0.4;
    const payment = recruitPaymentFor(s, p, t);
    const cost = payment;
    cands.push({ slot: i, type: t, zone: bestZ, value: bz + extra, cost, affordable: canPay(pl.res, payment), size: costSize(cost) });
  }
  cands.sort((a, b) => (b.value / (2 + b.size)) - (a.value / (2 + a.size)));
  const target = cands.length ? cands[0] : null;
  const bestAff = cands.filter(c => c.affordable).sort((a, b) => b.value - a.value)[0];
  if (bestAff && bestAff.value > 0) {
    // compra subito se e' buono quanto il bersaglio "ideale", altrimenti risparmia
    if (!target || target.affordable || bestAff.value >= W.save * target.value || total(pl.res) >= 7) {
      if (full) { const d = botDismissFor(s, p, W, bestAff); if (d) return d; }
      else return { type: 'recruit', player: p, slot: bestAff.slot, zone: bestAff.zone };
    }
  }

  // 4) difesa: se l'Ondata arriva alla fine di questo round, porta personaggi in Piazza
  const pz = zoneWithEffect('assembly');
  if (rta <= 2 && ts.movesLeft > 0) {
    const need = Math.ceil(threatStrength(s) / s.n) + (W.defense > 1.5 ? 1 : 0);
    if (defenseOf(s, p) < need) {
      // sceglie il personaggio che perde meno valore andando in Piazza e che ci arriva in tempo
      let best = null, bv = -1e9;
      for (const c of ownChars(s, p)) {
        if (c.zone === pz) continue;
        const dist = canMove(s, p, c, pz) ? 1 : zoneDistance(c.zone, pz);
        if (dist > ts.movesLeft + (rta - 1) * s.cfg.freeMovesPerTurn) continue;
        const v = tryPlacement(s, p, W, c, pz) - base - dist * 0.3;
        if (v > bv) { bv = v; best = c; }
      }
      if (best && bv > -4) {
        if (canMove(s, p, best, pz)) return { type: 'move', player: p, char: best.uid, to: pz };
        const nxt = stepToward(s, p, best, pz);
        if (nxt) return { type: 'move', player: p, char: best.uid, to: nxt };
      }
    }
  }

  // 5) scambi con la banca verso il bersaglio (o il pellegrinaggio)
  if (ts.trades < 3) {
    const goals = [];
    if (target && !target.affordable) goals.push(target.cost);
    // ripiego: il personaggio piu' economico con valore positivo
    const cheap = cands.filter(c => !c.affordable && c.value > 0).sort((a, b) => a.size - b.size)[0];
    if (cheap) goals.push(cheap.cost);
    if (W.pilgrim > 0.3 && hasPresence(s, p, zoneWithEffect('pilgrimage')) && ts.pilgrimages < s.cfg.pilgrimagePerTurn) goals.unshift(s.cfg.pilgrimageCost);
    for (const goal of goals) {
      const t = botTradeToward(s, p, goal);
      if (t) return t;
    }
  }

  // 6) compra una Dritta se avanzano risorse
  if (canBuyCard(s, p) && pl.hand.length < 2 && W.cards > 0.3) {
    const after = clone(pl.res); pay(after, cardCostFor(s, p));
    if (!target || total(after) >= costSize(target.cost) - 1 || W.cards > 1.2) return { type: 'buyCard', player: p };
  }

  // 7) spostamenti gratuiti che migliorano la posizione
  if (ts.movesLeft > 0) {
    const mi = fpow(s, p, 'moveIncome');
    let best = null, bv = mi && ts.moveIncomes < (mi.perTurn || 1) ? -0.6 : 0.25;
    for (const c of ownChars(s, p)) for (const z of getData().zones) {
      if (!canMove(s, p, c, z.id)) continue;
      const v = tryPlacement(s, p, W, c, z.id) - base + (mi && ts.moveIncomes < (mi.perTurn || 1) && z.resource && (!mi.requireOpponent || s.chars.some(o => o.zone === z.id && o.owner !== p)) && (!mi.requireNewZone || !s.chars.some(o => o.zone === z.id && o.owner === p)) ? 0.8 : 0);
      if (v > bv) { bv = v; best = { type: 'move', player: p, char: c.uid, to: z.id }; }
    }
    if (best) return best;
  }

  // 8) rinnova il mercato se nulla e' interessante e ci sono crediti in avanzo
  if (!ts.refreshUsed && (!target || target.value < 1) && pl.res.crediti >= 2) return { type: 'refreshMarket', player: p };
  return null;
}

/** Distanza minima (in passi) tra due zone sul grafo delle adiacenze. */
function zoneDistance(a, b) {
  if (a === b) return 0;
  const seen = { [a]: 0 }; const q = [a];
  while (q.length) { const x = q.shift(); for (const y of zdef(x).adjacent) if (seen[y] === undefined) { seen[y] = seen[x] + 1; if (y === b) return seen[y]; q.push(y); } }
  return 99;
}
/** Prossima zona (adiacente e non piena) sul percorso piu' breve verso dest. */
function stepToward(s, p, c, dest) {
  const d0 = zoneDistance(c.zone, dest);
  for (const y of zdef(c.zone).adjacent) if (zoneDistance(y, dest) < d0 && canMove(s, p, c, y)) return y;
  return null;
}

function canPlaceRecruitTemp(s, p, zid, temp) {
  // come canPlaceRecruit ma ignorando il personaggio temporaneo
  const z = zdef(zid);
  const mine = s.chars.filter(c => c.owner === p && c !== temp);
  if (!mine.length) return true;
  if (z.special && z.special.params && z.special.params.arrival) return true;
  for (const c of mine) if (c.zone === zid || zdef(c.zone).adjacent.includes(zid)) return true;
  return false;
}

function botDismissFor(s, p, W, cand) {
  // congeda il personaggio meno utile se il nuovo vale chiaramente di piu'
  const base = evalPos(s, p, W);
  let worst = null, wv = 1e9;
  for (const c of ownChars(s, p)) {
    const idx = s.chars.indexOf(c);
    s.chars.splice(idx, 1);
    const v = base - evalPos(s, p, W);
    s.chars.splice(idx, 0, c);
    if (v < wv) { wv = v; worst = c; }
  }
  if (worst && cand.value > wv + 0.6) return { type: 'dismiss', player: p, char: worst.uid };
  return null;
}

function botTradeToward(s, p, goal) {
  const res = s.players[p].res;
  const deficit = RES.filter(r => (res[r] || 0) < (goal[r] || 0));
  if (!deficit.length) return null;
  let need = 0; for (const r of deficit) need += goal[r] - res[r];
  // surplus = risorse oltre il necessario per l'obiettivo
  let best = null, bs = 0;
  for (const g of RES) {
    const rate = tradeRate(s, p, g);
    const surplus = res[g] - (goal[g] || 0);
    if (surplus >= rate && surplus - rate >= 0) { const sc = surplus / rate; if (sc > bs) { bs = sc; best = g; } }
  }
  if (!best) return null;
  // fattibile? stima grossolana: surplus totale convertibile
  let conv = 0; for (const g of RES) conv += Math.floor(Math.max(0, res[g] - (goal[g] || 0)) / tradeRate(s, p, g));
  if (conv < need) return null;
  return { type: 'trade', player: p, give: best, get: deficit[0] };
}

function botCard(s, p, W, base) {
  const pl = s.players[p], ts = s.turnState;
  const rta = roundsToAttack(s);
  for (const card of pl.hand) {
    if (ts.bought.includes(card.uid)) continue;
    const def = getData().actionById[card.type], P = def.params || {};
    const mk = (x) => Object.assign({ type: 'playCard', player: p, card: card.uid }, x || {});
    switch (def.effect) {
      case 'threatDelay':
        if (rta <= 1 && defenseOf(s, p) < Math.ceil(threatStrength(s) / s.n)) return mk();
        break;
      case 'defenseBoost':
        if (rta <= 1) return mk();
        break;
      case 'gainResources': {
        // prendi le risorse che mancano per la carta piu' costosa del mercato
        const want = [];
        const types = s.market.filter(Boolean).sort((a, b) => cdef(b).fama * 2 + cdef(b).forza - cdef(a).fama * 2 - cdef(a).forza);
        for (const t of types) {
          const cost = recruitPaymentFor(s, p, t); const miss = [];
          for (const r of RES) for (let i = pl.res[r] || 0; i < (cost[r] || 0); i++) miss.push(r);
          if (miss.length && miss.length <= P.amount) { want.push(...miss); break; }
        }
        if (want.length) { while (want.length < P.amount) want.push(want[0]); return mk({ resources: want.slice(0, P.amount) }); }
        break;
      }
      case 'monopoly': {
        let best = null, bt = 1;
        for (const r of RES) { let t = 0; for (let q = 0; q < s.n; q++) if (q !== p && s.players[q].res[r] > 0) t++; if (t > bt) { bt = t; best = r; } }
        if (best && (bt >= 2 || s.n === 2)) return mk({ resource: best });
        if (s.n === 2) { for (const r of RES) if (s.players[1 - p].res[r] > 0) return mk({ resource: r }); }
        break;
      }
      case 'moveBlocker': {
        if (P.steal === false) {
          const mine = s.chars.some(c => c.owner === p && c.zone === s.blocker);
          const opts = blockerTargets(s).filter(z => zdef(s.blocker).adjacent.includes(z) && !hasPresence(s, p, z));
          if (opts.length && (mine || pl.res.crediti === 0)) return mk({ zone: opts[0], victim: null });
          break;
        }
        const b = botBlocker(s, p);
        const mineBlocked = s.chars.some(c => c.owner === p && c.zone === s.blocker && !ab(c.type, 'ignoreBlocker'));
        if (b.zone && (mineBlocked || b.victim !== null)) return mk({ zone: b.zone, victim: b.victim });
        break;
      }
      case 'recruitDiscount': {
        for (const t of s.market) if (t && ownChars(s, p).length < s.cfg.maxCharactersOnBoard) {
          const c = recruitPaymentFor(s, p, t);
          if (!canPay(pl.res, c) && canPay(pl.res, recruitPayment(pl.res, c, P.amount))) return mk();
        }
        break;
      }
      case 'extraMoves':
        if (P.gain && pl.res.chip === 0) return mk();
        if (rta <= 1 && defenseOf(s, p) < Math.ceil(threatStrength(s) / s.n)) return mk();
        break;
      case 'moveCharacter': {
        let best = null, bv = 1.0;
        for (const c of ownChars(s, p)) for (const z of getData().zones) {
          if (z.id === c.zone || !zoneActive(s, z.id) || zoneFull(s, z.id) || !typeAllowedIn(c.type, z.id) || dogGuarded(s, p, z.id)) continue;
          const v = tryPlacement(s, p, W, c, z.id) - base;
          if (v > bv) { bv = v; best = { char: c.uid, to: z.id }; }
        }
        if (best) return mk(best);
        break;
      }
      case 'swap': {
        let best = null, bv = 1.0;
        for (const x of s.chars) {
          if (x.owner !== p) continue;
          for (const y of s.chars) {
            if (y.uid === x.uid || x.zone === y.zone) continue;
            if (!typeAllowedIn(x.type, y.zone) || !typeAllowedIn(y.type, x.zone)) continue;
            if (P.scope === 'own' && y.owner !== p) continue;
            const zx = x.zone, zy = y.zone;
            x.zone = zy; y.zone = zx;
            const v = evalPos(s, p, W) - base;
            x.zone = zx; y.zone = zy;
            if (v > bv) { bv = v; best = { a: Math.min(x.uid, y.uid), b: Math.max(x.uid, y.uid) }; }
          }
        }
        if (best) { if (P.bonusResource) best.resource = leastHeld(pl.res); return mk(best); }
        break;
      }
      default: break;
    }
  }
  return null;
}
function leastHeld(res) { let b = RES[0]; for (const r of RES) if (res[r] < res[b]) b = r; return b; }

module.exports = {
  RES, createGame, legalActions, applyAction, applyActionInPlace, isOver, scores, botMove, timeoutAction,
  viewFor, vpAll, ranking, threatStrength, defenseOf, controller, tradeRate,
  capacity, recruitPaymentFor, typeAllowedIn, dogGuarded, cardCostFor, zoneActive,
  getData, setData, reloadData, PROFILES,
};
