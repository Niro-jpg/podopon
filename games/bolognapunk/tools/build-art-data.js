#!/usr/bin/env node
/* Genera public/art-data.js (window.ART_DATA = { racers, events, factions }) dai JSON di data/.
   Serve alla galleria art-demo.html, perche' la piattaforma serve solo games/<id>/public.
   Uso: node games/bolognapunk/tools/build-art-data.js */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (n) => JSON.parse(fs.readFileSync(path.join(root, 'data', n), 'utf8'));
const data = {
  racers: read('racers.json').racers,
  events: read('events.json').events,
  factions: read('factions.json').factions,
};
const out = path.join(root, 'public', 'art-data.js');
fs.writeFileSync(out, '/* GENERATO da tools/build-art-data.js: non modificare a mano. */\nwindow.ART_DATA = ' + JSON.stringify(data) + ';\n');
console.log('scritto', out, '(' + data.racers.length + ' corridori, ' + data.events.length + ' eventi, ' + data.factions.length + ' fazioni)');
