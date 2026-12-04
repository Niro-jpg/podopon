// TanKoKo: controller di partita lato client. Snapshot, interpolazione, predizione del proprio carro,
// eventi con effetti, comandi (tastiera, mouse, touch) e HUD. Il rendering 3D è in render.js.
import { createRenderer, puIconUrl, puIconCanvas, PU_COLORS } from './render.js';
import { createHudX } from './hudx.js';

const P = window.PonPhys;
const AV = window.AVATAR;
const PU_NAMES = ['rocket', 'triple', 'pinball', 'laser', 'shield', 'turbo', 'bigmine'];
const INTERP_MS = 100;
const TAU = Math.PI * 2;
const TICK_MS = 1000 / 30;

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const angLerp = (a, b, t) => a + P.angDiff(a, b) * t;
const hexOf = (col) => AV.COLORS[((col | 0) % AV.COLORS.length + AV.COLORS.length) % AV.COLORS.length];

export function createGame(deps) {
  const { stage, hud, t, serverNow, send, isTouch, getRtt, getMyPid } = deps;
  const SFX = window.SFX;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const R = createRenderer(stage);
  if (!R) return null;

  // ---------------------------------------------------------------- stato
  const G = {
    mode: 'ffa', map: null, meta: new Map(), snaps: [], shells: new Map(), mines: new Map(), pickups: new Map(), queue: [],
    meId: 0, pred: { x: 0, y: 0, hull: 0, aim: 0, alive: false, vx: 0, vy: 0 }, phase: 'idle', until: 0, round: 1, cd: 1000,
    lines: [], table: [], wins: new Map(), wave: null, tm: 0, roundTime: 90, lastRow: null, reloadRem: 0, wasReady: true, ownShells: 0,
    consts: null, grid: null, gates: [], spec: null, banner: null, bannerT: 0, treads: new Map(), shown: false, sudden: false, bossShown: null, lastTele: new Map(), ff: false,
  };
  let raf = 0, lastT = 0, hudT = 0, running = false, seq = 0;

  // ---------------------------------------------------------------- HUD (DOM)
  hud.innerHTML = '';
  const hudTop = h('div', 'hud-top');
  const hInfo = h('div', 'hud-info'), hScores = h('div', 'hud-scores'), hFeed = h('div', 'hud-feed');
  hudTop.append(hInfo, hScores, hFeed);
  const hBoss = h('div', 'hud-boss', '<div class="bn"></div><div class="bar"><div class="fill"></div></div>');
  hBoss.hidden = true;
  const hBanner = h('div', 'hud-banner');
  const hSpec = h('div', 'hud-pill pk hud-spec', '<span></span> <button type="button" class="spec-next">&#9654;</button>'); hSpec.hidden = true;
  const hSpecTxt = hSpec.firstChild;
  const hSlot = h('div', 'hud-slot');
  const hReload = h('div', 'reload ready', '<span></span>');
  const hBox = h('div', 'slot-box empty', '<img alt=""><div class="lbl"></div>');
  hSlot.append(hReload, hBox);
  const tags = h('div', 'ntags');
  const hOverlay = h('div', 'hud-overlay');
  hud.append(hudTop, hBoss, hBanner, tags, hSlot, hSpec);
  // comandi touch
  const tc = h('div', 'tc');
  const zl = h('div', 'tzone l'), zr = h('div', 'tzone r');
  const stickL = h('div', 'stick', '<i></i>'), stickR = h('div', 'stick fire', '<i></i>');
  const bMine = h('button', 'tbtn mine', '<img alt="" src="' + puIconUrl('bigmine') + '">');
  const bUse = h('button', 'tbtn use', '<img alt="" src="' + puIconUrl('rocket') + '">');
  bMine.setAttribute('aria-label', t('ctlMine')); bUse.setAttribute('aria-label', t('ctlUse'));
  tc.append(zl, zr, stickL, stickR, bMine, bUse);
  hud.append(tc, hOverlay);
  const hx = createHudX({ hud, R, G, t, SFX, reduce, isTouch, getLang: deps.getLang, banner: (a, b, c) => banner(a, b, c), hideBanner: () => { hBanner.hidden = true; G.bannerT = 0; } });
  const hCol = h('div', 'hud-col'); hudTop.prepend(hCol); hCol.append(hInfo, hx.colBox);
  hSpec.querySelector('button').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); cycleSpec(); });

  // ---------------------------------------------------------------- comandi
  const inp = { keys: new Set(), mouse: null, mdown: false, mc: 0, uc: 0, lastKey: 0,
    ls: { id: null, ox: 0, oy: 0, dx: 0, dy: 0 }, rs: { id: null, ox: 0, oy: 0, dx: 0, dy: 0, fire: false, t0: 0, moved: 0 }, tapUntil: 0, lastAim: 0 };
  const STICK = 56;
  function onKey(e, down) {
    if (!G.shown) return;
    const k = e.key.toLowerCase();
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift'].includes(k)) e.preventDefault();
    if (down) {
      if (!e.repeat) {
        if (k === ' ') { inp.mc++; SFX.play('mine'); }
        if (k === 'e' || k === 'shift') inp.uc++;
      }
      inp.keys.add(k);
    } else inp.keys.delete(k);
  }
  const kd = (e) => onKey(e, true), ku = (e) => onKey(e, false);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  window.addEventListener('blur', () => inp.keys.clear());
  const cv = R.canvas;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const r = cv.getBoundingClientRect(); inp.mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; } });
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = cv.getBoundingClientRect(); inp.mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!G.pred.alive && G.meId && G.phase === 'play') { if (e.button === 0) cycleSpec(); return; }
    if (e.button === 2) { inp.mc++; SFX.play('mine'); } else if (e.button === 0) inp.mdown = true;
  });
  window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse' && e.button === 0) inp.mdown = false; });
  // stick touch
  function bindStick(zone, el, st, isAim) {
    const place = () => { el.style.left = st.ox + 'px'; el.style.top = st.oy + 'px'; };
    zone.addEventListener('pointerdown', (e) => {
      if (st.id != null || e.pointerType === 'mouse') return;
      zone.setPointerCapture(e.pointerId);
      const r = hud.getBoundingClientRect();
      st.id = e.pointerId; st.ox = e.clientX - r.left; st.oy = e.clientY - r.top; st.dx = st.dy = 0; st.t0 = performance.now(); st.moved = 0;
      place(); el.classList.add('show'); el.firstChild.style.transform = '';
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== st.id) return;
      const r = hud.getBoundingClientRect();
      let dx = e.clientX - r.left - st.ox, dy = e.clientY - r.top - st.oy;
      const m = Math.hypot(dx, dy);
      if (m > STICK) { dx = (dx / m) * STICK; dy = (dy / m) * STICK; }
      st.dx = dx; st.dy = dy; st.moved = Math.max(st.moved, m);
      el.firstChild.style.transform = `translate(${dx}px,${dy}px)`;
      if (isAim) st.fire = Math.hypot(dx, dy) > STICK * 0.5;
    });
    const end = (e) => {
      if (e.pointerId !== st.id) return;
      if (isAim && st.moved < 14 && performance.now() - st.t0 < 260) inp.tapUntil = performance.now() + 120; // tocco rapido: un colpo verso l'ultima mira
      st.id = null; st.dx = st.dy = 0; st.fire = false; el.classList.remove('show');
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  }
  bindStick(zl, stickL, inp.ls, false);
  bindStick(zr, stickR, inp.rs, true);
  const press = (b, fn) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120); });
  press(bMine, () => { inp.mc++; SFX.play('mine'); });
  press(bUse, () => { inp.uc++; });

  function readInput(dt) {
    let mx = 0, my = 0, aim = G.pred.aim, fire = false;
    const k = inp.keys;
    const dx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const dy = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (dx || dy) { const w = R.screenDirToWorld(dx, dy); mx = w.x; my = w.y; }
    if (inp.ls.id != null) {
      const w = R.screenDirToWorld(inp.ls.dx, inp.ls.dy);
      const mag = Math.min(1, Math.hypot(inp.ls.dx, inp.ls.dy) / (STICK * 0.8));
      if (mag > 0.1) { mx = w.x * mag; my = w.y * mag; }
    }
    if (inp.rs.id != null && Math.hypot(inp.rs.dx, inp.rs.dy) > 8) {
      const w = R.screenDirToWorld(inp.rs.dx, inp.rs.dy);
      aim = Math.atan2(w.y, w.x); inp.lastAim = aim; fire = inp.rs.fire;
    } else if (inp.mouse && !isTouch) {
      const w = R.screenToWorld(inp.mouse.x, inp.mouse.y);
      aim = Math.atan2(w.y - G.pred.y, w.x - G.pred.x); inp.lastAim = aim;
      fire = inp.mdown;
    } else aim = inp.lastAim || aim;
    if (performance.now() < inp.tapUntil) { fire = true; aim = inp.lastAim; }
    return { mx, my, aim, fire };
  }

  // invio degli input a ~30 Hz
  let lastIn = { mx: 0, my: 0, aim: 0, fire: false };
  const sendTimer = setInterval(() => {
    if (!G.shown || !G.meId || deps.demo) return;
    const i = lastIn;
    send({ t: 'in', q: ++seq, x: +i.mx.toFixed(2), y: +i.my.toFixed(2), a: +i.aim.toFixed(2), f: i.fire ? 1 : 0, m: inp.mc, u: inp.uc });
  }, 33);

  // ---------------------------------------------------------------- messaggi dal server
  const evTime = (snap, ev) => snap.ts - (snap.k - (ev.tk == null ? snap.k : ev.tk)) * TICK_MS;

  function onRound(m) {
    G.mode = m.mode; G.round = m.round; G.meId = m.you || 0; G.until = m.until || 0; G.cd = m.cd || 1000; G.ff = !!m.ff;
    G.roundTime = m.roundTime; G.table = m.table || []; G.wins = new Map(G.table.map((e) => [e.id, e.wins]));
    G.phase = m.until && m.until > serverNow() ? 'countdown' : 'play';
    G.meta.clear(); G.snaps = []; G.shells.clear(); G.mines.clear(); G.pickups.clear(); G.queue = []; G.lines = []; G.treads.clear();
    G.sudden = false; G.bossShown = null; G.wave = m.wave; G.tm = 0;
    G.map = { w: m.map.w, h: m.map.h, t: Uint8Array.from(m.map.tiles.join('').split('').map(Number)), kind: m.map.kind || 'arena' };
    G.grid = m.map.grid || null; G.gates = Array.isArray(m.map.gates) ? m.map.gates : [];
    G.consts = m.consts || G.consts; G.spec = null;
    applyConsts(G.consts);
    R.resetTanks();
    R.setMap({ ...G.map, grid: G.grid, gates: G.gates });
    hFeed.replaceChildren();
    const snap = { ts: serverNow(), k: m.k || 0, rows: new Map() };
    for (const ev of m.ev) {
      if (ev.e === 'ts') {
        addMeta(ev);
        snap.rows.set(ev.id, [ev.id, ev.x, ev.y, ev.x < G.map.w / 2 ? 0 : Math.PI, ev.x < G.map.w / 2 ? 0 : Math.PI, 1, 0, 0, ev.hpMax, 0, true]);
      } else applyEvent(ev, snap, true);
    }
    G.snaps.push(snap);
    const me = snap.rows.get(G.meId);
    if (me) Object.assign(G.pred, { x: me[1], y: me[2], hull: me[3], aim: me[4], alive: true, vx: 0, vy: 0 });
    else G.pred.alive = false;
    G.lastRow = me || null;
    inp.lastAim = G.pred.aim;
    hx.onRound(m);
    R.snapFocus(G.pred.alive ? G.pred.x : G.map.w / 2, G.pred.alive ? G.pred.y : G.map.h / 2);
    if (G.phase === 'play') banner(G.mode === 'waves' ? t('wave', { n: m.wave ? m.wave.n : 1 }) : t('round', { n: m.round }), '', 1400);
    updateHud(true);
  }
  // costanti di gioco dal server (velocita ridotte, ecc.): la predizione usa gli stessi valori
  function applyConsts(c) {
    if (!c) return;
    const K = P.K;
    if (c.tankSpeed) K.TANK_SPEED = c.tankSpeed;
    if (c.turnRate) K.TURN_RATE = c.turnRate;
    if (c.turbo) K.TURBO = c.turbo;
    if (c.tankR) K.TANK_R = c.tankR;
    if (c.shellR) K.SHELL_R = c.shellR;
  }
  function addMeta(ev) {
    G.meta.set(ev.id, { id: ev.id, pid: ev.pid, name: ev.name, col: ev.col, hex: hexOf(ev.col), kind: ev.kind, et: ev.et, arm: ev.arm, r: ev.r, hpMax: ev.hpMax });
  }

  function onSnapshot(m) {
    const snap = { ts: m.ts, k: m.k, rows: new Map() };
    for (const r of m.T) snap.rows.set(r[0], r);
    G.snaps.push(snap);
    if (G.snaps.length > 60) G.snaps.shift();
    if (G.phase === 'countdown') G.phase = 'play';
    if (m.w) G.wave = { n: m.w[0], state: m.w[1], left: m.w[2] };
    if (m.tm != null) G.tm = m.tm / 10;
    hx.onSnapshot(m);
    for (const ev of m.e) {
      if (ev.e === 'sh' || ev.e === 'rc' || ev.e === 'sd' || ev.e === 'mn' || ev.e === 'ts' || ev.e === 'pu' || ev.e === 'pg') applyEvent(ev, snap, false);
      else G.queue.push({ at: evTime(snap, ev), ev, snap });
    }
    const row = snap.rows.get(G.meId);
    G.lastRow = row || null;
    if (row) { reconcile(row); G.reloadRem = row[9] / 100; }
    else G.pred.alive = false;
  }

  function reconcile(row) {
    const p = G.pred;
    if (!p.alive) { Object.assign(p, { x: row[1] / 100, y: row[2] / 100, hull: row[3] / 100, alive: true, vx: 0, vy: 0 }); return; }
    const sx = row[1] / 100, sy = row[2] / 100;
    const d = Math.hypot(sx - p.x, sy - p.y);
    if (d > 1.2) { p.x = sx; p.y = sy; p.hull = row[3] / 100; return; }
    const idle = performance.now() - inp.lastKey > 150 && !lastIn.mx && !lastIn.my;
    if (idle) { p.x += (sx - p.x) * 0.5; p.y += (sy - p.y) * 0.5; return; }
    const lat = getRtt() / 2000 + 0.05;
    const tx = sx + p.vx * lat, ty = sy + p.vy * lat;
    p.x += (tx - p.x) * 0.2; p.y += (ty - p.y) * 0.2;
  }

  const isMe = (id) => id === G.meId;
  function addShell(ev, snap, instant) {
    const age = instant ? 0 : Math.max(0, Math.min(0.35, (serverNow() - evTime(snap, ev)) / 1000));
    const s = { id: ev.id, owner: ev.o, x: ev.x, y: ev.y, vx: ev.vx, vy: ev.vy, r: ev.r, kd: ev.kd, bounces: ev.b || 0, maxB: ev.mb, free: !!ev.fr, dead: false, tr: 0 };
    for (let i = 0; i < Math.ceil(age / 0.03) && age > 0; i++) P.advanceShell(G.map, s, Math.min(0.03, age));
    G.shells.set(s.id, s);
    return s;
  }
  function applyEvent(ev, snap, instant) {
    if (hx.onEvent(ev)) return;
    switch (ev.e) {
      case 'sh': {
        addShell(ev, snap, instant);
        if (instant) break;
        const o = G.meta.get(ev.o);
        const ang = Math.atan2(ev.vy, ev.vx);
        const hex = ev.kd === 'rocket' ? 0xff7a3d : undefined;
        R.fx.muzzle(ev.x, ev.y, ang, hex);
        if (o && o.kind === 'z') SFX.play('enemyShot'); else if (ev.kd === 'rocket') SFX.play('use'); else SFX.play('shot');
        if (isMe(ev.o)) R.shake(0.03);
        break;
      }
      case 'rc': {
        const s = G.shells.get(ev.id);
        if (s) { s.x = ev.x; s.y = ev.y; s.vx = ev.vx; s.vy = ev.vy; s.bounces = ev.b; }
        R.fx.spark(ev.x, ev.y, 0xffd43b);
        SFX.play('ricochet');
        break;
      }
      case 'sd': {
        G.shells.delete(ev.id);
        if (ev.w === 'shell') R.fx.spark(ev.x, ev.y, 0xffffff); else R.fx.puff(ev.x, ev.y);
        break;
      }
      case 'mn': G.mines.set(ev.id, { id: ev.id, x: ev.x, y: ev.y, big: !!ev.big, t0: instant ? serverNow() - (ev.age || 0) : evTime(snap, ev) }); break;
      case 'mx': G.mines.delete(ev.id); break;
      case 'pu': G.pickups.set(ev.id, { id: ev.id, x: ev.x, y: ev.y, type: ev.ty }); R.fx.ring(ev.x, ev.y, 0.9, PU_COLORS_NUM[ev.ty] || 0xffffff, 0.5); break;
      case 'pg': {
        const p = G.pickups.get(ev.id);
        G.pickups.delete(ev.id);
        if (p) R.fx.spark(p.x, p.y, PU_COLORS_NUM[ev.ty]);
        if (isMe(ev.by)) SFX.play('pickup');
        break;
      }
      case 'ts': addMeta(ev); break;
      case 'boom': {
        R.fx.boom(ev.x, ev.y, ev.r, ev.r > 2.5, ev.b ? 0x9dff5a : 0);
        R.shake(Math.min(0.4, 0.1 + ev.r * 0.08));
        SFX.play('boom', ev.r > 2.5);
        break;
      }
      case 'tile': R.setTile(ev.x, ev.y, ev.v); G.map.t[ev.y * G.map.w + ev.x] = ev.v; hx.onTile(); if (ev.v === 0) R.fx.puff(ev.x + 0.5, ev.y + 0.5, 0xd9783a); break;
      case 'kill': {
        const v = G.meta.get(ev.v), k = G.meta.get(ev.k);
        R.fx.boom(ev.x, ev.y, ev.boss ? 3 : 1.1, !!ev.boss, v && v.kind === 'z' ? 0x9dff5a : 0);
        R.shake(ev.boss ? 0.5 : 0.18);
        SFX.play('boom', !!ev.boss);
        if (ev.boss) SFX.play('roar');
        if (v && v.kind !== 'z') addFeed(v, k, ev.c);
        else if (v && G.mode === 'waves' && k && k.kind !== 'z' && false) addFeed(v, k, ev.c);
        if (isMe(ev.v)) { G.pred.alive = false; }
        break;
      }
      case 'beam': {
        const col = ev.kd === 'laser' ? 0xff6b9a : ev.kd === 'beamer' ? 0x5ae8ff : 0xff4bd0;
        G.lines.push({ x1: ev.x, y1: ev.y, x2: ev.x2, y2: ev.y2, w: ev.kd === 'laser' ? 0.34 : 0.4, color: col, a: 1, ttl: 0.28, max: 0.28, h: 0.4 });
        G.lines.push({ x1: ev.x, y1: ev.y, x2: ev.x2, y2: ev.y2, w: 0.14, color: 0xffffff, a: 1, ttl: 0.28, max: 0.28, h: 0.42 });
        R.shake(0.12); SFX.play('beam');
        break;
      }
      case 'hit': R.fx.flash(ev.id); SFX.play('hit'); break;
      case 'shield': SFX.play('shield'); { const o = R.tanks.get(ev.id); if (o && !ev.on) { R.fx.ring(o.root.position.x, o.root.position.z, 1.1, 0x63e6ff, 0.4); R.fx.spark(o.root.position.x, o.root.position.z, 0x63e6ff); } } break;
      case 'use': if (ev.ty === 'pinball' || ev.ty === 'triple') SFX.play('use'); else if (ev.ty === 'turbo') SFX.play('use'); break;
      case 'lc': SFX.play('charge'); break;
      case 'stun': { const o = R.tanks.get(ev.id); if (o) R.fx.spark(o.root.position.x, o.root.position.z, 0xffd43b); R.shake(0.15); SFX.play('hit'); } break;
      case 'shock': R.fx.ring(ev.x, ev.y, 10, 0xff6b9a, 1.7, 0.08); R.fx.ring(ev.x, ev.y, 10, 0xffffff, 1.7, 0.04); R.shake(0.4); SFX.play('stomp'); break;
      case 'wave': banner(ev.boss ? t('waveBoss', { n: ev.n }) : t('wave', { n: ev.n }), '', 1800); SFX.play(ev.boss ? 'roar' : 'wave'); break;
      case 'clear': banner(t('waveClear', { n: ev.n }), '', 1800); SFX.play('win'); break;
      case 'rev': { R.fx.ring(ev.x, ev.y, 1.4, 0x63e6a5, 0.6); if (isMe(ev.id)) { G.pred.alive = true; G.pred.x = ev.x; G.pred.y = ev.y; } break; }
      case 'ring': if (!G.sudden) { G.sudden = true; banner(t('suddenDeath'), '', 1600); SFX.play('roar'); } R.shake(0.1); break;
      default: break;
    }
  }
  const PU_COLORS_NUM = Object.fromEntries(Object.entries(PU_COLORS).map(([k, v]) => [k, parseInt(v.slice(1), 16)]));

  function addFeed(v, k, cause) {
    let txt;
    if (cause === 'wall') txt = t('feedWall', { v: v.name });
    else if (cause === 'left') txt = t('feedLeft', { v: v.name });
    else if (!k || k.id === v.id || cause === 'self') txt = t('feedSelf', { v: v.name });
    else txt = t('feedKill', { k: k.name, v: v.name });
    const line = h('div', 'feed-line');
    line.textContent = txt;
    hFeed.prepend(line);
    while (hFeed.children.length > 4) hFeed.lastChild.remove();
    setTimeout(() => line.remove(), 5200);
  }
  function banner(text, sub, ms) {
    hBanner.innerHTML = '';
    hBanner.append(text);
    if (sub) hBanner.append(h('small', '', sub));
    hBanner.classList.remove('pop'); void hBanner.offsetWidth; hBanner.classList.add('pop');
    G.bannerT = performance.now() + ms;
    hBanner.hidden = false;
  }

  // ---------------------------------------------------------------- aggiornamento per fotogramma
  const pickRows = (rt) => {
    const sn = G.snaps;
    if (!sn.length) return null;
    let b = sn.length - 1;
    while (b > 0 && sn[b - 1].ts > rt) b--;
    // sn[b-1].ts <= rt (se esiste) e sn[b].ts > rt oppure è l'ultimo
    const a = b > 0 ? sn[b - 1] : sn[0];
    const n = sn[b];
    let f = 0;
    if (a !== n && rt >= a.ts) f = Math.min(1, (rt - a.ts) / Math.max(1, n.ts - a.ts));
    if (rt >= sn[sn.length - 1].ts) return { a: sn[sn.length - 1], b: sn[sn.length - 1], f: 0 };
    return { a, b: n, f };
  };

  const frameTanks = [];
  const shellList = [], mineList = [], crateList = [];
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
    lastT = now;
    R.updateCamera(dt); // prima dell'input: la mira usa la telecamera aggiornata
    const sNow = serverNow();
    // eventi ritardati (sincronizzati con i carri interpolati)
    const rt = sNow - INTERP_MS;
    while (G.queue.length && G.queue[0].at <= rt) { const q = G.queue.shift(); applyEvent(q.ev, q.snap, false); }
    // il proprio input e la predizione
    const input = readInput(dt);
    lastIn = input;
    if (input.mx || input.my) inp.lastKey = performance.now();
    const meRow = G.lastRow;
    const p = G.pred;
    if (p.alive && G.phase === 'play' && G.map) {
      const ox = p.x, oy = p.y;
      P.stepTank(G.map, p, input.mx, input.my, dt, meRow && meRow[5] & 4 ? P.K.TURBO : 1);
      const k = Math.min(1, dt * 12);
      p.vx += ((p.x - ox) / dt - p.vx) * k; p.vy += ((p.y - oy) / dt - p.vy) * k;
    }
    p.aim = input.aim;
    // carri interpolati
    frameTanks.length = 0;
    const pr = pickRows(rt);
    const alive = [];
    if (pr) {
      for (const [id, rb] of pr.b.rows) {
        const meta = G.meta.get(id);
        if (!meta) continue;
        const ra = pr.a.rows.get(id) || rb;
        const f = pr.a === pr.b ? 0 : pr.f;
        const raw = ra.length > 10 ? 1 : 100; // la riga sintetica iniziale è in unità, quelle di rete in centesimi
        const rawb = rb.length > 10 ? 1 : 100;
        let x = (ra[1] / raw) + ((rb[1] / rawb) - (ra[1] / raw)) * f, y = (ra[2] / raw) + ((rb[2] / rawb) - (ra[2] / raw)) * f;
        let hull = angLerp(ra[3] / raw, rb[3] / rawb, f), aim = angLerp(ra[4] / raw, rb[4] / rawb, f);
        let flags = rb[5];
        if (id === G.meId && p.alive) { x = p.x; y = p.y; hull = p.hull; aim = p.aim; }
        frameTanks.push({ id, meta, x, y, hull, aim, flags, pu: rb[6], ex: rb[7] / (rawb === 1 ? 1 : 100), hp: rb[8] });
        alive.push(id);
      }
    }
    updateFocus(input, now);
    R.syncTanks(frameTanks, now / 1000);
    // proiettili
    shellList.length = 0; let own = 0;
    for (const s of G.shells.values()) {
      const r = P.advanceShell(G.map, s, dt);
      if (r === 2) { s.dead = true; continue; }
      s.tr -= dt;
      if (s.tr <= 0) { s.tr = 0.04; R.fx.trail(s.x, s.y, s.kd === 'rocket' ? 0xffa94d : s.kd === 'e' ? 0x9dff5a : s.kd === 'pb' ? 0x5ad1ff : undefined); }
      shellList.push({ x: s.x, y: s.y, ang: Math.atan2(s.vy, s.vx), kd: s.kd, r: s.r });
      if (s.owner === G.meId && s.kd === 'n' && !s.free) own++;
    }
    for (const [id, s] of G.shells) if (s.dead) G.shells.delete(id);
    G.ownShells = own;
    R.syncShells(shellList);
    mineList.length = 0;
    for (const m of G.mines.values()) { const age = (sNow - m.t0) / 1000; mineList.push({ x: m.x, y: m.y, big: m.big, armed: age >= 1, fuse: 8 - age }); }
    R.syncMines(mineList, now / 1000);
    crateList.length = 0;
    for (const c of G.pickups.values()) crateList.push(c);
    R.syncCrates(crateList, now / 1000);
    // tracce dei cingoli
    for (const ft of frameTanks) {
      const lt = G.treads.get(ft.id);
      if (!lt) G.treads.set(ft.id, { x: ft.x, y: ft.y });
      else if (Math.hypot(ft.x - lt.x, ft.y - lt.y) > 0.32) { if (ft.meta.et !== 'beamer') R.tread(ft.x, ft.y, ft.hull); lt.x = ft.x; lt.y = ft.y; }
      if (ft.flags & 4 && Math.random() < 0.5) R.fx.spark(ft.x - Math.cos(ft.hull) * 0.5, ft.y - Math.sin(ft.hull) * 0.5, 0xffa94d);
    }
    // linee: mirino, preavvisi dei nemici, raggi
    buildLines(frameTanks, dt, sNow);
    R.render(dt, now / 1000);
    hx.frame(dt, now, frameTanks, sNow);
    // HUD
    hudT -= dt;
    if (hudT <= 0) { hudT = 0.1; updateHud(false); }
    updateTags();
    if (G.bannerT && now > G.bannerT) { hBanner.hidden = true; G.bannerT = 0; }
    if (G.phase === 'countdown') {
      const left = G.until - sNow;
      const n = Math.ceil(left / 1000);
      if (left > 0) { if (G.cdN !== n) { G.cdN = n; banner(String(n), t('ready'), 900); SFX.play('count'); } }
      else { G.phase = 'play'; banner(t('go'), '', 700); SFX.play('go'); G.cdN = 0; }
    }
  }

  // ---- telecamera che segue (mappe grandi): proprio carro, altrimenti il compagno osservato, altrimenti il centro
  const specCands = () => frameTanks.filter((f) => f.id !== G.meId && f.meta.kind !== 'z').map((f) => f.id);
  function cycleSpec() {
    const c = specCands();
    if (!c.length) return;
    G.spec = c[(c.indexOf(G.spec) + 1) % c.length];
    SFX.play('click');
  }
  function updateFocus(input, now) {
    if (!R.big || !G.map) return;
    let fx = G.map.w / 2, fy = G.map.h / 2;
    if (G.pred.alive) {
      const la = G.phase === 'play' ? 1.6 : 0; // sguardo in avanti verso la mira (max 2 celle)
      fx = G.pred.x + Math.cos(G.pred.aim) * la; fy = G.pred.y + Math.sin(G.pred.aim) * la; G.spec = null;
    } else {
      const c = specCands();
      if (!c.includes(G.spec)) G.spec = c.length ? c[0] : null;
      const f = frameTanks.find((x) => x.id === G.spec);
      if (f) { fx = f.x; fy = f.y; }
    }
    const ov = hx.camTarget(now);
    if (ov) { if (input.mx || input.my) hx.cancelIntroCam(); else { fx = ov.x; fy = ov.y; } }
    R.setFocus(fx, fy);
  }

  const lineBuf = [];
  const mkLine = (x1, y1, x2, y2, w, color, a, h) => ({ x1, y1, x2, y2, w, color, a, h });
  function buildLines(tanks, dt, sNow) {
    lineBuf.length = 0;
    const map = G.map;
    // mirino del proprio carro, con il primo rimbalzo
    const p = G.pred;
    if (p.alive && G.phase === 'play' && map) {
      const d = 0.62, shellSp = (G.consts && G.consts.shells && G.consts.shells.n && G.consts.shells.n.sp) || 6.4;
      const s = { x: p.x + Math.cos(p.aim) * d, y: p.y + Math.sin(p.aim) * d, vx: Math.cos(p.aim) * shellSp, vy: Math.sin(p.aim) * shellSp, r: 0.05, bounces: 0, maxB: 1 };
      let px = s.x, py = s.y, len = 0;
      for (let i = 0; i < 70 && len < 11 && lineBuf.length < 3; i++) {
        const b0 = s.bounces;
        const r = P.advanceShell(map, s, 0.04);
        len += shellSp * 0.04;
        if (r === 2) { lineBuf.push(mkLine(px, py, s.x, s.y, 0.05, 0xfff4d6, 0.4)); break; }
        if (s.bounces !== b0) { lineBuf.push(mkLine(px, py, s.x, s.y, 0.05, 0xfff4d6, 0.4)); px = s.x; py = s.y; }
      }
      if (lineBuf.length < 3 && len >= 11) lineBuf.push(mkLine(px, py, s.x, s.y, 0.05, 0xfff4d6, 0.25));
      // barra di ricarica sotto il carro
      const dn = R.downGround(), rg = R.view.right;
      const bx = p.x + dn[0] * 0.72, by = p.y + dn[1] * 0.72;
      const total = G.cd / 1000;
      let fillF, col;
      if (G.reloadRem > 0.02) { fillF = 1 - Math.min(1, G.reloadRem / total); col = 0xffd43b; }
      else if (G.ownShells > 0) { fillF = 1; col = 0xff6b9a; }
      else { fillF = 1; col = 0x63e6a5; }
      lineBuf.push(mkLine(bx - rg[0] * 0.42, by - rg[1] * 0.42, bx + rg[0] * 0.42, by + rg[1] * 0.42, 0.13, 0x1b1438, 0.85, 0.2));
      if (fillF > 0.02) lineBuf.push(mkLine(bx - rg[0] * 0.4, by - rg[1] * 0.4, bx - rg[0] * 0.4 + rg[0] * 0.8 * fillF, by - rg[1] * 0.4 + rg[1] * 0.8 * fillF, 0.08, col, 1, 0.22));
    }
    // preavvisi
    for (const t of tanks) {
      const et = t.meta.et, f = t.flags;
      if (!et && !(f & 128)) continue;
      const ex = t.ex;
      if (f & 128) { // laser del giocatore in carica
        const L = P.rayDist(map, t.x, t.y, t.aim, 40);
        lineBuf.push(mkLine(t.x, t.y, t.x + Math.cos(t.aim) * L, t.y + Math.sin(t.aim) * L, 0.1 + 0.1 * (1 - ex / 0.6), 0xff6b9a, 0.5));
      }
      if (et === 'charger' && f & 16) {
        const L = P.rayDist(map, t.x, t.y, t.hull, 16, P.tankSolid);
        lineBuf.push(mkLine(t.x, t.y, t.x + Math.cos(t.hull) * L, t.y + Math.sin(t.hull) * L, 0.36, 0xff3b3b, 0.3 + 0.5 * (1 - ex / 0.8)));
      } else if (et === 'beamer') {
        const L = P.rayDist(map, t.x, t.y, t.aim, 40);
        const lock = f & 32;
        lineBuf.push(mkLine(t.x, t.y, t.x + Math.cos(t.aim) * L, t.y + Math.sin(t.aim) * L, lock ? 0.1 + 0.2 * ex : 0.06, lock ? 0xff3b3b : 0x5ae8ff, lock ? 0.7 : 0.4));
      } else if (et === 'boss3') {
        const n = t.hp / t.meta.hpMax <= 0.33 ? 4 : 2;
        if (f & 64 || (f & 16 && !(f & 32))) {
          for (let k = 0; k < n; k++) {
            const a = t.aim + (k * TAU) / n, L = P.rayDist(map, t.x, t.y, a, 40);
            lineBuf.push(mkLine(t.x, t.y, t.x + Math.cos(a) * L, t.y + Math.sin(a) * L, f & 64 ? 0.28 : 0.07, f & 64 ? 0xff4bd0 : 0xff9be8, f & 64 ? 0.85 : 0.5));
          }
        }
        if (f & 32) { const L = P.rayDist(map, t.x, t.y, t.aim, 40); lineBuf.push(mkLine(t.x, t.y, t.x + Math.cos(t.aim) * L, t.y + Math.sin(t.aim) * L, 0.1 + 0.2 * ex, 0xff3b3b, 0.75)); }
      }
      // suoni di preavviso (una volta all'inizio)
      const was = G.lastTele.get(t.id);
      if ((f & 16) && !was) {
        if (et === 'charger') SFX.play('windup'); else if (et === 'boss1' || et === 'boss2') SFX.play('roar');
      }
      G.lastTele.set(t.id, f & 16);
    }
    // raggi sparati (svaniscono)
    for (let i = G.lines.length - 1; i >= 0; i--) {
      const l = G.lines[i];
      l.ttl -= dt;
      if (l.ttl <= 0) { G.lines.splice(i, 1); continue; }
      lineBuf.push({ ...l, a: l.ttl / l.max });
    }
    R.setLines(lineBuf);
  }

  // ---------------------------------------------------------------- HUD
  const tagEls = new Map();
  function updateTags() {
    const seen = new Set();
    for (const ft of frameTanks) {
      if (ft.meta.kind === 'z') continue;
      seen.add(ft.id);
      let el = tagEls.get(ft.id);
      if (!el) { el = h('div', 'ntag'); el.textContent = ft.meta.name; el.style.borderBottom = '3px solid ' + ft.meta.hex; tags.append(el); tagEls.set(ft.id, el); }
      el.classList.toggle('me', ft.id === G.meId);
      const s = R.worldToScreen(ft.x, ft.y, 1.0);
      el.style.left = s.x + 'px'; el.style.top = s.y - 4 + 'px';
    }
    for (const [id, el] of tagEls) if (!seen.has(id)) { el.remove(); tagEls.delete(id); }
  }

  let slotType = null;
  function updateHud(force) {
    // info
    const info = [];
    if (G.mode === 'waves') {
      const w = G.wave || { n: 1 };
      info.push(`<div class="hud-pill">${t('wave', { n: w.n })}</div>`);
      info.push(`<div class="hud-pill cy">${t('foesLeft', { n: w.left != null ? w.left : '-' })}</div>`);
    } else {
      const left = Math.max(0, Math.ceil(G.roundTime - G.tm));
      info.push(`<div class="hud-pill">${t('round', { n: G.round })}</div>`);
      info.push(`<div class="hud-pill ${G.sudden || left <= 0 ? 'pk' : 'cy'}">${G.sudden || left <= 0 ? t('suddenDeath') : t('timeLeft', { n: left })}</div>`);
    }
    const aliveN = frameTanks.filter((x) => x.meta.kind !== 'z').length;
    info.push(`<div class="hud-pill cy">${t('alive', { n: aliveN })}</div>`);
    const key = info.join('');
    if (force || key !== hInfo._k) { hInfo.innerHTML = key; hInfo._k = key; }
    // punteggi
    if (G.mode === 'ffa' || G.mode === 'waves') {
      const aliveIds = new Set(frameTanks.map((x) => x.id));
      let html = '';
      const rows = G.mode === 'ffa' ? G.table : [...G.meta.values()].filter((m) => m.kind === 'p').map((m) => ({ id: m.pid, name: m.name, col: m.col, avatar: null, tid: m.id }));
      const byPid = new Map([...G.meta.values()].map((m) => [m.pid, m]));
      for (const e of rows) {
        const m = byPid.get(e.id);
        const dead = m ? !aliveIds.has(m.id) : false;
        const me = m && m.id === G.meId;
        const wins = G.wins.get(e.id) || 0;
        html += `<div class="sc-chip${dead ? ' dead' : ''}${me ? ' me' : ''}"><span class="dot" style="background:${hexOf(e.col)}"></span>${e.avatar ? `<span class="avatar">${AV.svg(e.avatar)}</span>` : ''}<span class="nm">${esc(e.name)}</span>${G.mode === 'ffa' ? `<span class="n">${wins}</span>` : ''}</div>`;
      }
      if (force || html !== hScores._k) { hScores.innerHTML = html; hScores._k = html; }
    }
    // boss
    const boss = frameTanks.find((x) => x.meta.et && x.meta.et.startsWith('boss'));
    hBoss.hidden = true; // la barra del boss e' in hudx.js
    // oggetto in mano e ricarica
    const row = G.lastRow;
    const pu = row ? row[6] : 0;
    const type = pu ? PU_NAMES[pu - 1] : null;
    if (type !== slotType || force) {
      slotType = type;
      const img = hBox.querySelector('img');
      if (type) { img.src = puIconUrl(type); hBox.querySelector('.lbl').textContent = t('pu_' + type); bUse.querySelector('img').src = puIconUrl(type); hBox.className = 'slot-box has'; }
      else { img.src = puIconUrl('rocket'); hBox.querySelector('.lbl').textContent = ''; bUse.querySelector('img').src = puIconUrl('rocket'); hBox.className = 'slot-box empty'; }
      bUse.style.opacity = type ? 1 : 0.5;
    }
    const total = G.cd / 1000;
    const ready = G.reloadRem <= 0.02 && G.ownShells === 0;
    if (G.reloadRem > 0.02) { hReload.style.setProperty('--p', String(Math.max(0, 1 - G.reloadRem / total))); hReload.className = 'reload'; hReload.firstChild.textContent = G.reloadRem.toFixed(1); }
    else if (G.ownShells > 0) { hReload.style.setProperty('--p', '1'); hReload.className = 'reload'; hReload.firstChild.textContent = '...'; }
    else { hReload.className = 'reload ready'; hReload.firstChild.textContent = t('reloadReady'); }
    if (ready && !G.wasReady && G.pred.alive) SFX.play('ready');
    G.wasReady = ready;
    // spettatore
    const out = G.phase === 'play' && G.meId && !G.pred.alive;
    hSpec.hidden = !out;
    if (out) { const f = G.meta.get(G.spec); hSpecTxt.textContent = t('spectating') + (f ? ' ' + f.name : ''); }
    hSlot.style.display = G.meId ? '' : 'none';
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // suggerimento comandi all'inizio
  function showHint() {
    if (G.hintShown) return;
    G.hintShown = true;
    const el = h('div', 'hint-card', t(isTouch ? 'hintTouch' : 'hintDesktop'));
    hud.append(el);
    const rm = () => el.remove();
    el.addEventListener('pointerdown', rm);
    setTimeout(rm, 4500);
  }

  // ---------------------------------------------------------------- ciclo di vita
  function start() {
    if (running) return;
    running = true; G.shown = true;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
    R.layout();
    showHint();
  }
  function stop() { running = false; G.shown = false; cancelAnimationFrame(raf); SFX.music.stop(); }
  function destroy() {
    stop(); hx.destroy(); clearInterval(sendTimer);
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    R.dispose();
  }
  // padding dell'area utile della scena (per HUD in alto e comandi in basso)
  function layoutPads() {
    const portrait = R.view.portrait;
    R.setPad(portrait ? 92 : 44, isTouch ? (portrait ? 230 : 8) : 8);
  }
  window.addEventListener('resize', layoutPads);

  return { G, R, hx, onRound, onSnapshot, start, stop, destroy, banner, hOverlay, layoutPads, puIconCanvas, setPhase(p) { G.phase = p; }, serverNowFn: serverNow };
}
