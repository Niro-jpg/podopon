// TanKoKo: HUD esteso per la modalita ondate di zombie e le mappe grandi.
// Minimappa, indicatori ai bordi, punteggio/combo, annunci di ondata, intro del boss, barra del boss a segmenti,
// relitti e recupero dei compagni, modalita notte, ultimi nemici, musica adattiva.
// Tutti i nomi di campi/eventi del server che non sono ancora nel PROTOCOL stanno in `NAMES`/`readSnap`/`onEvent`:
// ogni lettura e' difensiva (se un campo manca la funzione semplicemente non appare).

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ------------------------------------------------------------------ sprite pixel art 1-bit colorabili
const PAT = {
  arrow: ['....#...', '....##..', '#######.', '########', '#######.', '....##..', '....#...', '........'],
  skull: ['..######..', '.########.', '##########', '##..##..##', '##..##..##', '##########', '...####...', '..#.##.#..', '..######..', '..#.##.#..'],
  heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
  gate: ['#.....#', '##...##', '.##.##.', '..###..', '...#...', '...#...'],
};
const spriteCache = {};
function sprite(name, color) {
  const key = name + color;
  if (spriteCache[key]) return spriteCache[key];
  const p = PAT[name], c = document.createElement('canvas');
  c.width = p[0].length; c.height = p.length;
  const g = c.getContext('2d');
  g.fillStyle = color;
  p.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') g.fillRect(x, y, 1, 1); }));
  return (spriteCache[key] = c.toDataURL());
}

const MODS = ['horde', 'siege', 'night', 'armoured', 'bloater', 'snipers'];
const COMBO_CALL = { 3: 'call_rampage', 5: 'call_unstoppable', 8: 'call_godlike' };

export function createHudX(ctx) {
  const { hud, R, G, t, SFX, reduce, isTouch } = ctx;
  const lang = () => (ctx.getLang ? ctx.getLang() : document.documentElement.lang) || 'en';
  const txt = (v) => (v && typeof v === 'object' ? (v[lang()] || v.en || '') : (v == null ? '' : String(v)));
  const X = {
    score: 0, shown: 0, combo: 0, comboT: 0, comboMax: 0, wave: 0, mod: null, boss: null, last: new Set(), lastUntil: 0,
    wrecks: new Map(), gatePulse: new Map(), floats: [], intro: null, introCam: null, nightWave: false, inter: null, over: false,
    mmT: 0, lastBeep: 0, intensT: 0, kills: 0, msgUntil: 0, perfect: false, waveDead: false,
  };

  // ------------------------------------------------------------------ DOM
  const root = h('div', 'xroot');
  const mm = h('div', 'xmm'); mm.hidden = true;
  const mmCv = h('canvas'); mm.append(mmCv);
  const mmBtn = h('button', 'xmmbtn', '+'); mmBtn.type = 'button'; mmBtn.setAttribute('aria-label', 'map');
  mm.append(mmBtn);
  const scoreBox = h('div', 'xscore'); scoreBox.hidden = true;
  const comboBox = h('div', 'xcombo', '<b></b><div class="cbar"><i></i></div>'); comboBox.hidden = true;
  const edges = h('div', 'xedges');
  const floats = h('div', 'xfloats');
  const wreckBox = h('div', 'xwrecks');
  const lastBox = h('div', 'xlasts');
  const call = h('div', 'xcall'); call.hidden = true;
  const flash = h('div', 'xflash');
  const barTop = h('div', 'xbar top'), barBot = h('div', 'xbar bot');
  const bossCard = h('div', 'xbosscard'); bossCard.hidden = true;
  const bossBar = h('div', 'xboss', '<div class="bn"></div><div class="segs"></div>'); bossBar.hidden = true;
  const interCard = h('div', 'xinter'); interCard.hidden = true;
  const stamp = h('div', 'xstamp'); stamp.hidden = true;
  const msg = h('div', 'xmsg'); msg.hidden = true;
  const deadCard = h('div', 'xdead'); deadCard.hidden = true;
  const lastPill = h('div', 'xlastpill'); lastPill.hidden = true;
  const segs = bossBar.querySelector('.segs');
  for (let i = 0; i < 24; i++) segs.append(h('i'));
  for (const f of [0.66, 0.33]) { const n = h('b', 'notch'); n.style.left = f * 100 + '%'; segs.append(n); }
  const colBox = h('div', 'xcol'); colBox.append(scoreBox, comboBox); // la colonna sotto i riquadri informativi: la monta game.js
  root.append(edges, floats, wreckBox, lastBox, mm, bossBar, call, flash, barTop, barBot, bossCard, interCard, stamp, msg, deadCard, lastPill);
  hud.prepend(root);

  mm.addEventListener('pointerdown', (e) => { e.stopPropagation(); mm.classList.toggle('big'); drawMini(true); });

  // ------------------------------------------------------------------ minimappa
  let mmStatic = null, mmCell = 3, mmRect = { w: 0, h: 0 };
  function buildMini() {
    const m = G.map;
    mm.hidden = !(R.big && m);
    document.body.classList.toggle('bigmap', !mm.hidden);
    if (mm.hidden) return;
    const big = mm.classList.contains('big');
    const maxW = big ? Math.min(hud.clientWidth * 0.8, 640) : (hud.clientWidth < 700 ? 110 : hud.clientHeight < 520 ? 130 : 200);
    mmCell = Math.max(2, Math.floor(maxW / m.w));
    if (big) mmCell = Math.max(3, mmCell);
    const cv = mmCv;
    cv.width = m.w * mmCell; cv.height = m.h * mmCell;
    mmStatic = document.createElement('canvas'); mmStatic.width = cv.width; mmStatic.height = cv.height;
    const g = mmStatic.getContext('2d');
    const gr = G.grid;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const v = m.t[y * m.w + x], ch = gr ? gr[y][x] : '';
      let col = (x + y) % 2 ? '#3a3069' : '#33295f';
      if (ch === ',') col = '#2b3320';
      if (v === 1) col = '#e9dcba'; else if (v === 2) col = '#9fd3bd'; else if (v === 3) col = '#d9783a'; else if (v === 4) col = '#2a58a8'; else if (v === 5) col = '#c0304a';
      if (ch === 'G') col = '#ffd43b';
      g.fillStyle = col; g.fillRect(x * mmCell, y * mmCell, mmCell, mmCell);
    }
    mmRect.w = cv.width; mmRect.h = cv.height;
    drawMini(true);
  }
  function drawMini(force) {
    if (mm.hidden || !mmStatic) return;
    const c = mmCv.getContext('2d'), k = mmCell;
    c.drawImage(mmStatic, 0, 0);
    for (const [i, gt] of (G.gates || []).entries()) { // tacche luminose dei cancelli
      const gi = R.gateInfo(i); if (!gi) continue;
      const pulse = X.gatePulse.has(i) && Math.floor(performance.now() / 200) % 2 === 0;
      c.fillStyle = pulse ? '#ffffff' : '#ffd43b';
      c.fillRect(Math.floor(gi.cx * k - (gi.dz ? 1.5 * k : k)), Math.floor(gi.cz * k - (gi.dx ? 1.5 * k : k)), gi.dz ? 3 * k : Math.max(2, k), gi.dx ? 3 * k : Math.max(2, k));
    }
    for (const w of X.wrecks.values()) { c.fillStyle = '#63e6a5'; c.fillRect(Math.floor(w.x * k) - 1, Math.floor(w.y * k) - 1, 3, 3); }
    c.fillStyle = '#ffd43b';
    for (const p of G.pickups.values()) c.fillRect(Math.floor(p.x * k) - 1, Math.floor(p.y * k) - 1, 2, 2);
    const blink = Math.floor(performance.now() / 300) % 2 === 0;
    for (const ft of X.tanks || []) {
      const px = Math.floor(ft.x * k), py = Math.floor(ft.y * k);
      if (ft.meta.kind === 'z') {
        const boss = ft.meta.et && ft.meta.et.startsWith('boss');
        c.fillStyle = '#ff3b3b'; const s = boss ? 6 : 2;
        c.fillRect(px - (s >> 1), py - (s >> 1), s, s);
        if (boss) { c.fillStyle = '#fff'; c.fillRect(px - 1, py - 1, 2, 2); }
      }
    }
    for (const ft of X.tanks || []) {
      if (ft.meta.kind === 'z') continue;
      const me = ft.id === G.meId;
      if (me && !blink) continue;
      c.fillStyle = '#1b1438'; c.fillRect(Math.floor(ft.x * k) - 3, Math.floor(ft.y * k) - 3, 6, 6);
      c.fillStyle = ft.meta.hex; c.fillRect(Math.floor(ft.x * k) - 2, Math.floor(ft.y * k) - 2, 4, 4);
    }
    if (R.visibleCorners) { // finestra della telecamera
      const q = R.visibleCorners();
      c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.beginPath();
      q.forEach((p, i) => { const x = Math.max(0.5, Math.min(mmRect.w - 0.5, p.x * k)), y = Math.max(0.5, Math.min(mmRect.h - 0.5, p.y * k)); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      c.closePath(); c.stroke();
    }
  }

  // ------------------------------------------------------------------ indicatori ai bordi
  const edgePool = [];
  function edgeEl(i) {
    let e = edgePool[i];
    if (!e) { e = h('img', 'xedge'); e.alt = ''; edges.append(e); edgePool[i] = e; }
    return e;
  }
  let sw = 1, sh = 1, szT = 0;
  function edgeFrame(now) {
    if (now > szT) { szT = now + 500; const r = hud.getBoundingClientRect(); sw = r.width; sh = r.height; }
    const ref = G.pred.alive ? G.pred : R.camPos;
    const top = R.view.portrait ? 98 : 54, bot = isTouch ? (R.view.portrait ? 236 : 14) : 14, side = 14;
    const cx = sw / 2, cy = top + (sh - top - bot) / 2;
    const list = [];
    const add = (x, y, kind, color, size, extra) => {
      const d = Math.hypot(x - ref.x, y - ref.y);
      const s = R.worldToScreen(x, y, 0.4);
      if (s.x > side && s.x < sw - side && s.y > top && s.y < sh - bot) return; // visibile: nessun indicatore
      list.push({ s, d, kind, color, size, ...extra });
    };
    for (const ft of X.tanks || []) {
      if (ft.id === G.meId) continue;
      const m = ft.meta;
      if (m.kind === 'z') {
        const boss = m.et && m.et.startsWith('boss');
        const strag = X.last.has(ft.id);
        const d = Math.hypot(ft.x - ref.x, ft.y - ref.y);
        if (boss) add(ft.x, ft.y, 'skull', '#ff4b6a', 22, { pr: 0 });
        else if (strag) add(ft.x, ft.y, 'arrow', '#ffd43b', 14, { pr: 1, pulse: 1 });
        else if (d <= 14) add(ft.x, ft.y, 'arrow', '#ff5252', 11, { pr: 3 });
      } else add(ft.x, ft.y, 'arrow', m.hex, 14, { pr: 2 });
    }
    for (const w of X.wrecks.values()) add(w.x, w.y, 'heart', '#63e6a5', 14, { pr: 2, pulse: 1 });
    for (const [i, until] of X.gatePulse) {
      if (until < now) { X.gatePulse.delete(i); continue; }
      const gi = R.gateInfo(i);
      if (gi) add(gi.cx, gi.cz, 'gate', '#ffd43b', 16, { pr: 1, pulse: 1 });
    }
    list.sort((a, b) => a.pr - b.pr || a.d - b.d);
    const n = Math.min(list.length, 14);
    for (let i = 0; i < edgePool.length || i < n; i++) {
      const e = edgeEl(i);
      if (i >= n) { e.style.display = 'none'; continue; }
      const q = list[i];
      let dx = q.s.x - cx, dy = q.s.y - cy;
      const kx = (sw / 2 - side - q.size / 2) / Math.max(1, Math.abs(dx)), ky = ((sh - top - bot) / 2 - q.size / 2) / Math.max(1, Math.abs(dy));
      const k = Math.min(kx, ky);
      const ex = cx + dx * k, ey = cy + dy * k;
      const ang = Math.atan2(dy, dx);
      e.style.display = '';
      const src = sprite(q.kind === 'gate' ? 'arrow' : q.kind, q.color);
      if (e._src !== src) { e.src = src; e._src = src; }
      const sz = q.size * (q.kind === 'skull' ? 1 : 1) * (q.pulse && !reduce ? 1 + 0.2 * Math.sin(now / 120) : 1);
      e.style.width = sz + 'px'; e.style.height = 'auto';
      e.style.left = ex + 'px'; e.style.top = ey + 'px';
      e.style.transform = `translate(-50%,-50%) rotate(${q.kind === 'arrow' || q.kind === 'gate' ? ang : 0}rad)`;
      e.style.opacity = String(q.kind === 'skull' || q.pulse ? 1 : Math.max(0.35, 1 - Math.max(0, q.d - 6) / 14));
    }
  }

  // ------------------------------------------------------------------ punteggio e combo
  const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  function scoreFrame(dt) {
    if (X.score <= 0 && !X.shown) { scoreBox.hidden = true; return; }
    scoreBox.hidden = false;
    X.shown += (X.score - X.shown) * Math.min(1, dt * 7);
    if (Math.abs(X.score - X.shown) < 1) X.shown = X.score;
    const s = `<small>${t('score')}</small> ${fmt(X.shown)}`;
    if (s !== scoreBox._s) { scoreBox.innerHTML = s; scoreBox._s = s; }
    if (X.combo >= 2) {
      comboBox.hidden = false;
      comboBox.firstChild.textContent = '×' + X.combo;
      const lvl = Math.min(1, (X.combo - 2) / 6);
      comboBox.style.setProperty('--lvl', lvl.toFixed(2));
      comboBox.classList.toggle('hot', X.combo >= 6);
      if (!reduce && lvl > 0) comboBox.firstChild.style.transform = `translate(${(Math.random() - 0.5) * 4 * lvl}px,${(Math.random() - 0.5) * 4 * lvl}px) scale(${1 + 0.15 * lvl})`;
      else comboBox.firstChild.style.transform = '';
      comboBox.querySelector('i').style.width = Math.max(0, Math.min(1, X.comboT)) * 100 + '%';
    } else comboBox.hidden = true;
  }
  function floatNum(x, y, text, color) {
    if (X.floats.length > 14) { const o = X.floats.shift(); o.el.remove(); }
    const el = h('div', 'xfn'); el.textContent = text; if (color) el.style.color = color;
    floats.append(el);
    X.floats.push({ x, y, el, t0: performance.now() });
  }
  function floatFrame(now) {
    for (let i = X.floats.length - 1; i >= 0; i--) {
      const f = X.floats[i], a = (now - f.t0) / 1000;
      if (a > 1.1) { f.el.remove(); X.floats.splice(i, 1); continue; }
      const s = R.worldToScreen(f.x, f.y, 0.9);
      f.el.style.transform = `translate(${s.x}px,${s.y - 30 * a}px) translate(-50%,-100%)`;
      f.el.style.opacity = String(a < 0.7 ? 1 : 1 - (a - 0.7) / 0.4);
    }
  }
  function callout(text, color) {
    call.textContent = text; call.style.color = color || '';
    call.hidden = false; call.classList.remove('pop'); void call.offsetWidth; call.classList.add('pop');
    clearTimeout(call._t); call._t = setTimeout(() => { call.hidden = true; }, 1500);
    if (!reduce) { flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on'); }
  }

  // ------------------------------------------------------------------ banner, annunci
  const showStamp = (text, ms, cls) => {
    stamp.textContent = text; stamp.className = 'xstamp ' + (cls || ''); stamp.hidden = false;
    stamp.classList.remove('pop'); void stamp.offsetWidth; stamp.classList.add('pop');
    clearTimeout(stamp._t); stamp._t = setTimeout(() => { stamp.hidden = true; }, ms || 1800);
    SFX.play('stamp');
  };
  const modName = (ev) => (ev.mod && MODS.includes(ev.mod) ? t('mod_' + ev.mod) : txt(ev.name));
  const modDesc = (ev) => (ev.mod && MODS.includes(ev.mod) ? t('modd_' + ev.mod) : '');

  function waveStart(ev) {
    X.wave = ev.n; X.mod = ev.mod || null; X.inter = null; interCard.hidden = true; X.perfect = false; X.waveDead = false;
    const mn = modName(ev);
    const title = ev.boss ? t('waveBoss', { n: ev.n }) : t('wave', { n: ev.n });
    if (!(ev.boss && X.intro)) ctx.banner(title, mn ? `${mn}${modDesc(ev) ? ': ' + modDesc(ev) : ''}` : '', mn ? 2800 : 1800);
    SFX.play('thud'); if (!ev.boss) SFX.play('wave');
    X.nightWave = ev.mod === 'night'; R.setNight(X.nightWave);
    (ev.gates || []).forEach((i) => R.gateGlow(i, 3.5));
    if (ev.mod === 'horde') { SFX.play('rumble'); mm.classList.add('pulse'); setTimeout(() => mm.classList.remove('pulse'), 6000); (ev.gates || []).forEach((i) => R.gateFlash(i)); }
    SFX.music.setMode(ev.boss ? 'boss' : 'play');
  }

  function bossIntro(ev) {
    const name = txt(ev.name) || t('et_boss1');
    const ms = 3000;
    X.intro = { until: performance.now() + ms };
    if (ctx.hideBanner) ctx.hideBanner();
    X.bossName = name;
    barTop.classList.add('in'); barBot.classList.add('in');
    bossCard.innerHTML = `<small>${t('bossIncoming')}</small>${esc(name)}`;
    bossCard.hidden = false; bossCard.classList.remove('pop'); void bossCard.offsetWidth; bossCard.classList.add('pop');
    SFX.play('roar'); SFX.music.setMode('boss');
    const gi = ev.gate != null && ev.gate >= 0 ? R.gateInfo(ev.gate) : null;
    if (gi) {
      if (!reduce) X.introCam = { x: gi.cx + gi.dx * 2, y: gi.cz + gi.dz * 2, until: performance.now() + 1200 };
      setTimeout(() => { R.gateFlash(ev.gate, true); R.shake(0.35); SFX.play('stomp'); }, Math.min(ms - 300, 1100));
    }
    setTimeout(() => { barTop.classList.remove('in'); barBot.classList.remove('in'); bossCard.hidden = true; }, ms);
  }
  const bossFlashN = { v: 0 };
  function bossPhase(ev) {
    bossBar.classList.remove('shatter'); void bossBar.offsetWidth; bossBar.classList.add('shatter');
    R.shake(0.3); SFX.play('roar'); SFX.play('stomp');
    if (X.boss) R.fx.flash(X.boss.id);
    SFX.music.setIntensity(1);
    ctx.banner(t('bossPhase'), '', 1200);
  }
  function bossDead(ev) {
    const x = ev.x, y = ev.y;
    if (x != null) { // esplosione a piu' stadi con pioggia di scintille
      [0, 250, 600, 1000, 1500].forEach((d, i) => setTimeout(() => {
        const ox = (Math.random() - 0.5) * 2.4, oy = (Math.random() - 0.5) * 2.4;
        R.fx.boom(x + ox, y + oy, 2.4 - i * 0.2, true, i % 2 ? 0x9dff5a : 0); R.shake(0.4); SFX.play('boom', true);
        for (let n = 0; n < 8; n++) R.fx.spark(x + ox, y + oy, [0xffd43b, 0xfff4d6, 0xffa94d][n % 3]);
      }, d));
    }
    setTimeout(() => showStamp(t('bossDown'), 2600, 'big'), 500);
    SFX.music.setMode('calm'); SFX.music.sting('clear');
    X.boss = null; X.bossName = null; bossBar.hidden = true;
  }
  function interStart(ev) {
    const until = performance.now() + (ev.secs || 8) * 1000;
    const n = ev.next || X.wave + 1;
    const mn = modName(ev);
    X.inter = { until, label: `${t('nextWave', { n })}${ev.boss ? ' — BOSS' : ''}${mn ? ' — ' + mn : ''}` };
    interCard.hidden = false;
    SFX.music.setMode('calm'); SFX.play('breather');
    R.setNight(false);
  }
  function lastEnemies(ev) {
    X.last = new Set(ev.ids || []);
    ev.left = (ev.ids || []).length;
    lastPill.textContent = t('lastEnemies'); lastPill.hidden = !X.last.size;
    if (X.last.size) SFX.play('ready');
  }
  function waveClear(ev) {
    X.last = new Set(); lastPill.hidden = true;
    SFX.music.sting('clear');
    if (ev.flawless) showStamp(t('perfectWave'), 2200);
    if (ev.bonus) floatNum(G.pred.x, G.pred.y - 1, '+' + ev.bonus, '#63e6a5');
  }

  // anelli pulsanti sugli ultimi nemici
  const lastRings = [];
  function lastFrame(tanks) {
    let n = 0;
    if (X.last.size) for (const ft of tanks) {
      if (!X.last.has(ft.id)) continue;
      let el = lastRings[n]; if (!el) { el = h('div', 'xlastring'); lastBox.append(el); lastRings[n] = el; }
      const s = R.worldToScreen(ft.x, ft.y, 0.3);
      el.style.display = ''; el.style.transform = `translate(${s.x}px,${s.y}px)`; n++;
    }
    for (let i = n; i < lastRings.length; i++) lastRings[i].style.display = 'none';
  }

  // ------------------------------------------------------------------ relitti e recupero
  function wreckAdd(ev) {
    const m = G.meta.get(ev.id);
    const el = h('div', 'xwreck', `<div class="xrev"><i></i></div><img alt="" src="${sprite('heart', '#ff6b9a')}"><span></span>`);
    el.querySelector('span').textContent = (m && m.name) || ev.name || '';
    wreckBox.append(el);
    X.wrecks.set(ev.id, { id: ev.id, x: ev.x, y: ev.y, p: 0, by: null, el, hex: m ? m.hex : '#fff' });
    X.waveDead = true;
  }
  function wreckProg(id, p, by) {
    const w = X.wrecks.get(id);
    if (!w) return;
    if (p > w.p + 0.001 && performance.now() - X.lastBeep > 120) { X.lastBeep = performance.now(); SFX.play('beepUp', p); R.fx.spark(w.x, w.y, 0x63e6a5); }
    w.p = p; w.by = by == null ? w.by : by;
  }
  function revived(ev) {
    const w = X.wrecks.get(ev.id);
    const x = ev.x != null ? ev.x : w ? w.x : null, y = ev.y != null ? ev.y : w ? w.y : null;
    if (w) { w.el.remove(); X.wrecks.delete(ev.id); }
    if (x != null) { // lampo di luce
      R.fx.ring(x, y, 1.8, 0xffffff, 0.7); R.fx.ring(x, y, 1.2, 0x63e6a5, 0.5);
      for (let i = 0; i < 18; i++) R.fx.spark(x, y, i % 2 ? 0xffffff : 0x63e6a5);
    }
    SFX.play('revived');
  }
  function wreckFrame(now) {
    let meMsg = null;
    for (const w of X.wrecks.values()) {
      const s = R.worldToScreen(w.x, w.y, 1.15);
      w.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-100%)`;
      w.el.firstChild.style.display = w.p > 0 ? '' : 'none';
      w.el.firstChild.style.setProperty('--p', String(Math.min(1, w.p)));
      w.el.classList.toggle('bob', !reduce);
      if (w.p > 0) {
        const byMe = w.by === G.meId, iAm = w.id === G.meId;
        const other = G.meta.get(w.by), dead = G.meta.get(w.id);
        if (byMe) meMsg = t('revivingName', { n: (dead && dead.name) || '?' });
        else if (iAm) meMsg = t('revivingYou', { n: (other && other.name) || '?' });
      }
    }
    if (meMsg) { msg.textContent = meMsg; msg.hidden = false; X.msgUntil = now + 400; } else if (now > X.msgUntil) msg.hidden = true;
  }

  // ------------------------------------------------------------------ eventi e snapshot
  // nomi come da PROTOCOL.md sez. 4: wave, clear, intermission, rvs, rev, gate, last, combo, bossin, phase, push, bossdead, gameover, kill.pts
  function onEvent(ev) {
    switch (ev.e) {
      case 'wave': waveStart(ev); return true;
      case 'clear': waveClear(ev); return false; // il banner "wave cleared" resta di game.js
      case 'combo': { const key = COMBO_CALL[ev.x]; SFX.play('combo', ev.x); if (key) { callout(t(key), '#ffd43b'); SFX.play('milestone'); } return true; }
      case 'bossin': bossIntro(ev); return true;
      case 'phase': bossPhase(ev); return true;
      case 'push': R.fx.ring(ev.x, ev.y, ev.r || 5.5, 0xff6bd6, 0.7, 0.1); return true;
      case 'bossdead': bossDead(ev); return true;
      case 'last': lastEnemies(ev); return true;
      case 'intermission': interStart(ev); return true;
      case 'gate': X.gatePulse.set(ev.i, performance.now() + 4000); R.gateFlash(ev.i); SFX.play('rumble'); return true;
      case 'rvs': { const w = X.wrecks.get(ev.id); if (w) w.by = ev.by; return true; }
      case 'rev': revived(ev); return false; // game.js aggiorna anche la predizione
      case 'gameover': onOver(); return true;
      case 'kill': if (ev.pts) floatNum(ev.x, ev.y, '+' + ev.pts + (ev.cb > 1 ? ' x' + ev.cb : ''), ev.boss ? '#ff6bd6' : '#ffd43b'); return false;
      default: return false;
    }
  }
  // snapshot (solo waves): sc = [punteggio, combo 1..8, tempo combo in decimi], D = [[tankId, x, y, progresso 0-100, by]] x,y in centesimi
  function onSnapshot(m) {
    if (Array.isArray(m.sc)) { X.score = m.sc[0] | 0; X.combo = m.sc[1] | 0; X.comboT = (m.sc[2] || 0) / 40; }
    if (X.combo > X.comboMax) X.comboMax = X.combo;
    if (Array.isArray(m.D)) {
      const ids = new Set();
      for (const r of m.D) {
        ids.add(r[0]);
        if (!X.wrecks.has(r[0])) wreckAdd({ id: r[0], x: r[1] / 100, y: r[2] / 100 });
        wreckProg(r[0], (r[3] || 0) / 100, r[4]);
      }
      for (const id of [...X.wrecks.keys()]) if (!ids.has(id)) { const w = X.wrecks.get(id); w.el.remove(); X.wrecks.delete(id); }
    }
  }
  function onRound(m) {
    X.score = X.shown = 0; X.combo = 0; X.comboT = 0; X.comboMax = 0; X.last = new Set(); X.inter = null; X.boss = null; X.over = false; X.intro = null; X.introCam = null;
    for (const w of X.wrecks.values()) w.el.remove();
    X.wrecks.clear(); X.gatePulse.clear(); for (const f of X.floats) f.el.remove(); X.floats.length = 0;
    interCard.hidden = true; bossBar.hidden = true; lastPill.hidden = true; deadCard.hidden = true; bossCard.hidden = true;
    barTop.classList.remove('in'); barBot.classList.remove('in');
    R.setNight(!!(m.wave && m.wave.mod === 'night' && m.wave.state === 'active'));
    mm.classList.remove('big');
    buildMini();
    if (m.mode === 'waves') { SFX.music.start(); SFX.music.setMode(m.wave && m.wave.boss ? 'boss' : 'play'); } else SFX.music.stop();
  }
  function onOver() { X.over = true; SFX.music.setMode('over'); R.setNight(false); }
  function onTile() { if (!mm.hidden) buildMini(); }

  // ------------------------------------------------------------------ per fotogramma
  function frame(dt, now, tanks, sNow) {
    X.tanks = tanks;
    const mode = G.mode;
    if (R.big) { edgeFrame(now); mmFrame(dt); } else { edges.style.display = 'none'; }
    document.body.classList.toggle('xport', R.view.portrait);
    scoreFrame(dt); floatFrame(now); wreckFrame(now); lastFrame(tanks);
    // intermezzo: conto alla rovescia
    if (X.inter) {
      const left = Math.max(0, Math.ceil((X.inter.until - now) / 1000));
      const s = `<small>${t('intermission')}</small>${esc(X.inter.label)}<em>${left}</em>`;
      if (s !== interCard._s) { interCard.innerHTML = s; interCard._s = s; }
      if (now > X.inter.until) { X.inter = null; interCard.hidden = true; }
    }
    // barra del boss a segmenti
    const bt = tanks.find((x) => x.meta.et && x.meta.et.startsWith('boss'));
    if (bt) {
      X.boss = bt;
      bossBar.hidden = false;
      bossBar.firstChild.textContent = X.bossName || t('et_' + bt.meta.et);
      const f = Math.max(0, Math.min(1, bt.hp / bt.meta.hpMax));
      const on = Math.ceil(f * 24);
      for (let i = 0; i < 24; i++) segs.children[i].className = i < on ? (f <= 0.33 ? 'on lo' : f <= 0.66 ? 'on mid' : 'on') : '';
    } else if (X.boss && !bt) { bossBar.hidden = true; X.boss = null; }
    // morto in ondata: scheda di attesa e schermo desaturato
    const dead = mode === 'waves' && G.phase === 'play' && G.meId && !G.pred.alive && !X.over;
    deadCard.hidden = !dead;
    if (dead && !deadCard._s) { deadCard.innerHTML = `<b>${t('waitTeam')}</b><span>${t('backNextWave')}</span>`; deadCard._s = 1; }
    document.body.classList.toggle('xdeadstage', !!dead);
    // musica: intensita secondo ondata e combo
    X.intensT -= dt;
    if (X.intensT <= 0 && mode === 'waves') {
      X.intensT = 0.5;
      SFX.music.setIntensity(0.15 + Math.min(0.55, X.wave * 0.045) + Math.min(0.3, Math.max(0, X.combo - 1) * 0.06));
    }
    // ritorno a "play" dopo l'intermezzo/boss lo decide l'evento wave; di default in gioco
    if (X.intro && now > X.intro.until) X.intro = null;
  }
  function mmFrame(dt) { X.mmT -= dt; if (X.mmT <= 0) { X.mmT = 0.1; drawMini(); } }
  // posizione di camera forzata (intro del boss); null se non attiva
  function camTarget(now) { return X.introCam && now < X.introCam.until ? X.introCam : null; }
  function cancelIntroCam() { X.introCam = null; }
  function destroy() { root.remove(); document.body.classList.remove('xdeadstage', 'bigmap'); SFX.music.stop(); }

  return { colBox, onEvent, onSnapshot, onRound, onOver, onTile, frame, camTarget, cancelIntroCam, destroy, X, buildMini, wreckAdd, floatNum, callout, showStamp };
}
