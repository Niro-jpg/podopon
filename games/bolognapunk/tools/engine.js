'use strict';
/**
 * BolognaPunk 2027 — regole v3 "La Corsa" (gioco dell'oca con corridori dai poteri unici).
 * Motore puro e deterministico: nessuna dipendenza, RNG con seme dentro lo stato (state.rng).
 *
 * API:
 *   createGame(config, seed)        config: { numPlayers, factions?, teams?, overrides? }
 *   legalActions(state, playerId)   azioni legali per quel giocatore (lista vuota se non tocca a lui)
 *   applyAction(state, action)      nuovo stato (lo stato passato non viene toccato); lancia Error se illegale
 *   applyActionInPlace(state, a)    come sopra ma modifica lo stato (per simulazioni veloci)
 *   isOver(state), scores(state), botMove(state, p), timeoutAction(state, p), viewFor(state, p)
 *   waitingFor(state)               giocatori da cui il motore aspetta un'azione
 *   ranking(state), stepsSince(state, seq), getData(), setData(d), reloadData(dir)
 *
 * Azioni: {type:'draft', p, racer} | {type:'pickRunner', p, racer} | {type:'roll', p, call?:'even'|'odd'}
 *         | {type:'choose', p, option}
 * Ogni azione aggiunge a state.log dei PASSI (step) piccoli e ordinati, con testo pronto in it/en (RULES.md par. 13).
 */
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------- dati
let DATA = null;
function readJson(dir, f) { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
function loadData(dir) {
  return indexData({
    config: readJson(dir, 'config.json'),
    track: readJson(dir, 'track.json').spaces,
    kinds: readJson(dir, 'spaces.json').kinds,
    zones: readJson(dir, 'zones.json').zones,
    racers: readJson(dir, 'racers.json').racers,
    events: readJson(dir, 'events.json').events,
    factions: readJson(dir, 'factions.json').factions,
  });
}
function indexData(d) {
  const by = (arr) => { const o = {}; for (const x of arr) o[x.id] = x; return o; };
  d.kindById = by(d.kinds); d.zoneById = by(d.zones); d.racerById = by(d.racers);
  d.eventById = by(d.events); d.factionById = by(d.factions);
  d.finish = d.track.length - 1;
  return d;
}
function getData() { if (!DATA) DATA = loadData(path.join(__dirname, '..', 'data')); return DATA; }
function setData(d) { DATA = indexData(d); return DATA; }
function reloadData(dir) { DATA = loadData(dir || path.join(__dirname, '..', 'data')); return DATA; }

// ---------------------------------------------------------------- utilità
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function deepMerge(a, b) {
  for (const k of Object.keys(b || {})) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deepMerge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
function fail(msg) { throw new Error('Azione illegale: ' + msg); }
// RNG mulberry32 dentro lo stato
function rand(s) {
  let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function d6(s) { return 1 + Math.floor(rand(s) * 6); }
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
// numero pseudo-casuale per i bot: NON consuma lo RNG di gioco (dipende da seme, passo e giocatore)
function botRand(s, p, salt) {
  let h = (s.seed ^ Math.imul(s.seq + 1, 2654435761) ^ Math.imul(p + 7, 40503) ^ Math.imul(salt + 3, 97)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const D = () => getData();
const kindAt = (i) => D().track[i].kind;
const zoneAt = (i) => D().track[i].zone;
const rdef = (id) => D().racerById[id];
const eff = (r) => rdef(r.id).power.effect;
const prm = (r) => rdef(r.id).power.params || {};
const nm = (id) => rdef(id).name;
function spName(i) {
  const sp = D().track[i]; if (sp.name) return sp.name;
  const k = D().kindById[sp.kind]; const z = D().zoneById[sp.zone];
  return sp.kind === 'normal' ? z.name : { it: k.name.it + ' (' + z.name.it + ')', en: k.name.en + ' (' + z.name.en + ')' };
}
// italiano: articolo minuscolo a metà frase ("il Goliardo") e preposizione articolata ("al Goliardo")
const ART = [['Il ', 'il ', 'al '], ['Lo ', 'lo ', 'allo '], ['La ', 'la ', 'alla '], ["L'", "l'", "all'"], ['I ', 'i ', 'ai '], ['Gli ', 'gli ', 'agli '], ['Le ', 'le ', 'alle ']];
function oIt(x) { for (const a of ART) if (x.startsWith(a[0])) return a[1] + x.slice(a[0].length); return x; }
function aIt(x) { for (const a of ART) if (x.startsWith(a[0])) return a[2] + x.slice(a[0].length); return (/^[AEIOU]/.test(x) ? 'ad ' : 'a ') + x; }
function oEn(x) { return x.startsWith('The ') ? 'the ' + x.slice(4) : x; }
const no = (id) => ({ it: oIt(nm(id).it), en: oEn(nm(id).en) });
// accordo di genere (racers.json: gender 'm' | 'f'): ga(id, 'o') -> 'o' oppure 'a'
const ga = (id) => (rdef(id).gender === 'f' ? 'a' : 'o');

// ---------------------------------------------------------------- log a passi
function step(s, o, it, en) {
  o.seq = ++s.seq; o.act = s.act;
  if (s.race) { o.race = s.race.no; o.round = s.race.round; }
  o.text = { it, en };
  s.log.push(o);
  if (s.log.length > s.cfg.logMax) s.log.splice(0, s.log.length - s.cfg.logMax);
  if (s._chain) s._chain.steps++;
  return o;
}
function stepsSince(s, seq) { return s.log.filter(x => x.seq > seq); }

// ---------------------------------------------------------------- creazione
function createGame(config, seed) {
  const Dd = D();
  config = config || {};
  const cfg = deepMerge(clone(Dd.config), config.overrides || {});
  const n = config.numPlayers || 2;
  if (!(n >= cfg.minPlayers && n <= cfg.maxPlayers)) throw new Error('numPlayers deve essere tra ' + cfg.minPlayers + ' e ' + cfg.maxPlayers);
  const facs = config.factions || cfg.factionsDefault.slice(0, n);
  if (facs.length !== n) throw new Error('config.factions deve avere ' + n + ' elementi');
  if (new Set(facs).size !== n) throw new Error('fazioni duplicate');
  for (const f of facs) if (!Dd.factionById[f]) throw new Error('fazione sconosciuta: ' + f);
  const races = cfg.racesByPlayers[String(n)];
  const s = {
    game: 'bolognapunk', mode: cfg.game, rulesVersion: cfg.rulesVersion,
    seed: (seed === undefined ? 1 : seed) >>> 0, rng: 0, cfg, n,
    numRaces: races, teamSize: races,
    players: [], phase: 'draft', draft: null, raceNo: 0, race: null, results: [],
    eventDeck: [], seq: 0, act: 0, stamp: 0, log: [], winner: null, starterPrev: null,
    stats: { maxChain: 0, races: [] },
  };
  s.rng = (s.seed ^ 0x9E3779B9) >>> 0;
  for (let p = 0; p < n; p++) s.players.push({ id: p, faction: facs[p], team: [], spent: [], choice: null, points: 0, golds: 0, silvers: 0, bronzes: 0, places: [], bot: false });
  s.eventDeck = shuffle(s, Dd.events.map(e => e.id));
  // chi sceglie per primo nel draft: a caso (simmetria tra i posti); la prima gara la inizia l'ultimo del primo giro di draft
  s.firstPicker = Math.floor(rand(s) * n);
  if (config.teams) {
    // squadre preimpostate (test, demo): niente draft
    const seen = new Set();
    config.teams.forEach((t, p) => {
      if (t.length !== races) throw new Error('ogni squadra deve avere ' + races + ' corridori');
      for (const id of t) { if (!Dd.racerById[id]) throw new Error('corridore sconosciuto: ' + id); if (seen.has(id)) throw new Error('corridore duplicato: ' + id); seen.add(id); }
      s.players[p].team = t.slice();
    });
    s.draft = { pool: [], order: [], idx: 0, picks: [] };
    startChoose(s);
    return s;
  }
  // draft a serpentina su un pool casuale di n*T + extra corridori
  const all = shuffle(s, Dd.racers.map(r => r.id));
  const poolSize = Math.min(all.length, n * races + cfg.draftPoolExtra);
  const order = [];
  for (let r = 0; r < races; r++) { const seq = []; for (let k = 0; k < n; k++) seq.push((s.firstPicker + k) % n); if (r % 2) seq.reverse(); order.push(...seq); }
  s.draft = { pool: all.slice(0, poolSize), pool0: all.slice(0, poolSize), order, idx: 0, picks: [] };
  step(s, { k: 'draftStart', pool: s.draft.pool.slice(), order: order.slice() },
    'Draft: a turno ogni associazione sceglie ' + races + ' corridori.', 'Draft: in turn, each association picks ' + races + ' racers.');
  return s;
}

// ---------------------------------------------------------------- fasi della sessione
function startChoose(s) {
  s.phase = 'choose';
  for (const pl of s.players) {
    pl.choice = null;
    const left = pl.team.filter(id => !pl.spent.includes(id));
    if (left.length === 1) {
      pl.choice = left[0];
      step(s, { k: 'runnerChosen', p: pl.id, auto: true }, 'Ultimo corridore rimasto: scelto in automatico.', 'Last racer left: chosen automatically.');
    }
  }
  if (s.players.every(pl => pl.choice)) startRace(s);
}

function chooseStarter(s) {
  const n = s.n;
  if (s.raceNo === 0) return s.cfg.firstRaceStarter === 'lastDrafter' ? (s.firstPicker + n - 1) % n : s.firstPicker;
  // chi ha meno punti; a pari punti il primo dopo chi ha iniziato la gara precedente
  const min = Math.min(...s.players.map(pl => pl.points));
  for (let k = 1; k <= n; k++) { const p = (s.starterPrev + k) % n; if (s.players[p].points === min) return p; }
  return 0;
}

function startRace(s) {
  const starter = chooseStarter(s);
  s.starterPrev = starter;
  const order = []; for (let k = 0; k < s.n; k++) order.push((starter + k) % s.n);
  const racers = {}; const byPlayer = {};
  for (const p of order) {
    const id = s.players[p].choice;
    racers[id] = { id, p, pos: 0, arr: ++s.stamp, fin: false, finOrder: 0, skip: false, stuck: false, turbo: false, idle: false, idleRun: 0, rolls: 0 };
    byPlayer[p] = id;
  }
  s.race = { no: s.raceNo, order, turnIdx: 0, round: 1, active: order[0], racers, byPlayer, phase: 'roll', pending: null, turn: null, finishers: [], halfLeader: null, rolls: 0, skips: 0, maxIdleRun: 0, maxSkipRun: 0, spaceFires: {}, capped: false };
  s.phase = 'race';
  const runners = order.map(p => ({ p, racer: byPlayer[p] }));
  step(s, { k: 'raceStart', race: s.raceNo, runners, order: order.slice() },
    'Gara ' + (s.raceNo + 1) + ' di ' + s.numRaces + ': si parte dalla Stazione! In gara: ' + runners.map(x => nm(x.racer).it).join(', ') + '.',
    'Race ' + (s.raceNo + 1) + ' of ' + s.numRaces + ': off from the Station! Running: ' + runners.map(x => nm(x.racer).en).join(', ') + '.');
  beginTurn(s);
}

// ---------------------------------------------------------------- helper di gara
function R(s, id) { return s.race.racers[id]; }
function racerOf(s, p) { return s.race.racers[s.race.byPlayer[p]]; }
function allRacers(s) { return s.race.order.map(p => racerOf(s, p)); }
// gli altri corridori in ordine di turno a partire da quello dopo p
function othersFrom(s, p) {
  const o = s.race.order; const i = o.indexOf(p); const out = [];
  for (let k = 1; k < o.length; k++) out.push(racerOf(s, o[(i + k) % o.length]));
  return out;
}
function rankList(s) {
  return allRacers(s).slice().sort((a, b) => {
    if (a.fin !== b.fin) return a.fin ? -1 : 1;
    if (a.fin && b.fin) return a.finOrder - b.finOrder;
    return (b.pos - a.pos) || (a.arr - b.arr);
  });
}
function ranking(s) { return s.race ? rankList(s).map((r, i) => ({ place: i + 1, racer: r.id, p: r.p, pos: r.pos, fin: r.fin })) : []; }
function leaderOf(s) { return rankList(s).find(r => !r.fin) || null; }
function shielded(r) { return r.fin || kindAt(r.pos) === 'portico' || eff(r) === 'alwaysSheltered'; }
// metà dietro della classifica: posizione in classifica > ceil(n/2) (corridori ancora in gara)
function inBackHalf(s, r) { const rk = rankList(s).filter(o => !o.fin); return rk.indexOf(r) >= Math.ceil(rk.length / 2); }
// ultimo da solo: tutti gli altri ancora in gara sono strettamente davanti
function aloneLastNow(s, r) { return allRacers(s).every(o => o === r || o.fin || o.pos > r.pos); }
function nearestAhead(s, r) {
  let best = null;
  for (const o of rankList(s)) if (o !== r && !o.fin && o.pos > r.pos && (!best || o.pos < best.pos || (o.pos === best.pos && o.arr > best.arr))) best = o;
  return best;
}
function chainOk(s) { return !s._chain || s._chain.moves < s.cfg.chainMovesCap; }

function shieldStep(s, r) {
  step(s, { k: 'shield', racer: r.id, p: r.p, space: r.pos },
    nm(r.id).it + ' è al riparo: non succede niente.', nm(r.id).en + ' is sheltered: nothing happens.');
}
function powerStep(s, r, it, en, extra) {
  return step(s, Object.assign({ k: 'power', racer: r.id, p: r.p }, extra || {}), nm(r.id).it + ': ' + it, nm(r.id).en + ': ' + en);
}

/**
 * Sposta un corridore verso target (avanti o indietro). Applica Fighetto (zone snobbate, solo andando avanti),
 * Cane del Punkabbestia, limiti del percorso, arrivo. NON applica l'effetto della casella (vedi land()).
 * why: 'roll' | 'power' | 'space' | 'event'; src: id del corridore/casella/evento che causa lo spostamento.
 */
function moveRacer(s, r, target, why, src) {
  const Dd = D(); const fin = Dd.finish;
  if (r.fin) return false;
  if (!chainOk(s)) { step(s, { k: 'chainCap', racer: r.id }, 'Troppa confusione: la catena di effetti si ferma qui.', 'Too much chaos: the chain of effects stops here.'); return false; }
  const from = r.pos;
  target = Math.max(0, Math.min(fin, target));
  if (target > from && eff(r) === 'avoidZones' && target < fin) {
    const z = zoneAt(target);
    if (prm(r).zones.includes(z)) {
      const zd = Dd.zoneById[z]; const nt = Math.min(fin, zd.to + 1);
      powerStep(s, r, 'in ' + zd.name.it + '? Giammai. Salta oltre.', zd.name.en + '? Never. Skips past it.', { space: target, to: nt });
      target = nt;
    }
  }
  let dogBy = null;
  if (target !== 0 && target !== fin) {
    const dog = allRacers(s).find(o => o !== r && !o.fin && o.pos === target && eff(o) === 'dogGuard');
    const nt = dog ? target + (target > from ? -1 : 1) : target;
    // il cane non annulla mai del tutto un movimento: se ti rimanderebbe dove sei partito, ti lascia passare
    if (dog && nt !== from) {
      powerStep(s, dog, 'il cane non fa passare ' + no(r.id).it + ', che si ferma una casella prima.', 'the dog blocks ' + no(r.id).en + ', who stops one space short.', { target: r.id, space: target, to: nt });
      target = nt; dogBy = dog;
    }
  }
  if (target === from) return false;
  r.pos = target; r.arr = ++s.stamp;
  if (s._chain) s._chain.moves++;
  const sn = spName(target);
  const dir = target > from;
  const nIt = Math.abs(target - from), nEn = nIt;
  step(s, { k: 'move', racer: r.id, p: r.p, from, to: target, why, src: src || null },
    nm(r.id).it + (dir ? ' avanza di ' : ' torna indietro di ') + nIt + (nIt === 1 ? ' casella' : ' caselle') + ' fino ' + aIt(sn.it) + '.',
    nm(r.id).en + (dir ? ' moves forward ' : ' goes back ') + nEn + (nEn === 1 ? ' space' : ' spaces') + ' to ' + sn.en + '.');
  if (r.stuck) { r.stuck = false; step(s, { k: 'free', racer: r.id, p: r.p, why: 'moved' }, nm(r.id).it + ' lascia l\'osteria.', nm(r.id).en + ' leaves the tavern.'); }
  if (target === fin) finishRacer(s, r);
  // il Punkabbestia avanza quando il cane blocca qualcuno (subito, con effetto casella)
  if (dogBy && prm(dogBy).gain) {
    if (moveRacer(s, dogBy, dogBy.pos + prm(dogBy).gain, 'power', dogBy.id)) land(s, dogBy, 1);
  }
  return true;
}

function finishRacer(s, r) {
  const race = s.race;
  r.fin = true; race.finishers.push(r.id); r.finOrder = race.finishers.length;
  const place = r.finOrder; const pts = s.cfg.placePoints[place - 1] || 0;
  const medal = [['oro', 'gold'], ['argento', 'silver'], ['bronzo', 'bronze']][place - 1] || ['posto ' + place, 'place ' + place];
  step(s, { k: 'finish', racer: r.id, p: r.p, place, points: pts, byPosition: false },
    nm(r.id).it + ' arriva al Santuario di San Luca: ' + medal[0] + '! (+' + pts + ')',
    nm(r.id).en + ' reaches the San Luca Sanctuary: ' + medal[1] + '! (+' + pts + ')');
}

/** Applica l'effetto della casella su cui si trova r (catena limitata da chainDepthCap e chainMovesCap). */
function land(s, r, depth) {
  if (r.fin) return;
  const Dd = D(); const i = r.pos; const sp = Dd.track[i]; const k = Dd.kindById[sp.kind]; const e = k.effect;
  if (['none', 'shelter', 'climb', 'finish'].includes(e.type)) return;
  if (depth >= s.cfg.chainDepthCap || !chainOk(s)) {
    step(s, { k: 'chainCap', racer: r.id, space: i }, 'Basta così: ' + spName(i).it + ' stavolta non fa effetto.', 'Enough: ' + spName(i).en + ' has no effect this time.');
    return;
  }
  const sn = spName(i);
  const spaceStep = (extraIt, extraEn) => {
    s.race.spaceFires[sp.kind] = (s.race.spaceFires[sp.kind] || 0) + 1;
    return step(s, { k: 'space', racer: r.id, p: r.p, space: i, kind: sp.kind },
      sn.it + ': ' + (extraIt || k.text.it), sn.en + ': ' + (extraEn || k.text.en));
  };
  // Tranviere: le caselle dei tipi indicati (Cantiere) non lo fermano, avanza di steps
  if (eff(r) === 'kindOverride' && prm(r).kinds.includes(sp.kind)) {
    powerStep(s, r, 'conosce la linea, avanza di ' + prm(r).steps + '.', 'knows the line, moves ' + prm(r).steps + ' forward.', { space: i });
    if (moveRacer(s, r, i + prm(r).steps, 'power', r.id)) land(s, r, depth + 1);
    return;
  }
  switch (e.type) {
    case 'skipNext': {
      if (eff(r) === 'watchSites') { powerStep(s, r, 'guarda i lavori con le mani dietro la schiena (non perde il turno).', 'watches the works, hands behind his back (no turn lost).', { space: i }); return; }
      spaceStep();
      r.skip = true;
      step(s, { k: 'stuck', racer: r.id, p: r.p, why: 'cantiere', space: i }, nm(r.id).it + ' salterà il prossimo turno.', nm(r.id).en + ' will skip their next turn.');
      return;
    }
    case 'stuck': {
      spaceStep();
      for (const o of allRacers(s)) if (o !== r && o.stuck && o.pos === i) {
        o.stuck = false;
        step(s, { k: 'free', racer: o.id, p: o.p, why: 'company' }, nm(o.id).it + ' cede il tavolo ' + aIt(nm(r.id).it) + ' ed è liber' + ga(o.id) + '.', nm(o.id).en + ' gives the table to ' + no(r.id).en + ' and is free.');
      }
      r.stuck = true;
      step(s, { k: 'stuck', racer: r.id, p: r.p, why: 'osteria', space: i }, nm(r.id).it + ' si siede: per ripartire serve un ' + s.cfg.osteriaExit + ' o più.', nm(r.id).en + ' sits down: needs a ' + s.cfg.osteriaExit + ' or more to leave.');
      return;
    }
    case 'slideTo': {
      spaceStep();
      if (moveRacer(s, r, sp.to, 'space', sp.kind)) land(s, r, depth + 1);
      return;
    }
    case 'move': {
      spaceStep();
      if (moveRacer(s, r, i + e.params.steps, 'space', sp.kind)) land(s, r, depth + 1);
      return;
    }
    case 'turbo': {
      spaceStep();
      if (!r.turbo) { r.turbo = true; step(s, { k: 'token', racer: r.id, p: r.p, token: 'turbo', on: true }, nm(r.id).it + ' prende il gettone Turbo (+' + s.cfg.turboBonus + ' al prossimo tiro).', nm(r.id).en + ' takes the Turbo token (+' + s.cfg.turboBonus + ' on the next roll).'); }
      return;
    }
    case 'event': {
      spaceStep();
      drawEvent(s, r, depth);
      return;
    }
    case 'extraRoll': {
      const T = s.race.turn;
      if (T && T.racer === r.id && !T.extraUsed) { spaceStep(); T.extraPending = true; }
      else spaceStep('il tiro extra vale una volta sola, e solo nel tuo turno.', 'the extra roll works once, and only on your own turn.');
      return;
    }
    case 'exam': {
      spaceStep();
      const v = d6(s); const ok = v >= e.params.min;
      step(s, { k: 'roll', p: r.p, racer: r.id, dice: [v], value: v, why: 'exam', animate: true },
        nm(r.id).it + ' tira per l\'esame: ' + v + (ok ? ', promoss' + ga(r.id) + '!' : ', bocciat' + ga(r.id) + '!'), nm(r.id).en + ' rolls for the exam: ' + v + (ok ? ', passed!' : ', failed!'));
      if (moveRacer(s, r, i + (ok ? e.params.pass : -e.params.fail), 'space', sp.kind)) land(s, r, depth + 1);
      return;
    }
    case 'catchUp': {
      const t = nearestAhead(s, r);
      if (!t) { spaceStep('sei già davanti a tutti, il bus non serve.', 'you are already ahead of everyone, no bus needed.'); return; }
      spaceStep();
      const to = Math.min(t.pos, i + e.params.max);
      if (moveRacer(s, r, to, 'space', sp.kind)) land(s, r, depth + 1);
      return;
    }
    default: throw new Error('tipo di casella sconosciuto: ' + e.type);
  }
}

// ---------------------------------------------------------------- eventi
function drawEvent(s, drawer, depth) {
  const Dd = D();
  if (!s.eventDeck.length) s.eventDeck = shuffle(s, Dd.events.map(e => e.id));
  const id = s.eventDeck.pop(); const ev = Dd.eventById[id]; const P = ev.effect.params || {};
  step(s, { k: 'event', racer: drawer.id, p: drawer.p, event: id }, 'Evento «' + ev.name.it + '»: ' + ev.text.it, 'Event "' + ev.name.en + '": ' + ev.text.en);
  const inOrder = [drawer].concat(othersFrom(s, drawer.p)).filter(r => !r.fin);
  const fwd = (r, n) => { if (moveRacer(s, r, r.pos + n, 'event', id)) land(s, r, depth + 1); };
  const back = (r, n) => { if (shielded(r)) { shieldStep(s, r); return; } if (moveRacer(s, r, r.pos - n, 'event', id)) land(s, r, depth + 1); };
  const rk = rankList(s).filter(r => !r.fin);
  switch (ev.effect.type) {
    case 'leaderBack': if (rk[0]) back(rk[0], P.steps); break;
    case 'lastForward': { const minPos = Math.min(...rk.map(r => r.pos)); for (const r of inOrder) if (r.pos === minPos) fwd(r, P.steps); break; }
    case 'allForward': for (const r of inOrder) fwd(r, P.steps); break;
    case 'allBack': for (const r of inOrder) back(r, P.steps); break;
    case 'backHalfForward': { const cut = Math.ceil(rk.length / 2); const ids = rk.slice(cut).map(r => r.id); for (const r of inOrder) if (ids.includes(r.id)) fwd(r, P.steps); break; }
    case 'drawerForward': fwd(drawer, P.steps); break;
    case 'freeSites':
      for (const r of inOrder) if (r.skip && kindAt(r.pos) === 'cantiere') {
        r.skip = false; step(s, { k: 'free', racer: r.id, p: r.p, why: 'event' }, nm(r.id).it + ' è liber' + ga(r.id) + '!', nm(r.id).en + ' is free!');
        fwd(r, P.steps);
      }
      break;
    case 'leaderSkip': {
      const L = rk[0];
      if (L) { if (shielded(L)) shieldStep(s, L); else { L.skip = true; step(s, { k: 'stuck', racer: L.id, p: L.p, why: 'event' }, nm(L.id).it + ' salterà il prossimo turno.', nm(L.id).en + ' will skip their next turn.'); } }
      break;
    }
    case 'swapTop2': {
      const a = rk[0], b = rk[1];
      if (a && b && a.pos !== b.pos) {
        if (shielded(a)) shieldStep(s, a); else if (shielded(b)) shieldStep(s, b); else swapRacers(s, a, b, 'event');
      }
      break;
    }
    case 'olaRoll':
      for (const r of inOrder) {
        const v = d6(s);
        step(s, { k: 'roll', p: r.p, racer: r.id, dice: [v], value: v, why: 'ola', animate: true }, nm(r.id).it + ' fa la ola: ' + v + '.', nm(r.id).en + ' does the wave: ' + v + '.');
        if (P.faces.includes(v)) fwd(r, P.steps);
      }
      break;
    default: throw new Error('tipo di evento sconosciuto: ' + ev.effect.type);
  }
}

function swapRacers(s, a, b, why) {
  const pa = a.pos, pb = b.pos;
  a.pos = pb; b.pos = pa; a.arr = ++s.stamp; b.arr = ++s.stamp;
  if (s._chain) s._chain.moves++;
  step(s, { k: 'swap', a: a.id, b: b.id, aTo: a.pos, bTo: b.pos, why },
    nm(a.id).it + ' e ' + no(b.id).it + ' si scambiano di posto.', nm(a.id).en + ' and ' + no(b.id).en + ' swap places.');
  for (const r of [a, b]) if (r.stuck && kindAt(r.pos) !== 'osteria') { r.stuck = false; step(s, { k: 'free', racer: r.id, p: r.p, why: 'moved' }, nm(r.id).it + ' lascia l\'osteria.', nm(r.id).en + ' leaves the tavern.'); }
}

// ---------------------------------------------------------------- turni
function beginTurn(s) {
  const race = s.race;
  for (let guard = 0; guard < 4 * s.n + 4; guard++) {
    if (race.round > s.cfg.maxRoundsPerRace) { race.capped = true; endRace(s, 'cap'); return; }
    const p = race.order[race.turnIdx]; const r = racerOf(s, p);
    race.active = p; race.phase = 'roll'; race.pending = null;
    race.turn = { p, racer: r.id, startPos: r.pos, rested: false, moved: false, rollNo: 0, extraUsed: false, call: null, roll: null };
    step(s, { k: 'turn', p, racer: r.id, round: race.round }, 'Tocca ' + aIt(nm(r.id).it) + '.', nm(r.id).en + '\'s turn.');
    if (r.idle) {
      race.turn.rested = true;
      if (r.skip || r.stuck) {
        r.skip = false; r.stuck = false;
        step(s, { k: 'free', racer: r.id, p, why: 'rested' }, nm(r.id).it + ' si è riposat' + ga(r.id) + ' abbastanza: stavolta si muove di sicuro.', nm(r.id).en + ' has rested enough: this time they move for sure.');
      }
    }
    if (r.skip) {
      r.skip = false;
      step(s, { k: 'skip', racer: r.id, p, why: 'fermo' }, nm(r.id).it + ' è ferm' + ga(r.id) + ' e salta il turno.', nm(r.id).en + ' is stuck and skips the turn.');
      race.skips++;
      markIdle(s, r, true, true);
      advanceTurn(s);
      continue;
    }
    return;
  }
  throw new Error('beginTurn: troppi turni saltati di fila (bug)');
}
function markIdle(s, r, idle, skipped) {
  const race = s.race;
  r.idle = idle;
  r.idleRun = idle ? r.idleRun + 1 : 0;
  r.skipRun = skipped ? (r.skipRun || 0) + 1 : 0;
  race.maxIdleRun = Math.max(race.maxIdleRun, r.idleRun);
  race.maxSkipRun = Math.max(race.maxSkipRun, r.skipRun);
}
function advanceTurn(s) {
  const race = s.race;
  race.turnIdx = (race.turnIdx + 1) % race.order.length;
  if (race.turnIdx === 0) race.round++;
}

function actRoll(s, p, a) {
  const race = s.race; const T = race.turn; const r = racerOf(s, p);
  T.rollNo++; race.rolls++;
  T.roll = { start: r.pos, end: r.pos, passed: [], passedAt: {}, sixes: false, face: null, moved: false, startPos: {} };
  for (const o of allRacers(s)) if (!o.fin) T.roll.startPos[o.id] = o.pos;
  if (eff(r) === 'callParity') {
    T.call = a.call === 'odd' ? 'odd' : 'even';
    powerStep(s, r, 'dice «' + (T.call === 'odd' ? 'dispari' : 'pari') + '».', 'calls "' + T.call + '".', { call: T.call });
  }
  let by = p;
  if (eff(r) === 'leaderPays' && T.rollNo === 1) {
    const L = leaderOf(s);
    if (L && L !== r) {
      by = L.p;
      powerStep(s, r, 'fa tirare il dado ' + aIt(nm(L.id).it) + ', che offre da bere e arretra di ' + prm(r).back + '.', 'makes ' + no(L.id).en + ' roll, who buys a round and steps back ' + prm(r).back + '.', { target: L.id });
      if (shielded(L)) shieldStep(s, L); else if (moveRacer(s, L, L.pos - prm(r).back, 'power', r.id)) land(s, L, 0);
    }
  }
  if (eff(r) === 'chooseDie') {
    const dice = [d6(s), d6(s)];
    step(s, { k: 'roll', p: by, racer: r.id, dice, value: null, why: 'turn', animate: true }, nm(r.id).it + ' tira due dadi: ' + dice.join(' e ') + '.', nm(r.id).en + ' rolls two dice: ' + dice.join(' and ') + '.');
    if (dice[0] !== dice[1]) {
      const hi = Math.max(...dice), lo = Math.min(...dice);
      race.phase = 'choice';
      race.pending = { p, racer: r.id, kind: 'die', dice, options: [
        { die: hi, label: { it: 'Usa il ' + hi, en: 'Use the ' + hi }, to: previewTarget(s, r, dieMove(r, hi)) },
        { die: lo, label: { it: 'Usa il ' + lo, en: 'Use the ' + lo }, to: previewTarget(s, r, dieMove(r, lo)) },
      ] };
      return;
    }
    powerStep(s, r, 'doppio ' + dice[0] + ': il disco si incanta, muove di ' + (prm(r).doubleMoves || 0) + '.', 'double ' + dice[0] + ': the record skips, moves ' + (prm(r).doubleMoves || 0) + '.');
    T.forceZero = true;
    resolveRoll(s, r, [dice[0]], by, true);
    return;
  }
  if (eff(r) === 'packageWhenBehind' && inBackHalf(s, r)) {
    const dice = [d6(s), d6(s)];
    if (prm(r).mode === 'best') {
      powerStep(s, r, 'è nella metà dietro: arriva il pacco da casa, tira due dadi e usa il migliore (' + dice.join(' e ') + ').', 'is in the back half: care package from home, rolls two dice and uses the best (' + dice.join(' and ') + ').');
      resolveRoll(s, r, [Math.max(...dice)], by, true);
    } else {
      powerStep(s, r, 'è nella metà dietro: arriva il pacco da casa, tira due dadi e li somma.', 'is in the back half: care package from home, rolls two dice and adds them.');
      resolveRoll(s, r, dice, by, false);
    }
    return;
  }
  const dice = [d6(s)];
  if (eff(r) === 'rerollAdd' && prm(r).faces.includes(dice[0])) {
    step(s, { k: 'roll', p: by, racer: r.id, dice: dice.slice(), value: null, why: 'turn', animate: true }, nm(r.id).it + ' tira: ' + dice[0] + '.', nm(r.id).en + ' rolls: ' + dice[0] + '.');
    dice.push(d6(s));
    powerStep(s, r, 'chiede una proroga: tira ancora e somma (' + dice.join('+') + ').', 'asks for an extension: rolls again and adds (' + dice.join('+') + ').');
    resolveRoll(s, r, dice, by, true);
    return;
  }
  if (eff(r) === 'rerollChoice') {
    step(s, { k: 'roll', p: by, racer: r.id, dice, value: null, why: 'turn', animate: true }, nm(r.id).it + ' tira: ' + dice[0] + '.', nm(r.id).en + ' rolls: ' + dice[0] + '.');
    race.phase = 'choice';
    race.pending = { p, racer: r.id, kind: 'reroll', dice, options: [
      { keep: true, label: { it: 'Tieni il ' + dice[0], en: 'Keep the ' + dice[0] }, to: previewTarget(s, r, dice[0]) },
      { keep: false, label: { it: 'Ritira (pivot!)', en: 'Reroll (pivot!)' }, to: null },
    ] };
    return;
  }
  resolveRoll(s, r, dice, by, false);
}

function actChoose(s, p, a) {
  const race = s.race; const pen = race.pending; const r = R(s, pen.racer);
  const opt = pen.options[a.option];
  race.pending = null; race.phase = 'roll';
  step(s, { k: 'choice', p, racer: r.id, option: a.option }, nm(r.id).it + ': ' + opt.label.it + '.', nm(r.id).en + ': ' + opt.label.en + '.');
  if (pen.kind === 'die') { resolveRoll(s, r, [opt.die], p, true); return; }
  if (opt.keep) { resolveRoll(s, r, pen.dice, p, true); return; }
  const dice = [d6(s)];
  step(s, { k: 'roll', p, racer: r.id, dice, value: null, why: 'reroll', animate: true }, nm(r.id).it + ' ritira: ' + dice[0] + '.', nm(r.id).en + ' rerolls: ' + dice[0] + '.');
  resolveRoll(s, r, dice, p, true);
}

// movimento di un singolo dado per il DJ (senza Turbo/riposo, per anteprima)
function dieMove(r, f) { return Math.min(f, climbCap(r.pos)); }
// salita di San Luca: dalla casella di tipo "climb" in poi ogni dado vale al massimo maxFace
function climbCap(pos) {
  const Dd = D();
  for (let i = 0; i <= pos; i++) { const e = Dd.kindById[Dd.track[i].kind].effect; if (e.type === 'climb') return e.params.maxFace; }
  return 6;
}

/** Valore finale del tiro: poteri del corridore attivo, Turbo, riposo. */
function rollValue(s, r, dice, T) {
  const notes = [];
  const cap = climbCap(r.pos);
  if (dice.some(d => d > cap)) { dice = dice.map(d => Math.min(d, cap)); notes.push(['salita: dado max ' + cap, 'climb: die max ' + cap]); }
  const face = dice.length === 1 ? dice[0] : null;
  let v = dice.reduce((x, y) => x + y, 0);
  const e = eff(r), P = prm(r);
  if (T.forceZero) { v = P.doubleMoves || 0; notes.push(['disco incantato: ' + v, 'record skipping: ' + v]); }
  if (e === 'rollTable' && face !== null && P.table[String(face)] !== undefined) { v = P.table[String(face)]; notes.push(['il ' + face + ' vale ' + v, 'the ' + face + ' counts as ' + v]); }
  if (e === 'firstRollMult' && r.rolls === 0) { v *= P.mult; notes.push(['primo tiro x' + P.mult, 'first roll x' + P.mult]); }
  if (e === 'zoneBonus' && P.zones.includes(zoneAt(r.pos))) { v += P.bonus; notes.push(['salita +' + P.bonus, 'uphill +' + P.bonus]); }
  if (e === 'callParity' && face !== null && ((face % 2 === 0) === (T.call === 'even'))) { v += P.bonus; notes.push(['indovinato +' + P.bonus, 'called it +' + P.bonus]); }
  if (s.cfg.lastBonus && aloneLastNow(s, r)) { v += s.cfg.lastBonus; notes.push(['ultimo +' + s.cfg.lastBonus, 'last place +' + s.cfg.lastBonus]); }
  let turboUsed = false;
  if (r.turbo) { v += s.cfg.turboBonus; r.turbo = false; turboUsed = true; notes.push(['Turbo +' + s.cfg.turboBonus, 'Turbo +' + s.cfg.turboBonus]); }
  if (T.rested && T.rollNo === 1 && v < 1) { v = 1; notes.push(['riposato: almeno 1', 'rested: at least 1']); }
  return { v, face, notes, dice, turboUsed };
}

function resolveRoll(s, r, dice, by, alreadyShown) {
  const race = s.race; const T = race.turn; const RL = T.roll;
  const raw = dice.slice();
  const { v, face, notes, turboUsed } = rollValue(s, r, dice, T);
  r.rolls++;
  RL.face = face; RL.sixes = raw.includes(6); RL.raw = raw; T.forceZero = false;
  const nIt = notes.length ? ' (' + notes.map(x => x[0]).join(', ') + ')' : '';
  const nEn = notes.length ? ' (' + notes.map(x => x[1]).join(', ') + ')' : '';
  step(s, { k: 'roll', p: by, racer: r.id, dice: dice.slice(), value: v, why: 'move', final: true, animate: !alreadyShown },
    nm(r.id).it + (alreadyShown ? ' usa ' : ' tira ') + dice.join('+') + nIt + ': muove di ' + v + '.',
    nm(r.id).en + (alreadyShown ? ' uses ' : ' rolls ') + dice.join('+') + nEn + ': moves ' + v + '.');
  if (turboUsed) step(s, { k: 'token', racer: r.id, p: r.p, token: 'turbo', on: false }, nm(r.id).it + ' usa il gettone Turbo.', nm(r.id).en + ' uses the Turbo token.');
  s._chain = { moves: 0, steps: 0 };
  // osteria: serve un valore >= osteriaExit
  if (r.stuck) {
    if (v < s.cfg.osteriaExit && !T.rested) {
      step(s, { k: 'stuck', racer: r.id, p: r.p, why: 'osteria', stay: true, space: r.pos }, nm(r.id).it + ' ordina un altro piatto e resta all\'osteria.', nm(r.id).en + ' orders another dish and stays at the tavern.');
      return afterRoll(s, r);
    }
    r.stuck = false;
    step(s, { k: 'free', racer: r.id, p: r.p, why: 'roll' }, nm(r.id).it + ' paga il conto e riparte.', nm(r.id).en + ' pays the bill and leaves.');
  }
  // Tecnico del Tecnopolo: scambio invece di muovere
  if (eff(r) === 'swapLeader' && face !== null && prm(r).faces.includes(face)) {
    const L = leaderOf(s); const t = L && L !== r && L.pos > r.pos ? L : null;
    if (t) {
      powerStep(s, r, 'glitch! prova a scambiarsi con ' + no(t.id).it + '.', 'glitch! tries to swap with ' + no(t.id).en + '.', { target: t.id });
      if (shielded(t)) shieldStep(s, t);
      else { swapRacers(s, r, t, 'power'); RL.moved = true; T.moved = true; reactions(s, r); return afterRoll(s, r); }
    }
  }
  if (v > 0) diceMove(s, r, v);
  if (RL.moved) { ownLandingPower(s, r); land(s, r, 0); }
  reactions(s, r);
  return afterRoll(s, r);
}

/**
 * Effetti "durante il percorso" di un movimento col dado da from a end (estremi esclusi):
 * oggi solo la Sfoglina (chi le passa sopra perde "lose" caselle, ma non torna dietro di lei).
 */
function pathStop(s, r, from, end) {
  for (let c = from + 1; c < end; c++) {
    for (const o of allRacers(s)) {
      if (o === r || o.fin || o.pos !== c) continue;
      if (eff(o) === 'stickyPass') return { at: Math.max(c, end - prm(o).lose), k: 'sfoglina', r: o };
    }
  }
  return null;
}

/** Movimento col dado (Sfoglina, Cane, Fighetto possono modificarne l'arrivo); registra chi è stato superato. */
function diceMove(s, r, v) {
  const T = s.race.turn; const RL = T.roll; const fin = D().finish;
  const from = r.pos; let end = Math.min(fin, from + v);
  const stop = pathStop(s, r, from, end);
  if (stop) end = stop.at;
  if (stop && stop.k === 'sfoglina') {
    powerStep(s, stop.r, nm(r.id).it + ' resta un po\' incollat' + ga(r.id) + ' alla sfoglia: ' + prm(stop.r).lose + (prm(stop.r).lose === 1 ? ' casella' : ' caselle') + ' in meno.', nm(r.id).en + ' gets a bit stuck in the pasta: ' + prm(stop.r).lose + (prm(stop.r).lose === 1 ? ' space' : ' spaces') + ' less.', { target: r.id, space: stop.r.pos });
  }
  const others = allRacers(s).filter(o => o !== r && !o.fin);
  const ok = moveRacer(s, r, end, 'roll', null);
  RL.end = r.pos;
  if (ok) {
    RL.moved = true; T.moved = true;
    for (const o of others) if (o.pos > from && o.pos < r.pos) { RL.passed.push(o.id); RL.passedAt[o.id] = o.pos; }
  }
}

/** Potere del corridore attivo dopo il suo movimento col dado (prima dell'effetto casella). */
function ownLandingPower(s, r) {
  const RL = s.race.turn.roll; const e = eff(r), P = prm(r);
  if (r.fin) return;
  if (e === 'fine') {
    const hit = othersFrom(s, r.p).filter(o => !o.fin && o.pos >= r.pos && o.pos <= r.pos + (P.ahead || 0));
    if (hit.length) powerStep(s, r, 'fischietto! Multa ' + hit.map(o => aIt(nm(o.id).it)).join(', ') + '.', 'whistle! Fines ' + hit.map(o => no(o.id).en).join(', ') + '.');
    for (const o of hit) { if (shielded(o)) shieldStep(s, o); else if (moveRacer(s, o, o.pos - P.back, 'power', r.id)) land(s, o, 0); }
  } else if (e === 'bonusPerPassed') {
    const k = Math.min(P.max, RL.passed.length * P.per);
    if (k > 0) { powerStep(s, r, 'coro di sorpasso, +' + k + '!', 'overtaking chant, +' + k + '!'); moveRacer(s, r, r.pos + k, 'power', r.id); }
  } else if (e === 'callToTable' && P.faces.includes(RL.face)) {
    const near = othersFrom(s, r.p).filter(o => !o.fin && o.pos > r.pos && o.pos - r.pos <= P.range);
    if (near.length) powerStep(s, r, '«È pronto!» Tutti a tavola!', '"Lunch is ready!" Everyone to the table!');
    for (const o of near) {
      if (shielded(o)) { shieldStep(s, o); continue; }
      if (moveRacer(s, o, r.pos - (P.behind || 0), 'power', r.id)) land(s, o, 0);
    }
  } else if (e === 'sadSong' && P.faces.includes(RL.face)) {
    powerStep(s, r, 'attacca la canzone triste: tutti gli altri arretrano di ' + P.back + '.', 'starts the sad song: everyone else steps back ' + P.back + '.');
    for (const o of othersFrom(s, r.p)) { if (o.fin) continue; if (shielded(o)) shieldStep(s, o); else if (moveRacer(s, o, o.pos - P.back, 'power', r.id)) land(s, o, 0); }
  }
}

// true se, all'inizio del tiro, aid era il corridore subito davanti a qid (anche a pari merito)
function justAhead(RL, qid, aid) {
  const sp = RL.startPos; const mine = sp[qid]; let min = Infinity;
  for (const id of Object.keys(sp)) if (id !== qid && sp[id] > mine && sp[id] < min) min = sp[id];
  return sp[aid] === min;
}

/** Reazioni degli altri corridori, in ordine di turno a partire da quello dopo il giocatore attivo. */
function reactions(s, act) {
  const RL = s.race.turn.roll;
  for (const q of othersFrom(s, act.p)) {
    if (q.fin) continue;
    const e = eff(q), P = prm(q);
    if (e === 'tailAhead' && RL.raw.some(f => P.faces.includes(f)) && justAhead(RL, q.id, act.id)) {
      powerStep(s, q, 'tallona ' + no(act.id).it + ': sfreccia avanti di ' + P.steps + '!', 'tails ' + no(act.id).en + ': zooms ' + P.steps + ' forward!');
      if (moveRacer(s, q, q.pos + P.steps, 'power', q.id)) land(s, q, 0);
    } else if (e === 'watchSites' && RL.passed.includes(q.id) && !act.fin) {
      powerStep(s, q, '«Ma dove corri?» ' + nm(act.id).it + ' torna indietro di ' + P.pushBack + '.', '"Where are you rushing to?" ' + nm(act.id).en + ' goes back ' + P.pushBack + '.', { target: act.id });
      if (shielded(act)) shieldStep(s, act); else if (moveRacer(s, act, act.pos - P.pushBack, 'power', q.id)) land(s, act, 0);
    } else if (e === 'likeStep' && RL.passed.includes(q.id)) {
      powerStep(s, q, nm(act.id).it + ' le lascia un like: +' + P.steps + '.', nm(act.id).en + ' leaves a like: +' + P.steps + '.');
      if (moveRacer(s, q, q.pos + P.steps, 'power', q.id)) land(s, q, 0);
    } else if (e === 'hostDrink' && RL.moved && Math.abs(RL.end - q.pos) <= (P.range || 0) && act.pos === RL.end && !act.fin && !act.skip) {
      powerStep(s, q, 'offre da bere ' + aIt(nm(act.id).it) + '.', 'pours ' + no(act.id).en + ' a drink.', { target: act.id });
      if (shielded(act)) shieldStep(s, act); else { act.skip = true; step(s, { k: 'stuck', racer: act.id, p: act.p, why: 'oste' }, nm(act.id).it + ' salterà il prossimo turno.', nm(act.id).en + ' will skip their next turn.'); }
    } else if (e === 'follow' && RL.moved && Math.abs(RL.start - q.pos) <= P.range && RL.end - (P.behind || 0) > q.pos) {
      powerStep(s, q, 'segue ' + no(act.id).it + '.', 'follows ' + no(act.id).en + '.', { target: act.id });
      if (moveRacer(s, q, RL.end - (P.behind || 0), 'power', q.id)) land(s, q, 0);
    }
  }
}

function afterRoll(s, r) {
  const race = s.race; const T = race.turn;
  if (s._chain) { s.stats.maxChain = Math.max(s.stats.maxChain, s._chain.moves); race.maxChain = Math.max(race.maxChain || 0, s._chain.moves); }
  s._chain = null;
  // statistica: chi guida quando qualcuno supera metà percorso
  if (race.halfLeader === null) {
    const L = rankList(s)[0];
    if (L && L.pos >= Math.ceil(D().finish / 2)) race.halfLeader = L.id;
  }
  if (race.finishers.length) { endRace(s, 'finish'); return; }
  // tiro extra (T-Days): al massimo uno per turno
  if (T.extraPending && !T.extraUsed && !r.fin) {
    T.extraUsed = true; T.extraPending = false;
    step(s, { k: 'extraRoll', p: r.p, racer: r.id }, nm(r.id).it + ' tira ancora!', nm(r.id).en + ' rolls again!');
    race.phase = 'roll';
    return;
  }
  markIdle(s, r, !T.moved, false);
  advanceTurn(s);
  beginTurn(s);
}

function endRace(s, why) {
  const race = s.race; const rk = rankList(s);
  const places = [];
  rk.forEach((r, i) => {
    const place = i + 1; const pts = s.cfg.placePoints[i] || 0; const pl = s.players[r.p];
    pl.points += pts; pl.places.push(place);
    if (place === 1) pl.golds++; else if (place === 2) pl.silvers++; else if (place === 3) pl.bronzes++;
    places.push({ p: r.p, racer: r.id, place, points: pts, pos: r.pos });
    if (!r.fin && pts > 0) {
      const medal = [['oro', 'gold'], ['argento', 'silver'], ['bronzo', 'bronze']][i];
      step(s, { k: 'finish', racer: r.id, p: r.p, place, points: pts, byPosition: true },
        nm(r.id).it + ' è ' + (place) + '° in classifica: ' + medal[0] + ' (+' + pts + ').', nm(r.id).en + ' is #' + place + ' in the standings: ' + medal[1] + ' (+' + pts + ').');
    }
    s.players[r.p].spent.push(r.id);
  });
  const res = { race: race.no, places, rounds: race.round, rolls: race.rolls, skips: race.skips, why, halfLeader: race.halfLeader,
    maxIdleRun: race.maxIdleRun, maxSkipRun: race.maxSkipRun, spaceFires: race.spaceFires, maxChain: race.maxChain || 0, order: race.order.slice() };
  s.results.push(res);
  step(s, { k: 'raceEnd', race: race.no, places, why, standings: s.players.map(pl => ({ p: pl.id, points: pl.points })) },
    'Fine gara ' + (race.no + 1) + '! Vince ' + no(places[0].racer).it + '.', 'Race ' + (race.no + 1) + ' over! ' + nm(places[0].racer).en + ' wins.');
  s.raceNo++;
  race.phase = 'over';
  if (s.raceNo >= s.numRaces) {
    s.phase = 'over';
    const sc = scores(s); s.winner = sc[0].p;
    const f = D().factionById[s.players[s.winner].faction];
    step(s, { k: 'gameEnd', winner: s.winner, scores: sc }, 'Fine sessione! Vince ' + f.name.it + ' con ' + sc[0].points + ' punti. ' + f.cheer.it, 'Session over! ' + f.name.en + ' wins with ' + sc[0].points + ' points. ' + f.cheer.en);
  } else startChoose(s);
}

// ---------------------------------------------------------------- anteprima (per scelte e bot)
/** Casella dove finirebbe il movimento col dado di valore v (senza effetti di casella). */
function previewTarget(s, r, v) {
  const fin = D().finish; const from = r.pos; let end = Math.min(fin, from + v);
  const stop = pathStop(s, r, from, end); if (stop) end = stop.at;
  if (end > from && eff(r) === 'avoidZones' && end < fin && prm(r).zones.includes(zoneAt(end))) end = Math.min(fin, D().zoneById[zoneAt(end)].to + 1);
  if (end !== 0 && end !== fin && end - 1 !== from && allRacers(s).some(o => o !== r && !o.fin && o.pos === end && eff(o) === 'dogGuard')) end -= 1;
  return end;
}
/** Valutazione euristica di una casella d'arrivo (più alto = meglio). */
function landingScore(s, r, v) {
  const Dd = D(); const fin = Dd.finish; const t = previewTarget(s, r, v); const sp = Dd.track[t]; const k = sp.kind;
  if (t >= fin) return 1000;
  let sc = t;
  const e = eff(r);
  if (e === 'kindOverride' && (k === 'binari' || k === 'cantiere')) return sc + 4;
  if (k === 'binari') sc = sp.to;
  else if (k === 'torre') sc += 3;
  else if (k === 'reno') sc += 2;
  else if (k === 'perso') sc -= 3;
  else if (k === 'cantiere') sc -= (e === 'watchSites' ? 0 : 3.5);
  else if (k === 'osteria') sc -= 2.5;
  else if (k === 'scudati') sc += 1.5;
  else if (k === 'portico') sc += 0.4;
  else if (k === 'bus') { const a = nearestAhead(s, r); if (a) sc += Math.max(0, Math.min(6, a.pos - t)); }
  else if (k === 'evento') sc += 0.3;
  if (allRacers(s).some(o => o !== r && !o.fin && Math.abs(o.pos - t) <= (prm(o).range || 0) && eff(o) === 'hostDrink')) sc -= 3.5;
  if (e === 'fine') sc += 1.2 * allRacers(s).filter(o => o !== r && !o.fin && o.pos === t).length;
  return sc;
}

// ---------------------------------------------------------------- azioni
function legalActions(s, p) {
  if (s.phase === 'over') return [];
  if (s.phase === 'draft') {
    const d = s.draft; if (d.order[d.idx] !== p) return [];
    return d.pool.map(racer => ({ type: 'draft', p, racer }));
  }
  if (s.phase === 'choose') {
    const pl = s.players[p]; if (!pl || pl.choice) return [];
    return pl.team.filter(id => !pl.spent.includes(id)).map(racer => ({ type: 'pickRunner', p, racer }));
  }
  if (s.phase === 'race') {
    const race = s.race;
    if (race.phase === 'choice') return race.pending.p === p ? race.pending.options.map((o, i) => ({ type: 'choose', p, option: i })) : [];
    if (race.active !== p) return [];
    const r = racerOf(s, p);
    if (eff(r) === 'callParity') return [{ type: 'roll', p, call: 'even' }, { type: 'roll', p, call: 'odd' }];
    return [{ type: 'roll', p }];
  }
  return [];
}
function waitingFor(s) {
  if (s.phase === 'draft') return [s.draft.order[s.draft.idx]];
  if (s.phase === 'choose') return s.players.filter(pl => !pl.choice).map(pl => pl.id);
  if (s.phase === 'race') return [s.race.phase === 'choice' ? s.race.pending.p : s.race.active];
  return [];
}

function applyActionInPlace(s, a) {
  if (!a || typeof a !== 'object') fail('azione mancante');
  const p = a.p;
  if (s.phase === 'over') fail('la partita è finita');
  s.act++;
  if (a.type === 'draft') {
    if (s.phase !== 'draft') fail('non è il momento del draft');
    const d = s.draft; if (d.order[d.idx] !== p) fail('non tocca a te scegliere');
    const i = d.pool.indexOf(a.racer); if (i < 0) fail('corridore non disponibile');
    d.pool.splice(i, 1); s.players[p].team.push(a.racer); d.picks.push({ p, racer: a.racer }); d.idx++;
    step(s, { k: 'draftPick', p, racer: a.racer, pickNo: d.idx }, D().factionById[s.players[p].faction].name.it + ' sceglie ' + no(a.racer).it + '.', D().factionById[s.players[p].faction].name.en + ' picks ' + no(a.racer).en + '.');
    if (d.idx >= d.order.length) startChoose(s);
    return s;
  }
  if (a.type === 'pickRunner') {
    if (s.phase !== 'choose') fail('non è il momento di scegliere il corridore');
    const pl = s.players[p]; if (!pl) fail('giocatore inesistente');
    if (pl.choice) fail('hai già scelto');
    if (!pl.team.includes(a.racer) || pl.spent.includes(a.racer)) fail('corridore non disponibile');
    pl.choice = a.racer;
    step(s, { k: 'runnerChosen', p, auto: false }, 'Un\'associazione ha scelto il suo corridore (segreto).', 'An association has chosen its racer (secret).');
    if (s.players.every(x => x.choice)) startRace(s);
    return s;
  }
  if (s.phase !== 'race') fail('nessuna gara in corso');
  const race = s.race;
  if (a.type === 'roll') {
    if (race.phase !== 'roll' || race.active !== p) fail('non tocca a te tirare');
    const r = racerOf(s, p);
    if (eff(r) === 'callParity' && a.call !== 'even' && a.call !== 'odd') fail('devi dire pari o dispari');
    actRoll(s, p, a);
    return s;
  }
  if (a.type === 'choose') {
    if (race.phase !== 'choice' || race.pending.p !== p) fail('nessuna scelta in sospeso per te');
    if (!(a.option >= 0 && a.option < race.pending.options.length)) fail('opzione inesistente');
    actChoose(s, p, a);
    return s;
  }
  fail('tipo di azione sconosciuto: ' + a.type);
}
function applyAction(s, a) { return applyActionInPlace(clone(s), a); }
function isOver(s) { return s.phase === 'over'; }

function scores(s) {
  const list = s.players.map(pl => ({ p: pl.id, faction: pl.faction, points: pl.points, golds: pl.golds, silvers: pl.silvers, bronzes: pl.bronzes, lastPlace: pl.places.length ? pl.places[pl.places.length - 1] : null }));
  list.sort((a, b) => (b.points - a.points) || (b.golds - a.golds) || (b.silvers - a.silvers) || ((a.lastPlace || 99) - (b.lastPlace || 99)) || (a.p - b.p));
  list.forEach((x, i) => { x.rank = i + 1; });
  return list;
}

// ---------------------------------------------------------------- bot e timeout
function botMove(s, p) {
  const acts = legalActions(s, p);
  if (!acts.length) return null;
  const Dd = D();
  if (s.phase === 'draft') {
    const tv = { A: 3, B: 2, C: 1 };
    let best = null, bv = -1;
    acts.forEach((a, i) => { const v = (tv[Dd.racerById[a.racer].tier] || 2) + botRand(s, p, i) * 1.5; if (v > bv) { bv = v; best = a; } });
    return best;
  }
  if (s.phase === 'choose') return acts[Math.floor(botRand(s, p, 1) * acts.length)];
  const race = s.race;
  if (race.phase === 'choice') {
    const pen = race.pending; const r = R(s, pen.racer);
    if (pen.kind === 'die') {
      const a0 = landingScore(s, r, dieMove(r, pen.options[0].die)), a1 = landingScore(s, r, dieMove(r, pen.options[1].die));
      return acts[a1 > a0 ? 1 : 0];
    }
    const keep = landingScore(s, r, pen.dice[0]);
    let avg = 0; for (let f = 1; f <= 6; f++) avg += landingScore(s, r, f) / 6;
    return acts[keep >= avg ? 0 : 1];
  }
  if (acts.length > 1) return acts[Math.floor(botRand(s, p, 2) * acts.length)];
  return acts[0];
}
function timeoutAction(s, p) {
  const acts = legalActions(s, p);
  if (!acts.length) return null;
  if (s.phase === 'draft' || s.phase === 'choose') return botMove(s, p);
  return acts[0]; // tiro automatico ('pari' per la Cartomante) / opzione 0 (dado più alto, "tieni")
}

// ---------------------------------------------------------------- vista per giocatore
function viewFor(s, p) {
  const v = clone(s);
  delete v.rng; delete v.seed; delete v._chain;
  v.eventDeck = { left: s.eventDeck.length };
  v.you = p;
  if (s.phase === 'choose') for (const pl of v.players) if (pl.id !== p) { pl.chosen = !!pl.choice; pl.choice = null; }
  v.waitingFor = waitingFor(s);
  v.legal = legalActions(s, p);
  return v;
}

module.exports = {
  createGame, legalActions, applyAction, applyActionInPlace, isOver, scores, botMove, timeoutAction, viewFor,
  waitingFor, ranking, stepsSince, previewTarget, landingScore, getData, setData, reloadData,
};
