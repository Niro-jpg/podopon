# PoDoPon — piano del sito

PoDoPon è un sito che raccoglie giochi da browser. Il primo gioco è **GoBonBon** (parole, multigiocatore).
Un solo processo Node serve la home del sito e tutti i giochi.

## Struttura delle cartelle

```
server.js                      avvio (poche righe): require('./platform/server').start()
platform/
  server.js                    HTTP + WebSocket: home, API, file dei giochi, instradamento
  registry.js                  legge games/*/game.json
site/
  public/                      la home del sito (HTML/CSS/JS senza build)
    index.html  site.css  site.js  hero3d.js  i18n.js
    assets/                    grafiche pixel art (generate da site/tools/make-art.js) e voxels.js
    vendor/three/              three.module.min.js (MIT)
    vendor/fonts/              Press Start 2P, Pixelify Sans (OFL), woff2
  tools/make-art.js            rigenera le grafiche
games/
  gobonbon/
    game.json                  scheda del gioco (vedi sotto)
    server/index.js            export create(ctx) -> { onSocket(ws), close() }
    server/room.js board.js dictionary.js normalize.js
    public/                    client del gioco (index.html, app.js, …)
    data/words/*.txt.gz
    tools/build-dictionaries.js
    test/*.test.js
  soon-1/ soon-2/ soon-3/      solo game.json con status "soon" (segnaposto "Prossimamente")
docs/                          PLAN.md, ADDING-A-GAME.md
```

## URL

| URL | Cosa |
|---|---|
| `/` | home PoDoPon |
| `/api/games` | elenco dei giochi (JSON, dal registro) |
| `/api/config` | configurazione pubblica (pubblicità) — sostituisce `/config.json` |
| `/assets/…`, `/vendor/…`, `/site.css` … | file di `site/public/` |
| `/play/<id>/` | pagina del gioco (file da `games/<id>/public/`) |
| `/play/<id>/r/CODICE` | stessa pagina: link di invito a una stanza |
| `/play/<id>/ws` | WebSocket del gioco |
| `/r/CODICE` | vecchi link: redirect 302 a `/play/gobonbon/r/CODICE` |
| `/healthz`, `/ads.txt` | come prima |

## game.json

```json
{
  "id": "gobonbon",
  "title": "GoBonBon",
  "status": "live",                      // "live" | "soon"
  "order": 1,
  "cover": "/assets/cover-gobonbon.svg",
  "accent": "#63e6a5",
  "players": "1-12",
  "tags": ["word", "multiplayer"],
  "tagline": { "en": "…", "it": "…" },
  "description": { "en": "…", "it": "…" },
  "features": { "en": ["…"], "it": ["…"] },
  "server": "server/index.js"            // solo per i giochi con una parte server
}
```

`/api/games` restituisce questi campi (senza `server`) più `url: "/play/<id>/"` per i giochi live,
ordinati per `order`.

## Contratto di un gioco con server

`games/<id>/server/index.js` esporta `create(ctx)` dove `ctx = { id, basePath: '/play/<id>', dataDir }`.
Restituisce `{ onSocket(ws, req), close() }`. La piattaforma possiede il server HTTP e l'upgrade WebSocket:
quando arriva una connessione su `/play/<id>/ws` chiama `onSocket`. Heartbeat e pulizia stanze restano nel gioco.

## Stile: pixel art 3D

- Sfondo indaco scuro `#1b1438` con puntini (`assets/bg-tile.svg`), pannelli `#2d2357` / `#3d3170`.
- Accenti: rosa `#ff6b9a`, giallo `#ffd43b`, menta `#63e6a5`, azzurro `#5ad1ff`, viola `#a37cf0`, crema `#fff4d6`.
- Font: titoli **Press Start 2P**, testi **Pixelify Sans** (file locali in `vendor/fonts`).
- Tutto a spigoli vivi: niente `border-radius`; bordi "a pixel" con `box-shadow` a gradini; pulsanti e schede
  con spessore 3D (faccia superiore chiara, lato scuro sotto di 6-8 px, si schiacciano al clic).
- Immagini con `image-rendering: pixelated`.
- In alto una scena 3D vera (three.js) disegnata a bassa risoluzione e ingrandita: una caramella a cubetti
  che ruota su un'isola sospesa, con cubetti che galleggiano. Modelli in `assets/voxels.js`.
- Lingua predefinita inglese, pulsante EN/IT (stessa chiave `zg-ui` del gioco in localStorage).
