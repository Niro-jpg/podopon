/* GeoGoGo: client. Connessione, stanza, partita (bandiere, forme, mappa), risultati. */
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
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function haptic(p) { try { if (isTouch && navigator.vibrate) navigator.vibrate(p); } catch { /* */ } }

  // stessa normalizzazione del server (serve solo ai suggerimenti)
  function norm(s) {
    let w = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    w = w.replace(/&/g, ' and ').replace(/['’`´]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    return w.replace(/^(the|il|lo|la|le|l) /, '').replace(/\bst\b/g, 'saint');
  }
  function suggest(list, input, max) {
    const q = norm(input);
    if (q.length < 2) return [];
    const a = [], b = [];
    for (const name of list) {
      const n = norm(name);
      if (n.startsWith(q) || n.split(' ').some((w) => w.length > 2 && w.startsWith(q))) a.push(name);
      else if (n.includes(q)) b.push(name);
    }
    return a.concat(b).slice(0, max);
  }

  // ================================================================ lingua dell'interfaccia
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
    if (G && G.map) G.map.setLabels(mapLabels());
  }
  const mapLabels = () => ({ zoomIn: t('zoomIn'), zoomOut: t('zoomOut'), reset: t('resetView'), map: t('mapAlt') });

  // ================================================================ profilo
  const NAMES = {
    it: ['Volpe', 'Gufo', 'Panda', 'Koala', 'Lontra', 'Riccio', 'Polpo', 'Pinguino', 'Delfino', 'Falco', 'Lince', 'Tigre'],
    en: ['Fox', 'Owl', 'Panda', 'Koala', 'Otter', 'Hedgehog', 'Octopus', 'Penguin', 'Dolphin', 'Falcon', 'Lynx', 'Tiger'],
  };
  const randomName = () => { const l = NAMES[uiLang] || NAMES.en; return l[Math.floor(Math.random() * l.length)]; };
  let token = store.get('gg-token', null, true);
  if (!token) { token = randomToken(); store.set('gg-token', token, true); }
  let profile = store.get('zg-profile', null);
  if (!profile || typeof profile !== 'object' || !profile.avatar) profile = { name: randomName(), avatar: AV.random() };
  const saveProfile = () => store.set('zg-profile', profile);
  saveProfile();
  function ensureName() {
    profile.name = String(profile.name || '').trim().slice(0, 16);
    if (!profile.name) profile.name = randomName();
    saveProfile();
  }

  const BASE = (location.pathname.match(/^\/play\/[^/]+/) || ['/play/geogogo'])[0];
  function urlCode() {
    const m = location.pathname.match(new RegExp('^' + BASE + '/r/([A-Za-z]{3,8})/?$'));
    return m ? m[1].toUpperCase() : null;
  }
  const DEMO = new URLSearchParams(location.search).get('demo');

  // ================================================================ stato
  const S = {
    room: null, me: null, screen: null, offset: 0, bestRtt: Infinity, helloDone: false, pendingAction: null,
    q: null, rev: null, qApplied: null, revApplied: -1, flagUrl: null, flagUrlRev: null,
    shownScore: 0, xUntil: new Map(), prevBad: new Map(), prevAns: new Map(),
    lastSec: -1, goneFor: -1, countNum: -1, clickSeq: 0, clicks: new Map(), mapData: null, names: null,
    resultsFor: null, joinCode: urlCode(), sugg: [], suggIdx: -1, cdUntil: 0,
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
    if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; }
    return false;
  }
  function sendAction(a) {
    if (DEMO) return;
    if (S.helloDone && send(a)) return;
    S.pendingAction = a;
  }
  document.addEventListener('visibilitychange', () => { if (!DEMO && !document.hidden && (!ws || ws.readyState > 1)) connect(); });
  window.addEventListener('online', () => { if (!DEMO && (!ws || ws.readyState > 1)) connect(); });
  function syncClock() {
    let n = 0;
    const go = () => { if (n++ < 5 && send({ t: 'ping', c: Date.now() })) setTimeout(go, 250); };
    go();
  }
  setInterval(() => { S.bestRtt *= 1.25; send({ t: 'ping', c: Date.now() }); }, 15000);
  function showBanner(on) {
    clearTimeout(bannerTimer);
    const b = $('#conn-banner');
    if (!on) { b.hidden = true; return; }
    bannerTimer = setTimeout(() => {
      if (S.room) { b.textContent = t('reconnecting'); b.hidden = false; }
    }, 1200);
  }

  function onMessage(m) {
    switch (m.t) {
      case 'pong': {
        const now = Date.now();
        const rtt = now - m.c;
        if (rtt <= S.bestRtt) { S.bestRtt = rtt; S.offset = m.s + rtt / 2 - now; }
        break;
      }
      case 'hello':
        S.helloDone = true;
        showBanner(false);
        if (S.room) S.room = null; // il server non ci conosce più (es. riavvio)
        if (S.pendingAction) { send(S.pendingAction); S.pendingAction = null; }
        render();
        break;
      case 'room':
        S.helloDone = true;
        showBanner(false);
        onRoom(m);
        break;
      case 'q':
        S.q = m;
        S.mask = m.mask || null;
        S.full = m.full || null;
        S.prevMask = null;
        syncQuestion();
        break;
      case 'hint':
        if (S.q && S.q.n === m.n) { S.mask = m.mask; renderHint(true); if (S.me && !S.me.a) SFX.play('spawn'); }
        break;
      case 'leaderboard':
        onLeaderboard(m);
        break;
      case 'rev':
        S.rev = m;
        syncReveal();
        break;
      case 'res':
        onAnswerResult(m);
        break;
      case 'click':
        onClickResult(m);
        break;
      case 'error': {
        const key = { roomNotFound: 'roomNotFound', roomFull: 'roomFull' }[m.code] || 'serverError';
        toast(t(key), true);
        if (m.code === 'roomNotFound') { history.replaceState(null, '', BASE + '/'); S.joinCode = null; }
        if (!S.room) { S.homeDirty = true; render(); }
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
      default: break;
    }
  }

  function onRoom(m) {
    if (S.bestRtt === Infinity) S.offset = m.now - Date.now();
    const prev = S.room;
    S.room = m;
    S.me = m.players.find((p) => p.id === m.you) || null;
    if (location.pathname !== BASE + '/r/' + m.code && !DEMO) history.replaceState(null, '', BASE + '/r/' + m.code);
    if (S.me && S.me.id === m.hostId) store.set('gg-settings', m.settings);
    roomEffects(prev, m);
    render();
  }

  // suoni ed effetti dovuti al confronto tra due istantanee
  function roomEffects(prev, m) {
    if (!prev || prev.code !== m.code) return;
    if (prev.phase === 'lobby' && m.players.length > prev.players.length) SFX.play('join');
    if (m.phase === 'question' || m.phase === 'reveal' || m.phase === 'countdown') {
      for (const p of m.players) {
        const before = prev.players.find((x) => x.id === p.id);
        if (!before || p.id === m.you || prev.n !== m.n) continue;
        if (p.bad > (before.bad || 0)) {
          S.xUntil.set(p.id, performance.now() + 800);
          setTimeout(() => { if (S.room) renderStrip(); }, 850);
        }
        if (p.a && !before.a && m.phase === 'question') SFX.play(p.rank === 0 ? 'coin' : 'pop');
      }
    }
    if (prev.phase !== 'results' && m.phase === 'results') S.resultsFor = m.code + ':' + Date.now();
  }

  // ================================================================ schermate
  function show(name) {
    for (const s of ['home', 'lobby', 'game', 'results']) $('#screen-' + s).hidden = s !== name;
    document.body.classList.toggle('in-game', name === 'game');
    document.documentElement.classList.toggle('in-game', name === 'game');
    if (S.screen !== name) window.scrollTo(0, 0);
    S.screen = name;
  }

  function render() {
    applyStatic();
    const r = S.room;
    if (!r) {
      if (S.screen !== 'home' || S.homeDirty || !$('#screen-home').firstChild) { show('home'); renderHome(); }
      return;
    }
    if (r.phase === 'lobby') { show('lobby'); renderLobby(); }
    else if (r.phase === 'results') { show('results'); renderResults(); }
    else if (S.me && S.me.inGame) { show('game'); ensureGame(); syncQuestion(); syncReveal(); updateGame(); }
    else { show('lobby'); renderLobby(); }
  }

  // ---------------------------------------------------------------- toast
  function toast(msg, err) {
    const el = h('div', { class: 'toast' + (err ? ' err' : '') }, msg);
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 2600);
  }
  function announce(msg) { $('#announce').textContent = msg; }

  // ---------------------------------------------------------------- editor del personaggio
  const CHEV_L = '<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"><path d="M10 2 4 8l6 6" stroke="currentColor" stroke-width="3" fill="none"/></svg>';
  const CHEV_R = '<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"><path d="M6 2l6 6-6 6" stroke="currentColor" stroke-width="3" fill="none"/></svg>';
  const DICE = '<svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true"><rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="4.5" y="4.5" width="2" height="2" fill="currentColor"/><rect x="9.5" y="9.5" width="2" height="2" fill="currentColor"/><rect x="9.5" y="4.5" width="2" height="2" fill="currentColor"/><rect x="4.5" y="9.5" width="2" height="2" fill="currentColor"/></svg>';

  // replaceChildren con filtro: un null non deve diventare il testo "null"
  function fill(el, ...kids) { el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false)); }

  function avatarEl(av) { return h('span', { class: 'avatar', html: AV.svg(av) }); }

  function avatarEditor() {
    const stage = h('div', { class: 'avatar' });
    const draw = (bump) => {
      stage.innerHTML = AV.svg(profile.avatar);
      if (bump) {
        FX.kick(stage, 'bump', 300);
        const c = FX.center(stage);
        FX.burst(c.x, c.y, { count: 12, speed: 5, colors: [AV.COLORS[profile.avatar.color % AV.COLORS.length], '#ffd43b', '#fff4d6'], shapes: ['rect', 'star'], size: 7 });
        SFX.play('pop');
      }
    };
    const swatches = h('div', { class: 'swatches' });
    const renderSwatches = () => {
      swatches.replaceChildren(...AV.COLORS.map((c, i) => h('button', {
        class: 'swatch' + (profile.avatar.color === i ? ' on' : ''), style: { background: c }, type: 'button',
        'aria-label': `${t('color')} ${i + 1}`, onclick: () => { profile.avatar.color = i; changed(); },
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
      h('div', { class: 'editor-stage' }, stage, dice),
      swatches,
      h('div', { class: 'editor-rows' }, row('eyes'), row('mouth'), row('acc')));
  }

  function nameField(onEnter) {
    const inp = h('input', {
      class: 'input', maxlength: '16', value: profile.name || '', autocomplete: 'nickname', enterkeyhint: 'done', spellcheck: 'false', id: 'f-name', 'aria-label': t('yourName'),
    });
    inp.addEventListener('input', () => { profile.name = inp.value; saveProfile(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { inp.blur(); if (onEnter) onEnter(); } });
    return h('div', { class: 'name-field' }, h('label', { class: 'field-label', for: 'f-name' }, t('yourName')), inp);
  }

  // ---------------------------------------------------------------- home
  function renderHome() {
    S.homeDirty = false;
    const el = $('#screen-home');
    const code = S.joinCode;
    const join = (c) => { ensureName(); sendAction({ t: 'join', code: c, profile }); };
    const codeInp = h('input', { class: 'input code-input', maxlength: '8', placeholder: 'ABCD', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': t('joinCode') });
    codeInp.addEventListener('input', () => { codeInp.value = codeInp.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    const doJoin = () => { if (codeInp.value.length >= 3) join(codeInp.value); };
    codeInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
    fill(el,
      h('div', { class: 'logo', 'aria-label': 'GeoGoGo' }, h('span', { class: 'b1' }, 'Geo'), h('span', { class: 'b2' }, 'Go'), h('span', { class: 'b3' }, 'Go')),
      h('p', { class: 'tagline' }, t('tagline')),
      code ? h('div', { class: 'panel' },
        h('div', { class: 'h-title' }, t('invited', { code })),
        h('button', { class: 'btn btn-mint btn-big btn-block', onclick: () => join(code) }, t('joinRoom', { code })),
        h('button', { class: 'btn-link', onclick: () => { S.joinCode = null; history.replaceState(null, '', BASE + '/'); renderHome(); } }, t('createOwn'))) : null,
      h('div', { class: 'panel' }, avatarEditor(), nameField(() => { if (code) join(code); })),
      code ? null : h('div', { class: 'panel' },
        h('div', { class: 'h-title' }, t('soloTitle')),
        h('p', { style: { marginBottom: '14px' } }, t('soloInfo')),
        h('div', { class: 'seg', style: { marginBottom: '16px' } }, ['flags', 'shape', 'find', 'mix'].map((m) => h('button', {
          class: 'btn btn-yellow btn-small', type: 'button', style: { marginBottom: '0' },
          onclick: () => { ensureName(); SFX.play('click'); sendAction({ t: 'solo', mode: m, lang: uiLang, profile }); },
        }, t('mode_' + m)))),
        h('button', { class: 'btn btn-cyan btn-small', type: 'button', onclick: () => openLeaderboard('flags') }, t('leaderboard'))),
      code ? null : h('div', { class: 'panel' },
        h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => { ensureName(); sendAction({ t: 'create', profile, settings: store.get('gg-settings', null) || { lang: uiLang === 'it' ? 'it' : 'en' } }); } }, t('create')),
        h('div', { class: 'field-label join-row' }, t('joinTitle')),
        h('div', { class: 'row' }, codeInp, h('button', { class: 'btn btn-cyan', onclick: doJoin }, t('join')))),
      h('div', { class: 'panel' },
        h('div', { class: 'h-title' }, t('how')),
        h('ul', { class: 'how' }, ['how1', 'how2', 'how3', 'how4'].map((k) => h('li', null, t(k))))));
  }

  // ---------------------------------------------------------------- lobby
  function shareLink(link) {
    if (isTouch && navigator.share) {
      navigator.share({ title: 'GeoGoGo', text: t('shareText'), url: link }).catch(() => {});
      return;
    }
    const fallback = () => {
      const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
      ta.value = link;
      document.body.append(ta);
      ta.select();
      try { document.execCommand('copy'); toast(t('linkCopied')); } catch { toast(link); }
      ta.remove();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(link).then(() => toast(t('linkCopied')), fallback);
    else fallback();
  }

  function seg(key, values, label, cur, canEdit) {
    return h('div', { class: 'seg', role: 'group' }, values.map((v) => h('button', {
      class: 'opt', type: 'button', 'aria-pressed': String(cur === v), disabled: !canEdit,
      onclick: () => { SFX.play('click'); sendAction({ t: 'settings', settings: { [key]: v } }); },
    }, label(v))));
  }

  function renderLobby() {
    const r = S.room;
    const el = $('#screen-lobby');
    const isHost = r.hostId === r.you;
    const link = `${location.origin}${BASE}/r/${r.code}`;
    const s = r.settings;
    const playing = r.phase !== 'lobby';
    const prof = h('div', { class: 'plist' }, r.players.map((p) => {
      const kids = h('div', { class: 'mini' });
      if (isHost && p.id !== r.you) {
        kids.append(
          h('button', { class: 'mini-btn', type: 'button', title: t('makeHost'), 'aria-label': `${t('makeHost')}: ${p.name}`, onclick: () => sendAction({ t: 'host', id: p.id }) }, '♛'),
          h('button', { class: 'mini-btn', type: 'button', title: t('kick'), 'aria-label': `${t('kick')}: ${p.name}`, onclick: () => sendAction({ t: 'kick', id: p.id }) }, 'x'));
      }
      return h('div', { class: 'pcard' + (p.id === r.you ? ' me' : '') + (p.connected ? '' : ' off') },
        avatarEl(p.avatar),
        h('div', { class: 'pn' },
          h('div', { class: 'nm' }, p.name),
          h('div', { class: 'sub' }, p.id === r.hostId ? h('span', { class: 'crown' }, t('hostTag').toUpperCase()) : null, p.id === r.you ? ` ${t('you')}` : '', p.connected ? '' : ` ${t('away')}`),
          kids.children.length ? kids : null));
    }));
    fill(el,
      h('div', { class: 'panel code-box' },
        h('div', { class: 'field-label' }, t('roomCode')),
        h('div', { class: 'code' }, r.code),
        h('div', { class: 'row', style: { justifyContent: 'center' } },
          h('button', { class: 'btn btn-cyan', onclick: () => shareLink(link) }, t('invite')),
          h('button', { class: 'btn', onclick: () => { if (confirm(t('leaveConfirm'))) sendAction({ t: 'leave' }); } }, t('leave')))),
      playing ? h('div', { class: 'banner' }, t('inProgress', { n: r.n || 1, total: r.total || '?' })) : null,
      r.players.length === 1 && !playing ? h('div', { class: 'note' }, t('soloNote')) : null,
      h('div', { class: 'panel' }, h('div', { class: 'h-title' }, `${t('players')} (${r.players.length}/12)`), prof),
      h('div', { class: 'panel' },
        h('div', { class: 'h-title' }, t('settings')),
        h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('mode')), seg('mode', ['flags', 'shape', 'find', 'mix'], (v) => t('mode_' + v), s.mode, isHost && !playing),
          h('div', { class: 'muted', style: { marginTop: '8px' } }, t('modeLong_' + s.mode))),
        h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('region')), seg('region', ['world', 'europe', 'americas', 'africa', 'asia', 'oceania'], (v) => t('region_' + v), s.region, isHost && !playing)),
        h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('lang')), seg('lang', ['en', 'it'], (v) => t('lang_' + v), s.lang, isHost && !playing)),
        h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('questions')), seg('questions', [10, 15, 20], (v) => String(v), s.questions, isHost && !playing)),
        h('div', { class: 'setting' }, h('div', { class: 'field-label' }, t('seconds')), seg('seconds', [10, 15, 20, 30], (v) => String(v), s.seconds, isHost && !playing))),
      isHost && !playing
        ? h('button', { class: 'btn btn-mint btn-big btn-block', onclick: () => { SFX.play('click'); sendAction({ t: 'start' }); } }, t('start'))
        : (!playing ? h('p', { class: 'muted', style: { textAlign: 'center' } }, t('waitingHost')) : null));
  }

  // ---------------------------------------------------------------- risultati
  const fmtSec = (ms) => (ms ? (ms / 1000).toFixed(1) + 's' : '–');
  function renderResults() {
    if (S.room.results && S.room.results.ranked) return renderRanked();
    const r = S.room;
    const el = $('#screen-results');
    const res = r.results || { rows: [], total: 0 };
    const byId = new Map(r.players.map((p) => [p.id, p]));
    const rows = res.rows.filter((x) => byId.has(x.id));
    const isHost = r.hostId === r.you;
    const podium = rows.slice(0, 3);
    const order = podium.length === 3 ? [1, 0, 2] : podium.length === 2 ? [1, 0] : [0];
    const first = rows[0] && byId.get(rows[0].id);
    const key = r.code + ':' + (res.rows.map((x) => x.id + x.score).join('|'));
    const fresh = S.resultsKey !== key;
    S.resultsKey = key;
    fill(el,
      h('div', { class: 'win-title' }, rows.length > 1 && first ? t('winner', { name: first.name }) : t('soloResult')),
      h('div', { class: 'podium' + (podium.length === 1 ? ' one' : '') }, order.map((i) => {
        const row = podium[i];
        const p = byId.get(row.id);
        return h('div', { class: `pod p${i + 1}` }, avatarEl(p.avatar), h('div', { class: 'nm' }, p.name), h('div', { class: 'sc' }, String(row.score)), h('div', { class: 'block' }, String(i + 1)));
      })),
      h('div', { class: 'panel table-wrap' },
        h('table', { class: 'table' },
          h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, t('colPlayer')), h('th', null, t('colCorrect')), h('th', null, t('colTime')), h('th', null, t('colScore')))),
          h('tbody', null, rows.map((row, i) => {
            const p = byId.get(row.id);
            return h('tr', { class: p.id === r.you ? 'me' : '' },
              h('td', null, String(i + 1)),
              h('td', null, h('div', { class: 'nmc' }, avatarEl(p.avatar), h('span', null, p.name))),
              h('td', null, `${row.correct}/${res.total}`), h('td', null, fmtSec(row.avgMs)), h('td', null, String(row.score)));
          })))),
      h('div', { class: 'res-actions' },
        isHost ? h('button', { class: 'btn btn-mint btn-big btn-block', onclick: () => sendAction({ t: 'start' }) }, t('playAgain')) : h('p', { class: 'muted', style: { textAlign: 'center' } }, t('waitHostAgain')),
        isHost ? h('button', { class: 'btn btn-block', onclick: () => sendAction({ t: 'lobby' }) }, t('backToRoom')) : null,
        h('button', { class: 'btn btn-block btn-small', onclick: () => { if (confirm(t('leaveConfirm'))) sendAction({ t: 'leave' }); } }, t('leave'))));
    if (fresh) {
      const mine = rows.findIndex((x) => x.id === r.you);
      SFX.play(mine === 0 ? 'win' : 'end');
      if (mine === 0 || rows.length === 1) setTimeout(() => FX.rain({ count: 60 }), 200);
    }
  }

  // classifica: righe con la mia evidenziata
  function lbTable(top) {
    if (!top.length) return h('p', { class: 'muted', style: { textAlign: 'center', padding: '10px' } }, t('lbEmpty'));
    return h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('tbody', null, top.map((e, i) => h('tr', { class: e.me ? 'me' : '' },
      h('td', null, String(i + 1)),
      h('td', null, h('div', { class: 'nmc' }, avatarEl(e.avatar || {}), h('span', null, e.name))),
      h('td', null, t('lbCorrect', { n: e.correct })),
      h('td', null, String(e.score)))))));
  }

  function renderRanked() {
    const r = S.room;
    const el = $('#screen-results');
    const res = r.results;
    const rk = res.ranked;
    const row = res.rows[0] || { score: 0, correct: 0 };
    const key = r.code + ':' + row.score + ':' + rk.total;
    const fresh = S.resultsKey !== key;
    S.resultsKey = key;
    const isHost = r.hostId === r.you;
    fill(el,
      rk.record ? h('div', { class: 'record' }, t('newRecord')) : null,
      h('div', { class: 'win-title' }, t('yourScore')),
      h('div', { class: 'big-score' }, String(row.score)),
      h('p', { class: 'rank-line' }, rk.rank ? t('rankOf', { rank: rk.rank, total: rk.total }) : t('rankOutside', { n: 100 }), ' · ', t('lbCorrect', { n: row.correct + '/' + res.total })),
      !rk.record && rk.best != null ? h('p', { class: 'muted', style: { textAlign: 'center' } }, t('yourBest', { n: rk.best })) : null,
      h('div', { class: 'panel', style: { marginTop: '18px' } }, h('div', { class: 'h-title' }, t('lbTitle') + ' · ' + t('mode_' + rk.mode)), lbTable(rk.top)),
      h('div', { class: 'res-actions' },
        isHost ? h('button', { class: 'btn btn-mint btn-big btn-block', onclick: () => sendAction({ t: 'start' }) }, t('playAgain')) : null,
        h('button', { class: 'btn btn-block', onclick: () => sendAction({ t: 'leave' }) }, t('home'))));
    if (fresh) {
      SFX.play(rk.record ? 'win' : 'end');
      if (rk.record) {
        setTimeout(() => { FX.rain({ count: 70 }); FX.splash(t('newRecord'), 'small', 1600); }, 200);
      }
    }
  }

  // pannello della classifica globale (dalla home)
  let lbMode = 'flags';
  function openLeaderboard(mode) {
    lbMode = mode;
    let modal = $('#lb-modal');
    if (!modal) {
      modal = h('div', { id: 'lb-modal', class: 'modal', role: 'dialog', 'aria-modal': 'true' });
      modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
      document.body.append(modal);
    }
    renderLbModal(null);
    if (!DEMO) sendAction({ t: 'leaderboard', mode });
  }
  function renderLbModal(data) {
    const modal = $('#lb-modal');
    if (!modal) return;
    fill(modal, h('div', { class: 'panel modal-card' },
      h('div', { class: 'h-title' }, t('leaderboard')),
      h('div', { class: 'seg', role: 'tablist', style: { marginBottom: '14px' } }, ['flags', 'shape', 'find', 'mix'].map((m) => h('button', {
        class: 'opt', type: 'button', role: 'tab', 'aria-pressed': String(m === lbMode),
        onclick: () => { lbMode = m; renderLbModal(null); sendAction({ t: 'leaderboard', mode: m }); },
      }, t('mode_' + m)))),
      data ? h('div', null,
        data.rank ? h('p', { class: 'rank-line', style: { marginBottom: '8px' } }, t('yourRank') + ': ' + t('rankOf', { rank: data.rank, total: data.total })) : null,
        lbTable(data.top)) : h('p', { class: 'muted dots' }, ''),
      h('button', { class: 'btn btn-block', onclick: () => modal.remove() }, t('close'))));
  }
  function onLeaderboard(m) {
    if (m.mode === lbMode) renderLbModal(m);
  }

  // ================================================================ PARTITA
  let G = null; // elementi della schermata di gioco (costruita una sola volta)

  async function loadAssets() {
    const [map, names] = await Promise.all([
      fetch('map.json').then((r) => r.json()),
      fetch('names.json').then((r) => r.json()),
    ]);
    S.mapData = map;
    S.names = names;
  }

  function ensureGame() {
    if (G || !S.mapData) return;
    const root = $('#screen-game');
    const el = {};
    el.leave = h('button', { class: 'icon-btn', type: 'button', style: { width: '40px', height: '40px', fontSize: '14px' }, 'aria-label': t('leaveGame'), title: t('leaveGame'), onclick: () => { if (confirm(t('leaveConfirm'))) sendAction({ t: 'leave' }); } }, 'x');
    el.n = h('span', null, '');
    el.mode = h('span', { class: 'tag' }, '');
    el.score = h('span', null, '0');
    el.bar = h('div', { class: 'fill' });
    el.sec = h('div', { class: 'sec' }, '');
    el.timebar = h('div', { class: 'timebar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, el.bar, el.sec);
    el.flagImg = h('img', { alt: t('flagAlt'), draggable: 'false' });
    el.flagbox = h('div', { class: 'flagbox' }, h('div', { class: 'flag-frame' }, el.flagImg));
    el.mapbox = h('div', { class: 'mapbox' });
    el.revImg = h('img', { alt: '' });
    el.revBig = h('div', { class: 'big' });
    el.revSmall = h('div', { class: 'small' });
    el.revMe = h('div', { class: 'small' });
    el.reveal = h('div', { class: 'reveal-card', hidden: true }, el.revImg, h('div', { class: 'rn' }, h('div', { class: 'rl' }, ''), el.revBig, el.revSmall, el.revMe));
    el.overlay = h('div', { class: 'overlay' });
    el.stage = h('div', { class: 'stage', 'data-layout': 'flag' }, el.mapbox, el.flagbox, el.reveal, el.overlay);
    el.hint = h('div', { class: 'hint', 'aria-live': 'off' });
    el.strip = h('div', { class: 'strip' });
    el.fb = h('div', { class: 'fb', 'aria-live': 'polite' });
    el.input = h('input', { class: 'input', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': t('typeHint'), placeholder: t('typeHint'), maxlength: '60' });
    el.sugg = h('div', { class: 'sugg', hidden: true, role: 'listbox' });
    el.submit = h('button', { class: 'btn btn-mint', type: 'submit' }, t('submit'));
    el.form = h('form', { class: 'answer', autocomplete: 'off' }, el.sugg, el.input, el.submit);
    el.status = h('div', { class: 'status-line' });
    el.bottom = h('div', { style: { flex: 'none', display: 'flex', flexDirection: 'column' } }, el.fb, el.form, el.status);
    root.replaceChildren(
      h('div', { class: 'g-top' }, el.leave, h('div', { class: 'g-qn' }, el.n, el.mode), h('div', { class: 'sp' }), h('div', { class: 'g-score' }, el.score, ' ', h('small', null, t('pts')))),
      el.timebar, el.stage, el.hint, el.strip, el.bottom);
    G = el;
    G.score.textContent = String(S.shownScore);

    // mappa
    G.map = GeoMap.create(S.mapData, mapLabels());
    G.mapbox.append(G.map.el);
    G.map.onTap(onMapTap);

    G.form.addEventListener('submit', (e) => { e.preventDefault(); submitTyped(G.sugg.querySelector('.on') ? G.sugg.querySelector('.on').dataset.v : G.input.value); });
    G.input.addEventListener('input', updateSuggestions);
    G.input.addEventListener('keydown', (e) => {
      const items = [...G.sugg.children];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return;
        e.preventDefault();
        S.suggIdx = (S.suggIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((b, i) => b.classList.toggle('on', i === S.suggIdx));
      } else if (e.key === 'Escape') { G.input.value = ''; updateSuggestions(); }
    });
    G.input.addEventListener('blur', () => setTimeout(() => { G.sugg.hidden = true; }, 150));
    G.input.addEventListener('focus', updateSuggestions);
  }

  // ---------------------------------------------------------------- suggerimenti
  function updateSuggestions() {
    if (!G || !S.names || !S.room) return;
    const s = S.room.qSettings || S.room.settings;
    const list = (S.names[s.lang] || S.names.en).filter((x) => s.region === 'world' || x[1] === s.region).map((x) => x[0]);
    const found = suggest(list, G.input.value, 6);
    S.suggIdx = -1;
    G.sugg.replaceChildren(...found.map((name) => h('button', {
      type: 'button', role: 'option', 'data-v': name,
      onpointerdown: (e) => { e.preventDefault(); },
      onclick: () => { G.input.value = name; submitTyped(name); },
    }, name)));
    G.sugg.hidden = found.length === 0 || document.activeElement !== G.input;
  }

  function myState() { return S.me || {}; }
  function canPlay() {
    const r = S.room;
    return !!(r && r.phase === 'question' && S.q && S.q.n === r.n && serverNow() >= S.q.startsAt && S.me && S.me.inGame && !S.me.a && !S.me.lock);
  }

  function submitTyped(text) {
    text = String(text || '').trim();
    G.sugg.hidden = true;
    if (!text || !canPlay()) return;
    if (performance.now() < S.cdUntil) return;
    sendAction({ t: 'answer', w: text });
    G.input.focus();
  }

  function onAnswerResult(m) {
    if (!G) return;
    const c = FX.center(G.input);
    if (m.ok === true) {
      G.input.value = '';
      G.sugg.hidden = true;
      if (m.full) { S.full = m.full; renderHint(false); }
      G.fb.className = 'fb ok';
      G.fb.textContent = `${t('answered')} +${m.pts}`;
      SFX.play('ok', 5);
      haptic(40);
      FX.burst(c.x, c.y, { count: 26, speed: 7, colors: FX.COLORS, shapes: ['rect', 'star'], size: 8 });
      FX.floatText(c.x, c.y - 30, `+${m.pts}`, 'big');
      if (m.rank <= 2) FX.splash(t(['first', 'second', 'third'][m.rank]), 'small', 900);
      announce(`${t('answered')} +${m.pts}`);
    } else if (m.ok === false) {
      G.fb.className = 'fb bad';
      G.fb.textContent = m.delta ? `✗ ${m.delta}` : '✗';
      SFX.play('bad');
      haptic([30, 40, 30]);
      FX.kick(G.form, 'shake', 400);
      G.form.classList.add('bad');
      setTimeout(() => G.form.classList.remove('bad'), 900);
      if (m.delta) FX.floatText(c.x, c.y - 30, String(m.delta), 'bad');
      G.input.select();
      if (m.cd) { S.cdUntil = performance.now() + m.cd; G.fb.textContent += `  ${t('cooldown')}`; }
    } else if (m.ok === null) {
      S.cdUntil = performance.now() + (m.cd || 800);
      G.fb.className = 'fb info';
      G.fb.textContent = t('cooldown');
    }
  }

  // ---------------------------------------------------------------- mappa: tocchi
  function onMapTap(tap) {
    if (!S.room || !S.q || S.q.mode !== 'find' || !canPlay() || tap.id == null) return;
    const seq = ++S.clickSeq;
    S.clicks.set(seq, tap);
    SFX.play('click');
    sendAction({ t: 'click', id: tap.id, seq });
  }
  function onClickResult(m) {
    if (!G) return;
    const tap = S.clicks.get(m.seq);
    S.clicks.delete(m.seq);
    if (!tap) return;
    if (m.ok) {
      G.map.flash(tap.id, 'ok', 2500);
      G.fb.className = 'fb ok';
      G.fb.textContent = `${t('answered')} +${m.pts}`;
      SFX.play('ok', 5);
      haptic(40);
      FX.burst(tap.cx, tap.cy, { count: 26, speed: 7, colors: FX.COLORS, shapes: ['rect', 'star'], size: 8 });
      FX.floatText(tap.cx, tap.cy - 20, `+${m.pts}`, 'big');
      if (m.rank <= 2) FX.splash(t(['first', 'second', 'third'][m.rank]), 'small', 900);
      announce(`${t('answered')} +${m.pts}`);
    } else {
      const lang = (S.room.qSettings || S.room.settings).lang;
      const name = (m.names && (m.names[lang] || m.names.en)) || '?';
      G.map.flash(tap.id, 'bad', 800);
      G.map.label(tap.x, tap.y, m.delta ? `${name} ${m.delta}` : name, 'bad');
      G.fb.className = 'fb bad';
      G.fb.textContent = `✗ ${name}${m.delta ? ' ' + m.delta : ''}`;
      SFX.play('bad');
      haptic([30, 40, 30]);
      if (m.delta) FX.floatText(tap.cx, tap.cy - 20, String(m.delta), 'bad');
    }
  }

  // ---------------------------------------------------------------- domanda e rivelazione
  function flagUrl(svg) {
    if (!svg || !svg.startsWith('<svg')) return '';
    return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  }
  const regionView = (name) => (S.mapData.views[name] || S.mapData.views.world);
  const viewRect = (v) => ({ x: v[0], y: v[1], w: v[2], h: v[3] });

  function syncQuestion() {
    const r = S.room;
    if (!G || !r || !S.q || !r.phase || S.q.n !== r.n) return;
    if (r.phase !== 'countdown' && r.phase !== 'question') return;
    const key = r.code + ':' + S.q.startsAt + ':' + S.q.n;
    if (S.qApplied === key) return;
    S.qApplied = key;
    S.revApplied = -1;
    S.rev = null;
    S.lastSec = -1;
    S.goneFor = -1;
    S.cdUntil = 0;
    if (S.flagUrl) URL.revokeObjectURL(S.flagUrl);
    S.flagUrl = S.q.flag ? flagUrl(S.q.flag) : null;
    G.flagImg.src = S.flagUrl || '';
    G.reveal.hidden = true;
    G.input.value = '';
    G.sugg.hidden = true;
    G.fb.className = 'fb';
    G.fb.textContent = '';
    G.map.clearMarks('hl'); G.map.clearMarks('ok'); G.map.clearMarks('bad'); G.map.clearRing();
    const mode = S.q.mode;
    G.stage.dataset.layout = mode === 'flags' ? 'flag' : mode === 'shape' ? 'map' : 'mapflag';
    G.stage.dataset.mode = mode;
    if (mode === 'shape') {
      G.map.mark(S.q.shape, 'hl');
      G.map.ring(S.q.shape);
      G.map.setView(G.map.focusRect(S.q.shape), false);
    } else if (mode === 'find') {
      G.map.setView(viewRect(regionView(S.q.region)), false);
    }
    G.input.placeholder = t('typeHint');
    renderHint(false);
  }

  function syncReveal() {
    const r = S.room;
    if (!G || !r || r.phase !== 'reveal' || !S.rev || S.rev.n !== r.n || S.revApplied === S.rev.n) return;
    S.revApplied = S.rev.n;
    const m = S.rev;
    const lang = (r.qSettings || r.settings).lang;
    const other = lang === 'en' ? 'it' : 'en';
    G.stage.dataset.layout = 'map';
    G.reveal.hidden = false;
    if (S.flagUrlRev) URL.revokeObjectURL(S.flagUrlRev);
    S.flagUrlRev = flagUrl(m.flag);
    G.revImg.src = S.flagUrlRev || '';
    G.revBig.textContent = m.names[lang];
    G.revSmall.textContent = m.names[other] !== m.names[lang] ? m.names[other] : '';
    G.reveal.querySelector('.rl').textContent = t('answerWas');
    const me = S.me;
    G.reveal.classList.toggle('miss', !(me && me.a));
    G.map.clearMarks('hl'); G.map.clearMarks('bad'); G.map.clearRing();
    G.map.mark(m.mapId, 'ok');
    G.map.setView(G.map.focusRect(m.mapId, 2.4), true);
    G.sugg.hidden = true;
    // numeri che salgono dalle schede dei giocatori
    setTimeout(() => {
      for (const chip of G.strip.querySelectorAll('.chip')) {
        const d = Number(chip.dataset.d);
        if (!d) continue;
        const c = FX.center(chip);
        FX.floatText(c.x, c.y, (d > 0 ? '+' : '') + d, d > 0 ? '' : 'bad');
      }
    }, 150);
    if (!(me && me.a)) SFX.play('end');
    renderStatus();
  }

  // ---------------------------------------------------------------- aggiornamento schermata
  function medal(rank) {
    return h('span', { class: 'medal ' + (rank < 3 ? 'm' + rank : 'mx') }, String(rank + 1));
  }

  function renderStrip() {
    if (!G || !S.room) return;
    const r = S.room;
    const list = r.players.filter((p) => p.inGame);
    G.strip.classList.toggle('solo', list.length <= 1);
    const reveal = r.phase === 'reveal';
    const now = performance.now();
    G.strip.replaceChildren(...list.map((p) => {
      let st;
      if (reveal) {
        const d = p.d || 0;
        st = h('span', { class: 'dl ' + (d > 0 ? 'pos' : d < 0 ? 'neg' : '') }, d ? (d > 0 ? '+' : '') + d : '0');
      } else if (p.a) st = h('span', { class: 'st' }, medal(p.rank), h('span', null, '+' + p.pts));
      else if (p.lock) st = h('span', null, '✗✗✗');
      else st = h('span', { class: 'dots' });
      const x = (S.xUntil.get(p.id) || 0) > now;
      return h('div', { class: 'chip' + (p.id === r.you ? ' me' : '') + (p.a ? ' done' : '') + (x ? ' x' : '') + (p.lock && !p.a ? ' lock' : '') + (p.connected ? '' : ' off'), 'data-d': reveal ? String(p.d || 0) : null },
        avatarEl(p.avatar),
        h('div', { class: 'cn' }, h('div', { class: 'nm' }, p.name), reveal ? h('div', { class: 'tot' }, String(p.score)) : null),
        h('div', { class: 'st' }, st),
        h('span', { class: 'xmark', 'aria-hidden': 'true', style: { fontFamily: 'sans-serif' } }, '✗'));
    }));
  }

  // lettere nascoste come in skribbl: una casella per lettera, spazi veri, numero di lettere per parola
  function renderHint(pop) {
    if (!G || !S.room) return;
    const r = S.room;
    const q = S.q && S.q.n === r.n ? S.q : null;
    if (!q || !S.mask || q.mode === 'find' || r.phase === 'reveal') { G.hint.hidden = true; return; }
    G.hint.hidden = false;
    const chars = S.full ? [...S.full] : S.mask;
    const prev = S.prevMask;
    const words = [[]];
    chars.forEach((ch, idx) => { if (ch === ' ') words.push([]); else words[words.length - 1].push({ ch, idx }); });
    G.hint.className = 'hint' + (S.full ? ' full' : '');
    G.hint.setAttribute('aria-label', S.full || chars.map((c) => c || '_').join(''));
    fill(G.hint, words.filter((w) => w.length).map((w) => {
      const letters = w.filter((x) => x.ch === null || /\p{L}/u.test(x.ch)).length;
      return h('span', { class: 'hword' },
        h('span', { class: 'slots', 'aria-hidden': 'true' }, w.map(({ ch, idx }) => {
          const fresh = pop && prev && prev[idx] === null && ch !== null;
          const isP = ch !== null && !/\p{L}/u.test(ch);
          return h('span', { class: 'slot' + (ch === null ? ' empty' : '') + (isP ? ' p' : '') + (fresh ? ' fresh' : '') }, ch === null ? '' : ch.toUpperCase());
        })),
        h('span', { class: 'cnt' }, t('hintCount', { n: letters })));
    }));
    S.prevMask = S.mask.slice();
  }

  function hearts(n) {
    return h('span', { class: 'hearts', 'aria-hidden': 'true' }, [0, 1, 2].map((i) => h('span', { class: 'heart' + (i < n ? '' : ' off') })));
  }

  function renderStatus() {
    if (!G || !S.room) return;
    const r = S.room;
    const me = S.me || {};
    const mode = (S.q && S.q.n === r.n && S.q.mode) || r.mode;
    const typing = mode === 'flags' || mode === 'shape';
    const reveal = r.phase === 'reveal';
    G.form.hidden = !(typing && !me.a && !reveal);
    G.status.hidden = !G.form.hidden;
    if (!G.status.hidden) {
      G.status.className = 'status-line';
      if (reveal) {
        const d = me.d || 0;
        G.status.className = 'status-line ' + (me.a ? 'ok' : 'bad');
        G.status.textContent = me.a ? `${t('answered')} ${d > 0 ? '+' : ''}${d}` : `${t('notAnswered')} ${d ? d : ''}`.trim();
      } else if (me.a) {
        G.status.className = 'status-line ok';
        G.status.replaceChildren(medal(me.rank), h('span', null, `${t('answered')} +${me.pts}`), h('span', { class: 'muted' }, t('waitOthers')));
      } else if (me.lock) {
        G.status.className = 'status-line bad';
        G.status.textContent = t('lockedOut');
      } else {
        G.status.replaceChildren(h('span', null, t('tapHint')), hearts(3 - (me.left || 0)));
      }
    }
  }

  function updateGame() {
    if (!G || !S.room) return;
    const r = S.room;
    const me = S.me || {};
    G.n.textContent = t('qOf', { n: r.n, total: r.total });
    G.mode.textContent = t('mode_' + (S.q && S.q.n === r.n ? S.q.mode : r.mode));
    const target = me.score || 0;
    if (target !== S.shownScore) {
      if (reduce) G.score.textContent = String(target); else FX.countUp(G.score, target, 700, S.shownScore);
      if (target > S.shownScore) FX.kick(G.score.parentElement, 'score-pop', 400);
      S.shownScore = target;
    }
    renderStrip();
    renderStatus();
    renderHint(false);
    if (r.phase !== 'reveal') G.reveal.hidden = true;
    tickUI();
  }

  // contatore e barra del tempo (anche a 60 ms)
  function tickUI() {
    if (!G || S.screen !== 'game' || !S.room) return;
    const r = S.room;
    const q = S.q && S.q.n === r.n ? S.q : null;
    const startsAt = q ? q.startsAt : r.startsAt;
    const endsAt = q ? q.endsAt : r.endsAt;
    const now = serverNow();
    // sovrapposizione: conto alla rovescia / "domanda n" prima dell'inizio
    const rem = startsAt - now;
    let ovKey = null;
    if (!q) ovKey = 'wait';
    else if (r.phase === 'countdown' && rem > 0) ovKey = 'c' + Math.max(1, Math.ceil(rem / 1000));
    else if (r.phase !== 'reveal' && rem > 0) ovKey = 'r' + r.n;
    if (ovKey) {
      G.overlay.hidden = false;
      if (S.ovKey !== ovKey) {
        S.ovKey = ovKey;
        G.overlay.className = 'overlay pop';
        if (ovKey[0] === 'c') {
          G.overlay.replaceChildren(h('div', { class: 'num' }, ovKey.slice(1)));
          SFX.play('count');
        } else if (ovKey === 'wait') G.overlay.replaceChildren(h('div', { class: 'ready dots' }));
        else G.overlay.replaceChildren(h('div', { class: 'ready' }, t('questionN', { n: r.n }), h('small', null, t('getReady'))));
      }
    } else if (!G.overlay.hidden) {
      G.overlay.hidden = true;
      S.ovKey = null;
    }
    if (!ovKey && r.phase === 'question' && S.goneFor !== r.n) {
      S.goneFor = r.n;
      SFX.play('go');
      if (q.mode !== 'find') G.input.focus();
    }
    // barra
    let frac = 1;
    let sec = '';
    if (r.phase === 'question' || r.phase === 'countdown') {
      if (now >= startsAt) frac = Math.max(0, Math.min(1, (endsAt - now) / (endsAt - startsAt)));
      const left = Math.max(0, Math.ceil((endsAt - Math.max(now, startsAt)) / 1000));
      sec = String(left);
      if (r.phase === 'question' && now >= startsAt && left !== S.lastSec) {
        if (left <= 3 && left > 0 && !(S.me && S.me.a)) SFX.play('tick');
        S.lastSec = left;
      }
    } else if (r.phase === 'reveal') {
      frac = Math.max(0, Math.min(1, ((endsAt || 0) - now) / ((endsAt || 1) - (startsAt || 0) || 1)));
      sec = '';
    }
    G.bar.style.width = (frac * 100).toFixed(1) + '%';
    G.timebar.classList.toggle('low', frac < 0.25 && r.phase !== 'reveal');
    G.timebar.classList.toggle('mid', frac >= 0.25 && frac < 0.5 && r.phase !== 'reveal');
    G.timebar.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
    G.sec.textContent = sec;
    const open = canPlay();
    G.input.disabled = !open;
    G.submit.disabled = !open;
  }
  setInterval(tickUI, 80);

  // ================================================================ barra in alto
  $('#btn-sound').addEventListener('click', () => { SFX.toggle(); applyStatic(); });
  for (const b of document.querySelectorAll('[data-lang]')) {
    b.addEventListener('click', () => {
      uiLang = b.dataset.lang;
      store.set('zg-ui', uiLang);
      SFX.play('click');
      S.homeDirty = true;
      render();
      if (G) { G.input.placeholder = t('typeHint'); G.input.setAttribute('aria-label', t('typeHint')); }
    });
  }
  SFX.onChange(() => applyStatic());

  // altezza reale con la tastiera aperta (Safari iOS non ridimensiona il layout)
  function setVh() {
    const vv = window.visualViewport;
    document.documentElement.style.setProperty('--vh', (vv ? vv.height : window.innerHeight) + 'px');
    if (document.body.classList.contains('in-game')) window.scrollTo(0, 0);
  }
  if (window.visualViewport) window.visualViewport.addEventListener('resize', setVh);
  window.addEventListener('resize', setVh);
  setVh();

  // ================================================================ demo (?demo=flags|shape|find|reveal|results|lobby)
  function startDemo(kind) {
    const now = Date.now();
    const flagSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="480" fill="#fff"/><rect width="213" height="480" fill="#009246"/><rect x="427" width="213" height="480" fill="#ce2b37"/></svg>';
    const play = S.mapData.c.filter((c) => c.p && c.b[2] > 40 && c.b[2] < 140);
    const target = play[Math.floor(play.length / 3)];
    const av = (i) => ({ color: i * 3 % 15, eyes: i % 10, mouth: (i * 2) % 10, acc: (i * 5) % 14 });
    const mk = (i, name, o) => ({ id: 'p' + i, name, avatar: av(i), connected: true, inGame: true, score: 0, ...o });
    const mode = kind === 'flags' || kind === 'find' ? kind : 'shape';
    const players = [
      mk(0, 'Fox', { score: 2840, a: 0, rank: -1, pts: 0, bad: 0, lock: 0, left: 1 }),
      mk(1, 'Owl', { score: 3120, a: 1, rank: 0, pts: 1148, bad: 0, lock: 0, left: 0 }),
      mk(2, 'Panda', { score: 2210, a: 1, rank: 1, pts: 1052, bad: 1, lock: 0, left: 0 }),
      mk(3, 'Koala', { score: 1900, a: 0, rank: -1, pts: 0, bad: 3, lock: 0, left: 2 }),
      mk(4, 'Otter', { score: 1500, a: 0, rank: -1, pts: 0, bad: 0, lock: 0, left: 0 }),
      mk(5, 'Lynx', { score: 800, a: 0, rank: -1, pts: 0, bad: 0, lock: 1, left: 3 }),
    ];
    if (kind === 'reveal') {
      players[0].a = 1; players[0].rank = 2; players[0].pts = 960;
      players.forEach((p, i) => { p.d = [960, 1148, 1052 - 25, -50, 0, -300][i]; });
    }
    if (kind === 'lobby') players.forEach((p) => { delete p.a; });
    if (kind === 'leaderboard') return demoRanked(players);
    const phase = kind === 'reveal' ? 'reveal' : kind === 'results' ? 'results' : kind === 'lobby' ? 'lobby' : 'question';
    S.offset = 0;
    S.helloDone = true;
    S.room = {
      t: 'room', code: 'DEMO', hostId: 'p0', you: 'p0', now, phase, players, n: 4, total: 10, mode,
      settings: { mode, lang: 'en', region: 'world', questions: 10, seconds: 20 },
      qSettings: { mode, lang: 'en', region: 'world', questions: 10, seconds: 20 },
      startsAt: now - 6000, endsAt: now + 14000, revealEndsAt: now + 3000,
      results: { total: 10, rows: players.map((p) => ({ id: p.id, score: p.score, correct: 3 + (p.score % 7), avgMs: 4200 + p.score % 3000, wrong: p.bad })).sort((a, b) => b.score - a.score) },
    };
    S.me = players[0];
    if (kind === 'results') { S.room.phase = 'results'; }
    S.q = { t: 'q', n: 4, total: 10, mode, startsAt: now - 6000, endsAt: now + 14000, region: 'world', flag: mode !== 'shape' ? flagSvg : undefined, shape: mode === 'shape' ? target.i : undefined };
    S.mask = mode !== 'find' ? [...'Demo land-x'].map((ch, i) => (i === 2 || i === 4 || ch === ' ' || ch === '-' ? ch : null)) : null;
    if (kind === 'reveal') S.rev = { t: 'rev', n: 4, names: { en: 'Demoland', it: 'Demolandia' }, mapId: target.i, flag: flagSvg };
    S.shownScore = players[0].score;
    render();
    if (kind === 'reveal') syncReveal();
  }

  function demoRanked(players) {
    const top = players.concat(players, players).slice(0, 14).map((p, i) => ({ name: p.name + (i > 5 ? i : ''), avatar: p.avatar, score: 11800 - i * 640, correct: 15 - Math.floor(i / 3), avgMs: 4000, me: i === 6 }));
    S.helloDone = true;
    S.room = {
      t: 'room', code: 'DEMO', hostId: 'p0', you: 'p0', now: Date.now(), phase: 'results', players: [players[0]], settings: { mode: 'flags' },
      results: { total: 15, rows: [{ id: 'p0', score: 11800 - 6 * 640, correct: 13, avgMs: 4100, wrong: 2 }], ranked: { record: true, mode: 'flags', rank: 7, total: 132, best: 7960, top } },
    };
    S.me = players[0];
    render();
    if (new URLSearchParams(location.search).get('modal')) { openLeaderboard('flags'); renderLbModal({ rank: 7, total: 132, top }); }
  }

  // ================================================================ avvio
  applyStatic();
  render();
  loadAssets().then(() => {
    if (DEMO) startDemo(DEMO);
    else {
      if (S.room) render();
    }
  }).catch(() => toast(t('serverError'), true));
  if (!DEMO) connect();
  // ridisegna l'interfaccia di gioco quando cambia la lingua dei suggerimenti
  window.GG = { S }; // utile per il debug
})();
