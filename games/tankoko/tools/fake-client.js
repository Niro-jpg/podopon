'use strict';
// Client di prova per TanKoKo: crea una stanza, la avvia e stampa gli snapshot veri del server.
// Uso: node games/tankoko/tools/fake-client.js --url ws://localhost:3984/play/tankoko/ws [--mode ffa|waves] [--bots 2]
//        [--cd 1000] [--map yard] [--raw] [--seconds 30] [--events]
const WebSocket = require('ws');

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const url = arg('url', 'ws://localhost:3000/play/tankoko/ws');
const mode = arg('mode', 'ffa');
const raw = !!arg('raw', false);
const showEvents = !!arg('events', false);
const seconds = Number(arg('seconds', 20));
const token = 'fake-client-' + Math.random().toString(16).slice(2) + '0000000000';

const ws = new WebSocket(url);
let me = 0, snaps = 0, seq = 0, aim = 0, lastLog = 0;
const send = (m) => ws.send(JSON.stringify(m));
ws.on('open', () => send({ t: 'hello', token }));
ws.on('message', (data) => {
  const m = JSON.parse(data);
  if (raw) { console.log(JSON.stringify(m)); }
  switch (m.t) {
    case 'hello':
      send({ t: 'create', profile: { name: 'Fake', avatar: { color: 3, eyes: 1, mouth: 1, acc: 0 } },
        settings: { mode, bots: Number(arg('bots', 2)), cd: Number(arg('cd', 1000)), map: arg('map', 'random'), wins: 3 } });
      break;
    case 'room':
      if (m.phase === 'lobby' && !global.started) { global.started = true; console.log('stanza', m.code, JSON.stringify(m.settings)); send({ t: 'start' }); }
      break;
    case 'round':
      me = m.you;
      console.log(`round ${m.round} mappa=${m.map.id} ${m.map.w}x${m.map.h} ${m.map.kind}${m.map.gates ? " varchi=" + m.map.gates.length : ""} tu=tank#${me} carri=${m.ev.filter((e) => e.e === 'ts').length} consts.cooldownMs=${m.consts.cooldownMs}`);
      break;
    case 's': {
      snaps++;
      if (!raw && (Date.now() - lastLog > 1000)) {
        lastLog = Date.now();
        console.log(`snap k=${m.k} carri vivi=${m.T.length} eventi=${m.e.length}${m.w ? ' ondata=' + m.w.join('/') + ' sc=' + JSON.stringify(m.sc) + ' morti=' + (m.D ? m.D.length : 0) : ' tm=' + m.tm} mio=${JSON.stringify(m.T.find((r) => r[0] === me) || null)}`);
      }
      if (showEvents) for (const e of m.e) console.log('  evento', JSON.stringify(e));
      break;
    }
    case 'res': console.log('fine round', JSON.stringify({ draw: m.draw, winner: m.winner, scores: m.scores.map((s) => `${s.name}:${s.wins}`) })); break;
    case 'vote': console.log('voto mappa', m.cands.map((c) => c.id).join(','), '(voto il primo)'); send({ t: 'vote', map: m.cands[0].id }); break;
    case 'final': console.log('partita finita', JSON.stringify(m.podium.map((p) => `${p.name}:${p.wins}`))); break;
    case 'over': console.log('game over, ondata', m.wave, 'record', m.best); break;
    case 'error': console.log('errore', m.code); break;
    default: break;
  }
});
// guida a caso: si muove, ruota la mira e spara
const drive = setInterval(() => {
  if (!me || ws.readyState !== 1) return;
  aim = (aim + 0.15) % (Math.PI * 2);
  send({ t: 'in', q: ++seq, x: Math.cos(aim * 0.3), y: Math.sin(aim * 0.3), a: aim, f: 1, m: seq % 90 === 0 ? seq : 0, u: 0 });
}, 33);
setTimeout(() => { clearInterval(drive); console.log(`fine: ${snaps} snapshot ricevuti`); ws.close(); process.exit(0); }, seconds * 1000);
ws.on('error', (e) => { console.error('errore di connessione:', e.message); process.exit(1); });
