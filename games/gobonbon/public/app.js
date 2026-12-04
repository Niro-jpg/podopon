(() => {
  'use strict';
  const STR = window.I18N;
  const AV = window.AVATAR;

  // ================================================================ utilità
  const $ = (s, el = document) => el.querySelector(s);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') {
          for (const [sk, sv] of Object.entries(v)) {
            if (sk.startsWith('--')) el.style.setProperty(sk, sv);
            else el.style[sk] = sv;
          }
        } else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const icon = (svg, cls) => h('span', { class: cls || 'ico', html: svg, 'aria-hidden': 'true', style: { display: 'inline-flex' } });

  const store = {
    get(k, def, session) {
      try {
        const v = (session ? sessionStorage : localStorage).getItem(k);
        return v == null ? def : JSON.parse(v);
      } catch { return def; }
    },
    set(k, v, session) {
      try { (session ? sessionStorage : localStorage).setItem(k, JSON.stringify(v)); } catch { /* storage non disponibile */ }
    },
  };

  function randomToken() {
    const a = new Uint8Array(18);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  function haptic(p) { try { if (isTouch && navigator.vibrate) navigator.vibrate(p); } catch { /* */ } }

  function fmtTime(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  const fmtSetting = (v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;

  // ================================================================ icone
  const INK = '#1b1438';
  // icone a pixel: ogni disegno è una griglia di caratteri (un carattere = un pixel), disegnata con rettangoli nitidi.
  // 'outline' aggiunge un contorno scuro di 1 pixel attorno alla figura.
  const PAL = {
    k: INK, w: '#fff4d6', y: '#ffd43b', o: '#e0a800', p: '#ff6b9a', q: '#d9477a', m: '#63e6a5', n: '#2fb574',
    c: '#5ad1ff', d: '#2b9fd6', v: '#a37cf0', u: '#7a52cc', r: '#f0435a', s: '#a8203a', b: '#8a5130', a: '#5e3219', t: '#c9925e',
  };
  function bmp(rows, cls, opts = {}) {
    const pal = opts.pal || PAL;
    const pad = opts.outline ? 1 : 0;
    const w = Math.max(...rows.map((r) => r.length)) + pad * 2;
    const hgt = rows.length + pad * 2;
    const raw = (x, y) => (rows[y - pad] && rows[y - pad][x - pad]) || '.';
    const solid = (x, y) => raw(x, y) !== '.';
    const px = (x, y) => {
      const c = raw(x, y);
      if (c === '.' && opts.outline && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) return 'k';
      return c;
    };
    let out = '';
    for (let y = 0; y < hgt; y++) {
      let x = 0;
      while (x < w) {
        const c = px(x, y);
        if (c === '.') { x++; continue; }
        let e = x + 1;
        while (e < w && px(e, y) === c) e++;
        const fill = pal[c];
        if (fill) out += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${fill}"/>`;
        x = e;
      }
    }
    return `<svg viewBox="0 0 ${w} ${hgt}"${cls ? ` class="${cls}"` : ''} shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
  }
  const SPARKLE = '<svg class="sparkle" viewBox="0 0 5 5" shape-rendering="crispEdges"><path d="M2 0h1v1H2zM1 1h3v1H1zM0 2h5v1H0zM1 3h3v1H1zM2 4h1v1H2z"/></svg>';
  const CHEV_L = bmp(['...kk', '..kk.', '.kk..', 'kk...', '.kk..', '..kk.', '...kk']);
  const CHEV_R = bmp(['kk...', '.kk..', '..kk.', '...kk', '..kk.', '.kk..', 'kk...']);
  const DICE = bmp(['.kkkkkkk.', 'kyyyyyyyk', 'kykyyykyk', 'kyyyyyyyk', 'kyyykyyyk', 'kyyyyyyyk', 'kykyyykyk', 'kyyyyyyyk', '.kkkkkkk.']);
  const XMARK = bmp(['kk...kk', 'kkk.kkk', '.kkkkk.', '..kkk..', '.kkkkk.', 'kkk.kkk', 'kk...kk']);
  const SHARE = bmp(['....kk....', '...kkkk...', '..kkkkkk..', '....kk....', '....kk....', 'kk..kk..kk', 'kk..kk..kk', 'kk......kk', 'kkkkkkkkkk'], '', { pal: { k: 'currentColor' } });
  const COPY = bmp(['kkkkkk...', 'kwwwwk...', 'kwwkkkkkk', 'kwwkwwwwk', 'kwwkwwwwk', 'kkkkwwwwk', '...kwwwwk', '...kwwwwk', '...kkkkkk']);
  const CROWN = bmp(['y....y....y', 'yy..yyy..yy', 'yyyyyyyyyyy', 'yyyyyryyyyy', 'ooooooooooo', 'ooooooooooo'], 'crown');
  const HOURGLASS = bmp(['kkkkkkkkk', 'kwwwwwwwk', '.kwwyywk.', '..kwywk..', '...kwk...', '...kyk...', '..kwywk..', '.kwyyywk.', 'kwyyyyywk', 'kkkkkkkkk'], 'mc-icon');
  const STOPWATCH = bmp(['...kkkkk...', '.....k.....', '..kkkkkkk..', '.kyyykyyyk.', 'kyyyykyyyyk', 'kyyyykkkyyk', 'kyyyyyyyyyk', 'kyyyyyyyyyk', '.kyyyyyyyk.', '..kkkkkkk..'], 'mc-icon');
  const RAYS = bmp(['....yy', '...yy.', '......', 'yyyyy.', '......', '...yy.', '....yy'], 'rays');
  const RAYS_R = bmp(['....yy', '...yy.', '......', 'yyyyy.', '......', '...yy.', '....yy'], 'rays').replace('class="rays"', 'class="rays" style="transform:scaleX(-1)"');
  const COIN = bmp(['..kkkkk..', '.kyyyyyk.', 'kyyoooyyk', 'kyoyyyoyk', 'kyoyyyoyk', 'kyoyyyoyk', 'kyyoooyyk', '.kyyyyyk.', '..kkkkk..']);

  // bandiere: solo rettangoli (niente curve)
  const FLAG_OPEN = '<svg viewBox="0 0 30 20" class="flag" shape-rendering="crispEdges" aria-hidden="true">';
  let ukDiag = '';
  for (let i = 0; i < 10; i++) ukDiag += `<rect x="${i * 3}" y="${i * 2}" width="4" height="3" fill="#fff"/><rect x="${27 - i * 3}" y="${i * 2}" width="4" height="3" fill="#fff"/>`;
  const FLAGS = {
    it: `${FLAG_OPEN}<rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#CE2B37"/></svg>`,
    en: `${FLAG_OPEN}<rect width="30" height="20" fill="#012169"/>${ukDiag}<rect x="12" width="6" height="20" fill="#fff"/><rect y="7" width="30" height="6" fill="#fff"/><rect x="13" width="4" height="20" fill="#C8102E"/><rect y="8" width="30" height="4" fill="#C8102E"/></svg>`,
    es: `${FLAG_OPEN}<rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/></svg>`,
    fr: `${FLAG_OPEN}<rect width="10" height="20" fill="#0055A4"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#EF4135"/></svg>`,
    de: `${FLAG_OPEN}<rect width="30" height="7" fill="#000"/><rect y="7" width="30" height="6" fill="#DD0000"/><rect y="13" width="30" height="7" fill="#FFCE00"/></svg>`,
  };

  const MODE_ICONS = {
    classic: HOURGLASS,
    survival: STOPWATCH,
    conquest: bmp(['.krrrrrr..', '.krrrrrrr.', '.krrrrrr..', '.krrrrr...', '.k........', '.k........', '.k........', '.k........', 'kkkk......'], 'mc-icon'),
    race: bmp(['.yyyyyyyy.', 'yyyyyyyyyy', 'y.yyyyyy.y', 'y.yyyyyy.y', '..yyyyyy..', '...yyyy...', '....yy....', '....yy....', '..oooooo..', '.oooooooo.'], 'mc-icon'),
    gold: bmp(['.kkkkkkkkk.', 'kyyyyyyyyyk', 'kyyyywyyyyk', 'kyyywwwyyyk', 'kywwwwwwwyk', 'kyyywwwyyyk', 'kyywwywwyyk', 'kyywyyywyyk', 'kyyyyyyyyyk', '.kkkkkkkkk.'], 'mc-icon'),
    quake: bmp(['kkkkkk....', 'kwwwwk....', 'kwwwwk....', 'kwwwwk....', 'kwwwkkkkkk', 'kkkkkmmmmk', '....kmmmmk', '....kmmmmk', '....kmmmmk', '....kkkkkk'], 'mc-icon'),
    items: bmp(['..kk..kk..', '.k..kk..k.', '.k..kk..k.', 'kkkkkkkkkk', 'kyyyppyyyk', 'kkkkkkkkkk', 'kpppyypppk', 'kpppyypppk', 'kpppyypppk', 'kkkkkkkkkk'], 'mc-icon'),
  };

  // dolcetti della modalità Sorprese
  const ITEM_SVG = {
    candy: bmp(['qq.ppppp.qq', 'qqpwpppwpqq', 'qqppwpwppqq', 'qqpwpppwpqq', 'qq.ppppp.qq'], '', { outline: true }),
    lollipop: bmp(['..yyyyy..', '.yyyyyyy.', 'yyyrrryyy', 'yyryyyryy', 'yyryrryyy', 'yyryyyyyy', 'yyyrrryyy', '.yyyyyyy.', '..yyyyy..', '...www...', '...www...'], '', { outline: true }),
    ice: bmp(['.cccccc.', 'cwccccdc', 'cwccccdc', 'ccccccdc', 'ccccdddc', 'cddddddc', '.dddddd.', '...tt...', '...tt...', '...tt...'], '', { outline: true }),
    choc: bmp(['bbbabbbb', 'bbbabbbb', 'aaaaaaaa', 'bbbabbbb', 'bbbabbbb', 'aaaaaaaa', 'rrbabbbb', 'rrrabbbb'], '', { outline: true }),
    magnet: bmp(['wwww..wwww', 'wwww..wwww', 'rrrr..rrrr', 'rrrr..rrrr', 'rrrr..rrrr', 'rrrrrrrrrr', 'rrrrrrrrrr', '.rrrrrrrr.', '..ssssss..'], '', { outline: true }),
    tornado: bmp(['ccccccccc', 'ddddddddd', '.ccccccc.', '.ddddddd.', '..ccccc..', '..ddddd..', '...ccc...', '...ddd...', '....c....'], '', { outline: true }),
    ball: bmp(['..vvvvv..', '.vwwvvvvu', 'vwwvvvvvu', 'vwvvvyvvu', 'vvvvyyyvu', 'vvvvvyvvu', 'vvvvvvvuu', '.uuuuuuu.', '..ttttt..', '.ttttttt.'], '', { outline: true }),
  };
  const CHOC_BLOB = bmp(['...bbbb...', '.bbbbbbbb.', 'bbwwbbbbbb', 'bbwbbbbbbb', 'bbbbbbbbbb', 'bbbbbbbbba', '.bbbbbbbaa', '.bbbbbbaa.', '..abbbaa..', '...aaaa...'], '', { outline: true });
  const SNOW_C = bmp(['...c...', 'c..c..c', '.c.c.c.', '..ccc..', 'ccccccc', '..ccc..', '.c.c.c.', 'c..c..c', '...c...'], '', { pal: { c: '#5ad1ff' } });
  const SNOW = bmp(['...k...', 'k..k..k', '.k.k.k.', '..kkk..', 'kkkkkkk', '..kkk..', '.k.k.k.', 'k..k..k', '...k...']);
  const CRACKS = `<svg class="cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <path class="c1" vector-effect="non-scaling-stroke" d="M50 50 L40 38 L31 34 L18 19 M40 38 L37 22"/>
    <path class="c2" vector-effect="non-scaling-stroke" d="M50 50 L63 43 L72 30 L87 23 M63 43 L81 47"/>
    <path class="c3" vector-effect="non-scaling-stroke" d="M50 50 L56 64 L52 77 L60 93 M56 64 L71 70"/>
    <path class="c4" vector-effect="non-scaling-stroke" d="M50 50 L36 58 L22 62 L9 75 M36 58 L30 73 M50 50 L49 37"/>
  </svg>`;
  const SPEAKER_ON = bmp(['...k....k..', '..kk.....k.', 'kkkk..k...k', 'kkkk...k..k', 'kkkk...k..k', 'kkkk...k..k', 'kkkk..k...k', '..kk.....k.', '...k....k..']);
  const SPEAKER_OFF = bmp(['...k.......', '..kk..k...k', 'kkkk...k.k.', 'kkkk....k..', 'kkkk...k.k.', 'kkkk..k...k', '..kk.......', '...k.......']);

  const LANGS = [['it', 'Italiano'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch']];
  const ALPHA = {
    it: 'abcdefghijklmnopqrstuvwxyz', en: 'abcdefghijklmnopqrstuvwxyz', fr: 'abcdefghijklmnopqrstuvwxyz',
    es: 'abcdefghijklmnopqrstuvwxyzñ', de: 'abcdefghijklmnopqrstuvwxyzäöü',
  };
  const ITEM_MIN_LEN = 5;

  // ================================================================ lingua UI
  // il sito parte in inglese; la scelta IT/EN dell'utente viene ricordata
  let uiLang = store.get('zg-ui', 'en');
  if (!STR[uiLang]) uiLang = 'en';
  function t(key, vars) {
    let s = (STR[uiLang] && STR[uiLang][key]) ?? STR.en[key] ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
    return s;
  }
  function applyStatic() {
    document.documentElement.lang = uiLang;
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  }

  // ================================================================ profilo e identità
  const NAMES = {
    it: ['Volpe', 'Gufo', 'Panda', 'Koala', 'Lontra', 'Riccio', 'Polpo', 'Pinguino', 'Delfino', 'Falco', 'Lince', 'Tigre', 'Bradipo', 'Fenicottero'],
    en: ['Fox', 'Owl', 'Panda', 'Koala', 'Otter', 'Hedgehog', 'Octopus', 'Penguin', 'Dolphin', 'Falcon', 'Lynx', 'Tiger', 'Sloth', 'Flamingo'],
  };
  const randomName = () => { const l = NAMES[uiLang] || NAMES.en; return l[Math.floor(Math.random() * l.length)]; };

  let token = store.get('zg-token', null, true);
  if (!token) { token = randomToken(); store.set('zg-token', token, true); }

  let profile = store.get('zg-profile', null);
  if (!profile || typeof profile !== 'object' || !profile.avatar) profile = { name: randomName(), avatar: AV.random() };
  const saveProfile = () => store.set('zg-profile', profile);
  saveProfile();
  function ensureName() {
    profile.name = String(profile.name || '').trim().slice(0, 16);
    if (!profile.name) profile.name = randomName();
    saveProfile();
  }

  // percorso base del gioco sul sito (es. /play/gobonbon)
  const BASE = (location.pathname.match(/^\/play\/[^/]+/) || ['/play/gobonbon'])[0];

  function urlCode() {
    const m = location.pathname.match(new RegExp("^" + BASE + "/r/([A-Za-z]{3,8})/?$"));
    return m ? m[1].toUpperCase() : null;
  }

  // ================================================================ stato
  const S = {
    room: null,
    me: null,
    screen: null,
    offset: 0,
    bestRtt: Infinity,
    helloDone: false,
    pendingAction: null,
    // partita
    round: -1,
    boardKey: null,
    cells: null,
    size: 4,
    tileEls: [],
    linksEl: null,
    innerEl: null,
    itemEls: new Map(),
    path: [],
    typed: '',
    myWords: new Map(),
    pending: new Map(),
    myDeadline: 0,
    feedback: null,
    combo: 0,
    comboAt: 0,
    shownScore: 0,
    scoreHoldUntil: 0,
    prevScores: new Map(),
    rotDeg: 0,
    rotVisual: 0,
    spinBusyUntil: 0,
    chocKey: null,
    chocWiped: new Set(),
    chocFor: 0,
    iceTaps: 0,
    endSplashRound: null,
    // stanza
    lobbySeen: null,
    flipFor: null,
    just: null,
    // risultati
    showAll: false,
    hlWord: null,
    expanded: new Set(),
    resultsAnimRound: null,
  };
  const serverNow = () => Date.now() + S.offset;

  // ================================================================ connessione
  let ws = null;
  let retryMs = 400;
  let reconnectTimer = null;
  let bannerTimer = null;

  function connect() {
    clearTimeout(reconnectTimer);
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const sock = new WebSocket(`${proto}://${location.host}${BASE}/ws`);
    ws = sock;
    sock.onopen = () => {
      retryMs = 400;
      send({ t: 'hello', token });
      syncClock();
    };
    sock.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      onMessage(m);
    };
    sock.onclose = () => {
      if (ws !== sock) return;
      S.helloDone = false;
      showBanner(true);
      reconnectTimer = setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 1.7, 5000);
    };
  }
  function send(m) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(m));
      return true;
    }
    return false;
  }
  function sendAction(a) {
    if (S.helloDone && send(a)) return;
    S.pendingAction = a;
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (!ws || ws.readyState > 1)) connect();
  });
  window.addEventListener('online', () => { if (!ws || ws.readyState > 1) connect(); });

  function syncClock() {
    let n = 0;
    const go = () => {
      if (n++ < 5 && send({ t: 'ping', c: Date.now() })) setTimeout(go, 250);
    };
    go();
  }
  setInterval(() => {
    S.bestRtt *= 1.25;
    send({ t: 'ping', c: Date.now() });
  }, 15000);

  function showBanner(on) {
    clearTimeout(bannerTimer);
    const b = $('#conn-banner');
    if (!on) { b.hidden = true; return; }
    bannerTimer = setTimeout(() => {
      if (S.room) {
        b.textContent = t('reconnecting');
        b.hidden = false;
      }
    }, 1200);
  }

  function onMessage(m) {
    switch (m.t) {
      case 'pong': {
        const now = Date.now();
        const rtt = now - m.c;
        if (rtt <= S.bestRtt) {
          S.bestRtt = rtt;
          S.offset = m.s + rtt / 2 - now;
        }
        break;
      }
      case 'hello':
        S.helloDone = true;
        showBanner(false);
        if (S.room) S.room = null; // il server non ci conosce più (es. riavvio)
        if (S.pendingAction) {
          send(S.pendingAction);
          S.pendingAction = null;
        }
        render();
        break;
      case 'room':
        S.helloDone = true;
        showBanner(false);
        onRoom(m);
        break;
      case 'word':
        onWordResult(m);
        break;
      case 'fx':
        onFx(m);
        break;
      case 'hint':
        onHint(m);
        break;
      case 'error': {
        const key = { roomNotFound: 'roomNotFound', roomFull: 'roomFull' }[m.code] || 'serverError';
        toast(t(key), true);
        if (m.code === 'roomNotFound') history.replaceState(null, '', BASE + '/');
        if (!S.room) renderHome();
        break;
      }
      case 'kicked':
        S.room = null;
        history.replaceState(null, '', BASE + '/');
        toast(t('kicked'), true);
        render();
        break;
      case 'left':
        S.room = null;
        history.replaceState(null, '', BASE + '/');
        render();
        break;
      default:
        break;
    }
  }

  function onRoom(m) {
    if (S.bestRtt === Infinity) S.offset = m.now - Date.now();
    const prev = S.room;
    const prevMe = S.me;
    S.room = m;
    S.me = m.players.find((p) => p.id === m.you) || null;
    if (!prev || prev.code !== m.code) {
      S.lobbySeen = null;
      S.flipFor = null;
    }
    if (location.pathname !== BASE + '/r/' + m.code) history.replaceState(null, '', BASE + '/r/' + m.code);
    if (m.game) {
      if (m.round !== S.round) newRound(m.round);
      S.myWords = new Map(m.myWords);
      if (S.me && m.game.mode === 'survival') S.myDeadline = S.me.deadline;
    }
    roomSounds(prev, prevMe, m);
    render();
  }

  function roomSounds(prev, prevMe, m) {
    if (!prev || prev.code !== m.code) return;
    if (m.players.length > prev.players.length && (m.phase === 'lobby' || m.phase === 'results')) SFX.play('join');
    if (m.phase === 'playing' && prevMe && S.me && prevMe.alive && !S.me.alive && m.game && m.game.mode === 'survival') {
      SFX.play('out');
      FX.splash(t('outTitle'), 'red small', 1300);
    }
  }

  function newRound(round) {
    S.round = round;
    S.boardKey = null;
    S.cells = null;
    S.path = [];
    S.typed = '';
    S.pending.clear();
    S.myWords = new Map();
    S.feedback = null;
    S.showAll = false;
    S.hlWord = null;
    S.expanded = new Set();
    S.combo = 0;
    S.comboAt = 0;
    S.shownScore = 0;
    S.scoreHoldUntil = 0;
    S.prevScores = new Map();
    S.rotDeg = 0;
    S.rotVisual = 0;
    S.chocWiped = new Set();
    S.chocFor = 0;
    S.itemEls = new Map();
    $('#g-pts').textContent = '0';
    $('#g-combo').hidden = true;
  }

  // ================================================================ annunci, schermate
  function announce(svg, text, cls = '') {
    const box = $('#announce');
    const el = h('div', { class: 'ann ' + cls }, svg ? h('span', { class: 'ico', html: svg }) : null, h('span', null, text));
    box.append(el);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 320);
    }, 2700);
  }

  function render() {
    const r = S.room;
    if (!r) return showScreen('home');
    if (r.phase === 'lobby') return showScreen('lobby');
    if (r.phase === 'countdown' || r.phase === 'playing') return showScreen('game');
    // fine partita: scritta gigante sul campo, poi la classifica
    if (S.screen === 'game') {
      if (S.endSplashRound !== r.round) {
        S.endSplashRound = r.round;
        document.body.classList.remove('hurry');
        clearPath();
        const race = r.results && r.results.mode === 'race';
        FX.splash(race ? t('finishBig') : t('timeUpBig'), 'red long', 1500);
        SFX.play('whistle');
        haptic([40, 40, 80]);
        setTimeout(() => { if (S.room && S.room.phase === 'results') showScreen('results'); }, 1500);
      }
      return undefined;
    }
    return showScreen('results');
  }

  function showScreen(name) {
    const entering = S.screen !== name;
    for (const s of ['home', 'lobby', 'game', 'results']) $('#screen-' + s).hidden = s !== name;
    document.body.classList.toggle('in-game', name === 'game');
    if (name !== 'game') document.body.classList.remove('hurry');
    S.screen = name;
    if (name !== 'lobby' && name !== 'results') $('#modal-root').replaceChildren();
    if (entering) {
      window.scrollTo(0, 0);
      FX.kick($('#screen-' + name), 'enter', 420);
    }
    if (name === 'home') { if (entering) renderHome(); }
    else if (name === 'lobby') renderLobby();
    else if (name === 'game') renderGame(entering);
    else renderResults();
  }

  function toast(msg, bad) {
    const el = h('div', { class: 'toast' + (bad ? ' bad' : '') }, msg);
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 2600);
  }

  // ---------------------------------------------------------------- componenti comuni
  function paintSoundButton(btn) {
    btn.innerHTML = SFX.enabled ? SPEAKER_ON : SPEAKER_OFF;
    btn.classList.toggle('off', !SFX.enabled);
    const label = SFX.enabled ? t('soundOn') : t('soundOff');
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', SFX.enabled ? 'true' : 'false');
  }
  function soundButton() {
    const btn = h('button', { class: 'sound-btn', type: 'button', onclick: () => { SFX.toggle(); FX.kick(btn, 'pick', 300); } });
    paintSoundButton(btn);
    return btn;
  }
  SFX.onChange(() => document.querySelectorAll('.sound-btn').forEach(paintSoundButton));

  // personaggio: ondeggia e sbatte le palpebre, ognuno col suo ritmo
  function avatarEl(a, cls) {
    const el = h('div', { class: 'avatar' + (cls ? ' ' + cls : ''), html: AV.svg(a) });
    el.style.setProperty('--bd', `${(Math.random() * 5).toFixed(2)}s`);
    el.style.setProperty('--id', `${(-Math.random() * 3).toFixed(2)}s`);
    return el;
  }

  function splitCells(word) {
    return word.match(/qu|./g) || [];
  }
  function tileWord(text, opts = {}) {
    const parts = opts.cells || splitCells(text.toLowerCase());
    return h('div', { class: 'tword' + (opts.soft ? ' soft' : '') + (opts.cls ? ' ' + opts.cls : '') },
      parts.map((c, i) => h('span', {
        class: 't' + (opts.greens && opts.greens.includes(i) ? ' g' : ''), style: { '--i': i },
      }, c === 'qu' ? 'Qu' : c.toUpperCase())));
  }

  function avatarEditor() {
    const stage = h('div', { class: 'avatar' });
    const draw = (bump) => {
      stage.innerHTML = AV.svg(profile.avatar);
      if (bump) {
        FX.kick(stage, 'bump', 300);
        const c = FX.center(stage);
        const col = AV.COLORS[profile.avatar.color % AV.COLORS.length];
        FX.burst(c.x, c.y, { count: 14, speed: 5, colors: [col, '#FFD43B', '#FFF4D6'], shapes: ['star', 'circle'], size: 7 });
        SFX.play('pop');
      }
    };
    const swatches = h('div', { class: 'swatches' });
    const renderSwatches = () => {
      swatches.replaceChildren(...AV.COLORS.map((c, i) => h('button', {
        class: 'swatch' + (profile.avatar.color === i ? ' on' : ''),
        style: { background: c },
        type: 'button',
        'aria-label': `${t('color')} ${i + 1}`,
        onclick: () => { profile.avatar.color = i; changed(); },
      })));
    };
    const changed = () => { saveProfile(); draw(true); renderSwatches(); };
    const step = (key, d) => {
      const n = AV.COUNTS[key];
      profile.avatar[key] = (((profile.avatar[key] | 0) + d) % n + n) % n;
      changed();
    };
    const row = (key) => h('div', { class: 'editor-row' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t(key)} −`, html: CHEV_L, onclick: () => step(key, -1) }),
      h('div', { class: 'lbl' }, t(key)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t(key)} +`, html: CHEV_R, onclick: () => step(key, 1) }));
    draw(false);
    renderSwatches();
    const dice = h('button', {
      class: 'icon-btn', type: 'button', title: t('random'), 'aria-label': t('random'), html: DICE,
      onclick: () => { profile.avatar = AV.random(); FX.kick(dice, 'spin', 520); changed(); },
    });
    return h('div', { class: 'editor' },
      h('div', { class: 'editor-stage' }, h('div', { style: { width: '44px' } }), stage, dice),
      swatches,
      h('div', { class: 'editor-rows' }, row('eyes'), row('mouth'), row('acc')));
  }

  function nameField(onEnter) {
    const inp = h('input', {
      class: 'input', maxlength: '16', placeholder: t('yourName'), value: profile.name || '',
      autocomplete: 'nickname', enterkeyhint: 'done', spellcheck: 'false',
    });
    inp.addEventListener('input', () => { profile.name = inp.value; saveProfile(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { inp.blur(); if (onEnter) onEnter(); } });
    return h('label', { class: 'name-field' }, h('div', { class: 'setting-label' }, t('yourName')), inp);
  }

  // dolcetti che fluttuano sullo sfondo (non in partita)
  function addFloaties() {
    const deco = $('.bg-deco');
    const kinds = ['candy', 'lollipop', 'choc', 'ball', 'candy', 'ice', 'lollipop'];
    const spots = [[6, 12], [84, 22], [12, 58], [88, 64], [48, 90], [70, 40], [24, 84]];
    kinds.forEach((k, i) => {
      deco.append(h('div', {
        class: 'floaty', html: ITEM_SVG[k],
        style: {
          left: `${spots[i][0]}%`, top: `${spots[i][1]}%`,
          '--d': `${(6 + Math.random() * 4).toFixed(1)}s`, '--dl': `${(-Math.random() * 6).toFixed(1)}s`,
          '--r0': `${Math.round(-20 + Math.random() * 10)}deg`, '--r1': `${Math.round(10 + Math.random() * 15)}deg`,
        },
      }));
    });
  }

  // ================================================================ HOME
  let logoDropped = false;
  function renderHome() {
    const el = $('#screen-home');
    const code = urlCode();
    const uiToggle = h('div', { class: 'ui-lang' },
      soundButton(),
      ['en', 'it'].map((l) => h('button', {
        class: uiLang === l ? 'on' : '', type: 'button',
        onclick: () => { uiLang = l; store.set('zg-ui', l); applyStatic(); renderHome(); renderAd(); SFX.play('click'); },
      }, l.toUpperCase())),
      h('a', { class: 'ui-home', href: '/', title: 'PoDoPon' }, 'PoDoPon'));

    const word = tileWord('gobonbon', { greens: [0, 2, 5], cls: logoDropped ? '' : 'drop' });
    if (!logoDropped) setTimeout(() => SFX.play('pop'), 200);
    logoDropped = true;
    [...word.children].forEach((tile, i) => {
      tile.addEventListener('click', () => {
        FX.kick(tile, 'boing', 520);
        SFX.play('tile', i + 1);
        const c = FX.center(tile);
        FX.burst(c.x, c.y, { count: 10, speed: 4.5, size: 6 });
      });
    });
    const logo = h('div', { class: 'logo' },
      uiToggle,
      h('span', { html: SPARKLE.replace('class="sparkle"', 'class="sparkle sp1"') }),
      h('span', { html: SPARKLE.replace('class="sparkle"', 'class="sparkle sp2"') }),
      word,
      h('div', { class: 'tagline' }, t('tagline')));

    const doCreate = () => {
      ensureName();
      // prima stanza: le parole sono nella lingua dell'interfaccia
      const settings = store.get('zg-settings', null) || { lang: uiLang };
      SFX.play('click');
      sendAction({ t: 'create', profile, settings });
    };
    const doJoin = (c) => {
      ensureName();
      SFX.play('click');
      sendAction({ t: 'join', code: c, profile });
    };

    const charCard = h('div', { class: 'card' },
      h('h2', { class: 'card-title' }, t('character')),
      avatarEditor(),
      h('div', { style: { marginTop: '14px' } }, nameField()));

    const actions = h('div', { class: 'card' });
    if (code) {
      actions.append(
        h('div', { class: 'invite-banner' }, h('div', null, t('invited')), tileWord(code, { cls: 'flip' })),
        h('button', { class: 'btn btn-primary btn-big btn-block btn-pulse', style: { marginTop: '16px' }, onclick: () => doJoin(code) },
          t('joinRoom', { code })),
        h('div', { class: 'center', style: { marginTop: '10px' } },
          h('button', { class: 'btn-link', onclick: () => { history.replaceState(null, '', BASE + '/'); renderHome(); } }, t('createOwn'))));
    } else {
      const codeInput = h('input', {
        class: 'input code-input', maxlength: '8', placeholder: t('codePh'), autocomplete: 'off',
        autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go',
      });
      const joinFromInput = () => {
        const c = codeInput.value.toUpperCase().replace(/[^A-Z]/g, '');
        if (!c) { toast(t('codeNeeded'), true); FX.kick(codeInput, 'bad-shake', 420); return; }
        doJoin(c);
      };
      codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinFromInput(); });
      actions.append(
        h('button', { class: 'btn btn-primary btn-big btn-block', onclick: doCreate }, t('createRoom')),
        h('div', { class: 'or-sep', style: { margin: '16px 0' } }, t('or')),
        h('div', { class: 'join-row' }, codeInput, h('button', { class: 'btn btn-secondary', onclick: joinFromInput }, t('join'))));
    }
    el.replaceChildren(logo, charCard, actions);
  }

  // un tassello del logo ogni tanto si muove da solo
  setInterval(() => {
    if (S.screen !== 'home' || document.hidden) return;
    const tiles = document.querySelectorAll('#screen-home .logo .tword .t');
    if (!tiles.length) return;
    FX.kick(tiles[Math.floor(Math.random() * tiles.length)], 'wiggle', 720);
  }, 2400);

  // ================================================================ LOBBY
  function shareLink(link) {
    if (isTouch && navigator.share) {
      navigator.share({ title: 'GoBonBon', text: t('shareText'), url: link }).catch(() => {});
      return;
    }
    copyText(link);
  }
  function copyText(text) {
    const fallback = () => {
      const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      try { document.execCommand('copy'); toast(t('linkCopied')); } catch { /* */ }
      ta.remove();
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => toast(t('linkCopied')), fallback);
    } else fallback();
    SFX.play('pop');
  }

  function openCharEditor() {
    const root = $('#modal-root');
    const close = () => {
      ensureName();
      root.replaceChildren();
      send({ t: 'profile', profile });
      SFX.play('click');
    };
    const modal = h('div', { class: 'modal', onclick: (e) => { if (e.target === modal) close(); } },
      h('div', { class: 'card' },
        h('h2', { class: 'card-title' }, t('editChar')),
        avatarEditor(),
        h('div', { style: { marginTop: '14px' } }, nameField(close)),
        h('button', { class: 'btn btn-primary btn-block', style: { marginTop: '16px' }, onclick: close }, t('done'))));
    root.replaceChildren(modal);
  }

  function leaveRoom() {
    send({ t: 'leave' });
    S.room = null;
    history.replaceState(null, '', BASE + '/');
    render();
  }

  function renderLobby() {
    const r = S.room;
    const el = $('#screen-lobby');
    const isHost = r.hostId === r.you;
    const link = `${location.origin}${BASE}/r/${r.code}`;
    const host = r.players.find((p) => p.id === r.hostId);
    const firstRender = !S.lobbySeen;
    const seen = S.lobbySeen || new Set();

    // --- stanza + invito
    const linkInput = h('input', { class: 'input', readonly: true, value: link, 'aria-label': 'Link' });
    linkInput.addEventListener('focus', () => linkInput.select());
    const flip = S.flipFor !== r.code;
    S.flipFor = r.code;
    const roomCard = h('div', { class: 'card room-card' },
      soundButton(),
      h('div', { class: 'room-head' },
        h('div', { class: 'label' }, t('room')),
        tileWord(r.code, { cls: flip ? 'flip' : '' }),
        h('button', { class: 'btn btn-primary', onclick: () => shareLink(link) }, icon(SHARE), t('invite')),
        h('div', { class: 'link-box' }, linkInput,
          h('button', { class: 'icon-btn', title: 'Copy', 'aria-label': 'Copy link', html: COPY, onclick: () => copyText(link) }))));

    // --- giocatori (i nuovi arrivano con un "pop")
    const newcomers = [];
    const players = r.players.map((p, i) => {
      const isNew = !seen.has(p.id);
      if (isNew) newcomers.push(p.id);
      return h('div', {
        class: 'pcard' + (p.connected ? '' : ' off') + (isNew ? ' pop-in' : ''), 'data-id': p.id,
        style: isNew && firstRender ? { animationDelay: `${i * 90}ms` } : null,
      },
      p.id === r.hostId ? h('span', { html: CROWN }) : null,
      avatarEl(p.avatar, 'idle'),
      h('div', { class: 'nametag' }, p.name),
      h('div', { class: 'badges' },
        p.id === r.you ? h('span', { class: 'badge green' }, t('you')) : null,
        !p.connected ? h('span', { class: 'badge' }, t('offline')) : null),
      isHost && p.id !== r.you ? h('button', {
        class: 'kick', title: t('kick'), 'aria-label': `${t('kick')} ${p.name}`, html: XMARK,
        onclick: () => { if (confirm(`${t('kick')} ${p.name}?`)) send({ t: 'kick', id: p.id }); },
      }) : null);
    });
    S.lobbySeen = new Set(r.players.map((p) => p.id));
    const playersCard = h('div', { class: 'card' },
      h('h2', { class: 'card-title' }, t('players'), h('span', { class: 'sub' }, `${r.players.length}/12`)),
      h('div', { class: 'players-grid' }, players),
      h('div', { class: 'center', style: { marginTop: '14px' } },
        h('button', { class: 'btn btn-secondary btn-small', onclick: openCharEditor }, t('editChar'))));

    // --- impostazioni
    const s = r.settings;
    const dis = !isHost;
    const set = (patch, key) => {
      if (!isHost) return;
      Object.assign(r.settings, patch);
      store.set('zg-settings', r.settings);
      send({ t: 'settings', settings: patch });
      S.just = key;
      SFX.play('click');
      renderLobby();
    };
    const seg = (key, values, fmt) => h('div', { class: 'seg' }, values.map((v) => h('button', {
      class: 'opt' + (s[key] === v ? ' on' : ''), disabled: dis, 'data-k': `${key}:${v}`,
      onclick: () => set({ [key]: v }, `${key}:${v}`),
    }, fmt ? fmt(v) : String(v))));
    const setting = (label, ...content) => h('div', { class: 'setting' }, h('div', { class: 'setting-label' }, label), ...content);
    const modeCard = (m) => h('button', {
      class: 'mode-card' + (s.mode === m ? ' on' : ''), disabled: dis, 'data-k': `mode:${m}`,
      onclick: () => set({ mode: m }, `mode:${m}`),
    }, h('div', { class: 'mc-head' }, icon(MODE_ICONS[m]), t(m)), h('div', { class: 'mc-desc' }, t(m + 'Desc')));
    const durationSeg = (label) => setting(label || t('duration'), seg('duration', [60, 90, 120, 180, 300], fmtSetting));
    const hint = (key) => h('div', { class: 'hint' }, t(key));
    const modeSettings = {
      classic: () => [
        durationSeg(),
        h('div', { class: 'setting' }, h('button', {
          class: 'toggle' + (s.uniqueOnly ? ' on' : ''), disabled: dis, 'data-k': 'uniqueOnly',
          onclick: () => set({ uniqueOnly: !s.uniqueOnly }, 'uniqueOnly'),
        }, h('span', { class: 'sw' }), t('uniqueOnly'))),
      ],
      survival: () => [setting(t('startTime'), seg('startTime', [30, 45, 60, 90], fmtSetting)), hint('bonusInfo')],
      conquest: () => [durationSeg(), hint('conquestInfo')],
      race: () => [setting(t('target'), seg('target', [20, 30, 50, 80], (v) => `${v} ${t('pt')}`)), durationSeg(t('maxTime'))],
      gold: () => [durationSeg(), hint('goldInfo')],
      quake: () => [durationSeg(), setting(t('quakeEvery'), seg('quakeEvery', [20, 30, 45], (v) => `${v}${t('secs')}`)), hint('quakeInfo')],
      items: () => [
        durationSeg(),
        hint('itemsRule'),
        h('div', { class: 'items-legend' }, Object.keys(ITEM_SVG).map((k) => h('div', { class: 'it', html: ITEM_SVG[k] }, t('it_' + k)))),
      ],
    };

    const settingsCard = h('div', { class: 'card' + (dis ? ' locked' : '') },
      h('h2', { class: 'card-title' }, t('settings')),
      setting(t('wordLang'), h('div', { class: 'seg' }, LANGS.map(([code, name]) => h('button', {
        class: 'opt' + (s.lang === code ? ' on' : ''), disabled: dis, 'data-k': `lang:${code}`,
        onclick: () => set({ lang: code }, `lang:${code}`),
      }, icon(FLAGS[code]), name)))),
      setting(t('mode'), h('div', { class: 'mode-cards' }, Object.keys(MODE_ICONS).map(modeCard))),
      (modeSettings[s.mode] || modeSettings.classic)(),
      h('div', { class: 'row', style: { gap: '22px', flexWrap: 'wrap', alignItems: 'flex-start' } },
        setting(t('grid'), seg('size', [4, 5], (v) => `${v}×${v}`)),
        setting(t('minLen'), seg('minLen', [3, 4]))),
      h('div', { class: 'hint' }, t('pointsInfo')),
      dis ? h('div', { class: 'hint' }, t('hostOnly')) : null);

    // --- azioni
    const footer = h('div', { class: 'lobby-footer' },
      isHost
        ? h('button', {
          class: 'btn btn-primary btn-big btn-block btn-pulse',
          onclick: (e) => { e.currentTarget.disabled = true; SFX.play('click'); send({ t: 'start' }); },
        }, t('start'))
        : h('div', { class: 'waiting' }, t('waitingHost', { name: host ? host.name : 'host' }), h('span', { class: 'dots' })),
      h('button', { class: 'btn-link', onclick: leaveRoom }, t('leave')));

    el.replaceChildren(roomCard, playersCard, settingsCard, footer);

    if (S.just) {
      const j = el.querySelector(`[data-k="${S.just}"]`);
      if (j) FX.kick(j, 'just', 400);
      S.just = null;
    }
    // coriandoli per chi è appena entrato
    if (!firstRender) {
      for (const id of newcomers) {
        const card = el.querySelector(`.pcard[data-id="${id}"]`);
        if (!card) continue;
        setTimeout(() => {
          const c = FX.center(card);
          FX.burst(c.x, c.y, { count: 22, speed: 6 });
        }, 120);
      }
    }
  }

  // ================================================================ PARTITA
  const G = { pid: null, moved: false, cur: -1, undo: false, lx: 0, ly: 0, rect: null };

  function neighborsOf(i, n) {
    const r = Math.floor(i / n), c = i % n;
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
      }
    }
    return out;
  }
  function adjacent(a, b, n) {
    if (a == null || a === b) return false;
    return Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs((a % n) - (b % n)) <= 1;
  }

  // percorso per una parola; con partial=true l'ultima tessera può essere completata solo in parte (es. "q" -> "qu")
  function findPath(cells, n, word, partial) {
    if (!cells || !word) return null;
    const used = new Array(cells.length).fill(false);
    const path = [];
    const go = (i, pos) => {
      const c = cells[i];
      if (word.startsWith(c, pos)) {
        used[i] = true;
        path.push(i);
        const np = pos + c.length;
        if (np === word.length) return true;
        for (const nb of neighborsOf(i, n)) if (!used[nb] && go(nb, np)) return true;
        used[i] = false;
        path.pop();
        return false;
      }
      if (partial && word.length - pos < c.length && c.startsWith(word.slice(pos))) {
        path.push(i);
        return true;
      }
      return false;
    };
    for (let i = 0; i < cells.length; i++) if (go(i, 0)) return path.slice();
    return null;
  }

  function canPlay() {
    const r = S.room;
    if (!r || r.phase !== 'playing' || !S.me || !S.me.inGame || !S.cells) return false;
    if (S.me.frozenUntil > serverNow()) return false;
    if (Date.now() < S.spinBusyUntil) return false;
    if (r.game.mode === 'survival') return S.me.alive && serverNow() < S.myDeadline + 300;
    return serverNow() < r.game.endsAt + 300;
  }

  function letterNode(c) {
    return c === 'qu' ? h('span', { class: 'qu' }, 'Qu') : c.toUpperCase();
  }
  const tileCenter = (i) => FX.center(S.tileEls[i] || $('#g-board'));

  function ensureBoard() {
    const g = S.room.game;
    const key = `${S.round}:${g.cells ? 'v' + g.version : 'b'}:${g.size}`;
    if (S.boardKey === key) return;
    const prevKey = S.boardKey;
    // terremoto: stessa partita, nuova versione della griglia
    const quaked = !!(prevKey && prevKey.startsWith(`${S.round}:v`) && g.cells);
    const revealed = !!(g.cells && !quaked);
    S.boardKey = key;
    const n = g.size;
    const board = $('#g-board');
    board.style.setProperty('--n', n);
    const tiles = h('div', { class: 'tiles' });
    const gold = new Set(g.gold || []);
    S.tileEls = [];
    S.itemEls = new Map();
    S.chocKey = null;
    for (let i = 0; i < n * n; i++) {
      const c = g.cells ? g.cells[i] : '';
      const el = h('div', { class: 'tile' + (c ? '' : ' blank') + (gold.has(i) ? ' gold' : '') },
        h('span', { class: 'ltr' }, c ? letterNode(c) : '·'));
      if (revealed || quaked) {
        const d = quaked ? Math.random() * 260 : (Math.floor(i / n) + (i % n)) * 55;
        el.classList.add('reveal');
        el.style.setProperty('--d', `${Math.round(d)}ms`);
      }
      tiles.append(el);
      S.tileEls.push(el);
    }
    if (revealed || quaked) setTimeout(() => S.tileEls.forEach((el) => el.classList.remove('reveal')), 1100);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'links');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    S.linksEl = svg;
    const inner = h('div', { class: 'board-inner', style: { '--rot': `${S.rotVisual}deg` } }, tiles, svg);
    S.innerEl = inner;
    board.replaceChildren(inner);
    S.cells = g.cells;
    S.size = n;
    S.path = [];
    S.typed = '';
    renderPath();
    if (quaked) {
      FX.kick(board, 'quake', 750);
      SFX.play('quake');
      haptic([40, 30, 60]);
      S.pending.clear();
      const c = FX.center(board);
      FX.burst(c.x, c.y + 40, { count: 30, speed: 7, colors: ['#C9925E', '#FFF4D6', '#63E6A5'], shapes: ['circle', 'rect'], gravity: 0.3 });
      FX.splash(t('quakeNow'), 'gold small', 1000);
    }
  }

  // ---------------------------------------------------------------- oggetti (modalità Sorprese)
  function itemNode(it) {
    const life = Math.max(300, it.expiresAt - serverNow());
    const el = h('span', { class: 'item', 'data-exp': it.expiresAt, 'data-id': it.id });
    el.innerHTML = `<span class="bob"><svg class="ring" viewBox="0 0 100 100" shape-rendering="crispEdges"><rect class="bg" x="10" y="10" width="80" height="80" pathLength="251"/><rect class="fg" x="10" y="10" width="80" height="80" pathLength="251"/></svg><span class="ico">${ITEM_SVG[it.type] || ''}</span></span><span class="req">${ITEM_MIN_LEN}+</span>`;
    el.style.setProperty('--life', `${life}ms`);
    return el;
  }
  function renderItems() {
    const g = S.room && S.room.game;
    if (!g) return;
    const items = g.items || [];
    const alive = new Set(items.map((it) => it.id));
    for (const [id, el] of S.itemEls) {
      if (!alive.has(id)) {
        const tile = el.closest('.tile');
        if (tile) tile.classList.remove('has-item');
        el.remove();
        S.itemEls.delete(id);
      }
    }
    for (const it of items) {
      if (S.itemEls.has(it.id) || !S.tileEls[it.cell]) continue;
      const el = itemNode(it);
      S.tileEls[it.cell].append(el);
      S.tileEls[it.cell].classList.add('has-item');
      S.itemEls.set(it.id, el);
    }
  }
  function takeItemEl(cell) {
    for (const [id, el] of S.itemEls) {
      if (el.parentNode === S.tileEls[cell]) {
        S.itemEls.delete(id);
        S.tileEls[cell].classList.remove('has-item');
        return el;
      }
    }
    return null;
  }

  // cioccolato sulla mia griglia: si pulisce toccandolo
  function renderChoc() {
    const me = S.me;
    const now = serverNow();
    const on = me && me.chocUntil > now && S.room.phase === 'playing';
    if (on && S.chocFor !== me.chocUntil) {
      S.chocFor = me.chocUntil;
      S.chocWiped = new Set();
    }
    const active = on ? (me.chocCells || []).filter((i) => !S.chocWiped.has(i)) : [];
    const key = active.join(',') + ':' + (on ? me.chocUntil : 0);
    if (key === S.chocKey) return;
    S.chocKey = key;
    S.tileEls.forEach((el, i) => {
      const c = el.querySelector('.choc');
      if (c && !active.includes(i) && !c.classList.contains('wiped')) c.remove();
    });
    for (const i of active) {
      const tile = S.tileEls[i];
      if (tile && !tile.querySelector('.choc')) tile.append(h('span', { class: 'choc', html: CHOC_BLOB, 'data-cell': i }));
    }
  }
  function wipeChoc(blob) {
    const cell = +blob.dataset.cell;
    S.chocWiped.add(cell);
    blob.classList.add('wiped');
    setTimeout(() => blob.remove(), 360);
    const c = FX.center(blob);
    FX.burst(c.x, c.y, { count: 10, speed: 4, colors: ['#6B3A1E', '#8A5130', '#5E3219'], shapes: ['circle'], size: 6 });
    SFX.play('wipe');
    haptic(8);
    S.chocKey = null;
  }

  // ghiaccio: si rompe toccandolo
  function renderIce() {
    const me = S.me;
    const board = $('#g-board');
    let ice = board.querySelector('.ice');
    const remain = me && me.inGame ? me.frozenUntil - serverNow() : 0;
    if (remain > 0 && S.room.phase === 'playing') {
      if (!ice) {
        ice = h('div', { class: 'ice', 'data-crack': '0', html: CRACKS });
        ice.append(h('div', { class: 'ice-txt' }, h('span', { html: SNOW, style: { display: 'inline-flex' } }), h('span', { class: 'ice-n' }, '')), h('div', { class: 'ice-hint' }, t('thawHint')));
        board.append(ice);
        S.iceTaps = 0;
        if (S.path.length || S.typed) clearPath();
        FX.snow(board.getBoundingClientRect(), 30);
      }
      const txt = `${Math.ceil(remain / 1000)}`;
      const span = ice.querySelector('.ice-n');
      if (span.textContent !== txt) span.textContent = txt;
    } else if (ice && !ice.dataset.gone) {
      ice.dataset.gone = '1';
      const r = board.getBoundingClientRect();
      for (let k = 0; k < 4; k++) {
        FX.burst(r.left + r.width * (0.25 + (k % 2) * 0.5), r.top + r.height * (0.25 + (k > 1) * 0.5),
          { count: 12, speed: 7, colors: ['#FFF4D6', '#BFE6FF', '#5AD1FF'], shapes: ['shard'], size: 10 });
      }
      SFX.play('shatter');
      ice.remove();
    }
  }
  function tapIce(ice, x, y) {
    if (!S.me) return;
    send({ t: 'thaw' });
    S.me.frozenUntil -= 700; // stessa riduzione del server, così il conto scende subito
    S.iceTaps++;
    ice.dataset.crack = String(Math.min(4, Math.floor(S.iceTaps / 2)));
    FX.kick(ice, 'hit', 200);
    FX.burst(x, y, { count: 8, speed: 5, colors: ['#FFF4D6', '#BFE6FF', '#5AD1FF'], shapes: ['shard'], size: 8 });
    SFX.play('crack');
    haptic(10);
    renderIce();
  }

  // tornado: la mia griglia gira (le lettere restano dritte)
  function applySpin() {
    const me = S.me;
    const want = me && me.spinUntil > serverNow() && S.room.phase === 'playing' ? me.spinAngle : 0;
    if (S.rotDeg === want) return;
    S.rotDeg = want;
    S.rotVisual = want ? want + 360 : 0;
    if (S.innerEl) S.innerEl.style.setProperty('--rot', `${S.rotVisual}deg`);
    S.spinBusyUntil = Date.now() + 950;
    clearPath();
    SFX.play('whoosh');
    if (want) haptic([20, 30, 20, 30, 20]);
  }

  // lecca-lecca: punti doppi
  function renderDouble() {
    const pill = $('#g-score');
    const remain = S.me ? S.me.doubleUntil - serverNow() : 0;
    const on = remain > 0 && S.room.phase === 'playing';
    pill.classList.toggle('double', on);
    $('#g-board').classList.toggle('double', on);
    let tag = pill.querySelector('.double-tag');
    if (on) {
      if (!tag) { tag = h('span', { class: 'double-tag' }); pill.append(tag); }
      const txt = `${t('double')} ${Math.ceil(remain / 1000)}${t('secs')}`;
      if (tag.textContent !== txt) tag.textContent = txt;
    } else if (tag) tag.remove();
  }

  // sfera magica: le lettere della parola si accendono una dopo l'altra
  function onHint(m) {
    if (!m.path || !S.tileEls.length) return;
    SFX.play('magic');
    m.path.forEach((i, k) => {
      setTimeout(() => {
        const el = S.tileEls[i];
        if (!el) return;
        el.classList.add('hint');
        const c = FX.center(el);
        FX.burst(c.x, c.y, { count: 6, speed: 3, colors: ['#A37CF0', '#FFD43B', '#FFF4D6'], shapes: ['star'], size: 7 });
      }, 300 + k * 260);
    });
    setTimeout(() => S.tileEls.forEach((el) => el.classList.remove('hint')), 300 + m.path.length * 260 + 2600);
  }

  // ---------------------------------------------------------------- effetti degli oggetti
  function onFx(m) {
    const r = S.room;
    if (!r || !r.game) return;
    if (m.type === 'spawn') {
      announce(ITEM_SVG[m.item.type], t('spawnMsg', { item: t('in_' + m.item.type) }), 'gold');
      SFX.play('announce');
      setTimeout(() => {
        const el = S.tileEls[m.item.cell];
        if (!el) return;
        const c = FX.center(el);
        FX.burst(c.x, c.y, { count: 18, speed: 5.5, colors: ['#FFD43B', '#FFF4D6', '#FF6B9A'], shapes: ['star'], size: 8 });
      }, 60);
      return;
    }
    if (m.type === 'expire') {
      const el = S.itemEls.get(m.item.id);
      if (el) {
        S.itemEls.delete(m.item.id);
        const tile = el.closest('.tile');
        if (tile) tile.classList.remove('has-item');
        el.classList.add('poof');
        const c = FX.center(el);
        FX.burst(c.x, c.y, { count: 10, speed: 3, colors: ['#FFF4D6', '#C9B98F'], shapes: ['circle'], size: 8, gravity: -0.02 });
        setTimeout(() => el.remove(), 460);
        SFX.play('poof');
      }
      return;
    }

    // qualcuno ha preso un dolcetto
    const mine = m.by === r.you;
    const svg = ITEM_SVG[m.type];
    const chip = (id) => document.querySelector(`#g-players .opp[data-id="${id}"]`);
    const from = m.cell != null && S.tileEls[m.cell] ? tileCenter(m.cell) : FX.center($('#g-board'));
    const itemEl = m.cell != null ? takeItemEl(m.cell) : null;
    if (itemEl) itemEl.remove();
    const dest = mine ? $('#g-score') : chip(m.by);
    if (dest) {
      FX.flyTo(from, dest, svg, { duration: 800, midScale: 1.8, endScale: 0.5 }).then(() => {
        const target = mine ? $('#g-score') : chip(m.by);
        if (!target) return;
        FX.kick(target, 'bump', 450);
        const c = FX.center(target);
        FX.burst(c.x, c.y, { count: 14, speed: 4.5, shapes: ['star', 'circle'] });
      });
    }
    FX.burst(from.x, from.y, { count: 24, speed: 7, shapes: ['star', 'candy', 'circle'] });

    const vars = { name: m.name, n: m.amount, target: m.targetName };
    // messaggio: "Hai preso…" per chi lo prende, "X ti ha…" per chi lo subisce, "X ha…" per gli altri
    let key = mine ? 'fxs_' + m.type : 'fx_' + m.type;
    let cls = mine ? 'good' : '';
    if (!mine && ['ice', 'choc', 'tornado'].includes(m.type)) { key = 'fx_' + m.type + '_me'; cls = m.type === 'ice' ? 'cold' : 'bad'; }
    if (m.type === 'magnet') {
      if (!m.targetName) return;
      if (m.target === r.you) { key = 'fx_magnet_me'; cls = 'bad'; }
    }
    announce(svg, t(key, vars), cls);
    if (mine) { SFX.play('item'); haptic([20, 30, 40]); }

    switch (m.type) {
      case 'candy':
        if (mine) {
          const c = FX.center($('#g-score'));
          setTimeout(() => FX.burst(c.x, c.y, { count: 26, speed: 7, shapes: ['candy'], colors: ['#FF6B9A', '#FFD43B', '#5AD1FF', '#A37CF0'], size: 12 }), 700);
          setTimeout(() => FX.floatText(c.x, c.y + 30, `+${m.amount}`, 'big'), 750);
        }
        break;
      case 'lollipop':
        if (mine) {
          FX.splash('×2', 'pink', 1100);
          FX.flash('rgba(255,143,184,.35)');
        }
        break;
      case 'ice':
        if (!mine && S.me && S.me.inGame) {
          SFX.play('freeze');
          haptic([30, 60, 30]);
        }
        break;
      case 'choc':
        if (!mine && S.me && S.me.inGame) {
          SFX.play('splat');
          setTimeout(() => announce(CHOC_BLOB, t('wipeHint'), 'bad'), 900);
        }
        break;
      case 'magnet': {
        const victimEl = m.target === r.you ? $('#g-score') : chip(m.target);
        const thiefEl = mine ? $('#g-score') : chip(m.by);
        if (victimEl && thiefEl) {
          const vc = FX.center(victimEl);
          for (let k = 0; k < Math.max(1, m.amount); k++) {
            FX.flyTo(vc, thiefEl, COIN, { delay: k * 110, duration: 650, lift: -60, endScale: 0.5 });
          }
          setTimeout(() => SFX.play('coin'), 300);
          setTimeout(() => SFX.play('coin'), 650);
        }
        if (m.target === r.you) {
          FX.kick($('#g-score'), 'hurt', 450);
          const c = FX.center($('#g-score'));
          FX.floatText(c.x, c.y + 30, `-${m.amount}`, 'bad big');
          haptic([40, 40, 40]);
        }
        break;
      }
      case 'ball':
        if (!mine) SFX.play('magic');
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- selezione e parola
  function centerOf(i) {
    const n = S.size;
    const gap = 3.5;
    const cell = (100 - (n - 1) * gap) / n;
    return { x: (i % n) * (cell + gap) + cell / 2, y: Math.floor(i / n) * (cell + gap) + cell / 2 };
  }

  function currentWord() {
    if (S.typed) return S.typed;
    return S.cells ? S.path.map((i) => S.cells[i]).join('') : '';
  }

  function renderPath() {
    const p = S.path;
    const set = new Set(p);
    const last = p[p.length - 1];
    S.tileEls.forEach((el, i) => {
      el.classList.toggle('sel', set.has(i));
      el.classList.toggle('last', i === last);
    });
    if (S.linksEl) {
      let outer = '', inner = '';
      for (let k = 1; k < p.length; k++) {
        const a = centerOf(p[k - 1]), b = centerOf(p[k]);
        const x1 = a.x + (b.x - a.x) * 0.34, y1 = a.y + (b.y - a.y) * 0.34;
        const x2 = a.x + (b.x - a.x) * 0.66, y2 = a.y + (b.y - a.y) * 0.66;
        const d = `x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"`;
        outer += `<line class="lo" ${d}/>`;
        inner += `<line class="li" ${d}/>`;
      }
      S.linksEl.innerHTML = outer + inner;
    }
    setBubble();
  }

  // tessera appena aggiunta: piccolo salto
  function pickTile(i) {
    const el = S.tileEls[i];
    if (el) FX.kick(el, 'pick', 300);
  }

  let bubbleTimer = null;
  function setBubble(kind, text) {
    const b = $('#g-bubble');
    const w = $('#g-word');
    if (kind) {
      S.feedback = { kind, text, until: Date.now() + 1200 };
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => setBubble(), 1250);
      b.className = 'bubble';
      void b.offsetWidth; // riavvia l'animazione
    }
    const word = currentWord();
    let cls, txt;
    if (word) {
      txt = word.toUpperCase();
      cls = S.typed && !S.path.length ? 'typing-bad' : '';
    } else if (S.feedback && S.feedback.until > Date.now()) {
      cls = S.feedback.kind;
      txt = S.feedback.text;
    } else {
      cls = 'empty';
      txt = '• • •';
    }
    b.className = `bubble ${cls}${txt.length > 9 ? ' long' : ''}`;
    w.textContent = txt;
  }

  function flashTiles(path, kind) {
    path.forEach((i, k) => {
      const el = S.tileEls[i];
      if (!el) return;
      el.classList.remove('flash-ok', 'flash-bad');
      el.style.setProperty('--d', kind === 'ok' ? `${k * 45}ms` : '0ms');
      void el.offsetWidth;
      el.classList.add('flash-' + kind);
      setTimeout(() => el.classList.remove('flash-' + kind), 560 + k * 45);
    });
  }

  function reactAvatar(kind) {
    const a = $('#g-avatar');
    a.classList.remove('happy', 'sad');
    void a.offsetWidth;
    a.classList.add(kind);
  }

  function clearPath() {
    S.path = [];
    S.typed = '';
    renderPath();
  }

  function resetCombo() {
    S.combo = 0;
    $('#g-combo').hidden = true;
  }

  function fail(reason, path, vars) {
    renderPath();
    flashTiles(path, 'bad');
    setBubble('bad', t('r_' + reason, vars));
    reactAvatar('sad');
    haptic([18, 40, 18]);
    SFX.play(reason === 'taken' ? 'taken' : 'bad');
    FX.kick($('#g-board'), 'bad-shake', 420);
    resetCombo();
  }

  function submit() {
    if (!canPlay()) return;
    const typed = S.typed;
    const path = S.path.slice();
    const word = currentWord();
    S.path = [];
    S.typed = '';
    if (!word) { renderPath(); return; }
    if (typed && !findPath(S.cells, S.size, typed, false)) return fail('notOnBoard', path);
    if (word.length < S.room.game.minLen) return fail('short', path);
    if (S.myWords.has(word)) return fail('dup', path);
    const claims = S.room.game.claims;
    if (claims) {
      const owner = claims.find((c) => c[0] === word);
      if (owner && owner[1] !== S.room.you) {
        const o = S.room.players.find((p) => p.id === owner[1]);
        return fail('taken', path, { name: o ? o.name : '?' });
      }
    }
    S.pending.set(word, path.length ? path : findPath(S.cells, S.size, word, false) || []);
    // il percorso tracciato conta per tessere d'oro e oggetti; per le parole scritte decide il server
    send(typed ? { t: 'word', w: word } : { t: 'word', w: word, p: path });
    renderPath();
  }

  function updateScoreDisplay() {
    const el = $('#g-pts');
    const to = S.me ? S.me.score : 0;
    if (to === S.shownScore) return;
    if (to < S.shownScore) FX.kick($('#g-score'), 'hurt', 450);
    else FX.kick($('#g-score'), 'bump', 450);
    FX.countUp(el, to, 450, S.shownScore);
    S.shownScore = to;
  }

  function showCombo() {
    const el = $('#g-combo');
    if (S.combo < 2) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = t('combo', { n: S.combo });
    el.classList.toggle('hot', S.combo >= 4 && S.combo < 6);
    el.classList.toggle('fire', S.combo >= 6);
    FX.kick(el, 'pop', 520);
    SFX.play('combo', S.combo);
    if (S.combo >= 3) {
      const c = FX.center(el);
      FX.burst(c.x, c.y, { count: 8 + S.combo * 2, speed: 5, colors: ['#FFD43B', '#FF8A3D', '#F0435A'], shapes: ['star'] });
    }
  }

  function onWordResult(m) {
    const path = S.pending.get(m.w) || [];
    S.pending.delete(m.w);
    if (!m.ok) {
      if (m.reason && m.reason !== 'notPlaying') fail(m.reason, path, { name: m.by });
      return;
    }
    S.myWords.set(m.w, m.pts);
    if (m.deadline) S.myDeadline = m.deadline;
    const len = m.w.length;
    flashTiles(path, 'ok');
    setBubble('ok', `${m.w.toUpperCase()} +${m.pts}${m.mult > 1 ? ` ×${m.mult}` : ''}`);
    reactAvatar('happy');
    haptic(22);
    SFX.play('ok', len);

    // scintille su ogni lettera, a onda
    path.forEach((i, k) => setTimeout(() => {
      const c = tileCenter(i);
      FX.burst(c.x, c.y, { count: k === path.length - 1 ? 14 : 5, speed: k === path.length - 1 ? 5.5 : 3.5, size: 6 });
    }, k * 45));

    // i punti volano verso il punteggio
    const from = path.length ? tileCenter(path[path.length - 1]) : FX.center($('#g-board'));
    S.scoreHoldUntil = Date.now() + 900;
    FX.flyTo(from, $('#g-score'), `+${m.pts}`, { cls: 'text', duration: 620, lift: -50, midScale: 1.4, endScale: 0.8 })
      .then(() => { S.scoreHoldUntil = 0; updateScoreDisplay(); });

    // combo: parole di fila entro 5 secondi
    const now = Date.now();
    S.combo = now - S.comboAt < 5000 ? S.combo + 1 : 1;
    S.comboAt = now;
    showCombo();

    // parole lunghe: festa
    if (len >= 8) {
      FX.splash(t('praise3'), 'gold long', 1500);
      FX.rain({ count: 90 });
      FX.flash('rgba(255,212,59,.35)');
      SFX.play('praise');
      haptic([30, 30, 30, 30, 60]);
    } else if (len === 7) {
      FX.splash(t('praise2'), 'pink', 1100);
      const c = FX.center($('#g-board'));
      FX.burst(c.x, c.y, { count: 40, speed: 9 });
      SFX.play('praise');
    } else if (len === 6) {
      FX.splash(t('praise1'), 'green small', 950);
    }
    if (m.mult > 1) {
      const c = FX.center($('#g-bubble'));
      FX.floatText(c.x, c.y - 10, `×${m.mult}`, 'gold');
      SFX.play('gold');
    }
    if (m.bonus) {
      FX.flyTo(FX.center($('#g-bubble')), $('#g-timer'), `+${m.bonus}${t('secs')}`, { cls: 'text', duration: 600 })
        .then(() => FX.kick($('#g-timer'), 'green', 450));
      SFX.play('bonus');
    }
    if (m.itemMiss) {
      setTimeout(() => {
        announce(null, t('itemMiss'), 'bad');
        S.itemEls.forEach((el) => FX.kick(el, 'wiggle', 520));
      }, 250);
    }
    renderMyWords(true);
  }

  // ---------------------------------------------------------------- input (dito, mouse, tastiera)
  function setupBoardInput() {
    const board = $('#g-board');
    const tileAt = (x, y, strict) => {
      const rect = G.rect;
      const n = S.size;
      const W = rect.width;
      // se la griglia è ruotata (tornado), riporta il punto nelle coordinate originali
      let lx = x - rect.left - W / 2;
      let ly = y - rect.top - rect.height / 2;
      if (S.rotDeg) {
        const th = (S.rotDeg * Math.PI) / 180;
        const c = Math.cos(th), s = Math.sin(th);
        const rx = lx * c + ly * s;
        const ry = -lx * s + ly * c;
        lx = rx;
        ly = ry;
      }
      lx += W / 2;
      ly += rect.height / 2;
      const gap = W * 0.035;
      const cell = (W - (n - 1) * gap) / n;
      const stepPx = cell + gap;
      const col = Math.floor((lx + gap / 2) / stepPx);
      const row = Math.floor((ly + gap / 2) / stepPx);
      if (col < 0 || row < 0 || col >= n || row >= n) return -1;
      const dx = lx - (col * stepPx + cell / 2);
      const dy = ly - (row * stepPx + cell / 2);
      // durante il trascinamento serve essere vicini al centro, così le diagonali non "agganciano" le tessere accanto
      if (strict) return Math.hypot(dx, dy) <= cell * 0.44 ? row * n + col : -1;
      return row * n + col;
    };
    const visit = (x, y) => {
      const i = tileAt(x, y, true);
      if (i < 0 || i === G.cur) return;
      G.cur = i;
      const p = S.path;
      if (p.length >= 2 && p[p.length - 2] === i) {
        p.pop();
        G.moved = true;
        G.undo = false;
        renderPath();
        return;
      }
      if (!p.includes(i) && adjacent(p[p.length - 1], i, S.size)) {
        p.push(i);
        G.moved = true;
        G.undo = false;
        renderPath();
        pickTile(i);
        haptic(6);
        SFX.play('tile', p.length);
      }
    };
    board.addEventListener('pointerdown', (e) => {
      // ghiaccio e cioccolato si toccano anche se non si può giocare
      const ice = e.target.closest && e.target.closest('.ice');
      if (ice) {
        e.preventDefault();
        tapIce(ice, e.clientX, e.clientY);
        return;
      }
      const blob = e.target.closest && e.target.closest('.choc');
      if (blob && !blob.classList.contains('wiped')) {
        e.preventDefault();
        wipeChoc(blob);
        return;
      }
      if (!canPlay() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      G.rect = board.getBoundingClientRect();
      const i = tileAt(e.clientX, e.clientY, false);
      if (i < 0) return;
      e.preventDefault();
      try { board.setPointerCapture(e.pointerId); } catch { /* */ }
      G.pid = e.pointerId;
      G.moved = false;
      G.undo = false;
      G.cur = i;
      G.lx = e.clientX;
      G.ly = e.clientY;
      S.typed = '';
      const p = S.path;
      const last = p[p.length - 1];
      if (!p.length) S.path = [i];
      else if (last === i) G.undo = true;
      else if (p.includes(i)) S.path = p.slice(0, p.indexOf(i) + 1);
      else if (adjacent(last, i, S.size)) p.push(i);
      else S.path = [i];
      renderPath();
      haptic(6);
      if (!G.undo) {
        pickTile(i);
        SFX.play('tile', S.path.length);
      }
    });
    board.addEventListener('pointermove', (e) => {
      if (e.pointerId !== G.pid) return;
      const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
      for (const ev of evs.length ? evs : [e]) {
        // interpolazione: anche con movimenti veloci non si saltano tessere
        const dx = ev.clientX - G.lx, dy = ev.clientY - G.ly;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (G.rect.width / S.size / 5)));
        for (let k = 1; k <= steps; k++) visit(G.lx + (dx * k) / steps, G.ly + (dy * k) / steps);
        G.lx = ev.clientX;
        G.ly = ev.clientY;
      }
    });
    const end = (e, cancel) => {
      if (e.pointerId !== G.pid) return;
      G.pid = null;
      if (cancel) return;
      if (G.moved) submit();
      else if (G.undo) {
        S.path.pop();
        renderPath();
      }
    };
    board.addEventListener('pointerup', (e) => end(e, false));
    board.addEventListener('pointercancel', (e) => end(e, true));
    board.addEventListener('contextmenu', (e) => e.preventDefault());

    $('#g-confirm').addEventListener('click', () => {
      FX.kick($('#g-confirm'), 'pick', 300);
      submit();
    });
    $('#g-clear').addEventListener('click', () => {
      if (S.path.length) SFX.play('pop');
      clearPath();
    });

    document.addEventListener('keydown', (e) => {
      if (S.screen !== 'game' || !canPlay()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && e.target.matches && e.target.matches('input, textarea')) return;
      if (e.key === 'Enter') { e.preventDefault(); submit(); return; }
      if (e.key === 'Escape') { clearPath(); return; }
      if (e.key === 'Backspace') {
        e.preventDefault();
        if (S.typed) {
          S.typed = S.typed.slice(0, -1);
          S.path = findPath(S.cells, S.size, S.typed, true) || [];
          renderPath();
        } else {
          S.path.pop();
          renderPath();
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (k.length === 1 && (ALPHA[S.room.game.lang] || ALPHA.en).includes(k)) {
        e.preventDefault();
        if (!S.typed && S.path.length) S.typed = currentWord();
        S.typed += k;
        S.path = findPath(S.cells, S.size, S.typed, true) || [];
        renderPath();
        if (S.path.length) pickTile(S.path[S.path.length - 1]);
        SFX.play('tile', S.typed.length);
      }
    });
  }

  // ---------------------------------------------------------------- schermata di gioco
  function renderGame(entering) {
    const r = S.room;
    const g = r.game;
    const me = S.me;
    ensureBoard();
    if (entering) {
      clearPath();
      startLoop();
      S.shownScore = me ? me.score : 0;
      $('#g-pts').textContent = String(S.shownScore);
    }
    const av = $('#g-avatar');
    const avKey = JSON.stringify(me ? me.avatar : profile.avatar);
    if (av.dataset.key !== avKey) {
      av.dataset.key = avKey;
      av.replaceChildren(avatarEl(me ? me.avatar : profile.avatar, 'idle'));
    }
    if (Date.now() > S.scoreHoldUntil) updateScoreDisplay();
    if (!$('#g-sound').firstChild) $('#g-sound').append(soundButton());
    const langName = (LANGS.find((l) => l[0] === g.lang) || ['', ''])[1];
    $('#g-info-1').textContent = t(g.mode);
    if (g.mode !== 'quake') $('#g-info-2').textContent = g.mode === 'race' ? t('goal', { n: g.target }) : `${langName} · ${g.size}×${g.size}`;
    renderItems();
    renderChoc();
    renderIce();
    renderDouble();
    applySpin();
    renderOpponents();
    renderMyWords(false);
    updateCover();
  }

  function updateCover() {
    const r = S.room;
    const me = S.me;
    const cover = $('#g-cover');
    let card = null;
    if (!me || !me.inGame) {
      card = h('div', { class: 'cover-card' }, h('p', null, t('spectating')));
    } else if (r.game.mode === 'survival' && r.phase === 'playing' && !me.alive) {
      card = h('div', { class: 'cover-card' },
        h('h3', null, t('outTitle')),
        h('p', null, t('outSub', { time: fmtTime(me.survivedMs), pts: me.score })),
        h('p', { class: 'muted small' }, t('watching')));
    }
    cover.hidden = !card;
    if (card) {
      cover.replaceChildren(card);
      if (S.path.length || S.typed) clearPath();
    }
  }

  function sortedInGame() {
    const r = S.room;
    const list = r.players.filter((p) => p.inGame);
    if (r.game.mode === 'survival') {
      list.sort((a, b) => (b.alive - a.alive) || (b.alive ? b.deadline - a.deadline : b.survivedMs - a.survivedMs) || b.score - a.score);
    } else {
      list.sort((a, b) => b.score - a.score || b.count - a.count);
    }
    return list;
  }

  function renderOpponents() {
    const r = S.room;
    const g = r.game;
    const survival = g.mode === 'survival';
    const race = g.mode === 'race';
    const now = serverNow();
    const list = sortedInGame();
    // in testa (non in Sopravvivenza): coroncina se il primo è da solo
    const leader = !survival && list.length > 1 && list[0].score > 0 && list[0].score > list[1].score ? list[0].id : null;
    S.oppEls = [];
    const bumps = [];
    const items = list.map((p) => {
      const out = survival && !p.alive && r.phase === 'playing';
      const frozen = p.frozenUntil > now;
      const spinning = p.spinUntil > now;
      const time = survival ? h('span', null, '') : null;
      const bar = survival ? h('i') : null;
      let line;
      if (survival) line = [`${p.score} ${t('pt')} · `, time];
      else if (race) line = `${p.score}/${g.target}`;
      else line = `${p.score} ${t('pt')} · ${p.count}`;
      const el = h('div', {
        class: `opp${p.id === r.you ? ' me' : ''}${out ? ' out' : ''}${p.connected ? '' : ' off'}${frozen ? ' frozen' : ''}`,
        'data-id': p.id,
      },
      p.id === leader ? h('span', { class: 'lead', html: CROWN }) : null,
      avatarEl(p.avatar),
      h('div', { class: 'info' },
        h('div', { class: 'nm' }, h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, p.name), frozen ? icon(SNOW_C, 'fxi') : null, spinning ? icon(ITEM_SVG.tornado, 'fxi') : null, p.doubleUntil > now ? '×2' : ''),
        h('div', { class: 'sc' }, line),
        survival ? h('div', { class: 'tbar' }, bar) : null,
        race ? h('div', { class: 'tbar' }, h('i', { style: { width: `${Math.min(100, (p.score / g.target) * 100)}%` } })) : null));
      if (survival) S.oppEls.push({ p, time, bar, barWrap: bar.parentNode });
      const before = S.prevScores.get(p.id);
      if (before != null && p.score > before && p.id !== r.you) bumps.push([el, p.score - before]);
      S.prevScores.set(p.id, p.score);
      return el;
    });
    // l'host può chiudere la partita in anticipo (ultimo elemento della striscia giocatori)
    if (r.hostId === r.you) {
      items.push(h('button', {
        class: 'opp end-btn', type: 'button',
        onclick: () => { if (confirm(t('endNow') + '?')) send({ t: 'end' }); },
      }, icon('<svg viewBox="0 0 5 5" width="14" height="14" shape-rendering="crispEdges"><rect width="5" height="5" fill="#f0435a"/><rect y="4" width="5" height="1" fill="#a8203a"/><rect width="5" height="1" fill="#ff9aa8"/></svg>'), t('endNow')));
    }
    $('#g-players').replaceChildren(...items);
    // gli avversari che segnano saltellano
    for (const [el, diff] of bumps) {
      FX.kick(el, 'bump', 560);
      const c = FX.center(el);
      if (c.x > 0) FX.floatText(c.x, c.y - 18, `+${diff}`);
    }
    updateOppTimers();
  }

  function updateOppTimers() {
    const r = S.room;
    if (!r || !r.game || r.game.mode !== 'survival' || !S.oppEls) return;
    const now = Math.max(serverNow(), r.game.startsAt);
    const full = r.settings.startTime * 1000 || 45000;
    for (const o of S.oppEls) {
      const remain = o.p.alive ? Math.max(0, o.p.deadline - now) : 0;
      const txt = o.p.alive || r.phase !== 'playing' ? fmtTime(remain) : 'KO';
      if (o.time.textContent !== txt) o.time.textContent = txt;
      const w = `${Math.min(100, (remain / full) * 100).toFixed(1)}%`;
      if (o.bar.style.width !== w) o.bar.style.width = w;
      o.barWrap.classList.toggle('low', remain < 10000);
    }
  }

  function renderMyWords(fresh) {
    const words = [...S.myWords.entries()].reverse();
    const countEl = $('#g-count');
    if (countEl.textContent !== String(words.length)) {
      countEl.textContent = words.length;
      if (fresh) FX.kick(countEl, 'pick', 300);
    }
    const box = $('#g-words');
    const g = S.room.game;
    // Conquista: si vedono tutte le parole già prese, colorate per giocatore
    if (g && g.claims) {
      $('#g-words-title').textContent = t('claimedWords');
      if (!g.claims.length) {
        box.replaceChildren(h('span', { class: 'empty' }, t('conquestInfo')));
        return;
      }
      const byId = new Map(S.room.players.map((p) => [p.id, p]));
      const top = g.claims[g.claims.length - 1][0];
      const isNewTop = box.dataset.top !== top;
      box.replaceChildren(...[...g.claims].reverse().map(([w, id], k) => {
        const owner = byId.get(id);
        const mine = id === S.room.you;
        const color = owner ? AV.COLORS[owner.avatar.color % AV.COLORS.length] : '#ccc';
        return h('span', { class: 'chip' + (mine ? ' mine' : '') + (k === 0 && isNewTop ? ' new' : ''), title: owner ? owner.name : '' },
          mine ? null : h('span', { class: 'dot', style: { background: color } }), w);
      }));
      box.dataset.top = top;
      if (fresh) box.scrollLeft = 0;
      return;
    }
    $('#g-words-title').textContent = t('yourWords');
    if (!words.length) {
      box.replaceChildren(h('span', { class: 'empty' }, isTouch ? t('noWords') : t('noWordsDesk')));
      return;
    }
    box.replaceChildren(...words.map(([w, pts], k) => h('span', { class: 'chip mine' + (fresh && k === 0 ? ' new' : '') },
      w, h('sup', null, '+' + pts))));
    if (fresh) box.scrollLeft = 0;
  }

  // ---------------------------------------------------------------- ciclo timer
  let loopOn = false;
  let lastSlow = 0;
  function startLoop() {
    if (loopOn) return;
    loopOn = true;
    requestAnimationFrame(loop);
  }
  function loop() {
    if (S.screen !== 'game' || !S.room || !S.room.game) {
      loopOn = false;
      document.body.classList.remove('hurry');
      return;
    }
    requestAnimationFrame(loop);
    const r = S.room;
    const g = r.game;
    const now = serverNow();
    const playing = r.phase === 'playing';

    // conto alla rovescia iniziale
    const cd = $('#g-countdown');
    let cdText = null;
    let cdCls = '';
    if (now < g.startsAt) {
      const n = Math.max(1, Math.ceil((g.startsAt - now) / 1000));
      cdText = String(n);
      cdCls = 'n' + n;
    } else if (now < g.startsAt + 800 && playing) {
      cdText = t('go');
      cdCls = 'go';
    }
    if (cdText) {
      cd.hidden = false;
      if (S.cdText !== cdText) {
        S.cdText = cdText;
        cd.replaceChildren(h('div', { class: 'count-num ' + cdCls }, cdText));
        if (cdCls === 'go') {
          SFX.play('go');
          const c = FX.center($('#g-board'));
          FX.burst(c.x, c.y, { count: 50, speed: 11 });
          FX.flash('rgba(255,255,255,.5)');
          haptic(30);
        } else {
          SFX.play('count');
          haptic(12);
        }
      }
    } else if (!cd.hidden) {
      cd.hidden = true;
      S.cdText = null;
    }

    // tempo
    let remain;
    const startRef = Math.max(now, g.startsAt);
    if (g.mode !== 'survival') remain = g.endsAt - startRef;
    else if (S.me && S.me.inGame) remain = S.me.alive || !playing ? S.myDeadline - startRef : 0;
    else remain = 0;
    const txt = fmtTime(remain);
    const timeEl = $('#g-time');
    const active = playing && S.me && S.me.inGame && (g.mode !== 'survival' || S.me.alive);
    const hurry = !!active && remain > 0 && remain <= 10000;
    if (timeEl.textContent !== txt) {
      timeEl.textContent = txt;
      if (hurry) SFX.play('tick');
    }
    $('#g-timer').classList.toggle('low', hurry);
    document.body.classList.toggle('hurry', hurry);

    // tempo finito lato client: blocca subito la selezione
    if (playing && remain <= 0 && (S.path.length || S.typed)) clearPath();

    // la combo si spegne dopo 5 secondi senza parole
    if (S.combo >= 2 && Date.now() - S.comboAt > 5000) resetCombo();

    if (now - lastSlow > 200) {
      lastSlow = now;
      updateOppTimers();
      if (g.mode === 'quake') {
        const q = g.nextQuakeAt ? Math.max(0, Math.ceil((g.nextQuakeAt - Math.max(now, g.startsAt)) / 1000)) : null;
        const info = q == null ? '' : t('quakeIn', { s: q });
        const el = $('#g-info-2');
        if (el.textContent !== info) el.textContent = info;
      }
      for (const el of S.itemEls.values()) el.classList.toggle('expiring', +el.dataset.exp - now < 3000);
      // aggiorna ❄ / 🌪 / ×2 sui giocatori quando un effetto finisce
      const fxKey = r.players.map((p) => `${p.frozenUntil > now ? 1 : 0}${p.spinUntil > now ? 1 : 0}${p.doubleUntil > now ? 1 : 0}`).join('');
      if (S.oppFxKey !== fxKey) {
        if (S.oppFxKey != null) renderOpponents();
        S.oppFxKey = fxKey;
      }
      renderIce();
      renderChoc();
      renderDouble();
      applySpin();
    }
  }

  // ================================================================ RISULTATI
  function rankPositions(rank, survival) {
    const pos = [];
    rank.forEach((p, i) => {
      const prev = rank[i - 1];
      const same = prev && (survival ? prev.survivedMs === p.survivedMs && prev.score === p.score : prev.score === p.score);
      pos.push(same ? pos[i - 1] : i + 1);
    });
    return pos;
  }

  function renderResults() {
    const r = S.room;
    const res = r.results;
    const el = $('#screen-results');
    if (!res) { el.replaceChildren(); return; }
    const isHost = r.hostId === r.you;
    const survival = res.mode === 'survival';
    const rank = res.ranking;
    const pos = rankPositions(rank, survival);
    const mine = rank.find((p) => p.id === r.you);
    const winners = rank.filter((p, i) => pos[i] === 1);
    const animate = S.resultsAnimRound !== res.round;
    S.resultsAnimRound = res.round;
    const iWon = !!mine && winners.some((p) => p.id === r.you);

    const sparkle = () => h('span', { html: SPARKLE, style: { display: 'inline-flex' } });
    const title = h('div', { class: 'results-title' }, sparkle(), t('results'), sparkle());

    // vincitore
    let winnerCard = null;
    if (rank.length) {
      const w = winners[0];
      winnerCard = h('div', { class: 'card winner' },
        h('span', { html: CROWN }),
        h('div', { class: 'row', style: { justifyContent: 'center' } }, winners.slice(0, 3).map((p) => avatarEl(p.avatar))),
        h('div', { class: 'who' },
          h('div', { class: 'nametag', style: { fontSize: '20px', padding: '4px 18px' } }, winners.map((p) => p.name).join(' & ')),
          h('span', { class: 'badge yellow', style: { fontSize: '16px', padding: '3px 14px' } }, winners.length > 1 ? t('tie') : t('wins'))),
        h('div', { class: 'muted' }, survival ? `${t('survived')} ${fmtTime(w.survivedMs)} · ${w.score} ${t('pt')}` : `${w.score} ${t('pt')} · ${w.words.length} ${t('words')}`));
    }

    // le mie statistiche (i numeri contano da zero)
    let stats = null;
    if (mine) {
      const stat = (k, v, extra, wide) => h('div', { class: 'card stat' + (wide ? ' wide' : '') }, h('div', { class: 'k' }, k), v, extra);
      const big = (v) => h('div', { class: 'v' }, icon(RAYS), h('span', { 'data-count': v }, animate ? '0' : String(v)), icon(RAYS_R));
      const myPos = pos[rank.indexOf(mine)];
      stats = h('div', { class: 'stats' },
        survival ? stat(t('survived'), h('div', { class: 'v' }, icon(RAYS), fmtTime(mine.survivedMs), icon(RAYS_R)), h('div', { class: 'rec' }, `#${myPos} / ${rank.length}`), true) : null,
        stat(t('score'), big(mine.score), survival ? null : h('div', { class: 'rec' }, `#${myPos} / ${rank.length}`)),
        stat(t('found'), big(mine.words.length), h('div', { class: 'rec' }, `${mine.words.length} / ${res.allWords.length}`)),
        stat(t('longest'), mine.longest ? longWord(mine.longest) : h('div', { class: 'v' }, '—'), null, true));
    }

    // classifica completa
    const rankCard = h('div', { class: 'card' },
      h('h2', { class: 'card-title' }, t('players')),
      h('div', { class: 'rank-list' }, rank.map((p, i) => {
        const open = S.expanded.has(p.id);
        return h('div', { class: 'rank' + (p.id === r.you ? ' me' : ''), style: { '--i': i } },
          h('button', {
            class: 'rank-head', 'aria-expanded': open ? 'true' : 'false',
            onclick: () => { if (open) S.expanded.delete(p.id); else S.expanded.add(p.id); SFX.play('click'); renderResults(); },
          },
          h('div', { class: `rank-pos p${pos[i]}` }, pos[i]),
          avatarEl(p.avatar),
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, p.name), h('div', { class: 'meta' }, `${p.words.length} ${t('words')}${p.longest ? ' · ' + p.longest.toUpperCase() : ''}`)),
          h('div', { class: 'pts' }, survival ? fmtTime(p.survivedMs) : p.score, h('small', null, survival ? `${p.score} ${t('pt')}` : t('pt')))),
          open ? h('div', { class: 'rank-words' }, p.words.length
            ? p.words.map((w) => h('span', { class: 'chip btnish others' + (w.shared ? ' shared' : '') + (S.hlWord === w.w ? ' hl' : ''), title: w.shared ? t('shared') : '', onclick: () => highlight(w.w) }, w.w, h('sup', null, '+' + w.pts)))
            : h('span', { class: 'muted small' }, '—')) : null);
      })));

    // tutte le parole + mini griglia
    const mySet = new Set(mine ? mine.words.map((w) => w.w) : []);
    const anySet = new Set(res.found);
    const total = res.allWords.length;
    const shown = S.showAll ? res.allWords : res.allWords.slice(0, 60);
    const cells = r.game ? r.game.cells : null;
    const size = r.game ? r.game.size : 4;
    const mini = cells ? h('div', { class: 'mini-board', style: { gridTemplateColumns: `repeat(${size}, 1fr)` } },
      cells.map((c) => h('div', { class: 'mt' }, letterNode(c)))) : null;
    S.miniBoard = mini;
    const wordsCard = h('div', { class: 'card' },
      h('h2', { class: 'card-title' }, t('allWords')),
      h('div', { class: 'muted small', style: { marginTop: '-6px', marginBottom: '12px' } }, t('foundOf', { found: anySet.size, total })),
      mini,
      h('div', { class: 'legend' },
        h('span', null, h('i', { class: 'mine' }), t('legendMine')),
        h('span', null, h('i', { class: 'others' }), t('legendOthers')),
        h('span', null, h('i'), t('legendNone'))),
      h('div', { class: 'all-words' }, shown.map((w) => h('span', {
        class: 'chip btnish' + (mySet.has(w) ? ' mine' : anySet.has(w) ? ' others' : '') + (S.hlWord === w ? ' hl' : ''),
        onclick: () => highlight(w),
      }, w))),
      !S.showAll && total > shown.length ? h('div', { class: 'center', style: { marginTop: '12px' } },
        h('button', { class: 'btn btn-secondary btn-small', onclick: () => { S.showAll = true; SFX.play('click'); renderResults(); } }, t('showAll', { n: total }))) : null);

    const actions = h('div', { class: 'results-actions' },
      isHost
        ? h('div', { class: 'row' },
          h('button', { class: 'btn btn-secondary', onclick: () => { SFX.play('click'); send({ t: 'lobby' }); } }, t('newGame')),
          h('button', { class: 'btn btn-primary btn-pulse', onclick: (e) => { e.currentTarget.disabled = true; SFX.play('click'); send({ t: 'start' }); } }, t('playAgain')))
        : h('div', { class: 'waiting' }, t('waitingNext'), h('span', { class: 'dots' })),
      h('div', { class: 'center' }, h('button', { class: 'btn-link', onclick: leaveRoom }, t('leave'))));

    const blocks = [title, winnerCard, stats, rankCard, wordsCard].filter(Boolean);
    blocks.forEach((b, i) => b.style.setProperty('--i', i));
    el.classList.toggle('results-anim', animate);
    el.replaceChildren(...blocks, actions);
    if (S.hlWord) paintMini();

    if (animate) {
      // festa: coriandoli, numeri che salgono, suono di vittoria
      setTimeout(() => {
        el.querySelectorAll('[data-count]').forEach((n) => FX.countUp(n, +n.dataset.count, 900, 0));
      }, 450);
      if (iWon) {
        FX.rain({ count: 170 });
        FX.splash(t('youWin'), 'gold long', 1700);
        SFX.play('win');
        haptic([40, 40, 40, 40, 120]);
      } else {
        FX.rain({ count: 60 });
        SFX.play('end');
      }
      setTimeout(() => el.classList.remove('results-anim'), 2500);
    }
  }

  // parola in tessere che resta su una riga anche se lunga
  function longWord(w) {
    const el = tileWord(w, { soft: true });
    const n = splitCells(w).length;
    el.style.flexWrap = 'nowrap';
    el.style.gap = '4px';
    el.style.paddingBottom = '6px';
    el.style.fontSize = `min(24px, calc((min(100vw, 600px) - 100px) / ${(n * 1.9).toFixed(2)}))`;
    return el;
  }

  function highlight(w) {
    S.hlWord = S.hlWord === w ? null : w;
    document.querySelectorAll('#screen-results .chip.btnish').forEach((c) => {
      c.classList.toggle('hl', !!S.hlWord && c.firstChild && c.firstChild.textContent === S.hlWord);
    });
    paintMini();
    if (S.hlWord) SFX.play('tile', Math.min(8, S.hlWord.length));
    if (S.hlWord && S.miniBoard) {
      const r = S.miniBoard.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) S.miniBoard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  function paintMini() {
    const g = S.room && S.room.game;
    if (!S.miniBoard || !g || !g.cells) return;
    const path = S.hlWord ? findPath(g.cells, g.size, S.hlWord, false) || [] : [];
    const set = new Set(path);
    [...S.miniBoard.children].forEach((el, i) => el.classList.toggle('on', set.has(i)));
  }

  // ================================================================ pubblicità
  // Il server dice cosa mostrare (/api/config): AdSense, un banner proprio o lo spazio segnaposto.
  // Il banner vive fuori dalle schermate e non viene ricreato a ogni aggiornamento; in partita è nascosto.
  let CONFIG = { ads: {} };
  let adsenseLoaded = false;
  function renderAd() {
    const slot = $('#ad-slot');
    const a = (CONFIG && CONFIG.ads) || {};
    const label = h('span', { class: 'ad-label' }, t('adLabel'));
    if (a.adsenseClient && a.adsenseSlot) {
      if (slot.dataset.kind === 'adsense') return;
      slot.dataset.kind = 'adsense';
      if (!adsenseLoaded) {
        adsenseLoaded = true;
        const sc = document.createElement('script');
        sc.async = true;
        sc.crossOrigin = 'anonymous';
        sc.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(a.adsenseClient)}`;
        document.head.append(sc);
      }
      const ins = h('ins', {
        class: 'adsbygoogle', style: { display: 'block' }, 'data-ad-client': a.adsenseClient, 'data-ad-slot': a.adsenseSlot,
        'data-ad-format': 'auto', 'data-full-width-responsive': 'true',
      });
      slot.replaceChildren(h('div', { class: 'ad-box' }, label, ins));
      slot.hidden = false;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* bloccato */ }
      return;
    }
    if (a.image) {
      slot.dataset.kind = 'image';
      const img = h('img', { src: a.image, alt: a.text || 'Sponsor', loading: 'lazy' });
      slot.replaceChildren(h('div', { class: 'ad-box' }, label,
        a.link ? h('a', { href: a.link, target: '_blank', rel: 'noopener sponsored' }, img) : img));
    } else {
      slot.dataset.kind = 'placeholder';
      slot.replaceChildren(h('div', { class: 'ad-box' }, label,
        h('div', { class: 'ad-placeholder' }, h('strong', null, t('adPlaceholder')), h('span', null, t('adPlaceholderSub')))));
    }
    slot.hidden = false;
  }

  // ================================================================ avvio
  fetch('/api/config').then((r) => r.json()).then((c) => { if (c) CONFIG = c; }).catch(() => {}).finally(renderAd);
  applyStatic();
  addFloaties();
  setupBoardInput();
  connect();
  // se non arriva risposta dal server mostra comunque la home
  setTimeout(() => { if (!S.screen) render(); }, 900);
})();
