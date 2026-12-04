'use strict';
// Parte server di GeoGoGo: stanze, token e messaggi WebSocket.
// La piattaforma possiede HTTP e upgrade; qui arriva solo onSocket(ws, req).
const path = require('path');
const { Room } = require('./room');
const { loadData } = require('./data');
const { Leaderboard, MODES } = require('./leaderboard');

// impostazioni fisse delle partite in classifica, così i punteggi sono confrontabili
const RANKED = { region: 'world', questions: 15, seconds: 15 };

const CODE_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

function create(ctx = {}) {
  const data = loadData(ctx.dataDir || path.join(__dirname, '..', 'data'));
  const rooms = new Map(); // codice -> Room
  const tokens = new Map(); // token segreto del client -> { code, id }
  const sockets = new Set();
  const board = ctx.leaderboard || new Leaderboard();

  function newRoomCode() {
    for (let len = 4; ; len++) {
      for (let i = 0; i < 50; i++) {
        let code = '';
        for (let j = 0; j < len; j++) code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
        if (!rooms.has(code)) return code;
      }
    }
  }

  function lookup(token) {
    const ref = tokens.get(token);
    if (!ref) return null;
    const room = rooms.get(ref.code);
    const player = room && room.players.get(ref.id);
    if (!player || player.token !== token) {
      tokens.delete(token);
      return null;
    }
    return { room, player };
  }

  function onSocket(ws) {
    let token = null;
    let lbAt = 0;
    ws.isAlive = true;
    sockets.add(ws);
    ws.on('pong', () => { ws.isAlive = true; });

    const send = (msg) => {
      if (ws.readyState === 1) ws.send(JSON.stringify(msg));
    };
    const me = () => (token ? lookup(token) : null);

    function leaveCurrent() {
      const cur = me();
      if (cur) cur.room.removePlayer(cur.player.id);
      if (token) tokens.delete(token);
    }

    function enter(room, profile) {
      const player = room.addPlayer(token, profile, send);
      if (!player) return send({ t: 'error', code: 'roomFull' });
      tokens.set(token, { code: room.code, id: player.id });
      room.sendPhasePayload(player);
    }

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg || typeof msg.t !== 'string') return;
      if (msg.t === 'ping') return send({ t: 'pong', c: msg.c, s: Date.now() });

      if (msg.t === 'hello') {
        token = String(msg.token || '').slice(0, 64);
        if (token.length < 16) return send({ t: 'error', code: 'badToken' });
        const cur = me();
        if (cur) cur.room.setConnected(cur.player, true, send);
        else send({ t: 'hello', inRoom: false });
        return;
      }
      if (!token) return;

      const cur = me();
      const isHost = cur && cur.room.hostId === cur.player.id;

      try {
        switch (msg.t) {
          case 'create': {
            leaveCurrent();
            const code = newRoomCode();
            const room = new Room(code, (r) => rooms.delete(r.code), { data });
            rooms.set(code, room);
            if (msg.settings) room.updateSettings(msg.settings);
            enter(room, msg.profile);
            break;
          }
          case 'solo': {
            // partita in classifica: stanza privata, subito in gioco
            if (!MODES.includes(msg.mode)) break;
            leaveCurrent();
            const code = newRoomCode();
            const room = new Room(code, (r) => rooms.delete(r.code), {
              data, ranked: true, settings: { ...RANKED, mode: msg.mode, lang: msg.lang === 'it' ? 'it' : 'en' },
              onRanked: (p, mode, row) => board.submit(p.token, mode, { name: p.name, avatar: p.avatar, score: row.score, correct: row.correct, avgMs: row.avgMs }),
            });
            rooms.set(code, room);
            enter(room, msg.profile);
            room.start();
            break;
          }
          case 'leaderboard': {
            const now = Date.now();
            if (now - lbAt < 400 || !MODES.includes(msg.mode)) break;
            lbAt = now;
            send({ t: 'leaderboard', ...board.view(token, msg.mode) });
            break;
          }
          case 'join': {
            const code = String(msg.code || '').toUpperCase().replace(/[^A-Z]/g, '');
            const room = rooms.get(code);
            if (!room || room.ranked) return send({ t: 'error', code: 'roomNotFound' });
            if (cur && cur.room === room) {
              cur.room.updateProfile(cur.player, msg.profile || {});
              return;
            }
            leaveCurrent();
            enter(room, msg.profile);
            break;
          }
          case 'leave':
            leaveCurrent();
            send({ t: 'left' });
            break;
          case 'profile':
            if (cur) cur.room.updateProfile(cur.player, msg.profile || {});
            break;
          case 'settings':
            if (isHost) cur.room.updateSettings(msg.settings);
            break;
          case 'start':
            if (isHost) cur.room.start();
            break;
          case 'end':
            if (isHost) cur.room.endNow();
            break;
          case 'lobby':
            if (isHost) cur.room.toLobby();
            break;
          case 'host':
            if (isHost && typeof msg.id === 'string') cur.room.transferHost(msg.id);
            break;
          case 'kick': {
            if (!isHost || msg.id === cur.player.id) break;
            const target = cur.room.players.get(msg.id);
            if (target) {
              target.send({ t: 'kicked' });
              tokens.delete(target.token);
              cur.room.removePlayer(target.id);
            }
            break;
          }
          case 'answer':
            if (cur) cur.room.submitAnswer(cur.player, msg.w);
            break;
          case 'click':
            if (cur) cur.room.submitClick(cur.player, msg.id, msg.seq);
            break;
          default:
            break;
        }
      } catch (err) {
        console.error('geogogo: errore gestendo', msg.t, err);
        send({ t: 'error', code: 'server' });
      }
    });

    ws.on('close', () => {
      sockets.delete(ws);
      const cur = me();
      // se nel frattempo il giocatore si è ricollegato da un'altra connessione, non toccarlo
      if (cur && cur.player.send === send) cur.room.setConnected(cur.player, false);
    });
  }

  // heartbeat: chiude le connessioni morte (telefono in standby ecc.)
  const heartbeat = setInterval(() => {
    for (const ws of sockets) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25e3);

  // pulizia stanze e giocatori assenti
  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const room of [...rooms.values()]) room.sweep(now);
    for (const t of [...tokens.keys()]) lookup(t);
  }, 5e3);

  function close() {
    clearInterval(heartbeat);
    clearInterval(sweeper);
    board.flush();
    for (const room of rooms.values()) room.stopTimer();
  }

  return { onSocket, close, rooms, data, board };
}

module.exports = { create };
