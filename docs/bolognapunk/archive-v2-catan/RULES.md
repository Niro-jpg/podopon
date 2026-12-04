# BolognaPunk 2027 — Regolamento (v2)

> Gioco da tavolo online per 2–6 persone (anche in solitario contro 1–5 bot). Durata: 20–35 minuti (25–40 con 5–6 giocatori).
> Grafica pixel-art 3D isometrica. Bologna, 2027: portici al neon, Umarell con visori AR, il tram che arriva (forse)
> e una minaccia che sale dalla pianura: **la Gentrificazione**.

Fonte di verità numerica: `games/bolognapunk/data/*.json` (`config.json → rulesVersion: 2`).
Motore di riferimento: `games/bolognapunk/tools/engine.js`. Se documento e dati non coincidono, valgono i dati e il motore.

### Cosa cambia nella v2
- **Associazioni (fazioni).** Ogni giocatore guida un'associazione bolognese, scelta in lobby, senza doppioni (6 in tutto):
  ognuna ha un piccolo **potere** asimmetrico e a volte un **bonus iniziale** (§2).
- **Da 2 a 6 giocatori.** Con 5–6 giocatori: zone più capienti, massimo 5 personaggi a testa, mercato da 6, mazzi più grossi, timer più corti (§2.3).
- **Personaggi nuovi e più bolognesi**, ognuno con una battuta: la Poliamorosa, il Goliardo, il Fighetto dei Colli, il Punkabbestia col Cane,
  il Dottorando Eterno… Nuove abilità: **Cane** (`dogGuard`), **Poliamore** (`linkedPresence`), **zone vietate** (`forbiddenZones`);
  **affinità**: certi personaggi costano 1 risorsa in meno a una fazione.
- **Il Tram.** Il "ladro" ora è il **Cantiere del Tram**. I lavori avanzano ogni round; quando finiscono il **tram viene inaugurato**
  e collega in un solo passo le zone della linea (§8). Nuova Dritta *Deviazione del Tram*, nuovi eventi *Il Tram Arriva (Forse)*,
  *Ritrovamento Archeologico*, *Nuovo Lotto di Lavori*.
- **16 zone** (griglia 4×4 piena): arrivano **Pilastro**, **Borgo Panigale** (fabbrica Scudati), **Casalecchio di Reno** (il Reno e la UniPollo Arena)
  e **La Barca** (il Treno e lo Stadio). 12 zone producono con **12 gettoni**: ogni risorsa vale 7/36 (§1.1). In 2 giocatori Pilastro e
  Borgo Panigale non sono in gioco (§1.2).
- Rimossi i personaggi Ambulante, Performer e Cantautore (sostituiti da Goliardo, Poliamorosa e Fighetto). Gli altri id restano uguali.

---

## 0. Riassunto in una pagina

**Obiettivo.** Sei il primo a raggiungere il traguardo di **Punti Vittoria (PV)** durante il tuo turno:
**18 PV in 2 giocatori**, **17 PV in 3 giocatori**, **16 PV in 4 giocatori**, **15 PV in 5 giocatori**, **14 PV in 6 giocatori**.
Da un certo round il traguardo cala di 1 a ogni round (*Countdown di Capodanno*, §3.4).

**Chi sei.** Un'associazione: Goliardi, UCS – Unione Centri Sociali, Comitato Umarell, Circolo della Collina,
Confraternita del Mattarello o Collettivo Ruote Libere. Ognuna ha un potere.

**Il tabellone.** 16 zone di Bologna (14 in 2 giocatori). 12 producono una di 5 risorse quando esce il loro numero (come in Catan); Pilastro e Borgo Panigale danno PV di controllo ed effetti speciali.
**Piazza Maggiore** non produce ma difende la città. **Portico di San Luca** dà PV col Pellegrinaggio. Una **linea del tram**
attraversa la città: quando è inaugurata, ti sposti lungo la linea in un passo solo.

**Risorse.** Sfoglia, Mattoni, Chip, Vinile, Crediti.

**Il tuo turno.**
1. **Tira 2 dadi.** Ogni tuo personaggio in una zona con quel numero produce 1 risorsa (alcuni di più); chi **controlla** la zona prende +1.
   Con il **7**: chi ha più di 7 risorse ne scarta metà, sposti il **Cantiere del Tram** (blocca la zona), rubi 1 risorsa, si pesca un **Evento**.
2. **In qualsiasi ordine:** recluta personaggi dal Mercato, spostali (2 passi gratis), scambia con la banca (3:1),
   compra o gioca 1 carta **Dritta**, fai il **Pellegrinaggio** a San Luca.
3. **Passa.** A fine round la **Gentrificazione** avanza di 1 e i lavori del tram anche. A 5 di Gentrificazione arriva un'**Ondata**:
   la Difesa in Piazza Maggiore deve reggere, altrimenti chi ha difeso meno perde un personaggio.

**Punti Vittoria.** Fama dei tuoi personaggi + 1 PV per zona controllata (2 per Due Torri, Colli e La Barca) + gettoni PV + Medaglie nascoste.

**Limiti.** 6 personaggi tuoi sul tabellone (5 con 5–6 giocatori), 3 per zona di norma (4 con 5–6 giocatori; Pilastro 5, La Barca 4), 4 Dritte in mano, 1 Dritta giocata per turno.

---

## 1. Componenti

| Componente | Quantità | Dati |
|---|---|---|
| Zone | 16 (griglia 4×4) | `zones.json` |
| Gettoni numero | 12 (2,3,4,4,5,6,8,9,10,11,11,12) | `zones.json` (`numbers`) |
| Associazioni (fazioni) | 6 | `factions.json` |
| Carte Personaggio | 37 (16 tipi); +1 copia per tipo con 5–6 giocatori | `characters.json` |
| Residenti DOC | illimitati, fuori mazzo | `characters.json → starter` |
| Carte Dritta | 28 (13 tipi); +1 copia per tipo (non Medaglie) con 5–6 giocatori | `actions.json` |
| Carte Evento | 25 (22 tipi) | `events.json` |
| Cantiere del Tram (pedina blocco) | 1 | `state.blocker` |
| Segnalino Cane | 1 per Punkabbestia (segue il suo padrone) | abilità `dogGuard` |
| Tracciato Gentrificazione | 0…5 | `state.threat` |
| Tracciato Lavori del Tram | 0…traguardo | `state.tram` |
| Risorse | illimitate | — |

### 1.1 Risorse

| id | Nome | English | Prodotta da |
|---|---|---|---|
| `sfoglia` | Sfoglia | Pasta | Quadrilatero, Colli |
| `mattoni` | Mattoni | Bricks | Bolognina, Due Torri |
| `chip` | Chip | Chips | Tecnopolo, Stazione |
| `vinile` | Vinile | Vinyl | Zona Universitaria, Via del Pratello, Casalecchio di Reno |
| `crediti` | Crediti | Credits | Fiera, Via Indipendenza, La Barca |

**Stesse probabilità per tutte le risorse.** Con 12 zone che producono servono 12 gettoni: i 10 classici (2–12 senza il 7) più un
secondo **4** e un secondo **11**. Il totale delle "combinazioni di dado" è 35, cioè **7/36 per ogni risorsa**: tre risorse hanno 2 zone
con una coppia di gettoni ({6,3} = 5+2, {8,11} = 5+2, {5,4} = 4+3), le due risorse con 3 zone hanno una terna ({9,11,2} = 4+2+1,
{10,4,12} = 3+3+1). Le zone con numeri bassi (2, 11, 12) sono compensate da effetti speciali o da 2 PV di controllo.

### 1.2 Zone

Griglia isometrica **4×4 piena** (16 zone; `layout.x` da ovest a est, `layout.y` da nord a sud, `layout.h` altezza in voxel;
`landmark` = suggerimento per il modello 3D).

| id | Nome | Risorsa | Numero standard | Capienza | PV controllo | Griglia (x,y,h) | Effetto | In 2 g. |
|---|---|---|---|---|---|---|---|---|
| `borgopanigale` | **Borgo Panigale** | — | — | 3 | 1 | 0,0,1 | `motorValley`: Non produce. Chi la controlla prende 1 PV. Se hai un personaggio qui, hai 1 spostamento gratuito in più a ogni turno; un personaggio che parte da qui può arrivare in una zona a distanza 2. | no |
| `tecnopolo` | **Tecnopolo** | chip | 5 | 3 | 1 | 1,0,2 | Il supercalcolatore ronza sotto i portici al neon. | sì |
| `bolognina` | **Bolognina** | mattoni | 8 | 3 | 1 | 2,0,1 | Cantieri ovunque, gru e murales. | sì |
| `pilastro` | **Pilastro** | — | — | 5 | 1 | 3,0,2 | `community`: Non produce. Capienza 5. Si può sempre reclutare qui. Chi la controlla prende 1 PV. Quando esce un 7, ogni giocatore presente qui prende 1 risorsa (quella che ha in quantità minore). | no |
| `barca` | **La Barca** | crediti | 12 | 4 | 2 | 0,1,2 | `landmark`: Lo Stadio: chi controlla la Barca ottiene 2 PV invece di 1. Capienza 4 (il Treno è lungo). | sì |
| `pratello` | **Via del Pratello** | vinile | 11 | 3 | 1 | 1,1,1 | `sevenIncome`: Osterie e concerti: quando esce un 7, ogni giocatore presente qui prende 1 Vinile. | sì |
| `stazione` | **Stazione Centrale** | chip | 4 | 3 | 1 | 2,1,1 | `transit`: Arrivo: puoi sempre reclutare qui. Un personaggio che parte dalla Stazione puo' muoversi in qualsiasi zona. | sì |
| `fiera` | **Fiera** | crediti | 4 | 3 | 1 | 3,1,1 | `tradeHub`: Se hai almeno un personaggio qui, scambi con la banca 2:1 qualsiasi risorsa. | sì |
| `casalecchio` | **Casalecchio di Reno** | vinile | 2 | 3 | 1 | 0,2,1 | `river`: La corrente del Reno: un personaggio che parte da Casalecchio può scendere a La Barca o a Borgo Panigale senza consumare spostamenti. | sì |
| `piazza` | **Piazza Maggiore** | — | — | 8 | 0 | 1,2,1 | `assembly`: Non produce. Puoi sempre reclutare qui. La Difesa dei personaggi qui protegge Bologna dalla Gentrificazione. | sì |
| `indipendenza` | **Via Indipendenza** | crediti | 10 | 3 | 1 | 2,2,1 | Lo struscio sotto i portici olografici. | sì |
| `universita` | **Zona Universitaria** | vinile | 9 | 3 | 1 | 3,2,1 | Aule, collettivi e serate in via Zamboni. | sì |
| `sanluca` | **Portico di San Luca** | — | — | 3 | 0 | 0,3,3 | `pilgrimage`: Non produce. Se hai un personaggio qui puoi fare il Pellegrinaggio: paga il costo e prendi 1 PV. | sì |
| `colli` | **Colli Bolognesi** | sfoglia | 3 | 3 | 2 | 1,3,2 | `landmark`: Panorama: chi controlla i Colli ottiene 2 PV invece di 1. | sì |
| `quadrilatero` | **Quadrilatero** | sfoglia | 6 | 3 | 1 | 2,3,1 | Il mercato storico: banchi di sfoglia sotto le insegne al neon. | sì |
| `duetorri` | **Due Torri** | mattoni | 11 | 3 | 2 | 3,3,4 | `landmark`: Monumento: chi controlla le Due Torri ottiene 2 PV invece di 1. | sì |

Con 5–6 giocatori la capienza di ogni zona sale di 1 (Piazza +2 con 5, +4 con 6): è `capacity(state, zona)` nel motore.

**Mappa e adiacenze** (simmetriche; ortogonali sulla griglia più le diagonali Piazza–Quadrilatero e Indipendenza–Due Torri):

```
          ovest  ->  est
Borgo Panigale      |Tecnopolo           |Bolognina           |Pilastro            
La Barca            |Via del Pratello    |Stazione Centrale   |Fiera               
Casalecchio di Reno |Piazza Maggiore     |Via Indipendenza    |Zona Universitaria  
Portico di San Luca |Colli Bolognesi     |Quadrilatero        |Due Torri           

borgopanigale: tecnopolo, barca
tecnopolo    : borgopanigale, bolognina, pratello
bolognina    : tecnopolo, pilastro, stazione
pilastro     : bolognina, fiera
barca        : borgopanigale, pratello, casalecchio
pratello     : tecnopolo, barca, stazione, piazza
stazione     : bolognina, pratello, fiera, indipendenza
fiera        : pilastro, stazione, universita
casalecchio  : barca, piazza, sanluca
piazza       : pratello, casalecchio, indipendenza, colli, quadrilatero
indipendenza : stazione, piazza, universita, quadrilatero, duetorri
universita   : fiera, indipendenza, duetorri
sanluca      : casalecchio, colli
colli        : piazza, sanluca, quadrilatero
quadrilatero : indipendenza, colli, duetorri, piazza
duetorri     : universita, quadrilatero, indipendenza
```

**Zone attive per numero di giocatori** (`config.inactiveZones`, `state.activeZones`). In **2 giocatori** il Pilastro e Borgo Panigale
non sono in gioco (sul tabellone 3D vanno mostrati spenti/nebbiosi): con al massimo 12 personaggi su 16 zone le due zone
"di periferia" sarebbero quasi sempre PV di controllo senza contesa: toglierle tiene la partita a 2 più raccolta. Non producono, quindi le probabilità delle risorse non cambiano. Da 3 giocatori in su
sono attive tutte le 16 zone. Nelle zone non attive non si può reclutare, spostarsi, scambiare né mettere il Cantiere; il tram le salta.

**Linea del tram** (`config.tram.line`, ispirata alla linea rossa): Borgo Panigale – La Barca – Via del Pratello – Piazza Maggiore –
Via Indipendenza – Stazione – Fiera – Pilastro.

**Tabellone variabile** (`config.board = "random"`, predefinito): i gruppi di gettoni si mescolano tra le risorse con lo stesso numero di zone
(le tre coppie tra Sfoglia, Mattoni e Chip; le due terne tra Vinile e Crediti) e, dentro il gruppo, tra le zone. Ogni risorsa resta a 7/36.
Numeri effettivi: `state.numbers`.

### 1.2.1 Le zone nuove della v2
- **Pilastro** — il grande quartiere popolare con il lunghissimo palazzo curvo (il "Virgolone"), il mercato rionale, gli orti e i murales.
  Effetto `community`: capienza 5, si può sempre reclutare qui, 1 PV a chi lo controlla, e a ogni 7 chi è presente prende 1 risorsa
  (quella che ha meno). Evento *Festa di Quartiere al Pilastro*.
- **Borgo Panigale** — la periferia industriale a ovest, con la fabbrica di superbike rosse **Scudati** (nome di fantasia).
  Effetto `motorValley`: 1 PV a chi la controlla; se hai un personaggio qui hai +1 spostamento gratuito a turno; chi parte da qui arriva
  a distanza 2. Personaggio *Il Collaudatore*, Dritta *Messa a Punto del Motore*, evento *Motor Valley in Festa*.
- **Casalecchio di Reno** — il fiume Reno con la Chiusa e il lido, e la **UniPollo Arena** (nome di fantasia) per concerti e basket.
  Produce Vinile. Effetto `river`: da qui si "scende la corrente" fino a La Barca o Borgo Panigale **senza consumare spostamenti**.
  Eventi *Sold-Out alla UniPollo Arena* e *Ingorgo sull'Asse Attrezzato*.
- **La Barca** — il quartiere del "Treno" (il palazzo lunghissimo) e, in questo gioco, dello **Stadio** con la torre di mattoni e i portici.
  Produce Crediti, capienza 4, il controllo vale **2 PV**. Evento *Il Derby* (squadre di fantasia: Rossoblù Felsinei contro Biancoverdi del Navile).

### 1.3 Associazioni (fazioni)

| id | Nome | Motto | Colore | Potere (`effect`) | Emblema (per l'artista) |
|---|---|---|---|---|---|
| `goliardi` | **I Goliardi** | *Gaudeamus igitur… e il conto lo paga la matricola.* | `#8B1E3F` | Goliardata: le Dritte ti costano solo 1 Vinile. Inizi con 1 Dritta in mano. (`cardCost`) | Feluca a punta con piuma gialla incrociata con un boccale schiumante, su mantello bordeaux. |
| `ucs` | **UCS – Unione Centri Sociali** | *Ogni piazza è nostra, e il martedì c'è assemblea.* | `#D7263D` | Assemblea permanente: in ogni Ondata, se hai almeno un personaggio in Piazza Maggiore, la tua Difesa è +2 (+1 in 2 giocatori). (`waveDefense`) | Pugno che stringe un disco in vinile, schizzi di vernice spray e una stella a cinque punte stilizzata come un ingranaggio. |
| `umarell` | **Comitato Umarell Vigilanza Cantieri** | *Lì ci andava una putrella più grossa.* | `#C9A227` | Supervisione: i tuoi personaggi producono normalmente anche nella zona del Cantiere del Tram. (`ignoreBlockerAll`) | Coppola e mani intrecciate dietro la schiena davanti a una transenna a strisce gialle e nere. |
| `collina` | **Circolo della Collina** | *Scendiamo in centro solo per l'aperitivo.* | `#1D4E89` | Conto di famiglia: una volta per turno scambi 2 Crediti con 1 risorsa qualsiasi della banca. (`tradeRate`) | Stemma blu navy con un colle stilizzato, una barca a vela e un maglioncino annodato sulle spalle. |
| `mattarello` | **Confraternita del Mattarello** | *La sfoglia si tira a mano, il resto si tira avanti.* | `#E9B824` | Ripieno: se il tiro di dadi del tuo turno ti fa produrre almeno una risorsa, prendi anche 1 Sfoglia. (`ownRollBonus`) | Mattarello incrociato con una forchetta sopra un tortellino dorato, su tovaglia a quadri. |
| `ruote` | **Collettivo Ruote Libere** | *Consegniamo tutto, tranne la speranza.* | `#2A9D8F` | Consegna express: la prima volta in ogni turno che sposti un personaggio (azione Sposta) in una zona che produce, dove c'è almeno un personaggio avversario (il cliente) e nessun altro tuo personaggio, prendi 1 risorsa di quella zona. (`moveIncome`) | Ruota di bicicletta attraversata da un fulmine, con uno zaino cubico al centro. |

Affinità (personaggi a −1 risorsa): **I Goliardi**: Fuorisede in Sessione, Il Goliardo; **UCS – Unione Centri Sociali**: Il Punkabbestia col Cane, Il DJ da Centro Sociale; **Comitato Umarell Vigilanza Cantieri**: L'Umarell, La Vigilessa del Tram; **Circolo della Collina**: Il Fighetto dei Colli; **Confraternita del Mattarello**: La Zdaura, L'Oste; **Collettivo Ruote Libere**: Il Rider Contromano, L'Ultras di Basket City.

### 1.4 Personaggi

Forza: controllo delle zone e Difesa in Piazza. Fama: PV finché il personaggio è sul tabellone.
Costi: Sf = Sfoglia, Ma = Mattoni, Ch = Chip, Vi = Vinile, Cr = Crediti. **Affinità**: la fazione indicata paga 1 risorsa in meno
(si abbuona come il *Bando Comunale*: prima un'unità che non puoi pagare, poi nell'ordine Sf, Ma, Ch, Vi, Cr; si somma al Bando).

| id | Nome | Battuta | Costo | Forza | Fama | Copie | Affinità | Regola (`effect`) |
|---|---|---|---|---|---|---|---|---|
| `residente` | Residente DOC | *Abita qui da sempre e te lo ricorda a ogni frase.* | — | 1 | 0 | — | — | Nessuna abilità. Ogni giocatore ne piazza 2 all'inizio. |
| `fuorisede` | **Fuorisede in Sessione** | *Tre esami a giugno e un aperitivo stasera: indovina chi vince.* | Sf Cr | 1 | 0 | 4 | I Goliardi | Quando produce Vinile, ne produce 1 in più. (`prodBonus`) |
| `umarell` | **L'Umarell** | *Mani dietro la schiena, sguardo fisso sul cantiere del tram dal 2022.* | Sf Ma | 1 | 1 | 3 | Comitato Umarell Vigilanza Cantieri | Produce anche se nella sua zona c'è il Cantiere del Tram, e in quel caso produce 1 in più. (`ignoreBlocker`) |
| `rider` | **Il Rider Contromano** | *Consegna in dieci minuti, sotto i portici, contromano, col cubo in testa.* | Ch Cr | 1 | 0 | 3 | Collettivo Ruote Libere | +1 spostamento gratuito per turno. Quando si sposta può andare in qualsiasi zona. (`extraMove`, `moveAnywhere`) |
| `punkabbestia` | **Il Punkabbestia col Cane** | *Il cane ha più follower di lui. Ed è anche più educato.* | Sf Vi | 1 | 0 | 3 | UCS – Unione Centri Sociali | Arriva con il segnalino Cane: gli avversari non possono reclutare né spostare personaggi nella sua zona. In Piazza la sua Difesa è +2. (`defenseBonus`, `dogGuard`) |
| `sfoglina` | **La Zdaura** | *Guarda la tua sfoglia per un secondo. Il secondo dice: no.* | Sf Ma Cr | 1 | 1 | 2 | Confraternita del Mattarello | Quando produce Sfoglia, ne produce 1 in più. (`prodBonus`) |
| `hacker` | **Il Tecnico del Tecnopolo** | *Ha riparato il supercalcolatore: era staccata la spina.* | Ch Ch Vi | 2 | 1 | 2 | — | Quando produce Chip, ne produce 1 in più. (`prodBonus`) |
| `dj` | **Il DJ da Centro Sociale** | *Suona solo vinili, solo dopo le due, solo per chi capisce.* | Vi Vi Cr | 1 | 1 | 2 | UCS – Unione Centri Sociali | +1 Fama se si trova in Via del Pratello o in Zona Universitaria. (`famaInZones`) |
| `oste` | **L'Oste** | *Il menù è a voce, il conto pure, e cambia ogni volta.* | Sf Ma Vi | 1 | 0 | 2 | Confraternita del Mattarello | All'inizio del tuo turno prendi 1 Crediti. (`turnIncome`) |
| `vigilessa` | **La Vigilessa del Tram** | *Dirige il traffico intorno al cantiere con fischietto e rassegnazione zen.* | Sf Ma Cr | 2 | 1 | 2 | Comitato Umarell Vigilanza Cantieri | Il Cantiere del Tram non può essere spostato nella sua zona. (`blockerImmune`) |
| `tifosa` | **L'Ultras di Basket City** | *Ha perso la voce a un derby del 2024 e non l'ha più cercata.* | Sf Ma Ma Cr | 3 | 0 | 2 | Collettivo Ruote Libere | Forza 3. Nessuna abilità: conta tanto e urla di più. (—) |
| `restauratrice` | **L'Archistar dei Portici** | *Ha un progetto per mettere un portico anche sopra la tangenziale.* | Ma Ma Ch Cr | 2 | 2 | 2 | — | Quando produce Mattoni, ne produce 1 in più. (`prodBonus`) |
| `professoressa` | **Il Dottorando Eterno** | *Al nono anno di dottorato. La tesi è «quasi pronta» dal 2019.* | Ma Ch Vi Vi Cr | 2 | 2 | 2 | — | Cita il relatore: se sei in parità di Forza per il controllo della sua zona, il controllo è tuo. (`winsControlTies`) |
| `poliamorosa` | **La Poliamorosa** | *Ha una relazione in ogni quartiere e un calendario condiviso che il Comune le invidia.* | Ch Vi Vi | 1 | 1 | 2 | — | Ovunque: +1 Forza (solo per il controllo) in ogni zona adiacente dove hai almeno un altro personaggio. (`linkedPresence`) |
| `goliardo` | **Il Goliardo** | *Feluca, mantello e una canzone per ogni occasione, soprattutto per quelle sbagliate.* | Sf Vi Cr | 1 | 1 | 2 | I Goliardi | Quando lo recluti, pesca 1 carta Dritta (se hai spazio in mano). (`onRecruitDraw`) |
| `fighetto` | **Il Fighetto dei Colli** | *Maglioncino sulle spalle anche ad agosto. Per lui Bologna finisce ai viali.* | Sf Ch Vi Cr Cr | 1 | 3 | 2 | Circolo della Collina | Fama 3. Si rifiuta di andare in Bolognina, Via del Pratello e Stazione (non può essere reclutato, spostato o scambiato lì). (`forbiddenZones`) |
| `collaudatore` | **Il Collaudatore** | *Per lui la tangenziale è un rettilineo e le rotonde sono curve paraboliche.* | Ma Ch Cr | 2 | 1 | 2 | — | Quando si sposta può andare in qualsiasi zona. (`moveAnywhere`) |

**Il Cane.** Ogni Punkabbestia porta con sé un segnalino Cane (stesso posto, si muove con lui). Nella sua zona gli **avversari**
non possono **reclutare** né **spostare** personaggi (né con *Sposta* né con *Monopattino*). Gli **scambi** (*Scambio di Portico*) invece sì:
il cane non capisce gli scambi. Il Cane non blocca il Cantiere del Tram.

**La Poliamorosa.** Per il **controllo**, aggiunge +1 Forza in **ogni** zona adiacente alla sua in cui il suo proprietario ha almeno un altro
personaggio. Non conta per la Difesa e non fa produrre.

**Il Fighetto dei Colli.** Non può mai trovarsi in Bolognina, Via del Pratello o Stazione: non può esserci reclutato, spostato,
mandato con *Monopattino* o scambiato.

### 1.5 Carte Dritta (azione)

Costo d'acquisto: **1 Sfoglia + 1 Chip + 1 Vinile** (Goliardi: 1 Vinile + 1 Chip).

| id | Nome | Copie | `effect` | Testo | Battuta |
|---|---|---|---|---|---|
| `scambio_portico` | **Scambio di Portico** | 3 | `swap` | Scegli due personaggi qualsiasi in zone diverse: si scambiano di posto. | *«Scusa, questo era il mio posto sotto il portico.»* |
| `rimpasto` | **Rimpasto di Giunta** | 2 | `swap` | Scegli due tuoi personaggi in zone diverse: si scambiano di posto. Poi prendi 1 risorsa a scelta. | *Stessa giunta, poltrone diverse.* |
| `monopattino` | **Monopattino Condiviso** | 2 | `moveCharacter` | Sposta un tuo personaggio in qualsiasi zona (rispettando la capienza). | *Lasciato in mezzo al marciapiede, come da tradizione.* |
| `ordinanza` | **Ordinanza Comunale** | 3 | `moveBlocker` | Sposta il Cantiere del Tram e ruba 1 risorsa a caso a un giocatore presente in quella zona. | *Firmata alle 23:59 di venerdì.* |
| `deviazione` | **Deviazione del Tram** | 2 | `moveBlocker` | Sposta il Cantiere del Tram in una zona adiacente a quella dove si trova (senza rubare). Prendi 1 Crediti di rimborso disagi. | *Il percorso alternativo passa da casa tua. Anzi, dentro.* |
| `pranzo_nonna` | **Pranzo dalla Nonna** | 2 | `gainResources` | Prendi 2 risorse a scelta dalla banca. | *«Mangia, che sei sciupato.»* |
| `colletta` | **Colletta di Quartiere** | 2 | `monopoly` | Nomina una risorsa: ogni altro giocatore te ne dà 1 (se ce l'ha). | *Passa il cappello, tutti mettono qualcosa, nessuno sa per cosa.* |
| `bando` | **Bando Comunale** | 2 | `recruitDiscount` | In questo turno il prossimo reclutamento costa 2 risorse in meno. | *Scadenza: ieri.* |
| `assemblea` | **Assemblea Cittadina** | 2 | `threatDelay` | La Gentrificazione arretra di 2 caselle. | *Durata prevista: un'ora. Durata reale: fino alle tre.* |
| `corteo` | **Corteo** | 2 | `defenseBoost` | Alla prossima Ondata la tua Difesa è +3. | *Partenza da Piazza dell'Unità, arrivo quando arriva.* |
| `domenica_pedonale` | **Domenica Pedonale** | 1 | `extraMoves` | In questo turno hai 3 spostamenti gratuiti in più. | *Il centro è di chi cammina. E di chi va in bici sul marciapiede.* |
| `messa_a_punto` | **Messa a Punto del Motore** | 2 | `extraMoves` | In questo turno hai 2 spostamenti gratuiti in più. Prendi 1 Chip. | *Due giri di chiave inglese e il motorino del nonno fa i 140.* |
| `medaglia` | **Medaglia del Quartiere** | 3 | `vp` | 1 PV. Tienila coperta: non va in mano e non si gioca. | *Consegnata dal presidente del quartiere in persona, con buffet.* |

### 1.6 Carte Evento

Si pesca 1 Evento a ogni **7**, dopo lo spostamento del Cantiere del Tram. Si risolve subito e da solo.

| id | Nome | Copie | `effect` | Testo | Battuta |
|---|---|---|---|---|---|
| `notte_bianca` | **Notte Bianca** | 1 | `produceZones` | Via del Pratello, Zona Universitaria e Casalecchio producono come se fosse uscito il loro numero. | *Nessuno dorme, tutti producono, qualcuno si perde.* |
| `mercato_terra` | **Mercato della Terra** | 1 | `produceZones` | Quadrilatero e Colli producono. | *Pomodori a chilometro zero, prezzi a chilometro dieci.* |
| `salone_innovazione` | **Salone dell'Innovazione** | 1 | `produceZones` | Tecnopolo, Stazione e Fiera producono. | *Tre giorni di startup che reinventano la bicicletta.* |
| `cantieri_aperti` | **Cantieri Aperti** | 1 | `produceZones` | Bolognina e Due Torri producono. | *Visite guidate ai cantieri: gli umarell vendono i biglietti.* |
| `affitti_brevi` | **Ondata di Affitti Brevi** | 2 | `threatAdvance` | La Gentrificazione avanza di 2 caselle. | *Ogni cantina ora è un «loft di design».* |
| `comitato` | **Comitato di Quartiere** | 1 | `threatRetreat` | La Gentrificazione arretra di 1 casella. | *Ordine del giorno: punto 1, il punto 1.* |
| `concerto_piazza` | **Concerto in Piazza** | 1 | `piazzaVp` | Chi ha da solo la Difesa più alta in Piazza Maggiore prende 1 PV. | *Il palco è montato dal 2019, tanto vale usarlo.* |
| `welfare` | **Welfare di Quartiere** | 2 | `catchUp` | I giocatori con meno PV prendono 2 risorse (quelle che hanno in quantità minore). | *Il quartiere non lascia indietro nessuno. Neanche chi lo vorrebbe.* |
| `blackout` | **Black-out al Tecnopolo** | 1 | `loseHalf` | Ogni giocatore perde metà dei suoi Chip (arrotondando per difetto). | *Qualcuno ha attaccato il bollitore al supercalcolatore.* |
| `sciopero` | **Sciopero dei Trasporti** | 1 | `movesModifier` | Fino alla fine del round, tutti hanno 1 spostamento gratuito in meno. | *Venerdì, ovviamente.* |
| `t_day` | **T-Day** | 1 | `movesModifier` | Fino alla fine del round, tutti hanno 1 spostamento gratuito in più. | *Le auto spariscono, i monopattini si moltiplicano.* |
| `nebbia` | **Nebbia in Pianura** | 1 | `refreshMarket` | Il mercato dei personaggi viene scartato e riempito di nuovo. | *Non si vede il mercato. Non si vede nemmeno Bologna.* |
| `sagra` | **Sagra del Tortellino** | 1 | `allGain` | Ogni giocatore prende 1 Sfoglia. | *Dieci euro di tortellini, quaranta minuti di coda.* |
| `vigili` | **Controllo dei Vigili** | 1 | `resetBlocker` | Il Cantiere del Tram torna in Piazza Maggiore. | *Multe per tutti, anche per il cantiere.* |
| `tram_forse` | **Il Tram Arriva (Forse)** | 2 | `tramProgress` | I lavori del tram avanzano di 2. | *Il cartello dice «fine lavori: primavera». Non dice di che anno.* |
| `reperto` | **Ritrovamento Archeologico** | 1 | `tramProgress` | I lavori del tram arretrano di 3 (minimo 0, non vale se il tram è già inaugurato). | *Sotto il binario, un'altra strada romana. Arriva la Soprintendenza.* |
| `nuovo_lotto` | **Nuovo Lotto di Lavori** | 1 | `blockerAlongLine` | Il Cantiere del Tram si sposta nella zona successiva della linea del tram che produce (dopo l'ultima torna alla prima). | *Il cantiere si sposta di cento metri. Gli umarell lo seguono in processione.* |
| `motor_valley` | **Motor Valley in Festa** | 1 | `presenceGain` | Ogni giocatore con un personaggio a Borgo Panigale prende 2 Chip. | *Sfilata di superbike in via Emilia: tutti al bordo strada col panino.* |
| `festa_pilastro` | **Festa di Quartiere al Pilastro** | 1 | `presenceGain` | Ogni giocatore con un personaggio al Pilastro prende 2 risorse (quelle che ha in quantità minore). | *Tavolate lunghe quanto il Virgolone, musica da ogni balcone.* |
| `derby` | **Il Derby** | 1 | `zoneShowdown` | Chi ha da solo più Forza alla Barca prende 1 PV; ogni altro giocatore presente lì prende 1 Crediti. | *Rossoblù Felsinei contro Biancoverdi del Navile: la città si ferma, il Treno trema.* |
| `sold_out` | **Sold-Out alla UniPollo Arena** | 1 | `zoneShowdown` | Chi ha da solo più Forza a Casalecchio prende 1 PV; ogni altro giocatore presente lì prende 1 Vinile. | *Stasera suonano i Tortellini Elettrici: biglietti finiti in quattro minuti.* |
| `asse_attrezzato` | **Ingorgo sull'Asse Attrezzato** | 1 | `movesModifier` | Fino alla fine del round, tutti hanno 1 spostamento gratuito in meno. | *Concerto all'Arena, partita allo Stadio e cantiere del tram: tutti fermi, tutti a clacsonare.* |

---

## 2. Preparazione

1. **Lobby.** Ogni giocatore sceglie un'associazione diversa (`config.factions`, in ordine di posto; i bot prendono quelle libere).
   Senza scelta, il motore usa le prime N di `factionsDefault`.
2. Si genera il tabellone (§1.2). Il **Cantiere del Tram** parte in Piazza Maggiore (non blocca nulla). Gentrificazione 0. Lavori del tram 0.
3. Si mescolano i tre mazzi (Personaggi, Dritte, Eventi) con il seed della partita. Si rivelano 5 Personaggi nel Mercato (6 con 5–6 giocatori).
4. Ogni giocatore riceve **1 risorsa di ogni tipo**, più il **bonus di posizione** (§2.1), più il **bonus della sua associazione** (§2.2).
   I Goliardi pescano anche 1 Dritta.
5. **Residenti DOC a serpentina**: P1…Pn, poi Pn…P1. Ognuno piazza 1 Residente per volta in una zona **che produce**, non piena,
   dove non ha già un proprio personaggio. Col **secondo** Residente prendi 1 risorsa di quella zona.
6. Inizia il round 1 con P1.

### 2.1 Bonus di posizione (`config.seatBonus`)

| Giocatori | P1 | P2 | P3 | P4 | P5 | P6 |
|---|---|---|---|---|---|---|
| 2 | — | Sf Ma Vi Cr |  |  |  |  |
| 3 | — | Sf Vi Cr | Sf Ma Ch Vi Cr |  |  |  |
| 4 | — | — | Sf Cr | Sf Cr |  |  |
| 5 | — | Cr | Sf Ma Vi Cr | Sf Ma Ch Vi Cr | Sf Ma Ch Vi Cr |  |
| 6 | — | Cr | Sf Cr | Sf Vi Cr | Sf Ma Vi Cr | Sf Ma Vi Cr Cr |

### 2.2 Bonus iniziale delle associazioni per numero di giocatori (`factions.json → startBonusByPlayers`)

Il potere di ogni associazione vale in modo diverso a seconda di quanti siete (per esempio il Collettivo Ruote Libere trova più
"clienti" con 6 giocatori). Il bonus iniziale compensa queste differenze; è stato calcolato con le simulazioni (BALANCE.md).

| Associazione | 2 g. | 3 g. | 4 g. | 5 g. | 6 g. | Carte iniziali |
|---|---|---|---|---|---|---|
| I Goliardi | Sf Cr | Sf Cr | — | — | — | 1 |
| UCS – Unione Centri Sociali | — | — | — | — | — | 0 |
| Comitato Umarell Vigilanza Cantieri | Cr | — | — | Cr | — | 0 |
| Circolo della Collina | Sf Cr | Sf Vi Cr | Sf Vi Cr | — | — | 0 |
| Confraternita del Mattarello | — | Sf Cr | Sf Vi Cr | Sf Vi Cr | Sf Ma Vi Cr | 0 |
| Collettivo Ruote Libere | Cr | — | — | — | — | 0 |

### 2.3 Regole per 5–6 giocatori (`config.byPlayers`)

| | 2–4 giocatori | 5 giocatori | 6 giocatori |
|---|---|---|---|
| Personaggi max per giocatore | 6 | 5 | 5 |
| Capienza zone | 3 | 4 | 4 |
| Capienza Piazza Maggiore | 8 | 10 | 12 |
| Slot del Mercato | 5 | 6 | 6 |
| Copie extra nei mazzi | — | +1 per ogni Personaggio e Dritta (non Medaglia) | come 5 |
| Timer di turno / decisioni | 75 s / 20 s | 60 s / 15 s | 55 s / 15 s |

Perché: con 6 giocatori × 6 personaggi i 36 posti delle zone che producono si riempivano e il reclutamento diventava impossibile
(e il "kingmaking" col blocco delle zone troppo forte). Con capienza 4 e massimo 5 personaggi a testa restano sempre posti liberi
(in media 1–2 zone piene su 16 a fine partita, vedi BALANCE.md).

---

## 3. Struttura del turno

Macchina a stati: `state.phase` ∈ `setup` | `roll` | `main` | `over`. `state.pending` è una coda di decisioni obbligatorie che
**bloccano** tutto il resto finché non sono risolte, nell'ordine.

### 3.1 Inizio turno (automatico)
1. Contatore turni +1. Spostamenti gratuiti = 2 + modificatore del round + 1 per ogni tuo Rider + 1 se hai un personaggio a Borgo Panigale (minimo 0).
2. Ogni tuo Oste ti dà 1 Crediti.
3. **Ritorno a casa:** se hai meno di 2 personaggi, per ognuno che manca va in coda una decisione `placeStarter` (Residente gratis).
4. **Controllo vittoria:** se hai PV ≥ traguardo attuale, vinci.
5. Fase `roll`.

### 3.2 Fase `roll`
L'unica azione legale è `roll` (2d6 col generatore del server).

**Risultato ≠ 7 — Produzione.** Per ogni zona con quel numero:
- se il Cantiere del Tram **non** è lì: ogni personaggio presente dà al proprietario 1 risorsa della zona (+ `prodBonus`);
  il **controllore** (§6.2) prende +1;
- se il Cantiere **è** lì: nessuno produce e niente bonus di controllo, **tranne** gli Umarell (producono, +1) e i personaggi del
  **Comitato Umarell** (producono normalmente).
- Confraternita del Mattarello: se questo tiro (nel **tuo** turno) ti ha fatto produrre almeno 1 risorsa, prendi 1 Sfoglia.

**Risultato = 7.** Nell'ordine:
1. Chi è presente in Via del Pratello prende 1 Vinile; chi è presente al Pilastro prende 1 risorsa (quella che ha meno).
2. In ordine di turno dal giocatore attivo, chi ha **più di 7** risorse scarta **metà per difetto** (`discard`, una alla volta).
3. Il giocatore attivo sposta il Cantiere del Tram (`moveBlocker`) in una zona **che produce**, diversa dall'attuale, senza Vigilesse.
   Se lì ci sono personaggi di altri giocatori con almeno 1 risorsa, **deve** sceglierne uno e gli ruba 1 risorsa a caso.
4. Si pesca e risolve un Evento (mazzo vuoto → si rimescolano gli scarti).

### 3.3 Fase `main`
Il giocatore attivo fa quante azioni vuole tra `recruit`, `move`, `dismiss`, `trade`, `buyCard`, `playCard`, `pilgrimage`,
`refreshMarket`, `endTurn`, in qualsiasi ordine, fino a **40** per turno (poi solo `endTurn`).

### 3.4 Fine turno e fine round
`endTurn` passa al giocatore successivo. Quando tocca di nuovo a P1, il round finisce e, nell'ordine:
1. Gentrificazione +1. Se arriva a **5**: **Ondata** (§7).
2. Round +1; modificatori di spostamento del round a 0.
3. **Il mercato gira:** lo slot 0 si scarta, gli altri scorrono a sinistra, l'ultimo si riempie.
4. **Lavori del tram +1** (§8).
5. **Countdown di Capodanno:** se il nuovo round è ≥ `countdownStart` (tabella sotto), il traguardo di PV cala di 1 (minimo 8).
6. Se il round supera **40**: fine per limite (§9.2). Altrimenti turno di P1.

| Giocatori | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|
| Traguardo PV | 18 | 17 | 16 | 15 | 14 |
| Countdown dal round | 30 | 22 | 18 | 15 | 13 |
| Traguardo lavori del tram | 14 | 11 | 9 | 8 | 7 |

---

## 4. Azioni (vocabolario del motore)

Ogni azione è `{ type, player, ...parametri }`; `player` = indice di posto (0…n−1). Il server aggiunge `auto: true` alle azioni da timeout.
**Nessun tipo di azione nuovo nella v2**: cambiano solo le condizioni di legalità (Cane, zone vietate, tram, affinità) e i parametri
della *Deviazione*.

| `type` | Quando | Parametri | Effetto e condizioni |
|---|---|---|---|
| `placeStarter` | setup, o decisione `placeStarter` | `zone` | Zona che produce, non piena, senza tuoi personaggi |
| `roll` | fase `roll` | — | §3.2 |
| `discard` | decisione `discard` | `resource` | Scarta 1 risorsa; si ripete finché il conteggio è 0 |
| `moveBlocker` | decisione `moveBlocker` | `zone`, `victim` (indice o `null`) | §3.2 punto 3 |
| `recruit` | `main` | `slot`, `zone` | §4.1 |
| `move` | `main` | `char` (uid), `to` | §4.2 |
| `dismiss` | `main` | `char` | Togli un tuo personaggio (torna negli scarti; un Residente esce). Gratis |
| `trade` | `main` | `give`, `get` | Cedi `tasso` × `give`, prendi 1 `get`. §4.3 |
| `buyCard` | `main` | — | Paga il costo Dritta (§1.5), pesca 1 Dritta. Mano < 4 e mazzo+scarti non vuoti |
| `playCard` | `main` | `card` + parametri (§4.4) | Max 1 per turno; non una carta comprata in questo turno |
| `pilgrimage` | `main` | — | Un tuo personaggio a San Luca; paga 1 Ma + 1 Ch + 1 Cr; +1 gettone PV. Max 1 per turno |
| `refreshMarket` | `main` | — | Paga 1 Cr: scarta e riempi il Mercato. Max 1 per turno |
| `endTurn` | `main` | — | §3.4 |

### 4.1 Reclutare
- Slot non vuoto; meno del massimo di personaggi (6, o 5 con 5–6 giocatori).
- **Dove:** zona non piena e **non sorvegliata dal Cane di un avversario**, che sia: una zona dove hai già un personaggio, o adiacente
  a una di esse, o Stazione o Piazza Maggiore (sempre), o qualsiasi zona se non hai personaggi. Il Fighetto non nelle sue zone vietate.
- **Costo:** quello della carta, meno l'**affinità** (−1 se la tua associazione è indicata) e meno lo sconto del *Bando* (−2, poi si azzera).
  Le unità abbuonate: prima quelle che non puoi pagare (ordine Sf, Ma, Ch, Vi, Cr), poi le altre nello stesso ordine.
- Lo slot si riempie subito dal mazzo. Effetti all'ingresso: Goliardo → pesca 1 Dritta; Rider → +1 spostamento gratuito subito.

### 4.2 Spostare
- 1 tuo personaggio in una zona **adiacente**, non piena, non sorvegliata dal Cane di un avversario (e non vietata per il Fighetto).
- Eccezioni di distanza: il **Rider** e il **Collaudatore** vanno ovunque; chi parte da **Borgo Panigale** arriva fino a distanza 2;
  da **Casalecchio** si scende **gratis** (senza consumare spostamenti né Crediti) a La Barca o Borgo Panigale; chi **parte dalla Stazione** va ovunque; **a tram inaugurato**, da una zona della linea
  a qualsiasi altra zona della linea in un solo passo.
- Ogni spostamento consuma 1 spostamento gratuito; finiti quelli costa 1 Crediti.
- Collettivo Ruote Libere: la prima volta nel turno che sposti (azione `move`) un personaggio in una zona che produce **e** dove c'è
  almeno un personaggio avversario, prendi 1 risorsa di quella zona.

### 4.3 Tasso di cambio
Il migliore tra: **3:1** (base); **2:1** qualsiasi risorsa con un tuo personaggio in **Fiera**;
Circolo della Collina: **2:1 cedendo Crediti, una volta per turno** (lo scambio che usa il potere consuma l'uso solo se è
migliore del tasso che avresti comunque). Niente commercio tra giocatori (§11).

### 4.4 Parametri di `playCard`

| `effect` | Parametri | Regole |
|---|---|---|
| `swap` (`any`) | `a`, `b` | Due personaggi qualsiasi in zone **diverse**; capienza e Cane non contano; il Fighetto non può finire in una zona vietata. In `legalActions` con `a < b` |
| `swap` (`own`) | `a`, `b`, `resource` | Entrambi tuoi, zone diverse; poi prendi 1 `resource` |
| `moveCharacter` | `char`, `to` | Tuo personaggio, zona diversa, non piena, non sorvegliata da Cani avversari, non vietata |
| `moveBlocker` | `zone`, `victim` | *Ordinanza*: come la decisione `moveBlocker`. *Deviazione* (`adjacentOnly`, `steal: false`, `gain`): `zone` adiacente al Cantiere, zona valida per il Cantiere, `victim: null`; poi prendi `gain` (1 Crediti) |
| `gainResources` | `resources` (2) | Due risorse qualsiasi |
| `monopoly` | `resource` | Ogni avversario ti dà 1 di quella risorsa, se ce l'ha |
| `recruitDiscount` | — | Sconto 2 sul prossimo reclutamento del turno |
| `threatDelay` | — | Gentrificazione −2 (minimo 0) |
| `defenseBoost` | — | +3 alla tua Difesa alla prossima Ondata |
| `extraMoves` | — | +`amount` spostamenti gratuiti nel turno (Domenica Pedonale 3; Messa a Punto 2 e prendi 1 Chip) |
| `vp` | — | Mai giocata: la Medaglia va coperta subito e vale 1 PV |

Goliardi: il costo della Dritta da comprare è 1 Vinile + 1 Chip.

---

## 5. Limiti e mazzi

| Limite | Valore | Cosa succede |
|---|---|---|
| Personaggi tuoi | 6 (5 con 5–6 g.) | `recruit` illegale; usa `dismiss` |
| Personaggi minimi | 2 | Ritorno a casa (§3.1) |
| Personaggi per zona | 3 (4 con 5–6 g.); Piazza 8 / 10 / 12 | zona piena: niente reclutamento né spostamento in entrata (gli scambi sì) |
| Dritte in mano | 4 | `buyCard` illegale; Dritte gratuite a mano piena non si pescano |
| Risorse | nessun limite; col 7 chi ne ha > 7 scarta metà | |
| Dritte giocate per turno | 1 | |
| Azioni per turno | 40 | poi solo `endTurn` |

Mazzi vuoti: si rimescolano gli scarti (le Medaglie restano ai giocatori). Banca illimitata.

---

## 6. Punti Vittoria e controllo

### 6.1 PV (sempre in tempo reale)
Fama dei tuoi personaggi (+1 per DJ in Pratello/Università) + PV di controllo + gettoni PV (Difensore, Pellegrinaggio, Concerto) + Medaglie.

### 6.2 Controllo
Zone con `controlVp` > 0 (le 12 che producono, più Pilastro e Borgo Panigale). Somma della Forza per giocatore nella zona, **più** +1 per ogni Poliamorosa dello stesso giocatore in una zona
adiacente (se il giocatore ha già un personaggio in questa zona). Controlla chi ha la somma più alta, **da solo**, e **almeno 2**.
Parità al primo posto: se esattamente uno dei pari ha un Dottorando Eterno nella zona, controlla lui; altrimenti nessuno.
Vale 1 PV (2 per Due Torri, Colli e La Barca) e +1 risorsa quando la zona produce.

---

## 7. La Gentrificazione

- Tracciato 0–5: +1 a fine round; *Affitti Brevi* +2, *Comitato* −1, *Assemblea Cittadina* −2.
- A **5** (anche a metà turno) si risolve subito un'**Ondata**:
  - **Forza dell'Ondata** S = giocatori + Ondate già avvenute, con tetto 1 + 2 × giocatori.
  - **Difesa** di un giocatore = Forza dei suoi personaggi in Piazza + bonus Punkabbestia + *Corteo* + potere UCS
    (+2 se ha almeno un personaggio in Piazza).
  - **Respinta** se la somma delle Difese ≥ S: chi ha **da solo** la Difesa più alta prende 1 gettone PV *Difensore di Bologna*;
    in parità, ognuno dei pari con Difesa > 0 pesca 1 Dritta (se ha spazio).
  - **Fallita**: ogni giocatore con la Difesa più bassa (parità: tutti) e **più di 3 personaggi** perde il suo personaggio fuori dalla Piazza
    con più Fama (poi più Forza, poi reclutato per ultimo).
  - Poi: Corteo azzerati, tracciato a 0, contatore Ondate +1.

---

## 8. Il Tram

- `state.tram = { progress, open, openedRound }`. I lavori avanzano di **1 a ogni fine round**; *Il Tram Arriva (Forse)* +2;
  *Ritrovamento Archeologico* −3 (minimo 0).
- Quando `progress` raggiunge il traguardo (`config.tram.target`: 14 / 11 / 9 / 8 / 7 per 2 / 3 / 4 / 5 / 6 giocatori) il tram è
  **inaugurato** per sempre (`open: true`, voce `tramOpen` nel log). Nelle simulazioni succede in circa 9 partite su 10, a metà partita.
- **Effetto:** uno spostamento (`move`) da una zona della linea a qualsiasi altra zona **attiva** della linea costa un solo passo
  (capienza, Cane e zone vietate valgono sempre).
- Il **Cantiere del Tram** resta il "ladro" anche dopo l'inaugurazione (i lavori a Bologna non finiscono mai).
  *Nuovo Lotto di Lavori* lo sposta nella zona successiva della linea che produce e non ha Vigilesse (dopo l'ultima ricomincia dalla prima).

---

## 9. Fine della partita

### 9.1 Vittoria
Vince il giocatore **attivo** che, durante il **proprio** turno (anche all'inizio, prima del tiro), ha PV ≥ traguardo attuale.
Se ci arrivi durante il turno di un altro, vinci all'inizio del tuo turno se hai ancora abbastanza PV. Le Medaglie si rivelano allora.

### 9.2 Limite di round
Se il round 40 finisce senza vincitore: classifica per PV, poi Fama, poi Forza totale, poi risorse, poi posto più alto.
Nelle simulazioni non succede mai.

---

## 10. Online: timer, disconnessioni, bot

| Timer (`config.timers`, ridotti da `byPlayers` con 5–6 giocatori) | 2–4 g. | 5 g. | 6 g. |
|---|---|---|---|
| Piazzamento iniziale | 30 s | 30 s | 30 s |
| Turno | 75 s | 60 s | 55 s |
| Decisione in sospeso | 20 s | 15 s | 15 s |

- Allo scadere il server applica `timeoutAction(state, player)` (con `auto: true`): piazzamento/`moveBlocker` → scelta del bot;
  `roll` → tira; `main` → `endTurn`; `discard` → la risorsa più abbondante.
- `players[p].timeouts` conta i timeout consecutivi (azzerato da un'azione non automatica). Dopo **2** il server imposta
  `players[p].bot = true` e gioca con `botMove` (700 ms per azione) finché il giocatore non torna.
- Solitario: 1 umano + 1–5 bot; i bot prendono le associazioni libere.
- Informazioni nascoste: mazzi, mani avversarie, Medaglie → inviare sempre `viewFor(state, player)`.

### 10.1 Il bot
Valuta la posizione con 3 × propri PV − 0,6 × PV del miglior avversario + 7 × reddito atteso per tiro + Difesa quando l'Ondata è vicina
+ presenza a San Luca. A ogni chiamata restituisce **una** azione: Pellegrinaggio → Dritta utile → miglior reclutamento (slot × zona,
con affinità, Cane e zone vietate) → avvicinamento alla Piazza se serve → scambi verso il bersaglio → acquisto Dritta → spostamenti utili
(il Collettivo Ruote Libere cerca la consegna) → rinnovo Mercato → `endTurn`. Profili: `bilanciato` (standard), `costruttore`, `pellegrino`, `difensore`.

---

## 11. FAQ e casi limite

- **Commercio tra giocatori?** No: online in tempo reale rallenta e non funziona con i bot. Lo sostituiscono banca 3:1, Fiera 2:1,
  Circolo della Collina, *Colletta* e il furto col Cantiere.
- **Il Cane blocca anche il proprietario?** No, solo gli avversari. Due Punkabbestia avversari nella stessa zona? Possono capitarci solo
  con uno scambio; da lì in poi nessun avversario di nessuno dei due può entrarci.
- **Scambio di Portico in una zona col Cane?** Sì, gli scambi ignorano il Cane e la capienza; non le zone vietate del Fighetto.
- **La Poliamorosa conta per sé stessa?** No: il bonus va alle zone **adiacenti** alla sua, se lì hai un altro personaggio.
  Due Poliamorose si sommano.
- **Il potere UCS senza nessuno in Piazza?** Non vale.
- **Il Comitato Umarell e un Umarell nel Cantiere?** L'Umarell produce +1 come sempre (le due regole non si sommano oltre).
- **Mattarello: conta anche la produzione del controllo?** Sì, qualsiasi risorsa guadagnata dal tiro del tuo turno (non con il 7, non dagli eventi).
- **Ruote Libere: vale per il Rider che va ovunque o per il tram?** Sì, conta qualsiasi azione `move`; non vale per *Monopattino* né per gli scambi.
- **Collina: posso usare il 2:1 dei Crediti e quello della Fiera?** Se sei in Fiera hai già 2:1 su tutto: lo scambio non consuma il potere.
- **Affinità e Bando insieme?** Sì: −1 e −2 si sommano (al massimo il personaggio diventa gratis).
- **Il Reno e il tram insieme?** Da Casalecchio la discesa a La Barca/Borgo Panigale è sempre gratis, tram o no.
- **Il Collaudatore e la Vigilessa contro il Cane?** Il Cane blocca anche loro: nessun movimento avversario entra nella sua zona.
- **Il Derby / Sold-Out con parità?** Nessun PV; tutti i presenti (anche i pari) prendono la risorsa di consolazione.
- **Zona non attiva in 2 giocatori?** Non esiste per quella partita: niente reclutamento, spostamenti, scambi, Cantiere, tram.
- **Il tram rende inutile la Stazione?** No: dalla Stazione vai in **qualsiasi** zona; col tram solo nelle zone della linea.
- **Zona piena?** Niente reclutamento né spostamento in entrata; gli scambi sì.
- **Vigilessa scambiata nella zona del Cantiere?** Possibile: impedisce solo che il Cantiere *venga spostato* lì.
- **Col 7 ho esattamente 7 risorse?** Non scarti (serve > 7).
- **L'Ondata scatta a metà turno per un Evento?** Sì, si risolve subito, poi continui.
- **Concerto in Piazza conta Corteo o potere UCS?** No: solo Forza e Punkabbestia.
- **Welfare a pari merito?** Tutti i giocatori con il minimo di PV ricevono 2 risorse, una alla volta nella risorsa che hanno meno.
- **Posso comprare e giocare subito una Dritta?** No. Prima del tiro? No.
- **Countdown: due giocatori sopra il traguardo?** Vince chi arriva per primo al proprio turno.

---

## 12. Vocabolario degli effetti (un handler per tipo)

**Abilità dei personaggi** (`characters.json → abilities[]`):

| `effect` | `params` | Quando |
|---|---|---|
| `prodBonus` | `resource`, `amount` | produzione di quella risorsa |
| `ignoreBlocker` | `bonus` | produzione con il Cantiere nella zona |
| `extraMove` | `amount` | inizio turno (+ al reclutamento) |
| `moveAnywhere` | — | legalità di `move` |
| `defenseBonus` | `amount` | Difesa in Piazza |
| `dogGuard` | — | **nuovo**: gli avversari non possono reclutare/spostare nella sua zona |
| `linkedPresence` | `amount` | **nuovo**: +Forza di controllo nelle zone adiacenti dove il proprietario ha un altro personaggio |
| `forbiddenZones` | `zones` | **nuovo**: zone in cui il personaggio non può mai trovarsi |
| `tradeZoneRate` | `rate` | (nessun personaggio v2 la usa; resta supportata) |
| `famaInZones` | `zones`, `amount` | PV |
| `turnIncome` | `resource`, `amount` | inizio del turno del proprietario |
| `blockerImmune` | — | il Cantiere non può essere spostato nella sua zona |
| `winsControlTies` | — | controllo |
| `onRecruitDraw` | `amount` | al reclutamento |

**Affinità** (`characters.json → affinity`): `{ factions: [id…], discount: 1 }`.

**Poteri delle associazioni** (`factions.json → power`; `paramsByPlayers[n]` sovrascrive i parametri per n giocatori):

| `effect` | `params` | Fazione | Quando |
|---|---|---|---|
| `cardCost` | `cost` | Goliardi | costo di `buyCard` |
| `waveDefense` | `amount` | UCS | Difesa nelle Ondate, se presente in Piazza |
| `ignoreBlockerAll` | — | Comitato Umarell | produzione con il Cantiere nella zona |
| `tradeRate` | `resource`, `rate`, `perTurn` | Circolo della Collina | tasso di cambio |
| `ownRollBonus` | `resource`, `amount` | Confraternita del Mattarello | dopo la produzione del tiro del proprio turno |
| `moveIncome` | `amount`, `perTurn`, `requireOpponent` | Collettivo Ruote Libere | dopo un'azione `move` |
| `extraMove` | `amount` | (riserva) | inizio turno |
| `zoneProdBonus` | `resource`, `amount` | (riserva) | produzione di una zona |
| `cardPlayIncome` | `amount` | (riserva) | dopo `playCard` |

Altri campi delle associazioni: `startBonus` / `startBonusByPlayers[n]` (risorse iniziali), `startCards` (Dritte iniziali).

**Speciali delle zone**: `assembly` (`arrival`), `pilgrimage`, `tradeHub` (`rate`), `transit` (`arrival`, `moveAnywhere`), `landmark` (`stadium`: solo grafico), `sevenIncome` (`resource`, `amount`),
**nuovi**: `community` (`arrival`, `sevenIncome {resource: 'least', amount}`), `motorValley` (`extraMoves`, `reach`), `river` (`downstream`).

**Dritte**: `swap` (`scope`, `bonusResource`), `moveCharacter`, `moveBlocker` (`adjacentOnly`, `steal`, `gain`), `gainResources`, `monopoly`,
`recruitDiscount`, `threatDelay`, `defenseBoost`, `extraMoves` (`amount`, `gain`), `vp`.

**Eventi**: `produceZones`, `threatAdvance`, `threatRetreat`, `piazzaVp`, `catchUp`, `loseHalf`, `movesModifier`, `refreshMarket`, `allGain`,
`resetBlocker`, **`tramProgress`** (`amount`, anche negativo), **`blockerAlongLine`**, **`presenceGain`** (`zone`, `resource` o `'least'`, `amount`),
**`zoneShowdown`** (`zone`, `vp`, `consolation {resource, amount}`: chi ha da solo più Forza nella zona prende i PV, gli altri presenti la consolazione).

## 13. API del motore

```js
const E = require('games/bolognapunk/tools/engine.js');
let s = E.createGame({ numPlayers: 4, factions: ['ucs', 'goliardi', 'ruote', 'collina'] }, 12345);
E.legalActions(s, player);  s = E.applyAction(s, action);  E.isOver(s);  E.scores(s);
E.botMove(s, player, 'bilanciato');  E.timeoutAction(s, player);  E.viewFor(s, player);
// nuove funzioni di supporto: E.capacity(s, zona), E.recruitPaymentFor(s, p, tipo), E.cardCostFor(s, p),
// E.typeAllowedIn(tipo, zona), E.dogGuarded(s, p, zona), E.zoneActive(s, zona)
```

Chi deve agire: `state.pending[0].player` se `pending` non è vuoto, altrimenti `state.active`.
Campi nuovi dello stato v2: `rulesVersion`, `players[p].faction`, `tram {progress, open, openedRound}`, `activeZones` (id delle zone in gioco); `scores()[p].faction`;
`cfg` contiene i valori già risolti per il numero di giocatori (capienze, timer, mercato).

---

# English summary (for the UI)

**BolognaPunk 2027** — a 20–35 minute online board game (25–40 with 5–6 players) for 2–6 players or solo vs bots, set in a cyberpunk Bologna.

- **Factions:** each player leads a Bologna association with one small power: the **Goliards** (cheaper Tip cards, start with one),
  **UCS – Union of Social Centres** (+2 Defence in Waves), **Umarell Building-Site Watch Committee** (produce despite the Tram Works),
  **The Hill Club** (Credits 2:1 once per turn), **Brotherhood of the Rolling Pin** (+1 Pasta when your own roll pays you),
  **Free Wheels Collective** (first move each turn into a "customer's" district pays 1 resource).
- **Goal:** first to the VP target on your own turn (18 VP with 2, 17 VP with 3, 16 VP with 4, 15 VP with 5, 14 VP with 6); late in the game the target drops by 1 each round.
- **Turn:** roll 2 dice → characters in matching districts produce, the controller gets +1. On a **7**: discard half above 7, move the
  **Tram Works** (blocks a district), steal 1, draw an **Event**. Then recruit, move (2 free steps), trade with the bank (3:1), buy/play
  one Tip card, make the Pilgrimage, end turn.
- **VP:** Fame of your characters + 1 per controlled district (2 for Two Towers, Hills and La Barca) + VP tokens + hidden Medals.
- **Gentrification:** +1 per round; at 5 a Wave hits Piazza Maggiore. Hold it and the top defender scores 1 VP; fail and the weakest
  defender(s) lose their most famous character.
- **Board:** 16 districts on a 4×4 grid (14 with 2 players). New: Pilastro (community, capacity 5), Borgo Panigale (Scudati superbike factory: extra move, reach 2), Casalecchio di Reno (the Reno river floats you downstream for free; UniPollo Arena concerts) and La Barca (the Train block and the Stadium, 2 VP; the Derby event). Every resource has the same odds (7/36).
- **The tram:** works advance every round; once inaugurated, moving between any two districts on the line takes one step.
- **Characters** include the Polyamorous One (+1 control Strength in nearby districts), the Punk with the Dog (opponents can't enter his
  district), the Hills Posh Boy (Fame 3, refuses Bolognina, Pratello and the Station), the Eternal PhD Student (wins ties).
- **Limits:** 6 characters each (5 with 5–6 players), 3 per district (4 with 5–6 players), 4 Tip cards in hand, 1 played per turn.
- **Timers:** 75 s per turn (60 s with 5, 55 s with 6 players); after 2 timeouts in a row a bot takes over.
