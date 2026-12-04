// Logica della home PoDoPon: dati, filtri, schede, finestra di dettaglio, pubblicità.
import { t, pick, tagLabel, LANGS } from './i18n.js';

const $ = (sel, root = document) => root.querySelector(sel);
const LS_LANG = 'zg-ui';
const LS_RECENT = 'dbb-recent';

// ---------------------------------------------------------------- utilità
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function img(src, alt, cls, w, h) {
  const i = document.createElement('img');
  i.src = src; i.alt = alt || '';
  if (cls) i.className = cls;
  if (w) i.width = w;
  if (h) i.height = h;
  return i;
}
// Accetta solo percorsi interni del sito (mai URL esterni o schemi strani dall'API)
const safePath = (p, fallbackPath = '') => (typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') ? p : fallbackPath);
const safeColor = (c) => (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#63e6a5');
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function lsGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function lsSet(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* ignora */ } }

// ---------------------------------------------------------------- stato
const state = {
  lang: 'en',
  games: [],
  config: null,
  filter: 'all',
  query: '',
  loaded: false,
  failed: false,
  openId: null,
  firstRender: true,
};

function loadLang() {
  const raw = lsGet(LS_LANG);
  if (raw) {
    try {
      const v = JSON.parse(raw);
      if (LANGS.includes(v)) return v;
    } catch (e) { /* valore non valido: inglese */ }
  }
  return 'en';
}
function getRecent() {
  const raw = lsGet(LS_RECENT);
  if (!raw) return null;
  try { const v = JSON.parse(raw); return typeof v === 'string' ? v : raw; } catch (e) { return raw; }
}
function setRecent(id) { lsSet(LS_RECENT, id); }

const tr = (key, vars) => t(state.lang, key, vars);
const gameText = (g, field) => pick(g[field], state.lang);

// ---------------------------------------------------------------- toast
let toastTimer = 0;
function toast(msg) {
  const box = $('#toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2200);
}

// ---------------------------------------------------------------- testi statici (data-i18n)
function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = tr(n.dataset.i18n); });
  root.querySelectorAll('[data-i18n-aria]').forEach((n) => n.setAttribute('aria-label', tr(n.dataset.i18nAria)));
  root.querySelectorAll('[data-i18n-placeholder]').forEach((n) => n.setAttribute('placeholder', tr(n.dataset.i18nPlaceholder)));
}

function applyLang() {
  document.documentElement.lang = state.lang;
  document.title = tr('doc.title');
  const md = $('meta[name="description"]');
  if (md) md.setAttribute('content', tr('doc.desc'));
  applyI18n();
  document.querySelectorAll('.lang-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  renderAll();
}

// ---------------------------------------------------------------- dati
const liveGames = () => state.games.filter((g) => g.status === 'live');

async function fetchJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

async function loadGames() {
  state.failed = false; state.loaded = false;
  renderGrid();
  try {
    const data = await fetchJson('/api/games');
    if (!Array.isArray(data)) throw new Error('formato non valido');
    state.games = data.filter((g) => g && typeof g.id === 'string').sort((a, b) => (a.order || 0) - (b.order || 0));
    state.loaded = true;
  } catch (e) {
    state.failed = true;
  }
  renderAll();
  if (state.loaded) openFromHash();
}

async function loadConfig() {
  try { state.config = await fetchJson('/api/config'); } catch (e) { state.config = { ads: {} }; }
  renderAd();
}

// ---------------------------------------------------------------- render
function renderAll() {
  renderHero();
  renderChips();
  renderContinue();
  renderGrid();
  if (state.openId) renderDetail(state.openId);
}

function renderHero() {
  const live = liveGames();
  const n = live.length;
  $('#hero-status').textContent = n === 0 ? tr('hero.status.none') : tr(n === 1 ? 'hero.status.one' : 'hero.status.other', { n });
  const play = $('#play-now');
  const first = live[0];
  play.href = first ? safePath(first.url, '#games') : '#games';
  play.dataset.game = first ? first.id : '';
}

function filterIds() {
  const order = ['multiplayer', 'word'];
  const tags = new Set();
  let hasSoon = false;
  for (const g of state.games) {
    if (g.status === 'soon') hasSoon = true;
    (g.tags || []).forEach((tg) => { if (tg !== 'soon') tags.add(tg); });
  }
  const known = order.filter((x) => tags.has(x));
  const others = [...tags].filter((x) => !order.includes(x)).sort();
  return ['all', ...known, ...others, ...(hasSoon ? ['soon'] : [])];
}

function renderChips() {
  const box = $('#chips');
  box.replaceChildren();
  const ids = filterIds();
  if (!ids.includes(state.filter)) state.filter = 'all';
  for (const id of ids) {
    const b = el('button', 'chip', tagLabel(state.lang, id));
    b.type = 'button';
    b.dataset.filter = id;
    b.setAttribute('aria-pressed', String(id === state.filter));
    box.appendChild(b);
  }
}

function matches(g) {
  if (state.filter === 'soon') { if (g.status !== 'soon') return false; }
  else if (state.filter !== 'all' && !(g.tags || []).includes(state.filter)) return false;
  const q = state.query.trim().toLowerCase();
  if (!q) return true;
  const hay = [g.title, gameText(g, 'tagline'), ...(g.tags || []).map((x) => tagLabel(state.lang, x))].join(' ').toLowerCase();
  return hay.includes(q);
}

function badge(iconSrc, text) {
  const b = el('span', 'badge');
  if (iconSrc) b.appendChild(img(iconSrc, '', null, 24, 16));
  b.appendChild(document.createTextNode(text));
  return b;
}

function playsLabel(g) { return g.players ? tr('card.players', { n: g.players }) : ''; }

function buildCard(g, index, animate) {
  const live = g.status === 'live';
  const li = el('li', 'card' + (live ? '' : ' is-soon') + (animate ? ' pop' : ''));
  li.style.setProperty('--accent', safeColor(g.accent));
  li.style.setProperty('--i', index);
  li.dataset.id = g.id;

  const main = el('button', 'card-main');
  main.type = 'button';
  main.dataset.id = g.id;
  if (!live) main.setAttribute('aria-disabled', 'true');

  const cover = el('span', 'card-cover');
  cover.appendChild(img(safePath(g.cover, '/assets/icon-question.svg'), tr('card.coverAlt', { title: g.title }), null, 300, 200));
  const rib = el('span', 'ribbon ' + (live ? 'ribbon-new' : 'ribbon-soon'));
  if (!live) rib.appendChild(img('/assets/icon-lock.svg', '', null, 16, 16));
  rib.appendChild(document.createTextNode(tr(live ? 'card.new' : 'card.soon')));
  cover.appendChild(rib);
  main.appendChild(cover);

  main.appendChild(el('span', 'card-title', g.title));
  main.appendChild(el('span', 'card-tagline', gameText(g, 'tagline')));

  const badges = el('span', 'badges');
  if (live && g.players) badges.appendChild(badge('/assets/icon-players.svg', playsLabel(g)));
  (g.tags || []).filter((x) => x !== 'soon').forEach((x) => badges.appendChild(badge(null, tagLabel(state.lang, x))));
  main.appendChild(badges);
  li.appendChild(main);

  if (live) {
    const a = el('a', 'btn btn-mint btn-small', tr('card.play'));
    a.href = safePath(g.url, '#');
    a.setAttribute('aria-label', tr('card.playAria', { title: g.title }));
    a.dataset.play = g.id;
    li.appendChild(a);
  }
  return li;
}

function renderGrid() {
  const grid = $('#grid');
  const stateBox = $('#grid-state');
  grid.replaceChildren();
  stateBox.replaceChildren();
  if (state.failed) {
    const p = el('div', 'error-panel');
    p.setAttribute('role', 'alert');
    p.appendChild(el('h3', null, tr('error.title')));
    p.appendChild(el('p', null, tr('error.text')));
    const b = el('button', 'btn btn-primary', tr('error.retry'));
    b.type = 'button';
    b.dataset.retry = '1';
    p.appendChild(b);
    stateBox.appendChild(p);
    return;
  }
  if (!state.loaded) { stateBox.appendChild(el('p', 'empty', tr('games.loading'))); return; }
  const list = state.games.filter(matches);
  if (!list.length) { stateBox.appendChild(el('p', 'empty', tr('games.empty'))); return; }
  const animate = state.firstRender && !reduceMotion();
  list.forEach((g, i) => grid.appendChild(buildCard(g, i, animate)));
  state.firstRender = false;
}

function renderContinue() {
  const box = $('#continue');
  box.replaceChildren();
  const id = getRecent();
  const g = id && liveGames().find((x) => x.id === id);
  if (!g) { box.hidden = true; return; }
  box.hidden = false;
  box.appendChild(el('span', 'continue-label', tr('games.continue')));
  box.appendChild(img(safePath(g.cover, '/assets/icon-question.svg'), '', null, 72, 48));
  box.appendChild(el('span', 'continue-title', g.title));
  const a = el('a', 'btn btn-yellow btn-small', tr('card.play'));
  a.href = safePath(g.url, '#');
  a.setAttribute('aria-label', tr('card.playAria', { title: g.title }));
  a.dataset.play = g.id;
  box.appendChild(a);
}

// ---------------------------------------------------------------- finestra di dettaglio
const dlg = $('#detail');

function renderDetail(id) {
  const g = state.games.find((x) => x.id === id);
  if (!g) return;
  dlg.replaceChildren();
  const box = el('div', 'win-box');
  box.style.setProperty('--accent', safeColor(g.accent));

  const bar = el('div', 'win-bar');
  const title = el('h2', 'win-title', g.title);
  title.id = 'detail-title';
  const x = el('button', 'btn btn-primary win-x', 'X');
  x.type = 'button';
  x.dataset.close = '1';
  x.setAttribute('aria-label', tr('detail.close'));
  bar.append(title, x);

  const body = el('div', 'win-body');
  const cover = el('div', 'win-cover');
  cover.appendChild(img(safePath(g.cover, '/assets/icon-question.svg'), tr('card.coverAlt', { title: g.title }), null, 300, 200));
  body.appendChild(cover);
  body.appendChild(el('p', 'win-desc', gameText(g, 'description') || gameText(g, 'tagline')));

  const feats = pick(g.features, state.lang);
  if (Array.isArray(feats) && feats.length) {
    const wrap = el('div');
    wrap.appendChild(el('h3', null, tr('detail.features')));
    const ul = el('ul', 'feat');
    feats.forEach((f) => ul.appendChild(el('li', null, String(f))));
    wrap.appendChild(ul);
    body.appendChild(wrap);
  }

  const meta = el('div', 'win-meta');
  if (g.players) meta.appendChild(badge('/assets/icon-players.svg', playsLabel(g)));
  (g.tags || []).filter((tg) => tg !== 'soon').forEach((tg) => meta.appendChild(badge(null, tagLabel(state.lang, tg))));
  body.appendChild(meta);

  const actions = el('div', 'win-actions');
  const url = safePath(g.url);
  if (g.status === 'live' && url) {
    const play = el('a', 'btn btn-mint btn-big', tr('detail.play'));
    play.href = url;
    play.dataset.play = g.id;
    const copy = el('button', 'btn btn-cyan', tr('detail.copy'));
    copy.type = 'button';
    copy.dataset.copy = url;
    actions.append(play, copy);
  }
  body.appendChild(actions);

  box.append(bar, body);
  dlg.appendChild(box);
}

function openDetail(id, fromHash = false) {
  const g = state.games.find((x) => x.id === id && x.status === 'live');
  if (!g) return;
  state.openId = id;
  renderDetail(id);
  if (!dlg.open) dlg.showModal();
  if (!fromHash) history.replaceState(null, '', '#' + encodeURIComponent(id));
}

function openFromHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id && state.games.some((g) => g.id === id && g.status === 'live')) openDetail(id, true);
}

// Toglie l'#id dall'indirizzo quando la finestra si chiude
function clearHash() {
  if (location.hash && state.games.some((g) => '#' + encodeURIComponent(g.id) === location.hash)) {
    history.replaceState(null, '', location.pathname + location.search);
  }
}
function closeDetail() { state.openId = null; clearHash(); if (dlg.open) dlg.close(); }
dlg.addEventListener('close', () => { state.openId = null; clearHash(); });
// clic sullo sfondo (il dialog stesso, non il suo contenuto)
dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDetail(); });

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e2) { return false; }
  }
}

dlg.addEventListener('click', async (e) => {
  const closeBtn = e.target.closest('[data-close]');
  if (closeBtn) { closeDetail(); return; }
  const copyBtn = e.target.closest('[data-copy]');
  if (copyBtn) {
    const ok = await copyText(location.origin + copyBtn.dataset.copy);
    toast(tr(ok ? 'toast.copied' : 'toast.copyFail'));
  }
});

// ---------------------------------------------------------------- pubblicità (stessa logica del gioco)
let adsenseLoaded = false;
function renderAd() {
  const slot = $('#ad-slot');
  slot.replaceChildren();
  const ads = (state.config && state.config.ads) || {};
  if (ads.adsenseClient && ads.adsenseSlot && /^[\w-]+$/.test(ads.adsenseClient) && /^[\w-]+$/.test(ads.adsenseSlot)) {
    if (!adsenseLoaded) {
      adsenseLoaded = true;
      const s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ads.adsenseClient);
      document.head.appendChild(s);
    }
    const wrap = el('div', 'ins-wrap');
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = ads.adsenseClient;
    ins.dataset.adSlot = ads.adsenseSlot;
    ins.dataset.adFormat = 'auto';
    ins.dataset.fullWidthResponsive = 'true';
    wrap.appendChild(ins);
    slot.appendChild(wrap);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* ignora */ }
    return;
  }
  if (ads.image && /^(https?:)?\/\/|^\//.test(ads.image)) {
    const a = el('a', 'ad-link');
    a.rel = 'noopener sponsored';
    a.target = '_blank';
    if (ads.link && /^https?:\/\//i.test(ads.link)) a.href = ads.link;
    a.appendChild(img(ads.image, ads.text || 'Advertisement'));
    const lab = el('span', 'ad-label', tr('ad.label'));
    a.appendChild(lab);
    slot.appendChild(a);
    return;
  }
  const ph = el('div', 'ad-placeholder');
  const lab = el('span', 'ad-label');
  lab.dataset.i18n = 'ad.label';
  const t1 = el('strong'); t1.dataset.i18n = 'ad.title';
  const t2 = el('span'); t2.dataset.i18n = 'ad.text';
  ph.append(lab, t1, t2);
  slot.appendChild(ph);
  applyI18n(ph);
}

// ---------------------------------------------------------------- eventi
document.addEventListener('click', (e) => {
  const langBtn = e.target.closest('.lang-btn');
  if (langBtn) {
    state.lang = langBtn.dataset.lang;
    lsSet(LS_LANG, JSON.stringify(state.lang));
    applyLang();
    return;
  }
  const chip = e.target.closest('.chip');
  if (chip) {
    state.filter = chip.dataset.filter;
    renderChips();
    renderGrid();
    $(`.chip[data-filter="${state.filter}"]`)?.focus();
    return;
  }
  if (e.target.closest('[data-retry]')) { loadGames(); return; }

  const playLink = e.target.closest('[data-play]');
  if (playLink) { setRecent(playLink.dataset.play); return; }
  if (e.target.closest('#play-now')) {
    const id = e.target.closest('#play-now').dataset.game;
    if (id) setRecent(id);
    return;
  }

  const main = e.target.closest('.card-main');
  if (main) {
    const g = state.games.find((x) => x.id === main.dataset.id);
    if (!g) return;
    if (g.status === 'live') { openDetail(g.id); return; }
    const card = main.closest('.card');
    card.classList.remove('shake');
    void card.offsetWidth; // riavvia l'animazione
    card.classList.add('shake');
    card.addEventListener('animationend', () => card.classList.remove('shake'), { once: true });
    toast(tr('toast.soon'));
  }
});

$('#search').addEventListener('input', (e) => { state.query = e.target.value; renderGrid(); });
window.addEventListener('hashchange', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) { if (dlg.open) dlg.close(); return; }
  if (state.loaded) openFromHash();
});

// ---------------------------------------------------------------- avvio
async function startHero() {
  const canvas = $('#hero-canvas');
  try {
    const { initHero } = await import('./hero3d.js');
    initHero(canvas);
  } catch (e) {
    // modulo 3D non caricabile: caramella 2D
    canvas.hidden = true;
    const f = img('/assets/candy.svg', canvas.getAttribute('aria-label'), 'hero-fallback');
    $('#hero-stage').appendChild(f);
  }
}

state.lang = loadLang();
$('#year').textContent = String(new Date().getFullYear());
applyLang();
loadGames();
loadConfig();
startHero();
