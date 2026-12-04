'use strict';
// Parte server di BolognaPunk 2027: stanze, token e messaggi WebSocket.
// La piattaforma possiede HTTP e upgrade; qui arriva solo onSocket(ws, req).
const E = require('../tools/engine');
const { Room, seatRange } = require('./room');

// dati di gioco inviati ai client alla connessione (nomi, testi, costi: una sola fonte di verita', i file JSON)
function loadClientData() {
  // si usano i dati gia' caricati dal motore: client e regole non possono mai divergere
  const D = E.getData();
  return { t: 'data', track: D.track, kinds: D.kinds, zones: D.zones, racers: D.racers, events: D.events, factions: D.factions, config: D.config };
}

const CODE_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
// BOLOGNAPUNK_FAST=1: bot e timer velocissimi, serve solo ai test end-to-end
const FAST = process.env.BOLOGNAPUNK_FAST === '1';
const FAST_OPTS = { botDelay: [1, 4], budget: false, graceMs: 300, timersMs: { draftPick: 4000, chooseRunner: 4000, roll: 4000, choice: 4000 } };

function create(ctx = {}) {
  const rooms = new Map(); // codice -> Room
  const tokens = new Map(); // token segreto del client -> { code, id }
  const sockets = new Set();
  const dataMsg = JSON.stringify(loadClientData());
  const roomOpts = ctx.roomOpts || (FAST ? FAST_OPTS : {});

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
    if (!player || player.token !== token) { tokens.delete(token); return null; }
    return { room, player };
  }

  function onSocket(ws) {
    let token = null;
    ws.isAlive = true;
    sockets.add(ws);
    ws.on('pong', () => { ws.isAlive = true; });

    const send = (msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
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
      return player;
    }
    function newRoom() {
      const code = newRoomCode();
      const room = new Room(code, (r) => rooms.delete(r.code), roomOpts);
      rooms.set(code, room);
      return room;
    }

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;
      if (msg.t === 'ping') return send({ t: 'pong', c: msg.c, s: Date.now() });

      if (msg.t === 'hello') {
        token = String(msg.token || '').slice(0, 64);
        if (token.length < 16) return send({ t: 'error', code: 'badToken' });
        if (ws.readyState === 1) ws.send(dataMsg);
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
            const room = newRoom();
            if (msg.settings) room.updateSettings(msg.settings);
            enter(room, msg.profile);
            break;
          }
          case 'solo': {
            // partita contro bot: stanza privata, parte subito
            leaveCurrent();
            const room = newRoom();
            const seats = seatRange().includes(msg.seats) ? msg.seats : 3;
            room.updateSettings({ seats, timer: msg.timer !== false });
            const player = enter(room, msg.profile);
            if (player && msg.faction) room.setFaction(player, String(msg.faction));
            room.start();
            break;
          }
          case 'join': {
            const code = String(msg.code || '').toUpperCase().replace(/[^A-Z]/g, '');
            const room = rooms.get(code);
            if (!room) return send({ t: 'error', code: 'roomNotFound' });
            if (cur && cur.room === room) { cur.room.updateProfile(cur.player, msg.profile || {}); return; }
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
          case 'faction':
            if (cur) cur.room.setFaction(cur.player, msg.id === null ? null : String(msg.id));
            break;
          case 'settings':
            if (isHost) cur.room.updateSettings(msg.settings);
            break;
          case 'start':
            if (isHost) cur.room.start();
            break;
          case 'rematch':
            if (isHost) cur.room.rematch();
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
          case 'ack': break; // i passi arrivano comunque in ordine; l'ack serve solo ai client
          case 'act': {
            if (!cur) break;
            const err = cur.room.submitAction(cur.player, msg.a);
            if (err) send({ t: 'rejected', code: err, id: msg.id });
            else send({ t: 'accepted', id: msg.id });
            break;
          }
          default: break;
        }
      } catch (err) {
        console.error('bolognapunk: errore gestendo', msg.t, err);
        send({ t: 'error', code: 'server' });
      }
    });

    ws.on('close', () => {
      sockets.delete(ws);
      const cur = me();
      if (cur && cur.player.send === send) cur.room.setConnected(cur.player, false);
    });
  }

  // heartbeat: chiude le connessioni morte (telefono in standby ecc.)
  const heartbeat = setInterval(() => {
    for (const ws of sockets) {
      if (!ws.isAlive) { ws.terminate(); continue; }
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
    for (const room of rooms.values()) room.stopTimers();
  }

  return { onSocket, close, rooms };
}

module.exports = { create, loadClientData };
