# GoBonBon (gioco di PoDoPon)

Gioco di parole multigiocatore nel browser (stile "trova le parole nella griglia"), pensato per il telefono ma
giocabile anche da PC. Crei una stanza, mandi il link agli amici, ognuno sceglie il suo personaggio e si gioca.
Il sito parte in inglese; si passa all'italiano con il pulsante IT in alto.

- **Inviti via link**: `https://tuo-sito/play/gobonbon/r/CODICE`
- **Personaggio** personalizzabile: colore, occhi, bocca, accessorio
- **L'host sceglie** lingua delle parole (italiano, inglese, spagnolo, francese, tedesco), modalità, durata,
  griglia 4×4 o 5×5, lettere minime
- **Suoni** sintetizzati (niente file audio), disattivabili con l'icona dell'altoparlante; la scelta viene ricordata
- **Banner pubblicitario** in home, stanza e risultati (mai durante la partita)
- Si gioca trascinando il dito sulle lettere, toccandole una alla volta (+ Conferma) o, da PC, scrivendo con la tastiera

## Modalità

| Modalità | Come funziona |
|---|---|
| **Classica** | Stesso tempo per tutti, vince chi fa più punti. Opzione: le parole trovate da più giocatori valgono 0. |
| **Sopravvivenza** | Ognuno ha il suo timer; ogni parola aggiunge secondi (più è lunga, più tempo). Vince chi resiste di più. |
| **Conquista** | Ogni parola vale solo per chi la trova per primo; le parole prese sono visibili a tutti. |
| **Corsa** | Vince il primo che raggiunge i punti obiettivo (20/30/50/80), con un tempo massimo. |
| **Tessere d'oro** | 3 tessere d'oro (4 sul 5×5): una parola che ci passa vale ×2, ×3 con due, ×4 con tre. |
| **Terremoto** | Ogni 20/30/45 secondi le lettere si rimescolano: nuove parole da trovare. |
| **Sorprese** | Un dolcetto alla volta su una lettera, visibile a tutti. Lo prende il primo che ci passa sopra con una parola da almeno 5 lettere. Se nessuno lo prende entro 10 secondi sparisce e ne compare subito un altro; dopo che qualcuno lo prende, il prossimo arriva dopo 8 secondi. |

Dolcetti della modalità Sorprese:

| Oggetto | Effetto |
|---|---|
| Caramella | +5 punti |
| Lecca-lecca | punti doppi per 15 secondi |
| Ghiacciolo | congela gli avversari per 6 secondi; toccando il ghiaccio si liberano prima |
| Cioccolato | copre parte delle griglie degli avversari per 8 secondi; si pulisce col dito |
| Calamita | ruba 5 punti al primo in classifica (al secondo, se il primo sei tu) |
| Tornado | fa girare le griglie degli avversari per 10 secondi |
| Sfera magica | illumina, solo per te, il percorso di una parola lunga che non hai ancora trovato |

## Effetti

Particelle sulle lettere, punti che volano verso il punteggio, combo per le parole di fila, scritte per le parole
lunghe (6, 7, 8+ lettere), allarme rosso negli ultimi 10 secondi, "TEMPO!" a fine partita, coriandoli e numeri che
salgono nei risultati, personaggi che sbattono le palpebre. Con l'impostazione di sistema "riduci movimento" restano
gli effetti, ma senza scosse, lampi e rotazioni.

Nelle modalità con tessere d'oro e dolcetti conta il percorso che hai tracciato; per le parole scritte da tastiera
il server sceglie il percorso più vantaggioso.

## Regole

| Lettere | 3-4 | 5 | 6 | 7 | 8+ |
|---|---|---|---|---|---|
| Punti | 1 | 2 | 3 | 5 | 11 |
| Bonus Sopravvivenza | +2s (3) / +4s (4) | +6s | +9s | +12s | +15s |

- Le lettere devono essere adiacenti (anche in diagonale) e ogni tessera si usa una volta sola per parola.
- La tessera **Qu** vale due lettere.

## Struttura

```
server/index.js           create(ctx): stanze, token, messaggi WebSocket
server/room.js            stanze, impostazioni, modalità, punteggi, timer, oggetti
server/board.js           generazione griglie, risolutore, percorsi, punti e bonus
server/dictionary.js      liste di parole compatte con ricerca binaria
server/normalize.js       normalizzazione per lingua (accenti, ñ, umlaut)
public/                   client (HTML/CSS/JS senza build): app.js, avatar.js, sound.js, i18n.js
data/words/*.txt.gz       liste di parole già pronte
tools/build-dictionaries.js  rigenera le liste di parole
test/                     test del gioco
game.json                 scheda per la home del sito
```

## Dizionari

Le liste in `games/gobonbon/data/words/` sono generate espandendo i dizionari Hunspell di LibreOffice (tutte le forme
flesse: plurali, coniugazioni, pronomi enclitici…) e, per l'inglese, dalla lista ENABLE:

| Lingua | Fonte | Licenza |
|---|---|---|
| Italiano | [LibreOffice dictionaries – it_IT](https://github.com/LibreOffice/dictionaries/tree/master/it_IT) | GPL-3.0 |
| Spagnolo | [LibreOffice dictionaries – es](https://github.com/LibreOffice/dictionaries/tree/master/es) | GPL/LGPL/MPL |
| Francese | [LibreOffice dictionaries – fr_FR](https://github.com/LibreOffice/dictionaries/tree/master/fr_FR) | MPL-2.0 |
| Tedesco | [LibreOffice dictionaries – de (frami)](https://github.com/LibreOffice/dictionaries/tree/master/de) | GPL/OASIS |
| Inglese | [ENABLE word list](https://github.com/dolph/dictionary) | Pubblico dominio |

Se pubblichi il codice, tieni conto che le liste derivano da dizionari con licenza GPL/MPL.

Per rigenerarle, scarica in una cartella `it_IT.dic/.aff`, `es_ES.dic/.aff`, `fr.dic/.aff`,
`de.dic/.aff` (rinominando `de_DE_frami.*`) ed `enable1.txt`, poi:

```bash
node games/gobonbon/tools/build-dictionaries.js <cartella>
```

## Test

```bash
npm test
```
