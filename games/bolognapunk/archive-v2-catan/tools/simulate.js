#!/usr/bin/env node
'use strict';
/**
 * BolognaPunk 2027 — simulatore Monte Carlo (regole v2).
 * Uso: node simulate.js [--games 2000] [--players 2,3,4,5,6] [--seed 1] [--check 30] [--tournament 1500] [--chunk 250] [--json out.json]
 *   --games N       partite per ciascun numero di giocatori (fazioni assegnate a caso, tutti i posti col bot 'bilanciato')
 *   --check N       per le prime N partite di ogni gruppo verifica che ogni azione del bot sia in legalActions() e usa applyAction (copia)
 *   --tournament N  partite extra a 3 e 4 giocatori con profili bot misti (test strategia dominante)
 *   --chunk N       partite per worker thread (parallelismo)
 */
const E = require('./engine');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const args = process.argv.slice(2);
function opt(name, def) { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; }
const GAMES = parseInt(opt('games', '2000'), 10);
const PLAYERS = String(opt('players', '2,3,4,5,6')).split(',').map(Number);
const SEED = parseInt(opt('seed', '1'), 10);
const CHECK = parseInt(opt('check', '30'), 10);
const TOURN = parseInt(opt('tournament', '1500'), 10);
const CHUNK = parseInt(opt('chunk', '250'), 10);
const JSON_OUT = opt('json', null);
const SEC_PER_TURN = 25;
const MAX_ACTIONS = 30000;

function canon(a) { const o = {}; for (const k of Object.keys(a).sort()) if (k !== 'auto') o[k] = a[k]; return JSON.stringify(o); }
function lcg(seed) { let x = seed >>> 0; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }

/** Gioca una partita completa con i bot. */
function playGame(n, seed, profiles, verify, factions) {
  let s = E.createGame({ numPlayers: n, factions }, seed);
  let actions = 0;
  while (!E.isOver(s)) {
    const who = s.pending.length ? s.pending[0].player : s.active;
    const a = E.botMove(s, who, profiles[who]);
    if (!a) throw new Error('Il bot non ha restituito azioni (seed ' + seed + ')');
    if (verify) {
      const legal = new Set(E.legalActions(s, who).map(canon));
      if (!legal.has(canon(a))) throw new Error('Azione del bot non presente in legalActions: ' + JSON.stringify(a) + ' seed ' + seed);
      s = E.applyAction(s, a);
    } else E.applyActionInPlace(s, a);
    if (++actions > MAX_ACTIONS) throw new Error('Troppe azioni (seed ' + seed + ')');
  }
  return { s, actions };
}

function median(a) { const b = a.slice().sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
function pct(x) { return (100 * x).toFixed(1) + '%'; }
function avg(a) { return a.reduce((x, y) => x + y, 0) / a.length; }

function emptyR(n) {
  const D = E.getData();
  const R = { n, games: 0, turns: [], rounds: [], wins: new Array(n).fill(0), cap: 0, spread: [], winVp: [], loserVp: [],
    attacks: [], attackWon: 0, attackLost: 0, events: [], actions: [], tramOpen: 0, tramRound: [],
    charWin: {}, charLose: {}, cardWin: {}, cardLose: {}, recruitedTotal: {}, playedTotal: {}, pilgrimWin: 0, pilgrimLose: 0,
    vpSources: { fama: 0, control: 0, tokens: 0, hidden: 0 }, facWins: {}, facSeats: {}, fullZones: [], placeBlocked: 0, turnsTotal: 0 };
  for (const c of D.characters) { R.charWin[c.id] = 0; R.charLose[c.id] = 0; R.recruitedTotal[c.id] = 0; }
  for (const c of D.actions) { R.cardWin[c.id] = 0; R.cardLose[c.id] = 0; R.playedTotal[c.id] = 0; }
  for (const f of D.factions) { R.facWins[f.id] = 0; R.facSeats[f.id] = 0; }
  return R;
}

function runBatch(n, games, seed0, verifyN, factionSeed) {
  const D = E.getData();
  const R = emptyR(n);
  const prof = new Array(n).fill('bilanciato');
  const rnd = lcg(factionSeed);
  const ids = D.factions.map(f => f.id);
  for (let g = 0; g < games; g++) {
    // fazioni a caso, senza doppioni
    const pool = ids.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const facs = pool.slice(0, n);
    const { s, actions } = playGame(n, seed0 + g, prof, g < verifyN, facs);
    R.games++;
    R.actions.push(actions);
    R.turns.push(s.turn); R.rounds.push(s.round);
    R.wins[s.winner]++;
    for (let p = 0; p < n; p++) R.facSeats[facs[p]]++;
    R.facWins[facs[s.winner]]++;
    if (s.endReason === 'cap') R.cap++;
    if (s.tram.open) { R.tramOpen++; R.tramRound.push(s.tram.openedRound); }
    R.fullZones.push(D.zones.filter(z => s.chars.filter(c => c.zone === z.id).length >= E.capacity(s, z.id)).length);
    const sc = E.scores(s);
    const w = sc[s.winner];
    const others = sc.filter(x => x.player !== s.winner).map(x => x.vp);
    R.spread.push(w.vp - avg(others)); R.winVp.push(w.vp); R.loserVp.push(avg(others));
    R.vpSources.fama += w.fama; R.vpSources.control += w.control; R.vpSources.tokens += w.tokens; R.vpSources.hidden += w.hidden;
    R.attacks.push(s.attacks); R.attackWon += s.stats.attacks.won; R.attackLost += s.stats.attacks.lost; R.events.push(s.stats.events);
    for (let p = 0; p < n; p++) {
      const win = p === s.winner;
      for (const id of Object.keys(R.charWin)) {
        const k = s.stats.recruited[p][id] || 0; R.recruitedTotal[id] += k;
        if (k > 0) { if (win) R.charWin[id]++; else R.charLose[id]++; }
      }
      for (const id of Object.keys(R.cardWin)) {
        let k = s.stats.played[p][id] || 0;
        if (id === 'medaglia') k = s.players[p].medals.length;
        R.playedTotal[id] += k;
        if (k > 0) { if (win) R.cardWin[id]++; else R.cardLose[id]++; }
      }
      if (s.stats.pilgrimages[p] > 0) { if (win) R.pilgrimWin++; else R.pilgrimLose++; }
    }
  }
  return R;
}

function mergeR(a, b) {
  for (const k of Object.keys(b)) {
    if (k === 'n') continue;
    if (Array.isArray(b[k])) { if (typeof b[k][0] === 'number' && (k === 'wins')) b[k].forEach((v, i) => { a[k][i] += v; }); else a[k].push(...b[k]); }
    else if (typeof b[k] === 'number') a[k] += b[k];
    else if (b[k] && typeof b[k] === 'object') for (const j of Object.keys(b[k])) a[k][j] = (a[k][j] || 0) + b[k][j];
  }
  return a;
}

function report(R) {
  const D = E.getData();
  const L = [];
  const n = R.n, g = R.games, losers = g * (n - 1);
  const minutes = R.turns.map(t => t * SEC_PER_TURN / 60);
  L.push(`=== ${n} giocatori — ${g} partite (fazioni a caso) ===`);
  L.push(`Turni:  media ${avg(R.turns).toFixed(1)}  mediana ${median(R.turns)}  min ${Math.min(...R.turns)}  max ${Math.max(...R.turns)}`);
  L.push(`Round:  media ${avg(R.rounds).toFixed(1)}  mediana ${median(R.rounds)}  min ${Math.min(...R.rounds)}  max ${Math.max(...R.rounds)}`);
  const mins = minutes.slice().sort((a, b) => a - b);
  L.push(`Minuti stimati (${SEC_PER_TURN}s/turno): media ${avg(minutes).toFixed(1)}  mediana ${median(minutes).toFixed(1)}  P10 ${mins[Math.floor(g * 0.1)].toFixed(1)}  P90 ${mins[Math.floor(g * 0.9)].toFixed(1)}`);
  const fair = 1 / n;
  const wr = R.wins.map(w => w / g);
  const maxDev = Math.max(...wr.map(x => Math.abs(x - fair)));
  L.push(`Vittorie per posto: ${wr.map((x, i) => `P${i + 1} ${pct(x)}`).join('  ')}  (equo ${pct(fair)}, scarto max ${(maxDev * 100).toFixed(1)} pp)`);
  const facIds = Object.keys(R.facWins).filter(f => R.facSeats[f] > 0);
  const fr = facIds.map(f => ({ f, r: R.facWins[f] / R.facSeats[f] }));
  const facDev = Math.max(...fr.map(x => Math.abs(x.r - fair)));
  L.push(`Vittorie per fazione (per posto occupato): ${fr.map(x => `${x.f} ${pct(x.r)}`).join('  ')}  (scarto max ${(facDev * 100).toFixed(1)} pp)`);
  L.push(`Partite finite al limite di round senza vincitore a PV: ${pct(R.cap / g)}`);
  L.push(`PV vincitore medio ${avg(R.winVp).toFixed(2)}  PV medio altri ${avg(R.loserVp).toFixed(2)}  scarto medio vincitore-altri ${avg(R.spread).toFixed(2)}`);
  const vs = R.vpSources, tot = vs.fama + vs.control + vs.tokens + vs.hidden;
  L.push(`PV del vincitore per fonte: Fama ${pct(vs.fama / tot)}  Controllo ${pct(vs.control / tot)}  Gettoni ${pct(vs.tokens / tot)}  Medaglie ${pct(vs.hidden / tot)}`);
  L.push(`Ondate per partita ${avg(R.attacks).toFixed(2)}  respinte ${pct(R.attackWon / Math.max(1, R.attackWon + R.attackLost))}   Eventi per partita ${avg(R.events).toFixed(2)}   Azioni motore per partita ${avg(R.actions).toFixed(0)}`);
  L.push(`Tram inaugurato nel ${pct(R.tramOpen / g)} delle partite (round medio ${R.tramRound.length ? avg(R.tramRound).toFixed(1) : '-'})   Zone piene a fine partita (media) ${avg(R.fullZones).toFixed(2)} su ${E.getData().zones.length}`);
  L.push(`Pellegrinaggio usato: vincitori ${pct(R.pilgrimWin / g)}  perdenti ${pct(R.pilgrimLose / losers)}`);
  L.push('Personaggi — % vincitori che l\'hanno reclutato / % perdenti / reclutamenti per partita:');
  const flags = [];
  for (const id of Object.keys(R.charWin)) {
    const w = R.charWin[id] / g, l = R.charLose[id] / losers;
    const flag = (w > 0.75 && l < 0.5) ? '  <-- DOMINANTE' : (R.recruitedTotal[id] / g < 0.05 ? '  <-- MORTO' : '');
    if (flag) flags.push(id + flag);
    L.push(`  ${id.padEnd(14)} ${pct(w).padStart(6)} / ${pct(l).padStart(6)}  ${(R.recruitedTotal[id] / g).toFixed(2)}${flag}`);
  }
  L.push('Carte Dritta — % vincitori che l\'hanno giocata/tenuta / % perdenti / usi per partita:');
  for (const id of Object.keys(R.cardWin)) {
    const w = R.cardWin[id] / g, l = R.cardLose[id] / losers;
    const flag = (w > 0.75 && l < 0.5) ? '  <-- DOMINANTE' : (R.playedTotal[id] / g < 0.02 ? '  <-- MORTA' : '');
    if (flag) flags.push(id + flag);
    L.push(`  ${id.padEnd(18)} ${pct(w).padStart(6)} / ${pct(l).padStart(6)}  ${(R.playedTotal[id] / g).toFixed(2)}${flag}`);
  }
  const med = median(minutes);
  const lo = n >= 5 ? 25 : 20, hi = n >= 5 ? 40 : 35;
  const lengthOk = med >= lo && med <= hi;
  L.push(`CRITERI: fine partita ${R.cap / g < 0.01 ? 'OK' : 'KO'} | equita' posti ${maxDev <= 0.06 ? 'OK' : 'KO'} | equita' fazioni ${facDev <= 0.05 ? 'OK' : 'KO'} | nessuna carta dominante ${flags.some(f => f.includes('DOMINANTE')) ? 'KO' : 'OK'} | durata ${lengthOk ? 'OK' : 'KO'} (${lo}-${hi} min)`);
  return { text: L.join('\n'), maxDev, facDev, fr, cap: R.cap / g, medianMin: med, flags };
}

function tournament(n, games, seed0) {
  const names = Object.keys(E.PROFILES);
  const ids = E.getData().factions.map(f => f.id);
  const seats = {}, wins = {};
  for (const k of names) { seats[k] = 0; wins[k] = 0; }
  const next = lcg(seed0);
  for (let g = 0; g < games; g++) {
    const prof = []; for (let p = 0; p < n; p++) prof.push(names[Math.floor(next() * names.length)]);
    const pool = ids.slice(); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const { s } = playGame(n, seed0 + 100000 + g, prof, false, pool.slice(0, n));
    for (let p = 0; p < n; p++) seats[prof[p]]++;
    wins[prof[s.winner]]++;
  }
  return { n, seats, wins };
}
function tournamentText(t) {
  const L = [`--- Torneo profili bot misti, ${t.n} giocatori (win rate per posto occupato; equo ${pct(1 / t.n)}) ---`];
  for (const k of Object.keys(t.seats)) L.push(`  ${k.padEnd(12)} ${pct(t.wins[k] / Math.max(1, t.seats[k]))}  (${t.seats[k]} posti)`);
  return L.join('\n');
}

// ---------------------------------------------------------------------------
// Esecuzione parallela: i gruppi vengono spezzati in blocchi da CHUNK partite, un worker per blocco.
// ---------------------------------------------------------------------------
function runJob(job) {
  if (job.kind === 'batch') return { kind: 'batch', n: job.n, R: runBatch(job.n, job.games, job.seed, job.check, job.fseed) };
  return { kind: 'tournament', n: job.n, T: tournament(job.n, job.games, job.seed) };
}

if (!isMainThread) {
  parentPort.postMessage(runJob(workerData));
} else {
  const t0 = Date.now();
  const jobs = [];
  for (const n of PLAYERS) {
    for (let start = 0, c = 0; start < GAMES; start += CHUNK, c++) {
      const games = Math.min(CHUNK, GAMES - start);
      jobs.push({ kind: 'batch', n, games, seed: SEED * 1000003 + n * 7919 + start, check: c === 0 ? CHECK : 0, fseed: SEED * 97 + n * 131 + c });
    }
  }
  if (TOURN > 0) for (const n of [3, 4]) for (let start = 0; start < TOURN; start += CHUNK) jobs.push({ kind: 'tournament', n, games: Math.min(CHUNK, TOURN - start), seed: SEED * 31 + n + start * 17 });
  const poolSize = Math.max(1, os.cpus().length);
  const results = [];
  let next = 0;
  function launch() {
    if (next >= jobs.length) return Promise.resolve();
    const j = jobs[next++];
    return new Promise((resolve, reject) => {
      const w = new Worker(__filename, { workerData: j, argv: process.argv.slice(2) });
      w.on('message', m => { results.push(m); resolve(); }); w.on('error', reject);
    }).then(launch);
  }
  Promise.all(Array.from({ length: Math.min(poolSize, jobs.length) }, launch)).then(() => {
    const out = []; const summary = {};
    for (const n of PLAYERS) {
      const R = results.filter(r => r.kind === 'batch' && r.n === n).reduce((acc, r) => mergeR(acc, r.R), emptyR(n));
      const rep = report(R);
      out.push(rep.text, '');
      summary[n] = { maxDevPP: +(rep.maxDev * 100).toFixed(1), factionMaxDevPP: +(rep.facDev * 100).toFixed(1), capPct: +(rep.cap * 100).toFixed(2), medianMinutes: +rep.medianMin.toFixed(1), flags: rep.flags, factions: rep.fr };
      console.log(rep.text + '\n');
    }
    for (const n of [3, 4]) {
      const ts = results.filter(r => r.kind === 'tournament' && r.n === n);
      if (!ts.length) continue;
      const T = ts.reduce((acc, r) => { for (const k of Object.keys(r.T.seats)) { acc.seats[k] = (acc.seats[k] || 0) + r.T.seats[k]; acc.wins[k] = (acc.wins[k] || 0) + r.T.wins[k]; } return acc; }, { n, seats: {}, wins: {} });
      const t = tournamentText(T); out.push(t, ''); console.log(t + '\n');
    }
    console.log('Tempo di simulazione: ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
    if (JSON_OUT) require('fs').writeFileSync(JSON_OUT, JSON.stringify({ summary, text: out.join('\n') }, null, 2));
  }).catch(err => { console.error(err); process.exit(1); });
}
