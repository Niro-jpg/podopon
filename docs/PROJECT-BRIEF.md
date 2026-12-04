# PoDoPon — descrizione del progetto (da incollare a un assistente AI)

Ti descrivo un mio progetto così puoi aiutarmi senza vedere il codice. Se ti serve un file, chiedimelo e te lo incollo.

## Cos'è

PoDoPon è un sito che raccoglie giochi da browser da giocare con gli amici tramite link di invito, pensato prima per il telefono e poi per il PC. Stile grafico comune: "pixel art 3D low poly" (sfondo indaco, blocchi a spigoli vivi, font pixel). L'interfaccia è in inglese di default, con pulsante per l'italiano.

Giochi presenti:

- **GoBonBon** — gioco di parole su griglia di lettere (trascini lettere adiacenti). 7 modalità, parole in 5 lingue (italiano, inglese, spagnolo, francese, tedesco), 1-12 giocatori.
- **GeoGoGo** — quiz di geografia: bandiera → nome, stato evidenziato → nome, bandiera → clic sulla mappa. Punti in base alla velocità, lettere-indizio che compaiono col tempo, modalità da soli con classifica globale.
- **TanKoKo** — carri armati visti dall'alto in 3D, in tempo reale: tutti contro tutti a round con voto della mappa, oppure ondate cooperative contro carri zombie con boss. Un colpo e sei fuori, i colpi rimbalzano una volta.
- **BolognaPunk 2027** — gioco da tavolo a corsa (tipo gioco dell'oca) ambientato a Bologna: scegli una squadra di personaggi, ognuno con un potere, e tiri un dado 3D per avanzare su una pista di 40 caselle. 2-6 giocatori, anche contro bot.

## Tecnologia

- **Un solo processo Node.js** (versione 18 o superiore) che fa tutto: serve le pagine e gestisce le connessioni in tempo reale.
- **Unica dipendenza:** la libreria `ws` per i WebSocket. Nessun framework, nessun database, nessun passaggio di build: il client è HTML, CSS e JavaScript semplici.
- **Grafica 3D:** three.js, copiato dentro il progetto. Anche i font sono locali: il sito non chiama servizi esterni (tranne Google AdSense, solo se configurato).
- **Avvio:** `npm install` poi `npm start`. Porta dalla variabile d'ambiente `PORT` (3000 se manca).
- **Test:** `npm test` (161 test automatici con il test runner integrato di Node).

## Struttura delle cartelle

```
server.js            avvio
platform/            server HTTP + WebSocket, elenco dei giochi
site/public/         home del sito, grafiche, font, three.js, effetti condivisi
games/<id>/          un gioco per cartella: game.json (scheda), server/, public/, data/, test/
docs/                documentazione
```

Ogni gioco ha una scheda `game.json` e, se serve, un modulo server che riceve le connessioni WebSocket del proprio gioco.

## Indirizzi

- `/` home
- `/play/<id>/` pagina di un gioco; `/play/<id>/r/CODICE` link di invito a una stanza
- `/play/<id>/ws` WebSocket del gioco
- `/api/games` elenco giochi, `/api/config` configurazione pubblica (pubblicità), `/healthz` controllo di salute

## Vincoli importanti per l'hosting

- Serve un hosting che esegua **un processo Node sempre acceso** e supporti i **WebSocket**. Un hosting solo statico non basta, e le piattaforme "serverless" a funzioni non vanno bene.
- **Lo stato vive in memoria** (stanze, partite): a ogni riavvio le partite in corso cadono, e il sito non può girare su più istanze in parallelo senza modifiche.
- **Unico dato salvato su disco:** la classifica di GeoGoGo, in un file JSON nella cartella indicata da `PODOPON_DATA_DIR` (se manca, `./var`). Serve un disco persistente perché non si azzeri.
- **Memoria:** circa 100 MB con tutti i dizionari caricati.
- Nel progetto c'è già un file `render.yaml` per pubblicare su Render.

## Pubblicità

Uno spazio banner in fondo alla home e in GoBonBon, mai durante le partite. Si attiva con variabili d'ambiente: `ADSENSE_CLIENT` e `ADSENSE_SLOT` per Google AdSense, oppure `AD_IMAGE`, `AD_LINK`, `AD_TEXT` per un banner proprio. Mancano ancora avviso cookie e pagina privacy.

## Stato attuale

- Funziona sul mio PC; non è ancora online. Ho già registrato il dominio.
- La cartella non è ancora un repository git.
- I giochi sono stati provati in un browser da PC e in simulazione di telefono, non ancora su telefoni veri.
- I dizionari di GoBonBon derivano da dizionari con licenza GPL/MPL (LibreOffice), più la lista inglese ENABLE di pubblico dominio.

## Con cosa mi serve aiuto

(scrivi qui la tua domanda)
