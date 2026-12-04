# Aggiungere un gioco a PoDoPon

Ogni gioco vive in `games/<id>/`. La piattaforma legge le schede `games/*/game.json`, mostra i giochi nella home
(`/api/games`) e serve i file del gioco su `/play/<id>/`. Nessuna registrazione da fare altrove.

## 1. Cartella e scheda

Crea `games/<id>/` (`<id>`: solo minuscole, cifre e trattini; deve coincidere con il nome della cartella) e
dentro `game.json`:

```json
{
  "id": "mio-gioco",
  "title": "Mio Gioco",
  "status": "live",
  "order": 5,
  "cover": "/assets/cover-mio-gioco.svg",
  "accent": "#ff6b9a",
  "players": "1-4",
  "tags": ["puzzle"],
  "tagline": { "en": "…", "it": "…" },
  "description": { "en": "…", "it": "…" },
  "features": { "en": ["…"], "it": ["…"] },
  "server": "server/index.js"
}
```

- `status`: `live` (giocabile) oppure `soon` (segnaposto "Prossimamente": bastano id, title, order, cover, accent, tags, tagline).
- `order`: posizione nella home (crescente).
- `server`: solo se il gioco ha una parte server; il percorso è relativo alla cartella del gioco.
- `/api/games` restituisce la scheda senza `server` e con `url: "/play/<id>/"` per i giochi live.

Per trasformare un segnaposto in un gioco vero: rinomina la cartella `soon-N` con l'id nuovo, aggiorna `id`, `status`
e gli altri campi.

## 2. Il client: `games/<id>/public/`

Cartella di file statici senza build; `index.html` è la pagina del gioco.

- Servita su `/play/<id>/` (e `/play/<id>/r/CODICE` restituisce la stessa pagina, utile per i link di invito).
- Gli altri file sono su `/play/<id>/<file>`.
- Metti `<base href="/play/<id>/">` nell'`<head>` e usa URL relativi (`style.css`, `app.js`): la pagina funziona
  sia a `/play/<id>/` sia a `/play/<id>/r/CODICE`.
- Se serve la rete, collegati a `BASE + '/ws'` con `BASE = location.pathname.match(/^\/play\/[^/]+/)[0]`.
- Configurazione pubblicità: `fetch('/api/config')`.
- Un link per tornare alla home è `/`.

## 3. Il server (opzionale): `games/<id>/server/index.js`

Esporta `create(ctx)` con `ctx = { id, basePath: '/play/<id>', dataDir }` (`dataDir` = `games/<id>/data`) e restituisce:

```js
function create(ctx) {
  const wss = new Set();
  function onSocket(ws, req) {
    // ws è già un WebSocket connesso su /play/<id>/ws (max 8 KiB per messaggio)
    wss.add(ws);
    ws.on('message', (data) => { /* … */ });
    ws.on('close', () => wss.delete(ws));
  }
  function close() { /* ferma intervalli e timer */ }
  return { onSocket, close };
}
module.exports = { create };
```

La piattaforma possiede il server HTTP e l'upgrade WebSocket: tu gestisci solo `onSocket`. Heartbeat (ping/pong) e
pulizia dello stato restano a carico del gioco. `close()` viene chiamato quando il server si ferma: cancella tutti
gli `setInterval`/`setTimeout`, altrimenti i test non terminano. Opzionalmente esponi altre proprietà (es. `rooms`)
per i test: sono raggiungibili con `require('platform/server').games.get('<id>')`.

## 4. Immagine di copertina

Le grafiche pixel art della home sono generate da `site/tools/make-art.js`. Aggiungi lì la copertina
(`site/public/assets/cover-<id>.svg`, stesso nome indicato in `cover`) e rigenera con:

```bash
npm run art
```

## 5. Test

Metti i test in `games/<id>/test/*.test.js`: `npm test` li trova da solo (usa `node:test`). Per i test end-to-end avvia
la piattaforma con `start(0)` (porta casuale) e collegati a `ws://127.0.0.1:<porta>/play/<id>/ws`; vedi
`games/gobonbon/test/server.test.js`.

## Lista di controllo

- [ ] `games/<id>/game.json` valido (id uguale al nome della cartella)
- [ ] `public/index.html` con `<base href="/play/<id>/">` e URL relativi
- [ ] (se serve) `server/index.js` con `create(ctx)` e `close()` pulito
- [ ] copertina generata, `npm test` verde, `npm start` e apri `http://localhost:3000/play/<id>/`
