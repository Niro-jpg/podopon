#!/usr/bin/env node
'use strict';
/**
 * Simulatore di BolognaPunk 2027 v3 ("La Corsa"): bot contro bot, statistiche di bilanciamento.
 * Uso: node games/bolognapunk/tools/simulate.js [--games 2000] [--players 2,3,4,5,6] [--seed 1] [--json]
 *   --games N    sessioni per ogni numero di giocatori (default 2000)
 *   --players    elenco dei numeri di giocatori da simulare
 *   --override   JSON con modifiche a config.json (per provare varianti), es. '{"osteriaExit":5}'
 */
const E = require('./engine');

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i >= 0 ? process.argv[i + 1] : def; }
const GAMES = parseInt(arg('games', '2000'), 10);
const COUNTS = arg('players', '2,3,4,5,6').split(',').map(Number);
const SEED0 = parseInt(arg('seed', '1'), 10);
const OVERRIDE = arg('override', null) ? JSON.parse(arg('override')) : null;
const JSON_OUT = process.argv.includes('--json');

const D = E.getData();
const EST = D.config.estimate;
const RACERS = D.racers.map(r => r.id);

function playSession(n, seed) {
  let s = E.createGame({ numPlayers: n, overrides: OVERRIDE || undefined }, seed);
  let guard = 0;
  while (!E.isOver(s)) {
    const w = E.waitingFor(s);
    if (!w.length) throw new Error('nessuno deve muovere ma la partita non è finita');
    const a = E.botMove(s, w[0]);
    E.applyActionInPlace(s, a);
    if (++guard > 20000) throw new Error('sessione bloccata (loop)');
  }
  return s;
}

function pct(x) { return (100 * x).toFixed(1) + '%'; }
function pad(x, n) { x = String(x); return x.length >= n ? x : x + ' '.repeat(n - x.length); }
function lpad(x, n) { x = String(x); return x.length >= n ? x : ' '.repeat(n - x.length) + x; }

const out = { counts: {}, racers: {} };
const racerAll = {}; for (const id of RACERS) racerAll[id] = { runs: 0, golds: 0, points: 0, ptsNorm: 0, goldNorm: 0, offered: 0, picked: 0, pickPos: 0, sessionWins: 0, sessionsDrafted: 0, byCount: {} };

for (const n of COUNTS) {
  const st = {
    sessions: 0, turns: [], minutes: [], raceRounds: [], seatWins: new Array(n).fill(0), races: 0,
    halfLeaderRaces: 0, halfLeaderWins: 0, capped: 0, maxSkipRun: 0, maxIdleRun: 0, maxChain: 0,
    skipRunSum: 0, skipRunCount: 0, skipsTotal: 0, spaceFires: {}, gold1stTurn: new Array(n).fill(0), loops: 0,
  };
  const rs = {}; for (const id of RACERS) rs[id] = { runs: 0, golds: 0, points: 0, offered: 0, picked: 0, pickPos: 0 };
  const placePts = D.config.placePoints; let ptsPerRace = 0; for (let i = 0; i < n; i++) ptsPerRace += placePts[i] || 0;
  for (let g = 0; g < GAMES; g++) {
    let s;
    try { s = playSession(n, SEED0 * 100003 + n * 7919 + g); } catch (e) { st.loops++; console.error(e.message); continue; }
    st.sessions++;
    let rolls = 0, skips = 0;
    for (const r of s.results) {
      st.races++; rolls += r.rolls; skips += r.skips; st.skipsTotal += r.skips; st.raceRounds.push(r.rounds);
      if (r.why === 'cap') st.capped++;
      if (r.halfLeader) { st.halfLeaderRaces++; if (r.places[0].racer === r.halfLeader) st.halfLeaderWins++; }
      st.maxSkipRun = Math.max(st.maxSkipRun, r.maxSkipRun); st.maxIdleRun = Math.max(st.maxIdleRun, r.maxIdleRun);
      st.maxChain = Math.max(st.maxChain, r.maxChain);
      for (const k of Object.keys(r.spaceFires)) st.spaceFires[k] = (st.spaceFires[k] || 0) + r.spaceFires[k];
      const firstSeat = r.order.indexOf(r.places[0].p); st.gold1stTurn[firstSeat]++;
      for (const pl of r.places) { const x = rs[pl.racer]; x.runs++; x.points += pl.points; if (pl.place === 1) x.golds++; }
    }
    // pick: pool e ordine di scelta
    const picks = s.draft.picks;
    const pool0 = s.draft.pool0 || [];
    for (const id of pool0) rs[id].offered++;
    picks.forEach((pk, i) => { rs[pk.racer].picked++; rs[pk.racer].pickPos += i / Math.max(1, picks.length - 1); });
    const sc = E.scores(s); st.seatWins[sc[0].p]++;
    for (const pl of s.players) for (const id of pl.team) { racerAll[id].sessionsDrafted++; if (pl.id === sc[0].p) racerAll[id].sessionWins++; }
    const turns = rolls + skips;
    st.turns.push(turns);
    const sec = rolls * EST.secondsPerRoll + skips * EST.secondsPerSkippedTurn + picks.length * EST.secondsPerDraftPick + s.numRaces * EST.secondsPerRunnerChoice;
    st.minutes.push(sec / 60);
    // corse di stop consecutivi (skip) per giocatore: già nel massimo; media dei massimi per gara
    for (const r of s.results) { st.skipRunSum += r.maxSkipRun; st.skipRunCount++; }
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const q = (a, f) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(f * b.length))]; };
  const fair = 1 / n;
  const seatRates = st.seatWins.map(w => w / st.sessions);
  const C = {
    n, sessions: st.sessions, races: s0(D.config.racesByPlayers[String(n)]),
    turnsAvg: avg(st.turns), minutesAvg: avg(st.minutes), minutesP10: q(st.minutes, 0.1), minutesP90: q(st.minutes, 0.9),
    raceRoundsAvg: avg(st.raceRounds), raceRoundsMax: Math.max(...st.raceRounds),
    seatRates, seatMaxDev: Math.max(...seatRates.map(x => Math.abs(x - fair))),
    goldByTurnOrder: st.gold1stTurn.map(x => x / st.races),
    halfLeaderWin: st.halfLeaderWins / Math.max(1, st.halfLeaderRaces),
    capped: st.capped / st.races, loops: st.loops, maxSkipRun: st.maxSkipRun, maxIdleRun: st.maxIdleRun, avgMaxSkipRunPerRace: st.skipRunSum / Math.max(1, st.skipRunCount), skipsPerRacerRace: st.skipsTotal / Math.max(1, st.races * n),
    maxChain: st.maxChain, spacePerRace: {},
  };
  for (const k of Object.keys(st.spaceFires).sort()) C.spacePerRace[k] = st.spaceFires[k] / st.races;
  C.racers = {};
  let sumIdx = 0, cnt = 0;
  for (const id of RACERS) {
    const x = rs[id]; if (!x.runs) continue;
    const goldIdx = (x.golds / x.runs) * n; const ptsIdx = (x.points / x.runs) / (ptsPerRace / n);
    C.racers[id] = { runs: x.runs, goldRate: x.golds / x.runs, goldIdx, ptsIdx, pickRate: x.picked / Math.max(1, x.offered) };
    sumIdx += goldIdx; cnt++;
    const A = racerAll[id]; A.runs += x.runs; A.goldNorm += goldIdx; A.ptsNorm += ptsIdx; A.offered += x.offered; A.picked += x.picked; A.pickPos += x.pickPos; A.byCount[n] = goldIdx;
  }
  out.counts[n] = C;
}
function s0(x) { return x; }

// ---------------------------------------------------------------- stampa
if (JSON_OUT) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log('BolognaPunk 2027 v3 — ' + GAMES + ' sessioni per numero di giocatori' + (OVERRIDE ? ' — override ' + JSON.stringify(OVERRIDE) : ''));
console.log('');
console.log(pad('gioc.', 6) + pad('gare', 5) + pad('turni', 7) + pad('min (p10-p90)', 18) + pad('round/gara (max)', 18) + pad('seme max scarto', 16) + pad('leader a metà vince', 20) + pad('bloccate', 9) + pad('max stop di fila', 17) + 'catena max');
for (const n of COUNTS) {
  const C = out.counts[n];
  console.log(pad(n, 6) + pad(C.races, 5) + pad(C.turnsAvg.toFixed(0), 7) + pad(C.minutesAvg.toFixed(1) + ' (' + C.minutesP10.toFixed(1) + '-' + C.minutesP90.toFixed(1) + ')', 18) +
    pad(C.raceRoundsAvg.toFixed(1) + ' (' + C.raceRoundsMax + ')', 18) + pad((100 * C.seatMaxDev).toFixed(1) + ' pt', 16) + pad(pct(C.halfLeaderWin), 20) +
    pad(pct(C.capped) + (C.loops ? ' L' + C.loops : ''), 9) + pad(C.maxSkipRun + ' (fermi: ' + C.maxIdleRun + ')', 17) + C.maxChain);
}
console.log('');
console.log('Turni saltati: media per corridore per gara ' + COUNTS.map(n => n + 'g ' + out.counts[n].skipsPerRacerRace.toFixed(2)).join('  ') + '  | massimo di fila: ' + Math.max(...COUNTS.map(n => out.counts[n].maxSkipRun)));
console.log('');
console.log('Vittorie di sessione per posto (equo = 1/n):');
for (const n of COUNTS) console.log('  ' + n + 'g: ' + out.counts[n].seatRates.map((x, i) => 'P' + i + ' ' + pct(x)).join('  ') + '   | ori per ordine di turno in gara: ' + out.counts[n].goldByTurnOrder.map(pct).join(' '));
console.log('');
console.log('Caselle speciali: attivazioni medie per gara');
const kinds = Array.from(new Set([].concat(...COUNTS.map(n => Object.keys(out.counts[n].spacePerRace))))).sort();
console.log('  ' + pad('tipo', 10) + COUNTS.map(n => lpad(n + 'g', 7)).join(''));
for (const k of kinds) console.log('  ' + pad(k, 10) + COUNTS.map(n => lpad((out.counts[n].spacePerRace[k] || 0).toFixed(2), 7)).join(''));
console.log('');
console.log('Corridori: indice ori (1.00 = media; vittorie di gara x n) mediato sui numeri di giocatori, indice punti, pick rate');
const rows = RACERS.map(id => {
  const A = racerAll[id]; const k = Object.keys(A.byCount).length;
  return { id, gold: A.goldNorm / k, pts: A.ptsNorm / k, pick: A.picked / Math.max(1, A.offered), pickPos: A.pickPos / Math.max(1, A.picked), sess: A.sessionWins / Math.max(1, A.sessionsDrafted), byCount: A.byCount, runs: A.runs };
}).sort((a, b) => b.gold - a.gold);
console.log('  ' + pad('corridore', 15) + pad('ori', 7) + pad('punti', 7) + COUNTS.map(n => lpad(n + 'g', 6)).join('') + '  ' + pad('pick', 7) + pad('pos.pick', 9) + 'flag');
let flagged = 0;
for (const r of rows) {
  const flag = r.gold > 1.35 ? 'TROPPO FORTE' : r.gold < 0.65 ? 'TROPPO DEBOLE' : '';
  if (flag) flagged++;
  console.log('  ' + pad(r.id, 15) + pad(r.gold.toFixed(2), 7) + pad(r.pts.toFixed(2), 7) + COUNTS.map(n => lpad(r.byCount[n] !== undefined ? r.byCount[n].toFixed(2) : '-', 6)).join('') + '  ' + pad(pct(r.pick), 7) + pad(r.pickPos.toFixed(2), 9) + flag);
}
console.log('');
console.log('Corridori fuori banda 0.65-1.35: ' + flagged);
const okSeat = COUNTS.every(n => out.counts[n].seatMaxDev <= 0.05);
const okTime = COUNTS.every(n => out.counts[n].minutesAvg >= 15 && out.counts[n].minutesAvg <= 25);
const okSkip = COUNTS.every(n => out.counts[n].maxSkipRun <= 1);
const okStuck = COUNTS.every(n => out.counts[n].capped === 0 && !out.counts[n].loops);
const okHalf = COUNTS.every(n => out.counts[n].halfLeaderWin < 0.6);
console.log('CRITERI: posti ' + (okSeat ? 'OK' : 'NO') + ' | corridori ' + (flagged ? 'NO' : 'OK') + ' | durata ' + (okTime ? 'OK' : 'NO') + ' | stop di fila ' + (okSkip ? 'OK' : 'NO') + ' | bloccate ' + (okStuck ? 'OK' : 'NO') + ' | leader a metà <60% ' + (okHalf ? 'OK' : 'NO'));
