# BolognaPunk 2027 — Regolamento v3 «La Corsa»

> Gioco online da 2 a 6 persone (anche da soli contro i bot). Una **sessione** dura 15–25 minuti ed è fatta di **2–5 gare brevi**.
> Bologna, 2027: portici al neon, cantieri del tram eterni e una corsa matta dalla **Stazione** al **Santuario di San Luca**.
> È un gioco dell'oca: tiri un dado, la tua pedina avanza, le caselle speciali e i **poteri dei corridori** fanno succedere cose.

Fonte di verità numerica: `games/bolognapunk/data/*.json` (`config.json → rulesVersion: 3`, `game: "race"`).
Motore di riferimento: `games/bolognapunk/tools/engine.js`; simulatore: `games/bolognapunk/tools/simulate.js`; numeri di bilanciamento: `BALANCE.md`.
Le regole v2 (gioco alla Catan) sono archiviate in `docs/bolognapunk/archive-v2-catan/` e `games/bolognapunk/archive-v2-catan/`.

---

## 0. Come si gioca (schermata di aiuto)

> Questo è il testo del pannello «Come si gioca». Deve stare in una schermata.

**Una corsa pazza per Bologna, dalla Stazione a San Luca.**

1. **Scegli la squadra.** A turno ognuno prende i suoi corridori. Ogni corridore ha **un potere** scritto sulla carta.
2. **Prima di ogni gara** scegli in segreto chi corre. Ogni corridore corre **una gara sola**.
3. **Al tuo turno tira il dado e avanza.** Tutto qui! Caselle speciali e poteri fanno il resto: il gioco ti racconta cosa succede.
4. **Il primo che arriva al Santuario vince la gara** (non serve il numero esatto).
   In quel momento: **oro 3 punti**, **argento 2** e **bronzo 1** ai due più avanti.
5. **Dopo l'ultima gara vince chi ha più punti.**

**Tre regole d'oro**
- **Ultimo da solo? +2 al tiro.** Nessuno resta indietro per sempre.
- **Mai due turni persi di fila:** se al turno prima eri fermo, ora ti muovi di sicuro.
- **Sotto un Portico sei al riparo:** nessuno ti può mandare indietro, scambiare o fermare.

Tocca una casella o una carta per leggere cosa fa.

---

## 1. I numeri della sessione

| Giocatori | Gare (= corridori a testa) | Pool del draft | Minuti stimati* | Round per gara* |
|---|---|---|---|---|
| 2 | 5 | 12 corridori | 17.2 | 7.8 |
| 3 | 4 | 14 corridori | 20.8 | 8.1 |
| 4 | 3 | 14 corridori | 20.9 | 8.3 |
| 5 | 2 | 12 corridori | 17.2 | 8.3 |
| 6 | 2 | 14 corridori | 20.6 | 8.3 |

\* Media di 2000 sessioni bot contro bot (`BALANCE.md`), contando 12 s per tiro, 3 s per turno saltato, 8 s per scelta di draft, 10 s per la scelta segreta del corridore.
Con 5–6 giocatori le gare sono 2: un round dura il triplo che in 2, e con 3 gare la sessione supererebbe i 25 minuti (§ BALANCE.md).

Componenti: percorso di **40 caselle** (0 = Stazione, 39 = Santuario), **16 tipi di casella**, **24 corridori**, **10 carte Evento**, **6 associazioni**, gettoni **Fermo**, **Osteria**, **Turbo**.

---

## 2. Preparazione

1. In lobby ogni giocatore sceglie un'**associazione** (colore, stemma, motto; §11), senza doppioni. I posti vuoti si riempiono di bot.
2. Il motore pesca a caso dai 24 corridori un **pool** di (giocatori × gare + 2) carte, scoperte.
3. Il motore sorteggia chi sceglie per primo nel draft (`state.firstPicker`).

## 3. Draft

- Draft **a serpentina**: si parte dal primo sorteggiato e si va in ordine di posto; nel giro successivo l'ordine si inverte (1-2-3, 3-2-1, 1-2-3…).
- A ogni scelta si prende **una** carta dal pool. Si va avanti finché ognuno ha tanti corridori quante sono le gare. Avanzano 2 carte, che non si usano.
- Le squadre sono pubbliche: tutti vedono chi ha preso chi.
- Timer: 20 s; allo scadere sceglie il bot per te.

## 4. Prima di ogni gara: la scelta segreta

- Tutti insieme e in segreto scelgono **quale dei propri corridori corre** questa gara tra quelli non ancora usati.
- Quando tutti hanno scelto, le scelte si rivelano e la gara parte. Un corridore che ha corso è **speso** (non corre più in questa sessione).
- Se ti resta un solo corridore, è scelto in automatico. Timer: 20 s, poi sceglie il bot.

---

## 5. La gara

### 5.1 Partenza e ordine di turno
- Tutti i corridori partono sulla **Stazione Centrale** (casella 0). Più corridori possono stare sulla stessa casella.
- **Chi inizia.** Gara 1: l'ultimo a scegliere nel primo giro del draft (compensa chi ha scelto per primo). Gare successive: chi ha **meno punti**; a parità, il primo in ordine di posto dopo chi aveva iniziato la gara precedente.
- Poi si gioca in ordine di posto. Un **round** è un turno per ciascun giocatore.

### 5.2 Il turno
1. **Inizio turno.** Se il tuo corridore ha il gettone **Fermo**, salti il turno (il gettone si toglie). Vedi però la regola del **Riposo** (§5.7).
2. **Tira** (pulsante «Tira il dado»: il dado 3D viene lanciato; il risultato lo decide il server). Alcuni poteri chiedono **una** scelta tra 2 opzioni (DJ, Startupper) o una dichiarazione prima di tirare (Cartomante).
3. **Avanza** del valore finale. Poi il gioco applica poteri e caselle, nell'ordine del §6, e li racconta passo per passo.

### 5.3 Valore del tiro
Il **valore finale** è il dado, modificato in quest'ordine:
1. **Salita**: se parti dall'Arco del Meloncello (casella 33) o oltre, ogni dado vale al massimo **4**.
2. Poteri che cambiano il dado (Collaudatore, DJ, Dottorando, Fuorisede, Matricola…), poi i loro bonus (Runner, Cartomante).
3. **Spinta dell'ultimo**: se sei **ultimo da solo** (tutti gli altri corridori in gara sono strettamente più avanti), **+2**.
4. **Turbo**: se hai il gettone Turbo, **+2** e lo scarti.
5. **Riposo**: se al turno prima non ti sei mosso, il valore è almeno 1.

### 5.4 Superare
Un corridore **supera** un altro quando il suo movimento **col dado** passa sopra la casella dell'altro (cioè l'altro è strettamente tra la casella di partenza e quella d'arrivo). Fermarsi sulla stessa casella non è superare. I poteri che parlano di "superare" o di "col dado" (Umarell, Influencer, Ultras, Sfoglina, Oste, Poliamorosa, Vigilessa, Zdaura, Cantautore) guardano **solo il movimento col dado** del corridore di turno, non gli spostamenti causati da poteri, caselle o eventi.

### 5.5 Classifica durante la gara
Chi è più avanti è più in alto. A pari casella è più in alto **chi ci è arrivato prima**. "Il primo in gara" e "l'ultimo" si riferiscono a questa classifica (escludendo chi ha già finito).

### 5.6 Arrivo e fine della gara
- Il Santuario (casella 39) **non richiede il numero esatto**: chi lo raggiunge o lo supera ha finito e si ferma lì. Chi ha finito non può più essere spostato.
- La gara finisce **alla fine dell'azione** in cui il primo corridore arriva (prima si completano le reazioni e le catene in corso).
- **Punti:** il primo arrivato prende **oro (3)**. Se nella stessa azione arrivano altri, prendono argento/bronzo in ordine di arrivo. I posti rimanenti si assegnano con la classifica del §5.5: **argento 2**, **bronzo 1**, gli altri 0.
- Con 2 giocatori anche il secondo prende l'argento (2 punti); con 3, il terzo prende il bronzo.

### 5.7 Regole d'oro (valgono sempre)
- **Spinta dell'ultimo:** ultimo da solo → +2 al tiro.
- **Riposo:** se nel tuo turno precedente non ti sei mosso col dado (turno saltato, osteria, valore 0), a inizio turno perdi i gettoni Fermo e Osteria e il valore del tiro è almeno 1. Quindi **nessuno salta mai due turni di fila** e ogni blocco si risolve entro 2 turni.
- **Riparo:** chi è su un **Portico** (o l'Archistar, sempre) non può essere **mandato indietro, scambiato o ricevere Fermo** da poteri di altri o da Eventi. Il riparo non blocca gli spostamenti in avanti, gli effetti delle caselle su cui ti fermi tu e i poteri che modificano il *tuo* movimento (Cane, Sfoglina).
- **Tiro extra:** al massimo **uno per turno** (T-Days).
- **Limiti:** nessuno va sotto la Stazione (0) o oltre il Santuario.

---

## 6. Ordine di risoluzione (per il server)

Tutto è automatico tranne il tiro e le scelte. Ordine esatto di un turno:

| Fase | Cosa succede |
|---|---|
| A. Inizio turno | Riposo: se `idle` (non mosso al turno prima) → toglie Fermo/Osteria, passo `free` (why `rested`). Poi, se ha Fermo → passo `skip`, turno finito senza azione, si passa al prossimo (automatico). |
| B. Prima del tiro | Poteri `beforeRoll` del corridore attivo: Cartomante (dichiarazione nell'azione), Goliardo (il primo arretra di 3). |
| C. Tiro | Il motore tira (RNG con seme). Poteri `ownRoll` che cambiano *quanti* dadi o chiedono una scelta: DJ, Fuorisede, Dottorando, Startupper. Se c'è una scelta, il motore si ferma (`race.phase = 'choice'`) finché arriva l'azione `choose`. |
| D. Valore finale | Salita → DJ doppio → Collaudatore → Matricola → Runner → Cartomante → Spinta dell'ultimo → Turbo → Riposo (§5.3). |
| E. Osteria | Se ha il gettone Osteria (e non è riposato): valore < 4 → resta (turno finito, il Turbo è comunque consumato); altrimenti esce (passo `free`, why `roll`). |
| F. Tecnico | Se il dado è 1 e il primo in gara è davanti e non al riparo → scambio, salta G–I. |
| G. Movimento col dado | Sfoglina (−1 se le passi sopra), poi Fighetto (salta la zona), poi Cane (una prima). Si registra chi è stato superato. |
| H. Potere del corridore attivo | `ownMoveEnd`: Vigilessa, Ultras, Zdaura, Cantautore. |
| I. Casella | Effetto della casella dove ora si trova il corridore attivo (con catena). |
| J. Reazioni | Gli altri corridori, **in ordine di turno a partire da quello dopo il giocatore attivo**, controllano i propri poteri di reazione (Rider, Umarell, Influencer, Oste, Poliamorosa). Ciascuno reagisce al massimo una volta per tiro. |
| K. Tiro extra | Se il corridore attivo ha preso un tiro extra (T-Days) → torna a B con una nuova azione `roll` (il Goliardo non ri-colpisce). |
| L. Fine | Se qualcuno è arrivato → fine gara (§5.6). Altrimenti il corridore è `idle` se non si è mosso col dado; turno al prossimo. |

**Spostamenti annidati.** Quando un potere, un evento o una casella sposta un corridore, si applica **subito** l'effetto della casella d'arrivo (prima di continuare la lista): è una ricerca in profondità.
**Cane e Fighetto** si applicano a **ogni** spostamento; **Sfoglina** e il "superare" solo al movimento col dado. **Gli scambi** (Tecnico, Volata) non attivano caselle né Cane.
**Catene limitate:** al massimo 3 effetti di casella in catena per lo stesso spostamento e 24 spostamenti per azione; oltre, le caselle non fanno effetto (passo `chainCap`). Nelle simulazioni oltre 10 spostamenti in un'azione capitano nello 0,1–0,5% dei tiri (solo con 4+ giocatori).
**Sicurezza:** se una gara arrivasse a 40 round finirebbe con la classifica (`why: "cap"`). In 10.000 sessioni simulate non è mai successo.

---

## 7. Le caselle speciali

| Casella | Testo (IT) | Regola macchina (`effect.type`) | Dove |
|---|---|---|---|
| **Partenza** (`start`) | Si parte tutti dalla Stazione, sulla stessa casella. | Nessun effetto. Tutti partono qui. | 0 |
| **Casella** (`normal`) | Niente di speciale: goditi i portici. | Nessun effetto. | 20 caselle |
| **Arrivo** (`finish`) | Il primo che arriva vince la gara. Non serve il numero esatto. | `finish`: chi ci arriva (anche superandola) ha finito la gara; vedi §5.6. | 39 |
| **Cantiere del Tram** (`cantiere`) | Lavori in corso: resti fermo e salti il prossimo turno. | `skipNext`: il corridore riceve il gettone **Fermo** (salta il prossimo turno). | 4, 37 |
| **Binari del Tram** (`binari`) | Il tram passa davvero! Scivoli avanti fino alla fermata indicata dalla freccia. | `slideTo` {field:"to"}: il corridore va alla casella indicata dal campo `to` della casella (freccia sul tabellone) e ne applica l'effetto. | 2→6, 25→28 |
| **Portico** (`portico`) | Al riparo: qui nessun potere o Evento ti può mandare indietro, scambiare o fermare. | `shelter`: nessun effetto all'arrivo; chi ci sta è **al Riparo** (§5.7). | 20, 35 |
| **Osteria** (`osteria`) | Ti siedi a mangiare: per ripartire ti serve un 4 o più, o che arrivi qualcuno. | `stuck` {exitMin:4}: il corridore riceve il gettone **Osteria**; chi aveva già quel gettone sulla stessa casella lo perde (è libero). Al suo turno: valore finale ≥ 4 → esce e muove; altrimenti resta. | 23 |
| **Due Torri** (`torre`) | Sali in cima e vedi la scorciatoia: avanti di 3. | `move` {steps:3}: avanti di 3 e applica la nuova casella. | 17 |
| **Il Reno** (`reno`) | Ti butti nel fiume e la corrente ti porta: avanti di 2. | `move` {steps:2}: avanti di 2 e applica la nuova casella. | 29 |
| **Fabbrica Scudati** (`scudati`) | Collaudi una moto: il tuo prossimo tiro vale +2 (gettone Turbo). | `turbo` {bonus:2}: gettone **Turbo** (non si accumula): +2 al prossimo tiro del corridore, poi si scarta. | 24 |
| **Evento** (`evento`) | Il pubblico impazzisce: si gira una carta Evento e vale subito. | `event`: si gira la prima carta del mazzo Eventi (§10) e si applica subito; chi l'ha girata è il "pescatore". | 27, 30 |
| **Esame** (`esame`) | Esame a sorpresa: tira un dado, con 4+ avanti di 2, sennò indietro di 2. | `exam` {min:4, pass:2, fail:2}: il motore tira un dado per l'esame: 4+ avanti di 2, altrimenti indietro di 2; poi applica la nuova casella. | 12 |
| **T-Days** (`tdays`) | Strada pedonale, niente traffico: tira ancora (max un tiro extra per turno). | `extraRoll`: se è il corridore di turno e nel turno non ha ancora avuto un tiro extra, tira ancora (nuova azione `roll`). Su chi ci arriva nel turno di un altro: niente. | 14 |
| **Arco del Meloncello** (`arco`) | Inizia la salita: da qui al Santuario ogni dado vale al massimo 4. | `climb` {maxFace:4}: nessun effetto all'arrivo. Per ogni tiro che parte da questa casella o oltre, ogni dado vale al massimo 4 (prima dei poteri e dei bonus). | 33 |
| **Fermata del Bus** (`bus`) | Salti sul bus al volo: raggiungi il corridore davanti a te (max 6 caselle). | `catchUp` {max:6}: va sulla casella del corridore più vicino davanti (al massimo 6 caselle avanti); se nessuno è davanti, niente. | 10, 32 |
| **Strada Sbagliata** (`perso`) | Ti perdi tra i padiglioni: torna indietro di 3. | `move` {steps:-3}: indietro di 3 e applica la nuova casella. | 8 |

Caselle speciali: **18 su 38** caselle interne (circa il 40%).

---

## 8. Il percorso: dalla Stazione a San Luca

Un unico sentiero che attraversa le 16 zone in un ordine "geografico-ish": nord (Stazione, Bolognina, Tecnopolo, Fiera, Pilastro), centro (Università, Via Indipendenza, Due Torri, Quadrilatero, Piazza Maggiore, Pratello), ovest (Borgo Panigale, la Barca, Casalecchio) e poi su per i Colli fino al Portico di San Luca.

| Zona | Caselle | Cosa c'è |
|---|---|---|
| **Stazione Centrale** | 0–2 | 0 Stazione Centrale (Partenza); 1 ·; 2 Fermata Stazione (Binari del Tram) → 6 |
| **Bolognina** | 3–5 | 3 ·; 4 Cantiere della Bolognina (Cantiere del Tram); 5 · |
| **Tecnopolo** | 6–7 | 6 Fermata Tecnopolo; 7 Supercalcolatore |
| **Fiera** | 8–9 | 8 Padiglioni della Fiera (Strada Sbagliata); 9 · |
| **Pilastro** | 10–11 | 10 Capolinea del Pilastro (Fermata del Bus); 11 · |
| **Zona Universitaria** | 12–13 | 12 Aula Magna (Esame); 13 Piazza Verdi |
| **Via Indipendenza** | 14–15 | 14 T-Days in Via Indipendenza (T-Days); 15 · |
| **Due Torri** | 16–17 | 16 ·; 17 Torre degli Asinelli (Due Torri) |
| **Quadrilatero** | 18–19 | 18 Banchi del Quadrilatero; 19 · |
| **Piazza Maggiore** | 20–21 | 20 Portico del Pavaglione (Portico); 21 Crescentone |
| **Via del Pratello** | 22–23 | 22 ·; 23 Osteria del Pratello (Osteria) |
| **Borgo Panigale** | 24–25 | 24 Fabbrica Scudati (Fabbrica Scudati); 25 Capolinea del Tram (Binari del Tram) → 28 |
| **La Barca** | 26–27 | 26 Il Treno della Barca; 27 Stadio (Evento) |
| **Casalecchio di Reno** | 28–30 | 28 Fermata Casalecchio; 29 Il Reno (Il Reno); 30 UniPollo Arena (Evento) |
| **Colli Bolognesi** | 31–32 | 31 ·; 32 Navetta dei Colli (Fermata del Bus) |
| **Portico di San Luca** | 33–39 | 33 Arco del Meloncello (Arco del Meloncello); 34 ·; 35 Portico di San Luca (Portico); 36 ·; 37 Restauro degli Archi (Cantiere del Tram); 38 Gli Ultimi Gradini; 39 Santuario di San Luca (Arrivo) |

I due **Binari** hanno una freccia: 2 → 6 (Stazione → Tecnopolo) e 25 → 28 (Capolinea del Tram → Casalecchio). Il campo `to` in `track.json` è pensato perché il tabellone 3D disegni la linea del tram.

---

## 9. I corridori (24)

Ogni corridore ha **un** potere. Il testo della carta (≤ 90 caratteri) è quello che vede il giocatore; la regola macchina è quella che implementa il motore. Trigger ed effetti sono nel vocabolario chiuso del §13.

| Corridore | Battuta | Potere (testo della carta) | Regola macchina |
|---|---|---|---|
| **L'Umarell** (`umarell`, m) | Mani dietro la schiena, sguardo fisso sul cantiere del tram dal 2022. | I Cantieri non lo fermano: li sorveglia. Chi lo supera col dado torna indietro di 2. | `passedBy` / `watchSites` {kind:"cantiere", pushBack:2}. (a) Quando arriva su un Cantiere (con qualunque movimento) non riceve il gettone Fermo. (b) Reazione: se il movimento col dado del corridore attivo è passato sopra la sua casella (posizione strettamente tra partenza e arrivo), il corridore attivo arretra di 2 (Riparo blocca) e applica la casella d'arrivo. |
| **Il Rider Contromano** (`rider`, m) | Consegna in dieci minuti, sotto i portici, contromano, col cubo in spalla. | Se chi gli sta subito davanti tira 4 o più, lo tallona: avanza di 3. | `otherRoll` / `tailAhead` {faces:[4,5,6], steps:3}. Reazione: se i dadi del corridore attivo (facce reali, prima del limite di Salita) contengono 4, 5 o 6 **e** all'inizio di quel tiro il corridore attivo era il più vicino davanti al Rider (a pari merito vale chiunque sia su quella casella), il Rider avanza di 3. |
| **La Poliamorosa** (`poliamorosa`, f) | Ha una relazione in ogni quartiere e un calendario condiviso che il Comune le invidia. | Se qualcuno parte col dado dalla sua casella, lei lo segue fermandosi una dietro. | `otherDeparts` / `follow` {range:0, behind:1}. Reazione: se il movimento col dado del corridore attivo è partito dalla sua casella ed è finito in E, con E−1 > sua posizione, lei va in E−1. |
| **Il Punkabbestia col Cane** (`punkabbestia`, m) | Il cane ha più follower di lui. Ed è anche più educato. | Il cane fa la guardia: chi finirebbe sulla sua casella si ferma prima, e lui avanza di 1. | `passive` / `dogGuard` {gain:1}. Qualunque movimento di un altro corridore che finirebbe sulla sua casella (tranne Partenza e Arrivo) finisce una casella prima (una dopo se si muove all'indietro), salvo che così tornerebbe alla casella di partenza: in quel caso il cane lo lascia passare. Ogni volta che il cane ferma qualcuno, il Punkabbestia avanza subito di 1 (con effetto casella). |
| **Il Goliardo** (`goliardo`, m) | Feluca, mantello e una canzone per ogni occasione, soprattutto per quelle sbagliate. | Fa tirare il dado al primo in gara, che per offrire da bere arretra di 3. | `beforeRoll` / `leaderPays` {back:3}. Prima del primo tiro del suo turno, il primo in classifica (se non è lui) arretra di 3 (Riparo blocca) e applica la casella. Il passo `roll` del Goliardo ha come `p` il giocatore del primo in classifica (è lui che "tira"). |
| **Il Fighetto dei Colli** (`fighetto`, m) | Maglioncino sulle spalle anche ad agosto. Per lui Bologna finisce ai viali. | Snobba Bolognina, Pilastro, Barca e Casalecchio: se ci finisce andando avanti, va oltre. | `passive` / `avoidZones` {zones:[bolognina, pilastro, barca, casalecchio]}. Ogni suo movimento **in avanti** che finirebbe in una di quelle zone finisce invece sulla prima casella dopo la zona (prima del controllo del Cane). All'indietro ci finisce normalmente. |
| **Il Collaudatore** (`collaudatore`, m) | Per lui la tangenziale è un rettilineo e le rotonde sono curve paraboliche. | Con 5 o 6 avanza di 2 in più; con 1 va lungo in curva e resta fermo. | `ownRoll` / `rollTable` {1→0, 5→7, 6→8}. Sostituisce il valore del dado (dopo il limite di Salita, prima degli altri bonus). |
| **La Sfoglina** (`sfoglina`, f) | Tira la sfoglia così sottile che ci leggi il giornale attraverso. | Chi le passa sopra col dado resta un po' incollato alla sfoglia: 1 casella in meno. | `passive` / `stickyPass` {lose:1}. Se il movimento col dado di un altro corridore passerebbe sopra la sua casella, l'arrivo si riduce di 1, ma mai dietro la casella della Sfoglina. |
| **L'Oste** (`oste`, m) | Il menù è a voce, il conto pure, e cambia ogni volta. | Chi col dado si ferma a 2 caselle o meno da lui salta un turno a bere. | `landedOn` / `hostDrink` {range:2}. Reazione: se il movimento col dado del corridore attivo è finito a distanza ≤ 2 dalla casella dell'Oste (avanti o dietro), il corridore è ancora lì e non ha già il gettone Fermo, riceve il gettone Fermo (Riparo blocca). |
| **Il DJ da Centro Sociale** (`dj`, m) | Suona solo vinili, solo dopo le due, solo per chi capisce. | Tira due dadi e sceglie quale usare; se escono uguali il disco si incanta: muove di 1. | `ownRoll` / `chooseDie` {dice:2, doubleMoves:1}. Si tirano 2 dadi. Se diversi: scelta (opzione 0 = dado più alto, opzione 1 = più basso); il dado scelto è il tiro. Se uguali: il valore base è 1 (gli altri bonus si aggiungono). |
| **La Vigilessa del Tram** (`vigilessa`, f) | Dirige il traffico intorno al cantiere con fischietto e rassegnazione zen. | Dopo il suo tiro multa chi è sulla sua casella o nelle 3 davanti: indietro di 4. | `ownMoveEnd` / `fine` {back:4, ahead:3}. Dopo il suo movimento col dado, ogni altro corridore con posizione tra la sua e la sua+3 (incluse) arretra di 4, in ordine di turno (Riparo blocca). |
| **L'Ultras di Basket City** (`tifosa`, f) | Ha perso la voce a un derby del 2024 e non l'ha più cercata. | Coro di sorpasso: se col dado supera almeno un corridore, avanza di 1 in più. | `ownMoveEnd` / `bonusPerPassed` {per:1, max:1}. Dopo il suo movimento col dado, se ha superato almeno un corridore avanza di 1; poi si applica la casella dove si trova. |
| **L'Archistar dei Portici** (`restauratrice`, f) | Ha un progetto per mettere un portico anche sopra la tangenziale. | Si porta dietro un portico tutto suo: è sempre al riparo, come sotto un Portico. | `passive` / `alwaysSheltered`. Conta sempre come al Riparo (come su un Portico). Gli effetti delle caselle su cui si ferma valgono normalmente. |
| **Il Dottorando Eterno** (`professoressa`, m) | Al nono anno di dottorato. La tesi è «quasi pronta» dal 2019. | Se tira 1 chiede una proroga: tira di nuovo e somma i due dadi. | `ownRoll` / `rerollAdd` {faces:[1]}. Se il dado mostra 1, si tira un secondo dado e si sommano. |
| **Il Fuorisede in Sessione** (`fuorisede`, m) | Tre esami a giugno e un aperitivo stasera: indovina chi vince. | Se è nella metà dietro, arriva il pacco da casa: tira due dadi e usa il migliore. | `ownRoll` / `packageWhenBehind` {dice:2, mode:"best"}. Se all'inizio del tiro è nella metà dietro della classifica (posizione in classifica > metà arrotondata per eccesso dei corridori in gara), tira 2 dadi e usa il più alto. |
| **Il Tecnico del Tecnopolo** (`hacker`, m) | Ha riparato il supercalcolatore: era staccata la spina. | Se tira 1 hackera la classifica: si scambia di posto col primo in gara. | `ownRoll` / `swapLeader` {faces:[1]}. Se il dado (dopo la Salita) mostra 1 e il primo in classifica è strettamente davanti e non al Riparo, si scambiano di posto invece di muovere (lo scambio non attiva caselle né Cane). Altrimenti muove normalmente. |
| **La Runner di San Luca** (`runner`, f) | Fa i 666 archi tutte le mattine. Prima del caffè. Andata e ritorno. | In salita va a nozze: sul Portico di San Luca ogni suo tiro vale +2. | `ownRoll` / `zoneBonus` {zones:[sanluca], bonus:2}. Se tira partendo dalla zona Portico di San Luca (caselle 33–39), +2 (dopo il limite di Salita, quindi può superare 4). |
| **L'Influencer dei Portici** (`influencer`, f) | Ha fatto 40 storie su un tortellino. Il tortellino ora ha un agente. | Ogni corridore che la supera col dado le lascia un like: lei avanza di 1. | `passedBy` / `likeStep` {steps:1}. Reazione: se il movimento col dado del corridore attivo è passato sopra la sua casella, avanza di 1. |
| **Il Tranviere** (`tranviere`, m) | Ha la patente del tram dal 2019. Il tram, lui, non l'ha ancora visto. | Ai Cantieri non si ferma mai: ci passa col suo tram e avanza di 1. | `ownLanding` / `kindOverride` {kinds:[cantiere], steps:1}. Quando arriva su un Cantiere (con qualunque movimento), al posto dell'effetto del Cantiere avanza di 1. |
| **La Matricola** (`matricola`, f) | Prima settimana di università: tre chat di gruppo e zero ore di sonno. | Carica a mille: il suo primo tiro della gara vale triplo. | `ownRoll` / `firstRollMult` {mult:3}. Il suo primo tiro della gara vale ×3 (dopo la Salita, prima degli altri bonus). |
| **Lo Startupper** (`startupper`, m) | Ha un'app per trovare parcheggio. Non funziona, ma ha raccolto due milioni. | Fa pivot: dopo il tiro può ritirare il dado una volta, e tiene il nuovo. | `ownRoll` / `rerollChoice`. Dopo il dado: scelta tra opzione 0 = tieni, opzione 1 = ritira (il nuovo valore è obbligatorio). |
| **Il Cantautore da Osteria** (`cantautore`, m) | Conosce tre accordi e quaranta strofe sulla nebbia di novembre. | Se tira 1, 2 o 3 attacca la canzone triste: tutti gli altri arretrano di 2. | `ownMoveEnd` / `sadSong` {faces:[1,2,3], back:2}. Se il suo dado (dopo la Salita) mostra 1, 2 o 3 e si è mosso, ogni altro corridore arretra di 2, in ordine di turno (Riparo blocca). |
| **La Zdaura** (`zdaura`, f) | Guarda la tua sfoglia per un secondo. Il secondo dice: no. | Dopo ogni tiro grida «è pronto!»: chi è davanti entro 4 caselle torna due dietro di lei. | `ownMoveEnd` / `callToTable` {faces:1–6, range:4, behind:2}. Dopo ogni suo movimento col dado, ogni altro corridore con posizione tra la sua+1 e la sua+4 va sulla casella (sua − 2), in ordine di turno (Riparo blocca), e applica quella casella. |
| **La Cartomante del Pratello** (`cartomante`, f) | Legge il futuro nei fondi dello spritz. Prevede sempre: «un altro giro». | Prima di tirare dice «pari» o «dispari»: se indovina, avanza di 1 in più. | `beforeRoll` / `callParity` {bonus:1}. L'azione `roll` porta `call: "even" \| "odd"`; se il dado singolo ha quella parità, +1. |

**Draft per i bot:** `tier` A/B/C in `racers.json` (A = indice di vittoria ≥ 1,10, C ≤ 0,88 nelle simulazioni). È solo un suggerimento per i bot: tutti i corridori stanno nella banda 0,79–1,19.

---

## 10. Le carte Evento

Si gira una carta quando un corridore si ferma su una casella **Evento** (Stadio, UniPollo Arena). Effetto immediato, mai duraturo. Il mazzo (10 carte, una per tipo) si mescola a inizio sessione e si rimescola quando finisce. Gli effetti si applicano in ordine di turno a partire da chi ha girato la carta; il **Riparo** blocca gli effetti che mandano indietro, scambiano o fermano.

| Evento | Testo | `effect.type` |
|---|---|---|
| **Nebbia in Tangenziale** (`nebbia`) | Chi è in testa si perde nella nebbia: torna indietro di 3. | `leaderBack` {"steps":3} |
| **Sciopero dei Bus** (`sciopero`) | Niente bus? Si va in bici: chi è ultimo avanza di 4. | `lastForward` {"steps":4} |
| **Concerto in Piazza** (`concerto`) | Tutti ballano: ogni corridore avanza di 1. | `allForward` {"steps":1} |
| **Temporale d'Agosto** (`temporale`) | Chi non è sotto un Portico scappa indietro di 1. | `allBack` {"steps":1} |
| **Navetta Gratis** (`navetta`) | Chi è nella metà indietro della classifica avanza di 2. | `backHalfForward` {"steps":2} |
| **Derby!** (`derby`) | Il tifo ti spinge: chi ha girato la carta avanza di 3. | `drawerForward` {"steps":3} |
| **Il Tram È Arrivato (Forse)** (`tram`) | Chi è fermo a un Cantiere è libero e avanza di 2. | `freeSites` {"steps":2} |
| **Ritrovamento Archeologico** (`reperto`) | Chi è in testa si ferma a guardare il reperto: salta il prossimo turno. | `leaderSkip` {} |
| **Volata** (`volata`) | Il primo e il secondo in classifica si scambiano di posto. | `swapTop2` {} |
| **Ola dello Stadio** (`ola`) | Tutti tirano un dado: chi fa 5 o 6 avanza di 2. | `olaRoll` {"faces":[5,6],"steps":2} |

Dettagli: «ultimo» = tutti i corridori sulla casella più arretrata; «metà indietro» = posizioni in classifica oltre la metà arrotondata per eccesso; Volata non fa niente se i primi due sono sulla stessa casella o uno è al riparo.

---

## 11. Le associazioni (fazioni)

Ogni giocatore è un'associazione bolognese: **solo identità** (colore delle pedine, stemma, motto, e un «coro» che appare quando vince). **Nessun potere di fazione** (`perk: null`).

Perché nessun potere: (1) le regole da imparare sono già i poteri dei corridori: un secondo livello di poteri raddoppia la lettura e rovina l'obiettivo «capito in 30 secondi»; (2) un potere di fazione si sceglie in lobby, prima di sapere quali corridori escono nel draft: sarebbe una decisione di bilanciamento al buio e rende i posti meno equi; (3) il sapore delle fazioni passa già dai corridori (il Goliardo per i Goliardi, l'Umarell per il Comitato…) senza vincoli di draft.

| Associazione | Colore | Motto | Coro di vittoria |
|---|---|---|---|
| **I Goliardi** (`goliardi`) | `#8B1E3F` | Gaudeamus igitur… e il conto lo paga la matricola. | Gaudeamus! Offre la matricola! |
| **UCS – Unione Centri Sociali** (`ucs`) | `#D7263D` | Ogni piazza è nostra, e il martedì c'è assemblea. | Vittoria! Se ne parla in assemblea. |
| **Comitato Umarell Vigilanza Cantieri** (`umarell`) | `#C9A227` | Lì ci andava una putrella più grossa. | Visto? L'avevamo detto noi. |
| **Circolo della Collina** (`collina`) | `#1D4E89` | Scendiamo in centro solo per l'aperitivo. | Cin cin! Si festeggia in villa. |
| **Confraternita del Mattarello** (`mattarello`) | `#E9B824` | La sfoglia si tira a mano, il resto si tira avanti. | A tavola! Ha vinto la sfoglia. |
| **Collettivo Ruote Libere** (`ruote`) | `#2A9D8F` | Consegniamo tutto, tranne la speranza. | Consegnato! In anticipo, per una volta. |

---

## 12. Punteggio, fine sessione, spareggi

- Ogni gara: oro 3, argento 2, bronzo 1, gli altri 0 (§5.6).
- Dopo l'ultima gara vince chi ha **più punti**. Spareggi, nell'ordine: più **ori**; più **argenti**; **miglior piazzamento nell'ultima gara** (che non può essere a pari merito). `scores(state)` restituisce già la classifica ordinata.

---

## 13. Vocabolario chiuso (un gestore per voce)

### 13.1 Trigger dei poteri (`power.trigger`)
| Trigger | Quando scatta (§6) |
|---|---|
| `passive` | Sempre attivo: modifica movimenti/regole (Cane, Fighetto, Sfoglina, Archistar). |
| `beforeRoll` | Fase B, prima del primo tiro del turno del corridore. |
| `ownRoll` | Fase C–D, sul tiro del corridore stesso. |
| `ownMoveEnd` | Fase H, dopo il movimento col dado del corridore stesso. |
| `ownLanding` | Quando il corridore arriva su una casella di un certo tipo (qualunque movimento), al posto dell'effetto. |
| `otherRoll` | Fase J, sul tiro di un altro corridore. |
| `otherDeparts` | Fase J, quando un altro parte col dado dalla casella del corridore. |
| `passedBy` | Fase J, quando il movimento col dado di un altro passa sopra la casella del corridore. |
| `landedOn` | Fase J, quando il movimento col dado di un altro finisce vicino/sulla casella del corridore. |

### 13.2 Effetti dei corridori (`power.effect`)
`watchSites` (umarell) · `tailAhead` (rider) · `follow` (poliamorosa) · `dogGuard` (punkabbestia) · `leaderPays` (goliardo) · `avoidZones` (fighetto) · `rollTable` (collaudatore) · `stickyPass` (sfoglina) · `hostDrink` (oste) · `chooseDie` (dj) · `fine` (vigilessa) · `bonusPerPassed` (tifosa) · `alwaysSheltered` (restauratrice) · `rerollAdd` (professoressa) · `packageWhenBehind` (fuorisede) · `swapLeader` (hacker) · `zoneBonus` (runner) · `likeStep` (influencer) · `kindOverride` (tranviere) · `firstRollMult` (matricola) · `rerollChoice` (startupper) · `sadSong` (cantautore) · `callToTable` (zdaura) · `callParity` (cartomante)

### 13.3 Effetti delle caselle (`spaces.json → effect.type`)
`none` · `finish` · `skipNext` · `slideTo` · `shelter` · `stuck` · `move` · `turbo` · `event` · `exam` · `extraRoll` · `climb` · `catchUp`

### 13.4 Effetti degli eventi (`events.json → effect.type`)
`leaderBack` · `lastForward` · `allForward` · `allBack` · `backHalfForward` · `drawerForward` · `freeSites` · `leaderSkip` · `swapTop2` · `olaRoll`

### 13.5 Gettoni visibili sul corridore
`skip` (**Fermo**: salta il prossimo turno), `stuck` (**Osteria**), `turbo` (**Turbo**), `idle` (non si è mosso l'ultimo turno → la prossima volta è **Riposato**). Sono campi di `state.race.racers[id]`.

---


## 14. Il motore (`games/bolognapunk/tools/engine.js`)

CommonJS, nessuna dipendenza, deterministico: tutta la casualità viene dallo RNG con seme dentro lo stato (`state.rng`, mulberry32). Il client **non** manda mai il valore del dado.

### 14.1 API

| Funzione | Cosa fa |
|---|---|
| `createGame(config, seed)` | `config = { numPlayers, factions?, teams?, overrides? }`. `factions`: id per posto (default i primi n di `config.factionsDefault`, niente doppioni). `teams`: squadre preimpostate `[[racerId…], …]` (salta il draft; ognuna lunga quanto le gare). `overrides`: modifiche a `config.json` (per simulazioni/test). Restituisce lo stato in fase `draft` (o `choose` con `teams`). |
| `legalActions(state, p)` | Azioni legali del giocatore `p` (lista vuota se non deve agire). L'interfaccia è guidata da questa lista. |
| `applyAction(state, action)` | Nuovo stato (l'originale non cambia). Lancia `Error('Azione illegale: …')` se l'azione non è legale. Aggiunge i passi al log. |
| `applyActionInPlace(state, action)` | Come sopra ma modifica lo stato (veloce, per simulatori/bot). |
| `waitingFor(state)` | Giocatori da cui il motore aspetta un'azione: in `draft` e `race` uno solo, in `choose` tutti quelli che non hanno ancora scelto. |
| `isOver(state)` / `scores(state)` | Fine sessione; classifica `[{p, faction, points, golds, silvers, bronzes, lastPlace, rank}]` già con gli spareggi. |
| `botMove(state, p)` | Azione del bot (draft per `tier` + caso, scelta del corridore a caso, scelte DJ/Startupper con una valutazione della casella d'arrivo, pari/dispari a caso). Non consuma lo RNG di gioco. |
| `timeoutAction(state, p)` | Azione di default allo scadere del timer: draft e scelta del corridore → `botMove`; tiro → tiro automatico (Cartomante: «pari»); scelta → opzione 0 (DJ: dado più alto; Startupper: tieni). |
| `viewFor(state, p)` | Copia per il giocatore `p`: toglie `rng`, `seed`, l'ordine del mazzo Eventi (resta `eventDeck.left`) e, in fase `choose`, la scelta segreta degli altri (`choice: null`, `chosen: true/false`). Aggiunge `you`, `waitingFor`, `legal`. |
| `ranking(state)` | Classifica della gara in corso `[{place, racer, p, pos, fin}]`. |
| `stepsSince(state, seq)` | Passi del log con `seq` maggiore di quello dato (per mandare al client solo i nuovi). |
| `previewTarget(state, racerState, value)` / `landingScore(...)` | Anteprima della casella d'arrivo (per evidenziarla nelle scelte) e valutazione euristica. |
| `getData()`, `setData(d)`, `reloadData(dir)` | Dati JSON indicizzati (per server e test). |

### 14.2 Azioni (vocabolario completo)

| Azione | Quando | Note |
|---|---|---|
| `{type:'draft', p, racer}` | fase `draft`, tocca a `p` (`draft.order[draft.idx]`) | `racer` dal `draft.pool`. |
| `{type:'pickRunner', p, racer}` | fase `choose`, `p` non ha ancora scelto | Segreta e simultanea. |
| `{type:'roll', p}` | fase `race`, `race.phase === 'roll'`, `race.active === p` | Il server tira. |
| `{type:'roll', p, call:'even'\|'odd'}` | come sopra, se il corridore è la Cartomante | Due pulsanti: «Tira: pari» / «Tira: dispari». |
| `{type:'choose', p, option}` | `race.phase === 'choice'`, `race.pending.p === p` | `option` = indice in `race.pending.options` (sempre 2). |

### 14.3 Stato utile al client

- `state.phase`: `'draft' | 'choose' | 'race' | 'over'`; `state.raceNo` (0-based), `state.numRaces`, `state.n`.
- `state.players[p]`: `{faction, team[], spent[], choice, points, golds, silvers, bronzes, places[], bot}` (`bot` lo gestisce il server).
- `state.draft`: `{pool[], pool0[], order[], idx, picks[{p, racer}]}`.
- `state.race`: `{no, order[] (giocatori in ordine di turno), round, active, phase:'roll'|'choice'|'over', pending, racers{id → {id, p, pos, arr, fin, finOrder, skip, stuck, turbo, idle, rolls}}, byPlayer{p → racerId}, finishers[]}`.
- `state.race.pending` (scelta in corso): `{p, racer, kind:'die'|'reroll', dice[], options:[{label:{it,en}, to (casella d'arrivo prevista o null), die?|keep?}]}`.
- `state.results[]`: una voce per gara finita `{race, places[{p, racer, place, points, pos}], rounds, why}`.
- `state.winner` a fine sessione.

### 14.4 Il log a passi (`state.log`)

Ogni `applyAction` aggiunge una sequenza ordinata di passi piccoli. Ogni passo ha **sempre**: `k` (tipo), `seq` (progressivo globale), `act` (numero dell'azione che l'ha generato), `text: {it, en}` (una riga pronta da mostrare) e, durante una gara, `race` e `round`. Il client li riproduce uno alla volta (animazione + riga di testo). `state.log` tiene gli ultimi `config.logMax` passi: il server manda al client `stepsSince(state, ultimoSeqInviato)`.

| `k` | Campi | Significato / animazione suggerita |
|---|---|---|
| `draftStart` | `pool[], order[]` | Inizio draft. |
| `draftPick` | `p, racer, pickNo` | Un'associazione ha preso un corridore. |
| `runnerChosen` | `p, auto` | Qualcuno ha scelto il corridore della gara (**senza** dire quale). |
| `raceStart` | `race, runners[{p, racer}], order[]` | Rivelazione dei corridori, tutti in Stazione. |
| `turn` | `p, racer, round` | Tocca a questo corridore. |
| `roll` | `p, racer, dice[], value, why, animate, final?` | Lancio. `dice` = facce reali (da mostrare sul dado 3D); `value` = valore finale (o `null` se segue una scelta); `why`: `turn` (primo lancio che porta a una scelta), `reroll`, `move` (tiro definitivo, `final: true`), `exam`, `ola`. **`animate: true` → lancia il dado 3D**; `false` → i dadi sono già stati mostrati (DJ, Startupper, Dottorando, Fuorisede). `p` è chi "tira": per il Goliardo è il giocatore del primo in classifica. |
| `choice` | `p, racer, option` | Scelta fatta (DJ/Startupper). |
| `move` | `racer, p, from, to, why, src` | Spostamento. `why`: `roll` (col dado), `power`, `space`, `event`; `src`: id del corridore / tipo di casella / id dell'evento che lo causa. |
| `swap` | `a, b, aTo, bTo, why` | Scambio di posto (`why`: `power` o `event`). |
| `power` | `racer, p, target?, space?, to?, call?` | Un potere si attiva (fumetto sulla carta del corridore). |
| `space` | `racer, p, space, kind` | Una casella speciale si attiva. |
| `event` | `racer, p, event` | Si gira una carta Evento (`racer` = chi l'ha girata). |
| `stuck` | `racer, p, why, space?, stay?` | Riceve un blocco: `why` = `cantiere` / `oste` / `event` (gettone Fermo) o `osteria` (gettone Osteria; con `stay: true` = ha tirato basso e resta). |
| `free` | `racer, p, why` | Perde un blocco: `why` = `rested` (Riposo), `roll` (esce dall'osteria col tiro), `company` (qualcuno arriva all'osteria), `moved` (spostato via dall'osteria), `event`. |
| `skip` | `racer, p, why: 'fermo'` | Salta il turno. |
| `shield` | `racer, p, space` | Al Riparo: un effetto non ha avuto effetto. |
| `token` | `racer, p, token: 'turbo', on` | Prende (`on: true`) o usa (`on: false`) il Turbo. |
| `extraRoll` | `p, racer` | Tiro extra: il motore aspetta un nuovo `roll` dallo stesso giocatore. |
| `chainCap` | `racer, space?` | Catena interrotta per sicurezza. |
| `finish` | `racer, p, place, points, byPosition` | Medaglia: `byPosition: false` = arrivato al Santuario; `true` = argento/bronzo per classifica a fine gara. |
| `raceEnd` | `race, places[{p, racer, place, points, pos}], why, standings[{p, points}]` | Fine gara (`why`: `finish`, o `cap` per sicurezza). |
| `gameEnd` | `winner, scores[]` | Fine sessione (testo con il coro dell'associazione vincitrice). |

Suggerimento per il client: con più di ~8 passi `move` in una sola azione (raro, §6) riprodurre più in fretta.

---

## 15. Timer, timeout, disconnessioni

Valori in `config.json → timers` (secondi):

| Momento | Timer | Allo scadere |
|---|---|---|
| Scelta nel draft | `draftPick` = 20 | `timeoutAction` → sceglie il bot. |
| Scelta segreta del corridore | `chooseRunner` = 20 | sceglie il bot. |
| Tiro | `roll` = 15 | tiro automatico (Cartomante: «pari»). |
| Scelta DJ/Startupper | `choice` = 12 | opzione 0 (dado più alto / tieni). |
| Tra una gara e l'altra | `betweenRaces` = 8 | schermata del podio, poi fase `choose`. |
| Ritmo dei bot | `botDelay` = 1,5 | pausa prima di ogni azione di un bot. |

- Dopo `timeoutsBeforeBot` (= 2) timeout di fila il posto passa al bot finché il giocatore non torna a giocare.
- **Disconnessione:** il posto resta del giocatore per `disconnectGrace` (= 30) s; poi lo gioca il bot (`botMove`). Al rientro il giocatore riprende il suo posto dal turno successivo.
- I turni **saltati** (gettone Fermo) non chiedono azioni: il motore li risolve da solo dentro l'azione precedente (passi `turn` + `skip`).
- Tutti i giocatori vedono il log; solo la scelta segreta del corridore è nascosta (fino a `raceStart`).

---

## 16. Casi limite e domande frequenti

- **Più corridori sulla stessa casella?** Sì, sempre (tranne il Cane). Più avanti in classifica chi è arrivato prima.
- **Supero il Santuario?** Hai finito: non serve il numero esatto.
- **Due corridori arrivano nella stessa azione** (per esempio il Rider che reagisce)? Oro al primo arrivato, argento al secondo.
- **Il Bus quando nessuno è davanti?** Niente. Se il più vicino è oltre 6 caselle, avanzi di 6. Ti fermi sulla sua casella (Cane permettendo).
- **Finisco su Binari/Bus/Torre per colpa di un altro** (spinta, evento)? La casella fa effetto lo stesso: le caselle valgono per qualunque arrivo. Fa eccezione il **T-Days**, che dà il tiro extra solo al corridore di turno.
- **Osteria:** il gettone resta finché esci con un valore finale ≥ 4, finché arriva qualcun altro sulla stessa Osteria (lui si siede, tu sei libero), finché vieni spostato via, o al turno dopo grazie al **Riposo**. Il valore conta tutti i bonus (anche la Spinta dell'ultimo).
- **Fermo + Osteria insieme?** Possibile (es. Evento sul primo che è all'osteria). Salti un turno, poi il Riposo toglie tutto.
- **Il Riparo** protegge da: arretramenti causati da altri (poteri ed Eventi), scambi, gettoni Fermo dati da altri (Oste, Ritrovamento). **Non** protegge da: effetti delle caselle su cui ti fermi tu (Cantiere, Esame, Strada Sbagliata…), Cane e Sfoglina (cambiano il *tuo* movimento), spostamenti in avanti.
- **Gli scambi** (Tecnico, Volata) non attivano caselle e non fanno scattare il Cane.
- **Il Fighetto spinto indietro** dentro Bolognina? Ci resta (snobba solo andando avanti).
- **La Salita** limita il dado (es. un 6 vale 4), non i bonus: Runner +2, Turbo +2, Spinta +2 si aggiungono. Il Rider guarda le facce reali del dado.
- **Tiro extra del T-Days** e Goliardo: il Goliardo fa arretrare il primo solo al primo tiro del turno. La Matricola triplica solo il primo tiro della gara.
- **Riposo e valore 0** (Collaudatore con 1, DJ… ): se al turno prima eri fermo, il valore minimo è 1.
- **Il cane sulla casella accanto:** se il Cane ti rimanderebbe alla casella da cui parti, ti lascia passare (finisci sulla sua casella): nessun corridore resta mai bloccato.
- **Perché non ci sono più caselle "fermati quando ci passi sopra"?** Nelle prime simulazioni (T-Days e Arco che fermavano chi passava) insieme a Cane, Goliardo e Vigilessa creavano rari cicli infiniti. Ora l'unico effetto "durante il percorso" è la Sfoglina, che toglie solo 1 casella e non può bloccare nessuno.

---

## 17. English summary

**BolognaPunk 2027 v3 "The Race"** is a light, chaotic race in the game-of-the-goose family for 2–6 players (bots fill empty seats). A session lasts 15–25 minutes and is made of short races on one 40-space track through a tongue-in-cheek cyberpunk Bologna, from the Central Station (space 0) to the San Luca Sanctuary (space 39).

- **Draft:** a random pool of (players × races + 2) racers; snake draft from a random first picker. Races per session = racers per team: 2p 5, 3p 4, 4p 3, 5p 2, 6p 2.
- **Before each race** everyone secretly picks one unused racer; a racer runs once per session.
- **Turn:** roll one die (the server rolls), move, then the engine resolves powers and spaces in a fixed order (§6). A few powers ask for one tap between 2 options (DJ, Start-upper) or a call before rolling (Fortune Teller).
- **Golden rules:** alone in last place → +2 to your roll; if you did not move on your previous turn you are *rested* (Stuck/Tavern tokens are removed and you move at least 1), so nobody ever skips two turns in a row; on a **Portico** you are *sheltered* (others' powers and Events cannot send you back, swap you or give you Stuck); at most one extra roll per turn; from the Meloncello Arch on every die counts at most 4.
- **Race end:** the first racer to reach the Sanctuary (no exact roll needed) ends the race at the end of that action: gold 3 points; silver 2 and bronze 1 go to the next racers by standings (position, then who arrived on that space first).
- **Session end:** most points wins; ties → more golds → more silvers → better place in the last race.
- **Factions** (associations) are identity only — colour, emblem, motto, victory cheer — with no perk, to keep the rules to "roll and read your card".

### 17.1 Help screen (English)

**A crazy race across Bologna, from the Station to San Luca.**

1. **Pick your team.** In turn, everyone drafts racers. Each racer has **one power** printed on the card.
2. **Before each race** secretly choose who runs. Each racer runs **one race only**.
3. **On your turn, roll the die and move.** That's it! Special spaces and powers do the rest — the game tells you what happens.
4. **First to reach the Sanctuary wins the race** (no exact roll needed). At that moment: **gold 3 points**, **silver 2** and **bronze 1** to the next two furthest ahead.
5. **After the last race, most points wins.**

**Three golden rules**
- **Alone in last place? +2 to your roll.** Nobody stays behind forever.
- **Never two lost turns in a row:** if you were stuck last turn, this time you move for sure.
- **Under a Portico you're sheltered:** nobody can send you back, swap you or stop you.

Tap a space or a card to read what it does.

### 17.2 UI strings

| Key | Italiano | English |
|---|---|---|
| btn.roll | Tira il dado | Roll the die |
| btn.rollEven / btn.rollOdd | Tira: pari / Tira: dispari | Roll: even / Roll: odd |
| btn.useDie | Usa il {n} | Use the {n} |
| btn.keep / btn.reroll | Tieni il {n} / Ritira (pivot!) | Keep the {n} / Reroll (pivot!) |
| btn.draft | Prendi | Pick |
| btn.run | Fallo correre | Send them racing |
| phase.draft | Draft: scegli i tuoi corridori | Draft: pick your racers |
| phase.choose | Chi corre questa gara? (scelta segreta) | Who runs this race? (secret pick) |
| phase.waitingChoices | In attesa delle altre scelte… | Waiting for the others to choose… |
| phase.race | Gara {k} di {n} | Race {k} of {n} |
| phase.yourTurn | Tocca a te! | Your turn! |
| phase.theirTurn | Tocca a {name} | {name}'s turn |
| phase.choice | Scegli: | Choose: |
| phase.podium | Podio della gara | Race podium |
| phase.over | Fine sessione | Session over |
| token.skip | Fermo: salta il prossimo turno | Stuck: skips next turn |
| token.stuck | All'osteria: serve un 4+ | At the tavern: needs 4+ |
| token.turbo | Turbo: +2 al prossimo tiro | Turbo: +2 next roll |
| token.rested | Riposato: stavolta si muove di sicuro | Rested: moves for sure this time |
| badge.last | Ultimo: +2 al tiro | Last place: +2 to the roll |
| badge.sheltered | Al riparo | Sheltered |
| badge.climb | Salita: dado max 4 | Climb: die max 4 |
| medal.gold / silver / bronze | Oro / Argento / Bronzo | Gold / Silver / Bronze |
| score.points | {n} punti | {n} points |
| score.tiebreak | Spareggio: ori, poi argenti, poi ultima gara | Tie-break: golds, then silvers, then last race |
| timer.auto | Tiro automatico tra {s} s | Auto-roll in {s} s |
| bot.takeover | {name} è giocato dal bot | {name} is played by a bot |

All card, space, event and faction texts exist in English in the JSON files (`name.en`, `text.en`, `flavour.en`, `motto.en`, `cheer.en`); every log step carries `text.en`.

### 17.3 Racers (English)

| Racer | Flavour | Power (card text) | In short |
|---|---|---|---|
| **The Umarell** (`umarell`) | Hands behind his back, eyes on the tram works since 2022. | Building Sites never stop him: he supervises. Whoever rolls past him goes back 2. | Building Sites never give him Stuck. If the active racer's roll passes over his space, that racer goes back 2. |
| **The Wrong-Way Rider** (`rider`) | Delivers in ten minutes, under the porticoes, the wrong way, cube on his back. | If the racer just ahead of him rolls 4 or more, he tails them: moves 3 forward. | If the racer that was nearest ahead of him at the start of the roll shows a 4, 5 or 6 (real face), he moves 3. |
| **The Polyamorous One** (`poliamorosa`) | Has a relationship in every district and a shared calendar the City Council envies. | If someone rolls and leaves from her space, she follows, stopping one space behind. | If the active racer's roll starts on her space and ends at E, she moves to E−1 (if that is ahead of her). |
| **The Punk with the Dog** (`punkabbestia`) | The dog has more followers than he does. And better manners. | The dog keeps guard: whoever would stop on his space stops short, and he moves 1. | Nobody else can end a move on his space (except Start/Finish): they stop one short, unless that would cancel their move. Each block moves him +1. |
| **The Goliard** (`goliardo`) | Feluca, cape and a song for every occasion, especially the wrong ones. | Makes the race leader roll his die; the leader buys a round and steps back 3. | Before his first roll each turn, the leader (if not him, not sheltered) goes back 3. |
| **The Hills Posh Boy** (`fighetto`) | Sweater over his shoulders even in August. For him, Bologna ends at the ring boulevards. | Snubs Bolognina, Pilastro, Barca and Casalecchio: if he'd stop there moving forward, he skips past. | A forward move ending in Bolognina, Pilastro, Barca or Casalecchio ends on the first space after that district instead. |
| **The Test Rider** (`collaudatore`) | To him the ring road is a straight and every roundabout is a banked curve. | On a 5 or 6 he moves 2 extra; on a 1 he runs wide and stays put. | Die 1 → 0, 5 → 7, 6 → 8. |
| **The Pasta Maker** (`sfoglina`) | Rolls pasta so thin you can read the paper through it. | Anyone whose roll passes over her gets a bit stuck in the pasta: 1 space less. | A roll passing over her loses 1 space, never ending behind her. |
| **The Innkeeper** (`oste`) | The menu is spoken, so is the bill, and it changes every time. | Whoever ends a roll 2 spaces or less from him skips a turn drinking. | A roll ending within 2 spaces of him gives that racer Stuck (skip next turn). |
| **The Social-Centre DJ** (`dj`) | Plays only vinyl, only after 2 a.m., only for those who get it. | Rolls two dice and picks one; on a double the record skips and he moves just 1. | Rolls 2 dice and chooses; on a double the base value is 1. |
| **The Tram Traffic Warden** (`vigilessa`) | Directs traffic around the works with a whistle and zen resignation. | After her roll she fines anyone on her space or the 3 ahead: back 4. | After her roll, everyone on her space or the 3 ahead goes back 4. |
| **The Basket City Ultra** (`tifosa`) | Lost her voice at a 2024 derby and never went looking for it. | Overtaking chant: if her roll passes at least one racer, she moves 1 extra. | If her roll passes at least one racer, +1. |
| **The Portico Starchitect** (`restauratrice`) | Has a plan to put a portico over the ring road too. | Carries a portico of her own: she is always sheltered, as if under a Portico. | Always sheltered, as if on a Portico. |
| **The Eternal PhD Student** (`professoressa`) | Ninth year of his PhD. The thesis has been 'nearly done' since 2019. | On a 1 he asks for an extension: rolls again and adds both dice. | On a 1, rolls a second die and adds it. |
| **The Out-of-Town Student** (`fuorisede`) | Three exams in June and an aperitivo tonight: guess which one wins. | In the back half of the standings a care package arrives: rolls two dice, uses the best. | In the back half of the standings, rolls 2 dice and uses the higher. |
| **The Tecnopolo Technician** (`hacker`) | Fixed the supercomputer: it was unplugged. | On a 1 he hacks the standings: swaps places with the race leader. | On a 1, swaps places with the leader (if ahead and not sheltered) instead of moving. |
| **The San Luca Runner** (`runner`) | Runs the 666 arches every morning. Before coffee. Up and back down. | Loves a climb: on the San Luca Portico every roll she makes gets +2. | +2 to every roll started in the San Luca district. |
| **The Portico Influencer** (`influencer`) | Posted 40 stories about one tortellino. The tortellino now has an agent. | Every racer who passes her with a roll leaves a like: she moves 1 forward. | Each roll that passes over her moves her +1. |
| **The Tram Driver** (`tranviere`) | Has had a tram licence since 2019. He has yet to see the tram. | Building Sites never stop him: he drives his tram through and moves 1 forward. | Landing on a Building Site moves him +1 instead of its effect. |
| **The Fresher** (`matricola`) | First week of uni: three group chats and zero hours of sleep. | Full of beans: her first roll of the race counts triple. | Her first roll of the race ×3. |
| **The Start-upper** (`startupper`) | Built an app to find parking. It doesn't work, but it raised two million. | Pivots: after rolling he may reroll once, and must keep the new result. | May reroll once and must keep the new value. |
| **The Tavern Songwriter** (`cantautore`) | Knows three chords and forty verses about November fog. | On a 1, 2 or 3 he starts the sad song: everyone else steps back 2. | On a 1–3, everyone else goes back 2. |
| **The Zdaura** (`zdaura`) | Looks at your pasta for one second. The second says: no. | After each roll she shouts 'lunch is ready!': anyone up to 4 ahead comes back to 2 behind her. | After each roll, everyone up to 4 spaces ahead of her is moved to 2 spaces behind her. |
| **The Pratello Fortune Teller** (`cartomante`) | Reads the future in spritz dregs. Always predicts: 'one more round'. | Before rolling she calls 'even' or 'odd': if she's right, she moves 1 extra. | Calls even/odd with the roll; if right, +1. |

### 17.4 Spaces (English)

| Space | Text |
|---|---|
| **Start** (`start`) | Everyone starts together at the Station. |
| **Space** (`normal`) | Nothing special: enjoy the porticoes. |
| **Finish** (`finish`) | First to arrive wins the race. No exact roll needed. |
| **Tram Building Site** (`cantiere`) | Works in progress: you're stuck and skip your next turn. |
| **Tram Tracks** (`binari`) | The tram actually runs! Slide forward to the stop the arrow points to. |
| **Portico** (`portico`) | Sheltered: here no power or Event can send you back, swap you or stop you. |
| **Tavern** (`osteria`) | You sit down to eat: to leave you need a 4 or more, or someone else to arrive. |
| **Two Towers** (`torre`) | Climb to the top and spot a shortcut: forward 3. |
| **River Reno** (`reno`) | You jump in the river and the current carries you: forward 2. |
| **Scudati Factory** (`scudati`) | You test-ride a bike: your next roll gets +2 (Turbo token). |
| **Event** (`evento`) | The crowd goes wild: flip an Event card, it happens right away. |
| **Exam** (`esame`) | Pop exam: roll a die; on 4+ go forward 2, otherwise back 2. |
| **T-Days** (`tdays`) | Car-free street, no traffic: roll again (max one extra roll per turn). |
| **Meloncello Arch** (`arco`) | The climb begins: from here to the Sanctuary every die counts at most 4. |
| **Bus Stop** (`bus`) | You hop on a bus: catch up with the racer ahead of you (max 6 spaces). |
| **Wrong Turn** (`perso`) | You get lost among the halls: go back 3. |

### 17.5 Events (English)

| Event | Text |
|---|---|
| **Fog on the Ring Road** | The leader gets lost in the fog: back 3. |
| **Bus Strike** | No buses? Bike it: whoever is last moves 4 forward. |
| **Concert in the Square** | Everyone dances: every racer moves 1 forward. |
| **August Thunderstorm** | Anyone not under a Portico runs back 1. |
| **Free Shuttle** | Racers in the back half of the standings move 2 forward. |
| **Derby!** | The crowd carries you: whoever flipped this card moves 3 forward. |
| **The Tram Has Arrived (Maybe)** | Anyone stuck at a Building Site is freed and moves 2 forward. |
| **Archaeological Find** | The leader stops to stare at the find: skips their next turn. |
| **Final Sprint** | First and second place swap positions. |
| **Stadium Wave** | Everyone rolls a die: on a 5 or 6, move 2 forward. |

### 17.6 Associations (English)

| Association | Motto | Victory cheer |
|---|---|---|
| **The Goliards** | Gaudeamus igitur… and the freshman pays the bill. | Gaudeamus! The freshman's buying! |
| **UCS – Union of Social Centres** | Every square is ours, and Tuesday is assembly night. | Victory! We'll discuss it at the assembly. |
| **Umarell Building-Site Watch Committee** | That beam should have been thicker. | See? We told you so. |
| **The Hill Club** | We only come down into town for aperitivo. | Cheers! Party at the villa. |
| **Brotherhood of the Rolling Pin** | Pasta is rolled by hand; everything else, we just roll with. | To the table! The pasta wins. |
| **Free Wheels Collective** | We deliver everything except hope. | Delivered! Early, for once. |

### 17.7 Districts on the track

Central Station (0–2) → Bolognina (3–5) → Tecnopolo (6–7) → Fair District (8–9) → Pilastro (10–11) → University District (12–13) → Via Indipendenza (14–15) → Two Towers (16–17) → Quadrilatero Market (18–19) → Piazza Maggiore (20–21) → Pratello Street (22–23) → Borgo Panigale (24–25) → La Barca (26–27) → Casalecchio di Reno (28–30) → Bologna Hills (31–32) → San Luca Portico (33–39)

