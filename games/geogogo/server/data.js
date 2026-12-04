'use strict';
// Caricamento dei dati (paesi, bandiere, territori decorativi). Tutto resta sul server.
const fs = require('fs');
const path = require('path');

function loadData(dataDir) {
  const countries = JSON.parse(fs.readFileSync(path.join(dataDir, 'countries.json'), 'utf8'));
  let decor = [];
  try {
    decor = JSON.parse(fs.readFileSync(path.join(dataDir, 'decor.json'), 'utf8'));
  } catch { /* nessun territorio decorativo */ }
  const byId = new Map(countries.map((c) => [c.id, c]));
  const byMapId = new Map(countries.map((c) => [c.mapId, c]));
  const decorByMapId = new Map(decor.map((d) => [d.id, d]));
  const flagCache = new Map();
  function flag(id) {
    let svg = flagCache.get(id);
    if (svg === undefined) {
      try {
        svg = fs.readFileSync(path.join(dataDir, 'flags', `${id.toLowerCase()}.svg`), 'utf8');
      } catch {
        svg = '';
      }
      flagCache.set(id, svg);
    }
    return svg;
  }
  return { countries, byId, byMapId, decorByMapId, flag };
}

module.exports = { loadData };
