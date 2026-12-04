'use strict';
// Registro dei giochi: legge games/*/game.json e restituisce le schede ordinate per `order`.
const fs = require('fs');
const path = require('path');

const GAMES_DIR = path.join(__dirname, '..', 'games');

function loadGames(dir = GAMES_DIR) {
  const out = [];
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const file = path.join(dir, e.name, 'game.json');
    if (!fs.existsSync(file)) continue;
    let meta;
    try {
      meta = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      console.error(`game.json non valido in ${e.name}:`, err.message);
      continue;
    }
    // validazione minima
    if (!meta || typeof meta.id !== 'string' || !/^[a-z0-9-]+$/.test(meta.id) || meta.id !== e.name) {
      console.error(`game.json di ${e.name}: id mancante o diverso dal nome della cartella`);
      continue;
    }
    if (meta.status !== 'live' && meta.status !== 'soon') {
      console.error(`game.json di ${e.name}: status deve essere "live" o "soon"`);
      continue;
    }
    if (typeof meta.title !== 'string') {
      console.error(`game.json di ${e.name}: title mancante`);
      continue;
    }
    out.push({ ...meta, order: Number(meta.order) || 0, dir: path.join(dir, e.name) });
  }
  return out.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

// versione pubblica per /api/games: senza `server` e `dir`, con url per i giochi live
function publicInfo(game) {
  const { server, dir, ...rest } = game;
  if (game.status === 'live') rest.url = `/play/${game.id}/`;
  return rest;
}

module.exports = { loadGames, publicInfo, GAMES_DIR };
