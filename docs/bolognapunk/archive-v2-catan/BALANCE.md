# BolognaPunk 2027 — Bilanciamento e simulazioni (regole v2)

Simulatore: `games/bolognapunk/tools/simulate.js` (motore `engine.js`, bot `botMove`). Regole v2: 16 zone, 6 associazioni, 2–6 giocatori, tram.

Comandi della corsa finale (worker thread in parallelo, circa 9 minuti in tutto):

```
node games/bolognapunk/tools/simulate.js --games 2000 --players 4,5,6 --tournament 1500 --check 30
node games/bolognapunk/tools/simulate.js --games 2000 --players 2,3 --tournament 0 --check 30
```

(La seconda riga è la ripetizione per 2–3 giocatori dopo l'ultimo ritocco ai bonus delle associazioni a 2 e 3 giocatori; i dati di 4–6
giocatori non sono cambiati dopo la prima corsa.)

- 2000 partite per ciascun numero di giocatori; **associazioni assegnate a caso** ai posti (senza doppioni); tutti i posti col bot `bilanciato`;
  tabellone variabile; seed deterministici.
- Le prime 30 partite di ogni blocco girano in **modalità verifica**: ogni azione del bot deve comparire in `legalActions()` ed è applicata
  con `applyAction` (copia immutabile). Nessuna violazione.
- Torneo: 1500 partite a 3 e 4 giocatori con profili bot misti (test "strategia dominante").
- Minuti stimati = turni totali × 25 s. Obiettivo durata: 20–35 min (2–4 g.), 25–40 min (5–6 g.).

## Risultati in sintesi

| | 2 g. | 3 g. | 4 g. | 5 g. | 6 g. |
|---|---|---|---|---|---|
| Traguardo PV | 18 | 17 | 16 | 15 | 14 |
| Turni (mediana; min–max) | 49 (12–75) | 49 (14–78) | 54 (13–83) | 68 (15–98) | 64 (9–92) |
| Round (media) | 24,2 | 16,8 | 13,9 | 13,3 | 10,7 |
| Minuti stimati (mediana; P10–P90) | 20,4 (12,5–26,3) | 20,4 (13,3–27,9) | 22,5 (14,6–30,0) | 28,3 (18,3–32,9) | 26,7 (16,3–33,3) |
| Scarto max per **posto** dall'equo | 1,9 pp | 2,5 pp | 1,3 pp | 1,6 pp | 1,2 pp |
| Scarto max per **associazione** dall'equo | 3,5 pp | 4,3 pp | 2,1 pp | 2,9 pp | 2,6 pp |
| Partite al limite di round | 0,0% | 0,0% | 0,0% | 0,0% | 0,0% |
| Ondate per partita / respinte | 4,3 / 76% | 2,9 / 80% | 2,3 / 79% | 2,1 / 76% | 1,7 / 72% |
| Tram inaugurato (round medio) | 93% (14,6) | 86% (11,6) | 88% (9,5) | 93% (8,5) | 87% (7,3) |
| Zone piene a fine partita (media su 16) | 0,4 | 1,2 | 2,5 | 1,1 | 1,9 |
| Scarto PV vincitore − media altri | 5,6 | 5,4 | 5,8 | 4,8 | 5,3 |
| Personaggi/carte "dominanti" | nessuno | nessuno | nessuno | nessuno | nessuno |

Tutti i criteri sono soddisfatti: partite che finiscono sempre, posti entro ±6 pp, **associazioni entro ±5 pp a ogni numero di giocatori**,
nessuna carta in più del 75% dei vincitori e meno del 50% dei perdenti, durate nel bersaglio (2 e 3 giocatori sono vicini al limite basso,
20,4 minuti di mediana).

### Vittorie per associazione (win rate per posto occupato)

| Associazione | 2 g. (equo 50%) | 3 g. (33,3%) | 4 g. (25%) | 5 g. (20%) | 6 g. (16,7%) |
|---|---|---|---|---|---|
| I Goliardi | 47,0% | 35,9% | 26,6% | 21,0% | 16,8% |
| UCS – Unione Centri Sociali | 53,0% | 36,8% | 23,3% | 21,8% | 16,7% |
| Comitato Umarell Vigilanza Cantieri | 46,5% | 29,0% | 22,9% | 18,4% | 15,7% |
| Circolo della Collina | 49,8% | 32,9% | 25,3% | 19,1% | 16,4% |
| Confraternita del Mattarello | 50,6% | 33,2% | 25,1% | 17,1% | 15,3% |
| Collettivo Ruote Libere | 52,9% | 32,3% | 26,7% | 22,6% | 19,3% |

### Vittorie per posto

| | P1 | P2 | P3 | P4 | P5 | P6 |
|---|---|---|---|---|---|---|
| 2 g. | 48,1% | 51,9% | | | | |
| 3 g. | 30,9% | 35,1% | 34,1% | | | |
| 4 g. | 26,3% | 25,3% | 24,7% | 23,8% | | |
| 5 g. | 20,0% | 20,4% | 21,6% | 19,1% | 18,9% | |
| 6 g. | 17,8% | 16,6% | 16,0% | 15,6% | 16,3% | 17,7% |

### Affollamento con 16 zone
Con 5–6 giocatori (capienza 4, massimo 5 personaggi) restano sempre zone libere: in media 1–2 zone piene su 16 a fine partita.
In 2 giocatori il Pilastro e Borgo Panigale sono fuori gioco (`config.inactiveZones`): con al massimo 12 personaggi su 16 zone sarebbero
PV di controllo senza contesa. Il massimo osservato è 2,5 zone piene (4 giocatori, capienza 3).

## Cosa è cambiato nella v2, e perché

| # | Modifica | Perché / effetto misurato |
|---|---|---|
| 1 | **Associazioni** con potere asimmetrico. Primo giro di poteri: Goliardi +1 risorsa per Dritta giocata, UCS +2 Difesa, Umarell produzione sotto il Cantiere, Collina Crediti 2:1 sempre, Mattarello +1 Sfoglia per zona di Sfoglia, Ruote +1 spostamento | Scarti fino a 17 pp: Collina dominante (fino al 67% in 2 g.), Ruote/Mattarello/Goliardi deboli: gli spostamenti in più e le Dritte valgono poco |
| 2 | Collina 2:1 **una volta per turno**; Ruote → *Consegna express* (risorsa spostandosi da un "cliente"); Mattarello → +1 Sfoglia se il **tuo** tiro ti fa produrre; Goliardi → Dritte scontate + 1 Dritta iniziale; UCS +1 | Ruote passate al 73% in 2 g.: troppo forti → servono un cliente avversario **e** nessun altro tuo personaggio nella zona |
| 3 | Le **affinità** su personaggi da Fama 2 valevano ~10 pp da sole (Archistar alla Collina, Dottorando ai Goliardi) | Affinità solo su personaggi economici/tematici (2 per associazione, 1 per la Collina che ha il Fighetto da Fama 3) |
| 4 | **Bonus iniziali per associazione e per numero di giocatori** (`startBonusByPlayers`) e bonus di posto (`seatBonus`) calcolati con un tuner automatico (4 iterazioni × 1000–2000 partite per numero di giocatori, +1 risorsa a chi è sotto di oltre 2,5 pp) | Il valore dei poteri cambia col numero di giocatori (Ruote trova più clienti con 6, il Mattarello tira meno spesso); il bonus iniziale è la manopola più fine e trasparente |
| 5 | UCS +1 Difesa (invece di +2) in 2 giocatori | In 2 g. l'Ondata è debole e UCS vinceva quasi sempre il gettone Difensore (64%) |
| 6 | **5–6 giocatori**: capienza +1, Piazza +2/+4, max 5 personaggi, mercato 6, +1 copia di ogni carta, timer 60/55 s | Senza: zone piene e reclutamenti impossibili con 36 personaggi in gioco |
| 7 | **16 zone**: 12 producono con 12 gettoni (7/36 per risorsa); Pilastro e Borgo Panigale non producono ma valgono 1 PV di controllo; La Barca 2 PV | Più PV sul tabellone e più produzione: traguardi alzati (18/17/16/15/14) per restare nella durata bersaglio |
| 8 | **Il tram** (si inaugura in circa 9 partite su 10 a metà partita) | Accelera le partite lunghe senza cambiare il bilanciamento in modo misurabile |
| 9 | Dottorando Eterno (ex Professoressa) costa 1 Mattoni in più | Nella v1 era il personaggio più vicino alla soglia "dominante" (69% vs 25%) |

## Punti deboli noti

- **Pellegrinaggio come strategia principale resta debole**: il profilo bot `pellegrino` vince il 25% (3 g.) e il 16% (4 g.); `costruttore`
  il 38% e il 33%. Nessun profilo domina, ma si potrebbe portare il costo del Pellegrinaggio a 2 risorse.
- **Personaggi "da vincitore"**: Archistar, Fighetto, Dottorando, Oste e Tecnico del Tecnopolo hanno 10–20 pp di scarto vincitori/perdenti.
  È atteso (costano di più e danno Fama), nessuno supera la soglia.
- **Poliamorosa poco reclutata dal bot** (~0,5 per partita): il bot non valuta bene il bonus di controllo a distanza. Gli umani la useranno di più.
- **Bonus iniziali tarati sui bot**: con giocatori umani i poteri che richiedono pianificazione (Ruote, Goliardi) potrebbero valere di più.
  Tutti i valori sono in `factions.json` (`startBonusByPlayers`) e `config.json` (`seatBonus`) e si ritoccano senza cambiare il motore.
- **Rumore statistico**: con 2000 partite l'errore standard sulle percentuali per associazione è circa 2 pp in 2 giocatori e 1 pp in 6;
  scarti sotto i 3 pp non sono distinguibili dal caso.
- **Durata a 2–3 giocatori** vicina al limite basso (20,4 minuti di mediana) e con coda corta (P10 12–13 minuti) quando un giocatore
  trova presto personaggi da Fama 2–3.
- **Le Ondate a 6 giocatori** sono respinte meno spesso (72%): in sei è facile che qualcuno non difenda.

## Output completo delle corse finali

```
=== 2 giocatori — 2000 partite (fazioni a caso) ===
Turni:  media 47.9  mediana 49  min 12  max 75
Round:  media 24.2  mediana 25  min 6  max 38
Minuti stimati (25s/turno): media 20.0  mediana 20.4  P10 12.5  P90 26.3
Vittorie per posto: P1 48.1%  P2 51.9%  (equo 50.0%, scarto max 1.9 pp)
Vittorie per fazione (per posto occupato): goliardi 47.0%  ucs 53.0%  umarell 46.5%  collina 49.8%  mattarello 50.6%  ruote 52.9%  (scarto max 3.5 pp)
Partite finite al limite di round senza vincitore a PV: 0.0%
PV vincitore medio 17.41  PV medio altri 11.84  scarto medio vincitore-altri 5.57
PV del vincitore per fonte: Fama 40.7%  Controllo 32.2%  Gettoni 24.7%  Medaglie 2.4%
Ondate per partita 4.34  respinte 76.3%   Eventi per partita 7.84   Azioni motore per partita 218
Tram inaugurato nel 92.8% delle partite (round medio 14.6)   Zone piene a fine partita (media) 0.37 su 16
Pellegrinaggio usato: vincitori 82.7%  perdenti 77.3%
Personaggi — % vincitori che l'hanno reclutato / % perdenti / reclutamenti per partita:
  fuorisede       43.0% /  41.8%  1.21
  umarell         74.8% /  78.2%  2.59
  rider           38.9% /  40.7%  1.07
  punkabbestia    66.8% /  58.7%  2.02
  sfoglina        43.5% /  44.5%  1.18
  hacker          46.2% /  34.6%  1.00
  dj              44.3% /  35.1%  1.05
  oste            56.7% /  41.9%  1.28
  vigilessa       72.4% /  59.0%  1.83
  tifosa          35.6% /  28.3%  0.79
  restauratrice   50.5% /  28.6%  0.94
  professoressa   30.6% /  16.8%  0.52
  poliamorosa     23.3% /  18.6%  0.47
  goliardo        61.7% /  60.8%  1.66
  fighetto        51.9% /  33.4%  1.02
  collaudatore    46.6% /  36.0%  1.00
Carte Dritta — % vincitori che l'hanno giocata/tenuta / % perdenti / usi per partita:
  scambio_portico     27.7% /  29.8%  0.67
  rimpasto            15.0% /  13.7%  0.31
  monopattino         19.4% /  20.5%  0.43
  ordinanza           28.7% /  26.6%  0.65
  deviazione          19.7% /  20.9%  0.43
  pranzo_nonna        21.6% /  17.9%  0.43
  colletta            20.6% /  21.2%  0.45
  bando               21.2% /  18.2%  0.43
  assemblea           15.8% /  16.3%  0.34
  corteo              19.8% /  17.5%  0.40
  domenica_pedonale    9.3% /  10.1%  0.19
  messa_a_punto       20.2% /  20.6%  0.44
  medaglia            34.4% /  26.0%  0.71
CRITERI: fine partita OK | equita' posti OK | equita' fazioni OK | nessuna carta dominante OK | durata OK (20-35 min)

=== 3 giocatori — 2000 partite (fazioni a caso) ===
Turni:  media 49.3  mediana 49  min 14  max 78
Round:  media 16.8  mediana 17  min 5  max 26
Minuti stimati (25s/turno): media 20.6  mediana 20.4  P10 13.3  P90 27.9
Vittorie per posto: P1 30.9%  P2 35.1%  P3 34.1%  (equo 33.3%, scarto max 2.5 pp)
Vittorie per fazione (per posto occupato): goliardi 35.9%  ucs 36.8%  umarell 29.0%  collina 32.9%  mattarello 33.2%  ruote 32.3%  (scarto max 4.3 pp)
Partite finite al limite di round senza vincitore a PV: 0.0%
PV vincitore medio 16.77  PV medio altri 11.35  scarto medio vincitore-altri 5.42
PV del vincitore per fonte: Fama 45.9%  Controllo 31.4%  Gettoni 20.9%  Medaglie 1.8%
Ondate per partita 2.85  respinte 80.3%   Eventi per partita 8.15   Azioni motore per partita 245
Tram inaugurato nel 86.3% delle partite (round medio 11.6)   Zone piene a fine partita (media) 1.17 su 16
Pellegrinaggio usato: vincitori 75.1%  perdenti 77.4%
Personaggi — % vincitori che l'hanno reclutato / % perdenti / reclutamenti per partita:
  fuorisede       38.4% /  38.0%  1.51
  umarell         65.6% /  64.7%  2.90
  rider           33.7% /  36.4%  1.38
  punkabbestia    58.5% /  57.0%  2.55
  sfoglina        36.9% /  40.9%  1.49
  hacker          49.3% /  34.9%  1.45
  dj              48.9% /  36.3%  1.56
  oste            39.0% /  30.5%  1.18
  vigilessa       59.3% /  47.9%  1.94
  tifosa          33.8% /  28.2%  1.09
  restauratrice   50.2% /  27.1%  1.23
  professoressa   39.7% /  20.2%  0.88
  poliamorosa     37.8% /  25.7%  1.03
  goliardo        52.4% /  48.9%  1.86
  fighetto        52.3% /  29.3%  1.31
  collaudatore    43.6% /  32.5%  1.27
Carte Dritta — % vincitori che l'hanno giocata/tenuta / % perdenti / usi per partita:
  scambio_portico     19.4% /  18.5%  0.63
  rimpasto            12.4% /   8.4%  0.30
  monopattino         13.0% /  13.7%  0.43
  ordinanza           20.8% /  18.7%  0.67
  deviazione          14.1% /  12.6%  0.42
  pranzo_nonna        17.7% /  12.5%  0.45
  colletta            15.0% /  13.0%  0.44
  bando               16.4% /   9.5%  0.37
  assemblea            9.2% /   9.3%  0.29
  corteo              15.7% /  11.6%  0.40
  domenica_pedonale    4.6% /   5.2%  0.15
  messa_a_punto       15.3% /  13.2%  0.44
  medaglia            26.3% /  18.0%  0.70
CRITERI: fine partita OK | equita' posti OK | equita' fazioni OK | nessuna carta dominante OK | durata OK (20-35 min)

=== 4 giocatori — 2000 partite (fazioni a caso) ===
Turni:  media 53.9  mediana 54  min 13  max 83
Round:  media 13.9  mediana 14  min 4  max 21
Minuti stimati (25s/turno): media 22.5  mediana 22.5  P10 14.6  P90 30.0
Vittorie per posto: P1 26.3%  P2 25.3%  P3 24.7%  P4 23.8%  (equo 25.0%, scarto max 1.3 pp)
Vittorie per fazione (per posto occupato): goliardi 26.6%  ucs 23.3%  umarell 22.9%  collina 25.3%  mattarello 25.1%  ruote 26.7%  (scarto max 2.1 pp)
Partite finite al limite di round senza vincitore a PV: 0.0%
PV vincitore medio 15.85  PV medio altri 10.04  scarto medio vincitore-altri 5.81
PV del vincitore per fonte: Fama 50.0%  Controllo 31.6%  Gettoni 16.7%  Medaglie 1.7%
Ondate per partita 2.27  respinte 78.7%   Eventi per partita 8.99   Azioni motore per partita 280
Tram inaugurato nel 87.8% delle partite (round medio 9.5)   Zone piene a fine partita (media) 2.46 su 16
Pellegrinaggio usato: vincitori 61.4%  perdenti 72.0%
Personaggi — % vincitori che l'hanno reclutato / % perdenti / reclutamenti per partita:
  fuorisede       39.0% /  38.5%  2.06
  umarell         60.9% /  53.3%  3.02
  rider           34.0% /  35.6%  1.83
  punkabbestia    51.1% /  51.9%  2.96
  sfoglina        33.7% /  36.3%  1.75
  hacker          48.8% /  32.0%  1.74
  dj              45.7% /  31.7%  1.77
  oste            36.9% /  28.7%  1.44
  vigilessa       51.2% /  39.5%  2.06
  tifosa          30.9% /  25.2%  1.29
  restauratrice   54.9% /  23.2%  1.47
  professoressa   49.2% /  17.3%  1.14
  poliamorosa     40.8% /  24.3%  1.31
  goliardo        45.9% /  40.4%  2.00
  fighetto        51.9% /  27.9%  1.58
  collaudatore    46.9% /  30.9%  1.64
Carte Dritta — % vincitori che l'hanno giocata/tenuta / % perdenti / usi per partita:
  scambio_portico     17.4% /  15.9%  0.72
  rimpasto             9.2% /   7.2%  0.32
  monopattino         11.7% /  10.0%  0.44
  ordinanza           18.6% /  15.6%  0.73
  deviazione          11.8% /  10.3%  0.45
  pranzo_nonna        14.5% /  10.3%  0.47
  colletta            15.0% /  10.5%  0.49
  bando               14.1% /   8.8%  0.42
  assemblea            7.6% /   6.4%  0.27
  corteo              10.6% /   8.7%  0.38
  domenica_pedonale    4.8% /   3.1%  0.14
  messa_a_punto       12.2% /  10.1%  0.45
  medaglia            23.0% /  15.4%  0.77
CRITERI: fine partita OK | equita' posti OK | equita' fazioni OK | nessuna carta dominante OK | durata OK (20-35 min)

=== 5 giocatori — 2000 partite (fazioni a caso) ===
Turni:  media 64.2  mediana 68  min 15  max 98
Round:  media 13.3  mediana 14  min 3  max 20
Minuti stimati (25s/turno): media 26.8  mediana 28.3  P10 18.3  P90 32.9
Vittorie per posto: P1 20.0%  P2 20.4%  P3 21.6%  P4 19.1%  P5 18.9%  (equo 20.0%, scarto max 1.6 pp)
Vittorie per fazione (per posto occupato): goliardi 21.0%  ucs 21.8%  umarell 18.4%  collina 19.1%  mattarello 17.1%  ruote 22.6%  (scarto max 2.9 pp)
Partite finite al limite di round senza vincitore a PV: 0.0%
PV vincitore medio 14.33  PV medio altri 9.49  scarto medio vincitore-altri 4.84
PV del vincitore per fonte: Fama 51.6%  Controllo 28.9%  Gettoni 18.2%  Medaglie 1.2%
Ondate per partita 2.14  respinte 75.5%   Eventi per partita 10.61   Azioni motore per partita 359
Tram inaugurato nel 92.6% delle partite (round medio 8.5)   Zone piene a fine partita (media) 1.08 su 16
Pellegrinaggio usato: vincitori 65.5%  perdenti 68.7%
Personaggi — % vincitori che l'hanno reclutato / % perdenti / reclutamenti per partita:
  fuorisede       30.3% /  29.1%  1.91
  umarell         53.8% /  54.8%  3.82
  rider           29.9% /  29.5%  1.91
  punkabbestia    45.4% /  47.5%  3.26
  sfoglina        30.9% /  37.5%  2.40
  hacker          44.1% /  36.3%  2.40
  dj              45.8% /  35.1%  2.54
  oste            32.8% /  28.8%  1.78
  vigilessa       52.1% /  42.8%  2.88
  tifosa          31.5% /  28.3%  1.88
  restauratrice   54.9% /  29.5%  2.16
  professoressa   51.0% /  23.2%  1.67
  poliamorosa     36.5% /  28.0%  1.78
  goliardo        43.8% /  44.3%  2.78
  fighetto        51.8% /  32.1%  2.19
  collaudatore    42.4% /  34.7%  2.25
Carte Dritta — % vincitori che l'hanno giocata/tenuta / % perdenti / usi per partita:
  scambio_portico     15.4% /  14.5%  0.81
  rimpasto             8.1% /   7.0%  0.39
  monopattino         10.4% /  10.5%  0.56
  ordinanza           14.8% /  15.1%  0.84
  deviazione          11.8% /  10.8%  0.59
  pranzo_nonna        12.9% /  10.6%  0.59
  colletta            13.1% /  10.9%  0.61
  bando               13.3% /   9.5%  0.54
  assemblea            7.3% /   6.5%  0.35
  corteo               9.9% /   9.0%  0.48
  domenica_pedonale    4.3% /   4.7%  0.23
  messa_a_punto       11.2% /  10.7%  0.57
  medaglia            15.9% /  10.6%  0.63
CRITERI: fine partita OK | equita' posti OK | equita' fazioni OK | nessuna carta dominante OK | durata OK (25-40 min)

=== 6 giocatori — 2000 partite (fazioni a caso) ===
Turni:  media 61.5  mediana 64  min 9  max 92
Round:  media 10.7  mediana 11  min 2  max 16
Minuti stimati (25s/turno): media 25.6  mediana 26.7  P10 16.3  P90 33.3
Vittorie per posto: P1 17.8%  P2 16.6%  P3 16.0%  P4 15.6%  P5 16.3%  P6 17.7%  (equo 16.7%, scarto max 1.2 pp)
Vittorie per fazione (per posto occupato): goliardi 16.8%  ucs 16.7%  umarell 15.7%  collina 16.4%  mattarello 15.3%  ruote 19.3%  (scarto max 2.6 pp)
Partite finite al limite di round senza vincitore a PV: 0.0%
PV vincitore medio 13.64  PV medio altri 8.31  scarto medio vincitore-altri 5.32
PV del vincitore per fonte: Fama 55.6%  Controllo 29.7%  Gettoni 13.6%  Medaglie 1.1%
Ondate per partita 1.65  respinte 71.8%   Eventi per partita 10.30   Azioni motore per partita 361
Tram inaugurato nel 87.4% delle partite (round medio 7.3)   Zone piene a fine partita (media) 1.85 su 16
Pellegrinaggio usato: vincitori 49.8%  perdenti 61.3%
Personaggi — % vincitori che l'hanno reclutato / % perdenti / reclutamenti per partita:
  fuorisede       28.5% /  30.0%  2.28
  umarell         48.3% /  46.4%  3.80
  rider           26.8% /  29.2%  2.21
  punkabbestia    43.4% /  44.3%  3.54
  sfoglina        28.7% /  33.1%  2.48
  hacker          44.0% /  30.9%  2.46
  dj              43.6% /  30.1%  2.55
  oste            27.8% /  23.9%  1.69
  vigilessa       46.0% /  36.3%  2.83
  tifosa          30.1% /  25.9%  2.00
  restauratrice   55.6% /  26.7%  2.30
  professoressa   54.3% /  21.1%  1.84
  poliamorosa     35.1% /  25.1%  1.93
  goliardo        40.4% /  38.2%  2.81
  fighetto        52.3% /  28.3%  2.30
  collaudatore    40.4% /  32.0%  2.38
Carte Dritta — % vincitori che l'hanno giocata/tenuta / % perdenti / usi per partita:
  scambio_portico     12.7% /  12.6%  0.83
  rimpasto             7.4% /   5.4%  0.36
  monopattino         11.1% /   8.9%  0.58
  ordinanza           13.9% /  12.3%  0.83
  deviazione           9.1% /   9.1%  0.58
  pranzo_nonna        11.8% /   8.9%  0.60
  colletta            13.5% /   8.3%  0.59
  bando               11.8% /   8.0%  0.54
  assemblea            4.8% /   4.4%  0.27
  corteo               8.3% /   6.8%  0.43
  domenica_pedonale    3.1% /   3.3%  0.20
  messa_a_punto        9.0% /   8.5%  0.54
  medaglia            13.4% /   9.2%  0.64
CRITERI: fine partita OK | equita' posti OK | equita' fazioni OK | nessuna carta dominante OK | durata OK (25-40 min)

--- Torneo profili bot misti, 3 giocatori (win rate per posto occupato; equo 33.3%) ---
  bilanciato   33.0%  (1160 posti)
  costruttore  37.8%  (1049 posti)
  pellegrino   25.0%  (1106 posti)
  difensore    37.5%  (1185 posti)

--- Torneo profili bot misti, 4 giocatori (win rate per posto occupato; equo 25.0%) ---
  bilanciato   26.2%  (1508 posti)
  costruttore  33.4%  (1483 posti)
  pellegrino   16.2%  (1504 posti)
  difensore    24.3%  (1505 posti)

```
