/* BolognaPunk: client. Connessione, home, stanza (lobby). La schermata di gioco e' in game.js. */
(() => {
  'use strict';
  const { h, $, fill, store } = BP;
  const t = (...a) => BP.t(...a);
  const tx = (o) => BP.tx(o);
  const AV = window.AVATAR;
  const DEMO = new URLSearchParams(location.search).get('demo');
  const LONG_MIN = { 2: 17, 3: 21, 4: 21, 5: 17, 6: 21 };

  // ================================================================ profilo
  const NAMES = {
    it: ['Volpe', 'Gufo', 'Panda', 'Koala', 'Lontra', 'Riccio', 'Polpo', 'Pinguino', 'Delfino', 'Falco'],
    en: ['Fox', 'Owl', 'Panda', 'Koala', 'Otter', 'Hedgehog', 'Octopus', 'Penguin', 'Dolphin', 'Falcon'],
  };
  const randomName = () => { const l = NAMES[BP.lang] || NAMES.en; return l[Math.floor(Math.random() * l.length)]; };
  function randomToken() {
    const a = new Uint8Array(18);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let token = store.get('bp-token', null, true);
  if (!token) { token = randomToken(); store.set('bp-token', token, true); }
  let profile = store.get('zg-profile', null);
  if (!profile || typeof profile !== 'object' || !profile.avatar) profile = { name: randomName(), avatar: AV.random() };
  const saveProfile = () => store.set('zg-profile', profile);
  saveProfile();

  const BASE = (location.pathname.match(/^\/play\/[^/]+/) || ['/play/bolognapunk'])[0];
  function urlCode() {
    const m = location.pathname.match(new RegExp('^' + BASE + '/r/([A-Za-z]{3,8})/?$'));
    return m ? m[1].toUpperCase() : null;
  }

  const S = { room: null, state: null, screen: null, helloDone: false, joinCode: urlCode(), prefs: store.get('bp-prefs', { seats: 3, timer: true }), prevPhase: null };
  const me = () => (S.room ? S.room.players.find((p) => p.id === S.room.you) : null);
  const isHost = () => S.room && S.room.hostId === S.room.you;

  // ================================================================ connessione
  let ws = null, retryMs = 400, reconnectTimer = null, bannerTimer = null;
  function connect() {
    clearTimeout(reconnectTimer);
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const sock = new WebSocket(`${proto}://${location.host}${BASE}/ws`);
    ws = sock;
    sock.onopen = () => { retryMs = 400; send({ t: 'hello', token }); };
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
  document.addEventListener('visibilitychange', () => { if (!DEMO && !document.hidden && (!ws || ws.readyState > 1)) connect(); });
  window.addEventListener('online', () => { if (!DEMO && (!ws || ws.readyState > 1)) connect(); });
  function showBanner(on) {
    clearTimeout(bannerTimer);
    const b = $('#conn-banner');
    if (!on) { b.hidden = true; return; }
    bannerTimer = setTimeout(() => { b.textContent = t('reconnecting'); b.hidden = false; }, 1200);
  }

  function onMessage(m) {
    switch (m.t) {
      case 'data': BP.setData(m); render(); break;
      case 'pong': break;
      case 'hello': S.helloDone = true; showBanner(false); S.room = null; S.state = null; render(); break;
      case 'room': {
        S.helloDone = true; showBanner(false);
        const was = S.prevPhase;
        if (m.phase === 'game' && was !== 'game') { GAME.reset(); S.state = null; }
        if (m.phase === 'lobby') { GAME.reset(); S.state = null; }
        S.room = m; S.prevPhase = m.phase;
        GAME.setRoom(m);
        if (location.pathname !== BASE + '/r/' + m.code && !DEMO) history.replaceState(null, '', BASE + '/r/' + m.code);
        render();
        break;
      }
      case 'state': S.state = m; showGame(m); break;
      case 'accepted': GAME.accepted(); break;
      case 'rejected': GAME.rejected(m.code); if (m.code !== 'notYourTurn') toast(t('rej_' + m.code), true); break;
      case 'error': {
        const key = { roomNotFound: 'roomNotFound', roomFull: 'roomFull' }[m.code] || 'serverError';
        toast(t(key), true);
        if (m.code === 'roomNotFound') { history.replaceState(null, '', BASE + '/'); S.joinCode = null; }
        if (!S.room) { S.homeDirty = true; render(); }
        break;
      }
      case 'kicked': S.room = null; S.state = null; history.replaceState(null, '', BASE + '/'); toast(t('kicked'), true); render(); break;
      case 'left': S.room = null; S.state = null; GAME.reset(); history.replaceState(null, '', BASE + '/'); render(); break;
      default: break;
    }
  }

  // ================================================================ schermate
  function show(name) {
    for (const s of ['loading', 'home', 'lobby', 'game']) $('#screen-' + s).hidden = s !== name;
    document.body.classList.toggle('in-game', name === 'game');
    document.documentElement.classList.toggle('in-game', name === 'game');
    if (S.screen !== name) window.scrollTo(0, 0);
    S.screen = name;
  }
  function applyStatic() {
    document.documentElement.lang = BP.lang;
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
    document.querySelectorAll('[data-t-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.tLabel)));
    for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === BP.lang));
    const sb = $('#btn-sound');
    sb.textContent = SFX.enabled ? '♪ ON' : '♪ OFF';
    sb.setAttribute('aria-pressed', String(SFX.enabled));
  }
  function render() {
    applyStatic();
    if (!BP.D) { show('loading'); return; }
    const r = S.room;
    if (!r) { if (S.screen !== 'home' || S.homeDirty || !$('#screen-home').firstChild) { show('home'); renderHome(); S.homeDirty = false; } return; }
    if (r.phase === 'lobby') { show('lobby'); renderLobby(); return; }
    if (S.state) showGame(S.state);
  }
  function showGame(m) {
    if (!BP.D || !S.room || S.room.phase === 'lobby') return;
    show('game');
    GAME.ensure($('#screen-game'));
    GAME.onState(m);
  }

  function toast(msg, err) {
    const el = h('div', { class: 'toast' + (err ? ' err' : '') }, msg);
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 2600);
  }

  // ---------------------------------------------------------------- editor del personaggio (nome + faccina)
  function avatarEl(av) { return h('span', { class: 'avatar', html: AV.svg(av) }); }
  function avatarEditor(onChange) {
    const stage = h('div', { class: 'avatar' });
    const draw = () => { stage.innerHTML = AV.svg(profile.avatar); };
    const swatches = h('div', { class: 'swatches' });
    const renderSw = () => swatches.replaceChildren(...AV.COLORS.map((c, i) => h('button', { class: 'swatch' + (profile.avatar.color === i ? ' on' : ''), style: { background: c }, type: 'button', 'aria-label': t('color') + ' ' + (i + 1), onclick: () => { profile.avatar.color = i; changed(); } })));
    const changed = () => { saveProfile(); draw(); renderSw(); SFX.play('pop'); if (onChange) onChange(); };
    const step = (key, d) => { const n = AV.COUNTS[key]; profile.avatar[key] = (profile.avatar[key] + d + n) % n; changed(); };
    const row = (key, label) => h('div', { class: 'editor-row' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': label + ' −', onclick: () => step(key, -1) }, '<'), h('span', { class: 'lbl' }, label), h('button', { class: 'icon-btn', type: 'button', 'aria-label': label + ' +', onclick: () => step(key, 1) }, '>'));
    draw(); renderSw();
    return h('div', { class: 'editor' }, h('div', { class: 'editor-stage' }, stage,
      h('div', { class: 'editor-rows' }, row('eyes', t('eyes')), row('mouth', t('mouth')), row('acc', t('acc')))),
    swatches,
    h('button', { class: 'btn btn-small', type: 'button', onclick: () => { profile.avatar = AV.random(); changed(); } }, t('random')));
  }
  function nameInput() {
    return h('input', {
      class: 'input', maxlength: 16, value: profile.name, placeholder: t('yourName'), 'aria-label': t('yourName'),
      oninput: (e) => { profile.name = e.target.value; saveProfile(); },
      onchange: () => { profile.name = String(profile.name || '').trim().slice(0, 16) || randomName(); saveProfile(); if (S.room) send({ t: 'profile', profile: { name: profile.name } }); },
    });
  }
  function fixName() { profile.name = String(profile.name || '').trim().slice(0, 16) || randomName(); saveProfile(); }

  // ================================================================ home
  function seatRange() { const c = (BP.D && BP.D.config) || {}; const o = []; for (let i = Math.max(2, c.minPlayers || 2); i <= Math.min(6, c.maxPlayers || 6); i++) o.push(i); return o; }
  function seg(options, value, onPick, label) {
    return h('div', { class: 'seg', role: 'group', 'aria-label': label || '' }, options.map((o) => h('button', { class: 'seg-b' + (o.v === value ? ' on' : ''), type: 'button', 'aria-pressed': String(o.v === value), onclick: () => onPick(o.v) }, o.l)));
  }
  function howLong(n) {
    const races = ((BP.D.config.racesByPlayers) || {})[String(n)] || 3;
    return t('howLong', { n: races, m: LONG_MIN[n] || 20 });
  }
  function renderHome() {
    const el = $('#screen-home');
    const seats = seatRange();
    if (!seats.includes(S.prefs.seats)) S.prefs.seats = seats[1] || seats[0];
    const codeIn = h('input', { class: 'input code-input', maxlength: 8, placeholder: 'ABCD', value: S.joinCode || '', 'aria-label': t('joinCode'), oninput: (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); } });
    const prefs = () => store.set('bp-prefs', S.prefs);
    const soloBox = h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('soloTitle')),
      h('div', { class: 'field-label' }, t('seatsLabel')),
      seg(seats.map((n) => ({ v: n, l: String(n) })), S.prefs.seats, (v) => { S.prefs.seats = v; prefs(); renderHome(); }, t('seatsLabel')),
      h('p', { class: 'muted hint' }, howLong(S.prefs.seats)),
      h('div', { class: 'field-label', style: { marginTop: '14px' } }, t('timerLabel')),
      seg([{ v: true, l: t('on') }, { v: false, l: t('off') }], S.prefs.timer, (v) => { S.prefs.timer = v; prefs(); renderHome(); }, t('timerLabel')),
      h('div', { class: 'home-actions' }, h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => { fixName(); GAME.reset(); send({ t: 'solo', profile, seats: S.prefs.seats, timer: S.prefs.timer }); } }, t('playBots'))));
    const joinBox = S.joinCode
      ? h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('invited', { code: S.joinCode })), h('button', { class: 'btn btn-yellow btn-big btn-block', type: 'button', onclick: () => { fixName(); send({ t: 'join', code: S.joinCode, profile }); } }, t('joinRoom', { code: S.joinCode })),
        h('button', { class: 'btn-link', type: 'button', onclick: () => { S.joinCode = null; history.replaceState(null, '', BASE + '/'); renderHome(); } }, t('createOwn')))
      : h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('friendsTitle')),
        h('button', { class: 'btn btn-yellow btn-block', type: 'button', onclick: () => { fixName(); send({ t: 'create', profile, settings: { seats: S.prefs.seats, timer: S.prefs.timer } }); } }, t('create')),
        h('div', { class: 'row join-row' }, codeIn, h('button', { class: 'btn btn-mint', type: 'button', onclick: () => { if (codeIn.value.length < 3) return toast(t('roomNotFound'), true); fixName(); send({ t: 'join', code: codeIn.value, profile }); } }, t('join'))));
    fill(el,
      h('div', { class: 'logo' }, h('span', { class: 'b1' }, 'Bologna'), h('span', { class: 'b2' }, 'Punk'), h('span', { class: 'b3' }, ' 2027')),
      h('p', { class: 'tagline' }, t('tagline')),
      soloBox, joinBox,
      h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('yourName')), nameInput(), avatarEditor()),
      h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('how')), h('button', { class: 'btn btn-cyan', type: 'button', onclick: openHelp }, t('howOpen'))));
  }

  // ================================================================ stanza (lobby)
  function renderLobby() {
    const el = $('#screen-lobby');
    const r = S.room;
    const host = isHost();
    const url = `${location.origin}${BASE}/r/${r.code}`;
    const seatsOpts = r.seatOptions && r.seatOptions.length ? r.seatOptions : seatRange();
    const humans = r.seats.filter((s) => s.human).length;
    const seatCards = r.seats.map((s, i) => {
      const col = s.faction ? BP.factionColor(s.faction) : BP.COLORS[i % 6];
      return h('div', { class: 'seatc' + (s.human && s.playerId === r.you ? ' me' : '') + (s.bot ? ' bot' : ''), style: { '--pc': col } },
        h('span', { class: 'sc-n' }, String(i + 1)), avatarEl(s.avatar),
        h('div', { class: 'sc-info' }, h('div', { class: 'sc-name' }, s.name, s.human && s.playerId === r.hostId ? h('span', { class: 'host-tag' }, t('host')) : null, s.human && s.playerId === r.you ? h('span', { class: 'you-tag' }, t('you')) : null),
          h('div', { class: 'sc-sub muted' }, s.human ? t('human') : '🤖 ' + t('bot'))),
        s.faction ? h('span', { class: 'sc-fa', html: window.ART.emblemSVG(s.faction, 34) }) : null);
    });
    const spectators = r.players.filter((p) => !r.seats.some((s) => s.playerId === p.id));
    const mine = me();
    const takenBy = (id) => r.players.find((p) => p.faction === id && p.id !== r.you);
    const factionBox = h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('factionTitle')), h('p', { class: 'muted' }, t('factionHelp')),
      h('div', { class: 'fgrid' },
        h('button', { class: 'fbtn' + (!mine || !mine.faction ? ' on' : ''), type: 'button', onclick: () => send({ t: 'faction', id: null }) }, h('span', { class: 'fq' }, '?'), h('span', null, t('factionRandom'))),
        BP.D.factions.map((f) => {
          const tk = takenBy(f.id);
          return h('button', { class: 'fbtn' + (mine && mine.faction === f.id ? ' on' : '') + (tk ? ' taken' : ''), type: 'button', style: { '--fc': f.colour || '#a37cf0' }, 'aria-disabled': tk ? 'true' : null,
            onclick: () => { if (tk) return toast(t('factionTaken', { name: tk.name }), true); send({ t: 'faction', id: f.id }); } },
          h('span', { class: 'fe', html: window.ART.emblemSVG(f.id, 40) }), h('span', null, tx(f.name)), tk ? h('small', null, tk.name) : null);
        })),
      mine && mine.faction ? h('p', { class: 'motto' }, '“' + tx(BP.D.factionById[mine.faction].motto) + '”') : null);
    fill(el,
      h('div', { class: 'panel code-box' }, h('div', { class: 'field-label' }, t('roomCode')), h('div', { class: 'code' }, r.code),
        h('div', { class: 'row' }, h('button', { class: 'btn btn-yellow', type: 'button', onclick: () => shareLink(url) }, t('invite')), h('button', { class: 'btn', type: 'button', onclick: () => send({ t: 'leave' }) }, t('leave')))),
      h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('seatsTitle') + ' · ' + r.settings.seats), h('div', { class: 'seatlist' }, seatCards),
        host ? h('div', { class: 'row bots-row' },
          h('button', { class: 'btn btn-small', type: 'button', disabled: r.settings.seats <= Math.max(2, humans), onclick: () => send({ t: 'settings', settings: { seats: r.settings.seats - 1 } }) }, t('removeBot')),
          h('button', { class: 'btn btn-small btn-mint', type: 'button', disabled: r.settings.seats >= seatsOpts[seatsOpts.length - 1], onclick: () => send({ t: 'settings', settings: { seats: r.settings.seats + 1 } }) }, t('addBot'))) : null,
        h('p', { class: 'muted hint' }, howLong(r.settings.seats)),
        spectators.length ? h('div', { class: 'muted spec' }, t('spectators') + ': ' + spectators.map((p) => p.name).join(', ')) : null),
      factionBox,
      h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('settings')),
        h('div', { class: 'field-label' }, t('timerLabel')),
        host ? seg([{ v: true, l: t('on') }, { v: false, l: t('off') }], r.settings.timer, (v) => send({ t: 'settings', settings: { timer: v } })) : h('div', { class: 'val' }, r.settings.timer ? t('on') : t('off'))),
      h('div', { class: 'panel' }, h('div', { class: 'h-title' }, t('yourName')), nameInput(), avatarEditor(() => send({ t: 'profile', profile: { avatar: profile.avatar } }))),
      host ? h('button', { class: 'btn btn-primary btn-big btn-block', type: 'button', onclick: () => send({ t: 'start' }) }, t('start')) : h('p', { class: 'tagline' }, t('waitHost')));
  }
  async function shareLink(url) {
    try { if (navigator.share) { await navigator.share({ title: 'BolognaPunk 2027', text: t('shareText'), url }); return; } } catch { /* annullato */ }
    try { await navigator.clipboard.writeText(url); toast(t('linkCopied')); } catch { prompt(t('invite'), url); }
  }

  function openHelp() { GAME.openHelp(); }

  // ================================================================ avvio e demo
  function boot() {
    $('#btn-sound').addEventListener('click', () => { SFX.toggle(); applyStatic(); });
    $('#btn-help').addEventListener('click', openHelp);
    for (const b of document.querySelectorAll('[data-lang]')) {
      b.addEventListener('click', () => { BP.setLang(b.dataset.lang); S.homeDirty = true; render(); if (S.state) GAME.rerender(); });
    }
    GAME.init({ send, openHelp, leave: () => { if (confirm(t('leaveConfirm'))) send({ t: 'leave' }); } });
    if (DEMO && window.BP_DEMO) return demoBoot();
    connect();
    render();
  }

  function demoBoot() {
    const Dm = window.BP_DEMO;
    BP.setData(Dm.data);
    const q = new URLSearchParams(location.search);
    if (q.get('lang')) BP.setLang(q.get('lang'));
    GAME.setDemo(true);
    const room = (phase, host) => ({ t: 'room', code: 'DEMO', you: 'me', hostId: host ? 'me' : 'x', phase, players: [{ id: 'me', name: 'You', seat: 0, connected: true }], settings: { seats: 3, timer: true }, seats: [], seatOptions: [2, 3, 4, 5, 6], factionIds: [] });
    const fresh = (m) => { const c = JSON.parse(JSON.stringify(m)); c.now = Date.now(); if (!c.over) c.deadline = Date.now() + 14000; c.readyAt = Date.now(); return c; };
    if (DEMO === 'lobby') {
      S.room = Dm.lobby; S.prevPhase = 'lobby'; render(); return;
    }
    if (DEMO === 'help') { S.room = room('game', true); S.prevPhase = 'game'; const m = fresh(Dm.msgs.race); S.room.seats = m.seats; S.state = m; showGame(m); applyStatic(); setTimeout(openHelp, 600); return; }
    const plan = { draft: ['draft'], pick: ['pick'], race: ['race'], roll: ['rollA', 'rollB'], power: ['powerA', 'powerB'], podium: ['podiumA', 'podiumB'], final: ['final'] }[DEMO] || ['race'];
    const first = fresh(Dm.msgs[plan[0]]);
    S.room = room(first.over ? 'over' : 'game', true); S.room.seats = first.seats; S.prevPhase = S.room.phase;
    GAME.setRoom(S.room);
    S.state = first; applyStatic(); showGame(first);
    if (plan[1]) setTimeout(() => { const m = fresh(Dm.msgs[plan[1]]); S.state = m; GAME.onState(m); }, 1800);
  }

  window.addEventListener('DOMContentLoaded', boot);
})();
