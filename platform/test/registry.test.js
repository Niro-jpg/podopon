'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadGames, publicInfo } = require('../registry');

test('il registro carica i giochi ordinati per order', () => {
  const games = loadGames();
  assert.ok(games.length >= 1);
  assert.strictEqual(games[0].id, 'gobonbon');
  for (let i = 1; i < games.length; i++) assert.ok(games[i - 1].order <= games[i].order);
});

test('publicInfo nasconde server e dir, aggiunge url solo ai giochi live', () => {
  const games = loadGames();
  const live = publicInfo(games.find((g) => g.status === 'live'));
  assert.ok(live.url.startsWith('/play/'));
  assert.ok(!('server' in live) && !('dir' in live));
  const soon = games.find((g) => g.status === 'soon');
  if (soon) assert.ok(!('url' in publicInfo(soon)));
});

test('le schede non valide vengono scartate', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reg-'));
  const mk = (name, obj) => {
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, 'game.json'), typeof obj === 'string' ? obj : JSON.stringify(obj));
  };
  mk('ok', { id: 'ok', title: 'Ok', status: 'soon', order: 1 });
  mk('bad-status', { id: 'bad-status', title: 'X', status: 'nope' });
  mk('bad-id', { id: 'other', title: 'X', status: 'live' });
  mk('broken', '{ not json');
  const origErr = console.error;
  console.error = () => {};
  try {
    assert.deepStrictEqual(loadGames(dir).map((g) => g.id), ['ok']);
  } finally {
    console.error = origErr;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
