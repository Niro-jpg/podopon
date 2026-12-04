# GeoGoGo

Gioco di geografia multigiocatore (1-12 giocatori) per PoDoPon: indovina i paesi dalla bandiera o dalla forma,
oppure cliccali sulla mappa. Tutti giocano insieme alla stessa domanda e il punteggio dipende da quando rispondi.

Modalità: bandiera → nome (`flags`), forma → nome (`shape`), bandiera → clic sulla mappa (`find`), mista (`mix`).
Impostazioni del host: lingua dei nomi mostrati (EN/IT; le risposte si accettano in entrambe), zona
(mondo, Europa, Americhe, Africa, Asia, Oceania), domande (10/15/20) e secondi per domanda (10/15/20/30).

## Punteggio

- Risposta giusta: `round(400 + 600 * tempoRimasto/tempoTotale)`, più +150 al primo, +75 al secondo, +25 al terzo.
- Risposta scritta sbagliata: -25 (al massimo -100 per domanda).
- Clic sbagliato sulla mappa: -100; dopo 3 errori si è bloccati fino alla fine della domanda.
- Il punteggio non scende mai sotto zero. La domanda finisce prima se tutti i giocatori collegati hanno risposto o sono bloccati.

## Struttura

```
game.json            scheda per la piattaforma
server/              index.js (create(ctx), WebSocket), room.js (stanza e partita), answers.js (normalizzazione
                     e confronto), scoring.js (punteggio), data.js (carica data/)
public/              client statico: index.html, app.js, map.js (mappa con zoom/pan), style.css, i18n.js,
                     avatar.js / sound.js / fx.js (copiati da GoBonBon), map.json, names.json
data/                solo server: countries.json, decor.json, flags/<cc>.svg
tools/build-data.js  rigenera data/ e public/map.json e names.json
test/                node:test (risposte, punteggio, stanza con orologio finto, end-to-end con WebSocket)
```

## Niente fughe della risposta

Il server non invia mai codice, nome o nome file del paese prima della rivelazione. Le bandiere viaggiano come
markup SVG dentro il messaggio della domanda (il client le mostra con un Blob URL in un `<img>`, quindi senza
script; l'id `flag-icons-xx` della radice viene tolto in fase di build). `public/map.json` contiene solo percorsi
con id numerici opachi (nessun nome né codice ISO); la tabella id → paese resta in `data/` sul server. Nella
modalità "forma" il client riceve l'id opaco da evidenziare, in "clic" invia l'id cliccato e il server risponde
giusto/sbagliato (rivelando solo il nome del paese sbagliato cliccato).

## Dati e licenze

Rigenerare con `node games/geogogo/tools/build-data.js` (legge la cache in `tools/.cache/`, oppure scarica da
jsDelivr; con `--refresh` riscarica tutto; su reti con proxy TLS usa `NODE_OPTIONS=--use-system-ca`, e se `fetch`
fallisce ripiega su `curl`). I file generati sono nel repository, quindi il gioco funziona senza rete.

| Dato | Fonte | Licenza |
| --- | --- | --- |
| Elenco paesi, nomi, traduzioni italiane, `altSpellings`, area | [world-countries 5.0.0](https://www.npmjs.com/package/world-countries) (mledoze/countries) | ODbL 1.0 |
| Bandiere (4:3) | [flag-icons 7.2.3](https://www.npmjs.com/package/flag-icons) | MIT |
| Confini dei paesi | [world-atlas 2.0.2](https://www.npmjs.com/package/world-atlas) `countries-50m` (Natural Earth) | ISC (Natural Earth: dominio pubblico) |

Proiezione Equal Earth (Šavrič, Patterson, Jenny 2018) implementata a mano in `build-data.js`.

## Limiti dei dati della mappa

- Pool di domande: 194 paesi indipendenti o membri ONU di world-countries (esclusi Kosovo, Taiwan, Palestina).
  Sono nella mappa solo come territori "decorativi": si possono cliccare (errore, mostrano il nome) ma non sono mai la risposta.
- Il Vaticano e Tuvalu non hanno un poligono utilizzabile a scala 1:50m: sono disegnati come un piccolo quadrato.
- I paesi con forma più piccola di circa 16 unità mappa (0,8% della larghezza) hanno un cerchio di tocco invisibile
  di 15 px di raggio (si riduce con lo zoom). Piccoli arcipelaghi molto vicini tra loro possono essere difficili da toccare senza zoom.
- Antartide e i laghi interni sono omessi; i poligoni che attraversano l'antimeridiano (Russia, Figi) sono tagliati a ±180°.
- La mappa è semplificata (Douglas-Peucker, tolleranza 0,12 unità su 2000) e arrotondata a 0,1: ~360 KB.

## Suggerimenti a lettere

Nelle modalità a risposta scritta il nome appare come caselle vuote (una per lettera, spazi e punteggiatura visibili,
numero di lettere per parola). Il server decide all'inizio della domanda quali lettere svelare (al massimo il 30%, con
`floor(lettere * 0.3)`, quindi nessuna per nomi di 3 lettere o meno; l'ultima entro l'85% del tempo) e invia solo la
maschera, prima con la domanda e poi con un messaggio `hint` a ogni rivelazione. Chi ha già risposto riceve il nome intero.

## Gioco solo e classifica globale

Il pulsante "Gioca da solo" della home crea una stanza privata in classifica: impostazioni fisse (mondo, 15 domande,
15 secondi, suggerimenti attivi), nessun bonus per l'ordine di risposta, nessuna lobby. Alla fine di una partita
completata è il server a salvare il risultato (il client non invia mai punteggi): una voce per giocatore (hash del token)
e per modalità, vince il migliore; 100 voci conservate per modalità, 20 mostrate. Le partite in una stanza normale, anche
con un solo giocatore, non sono in classifica. Messaggio WebSocket `leaderboard` (con `mode`) per la richiesta.

Il file è `$PODOPON_DATA_DIR/geogogo/leaderboard.json` (default: `<radice del progetto>/var/geogogo/leaderboard.json`),
scritto in modo atomico (file temporaneo + rename) con un breve ritardo; se è corrotto si parte vuoti e resta un `.bak`.
**Su host con disco effimero (per esempio il piano gratuito di Render) la classifica si azzera a ogni deploy, a meno che
`PODOPON_DATA_DIR` punti a un disco persistente.**
