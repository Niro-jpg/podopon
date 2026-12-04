'use strict';
// Genera public/demo-data.js: messaggi 'state' veri (dal Room del server e dal motore) per le schermate ?demo=...
// Uso: node games/bolognapunk/tools/build-demo.js
const fs = require('fs');
const path = require('path');
const E = require('./engine');
const { Room } = require('../server/room');

const msgs = {};
const room = new Room('DEMO', null, { botDelay: [0, 1], budget: false, settings: { seats: 3, timer: false }, seed: 17 });
const cap = [];
room.addPlayer('demo-token-0123456789', { name: 'You', avatar: { color: 3, eyes: 1, mouth: 2, acc: 4 } }, (m) => { if (m.t === 'state') cap.push(JSON.parse(JSON.stringify(m))); });
room.start(); room.stopTimers();
// il giocatore 0 (umano) gioca anche lui col bot: si cattura tutto quello che riceve
let guard = 0;
while (!E.isOver(room.state) && guard++ < 3000) {
  const w = E.waitingFor(room.state)[0];
  room.perform(E.botMove(room.state, w)); room.stopTimers();
}
const withLegal = (m) => m.legal && m.legal.length;
const lastBefore = (idx, pred) => { for (let i = idx; i >= 0; i--) if (pred(cap[i])) return cap[i]; return cap[0]; };
const noSteps = (m) => Object.assign({}, m, { steps: [], fromSeq: m.seq });
const idx = (pred, from = 0) => { for (let i = from; i < cap.length; i++) if (pred(cap[i])) return i; return -1; };

msgs.draft = noSteps(cap[idx((m) => m.view.phase === 'draft' && withLegal(m) && m.view.draft.idx >= 3)]);
msgs.pick = noSteps(cap[idx((m) => m.view.phase === 'choose' && withLegal(m))]);
const rIdx = idx((m) => m.view.phase === 'race' && withLegal(m) && m.legal[0].type === 'roll' && m.view.race.round >= 3);
msgs.race = noSteps(cap[rIdx]);
// tiro con animazione: stato prima (tocca all'umano) e stato dopo (con i passi del suo tiro)
const rollIdx = idx((m, ) => m.view.phase === 'race' && withLegal(m) && m.legal[0].type === 'roll' && m.view.race.round >= 3, 0);
const nextAfter = (i) => { const me = cap[i].you; for (let j = i + 1; j < cap.length; j++) if (cap[j].steps.some((s) => s.k === 'roll' && s.animate && s.p === me)) return j; return i + 1; };
const rb = nextAfter(rollIdx);
const trim = (m, pred) => { const i = Math.max(0, m.steps.findIndex(pred)); const st = m.steps.slice(i); return Object.assign({}, m, { steps: st, fromSeq: st[0].seq - 1 }); };
const pairA = (j, pred, B) => { let k = j - 1; while (k > 0 && pred && !pred(cap[k])) k--; const b = B || cap[j]; return Object.assign(noSteps(cap[k]), { seq: b.fromSeq, fromSeq: b.fromSeq }); };
msgs.rollA = pairA(rb, (m) => withLegal(m) && m.legal[0].type === 'roll'); msgs.rollB = cap[rb];
// potere + casella: primo messaggio con un passo power e uno space in gara avanzata
const pIdx = idx((m) => m.steps.some((s) => s.k === 'power') && m.steps.some((s) => s.k === 'move') && m.steps.some((s) => s.k === 'space') && m.view.race && m.view.race.round >= 2);
const pIdx2 = pIdx >= 0 ? pIdx : idx((m) => m.steps.some((s) => s.k === 'power'));
msgs.powerB = trim(cap[pIdx2], (x) => x.k === 'turn' || x.k === 'roll'); msgs.powerA = pairA(pIdx2, null, msgs.powerB);
const eIdx = idx((m) => m.steps.some((s) => s.k === 'raceEnd'));
msgs.podiumB = trim(cap[eIdx], (x) => x.k === 'finish'); msgs.podiumA = pairA(eIdx, null, msgs.podiumB); 
msgs.final = noSteps(cap[cap.length - 1]);

// lobby di esempio
const lobby = new Room('LOBBY', null, { settings: { seats: 4, timer: true } });
const lp = lobby.addPlayer('demo-token-lobby-0123456789', { name: 'You', avatar: { color: 3, eyes: 1, mouth: 2, acc: 4 } }, () => {});
lobby.setFaction(lp, 'collina');
const lobbyMsg = lobby.roomPayload(lp);

const D = E.getData();
const out = { data: { track: D.track, kinds: D.kinds, zones: D.zones, racers: D.racers, events: D.events, factions: D.factions, config: D.config }, msgs, lobby: lobbyMsg };
fs.writeFileSync(path.join(__dirname, '..', 'public', 'demo-data.js'), 'window.BP_DEMO = ' + JSON.stringify(out) + ';\n');
console.log('demo-data.js scritto:', Object.keys(msgs).join(', '));
