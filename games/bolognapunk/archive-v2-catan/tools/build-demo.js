#!/usr/bin/env node
'use strict';
// Genera public/demo.js: stati reali del motore (bot contro bot) per le schermate ?demo=board|market|prompt|event|results|lobby|six.
// Uso: node games/bolognapunk/tools/build-demo.js
const fs = require('fs');
const path = require('path');
const E = require('./engine');
const { Room } = require('../server/room');
const { diffEvents } = require('../server/events');
const { loadClientData } = require('../server/index');

const DIR = path.join(__dirname, '..');
const actor = (s) => (s.pending.length ? s.pending[0].player : s.active);

// stanza finta (nessun socket, nessun timer) con n posti
function mkRoom(n) {
  const r = new Room('DEMO', () => {}, { botDelay: [1, 1] });
  r.settings.seats = n;
  r.addPlayer('d'.repeat(20), { name: 'You', avatar: { color: 3, eyes: 1, mouth: 1, acc: 2 } }, () => {});
  r.start();
  r.stopTimers();
  return r;
}
function payload(r, seat, ev, extra) {
  const p = { seat, id: 'x' };
  r.phase = E.isOver(r.state) ? 'over' : 'game';
  if (r.phase === 'over') r.results = { scores: E.scores(r.state), winner: r.state.winner, reason: r.state.endReason };
  const m = r.statePayload(p, { ev: ev || [] });
  m.deadline = m.over ? null : 1; // il client lo sostituisce con "adesso + 41 s"
  m.deadlineKind = 'turn';
  return Object.assign(m, extra || {});
}
// avanza con i bot finche' pred(s) e' vera; ritorna gli eventi dell'ultima azione
function runUntil(r, pred, limit = 40000) {
  let last = [];
  for (let i = 0; i < limit; i++) {
    const s = r.state;
    if (pred(s, last)) return last;
    if (E.isOver(s)) return last;
    const who = actor(s);
    const a = E.botMove(s, who, r.seats[who] && r.seats[who].profile ? r.seats[who].profile : 'bilanciato') || { type: 'endTurn', player: who };
    const next = E.applyAction(s, a);
    last = diffEvents(s, next, a).map((e, k) => Object.assign(e, { n: i * 4 + k }));
    r.state = next;
  }
  throw new Error('condizione non raggiunta');
}

const out = { data: loadClientData(path.join(DIR, 'data')), states: {}, lobby: null };
const history = (r) => []; // niente storico: il registro parte vuoto

// board: 4 giocatori, tocca al posto 0, fase main, round avanzato (si riprova finche' la partita non finisce prima)
{
  let r;
  for (let attempt = 0; attempt < 12; attempt++) {
    r = mkRoom(4);
    runUntil(r, (s) => s.phase === 'main' && s.active === 0 && !s.pending.length && s.round >= 5 && s.players[0].hand.length > 0 && s.market.every(Boolean) && E.legalActions(s, 0).some((a) => a.type === 'recruit') && E.legalActions(s, 0).some((a) => a.type === 'trade'));
    if (!E.isOver(r.state)) break;
  }
  if (E.isOver(r.state)) throw new Error('nessuno stato di demo adatto');
  const recr = r.state.chars.find((c) => c.owner === 1 && c.type !== 'residente');
  out.states.board = payload(r, 0, [], { history: [{ k: 'recruit', n: 1, p: 1, type: recr ? recr.type : 'residente', zone: 'piazza' }, { k: 'roll', n: 3, p: 0, d1: 2, d2: 4, sum: 6, produced: ['quadrilatero'], gains: [{ sfoglia: 2 }, {}, {}, {}] }, { k: 'end', n: 4, p: 3 }] });
  out.eventId = r.state.lastEvent;
}
// prompt: scarto dopo un 7 (visto dal giocatore che deve scartare)
{
  const r = mkRoom(3);
  runUntil(r, (s) => s.pending.length && s.pending[0].type === 'discard' && s.round >= 3);
  out.states.prompt = payload(r, r.state.pending[0].player);
}
// evento: stato subito dopo che e' stato pescato un evento, visto dal posto 0
{
  const r = mkRoom(3);
  const evs = runUntil(r, (s, last) => last.some((e) => e.k === 'event') && s.round >= 3 && !s.pending.length);
  out.states.event = payload(r, 0, evs);
  out.eventId = (evs.find((e) => e.k === 'event') || {}).id || out.eventId;
}
// sei giocatori
{
  const r = mkRoom(Math.min(6, E.getData().config.maxPlayers || 4));
  runUntil(r, (s) => s.phase === 'main' && s.active === 0 && !s.pending.length && s.round >= 4);
  out.states.six = payload(r, 0);
}
// risultati: partita intera
{
  const r = mkRoom(4);
  const evs = runUntil(r, (s) => E.isOver(s));
  out.states.results = payload(r, 0, evs.filter((e) => e.k === 'over'));
}
// lobby finta
{
  const r = new Room('BOLO', () => {}, {});
  r.settings.seats = 5;
  r.addPlayer('a'.repeat(20), { name: 'Giulia', avatar: { color: 4, eyes: 2, mouth: 1, acc: 3 } }, () => {});
  r.addPlayer('b'.repeat(20), { name: 'Marco', avatar: { color: 8, eyes: 5, mouth: 3, acc: 6 } }, () => {});
  const ids = [...r.players.keys()];
  if (r.factionIds.length) { r.players.get(ids[1]).faction = r.factionIds[1]; }
  out.lobby = r.roomPayload(r.players.get(ids[0]));
  out.lobby.you = ids[0];
}
const file = path.join(DIR, 'public', 'demo.js');
fs.writeFileSync(file, '/* GENERATO da tools/build-demo.js: stati reali del motore per le schermate ?demo=. Non modificare a mano. */\nwindow.BP_DEMO = ' + JSON.stringify(out) + ';\n');
console.log('demo.js scritto:', (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
