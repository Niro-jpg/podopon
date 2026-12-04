// Testi visibili del sito, in inglese e italiano.
// Segnaposto: {n}, {title}, ecc. sostituiti da t().
export const STRINGS = {
  en: {
    'doc.title': 'PoDoPon — Play together',
    'doc.desc': 'PoDoPon is a collection of free browser games to play together with friends. No install, just share a link.',
    'skip': 'Skip to games',
    'lang.label': 'Language',
    'hero.kicker': 'Free browser games',
    'hero.t1': 'Pick a game.',
    'hero.t2': 'Call your friends.',
    'hero.sub': 'Tiny games that run right in your browser. No install, no sign-up: share a link and play together.',
    'hero.play': 'PLAY NOW',
    'hero.canvas': 'A 3D pixel candy floating over an island. Drag to spin it, tap to make it hop.',
    'hero.status.one': '{n} GAME ONLINE · MORE COMING',
    'hero.status.other': '{n} GAMES ONLINE · MORE COMING',
    'hero.status.none': 'GAMES COMING SOON',
    'games.title': 'CHOOSE YOUR GAME',
    'games.filters': 'Filter games',
    'games.search': 'Search games...',
    'games.searchLabel': 'Search games',
    'games.empty': 'No games match your search.',
    'games.loading': 'Loading games...',
    'games.continue': 'CONTINUE',
    'filter.all': 'All',
    'filter.multiplayer': 'Multiplayer',
    'filter.word': 'Word',
    'filter.soon': 'Coming soon',
    'card.new': 'NEW',
    'card.soon': 'SOON',
    'card.play': 'PLAY',
    'card.playAria': 'Play {title}',
    'card.coverAlt': 'Cover art of {title}',
    'card.players': '{n} players',
    'toast.soon': 'Coming soon!',
    'toast.copied': 'Link copied!',
    'toast.copyFail': 'Could not copy the link',
    'error.title': 'Oops!',
    'error.text': 'We could not load the games. Check your connection and try again.',
    'error.retry': 'RETRY',
    'detail.close': 'Close',
    'detail.play': 'PLAY',
    'detail.copy': 'COPY LINK',
    'detail.players': 'Players',
    'detail.features': 'Features',
    'how.title': 'HOW IT WORKS',
    'how.s1.t': 'Pick a game',
    'how.s1.d': 'Choose one from the list. New games arrive all the time.',
    'how.s2.t': 'Share the link',
    'how.s2.d': 'Copy the room link and send it to your friends.',
    'how.s3.t': 'Play together',
    'how.s3.d': 'Everyone joins from their own device. Let the fun begin!',
    'ad.region': 'Advertising',
    'ad.label': 'AD',
    'ad.title': 'ADVERTISING SPACE',
    'ad.text': 'Your banner here',
    'footer.made': 'Made with',
    'footer.pixels': 'and pixels',
    'footer.credits': 'Fonts: Press Start 2P & Pixelify Sans (OFL) · 3D: three.js (MIT)',
  },
  it: {
    'doc.title': 'PoDoPon — Giochiamo insieme',
    'doc.desc': 'PoDoPon è una raccolta di giochi gratuiti da browser da giocare insieme agli amici. Nessuna installazione: basta condividere un link.',
    'skip': 'Vai ai giochi',
    'lang.label': 'Lingua',
    'hero.kicker': 'Giochi da browser gratis',
    'hero.t1': 'Scegli un gioco.',
    'hero.t2': 'Chiama gli amici.',
    'hero.sub': 'Piccoli giochi che girano nel browser. Niente installazione, niente registrazione: condividi un link e giocate insieme.',
    'hero.play': 'GIOCA ORA',
    'hero.canvas': "Una caramella 3D a pixel che fluttua su un'isola. Trascinala per farla girare, toccala per farla saltare.",
    'hero.status.one': '{n} GIOCO ONLINE · ALTRI IN ARRIVO',
    'hero.status.other': '{n} GIOCHI ONLINE · ALTRI IN ARRIVO',
    'hero.status.none': 'GIOCHI IN ARRIVO',
    'games.title': 'SCEGLI IL TUO GIOCO',
    'games.filters': 'Filtra i giochi',
    'games.search': 'Cerca un gioco...',
    'games.searchLabel': 'Cerca un gioco',
    'games.empty': 'Nessun gioco corrisponde alla ricerca.',
    'games.loading': 'Carico i giochi...',
    'games.continue': 'CONTINUA',
    'filter.all': 'Tutti',
    'filter.multiplayer': 'Multigiocatore',
    'filter.word': 'Parole',
    'filter.soon': 'Prossimamente',
    'card.new': 'NUOVO',
    'card.soon': 'PRESTO',
    'card.play': 'GIOCA',
    'card.playAria': 'Gioca a {title}',
    'card.coverAlt': 'Copertina di {title}',
    'card.players': '{n} giocatori',
    'toast.soon': 'Prossimamente!',
    'toast.copied': 'Link copiato!',
    'toast.copyFail': 'Impossibile copiare il link',
    'error.title': 'Ops!',
    'error.text': 'Non siamo riusciti a caricare i giochi. Controlla la connessione e riprova.',
    'error.retry': 'RIPROVA',
    'detail.close': 'Chiudi',
    'detail.play': 'GIOCA',
    'detail.copy': 'COPIA LINK',
    'detail.players': 'Giocatori',
    'detail.features': 'Caratteristiche',
    'how.title': 'COME FUNZIONA',
    'how.s1.t': 'Scegli un gioco',
    'how.s1.d': 'Scegline uno dalla lista. Nuovi giochi arrivano di continuo.',
    'how.s2.t': 'Condividi il link',
    'how.s2.d': 'Copia il link della stanza e mandalo ai tuoi amici.',
    'how.s3.t': 'Giocate insieme',
    'how.s3.d': 'Ognuno entra dal proprio dispositivo. Che il divertimento abbia inizio!',
    'ad.region': 'Pubblicità',
    'ad.label': 'AD',
    'ad.title': 'SPAZIO PUBBLICITARIO',
    'ad.text': 'Il tuo banner qui',
    'footer.made': 'Fatto con',
    'footer.pixels': 'e pixel',
    'footer.credits': 'Font: Press Start 2P & Pixelify Sans (OFL) · 3D: three.js (MIT)',
  },
};

export const LANGS = ['en', 'it'];

// Restituisce la stringa tradotta (con ripiego sull'inglese) sostituendo i segnaposto
export function t(lang, key, vars) {
  let s = (STRINGS[lang] && STRINGS[lang][key]) ?? STRINGS.en[key] ?? key;
  if (vars) for (const k of Object.keys(vars)) s = s.split('{' + k + '}').join(String(vars[k]));
  return s;
}

// Sceglie la lingua da un oggetto {en, it} dell'API, con ripiego
export function pick(obj, lang) {
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] ?? obj.en ?? Object.values(obj)[0] ?? '';
}

// Etichetta di un tag: nota se tradotta, altrimenti il tag con l'iniziale maiuscola
export function tagLabel(lang, tag) {
  const key = 'filter.' + tag;
  if ((STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key]) return t(lang, key);
  const s = String(tag);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
