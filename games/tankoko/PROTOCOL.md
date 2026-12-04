# TanKoKo: protocollo server <-> client

Contratto fra `games/tankoko/server/` (autorità) e `games/tankoko/public/` (client). Tutti i messaggi sono JSON su
WebSocket `ws(s)://<host>/play/tankoko/ws` (max 8 KiB per messaggio client->server). Il server è l'unica autorità:
il client manda input e disegna ciò che riceve.

Per vedere snapshot veri senza client: `node games/tankoko/tools/fake-client.js --url ws://localhost:3984/play/tankoko/ws --mode waves --bots 2`
(vedi in fondo).

## 1. Convenzioni

- **Mondo**: griglia di celle, 1 cella = 1.0 unità. Asse **x** a destra, asse **y** in basso (come le righe della griglia):
  la cella (cx, cy) copre x in [cx, cx+1), y in [cy, cy+1). Il centro del carro è un punto (x, y) in unità.
  In three.js: `X = x`, `Z = y`, `Y = altezza`.
- **Angoli**: radianti, `0` = verso +x, cresce verso +y (cioè in senso orario sullo schermo, con y in basso). Direzione = `(cos a, sin a)`.
  Gli angoli trasmessi stanno in `(-pi, pi]` (scafo) o sono liberi (mira).
- **Tempo**: tick di simulazione **30 Hz** (`dt = 1/30`); snapshot di rete **~20 Hz** (2 tick su 3). `ts` negli snapshot è un
  tempo server in ms (`Date.now()` del server, già "virtuale": `t0 + tick*1000/30`). Il client sincronizza l'orologio con `ping/pong`
  (come GeoGoGo: `offset = s + rtt/2 - now` col rtt minimo) e interpola a `serverNow() - 100 ms`.
- **Arrotondamenti**: nelle righe dei carri le coordinate sono interi in **centesimi** (`x*100` arrotondato); negli eventi sono
  numeri con 2 decimali. Le fisiche condivise (collisioni, movimento, rimbalzi) sono in `public/phys.js` (UMD, usato anche dal server):
  il client le usa tali e quali per predizione e proiettili.
- Le **costanti di gioco** arrivano nel messaggio `round` (`consts`): il client non deve fissare nulla.

## 2. Client -> server

| `t` | Campi | Note |
|---|---|---|
| `ping` | `c` (ms client) | risposta `pong {c, s}` |
| `hello` | `token` (stringa >= 16 car., stabile per scheda, es. in sessionStorage) | **primo messaggio**. Se il token è già in una stanza il server risponde con `room` + il payload della fase (riconnessione); altrimenti `{t:'hello', inRoom:false}` |
| `create` | `profile`, `settings?` | crea stanza; risposta `room` |
| `join` | `code`, `profile` | codice di 3-8 lettere (maiuscolo); errore `roomNotFound` / `roomFull` |
| `leave` | | risposta `left` |
| `profile` | `profile` | cambia nome/avatar |
| `settings` | `settings` | solo host, solo in lobby; campi ignorati se non validi (vedi sotto) |
| `start` | | solo host; da lobby, `final` o `over` (rigioca) |
| `lobby` | | solo host: torna alla stanza |
| `vote` | `map` (id mappa) | solo durante il voto, deve essere uno dei candidati |
| `host` | `id` | host: passa il ruolo a un giocatore |
| `kick` | `id` | host: rimuove un giocatore (lui riceve `kicked`) |
| `in` | frame di input (sotto) | durante la partita, ~30 Hz (max 90 msg/s, il resto è scartato) |

`profile = { name: string(<=16), avatar: { color:0-14, eyes:0-9, mouth:0-9, acc:0-13 } }` (stesso editor di GoBonBon/GeoGoGo; `avatar.js`).

`settings` (tutti opzionali): 

| campo | valori |
|---|---|
| `mode` | `"ffa"` (round tutti contro tutti, 2-8) \| `"waves"` (zombie, 1-4 giocatori) |
| `wins` | `3` \| `5` \| `7` (round da vincere, solo ffa) |
| `bots` | intero `0..7` (solo ffa; con 1 solo umano il server ne aggiunge fino ad avere almeno 2 carri; totale max 8) |
| `diff` | `1` facile, `2` normale, `3` difficile (bot) |
| `map` | `"random"` o un id di **arena** (solo `ffa`: prima mappa; poi decide il voto). Id non validi ignorati |
| `zmap` | `"random"` (default) o un id di **mappa zombie** (solo `waves`, sez. 6). Id non validi ignorati |
| `ff` | boolean, fuoco amico (solo waves, default `false`) |
| `cd` | pausa fra gli spari in ms: `500` \| `1000` \| `2000` \| `3000` (default `1000`, costante `FIRE_COOLDOWN_MS` in `server/consts.js`) |

### Frame di input `in`

```json
{ "t": "in", "q": 17, "x": 0.71, "y": -0.71, "a": 1.57, "f": 1, "m": 3, "u": 1 }
```

- `q`: numero di sequenza crescente (il server lo rimanda in `a` come "ack").
- `x`,`y`: vettore di movimento **nel mondo** (non nello schermo), lunghezza <= 1 (il server la limita). `0,0` = fermo.
- `a`: angolo di mira in radianti (mondo), inviarlo normalizzato in (-pi, pi] (il server lo limita a ±10). La torretta del giocatore segue subito.
- `f`: `1` finché si tiene premuto il fuoco (livello). Il server spara solo se: pausa finita **e** il colpo normale precedente è sparito.
- `m`, `u`: **contatori** interi che il client incrementa a ogni pressione di "mina" e "power-up". Il server agisce a ogni cambio di valore (così nessun click va perso fra due frame). Partono da 0 e non vanno mai azzerati durante la stessa connessione.
- Frequenza consigliata: 30 Hz (anche fermo). Il server tiene l'ultimo frame ricevuto e lo applica a ogni tick.

## 3. Server -> client

### `hello` / `pong` / `error` / `kicked` / `left`

```json
{ "t": "hello", "inRoom": false }
{ "t": "pong", "c": 1700000000000, "s": 1700000000123 }
{ "t": "error", "code": "roomNotFound" }   // roomNotFound | roomFull | tooMany (waves con > 4 umani) | badToken | server
{ "t": "kicked" }   { "t": "left" }
```

### `room` (stato della stanza; reinviato a ogni cambiamento, con `you` diverso per ciascuno)

```json
{ "t": "room", "code": "ABCD", "you": "k3Jd8aQ1", "hostId": "k3Jd8aQ1",
  "phase": "lobby", "best": 7,
  "settings": { "mode": "ffa", "wins": 3, "bots": 1, "diff": 2, "map": "random", "zmap": "random", "ff": false, "cd": 1000 },
  "maps": [ { "id": "yard", "name": { "en": "Training Yard", "it": "Cortile" } } ],
  "zmaps": [ { "id": "plaza", "name": { "en": "Open Plaza", "it": "Piazza Aperta" }, "best": { "score": 0, "wave": 0 } } ],
  "bestScore": 0,
  "players": [ { "id": "k3Jd8aQ1", "name": "Fox", "avatar": {"color":8,"eyes":1,"mouth":2,"acc":3}, "connected": true, "wins": 0, "playing": true } ] }
```

`maps` = arene (FFA e voto), `zmaps` = mappe zombie (ondate; `best` = record di punteggio/ondata della stanza su quella mappa). `best` (sopra) = record di ondata, `bestScore` = record di punteggio.
`phase`: `lobby` | `countdown` | `play` | `roundEnd` | `vote` | `final` | `over`. `best` = record di ondata della stanza (waves).
`wins`/`playing` riguardano la partita in corso (`playing=false` = spettatore arrivato a partita iniziata). Il client usa `phase` per
scegliere la schermata: `lobby` -> stanza; tutto il resto -> schermata di gioco (i messaggi qui sotto riempiono l'overlay giusto).

### `round` (inizio round / partita, anche alla riconnessione a metà round)

```json
{ "t": "round", "mode": "ffa", "round": 1, "you": 3, "ts": 1700000003000, "k": 0, "until": 1700000003000,
  "roundTime": 110, "ff": false, "cd": 1000, "wave": null,
  "table": [ { "id": "k3Jd8aQ1", "name": "Fox", "avatar": {...}, "col": 8, "wins": 0, "bot": false } ],
  "map": { "id": "yard", "name": {"en":"Training Yard","it":"Cortile"}, "kind": "arena", "w": 22, "h": 13,
           "grid": ["######...", "..."], "tiles": ["1111111111111111111111", "..."] },
  "ev": [ { "e": "ts", "id": 3, "pid": "k3Jd8aQ1", "kind": "p", "et": null, "arm": false, "col": 8, "name": "Fox", "r": 0.36, "hpMax": 1, "x": 2.5, "y": 2.5 } ],
  "consts": { "...": "vedi sotto" } }
```

- `you`: id del **tank** del giocatore (0 = spettatore). I tank hanno id numerici interi nella simulazione; `pid` è l'id giocatore della stanza (`bot0`, `bot1`... per i bot).
- `map.kind`: `"arena"` (22x13) o `"zombie"` (50x31). Per `zombie` c'è anche `map.gates: [{x, y, dx, dy}]`: **centro** del varco in unità (x,y) e direzione `(dx,dy)` **verso l'interno** dell'arena (unitaria, un asse solo); l'indice nell'array è quello dell'evento `gate`. `map.grid` contiene i caratteri nuovi `, G T` (sez. 6).
- `map.grid`: stringhe di caratteri (vedi sez. 6, per anteprime/voto); `map.tiles`: **stato attuale** delle celle come cifre `0-5` (sez. 6) — usare questo per disegnare.
- `until`: ms server in cui finisce il conto alla rovescia (3000 ms; 0 se il round è già in corso, es. riconnessione). Prima di `until` la simulazione è ferma: i carri stanno ai punti di partenza.
- `ev`: eventi che ricostruiscono la scena: un `ts` per ogni carro (anche morti), poi `sh` (proiettili vivi, con `b` rimbalzi già fatti), `mn` (mine), `pu` (casse a terra). I carri di partenza non hanno ancora uno snapshot `s`: la posizione iniziale è in `ts.x/ts.y`, scafo/mira = verso il centro.
- `table`: partecipanti del match (umani + bot) con vittorie; `col` è l'indice colore **unico** del carro (indice in `AVATAR.COLORS`) — usare questo per colorare i carri, non il colore avatar.
- `wave`: in waves `{n, state, mod, name}` (`state` `idle|active|clear`; `mod` = modificatore dell'ondata corrente o `null`, `name` = `{en,it}` o `null`), altrimenti `null`.
- `consts` (il client non deve fissare nulla):

```json
{ "tick": 30, "snapHz": 20, "tankR": 0.36, "tankSpeed": 2.7, "turnRate": 7.5, "turbo": 1.7, "shellR": 0.11,
  "shells": { "n": {"sp":5.4,"r":0.11,"maxB":1,"dmg":1,"blast":0}, "rocket": {"sp":9.5,"r":0.15,"maxB":0,"dmg":5,"blast":1.5},
              "pb": {"sp":5.8,"r":0.11,"maxB":4,"dmg":1,"blast":0}, "e": {"sp":3.6,"r":0.13,"maxB":1,"dmg":1,"blast":0}, "b": {"sp":3.9,"r":0.15,"maxB":1,"dmg":1,"blast":0} },
  "maxShells": 1, "cooldownMs": 1000, "mine": {"arm":1,"fuse":8,"trigger":1,"radius":1.6,"bigRadius":3.2,"max":2},
  "laserCharge": 0.6, "turboTime": 5, "powerups": ["rocket","triple","pinball","laser","shield","turbo","bigmine"],
  "enemies": { "shambler": {"speed":1.35,"r":0.36,"touch":true}, "...": "..." },
  "shock": {"speed":6,"max":10,"band":0.45,"windup":1}, "invAfterShield": 0.5,
  "tiles": {"floor":0,"wall":1,"low":2,"breakable":3,"hole":4,"closed":5},
  "waves": { "revive": {"time":3,"radius":1.4,"decay":0.5,"multi":0.6,"inv":2}, "combo": {"max":8,"time":4,"marks":[3,5,8]}, "score": {"shambler":10,"spitter":20,"bloater":20,"charger":30,"beamer":30,"armMul":1.5,"boss":500,"clear":50},
             "riseTime":1.2, "bossIntro":3, "bossTrans":1.2, "bossBlast":7, "bossPush":{"r":5.5,"dist":2.4}, "bosses":{"boss1":{"en":"...","it":"..."}}, "mods":{"horde":{"en":"Horde","it":"Orda"}} } }
```

`consts.waves` (solo informativo, per UI: barra di rianimazione, combo, nomi dei boss e dei modificatori). **Cambiati rispetto alla versione precedente:** `tankSpeed` 3.2 -> **2.3**, tutte le velocità dei nemici x0.72 circa, i colpi x0.85 circa (valori nelle tabelle qui sotto), `roundTime` FFA 90 -> **110 s**.

Velocità in celle/s. Il carro usa `stepTank` di `phys.js` (scafo ruota verso la direzione desiderata a `turnRate`, avanza lungo lo scafo; `speed = tankSpeed * |input| * f`, `f` = 1 se l'errore d'angolo < 0.9 rad, 0.35 fino a 1.6 rad, altrimenti 0; moltiplicato per `turbo` quando attivo, e per `enemies[et].speed/tankSpeed` per gli zombie).

### `s` (snapshot di gioco, ~20 Hz)

```json
{ "t": "s", "k": 412, "ts": 1700000016733,
  "T": [ [3, 250, 250, 0, 157, 3, 4, 0, 1, 45], [9, 1830, 640, -314, -300, 17, 0, 80, 1, 0] ],
  "e": [ { "e": "sh", "tk": 411, "id": 77, "o": 3, "x": 3.1, "y": 2.5, "vx": 6.4, "vy": 0, "kd": "n", "r": 0.11, "mb": 1, "fr": 0 } ],
  "a": [ [3, 17] ],
  "w": [3, 1, 7],
  "tm": 123 }
```

- `k`: numero di tick; `ts`: tempo server in ms del tick. Un evento con `tk` (tick) è avvenuto a `ts - (k - tk) * 33.33` ms.
- `T`: **solo i carri vivi**. Un carro assente da `T` è morto (o non ancora nato). Riga (tutti interi):

| idx | campo | unità |
|---|---|---|
| 0 | `id` | id carro |
| 1 | `x` | centesimi di cella |
| 2 | `y` | centesimi di cella |
| 3 | `hull` | centesimi di radiante (direzione dello scafo) |
| 4 | `aim` | centesimi di radiante (direzione di torretta/canna) |
| 5 | `flags` | bitmask (sotto) |
| 6 | `pu` | power-up in mano: `0` nessuno, `1..7` = indice+1 in `consts.powerups` |
| 7 | `ex` | extra, centesimi: se `flags&32` (lock) = progresso del blocco 0..100; altrimenti secondi **rimanenti** del preavviso `tele` o della carica laser, x100 |
| 8 | `hp` | punti vita rimasti (1 giocatore/nemico normale, 2 corazzato, decine per i boss) |
| 9 | `reload` | secondi rimanenti della pausa di sparo, x100 (0 = pronto). Il colpo normale può partire solo se `reload==0` **e** il proprio colpo precedente non è più vivo |

`flags`: `1` vivo (sempre 1), `2` scudo attivo, `4` turbo, `8` stordito (Charger), `16` preavviso in corso (telegraph), `32` blocco mira in corso (Beamer/boss: `ex` = progresso), `64` raggi del boss accesi (letali), `128` carica laser del giocatore in corso (`ex` = secondi rimanenti), `256` invulnerabilità breve (lampeggio), **`512` emersione/introduzione: il Beamer sta uscendo dalla postazione T oppure il boss è nella sua introduzione di 3 s (innocuo; il boss è invulnerabile); `ex` = secondi rimanenti x100** (ha la precedenza su `lock`/`tele` finché è attivo).

- `e`: eventi dall'ultimo snapshot (sez. 4). Possono essere vuoti.
- `a`: `[[tankId, ultimo q elaborato]]` per ogni giocatore (riconciliazione).
- `w` (solo waves): `[ondata, stato(0 idle/1 attiva/2 pausa dopo l'ondata), nemici rimasti (vivi + in coda)]`.
- `sc` (solo waves): `[punteggio di squadra, moltiplicatore combo (1..8), tempo rimasto della combo in decimi di secondo]`.
- `D` (solo waves): **giocatori morti** (relitti): `[[tankId, x, y, progresso, by]]`, `x,y` in centesimi di cella (posizione del relitto), `progresso` 0-100 della barra di rianimazione, `by` = id del carro che sta rianimando (0 = nessuno). I morti non sono in `T`: disegnare relitto + barra a quella posizione. I giocatori usciti dalla partita non compaiono.
- `tm` (solo ffa): secondi trascorsi del round x10. Quando `tm/10 >= roundTime` inizia la morte improvvisa.
- Proiettili, mine e casse **non** sono nello snapshot: si ricostruiscono dagli eventi (sez. 4).

### Fine round, voto, fine partita

```json
{ "t": "res", "round": 2, "draw": false, "winner": "k3Jd8aQ1", "target": 3, "done": null, "until": 1700000090000,
  "feed": [ { "v": "Panda", "k": "Fox", "c": "shell" } ],
  "scores": [ { "id": "k3Jd8aQ1", "name": "Fox", "avatar": {...}, "col": 8, "wins": 2, "kills": 5 } ] }
```
`winner` = pid del vincitore (null se pareggio); `done` = pid se ha raggiunto `target` (dopo ~6.5 s arriva `final` invece del voto).
Dopo `res` (fase `roundEnd`, 6.5 s) arriva:

```json
{ "t": "vote", "until": 1700000100000, "cands": [ { "id": "moat", "name": {"en":"Water Cross","it":"Croce d'Acqua"}, "w": 22, "h": 13, "grid": ["..."] } ] }
{ "t": "votes", "counts": { "moat": 1, "yard": 0, "maze": 0 } }
```
3 candidati (mai la mappa appena giocata). Voto 10 s o fino a quando tutti i connessi hanno votato. Vince il più votato, pareggio/nessun voto = a sorte. Poi arriva un nuovo `round` (con la mappa scelta). `votes` viene rimandato a ogni voto.

```json
{ "t": "final", "rounds": 5, "podium": [ { "id": "...", "name": "Fox", "avatar": {...}, "col": 8, "wins": 3, "kills": 9 } ] }
{ "t": "over", "wave": 12, "best": 12, "newBest": true, "score": 18400, "bestScore": 18400, "newBestScore": true,
  "map": "plaza", "mapBest": { "score": 18400, "wave": 12 }, "newMapBest": true, "kills": 140,
  "rows": [ { "id": "...", "name": "Fox", "avatar": {...}, "col": 8, "kills": 31, "revives": 2, "score": 9100 } ] }
```
`final` (ordinato per vittorie, poi uccisioni) e `over` (game over in waves): l'host può `start` (rigioca) o `lobby`. `phase` diventa `final`/`over`.

## 4. Eventi (`e` negli snapshot e `ev` in `round`)

Ogni evento ha `e` (tipo) e `tk` (tick). Tutte le posizioni in unità (2 decimali).

| `e` | campi | significato / cosa fare |
|---|---|---|
| `ts` | `id,pid,kind,et,arm,col,name,r,hpMax,x,y,rise,intro` | nasce un carro. `kind`: `p` giocatore, `bot`, `z` zombie. `et`: tipo nemico (sez. 5) o `null`. `arm` corazzato. `r` raggio. `rise` > 0 (1.2): Beamer che emerge dalla postazione T; `intro` > 0 (3): boss in introduzione. Crea il modello |
| `sh` | `id,o,x,y,vx,vy,kd,r,mb,fr` | colpo sparato (fuoco!). `o` carro proprietario, `kd` tipo (`n` normale, `rocket`, `pb` pinball, `e` sputo Spitter, `b` colpi boss), `mb` rimbalzi max, `fr` 1 = colpo speciale (non conta per il limite di uno). Posizione = bocca del cannone al tick `tk`; **estrapolare** `p + v*(t-t0)` e far rimbalzare col `phys.advanceShell` condiviso |
| `rc` | `id,x,y,vx,vy,b` | rimbalzo: reimposta posizione/velocità, `b` rimbalzi fatti |
| `sd` | `id,x,y,w` | il colpo sparisce. `w`: `wall`, `shell` (contro altro colpo), `tank`, `mine`, `ttl` |
| `mn` / `mx` | `id,x,y,big,o` / `id` | mina posata (si arma a 1 s, scoppia a 8 s: `consts.mine`) / mina rimossa (segue un `boom`) |
| `pu` / `pg` | `id,x,y,ty` / `id,by,ty` | cassa power-up apparsa / raccolta dal carro `by` |
| `boom` | `x,y,r,b` | esplosione di raggio `r` (`b`=1 se Bloater: verde). Razzo 1.5, mina 1.6, mina grande 3.2, bloater 1.9 |
| `tile` | `x,y,v` | la cella cambia in `v` (blocco rotto -> 0; anello di morte improvvisa -> 5) |
| `kill` | `v,k,c,x,y,boss,pts,cb` | `v` carro morto, `k` uccisore (0 nessuno). `pts` (solo waves, solo nemici uccisi da giocatori): punti guadagnati; `cb` moltiplicatore combo usato. Cause `c`: `shell` `rocket` `e` `b` `boom` `mine` `bloater` `laser` `beam` `touch` `shock` `wall` `left` `self` |
| `hit` | `id` | colpito ma vivo (corazzato/boss): lampo |
| `shield` | `id,on` | scudo attivato (1) o rotto (0) |
| `beam` | `x,y,x2,y2,o,kd` | raggio istantaneo sparato (`laser` giocatore, `beamer`, `boss`): disegna una linea ~0.25 s |
| `lc` | `id` | inizio carica laser (0.6 s, poi `beam`); durante la carica `flags&128` |
| `use` | `id,ty` | power-up usato |
| `stun` | `id` | il Charger ha urtato un muro: stordito 1.2 s |
| `shock` | `x,y,o` | onda d'urto del boss 1: anello che parte da `(x,y)` a `consts.shock.speed` (6 celle/s) fino a 10 celle, fascia di spessore ±0.45; i muri la bloccano (ci si ripara dietro) |
| `wave` | `n,boss,total,mod,name` | inizia l'ondata `n` (`boss`=1 ogni 5). `mod`: `null` o `horde` `siege` `night` `armoured` `bloater` `snipers`; `name` = `{en,it}` o `null` (sez. 5) |
| `clear` | `n,bonus,flawless` | ondata superata. `bonus` = punti bonus (ondata x 50, doppio se `flawless`=1, cioè nessun giocatore è morto in quell'ondata). Pausa 5 s (7 s dopo un boss) |
| `intermission` | `next,boss,mod,name,secs` | subito dopo `clear`: cosa arriva (ondata `next`, `boss`=1 se è un'ondata boss, modificatore `mod`/`name`) e durata `secs` della pausa. Le casse a terra restano |
| `rvs` | `id,by` | inizia la rianimazione del giocatore `id` (relitto) da parte del carro `by` |
| `rev` | `id,x,y,by` | un giocatore torna in vita in `(x,y)`. `by` = carro che lo ha rianimato (nel punto del relitto, 2 s di invulnerabilità, flag 256), **`by: 0` = rinascita automatica a fine ondata** alle partenze centrali |
| `gate` | `i` | un nemico è appena nato fuori dall'arena: `i` = indice in `map.gates`; far lampeggiare quel varco |
| `last` | `left,ids` | restano al massimo 3 nemici e la coda è vuota (`left` = 3, 2, 1: un evento a ogni cambio); `ids` = id dei carri rimasti, per indicarli |
| `combo` | `x` | la combo di squadra ha raggiunto x3, x5 o x8 |
| `bossin` | `id,type,name,gate` | un boss è nato: 3 s di introduzione (flag 512, invulnerabile, fermo). `name` = `{en,it}` (nome del cattivo), `gate` = indice del varco da cui entrerà (-1 se arena) |
| `phase` | `id,ph,x,y,hp` | il boss passa alla fase `ph` (2 al 66% dei punti vita, 3 al 33%): transizione telegrafata di 1.2 s (invulnerabile, `flags&16`), poi `push`. Da lì attacca più in fretta |
| `push` | `id,x,y,r` | onda d'urto morbida della transizione: entro `r` (5.5) i giocatori vengono spinti via di ~2.4 celle, senza danno (il client si risincronizza con lo snap di posizione) |
| `bossdead` | `id,type,x,y,r` | il boss muore: i nemici minori entro `r` (7) muoiono con lui (arrivano i loro `kill`) e lascia 2 casse (`pu`) |
| `ring` | `k` | morte improvvisa (ffa): l'anello `k` si chiude (arrivano `tile` con v=5; i carri sopra muoiono). Inizia dopo `roundTime` s, un anello ogni 2.0 s |
| `gameover` | `wave` | **tutti** i giocatori morti contemporaneamente (waves); seguirà `over` |
| `over` | `w` | fine round ffa (id carro vincitore, 0 = pareggio); seguirà `res` |

## 5. Regole di gioco che il client deve conoscere

- **Un solo colpo normale vivo per carro** + pausa `cd` ms dopo ogni sparo (anche dopo i colpi speciali, che però possono partire anche con un colpo normale vivo). Si spara solo con pausa finita **e** colpo precedente sparito: mostrare indicatore con `row[9]` e il conteggio dei propri colpi `kd:'n'` con `fr:0` vivi. Spitter e boss hanno cadenze proprie.
- **Rimbalzo**: i colpi `n` rimbalzano 1 volta (`mb`), `pb` 4, `rocket` mai (esplode al muro: `boom`). Un colpo contro un altro colpo: entrambi spariscono. Un colpo che riesce a toccare chi lo ha sparato lo uccide (dopo 0.15 s o dopo un rimbalzo).
- **Un colpo uccide** giocatori e nemici normali; corazzati hp 2; boss hp in `hpMax` (fase = `hp/hpMax`: > 0.66 fase 1, > 0.33 fase 2, altrimenti 3). Lo scudo (`flags&2`) assorbe esattamente un colpo, poi 0.5 s di invulnerabilità.
- **Mina**: max 2 per carro, si arma dopo 1 s (grigia -> lampeggiante), scoppia a 8 s o quando un carro ostile è a < 1.0 (grande 1.3) o se colpita; distrugge i blocchi rompibili nel raggio.
- **Power-up** (id = `consts.powerups`, usati con "usa"; max 1 in mano, poi si torna al colpo normale; tutti a uso singolo):

| id | effetto | aspetto suggerito |
|---|---|---|
| `rocket` | 1 colpo veloce (11 celle/s), senza rimbalzo, esplosione raggio 1.5, rompe blocchi | missile rosso/arancio con scia |
| `triple` | 1 raffica di 3 colpi normali a ventaglio (±0.28 rad) | tre punti crema |
| `pinball` | 3 colpi (±0.18 rad) che rimbalzano 4 volte | sfere ciano |
| `laser` | carica visibile 0.6 s (`flags&128`, `lc`), poi raggio istantaneo che trafigge i carri e si ferma ai muri | linea rosa che si ispessisce, poi flash bianco |
| `shield` | scudo attorno al carro fino al primo colpo (`flags&2`) | bolla ciano |
| `turbo` | 5 s a velocità x1.7 (`flags&4`) | fiamme/scintille dietro |
| `bigmine` | 1 mina con raggio 3.2 | mina grande viola |

- **Casse** (`pu`): compaiono sui punti `P` della mappa ogni ~7 s (ffa) o ~3.2 s (waves su mappa zombie, fino a `min(10, 4 + 2 x giocatori)` a terra; 4 s e 5 casse su arene), si raccolgono passandoci sopra se non si ha già un power-up.
- **FFA**: ultimo carro vivo vince il round (+1), se gli ultimi muoiono insieme è pareggio (nessun punto). Dopo `roundTime` (110 s) morte improvvisa (`ring`). Primo a `target` vittorie vince la partita. Con 1 solo umano si aggiungono bot.
- **Waves**: 1-4 giocatori, fuoco amico `ff`, ondate infinite, **sempre su una mappa zombie** (sez. 6). Un giocatore morto lascia un **relitto** (`D` negli snapshot). Un compagno vivo che resta entro **1.4 celle** dal relitto riempie la barra di rianimazione (**3.0 s** di presenza; se nessuno è vicino cala a metà velocità; due aiutanti la riempiono 1.6 volte più in fretta; nessuna azione richiesta). A barra piena il giocatore riparte nel punto del relitto con 2 s di invulnerabilità (`rev` con `by`). I caduti ancora morti a fine ondata rinascono da soli alle partenze centrali (`rev` con `by: 0`). `gameover` solo quando **tutti** i giocatori sono morti nello stesso momento. In solitaria niente rianimazione.
- **Punteggio** (waves): ogni nemico ucciso da un giocatore dà punti per tipo (shambler 10, spitter 20, bloater 20, charger 30, beamer 30, corazzato x1.5, boss 500 x numero del boss) **moltiplicati per la combo di squadra**: parte da x1, +1 a ogni uccisione (max x8), torna a x1 dopo 4 s senza uccisioni (`sc` negli snapshot, `combo` per x3/x5/x8). Bonus di fine ondata: ondata x 50, doppio se nessuno è morto. Record di punteggio e di ondata per stanza e per mappa (`over`, `room.zmaps[].best`).
- **Modificatori di ondata** (annunciati da `wave.mod/name` e prima ancora da `intermission`; al massimo uno, **mai prima dell'ondata 3 e mai nelle ondate boss**; scelti dal server con seme):

| `mod` | nome en / it | effetto |
|---|---|---|
| `horde` | Horde / Orda | numero doppio, solo shambler, nascono a rotazione da **tutti** i varchi, a raffica |
| `siege` | Siege / Assedio | per la prima metà dei nemici nascono solo dai varchi di **un lato** (casuale) |
| `night` | Night / Notte | i nemici sono **+15% più veloci**; il client oscura la scena (solo estetica) |
| `armoured` | Armoured column / Colonna corazzata | tutti corazzati (2 colpi), meno numerosi |
| `bloater` | Bloater rush / Assalto dei Bloater | solo Bloater |
| `snipers` | Sniper nest / Nido di cecchini | un Beamer extra su **ogni** postazione T (emergono in 1.2 s, flag 512) |

  Ogni 5ª ondata è un'ondata boss; **dall'ondata 15 compaiono due boss diversi** (15: boss3+boss1, 20: boss1+boss2, 25: boss2+boss3). Dopo l'ondata 20 numero (+4% a ondata) e velocità (+1.2% a ondata, max +45%) dei nemici crescono piano, quindi la partita è infinita ma prima o poi finisce.
- **Boss**: appena nato ha **3 s di introduzione** (`bossin`, flag 512, fermo e invulnerabile, non uccide al contatto). A 66% e 33% dei punti vita cambia fase: `phase`, 1.2 s di transizione telegrafata e invulnerabile, poi `push` (spinta senza danno) e attacchi più rapidi (+12% velocità di movimento per fase, più schemi come già in sez. 5). Alla morte: `bossdead`, i nemici minori entro 7 celle muoiono e cadono 2 casse.
- Ondate con maxAlive +50% rispetto a prima (`min(36, 1.5 x (6 + ondata/2 + 2 x giocatori))`, orda fino a 60), budget +25%, pausa fra le ondate 5 s (7 s dopo un boss).

### Nemici (`ts.et`, `kind:'z'`) — velocità in celle/s, raggio `r`

| `et` | r | vel. | aspetto / comportamento | telegraph |
|---|---|---|---|---|
| `shambler` | .36 | 1.35 | carro verde putrido con denti e braccia, occhi giallo-verdi luminosi; corre sul giocatore più vicino e uccide al **contatto** | nessuno |
| `spitter` | .36 | 1.15 | viola, bulbo posteriore, punta verde luminosa; mantiene 4-6.5 celle e spara colpi lenti (`kd:'e'`, 3.6 celle/s) ogni ~2.2-3.2 s | `flags&16`, `ex` = 0.55 s rimanenti prima dello sparo (si ferma) |
| `bloater` | .42 | 1.95 | gonfio verde-giallo con pustole rosse luminose; corre e **esplode** (raggio 1.9) a < 1.45 dal giocatore o quando muore; reazione a catena con altri bloater | nessuno (gonfiarsi/pulsare a piacere) |
| `charger` | .38 | 1.1 | basso viola con corna d'osso e occhi rossi; si ferma, **preavviso 0.8 s** con linea lungo lo scafo (`flags&16`, `ex` = secondi rimanenti), poi scatta a 7.5 celle/s fino a 1.3 s in linea retta (uccide al contatto); se urta un muro `stun` 1.2 s (`flags&8`) | linea di carica 0.8 s |
| `beamer` | .40 | 0 | torretta ferma (sulle mappe zombie nasce su una postazione `T` ed **emerge per 1.2 s**, flag 512, senza poter bloccare la mira); testa con lente ciano; ruota lenta (0.9 rad/s) verso il giocatore con mira sottile; con linea di vista **blocca la mira 1.0 s** (`flags&16|32`, `ex` = progresso 0..100) poi spara un raggio letale (evento `beam`, `kd:'beamer'`, largo ~0.26, si ferma ai muri); pausa 2.5 s | linea sottile sempre; blocco 1 s |
| `boss1` Giga Shambler ("Grumbold the Gravedigger" / "Grumbold il Becchino") | .95 | 0.9 | shambler enorme (x2.5) con corona di spuntoni rossi; insegue; fase 1: **stomp** ogni 6 s (preavviso 1.0 s `flags&16`, poi `shock`); fase 2: stomp ogni 4.5 s + evoca 2 shambler ogni 9 s; fase 3: stomp 3.2 s + 3 shambler ogni 7 s. hp base 28 (cresce con giocatori e ondata) | 1.0 s prima dello stomp |
| `boss2` Twin Spitter ("Vexa the Twin Spitter" / "Vexa la Gemella Sputafuoco") | .80 | 0.75 | spitter doppio (x2.1) con due canne; si muove di lato; schemi: `aim` (3 raffiche di 2 colpi), `ring` (14 colpi a cerchio, 18+18 in fase 3), `spiral` (flusso rotante 3.2 s, da fase 2). Colpi `kd:'b'` | 0.8 s prima di ogni schema (`flags&16`) |
| `boss3` Beam Warden ("Warden Ocula" / "Custode Ocula") | .80 | 0.65 | beamer mobile (x2.1) con lenti magenta; schemi: `sweep` (telegrafo 1.2 s con linee sottili lungo `aim + k*2pi/n`, poi per 3.4 s i raggi ruotano e sono **letali** `flags&64`; n = 2, 4 con hp <= 33%) e `lock` (1.0 s di blocco `flags&32`, poi `beam kd:'boss'`) | sweep 1.2 s, lock 1.0 s |

Corazzato (`arm:true`, da ondata 7): stesso modello con piastre metalliche, 2 colpi. Boss ogni 5 ondate (5 = boss1, 10 = boss2, 15 = boss3, poi si ripete).
Le ondate hanno meno nemici normali quando c'è un boss; difficoltà cresce con ondata e numero di giocatori.

## 6. Mappe

Due famiglie. `data/maps/*.json` (`"kind":"arena"`, 22 x 13) per FFA e voto; `data/zmaps/*.json` (`"kind":"zombie"`, **50 x 31**) solo per le ondate. Solo server; il client le riceve nei messaggi `round` (con `kind`, e per le zombie `gates`) e `vote` (solo arene).

```json
{ "id": "yard", "name": { "en": "Training Yard", "it": "Cortile" }, "kind": "arena", "grid": ["######################", "#1Z.......P..P.......Z2#", "..."] }
```

| carattere (`grid`) | cella | codice (`tiles`) | |
|---|---|---|---|
| `.` | pavimento | 0 | |
| `#` | muro pieno (alto) | 1 | blocca carri e colpi |
| `=` | muro basso | 2 | come il pieno ma più basso (solo estetica) |
| `B` | blocco rompibile | 3 | blocca; distrutto da mine/razzi/esplosioni -> `tile v=0`. Nelle mappe zombie fa da barricata |
| `~` | acqua / buca | 4 | blocca i carri, i colpi passano |
| `1`-`8` | partenza giocatore | 0 | 8 per mappa, simmetriche; nelle zombie vicino al centro |
| `P` | punto power-up | 0 | |
| `Z` | zona di nascita nemici | 0 | arene: libere; **zombie: solo nell'anello esterno** |
| `,` | terreno esterno (anello) | 0 | solo mappe zombie |
| `G` | varco (apertura nel muro perimetrale) | 0 | solo zombie; larghi esattamente 3 celle |
| `T` | postazione torretta (Beamer) | 0 | solo zombie, dentro l'arena, a >= 3 celle dal muro e vicino ai varchi |
| (solo `tiles`) | anello di morte improvvisa | 5 | blocca tutto, uccide chi è sopra |

Tutti i nuovi caratteri (`, G T`) sono **pavimento (codice 0)** per la fisica: nessun codice tile nuovo. Bordo sempre chiuso. 10 arene: `yard pillars moat fortress zigzag rooms maze islands spiral bunkers`.

**Mappe zombie** (50 colonne x 31 righe), dal bordo verso l'interno: 1 cella di muro di bordo; **anello esterno** di 3 celle di terreno (`,`, con le zone `Z`) tutto intorno; **muro perimetrale** (1 cella, colonne 4 e 45, righe 4 e 26) con **6-10 varchi** `G` larghi 3 su tutti e quattro i lati; **arena interna 40 x 21** (colonne 5-44, righe 5-25, centro riga 15). Simmetriche sinistra-destra (e anche alto-basso). I nemici nascono nell'anello e entrano dai varchi; i giocatori possono uscire dai varchi nell'anello (nessuna regola speciale). Dai varchi al centro esiste sempre un percorso largo almeno 2 celle (e uno largo 3 per i boss) senza rompere blocchi; ogni mappa ha >= 10 punti `P`, >= 6 `T`, >= 12 `Z`. Id: `plaza` (Open Plaza / Piazza Aperta), `compound` (Walled Compound / Recinto Murato), `canals` (Canal District / Distretto dei Canali), `warehouse` (Warehouse Grid / Magazzino), `graveyard` (Graveyard / Cimitero), `citadel` (Broken Citadel / Cittadella Spezzata).

Varchi (`map.gates[i]`): centro `(x,y)` in unità (a metà della cella centrale, sul muro perimetrale) e direzione `(dx,dy)` verso l'interno. Il varco `i` dell'evento `gate` è l'indice in quell'array (ordine di scansione della griglia: riga per riga).

Strumento: `node games/tankoko/tools/make-maps.js` rigenera arene e mappe zombie (queste ultime da un quarto 20x11 specchiato + elenco varchi + zone calcolate nell'anello).

## 7. Interpolazione, predizione, riconciliazione (consigliato)

- Carri remoti: buffer di snapshot, mostrare a `serverNow() - 100 ms`, interpolando posizione e angoli (percorso angolare più corto). Un carro assente nello snapshot successivo è morto.
- Proiettili: da `sh`/`rc`/`sd` più `phys.advanceShell` con la mappa locale (rimbalzo identico al server). Mostrarli all'ora corrente (non ritardata).
- Proprio carro: può predire localmente `phys.stepTank` con il proprio input (stessa fisica del server). Riconciliare **morbidamente** con la riga del proprio carro: errore > ~1.2 celle -> snap; altrimenti avvicinare (se fermo ~50%, in moto ~20% verso `server + velocità * (rtt/2 + 50 ms)`). `a` (ack) permette riconciliazione più precisa (non obbligatoria: il server applica l'ultimo input, non una coda).
- Mira e torretta del proprio carro: usare l'angolo locale subito. Effetti (esplosioni, uccisioni, raggi) conviene ritardarli di ~100 ms per sincronizzarli coi carri interpolati.
- Per `kill` di `v == you` il giocatore diventa spettatore fino al prossimo round/ondata.

## 8. Strumenti

- `node games/tankoko/tools/fake-client.js --url ws://localhost:3984/play/tankoko/ws [--mode ffa|waves] [--bots 2] [--cd 1000] [--map yard] [--raw] [--seconds 30]`:
  crea una stanza, la avvia e stampa un riassunto degli snapshot (con `--raw` il JSON completo di ogni messaggio). Il carro si muove e spara a caso.
- (waves) il fake-client stampa anche la mappa 50x31 e i punteggi.
- Env `TANKOKO_FAST=1` (solo test): conto alla rovescia 0.2 s, round 2 s di gioco poi morte improvvisa rapida, pause brevi.

## 9. Stato

**Server (completo, testato):** simulazione 30 Hz pura e deterministica (`server/sim.js`, fisica condivisa `public/phys.js`), rimbalzi, mine, 7 power-up, regola
un-colpo + pausa configurabile (500/1000/2000/3000 ms, costante `FIRE_COOLDOWN_MS` in `server/consts.js`), modalità FFA con bot (3 livelli),
morte improvvisa, voto mappa, fine partita; modalità waves con 5 tipi di nemico + corazzati + 3 boss; percorsi (campo BFS + string-pulling; campo a 3x3 libero per i boss);
stanze con token/riconnessione/host/kick; 10 arene + 6 mappe zombie validate; costanti in `round.consts`. Ondate: nascite fuori dai varchi, rianimazione, punteggio/combo, modificatori, boss con introduzione e fasi.
**Non fatto / grezzo:** nessuna predizione lato server oltre l'ultimo input; i bot non usano rimbalzi per mirare; i giocatori che entrano a partita avviata sono spettatori
fino alla partita successiva; nessuna persistenza dei record fra riavvii; l'IA dei bot è semplice (inseguono, schivano, usano mine/power-up a caso).

**File client già creati dal server-agent in `games/tankoko/public/` (ora da riprendere dal client-agent):** `index.html`, `style.css` (base GeoGoGo + HUD/overlay/touch),
`i18n.js` (en/it), `avatar.js` (copia GeoGoGo), `sound.js`, `phys.js` (**condiviso col server: non cambiare la semantica**), `render.js` (three.js ortografica
inclinata, modelli a scatole unite con colori per vertice, particelle istanziate, rotazione per portrait), `game.js` (snapshot/interpolazione/predizione, input tastiera/mouse/touch, HUD),
`app.js` (connessione, home, lobby, overlay risultati/voto/finale), `demo.js` + `demo-maps.js` (modalità `?demo=` con mini-simulatore locale), `icon.svg`.
Stato: tutto funzionante in headless (screenshot demo ffa 1280x800 / 390x844 / 844x390 riusciti, WebGL via SwiftShader OK). Problemi noti da sistemare: HUD alto sovrapposto al bordo
dell'arena su schermi bassi, scheda "controlli" copre l'arena in landscape, comandi touch non verificati su dispositivo, nessun test del flusso reale lobby->partita nel browser,
nessuna verifica dei modelli di boss/nemici da vicino, suoni non ascoltati. Il client usa già `round.consts.cooldownMs`? **No**: legge `round.cd`; da migrare a `consts`.

## Changelog

- 2026-12-01 (2): **ritmo più lento** (`tankSpeed` 2.3, nemici x0.72, colpi x0.85, charger dash 7.5, FFA `roundTime` 110 s, anelli 2.0 s). **Mappe zombie separate** 50x31 (`data/zmaps`, 6 mappe) con anello esterno, varchi e postazioni T; nuove celle `, G T` (tutte pavimento); `room.zmaps`, impostazione `zmap`, `map.kind`, `map.gates`; le ondate usano solo mappe zombie, FFA e voto solo arene. Nuovi eventi: `gate`, `rvs`, `intermission`, `last`, `combo`, `bossin`, `phase`, `push`, `bossdead`; `rev` ha `by`; `wave` ha `mod,name`; `clear` ha `bonus,flawless`; `kill` ha `pts,cb`; `ts` ha `rise,intro`. Snapshot waves: `D` (relitti con barra di rianimazione), `sc` (punteggio/combo), flag 512 (emersione/introduzione). `over` ha punteggio, record per stanza/mappa, `revives`. `consts.waves`. Rianimazione fra compagni, punteggio con combo, modificatori di ondata, due boss dall'ondata 15, fasi dei boss con onda morbida, i Beamer nascono sulle T con 1.2 s di emersione.
- 2026-12-01: prima versione del protocollo. `round` ora contiene `consts`; `sh` ha il campo `fr`; gli eventi hanno `tk` (non `k`); riga carro ha il 10° campo `reload`.
- 2026-12-02: `tankSpeed` 2.3 -> **2.7** (carri di giocatori e bot un po' più veloci; nemici e colpi invariati).
