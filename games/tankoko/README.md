# TanKoKo

Gioco di carri armati 3D visti dall'alto, multigiocatore in tempo reale (1-8). Id `tankoko`, URL `/play/tankoko/`.

- `server/` simulazione pura a 30 Hz (`sim.js`, `ai.js`, `waves.js`), stanze (`room.js`), mappe (`maps.js`), WebSocket (`index.js`).
- `public/` client (three.js, HUD, controlli); `public/phys.js` è la fisica condivisa con il server.
- `data/maps/*.json` mappe generate da `tools/make-maps.js` (un quarto di arena specchiato).
- `PROTOCOL.md` contratto di rete server/client. `tools/fake-client.js` stampa snapshot veri.
- `test/` test `node:test` (mappe, simulazione, ondate, stanza, end-to-end WebSocket).
