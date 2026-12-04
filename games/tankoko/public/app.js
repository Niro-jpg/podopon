/* TanKoKo: client. Connessione, schermate (home, stanza, partita con risultati e voto). */
import { createGame } from './game.js';
import { puIconUrl, PU_COLORS } from './render.js';
import { DEMO_MAPS as DEMO_MAPS_REF, ZMAPS as ZMAPS_REF } from './demo-maps.js';

const STR = window.I18N;
const AV = window.AVATAR;
const SFX = window.SFX;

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
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
const store = {
  get(k, def, session) {
    try { const v = (session ? sessionStorage : localStorage).getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; }
  },
  set(k, v, session) { try { (session ? sessionStorage : localStorage).setItem(k, JSON.stringify(v)); } catch { /* storage non disponibile */ } },
};
function randomToken() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}
const q = new URLSearchParams(location.search);
const DEMO = q.get('demo');
const isTouch = q.get('touch') === '1' || window.matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', isTouch);
function setVh() { document.documentElement.style.setProperty('--vh', window.innerHeight + 'px'); document.body.classList.toggle('portrait', window.innerWidth / window.innerHeight < 0.9); }
setVh();
window.addEventListener('resize', setVh);

// ================================================================ lingua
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
  document.querySelectorAll('[data-t-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.tLabel)); });
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === uiLang));
  const sb = $('#btn-sound');
  sb.textContent = SFX.enabled ? '♪ ON' : '♪ OFF';
  sb.setAttribute('aria-label', SFX.enabled ? t('soundOn') : t('soundOff'));
  sb.setAttribute('aria-pressed', String(SFX.enabled));
  const mb = $('#btn-music');
  mb.textContent = SFX.music.enabled ? 'BGM ON' : 'BGM OFF';
  mb.setAttribute('aria-label', t('musicLabel'));
  mb.setAttribute('aria-pressed', String(SFX.music.enabled));
  const pb = $('#btn-px'), lb = $('#btn-low');
  pb.textContent = t('px' + gfx.px[0].toUpperCase() + gfx.px.slice(1));
  pb.setAttribute('aria-label', t('pxLabel'));
  lb.textContent = gfx.low ? t('lowOn') : t('lowOff');
  lb.setAttribute('aria-label', t('lowLabel'));
  lb.setAttribute('aria-pressed', String(gfx.low));
}
// opzioni grafiche: dimensione del pixel (Chunky/Normal/Fine) e grafica ridotta
const gfx = Object.assign({ px: 'normal', low: false }, store.get('tk-gfx', {}));
if (!['chunky', 'normal', 'fine'].includes(gfx.px)) gfx.px = 'normal';
function applyGfx() { store.set('tk-gfx', gfx); if (S.game) S.game.R.setGfx(gfx); applyStatic(); }

// ================================================================ profilo
const NAMES = {
  it: ['Volpe', 'Gufo', 'Panda', 'Koala', 'Lontra', 'Riccio', 'Polpo', 'Pinguino', 'Falco', 'Lince', 'Tigre'],
  en: ['Fox', 'Owl', 'Panda', 'Koala', 'Otter', 'Hedgehog', 'Octopus', 'Penguin', 'Falcon', 'Lynx', 'Tiger'],
};
const randomName = () => { const l = NAMES[uiLang] || NAMES.en; return l[Math.floor(Math.random() * l.length)]; };
let token = store.get('tk-token', null, true);
if (!token) { token = randomToken(); store.set('tk-token', token, true); }
let profile = store.get('zg-profile', null);
if (!profile || typeof profile !== 'object' || !profile.avatar) profile = { name: randomName(), avatar: AV.random() };
const saveProfile = () => store.set('zg-profile', profile);
saveProfile();
function ensureName() {
  profile.name = String(profile.name || '').trim().slice(0, 16);
  if (!profile.name) profile.name = randomName();
  saveProfile();
}
const BASE = (location.pathname.match(/^\/play\/[^/]+/) || ['/play/tankoko'])[0];
function urlCode() {
  const m = location.pathname.match(new RegExp('^' + BASE + '/r/([A-Za-z]{3,8})/?$'));
  return m ? m[1].toUpperCase() : null;
}

// ================================================================ stato
const S = { room: null, me: null, screen: null, offset: 0, bestRtt: Infinity, helloDone: false, pendingAction: null, joinCode: urlCode(), game: null, overlay: null, vote: null, votes: {}, myVote: null };
const serverNow = () => Date.now() + S.offset;

// ================================================================ connessione
let ws = null, retryMs = 400, reconnectTimer = null, bannerTimer = null;
function connect() {
  if (DEMO) return;
  clearTimeout(reconnectTimer);
  const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${BASE}/ws`);
  ws = sock;
  sock.onopen = () => { retryMs = 400; send({ t: 'hello', token }); syncClock(); };
  sock.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onMessage(m); };
  sock.onclose = () => {
    if (ws !== sock) return;
    S.helloDone = false;
    showBanner(true);
    reconnectTimer = setTimeout(connect, retryMs);
    retryMs = Math.min(retryMs * 1.7, 5000);
  };
}
function send(m) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; }
function sendAction(a) {
  if (DEMO) return;
  if (S.helloDone && send(a)) return;
  S.pendingAction = a;
}
document.addEventListener('visibilitychange', () => { if (!DEMO && !document.hidden && (!ws || ws.readyState > 1)) connect(); });
window.addEventListener('online', () => { if (!DEMO && (!ws || ws.readyState > 1)) connect(); });
function syncClock() { let n = 0; const go = () => { if (n++ < 6 && send({ t: 'ping', c: Date.now() })) setTimeout(go, 200); }; go(); }
setInterval(() => { S.bestRtt *= 1.25; send({ t: 'ping', c: Date.now() }); }, 10000);
function showBanner(on) {
  clearTimeout(bannerTimer);
  const b = $('#conn-banner');
  if (!on) { b.hidden = true; return; }
  bannerTimer = setTimeout(() => { if (S.room) { b.textContent = t('reconnecting'); b.hidden = false; } }, 1200);
}

function onMessage(m) {
  switch (m.t) {
    case 'pong': {
      const now = Date.now(), rtt = now - m.c;
      if (rtt <= S.bestRtt) { S.bestRtt = rtt; S.offset = m.s + rtt / 2 - now; }
      break;
    }
    case 'hello':
      S.helloDone = true; showBanner(false);
      if (S.room) { S.room = null; leaveGame(); }
      if (S.pendingAction) { send(S.pendingAction); S.pendingAction = null; }
      render();
      break;
    case 'room': S.helloDone = true; showBanner(false); onRoom(m); break;
    case 'round': onRound(m); break;
    case 's': if (S.game) S.game.onSnapshot(m); break;
    case 'res': showResults(m); break;
    case 'vote': showVote(m); break;
    case 'votes': S.votes = m.counts; updateVotes(); break;
    case 'final': showFinal(m); break;
    case 'over': showOver(m); break;
    case 'error': {
      const key = { roomNotFound: 'roomNotFound', roomFull: 'roomFull', tooMany: 'tooMany' }[m.code] || 'serverError';
      toast(t(key), true);
      if (m.code === 'roomNotFound') { history.replaceState(null, '', BASE + '/'); S.joinCode = null; }
      if (!S.room) render();
      break;
    }
    case 'kicked': S.room = null; leaveGame(); history.replaceState(null, '', BASE + '/'); toast(t('kicked'), true); render(); break;
    case 'left': S.room = null; leaveGame(); history.replaceState(null, '', BASE + '/'); render(); break;
    default: break;
  }
}
function toast(text, err) {
  const el = h('div', { class: 'toast' + (err ? ' err' : '') }, text);
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 2800);
}

// ================================================================ stanza e schermate
function onRoom(m) {
  const prev = S.room;
  S.room = m; S.me = m.you;
  if (!prev || prev.code !== m.code) history.replaceState(null, '', `${BASE}/r/${m.code}`);
  if (prev && m.players.length > prev.players.length) SFX.play('join');
  if (m.phase === 'lobby') { if (S.screen !== 'lobby') leaveGame(); render(); } else if (S.screen !== 'game') showScreen('game');
}
function showScreen(name) {
  S.screen = name;
  for (const s of ['home', 'lobby', 'game']) $('#screen-' + s).hidden = s !== name;
  document.body.classList.toggle('in-game', name === 'game');
  document.documentElement.classList.toggle('in-game', name === 'game');
  $('#app').scrollTop = 0;
  window.scrollTo(0, 0);
  if (name === 'game') { ensureGame(); if (S.game) { S.game.start(); S.game.layoutPads(); } } else if (S.game) S.game.stop();
}
function render() {
  applyStatic();
  const r = S.room;
  if (!r) { showScreen('home'); renderHome(); return; }
  if (r.phase === 'lobby') { showScreen('lobby'); renderLobby(); } else showScreen('game');
}
function ensureGame() {
  if (S.game) return S.game;
  S.game = createGame({
    stage: $('#stage'), hud: $('#hud'), t, serverNow, send, isTouch, getLang: () => uiLang, demo: !!DEMO, getRtt: () => (isFinite(S.bestRtt) ? S.bestRtt : 80),
  });
  if (S.game) S.game.R.setGfx(gfx);
  if (!S.game) { toast('WebGL?', true); $('#stage').textContent = 'WebGL is required.'; }
  return S.game;
}
function leaveGame() {
  clearOverlay();
  if (S.game) S.game.stop();
}
function onRound(m) {
  if (S.screen !== 'game') showScreen('game');
  clearOverlay();
  const g = ensureGame();
  if (!g) return;
  g.start();
  g.layoutPads();
  g.onRound(m);
}

// ---------------------------------------------------------------- avatar
const CHEV_L = '<svg viewBox="0 0 16 16" width="18" height="18" shape-rendering="crispEdges"><path d="M10 2h2v2h-2zM8 4h2v2H8zM6 6h2v4H6zM8 10h2v2H8zM10 12h2v2h-2z" fill="currentColor"/></svg>';
const CHEV_R = '<svg viewBox="0 0 16 16" width="18" height="18" shape-rendering="crispEdges"><path d="M4 2h2v2H4zM6 4h2v2H6zM8 6h2v4H8zM6 10h2v2H6zM4 12h2v2H4z" fill="currentColor"/></svg>';
const DICE = '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><path d="M2 2h12v12H2z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 4h2v2H4zM10 4h2v2h-2zM7 7h2v2H7zM4 10h2v2H4zM10 10h2v2h-2z" fill="currentColor"/></svg>';
function avatarEl(av) { return h('span', { class: 'avatar', html: AV.svg(av) }); }
function avatarEditor() {
  const stage = h('div', { class: 'avatar' });
  const draw = () => { stage.innerHTML = AV.svg(profile.avatar); };
  const swatches = h('div', { class: 'swatches' });
  const renderSwatches = () => fill(swatches, AV.COLORS.map((c, i) => h('button', {
    class: 'swatch' + (profile.avatar.color === i ? ' on' : ''), style: { background: c }, type: 'button', 'aria-label': `${t('color')} ${i + 1}`,
    onclick: () => { profile.avatar.color = i; changed(); },
  })));
  const changed = () => { saveProfile(); draw(); renderSwatches(); SFX.play('pop'); if (S.room) sendAction({ t: 'profile', profile }); };
  const step = (key, d) => { const n = AV.COUNTS[key]; profile.avatar[key] = (((profile.avatar[key] | 0) + d) % n + n) % n; changed(); };
  const row = (key) => h('div', { class: 'editor-row' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t(key)} −`, html: CHEV_L, onclick: () => step(key, -1) }),
    h('div', { class: 'lbl' }, t(key)),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${t(key)} +`, html: CHEV_R, onclick: () => step(key, 1) }));
  draw(); renderSwatches();
  const dice = h('button', { class: 'icon-btn', type: 'button', title: t('random'), 'aria-label': t('random'), html: DICE, onclick: () => { profile.avatar = AV.random(); changed(); } });
  return h('div', { class: 'editor' }, h('div', { class: 'editor-stage' }, stage, dice), swatches, h('div', { class: 'editor-rows' }, row('eyes'), row('mouth'), row('acc')));
}
function nameField(onEnter) {
  const inp = h('input', { class: 'input', maxlength: '16', value: profile.name || '', autocomplete: 'nickname', enterkeyhint: 'done', spellcheck: 'false', id: 'f-name', 'aria-label': t('yourName') });
  inp.addEventListener('input', () => { profile.name = inp.value; saveProfile(); });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { inp.blur(); if (onEnter) onEnter(); } });
  return h('div', { class: 'name-field' }, h('label', { class: 'field-label', for: 'f-name' }, t('yourName')), inp);
}

// ---------------------------------------------------------------- home
function puLegend() {
  return h('div', { class: 'pu-list' }, ['rocket', 'triple', 'pinball', 'laser', 'shield', 'turbo', 'bigmine'].map((k) => h('div', { class: 'pu-row' }, h('img', { src: puIconUrl(k), alt: '' }), h('span', null, h('b', { style: { color: PU_COLORS[k], fontWeight: 400 } }, t('pu_' + k)), ' - ', t('pud_' + k)))));
}
function renderHome() {
  const root = $('#screen-home');
  const invited = S.joinCode;
  const codeInput = h('input', { class: 'input code-input', maxlength: '8', placeholder: 'ABCD', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': t('joinCode'), value: invited || '' });
  const join = (code) => {
    code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length < 3) { codeInput.focus(); return; }
    ensureName();
    sendAction({ t: 'join', code, profile });
  };
  codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(codeInput.value); });
  fill(root,
    h('h1', { class: 'logo' }, h('span', { class: 'b1' }, 'Tan'), h('span', { class: 'b2' }, 'Ko'), h('span', { class: 'b3' }, 'Ko')),
    h('p', { class: 'tagline' }, t('tagline')),
    invited && h('div', { class: 'panel' },
      h('div', { class: 'h-title' }, t('invited', { code: invited })),
      nameField(() => join(invited)), avatarEditor(),
      h('button', { class: 'btn btn-primary btn-big btn-block', type: 'button', onclick: () => join(invited) }, t('joinRoom', { code: invited })),
      h('button', { class: 'btn-link', type: 'button', onclick: () => { S.joinCode = null; history.replaceState(null, '', BASE + '/'); renderHome(); } }, t('createOwn'))),
    !invited && h('div', { class: 'panel' },
      nameField(), avatarEditor(),
      h('div', { class: 'home-actions' },
        h('button', { class: 'btn btn-primary btn-big btn-block', type: 'button', onclick: () => { ensureName(); sendAction({ t: 'create', profile }); } }, t('create')),
        h('div', { class: 'h-title', style: { marginTop: '10px', marginBottom: '8px' } }, t('joinTitle')),
        h('div', { class: 'row join-row' }, codeInput, h('button', { class: 'btn btn-cyan', type: 'button', onclick: () => join(codeInput.value) }, t('join'))))),
    h('div', { class: 'panel how' },
      h('div', { class: 'h-title' }, t('how')),
      h('ul', null, [1, 2, 3, 4, 5].map((i) => h('li', null, t('how' + i)))),
      puLegend()));
}

// ---------------------------------------------------------------- stanza
function seg(options, value, onPick, disabled) {
  return h('div', { class: 'seg' }, options.map(([v, label]) => h('button', {
    class: 'opt', type: 'button', 'aria-pressed': String(v === value), disabled: !!disabled, onclick: () => onPick(v),
  }, label)));
}
function renderLobby() {
  const root = $('#screen-lobby');
  const r = S.room;
  const isHost = r.hostId === S.me;
  const st = r.settings;
  const set = (patch) => { if (isHost) sendAction({ t: 'settings', settings: patch }); };
  const link = `${location.origin}${BASE}/r/${r.code}`;
  const share = async () => {
    try {
      if (navigator.share && isTouch) await navigator.share({ title: 'TanKoKo', text: t('shareText'), url: link });
      else { await navigator.clipboard.writeText(link); toast(t('linkCopied')); }
    } catch { try { await navigator.clipboard.writeText(link); toast(t('linkCopied')); } catch { toast(link); } }
  };
  const zom = st.mode === 'waves';
  const list = zom ? (Array.isArray(r.zmaps) ? r.zmaps : []) : (r.maps || []);
  const curId = zom ? st.zmap : st.map;
  const mapOpts = [['random', t('mapRandom')]].concat(list.map((m) => [m.id, m.name[uiLang] || m.name.en]));
  const mapSel = list.length ? h('select', { class: 'hl-select', disabled: !isHost, 'aria-label': t(zom ? 'zmap' : 'map'), onchange: (e) => set(zom ? { zmap: e.target.value } : { map: e.target.value }) },
    mapOpts.map(([v, l]) => h('option', { value: v, selected: v === (curId || 'random') }, l))) : null;
  const sel = list.find((m) => m.id === curId);
  const prevCv = h('canvas', { class: 'mapprev' });
  // il messaggio room non porta le griglie: se mancano si usa la copia locale (demo-maps.js)
  const prevGrid = sel && (sel.grid || ((zom ? ZMAPS_REF : DEMO_MAPS_REF)[sel.id] || {}).grid);
  if (prevGrid) drawPreview(prevCv, prevGrid, { zombie: zom, gates: sel.gates }); else prevCv.style.display = 'none';
  const humans = r.players.length;
  fill(root,
    h('div', { class: 'panel code-box' },
      h('div', { class: 'field-label' }, t('roomCode')),
      h('div', { class: 'code' }, r.code),
      h('button', { class: 'btn btn-yellow', type: 'button', onclick: share }, t('invite'))),
    h('div', { class: 'panel' },
      h('div', { class: 'h-title' }, `${t('players')} (${r.players.length})`),
      h('div', { class: 'plist' }, r.players.map((p) => h('div', { class: 'pcard' + (p.id === S.me ? ' me' : '') + (p.connected ? '' : ' off') },
        avatarEl(p.avatar),
        h('div', { class: 'pn' }, h('div', { class: 'nm' }, p.name), h('div', { class: 'sub' }, [p.id === r.hostId ? h('span', { class: 'crown' }, t('hostTag')) : null, p.id === S.me ? ' ' + t('you') : ''])),
        isHost && p.id !== S.me && h('div', { class: 'mini' },
          h('button', { class: 'mini-btn', type: 'button', title: t('makeHost'), onclick: () => sendAction({ t: 'host', id: p.id }) }, '★'),
          h('button', { class: 'mini-btn', type: 'button', title: t('kick'), onclick: () => sendAction({ t: 'kick', id: p.id }) }, '×')))))),
    h('div', { class: 'panel' },
      h('div', { class: 'h-title' }, t('settings')),
      h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('mode')), seg([['ffa', t('modeFfa')], ['waves', t('modeWaves')]], st.mode, (v) => set({ mode: v }), !isHost)),
      st.mode === 'ffa' && h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('winsTo')), seg([[3, '3'], [5, '5'], [7, '7']], st.wins, (v) => set({ wins: v }), !isHost)),
      st.mode === 'ffa' && h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('bots')),
        h('div', { class: 'rowsel' },
          h('button', { class: 'icon-btn', type: 'button', disabled: !isHost, 'aria-label': t('bots') + ' −', html: CHEV_L, onclick: () => set({ bots: Math.max(0, st.bots - 1) }) }),
          h('div', { class: 'val' }, String(st.bots)),
          h('button', { class: 'icon-btn', type: 'button', disabled: !isHost, 'aria-label': t('bots') + ' +', html: CHEV_R, onclick: () => set({ bots: Math.min(7, st.bots + 1) }) }))),
      st.mode === 'ffa' && h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('botDiff')), seg([[1, t('diff1')], [2, t('diff2')], [3, t('diff3')]], st.diff, (v) => set({ diff: v }), !isHost)),
      h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('cooldown')), seg([[500, t('secs', { n: '0.5' })], [1000, t('secs', { n: '1' })], [2000, t('secs', { n: '2' })], [3000, t('secs', { n: '3' })]], st.cd, (v) => set({ cd: v }), !isHost)),
      mapSel && h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t(zom ? 'zmap' : 'map')), mapSel, prevGrid && prevCv),
      st.mode === 'waves' && h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('ff')), seg([[false, t('off')], [true, t('on')]], st.ff, (v) => set({ ff: v }), !isHost)),
      st.mode === 'ffa' && humans < 2 && h('div', { class: 'note' }, t('botsNote')),
      st.mode === 'waves' && h('div', { class: 'note' }, t('wavesNote')),
      st.mode === 'waves' && r.best > 0 && h('div', { class: 'note' }, t('best', { n: r.best }) + (r.bestScore ? ' · ' + t('bestScore', { n: r.bestScore.toLocaleString('en-US') }) : ''))),
    h('div', { class: 'res-actions' },
      isHost ? h('button', { class: 'btn btn-primary btn-big btn-block', type: 'button', onclick: () => sendAction({ t: 'start' }) }, t('start')) : h('div', { class: 'banner' }, t('waitingHost')),
      h('button', { class: 'btn btn-block', type: 'button', onclick: () => { if (confirm(t('leaveConfirm'))) sendAction({ t: 'leave' }); } }, t('leave'))));
}

// ================================================================ sovrapposizioni di fine round / voto / fine partita
function clearOverlay() {
  S.overlay = null;
  const g = S.game;
  if (g) g.hOverlay.replaceChildren();
  clearInterval(clearOverlay.timer);
}
function setOverlay(...kids) {
  const g = ensureGame();
  if (!g) return null;
  const card = h('div', { class: 'ov-card' }, ...kids);
  g.hOverlay.replaceChildren(h('div', { class: 'ov' }, card));
  return card;
}
function scoreTable(rows, cols) {
  const sorted = rows.slice().sort((a, b) => (b.wins || 0) - (a.wins || 0) || (b.kills || 0) - (a.kills || 0));
  return h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
    h('thead', null, h('tr', null, h('th'), h('th', null, t('name')), cols.map((c) => h('th', null, t(c))))),
    h('tbody', null, sorted.map((e, i) => h('tr', { class: e.id === S.me ? 'me' : '' },
      h('td', null, String(i + 1)), h('td', null, h('div', { class: 'nmc' }, avatarEl(e.avatar || AV.random()), h('span', null, e.name))),
      cols.map((c) => h('td', null, String(e[c === 'wins' ? 'wins' : 'kills'] ?? 0))))))));
}
function showResults(m) {
  const winner = m.winner && m.scores.find((e) => e.id === m.winner);
  const title = m.draw ? t('roundDraw') : t('roundWin', { name: winner ? winner.name : '?' });
  if (m.draw) SFX.play('lose'); else SFX.play('win');
  const g = ensureGame();
  const feed = (m.feed || []).slice(-6).map((f) => h('div', null, f.c === 'wall' ? t('feedWall', { v: f.v }) : f.c === 'left' ? t('feedLeft', { v: f.v }) : (!f.k || f.k === f.v) ? t('feedSelf', { v: f.v }) : t('feedKill', { k: f.k, v: f.v })));
  setOverlay(h('div', { class: 'panel' },
    h('div', { class: 'ov-title win' }, title),
    h('div', { class: 'ov-sub' }, t('to', { n: m.target })),
    scoreTable(m.scores, ['wins', 'kills']),
    h('div', { class: 'feed-list' }, feed)),
  );
}
function drawPreview(canvas, grid, opts = {}) {
  const px = grid[0].length > 30 ? 4 : 6, w = grid[0].length, hh = grid.length;
  canvas.width = w * px; canvas.height = hh * px;
  const c = canvas.getContext('2d');
  const COL = { '#': '#e9dcba', '=': '#9fd3bd', B: '#d9783a', '~': '#2a58a8' };
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const ch = grid[y][x];
    c.fillStyle = COL[ch] || ((x + y) % 2 ? '#3a3069' : '#33295f');
    if (opts.zombie && ch === ',') c.fillStyle = '#2b3320';
    if (opts.zombie && ch === 'G') c.fillStyle = '#ffd43b';
    c.fillRect(x * px, y * px, px, px);
    if (opts.zombie && ch === 'T') { c.fillStyle = '#8a8aa8'; c.fillRect(x * px + 1, y * px + 1, px - 2, px - 2); }
    if (ch >= '1' && ch <= '8') { c.fillStyle = '#ffd43b'; c.fillRect(x * px + 1, y * px + 1, px - 2, px - 2); }
    if (ch === 'P') { c.fillStyle = '#63e6a5'; c.fillRect(x * px + 2, y * px + 2, px - 4, px - 4); }
  }
}
function showVote(m) {
  S.vote = m; S.votes = {}; S.myVote = null;
  const cards = m.cands.map((c) => {
    const cv = h('canvas');
    drawPreview(cv, c.grid);
    const el = h('button', { class: 'vcard', type: 'button', 'data-id': c.id, onclick: () => { S.myVote = c.id; sendAction({ t: 'vote', map: c.id }); SFX.play('click'); updateVotes(); } },
      cv, h('div', null, c.name[uiLang] || c.name.en), h('span', { class: 'vc' }, '0'));
    return el;
  });
  const timer = h('div', { class: 'vtimer' });
  setOverlay(h('div', { class: 'panel' }, h('div', { class: 'ov-title' }, t('voteTitle')), h('div', { class: 'ov-sub' }, t('voteHint')), h('div', { class: 'vote-grid' }, cards), timer));
  const tick = () => { timer.textContent = t('voteTimer', { n: Math.max(0, Math.ceil((m.until - serverNow()) / 1000)) }); };
  tick();
  clearInterval(clearOverlay.timer);
  clearOverlay.timer = setInterval(tick, 250);
  S.overlay = 'vote';
}
function updateVotes() {
  const g = S.game;
  if (!g || S.overlay !== 'vote') return;
  for (const el of g.hOverlay.querySelectorAll('.vcard')) {
    el.classList.toggle('on', el.dataset.id === S.myVote);
    el.querySelector('.vc').textContent = String(S.votes[el.dataset.id] || 0);
  }
}
function podium(rows) {
  const top = rows.slice(0, 3);
  const cls = ['p1', 'p2', 'p3'];
  const order = top.length >= 3 ? [1, 0, 2] : top.length === 2 ? [1, 0] : [0];
  return h('div', { class: 'podium' + (top.length === 1 ? ' one' : '') }, order.map((i) => h('div', { class: 'pod ' + cls[i] }, avatarEl(top[i].avatar || AV.random()), h('div', { class: 'nm' }, top[i].name), h('div', { class: 'sc' }, String(top[i].wins)), h('div', { class: 'block' }, String(i + 1)))));
}
function hostButtons() {
  const isHost = S.room && S.room.hostId === S.me;
  return h('div', { class: 'res-actions' },
    isHost ? h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => sendAction({ t: 'start' }) }, t('playAgain')) : h('div', { class: 'banner' }, t('waitHost')),
    isHost && h('button', { class: 'btn btn-block', type: 'button', onclick: () => sendAction({ t: 'lobby' }) }, t('backToRoom')),
    h('button', { class: 'btn btn-block btn-small', type: 'button', onclick: () => sendAction({ t: 'leave' }) }, t('leave')));
}
function showFinal(m) {
  SFX.play('win');
  setOverlay(h('div', { class: 'panel' }, h('div', { class: 'ov-title win' }, t('finalTitle', { name: m.podium[0].name })), podium(m.podium), scoreTable(m.podium, ['wins', 'kills']), hostButtons()));
}
function showOver(m) {
  SFX.play('lose');
  if (S.game && S.game.hx) S.game.hx.onOver();
  const reduceMo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rows = (m.rows || []).slice().sort((a, b) => (b.score || 0) - (a.score || 0) || b.kills - a.kills);
  const hasScore = m.score != null;
  const scoreEl = h('div', { class: 'over-score' }, '0');
  const badges = h('div', { class: 'over-badges' },
    m.newBest ? h('span', { class: 'badge' }, t('newRecord') + ' \u2014 ' + t('waveWord')) : null,
    (m.newScore || m.newBestScore) ? h('span', { class: 'badge' }, t('newRecord') + ' \u2014 ' + t('score')) : null);
  const col = (k, label) => rows.some((e) => e[k] != null) ? [k, label] : null;
  const cols = [col('kills', 'killsBy'), col('revives', 'revivesCol'), col('deaths', 'deathsCol')].filter(Boolean);
  const table = h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
    h('thead', null, h('tr', null, h('th'), h('th', null, t('name')), cols.map(([, l]) => h('th', null, t(l))))),
    h('tbody', null, rows.map((e, i) => h('tr', { class: e.id === S.me ? 'me' : '' }, h('td', null, String(i + 1)), h('td', null, h('div', { class: 'nmc' }, avatarEl(e.avatar), h('span', null, e.name))), cols.map(([k]) => h('td', null, String(e[k] ?? 0))))))));
  setOverlay(h('div', { class: 'panel over-panel' },
    h('div', { class: 'ov-title big' }, t('overTitle')),
    h('div', { class: 'over-wave' }, t('waveReachedBig', { n: m.wave })),
    hasScore && h('div', { class: 'over-scorebox' }, h('small', null, t('score')), scoreEl),
    badges,
    h('div', { class: 'ov-sub' }, m.newBest ? '' : t('best', { n: m.best }) + (m.bestScore ? ' \u00b7 ' + t('bestScore', { n: Number(m.bestScore).toLocaleString('en-US') }) : '')),
    table, hostButtons()));
  const ov = document.querySelector('#hud .ov');
  if (ov) ov.classList.add('slow');
  if (m.newBest || m.newScore || m.newBestScore) setTimeout(() => SFX.music.sting('record'), 1400);
  if (hasScore) { // conteggio del punteggio
    const target = Number(m.score) || 0, t0 = performance.now();
    const tick = () => {
      const f = reduceMo ? 1 : Math.min(1, (performance.now() - t0 - 900) / 1800);
      scoreEl.textContent = Math.round(target * Math.max(0, f)).toLocaleString('en-US');
      if (f < 1 && scoreEl.isConnected) requestAnimationFrame(tick);
    };
    tick();
  }
}

// ================================================================ avvio
for (const b of document.querySelectorAll('[data-lang]')) {
  b.addEventListener('click', () => { uiLang = b.dataset.lang; store.set('zg-ui', uiLang); render(); if (S.vote && S.overlay === 'vote') showVote(S.vote); });
}
$('#btn-px').addEventListener('click', () => { const o = ['chunky', 'normal', 'fine']; gfx.px = o[(o.indexOf(gfx.px) + 1) % 3]; applyGfx(); });
$('#btn-low').addEventListener('click', () => { gfx.low = !gfx.low; applyGfx(); });
$('#btn-sound').addEventListener('click', () => SFX.toggle());
$('#btn-music').addEventListener('click', () => SFX.music.toggle());
SFX.music.onChange(() => applyStatic());
SFX.onChange(() => applyStatic());
applyStatic();

const api = { S, t, h, fill, ensureGame, showScreen, renderLobby, showResults, showVote, showFinal, showOver, serverNow, onRound, avatarEl, applyStatic, store };
window.__tk = api;
if (DEMO) {
  import('./demo.js').then((m) => m.runDemo(DEMO, api));
} else {
  render();
  connect();
}
