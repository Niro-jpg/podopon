'use strict';
// Piattaforma PoDoPon: un solo server HTTP + un WebSocketServer che smista le connessioni ai giochi.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { loadGames, publicInfo } = require('./registry');

const PORT = Number(process.env.PORT) || 3000;
const SITE_PUBLIC = path.join(__dirname, '..', 'site', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

// ------------------------------------------------------------------ pubblicità
// Banner configurabile con variabili d'ambiente:
//   ADSENSE_CLIENT=ca-pub-123...  ADSENSE_SLOT=1234567890   -> Google AdSense
//   AD_IMAGE=https://...  AD_LINK=https://...  AD_TEXT=...    -> banner tuo / sponsor
// Senza configurazione il client mostra uno spazio pubblicitario segnaposto.
const ADS = {
  adsenseClient: /^ca-pub-\d{6,20}$/.test(process.env.ADSENSE_CLIENT || '') ? process.env.ADSENSE_CLIENT : null,
  adsenseSlot: /^\d{4,20}$/.test(process.env.ADSENSE_SLOT || '') ? process.env.ADSENSE_SLOT : null,
  image: /^https?:\/\//.test(process.env.AD_IMAGE || '') ? process.env.AD_IMAGE : null,
  link: /^https?:\/\//.test(process.env.AD_LINK || '') ? process.env.AD_LINK : null,
  text: (process.env.AD_TEXT || '').slice(0, 120) || null,
};
const CONFIG_JSON = JSON.stringify({ ads: ADS });

// ------------------------------------------------------------------ giochi
const metas = loadGames();
const metaById = new Map(metas.map((g) => [g.id, g]));
const games = new Map(); // id -> istanza del gioco (create(ctx))
for (const g of metas) {
  if (g.status !== 'live' || !g.server) continue;
  const mod = require(path.join(g.dir, g.server));
  games.set(g.id, mod.create({ id: g.id, basePath: `/play/${g.id}`, dataDir: path.join(g.dir, 'data') }));
}
const GAMES_JSON = JSON.stringify(metas.map(publicInfo));

// ------------------------------------------------------------------ HTTP
function sendFile(res, root, rel) {
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Non trovato');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    });
    res.end(data);
  });
}

function sendJson(res, body) {
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache' }).end(body);
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

// home provvisoria, usata solo finché site/public/index.html non esiste
function placeholderHome(res) {
  const items = metas
    .filter((g) => g.status === 'live')
    .map((g) => `<li><a href="/play/${esc(g.id)}/">${esc(g.title)}</a></li>`)
    .join('');
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PoDoPon</title></head><body><h1>PoDoPon</h1><ul>${items}</ul></body></html>`);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
    return;
  }
  if (pathname === '/api/games') return sendJson(res, GAMES_JSON);
  if (pathname === '/api/config' || pathname === '/config.json') return sendJson(res, CONFIG_JSON);
  if (pathname === '/ads.txt') {
    if (!ADS.adsenseClient) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Non trovato');
      return;
    }
    const pub = ADS.adsenseClient.replace(/^ca-/, '');
    res.writeHead(200, { 'content-type': 'text/plain' }).end(`google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
    return;
  }

  // vecchi link di invito -> nuovo percorso
  const legacy = pathname.match(/^\/r\/([A-Za-z]{1,8})\/?$/);
  if (legacy) {
    res.writeHead(302, { location: `/play/gobonbon/r/${legacy[1]}` }).end();
    return;
  }

  // giochi
  const m = pathname.match(/^\/play\/([a-z0-9-]+)(\/.*)?$/);
  if (m) {
    const meta = metaById.get(m[1]);
    if (!meta || meta.status !== 'live') {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Non trovato');
      return;
    }
    if (m[2] === undefined) {
      res.writeHead(302, { location: `/play/${meta.id}/` }).end();
      return;
    }
    const root = path.join(meta.dir, 'public');
    let rel = m[2];
    if (rel === '/' || /^\/r\/[A-Za-z]{1,8}\/?$/.test(rel)) rel = '/index.html';
    return sendFile(res, root, rel);
  }

  // home del sito
  if (pathname === '/') {
    const index = path.join(SITE_PUBLIC, 'index.html');
    if (!fs.existsSync(index)) return placeholderHome(res);
    return sendFile(res, SITE_PUBLIC, '/index.html');
  }
  sendFile(res, SITE_PUBLIC, pathname);
});

// ------------------------------------------------------------------ WebSocket
const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  try {
    pathname = new URL(req.url, 'http://x').pathname;
  } catch { /* url non valido */ }
  const m = pathname.match(/^\/play\/([a-z0-9-]+)\/ws$/);
  const game = m && games.get(m[1]);
  if (!game) {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => game.onSocket(ws, req));
});

server.on('close', () => {
  for (const g of games.values()) g.close();
});

function start(port = PORT) {
  return new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`PoDoPon in ascolto su http://localhost:${server.address().port}`);
      resolve(server);
    });
  });
}

module.exports = { start, server, wss, games };
