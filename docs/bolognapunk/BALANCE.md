# BolognaPunk 2027 v3 «La Corsa» — Bilanciamento

Come rifare i numeri:

```bash
node games/bolognapunk/tools/simulate.js                 # 2000 sessioni per ogni numero di giocatori (2-6), ~10 s
node games/bolognapunk/tools/simulate.js --games 500 --players 2,6
node games/bolognapunk/tools/simulate.js --override '{"lastBonus":1}'   # prova una variante di config.json
node games/bolognapunk/tools/simulate.js --json          # tutti i numeri in JSON
```

**Metodo.** Bot contro bot con il motore vero (`engine.js`). Draft dei bot: `tier` della carta + caso; scelta del corridore per la gara: a caso; scelte DJ/Startupper: valutazione della casella d'arrivo; pari/dispari a caso. Semi fissi (`--seed 1`): i risultati sono riproducibili.
**Durata stimata** = 12 s per tiro (animazioni comprese) + 3 s per turno saltato + 8 s per scelta di draft + 10 s per la scelta segreta di ogni gara.
**Indice ori** di un corridore = (gare vinte / gare corse) × numero di giocatori: 1,00 = vince quanto la media. Viene calcolato per ogni numero di giocatori e poi mediato (ogni numero pesa uguale). Soglie richieste: 0,65–1,35.
**Leader a metà** = il primo in classifica nel momento in cui il primo corridore raggiunge la casella 20 (metà percorso); si misura quanto spesso vince la gara.

---

## 1. Risultati finali (2000 sessioni per numero di giocatori)

| Giocatori | Gare | Turni/sessione | Minuti (p10–p90) | Round per gara (max) | Scarto max posto | Leader a metà vince | Gare bloccate | Max turni saltati di fila | Catena max (spostamenti in un'azione) |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 5 | 78 | **17,2** (15,9–18,5) | 7,8 (22) | 0,3 pt | **52,1%** | 0 | 1 | 10 |
| 3 | 4 | 97 | **20,8** (19,2–22,6) | 8,1 (17) | 0,6 pt | **39,2%** | 0 | 1 | 15 |
| 4 | 3 | 98 | **20,9** (18,9–23,0) | 8,3 (17) | 1,4 pt | **34,4%** | 0 | 1 | 19 |
| 5 | 2 | 82 | **17,2** (15,2–19,4) | 8,3 (20) | 2,2 pt | **31,6%** | 0 | 1 | 24 (= tetto) |
| 6 | 2 | 99 | **20,6** (17,9–23,3) | 8,3 (24) | 1,0 pt | **31,3%** | 0 | 1 | 24 (= tetto) |

Turni saltati in media per corridore per gara: 0,38 (2g) · 0,45 · 0,51 · 0,57 · 0,61 (6g); **mai più di 1 di fila** (regola del Riposo). Gare finite per il tetto di sicurezza di 40 round: **0 su 32.000**. Loop/sessioni bloccate: **0**.

### 1.1 Vittorie di sessione per posto

| Giocatori | Per posto | Equo |
|---|---|---|
| 2 | 50,3 · 49,7 | 50 |
| 3 | 33,1 · 34,0 · 33,0 | 33,3 |
| 4 | 24,6 · 24,1 · 25,0 · 26,4 | 25 |
| 5 | 21,8 · 20,6 · 20,3 · 17,8 · 19,4 | 20 |
| 6 | 16,2 · 17,7 · 16,4 · 16,6 · 16,0 · 17,2 | 16,7 |

Dentro la singola gara chi tira per primo ha un piccolo vantaggio (ori per ordine di turno, 6g: 18,7% il primo contro 14,2% l'ultimo; 2g: 50,5 / 49,5). Lo compensano: primo a scegliere nel draft sorteggiato, gara 1 iniziata dall'ultimo del primo giro di draft, gare successive iniziate da chi ha meno punti.

### 1.2 Corridori

| Corridore | Indice ori (media) | 2g | 3g | 4g | 5g | 6g | Indice punti |
|---|---|---|---|---|---|---|---|
| Ultras (`tifosa`) | 1,19 | 1,03 | 1,16 | 1,23 | 1,19 | 1,33 | 1,05 |
| Sfoglina | 1,18 | 1,41 | 1,41 | 1,16 | 1,06 | 0,87 | 0,94 |
| Collaudatore | 1,17 | 1,07 | 1,14 | 1,14 | 1,18 | 1,31 | 1,01 |
| Influencer | 1,14 | 0,83 | 0,84 | 1,16 | 1,38 | 1,49 | 1,22 |
| Poliamorosa | 1,11 | 0,94 | 0,92 | 0,96 | 1,25 | 1,50 | 1,12 |
| Runner | 1,11 | 1,10 | 1,06 | 1,13 | 1,10 | 1,14 | 0,93 |
| Matricola | 1,04 | 0,93 | 1,01 | 1,12 | 0,99 | 1,16 | 1,01 |
| Punkabbestia | 1,04 | 0,82 | 0,90 | 1,01 | 1,10 | 1,36 | 1,01 |
| Tecnico (`hacker`) | 1,02 | 0,99 | 0,95 | 1,04 | 1,09 | 1,04 | 1,04 |
| Cartomante | 1,00 | 1,06 | 1,09 | 0,99 | 0,96 | 0,91 | 0,97 |
| Startupper | 0,98 | 0,99 | 1,01 | 0,92 | 1,00 | 0,99 | 1,00 |
| Dottorando (`professoressa`) | 0,96 | 1,08 | 1,07 | 0,93 | 0,88 | 0,84 | 0,97 |
| Fighetto | 0,95 | 1,00 | 0,96 | 0,98 | 0,92 | 0,89 | 0,97 |
| Oste | 0,93 | 1,10 | 1,05 | 0,95 | 0,89 | 0,67 | 0,99 |
| Goliardo | 0,92 | 0,90 | 0,93 | 0,97 | 0,92 | 0,87 | 0,96 |
| Umarell | 0,90 | 0,97 | 0,89 | 0,99 | 0,96 | 0,68 | 0,95 |
| Tranviere | 0,89 | 1,06 | 1,00 | 0,87 | 0,84 | 0,71 | 0,90 |
| DJ | 0,88 | 0,85 | 0,95 | 0,93 | 0,72 | 0,96 | 0,91 |
| Rider | 0,88 | 0,95 | 0,89 | 0,89 | 0,79 | 0,89 | 1,04 |
| Fuorisede | 0,88 | 1,08 | 0,99 | 0,95 | 0,82 | 0,56 | 0,95 |
| Cantautore | 0,88 | 1,00 | 0,95 | 0,77 | 0,87 | 0,79 | 1,00 |
| Archistar (`restauratrice`) | 0,84 | 0,88 | 0,82 | 0,81 | 0,85 | 0,85 | 0,94 |
| Vigilessa | 0,84 | 0,88 | 0,88 | 0,92 | 0,82 | 0,71 | 1,01 |
| Zdaura | 0,79 | 0,84 | 0,82 | 0,74 | 0,86 | 0,67 | 0,93 |

**Tutti i 24 corridori nella banda 0,65–1,35** (media: 0,79–1,19). L'errore statistico è circa ±0,08 su una singola colonna (±0,16 a 6g), ±0,05 sulla media.
**Pick rate:** con i `tier` attuali i bot prendono sempre i corridori A (pick rate 100%, posizione media 0,14) e quasi mai i C (~42%): è un effetto dell'euristica dei bot, non un'informazione sui corridori. Con tutti i tier a B (prova fatta durante l'iterazione) il pick rate era 83–86% per tutti, cioè uniforme.

### 1.3 Caselle speciali: attivazioni medie per gara

| Tipo | 2g | 3g | 4g | 5g | 6g |
|---|---|---|---|---|---|
| Binari | 0,66 | 1,20 | 1,80 | 2,35 | 3,18 |
| Bus | 1,13 | 1,94 | 2,86 | 3,68 | 4,68 |
| Cantiere | 0,76 | 1,21 | 1,70 | 2,16 | 2,71 |
| Esame | 0,57 | 0,95 | 1,37 | 1,79 | 2,27 |
| Evento | 0,78 | 1,29 | 1,83 | 2,30 | 2,85 |
| Osteria | 0,41 | 0,70 | 1,01 | 1,31 | 1,69 |
| Strada Sbagliata | 0,55 | 0,94 | 1,33 | 1,74 | 2,30 |
| Reno | 0,43 | 0,74 | 1,10 | 1,41 | 1,80 |
| Fabbrica Scudati | 0,45 | 0,78 | 1,12 | 1,41 | 1,80 |
| T-Days | 0,65 | 1,05 | 1,50 | 1,93 | 2,45 |
| Due Torri | 0,42 | 0,70 | 1,02 | 1,36 | 1,75 |

In una gara a 4 giocatori scattano circa 17 caselle speciali e 1,8 Eventi: succede sempre qualcosa, ma un turno su tre resta "tira e avanza".

### 1.4 Catene

Spostamenti causati da una sola azione (tiro): 0–3 nel 94–99% dei casi, 4–6 nell'1–4%, 7–10 nello 0,03–1,4%, più di 10 nello 0,1–0,5% (solo con 4+ giocatori; per esempio Cantautore o Vigilessa che spingono indietro tutti su caselle che a loro volta spostano). Il tetto di 24 spostamenti per azione scatta raramente con 5–6 giocatori; il client dovrebbe accelerare la riproduzione dei passi oltre ~8 spostamenti.

---

## 2. Cosa è cambiato durante l'iterazione

| # | Versione | Problema misurato | Modifica |
|---|---|---|---|
| 1 | Prima bozza: 45 caselle, T-Days «se ci passi sopra ti fermi», gare 4/4/3/3/3 (2–6 giocatori) | 11,6 round per gara; sessioni 19,5 / 26,9 / 25,8 / 30,1 / 34,5 min; leader a metà vince 69% (2g); 7 corridori fuori banda (Rider 2,31, Poliamorosa 2,26, DJ 1,54; Cantautore 0,52, Vigilessa 0,52, Zdaura 0,40, Umarell 0,31); 0,1% gare bloccate | — |
| 2 | Debug delle gare bloccate | Cane del Punkabbestia **sopra** il T-Days: nessuno poteva più passare (muro), in più il Goliardo lo rimandava indietro | Regola: **il Cane non annulla mai del tutto un movimento** (se ti rimanderebbe al punto di partenza, ti lascia passare) |
| 3 | Percorso a 40 caselle; T-Days diventa **tiro extra**; nuova casella Arco del Meloncello «se ci passi sopra ti fermi»; gare **5/4/3/2/2** | Durata OK (17–24 min); ancora 0,1–0,3% di gare bloccate | — |
| 4 | Debug | Ping-pong infinito tra Arco (ti ferma), Vigilessa (multa −3) e Goliardo (il primo −1): due corridori tornavano sempre all'Arco | **Niente più caselle «fermati se ci passi sopra»**: l'Arco diventa la **Salita** (da lì ogni dado vale al massimo 4). Gare bloccate: 0 da allora. |
| 5 | Equità dei posti | Il posto 0 sceglieva sempre per primo nel draft | Primo a scegliere **sorteggiato**; gara 1 la inizia l'ultimo del primo giro di draft |
| 6 | Salita con dado max 3 | Leader a metà (2g) 67% invece di 67,3%: inutile, e gare più lunghe | Tenuto max 4 |
| 7 | Recupero per chi è indietro (2g) | Leader a metà 66–69% in 2 giocatori | Provati via `--override`: «ultimo da solo +1» → 59,6%; +1 e Bus senza limite → 57,6%; **«ultimo da solo +2» → 52,7%** e sessioni più corte. Adottato **+2** (Spinta dell'ultimo), regola d'oro di una riga. |
| 8 | Ritocchi dei corridori (sotto) | Dopo la Spinta dell'ultimo alcuni corridori di recupero (Fuorisede) erano diventati troppo forti | Vedi tabella §3 |

## 3. Storia dei poteri (prima bozza → finale)

| Corridore | Prima bozza | Finale | Perché |
|---|---|---|---|
| Umarell | Si ferma a ogni Cantiere; chi lo supera mentre è su un Cantiere −2 | I Cantieri non lo fermano; **chi lo supera col dado −2** | Fermarsi al Cantiere a 2 caselle dall'arrivo lo uccideva (0,31) |
| Rider | Quando un altro tira 6: +2 | Se **chi gli sta subito davanti** tira 4+: +3 | Scalava con i giocatori (1,00 a 2g, 4,16 a 6g); così la fonte è una sola a ogni numero di giocatori |
| Poliamorosa | Segue chi parte dalla sua casella o accanto | Segue chi parte dalla sua casella, **fermandosi una dietro** | 2,26 → 1,11 |
| Punkabbestia | Il cane blocca la sua casella | + **avanza di 1 quando il cane blocca** | Troppo passivo (0,66) |
| Goliardo | Il primo −1 | Il primo **−3** | 0,86 → 0,92 |
| Fighetto | Snobba Bolognina, Pilastro, Barca | + **Casalecchio** | 0,77 → 0,95 |
| Sfoglina | Chi le passa sopra si ferma sulla sua casella | Chi le passa sopra **−1 casella** | Era un muro (1,45) e generava blocchi |
| Oste | Chi si ferma sulla sua casella salta un turno; ignora le Osterie | Chi si ferma **entro 2 caselle** salta un turno | Scattava troppo di rado (0,71) |
| DJ | Due dadi, sceglie | Due dadi, sceglie; **col doppio muove di 1** | 1,54 → 0,88 (provato anche «−1 al movimento»: 0,46) |
| Vigilessa | Multa chi è sulla sua casella: −3 | Multa chi è sulla sua casella **o nelle 3 davanti: −4** | 0,52 → 0,84 |
| Ultras | +1 per corridore superato (max 3) | **+1 se supera almeno uno** | Troppo forte con 5–6 giocatori (1,35) |
| Archistar | Sempre al riparo + ritira sui Portici | **Solo sempre al riparo** | 1,36 con 5–6 giocatori |
| Dottorando | 1–2 valgono 3 | **Con 1 ritira e somma** | Bassa varianza = perde le corse (0,66); «proroga» con 1–2 era troppo (1,69) |
| Fuorisede | Ultimo da solo: somma 2 dadi | **Nella metà dietro: 2 dadi, usa il migliore** | Debole con 6 giocatori, poi troppo forte con la Spinta dell'ultimo (1,69) |
| Tecnico | Con 1–2 scambia col corridore subito davanti | **Con 1 scambia col primo in gara** | Lo scambio corto valeva poco a 5–6g (0,56) |
| Runner | +2 da Casalecchio in poi | +2 **sul Portico di San Luca** | 1,31 → 1,11 |
| Tranviere | Binari e Cantieri: +4 | **Ai Cantieri non si ferma: +1** | Il Cantiere a 2 caselle dall'arrivo con +2 = vittoria immediata (1,39); con +1 0,89 |
| Cantautore | Con 3: tutti gli altri −1 | **Con 1, 2 o 3: tutti gli altri −2** | 0,52 → 0,88 |
| Zdaura | Con 6: chi è entro 3 (avanti o dietro) va sulla sua casella | **Dopo ogni tiro: chi è davanti entro 4 torna 2 dietro di lei** | Tirare indietro chi le sta davanti e avanti chi le sta dietro non le dava vantaggio (0,40) |
| Cartomante | Indovina pari/dispari: +2 | **+1** | 1,41 → 1,00 |
| Collaudatore, Matricola, Startupper, Influencer | — | invariati | Già in banda |

## 4. Punti deboli e cose da tenere d'occhio

- **Corridori "da tavolo grande" e "da duello".** Influencer, Poliamorosa e Punkabbestia reagiscono agli altri: valgono ~0,85 in 2–3 giocatori e ~1,4–1,5 in 6. Sfoglina è il contrario (1,41 in 2–3, 0,87 in 6); Fuorisede, Oste, Umarell, Zdaura e Vigilessa calano a 0,56–0,71 in 6 giocatori. La media è in banda, ma un giocatore esperto in partite da 6 farà bene a prendere gli "interattivi". Se serve, la prima leva è il numero di passi dei poteri (`params` in `racers.json`), non nuove regole.
- **5–6 giocatori fanno solo 2 gare.** Inevitabile con 12 s per turno: un round dura 72 s e una gara ~8 round; 3 gare porterebbero la sessione a ~30 min. Se in pratica i turni dei bot risultano molto più veloci di 12 s, si può alzare `racesByPlayers` a 3 per 5 giocatori (stima 25–26 min con i 12 s).
- **La Spinta dell'ultimo (+2) è un elastico forte.** Il leader a metà vince solo il 31–52%: ottimo per il "leader inseguito", ma chi ama il controllo può trovarla aleatoria. È un solo numero (`lastBonus`): 1 dà 57–60% in 2 giocatori.
- **Leader a metà in 2 giocatori: 52%** (soglia 60%): margine buono, ma è il numero più sensibile a ogni modifica del percorso.
- **Ordine di turno nella gara:** il primo a tirare vince un po' di più (6g: 18,7% contro 14,2%). Compensato nella sessione dalla rotazione (meno punti → inizia), non nella singola gara.
- **Caselle speciali ~40%** (18 su 38 interne), un po' più di "un terzo": scelta voluta per far succedere qualcosa in quasi ogni turno con 2 giocatori. In 2 giocatori un turno su tre circa è "tiro e avanzo".
- **I bot** non scelgono quale corridore far correre in base al momento (lo fanno a caso): giocatori umani bravi otterranno un po' più dei bot, in modo uguale per tutti i posti.
- **Tempo per turno**: la stima usa 12 s per tiro; turni con catene lunghe (rari) durano di più se il client non accelera.
