# PoDoPon

PoDoPon è un sito che raccoglie giochi da browser, pensati per il telefono ma giocabili anche da PC.
Un solo processo Node serve la home, le API e tutti i giochi (HTTP + WebSocket), senza database e senza build.

Il primo gioco è **GoBonBon**, un gioco di parole multigiocatore: regole, modalità e dizionari sono in
[`games/gobonbon/README.md`](games/gobonbon/README.md). Altri tre posti ("Prossimamente") sono già riservati.
Per aggiungere un gioco vedi [`docs/ADDING-A-GAME.md`](docs/ADDING-A-GAME.md); il piano completo è in [`docs/PLAN.md`](docs/PLAN.md).

## Struttura

```
server.js               avvio (poche righe)
platform/
  server.js             HTTP + WebSocket: home, API, file dei giochi, instradamento
  registry.js           legge games/*/game.json
  test/                 test della piattaforma
site/
  public/               home del sito (HTML/CSS/JS senza build, grafiche, font, three.js)
  tools/make-art.js     rigenera le grafiche (npm run art)
games/
  gobonbon/             game.json, server/, public/, data/, tools/, test/
  soon-1/ soon-2/ soon-3/   segnaposto "Prossimamente" (solo game.json)
docs/                   PLAN.md, ADDING-A-GAME.md
```

## Avviarlo in locale

Serve Node.js 18 o più recente.

```bash
npm install
npm start
```

Apri <http://localhost:3000>. Per giocare dal telefono sulla stessa rete usa l'IP del PC,
es. `http://192.168.1.20:3000`. La porta si cambia con la variabile `PORT`.

Altri comandi: `npm test` (tutti i test), `npm run build:dict` (dizionari di GoBonBon), `npm run art` (grafiche della home).

## URL

| URL | Cosa |
|---|---|
| `/` | home PoDoPon |
| `/api/games` | elenco dei giochi (JSON) |
| `/api/config` | configurazione pubblica (pubblicità) |
| `/play/<id>/` | pagina del gioco |
| `/play/<id>/r/CODICE` | link di invito a una stanza |
| `/play/<id>/ws` | WebSocket del gioco |
| `/r/CODICE` | vecchi link: redirect a `/play/gobonbon/r/CODICE` |
| `/healthz`, `/ads.txt` | controllo di salute, file AdSense |

## Metterlo online

Il sito è un unico processo Node (HTTP + WebSocket), senza database: va bene qualsiasi hosting Node che supporti i WebSocket.

**Render (gratis)**
1. Carica la cartella su un repository GitHub.
2. Su <https://render.com>: *New → Blueprint* e scegli il repository (usa `render.yaml`),
   oppure *New → Web Service* con build `npm install` e start `npm start`.
3. Condividi l'URL `https://….onrender.com`. Nel piano gratuito il server va in pausa dopo ~15 minuti
   di inattività e la prima apertura impiega qualche decina di secondi.

**Al volo dal tuo PC** (senza hosting): con `npm start` attivo, lancia
`cloudflared tunnel --url http://localhost:3000` (o `ngrok http 3000`) e manda agli amici l'URL https che ti dà.

Memoria: il dizionario italiano di GoBonBon occupa ~45 MB in RAM, tutte e cinque le lingue ~90 MB.

## Pubblicità

Il banner si configura con variabili d'ambiente (su Render: *Environment*):

| Variabile | Uso |
|---|---|
| `ADSENSE_CLIENT`, `ADSENSE_SLOT` | Google AdSense, es. `ca-pub-1234567890123456` e `1234567890`. Il server pubblica anche `/ads.txt`. Serve un account AdSense approvato per il tuo dominio. |
| `AD_IMAGE`, `AD_LINK`, `AD_TEXT` | Un banner tuo o di uno sponsor: immagine (URL https), link e testo alternativo. |

Senza configurazione compare uno spazio segnaposto "Advertising space". La configurazione si legge da `/api/config`.
