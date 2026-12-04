# BolognaPunk 2027 — La Corsa

Gioco di corsa alla "gioco dell'oca" per 2-6 persone (anche da soli contro i bot): si scelgono corridori bolognesi buffi
(un potere a testa), poi più gare brevi su 40 caselle dalla Stazione a San Luca. Al proprio turno si tira UN dado 3D;
caselle speciali e poteri fanno il resto e il gioco racconta ogni passo.

## Dove sta cosa
- Regole: `docs/bolognapunk/RULES.md`. Dati e testi (fonte di verità): `data/*.json`.
- Motore puro e deterministico: `tools/engine.js` (`createGame`, `legalActions`, `applyAction`, `viewFor`, `stepsSince`, `botMove`, `timeoutAction`).
- `server/`: stanze 2-6 posti (umani + bot), associazioni, timer, presa di controllo del bot (2 timeout di fila o 30 s offline),
  riconnessione senza replay, stima dei tempi di animazione (`budget.js`) che ritarda timer e bot. Il server tira il dado.
  Il client riceve solo `viewFor()` + i passi nuovi (`steps`, con `seq`) + azioni legali; le scelte segrete non escono prima della rivelazione.
- `public/`: guscio senza build (`app.js` connessione/lobby/home, `game.js` schermata di gara, `board3d.js` tabellone 3D già pronto, `art.js` carte pixel-art).
- Prove senza server: `?demo=draft|pick|race|roll|power|podium|final|lobby|help` (stati veri del motore, generati da `node tools/build-demo.js` in `public/demo-data.js`).

## Comandi
```bash
node --test games/bolognapunk/test/*.test.js      # test (o npm test dalla radice)
node games/bolognapunk/tools/build-demo.js        # rigenera public/demo-data.js
node games/bolognapunk/tools/build-art-data.js    # rigenera public/art-data.js
```
I test end-to-end impostano `BOLOGNAPUNK_FAST=1` (nessun ritardo di animazione, timer brevi).
