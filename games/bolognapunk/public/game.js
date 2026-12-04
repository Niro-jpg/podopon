/* BolognaPunk: schermata di gioco (draft, scelta segreta, gara, podio, fine sessione).
   Principio: il client riproduce i PASSI del server uno alla volta (animazione + riga di narrazione) e solo alla fine
   mostra la vista autorevole. Se le animazioni saltano, lo stato finale e' comunque quello giusto. */
window.GAME = (() => {
  'use strict';
  const { h, $, store, sleep } = BP;
  const t = (...a) => BP.t(...a);
  const tx = (o) => BP.tx(o);

  const KIND_ICON = { start: '🚉', normal: '▫', finish: '🏁', cantiere: '🚧', binari: '🚋', portico: '🏛', osteria: '🍷', torre: '🗼', reno: '🌊', scudati: '🏍', evento: '🎴', esame: '📝', tdays: '🚶', arco: '⛰', bus: '🚌', perso: '❓' };
  const STEP_ICON = { roll: '🎲', power: '⚡', space: '📍', event: '🎴', shield: '🛡', swap: '🔁', stuck: '⏸', skip: '⏸', free: '🔓', finish: '🏁', token: '🚀', extraRoll: '🎲', chainCap: '⛓', turn: '👉', choice: '👆', raceStart: '🚦', raceEnd: '🏆', gameEnd: '🏆', draftPick: '🃏', draftStart: '🃏', runnerChosen: '🔒' };
  const WHY_ICON = { roll: '🎲', power: '⚡', space: '📍', event: '🎴' };
  const MEDAL = ['🥇', '🥈', '🥉'];
  const LONG_MIN = { 2: 17, 3: 21, 4: 21, 5: 17, 6: 21 };

  const G = {
    send: () => {}, openHelp: () => {}, leave: () => {}, root: null, board: null, room: null,
    shown: null, latest: null, queue: [], playing: false, speed: store.get('bp-speed', 1), lessMotion: store.get('bp-less', false),
    BV: null, clockOff: 0, skipHold: null, sel: null, sentFor: -1, pop: null, narrTimer: null, demo: false, lastSeq: null, ready: false,
  };
  const D = () => BP.D;
  const A = () => window.ART;
  const seatInfo = (p) => (G.shown && G.shown.seats && G.shown.seats[p]) || { name: 'P' + (p + 1), avatar: null, faction: null };
  const seatColor = (p) => BP.factionColor(seatInfo(p).faction);
  const you = () => (G.shown ? G.shown.you : null);
  const avatarEl = (p, cls) => { const s = seatInfo(p); return h('span', { class: 'avatar ' + (cls || ''), html: s.avatar ? window.AVATAR.svg(s.avatar) : '' }); };
  const racerDef = (id) => D().racerById[id];
  const portrait = (id, cls) => h('span', { class: 'port ' + (cls || ''), html: A().portraitSVG(racerDef(id) || { id }) });
  const emblem = (fid, size) => A().emblemSVG(fid, size || 24);

  // ================================================================ costruzione
  function ensure(root) {
    if (G.root === root && root.firstChild) return;
    G.root = root;
    root.replaceChildren();
    const e = G.el = {};
    e.bar = h('div', { class: 'g-bar' });
    e.boardHost = h('div', { class: 'g-boardhost' });
    e.narr = h('div', { class: 'g-narr', hidden: true, onclick: () => skipHold() });
    e.speed = h('button', { class: 'g-speed', type: 'button', onclick: toggleSpeed, 'aria-label': t('speed') });
    e.popLayer = h('div', { class: 'g-poplayer' });
    e.rail = h('div', { class: 'g-rail' }); // corridori in gara, in ordine di posizione
    e.spot = h('div', { class: 'g-spot', hidden: true }); // carta personaggio in primo piano
    e.fxl = h('div', { class: 'g-fxl' }); // lampi e scritte grandi
    e.prog = h('div', { class: 'g-prog', hidden: true }); // barra di avanzamento della gara
    e.board = h('div', { class: 'g-board' }, e.boardHost, e.fxl, e.rail, e.popLayer, e.spot, e.narr, e.speed);
    e.panel = h('div', { class: 'g-panel' });
    e.extra = h('div', { class: 'g-extra' });
    e.side = h('div', { class: 'g-side' }, e.panel, e.extra);
    e.main = h('div', { class: 'g-main' }, e.board, e.side);
    e.ov = h('div', { class: 'g-ov', hidden: true });
    root.append(e.bar, e.prog, e.main, e.ov);
    G.pgDots = new Map();
    bindKeys();
    updateSpeedBtn();
    mountBoard();
    clearInterval(G.tick);
    G.tick = setInterval(tickTimer, 250);
  }

  function mountBoard() {
    if (G.board) { try { G.board.dispose(); } catch { /* */ } G.board = null; }
    const e = G.el; e.boardHost.replaceChildren();
    const Dd = D();
    try {
      G.board = window.BOARD3D.createBoard(e.boardHost, {
        track: { spaces: Dd.track }, spaceKinds: Dd.kinds, zones: Dd.zones, lang: BP.lang, reducedMotion: G.lessMotion, me: you() == null ? 0 : you(),
        onPick: onPick,
      });
    } catch (err) { console.error('board', err); G.board = null; }
    window.__board = G.board;
    if (G.shown) syncBoard(G.shown.view);
  }

  function reset() {
    G.inflight = false; G.queue = []; G.playing = false; G.shown = null; G.latest = null; G.BV = null; G.sel = null; G.lastSeq = null; G.sentFor = -1;
    if (G.el) { ovHide(); G.el.narr.hidden = true; clearPop(); spotHide(); G.el.rail.replaceChildren(); G.el.prog.hidden = true; }
    G.actRacer = null; G.leader = null;
  }

  function init(o) { Object.assign(G, o); }
  function setRoom(r) { G.room = r; }
  function toggleSpeed() { G.speed = G.speed === 1 ? 2 : 1; store.set('bp-speed', G.speed); updateSpeedBtn(); }
  function updateSpeedBtn() { if (G.el) G.el.speed.textContent = '×' + G.speed; }
  function setLess(on) { G.lessMotion = !!on; store.set('bp-less', G.lessMotion); if (G.el) mountBoard(); }
  function skipHold() { if (G.skipHold) G.skipHold(); }
  function hold(ms) {
    return new Promise((res) => {
      const to = setTimeout(done, Math.max(30, ms / G.speed));
      function done() { clearTimeout(to); if (G.skipHold === done) G.skipHold = null; res(); }
      G.skipHold = done;
    });
  }
  // un'animazione del tabellone non deve mai bloccare il flusso (tab in background, WebGL perso...)
  const guard = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), sleep(ms)]);

  // ================================================================ regia: carte in primo piano, lampi, scritte
  // carta personaggio in primo piano: 'side' (di lato, non copre la corsa) o 'center' (momento importante)
  function spotShow(racerId, p, ribbon, mode) {
    const e = G.el; const def = racerDef(racerId); if (!e || !def) return;
    let card;
    try { card = A().cardEl(def, { size: 'md', lang: BP.lang, kind: 'racer', owner: p != null ? { colour: seatColor(p), faction: seatInfo(p).faction } : null, factions: D().factions }); } catch { return; }
    e.spot.className = 'g-spot ' + (mode || 'side');
    e.spot.style.setProperty('--pc', p != null ? seatColor(p) : '#ffd43b');
    e.spot.replaceChildren(ribbon ? h('div', { class: 'sp-rib' }, ribbon) : null, h('div', { class: 'sp-card' }, card), p != null ? h('div', { class: 'sp-own' }, avatarEl(p), h('span', null, seatInfo(p).name)) : null);
    e.spot.hidden = false; void e.spot.offsetWidth; e.spot.classList.add('in');
    e.spot.onclick = () => { showRacer(racerId); };
  }
  function spotHide() { if (G.el) { G.el.spot.classList.remove('in'); G.el.spot.hidden = true; } }
  function flash(color) {
    if (!G.el || G.lessMotion) return;
    const f = h('i', { class: 'fl', style: { '--fc': color || '#fff4d6' } });
    G.el.fxl.append(f); setTimeout(() => f.remove(), 520);
  }
  function shake() {
    if (!G.el || G.lessMotion) return;
    const b = G.el.boardHost; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
    setTimeout(() => b.classList.remove('shake'), 460);
  }
  function bigText(text, cls) {
    if (!G.el) return;
    const el = h('div', { class: 'g-big ' + (cls || '') }, text);
    G.el.fxl.append(el); setTimeout(() => el.remove(), 1250);
  }
  function sparkAt(anchor, opts) {
    try {
      const pt = G.board && G.board.pointOf(anchor);
      if (pt && window.JUICE) window.JUICE.burst(pt.x, pt.y, Object.assign({ count: 14, spread: 70 }, opts || {}));
    } catch { /* */ }
  }
  const camFocus = (q) => { try { G.board && G.board.focus(q); } catch { /* */ } };

  // fila dei corridori (ordine di gara) + barra di avanzamento: i personaggi sono sempre in vista
  function renderRail() {
    const e = G.el; if (!e) return;
    const v = G.shown && G.shown.view;
    const bv = G.BV || (v && v.race && v.phase === 'race' ? boardView(v) : null);
    if (!bv || !bv.racers.length) { e.rail.replaceChildren(); e.prog.hidden = true; return; }
    const N = Math.max(1, D().track.length - 1);
    const order = bv.racers.slice().sort((a, b) => (a.place || 99) - (b.place || 99) || b.space - a.space);
    e.rail.replaceChildren(...order.map((r, i) => {
      const st = r.status || {};
      const icons = (st.stuck ? '🍷' : '') + (st.skip ? '⏸' : '') + (st.boost ? '🚀' : '') + (st.shield ? '🏛' : '');
      return h('button', { class: 'rl' + (r.id === G.actRacer ? ' act' : '') + (r.owner === you() ? ' me' : '') + (r.place ? ' fin' : ''), type: 'button', style: { '--pc': r.color }, title: BP.racerName(r.id), onclick: () => showRacer(r.id) },
        h('span', { class: 'rl-rank' }, r.place ? (MEDAL[r.place - 1] || String(r.place)) : String(i + 1)), portrait(r.id, 'rl-port'),
        h('span', { class: 'rl-b' }, h('b', { class: 'rl-n' }, BP.racerName(r.id)), h('span', { class: 'rl-pos' }, (r.place ? '🏁' : '▸ ' + r.space) + (icons ? ' ' + icons : ''))));
    }));
    // barra: i pallini restano gli stessi elementi, così scorrono invece di saltare
    e.prog.hidden = false;
    if (!e.prog.firstChild) e.prog.append(h('i', { class: 'pg-line' }), h('span', { class: 'pg-a' }, '🚉'), h('span', { class: 'pg-z' }, '🏁'));
    const seen = new Set();
    for (const r of bv.racers) {
      seen.add(r.id);
      let dot = G.pgDots.get(r.id);
      if (!dot) { dot = h('span', { class: 'pg-dot', onclick: () => showRacer(r.id) }, portrait(r.id)); G.pgDots.set(r.id, dot); e.prog.append(dot); }
      dot.style.setProperty('--pc', r.color);
      dot.style.left = (Math.min(N, r.space) / N) * 100 + '%';
      dot.classList.toggle('act', r.id === G.actRacer);
      dot.classList.toggle('me', r.owner === you());
    }
    for (const [id, dot] of G.pgDots) if (!seen.has(id)) { dot.remove(); G.pgDots.delete(id); }
  }

  // tastiera: Spazio/Invio = tira il dado, 1 e 2 = scelte
  let keysBound = false;
  function bindKeys() {
    if (keysBound) return; keysBound = true;
    document.addEventListener('keydown', (ev) => {
      if (!G.shown || G.inflight || G.playing || G.queue.length || ev.repeat) return;
      if (ev.target && ev.target.matches && ev.target.matches('input, textarea, select')) return;
      if (document.querySelector('.modal-back, .coach')) return;
      const m = G.shown; const v = m.view; const legal = m.legal || [];
      if (v.phase !== 'race' || !legal.length) return;
      let a = null;
      if (ev.key === ' ' || ev.key === 'Enter') a = legal.length === 1 ? legal[0] : null;
      else if (ev.key === '1' || ev.key === '2') a = legal.length > 1 ? legal[Number(ev.key) - 1] : null;
      if (a) { ev.preventDefault(); act(a); }
    });
  }

  // ================================================================ messaggi dal server
  function onState(m) {
    G.latest = m;
    G.clockOff = m.now - Date.now();
    if (G.demo) m.__demo = true;
    G.queue.push(m);
    pump();
  }
  async function pump() {
    if (G.playing) return;
    G.playing = true;
    try {
      while (G.queue.length) {
        const m = G.queue.shift();
        const gapFree = G.lastSeq == null || m.fromSeq === G.lastSeq;
        // se il client e' in ritardo di 3+ messaggi si salta l'animazione dei piu' vecchi per recuperare
        const animate = m.steps.length && gapFree && !document.hidden && G.shown !== null && G.queue.length < 3;
        if (animate) { renderPanel(); await playBatch(m); }
        G.shown = m; G.lastSeq = m.seq;
        apply(m);
      }
    } catch (err) { console.error('pump', err); }
    G.playing = false;
    if (G.latest) renderPanel();
  }

  // ================================================================ applicazione dello stato autorevole
  function apply(m) {
    const v = m.view;
    G.BV = null;
    syncBoard(v);
    ovHide();
    G.el.narr.hidden = !G.narrKeep;
    // chi tocca adesso e chi è in testa
    const rc = v.race && v.phase === 'race' ? v.race : null;
    G.actRacer = rc && rc.phase !== 'over' ? (rc.phase === 'choice' && rc.pending ? rc.pending.racer : rc.byPlayer[rc.active]) : null;
    if (rc) {
      const live = Object.values(rc.racers).filter((r) => !r.fin).sort((a, b) => b.pos - a.pos);
      const lead = live[0] && live[0].pos > 0 && (!live[1] || live[0].pos > live[1].pos) ? live[0].id : null;
      if (lead && G.leader && lead !== G.leader && window.JUICE && !G.demo) window.JUICE.toast('🔥 ' + BP.racerName(lead) + (BP.lang === 'it' ? ' passa in testa!' : ' takes the lead!'));
      if (lead) G.leader = lead;
    } else G.leader = null;
    spotHide();
    renderRail();
    renderBar(); renderPanel(); renderExtra();
    if (v.phase === 'draft') renderDraft();
    else if (v.phase === 'choose') renderPick();
    else if (v.phase === 'over' || m.over) renderFinal();
    maybeCoach();
  }

  function racerStatus(v, r) {
    const def = racerDef(r.id);
    const sp = D().track[r.pos];
    const shield = !!(sp && sp.kind === 'portico') || (def && def.power.effect === 'alwaysSheltered');
    return { skip: !!r.skip, stuck: !!r.stuck, boost: !!r.turbo, shield: !!shield && !r.fin };
  }
  function boardView(v) {
    const racers = []; const tokens = [];
    if (v.race) {
      for (const r of Object.values(v.race.racers)) {
        const def = racerDef(r.id) || {};
        racers.push({ id: r.id, owner: r.p, name: def.name, type: r.id, tags: def.tags, space: r.pos, place: r.finOrder > 0 ? r.finOrder : undefined, status: racerStatus(v, r), color: seatColor(r.p) });
        if (def.power && def.power.effect === 'dogGuard' && !r.fin) tokens.push({ kind: 'dog', space: r.pos, owner: r.p });
      }
    }
    return { racers, tokens, you: you() == null ? 0 : you() };
  }
  function syncBoard(v) {
    if (!G.board) return;
    try {
      if (G.board.setYou) G.board.setYou(v.you == null ? 0 : v.you); G.board.setState(boardView(v)); G.board.follow(null);
      // su schermi stretti il tabellone intero ha pedine minuscole: si inquadra il corridore di turno
      const narrow = G.el.boardHost.clientWidth < 620; const rid = v.race && v.phase === 'race' && v.race.phase !== 'over' ? (v.race.phase === 'choice' && v.race.pending ? v.race.pending.racer : v.race.byPlayer[v.race.active]) : null;
      if (narrow && rid) G.board.focus({ racer: rid }); else G.board.fit();
    } catch (e) { console.error(e); }
  }
  function pushBV() { if (G.board && G.BV) { try { G.board.setState(G.BV); } catch (e) { console.error(e); } } renderRail(); }

  // ================================================================ riproduzione dei passi
  function narrate(step, opts = {}) {
    const e = G.el;
    const cause = step.k === 'move' ? (WHY_ICON[step.why] || '👣') : (STEP_ICON[step.k] || '•');
    const rid = opts.racer || step.racer || (step.runners && null);
    const side = rid ? h('span', { class: 'n-port', style: { '--pc': seatColor(step.p != null ? step.p : (G.BV && G.BV.racers.find((r) => r.id === rid) || {}).owner) } }, portrait(rid)) : null;
    e.narr.replaceChildren(side, h('span', { class: 'n-ico' }, cause), h('span', { class: 'n-txt' }, tx(step.text)), h('span', { class: 'n-skip' }, '›'));
    e.narr.hidden = false;
    e.narr.classList.remove('pulse'); void e.narr.offsetWidth; e.narr.classList.add('pulse');
  }
  const readTime = (step, base) => Math.min(2600, base + 22 * (tx(step.text) || '').length);
  function clearPop() { if (G.el) G.el.popLayer.replaceChildren(); }
  function popCard(kind, anchor, node) {
    const layer = G.el.popLayer; layer.replaceChildren();
    const el = h('div', { class: 'g-pop ' + kind }, node);
    layer.append(el);
    const br = G.el.board.getBoundingClientRect();
    let pt = null; try { pt = G.board && G.board.pointOf(anchor); } catch { /* */ }
    const w = Math.min(300, br.width - 16);
    el.style.width = w + 'px';
    const hh = el.offsetHeight || 90;
    let x = pt ? pt.x - br.left : br.width / 2, y = pt ? pt.y - br.top : br.height / 2;
    x = Math.max(w / 2 + 8, Math.min(br.width - w / 2 - 8, x));
    let top = y - hh - 34; if (top < 6) top = y + 46;
    top = Math.max(6, Math.min(br.height - hh - 70, top));
    el.style.left = (x - w / 2) + 'px'; el.style.top = top + 'px';
  }
  function powerNode(step) {
    const def = racerDef(step.racer) || {};
    return h('div', { class: 'pop-in' }, portrait(step.racer, 'pop-port'), h('div', { class: 'pop-t' }, h('b', { class: 'pop-k' }, t('powerPop')), h('span', { class: 'pop-n' }, tx(def.name)), h('span', { class: 'pop-x' }, tx(def.text))));
  }
  function spaceNode(step) {
    const sp = D().track[step.space] || {}; const k = D().kindById[sp.kind] || {};
    return h('div', { class: 'pop-in' }, h('span', { class: 'pop-ico' }, KIND_ICON[sp.kind] || '📍'), h('div', { class: 'pop-t' }, h('b', { class: 'pop-k' }, t('spacePop')), h('span', { class: 'pop-n' }, BP.spaceName(step.space)), h('span', { class: 'pop-x' }, tx(k.text))));
  }
  function eventNode(step) {
    const ev = D().eventById[step.event] || {};
    return h('div', { class: 'pop-in' }, h('span', { class: 'port pop-port', html: A().portraitSVG(ev, 'event') }), h('div', { class: 'pop-t' }, h('b', { class: 'pop-k' }, t('eventPop')), h('span', { class: 'pop-n' }, tx(ev.name)), h('span', { class: 'pop-x' }, tx(ev.text))));
  }
  const bvRacer = (id) => G.BV && G.BV.racers.find((r) => r.id === id);
  function setStatus(id, patch) { const r = bvRacer(id); if (r) r.status = Object.assign({}, r.status, patch); }
  function shieldAt(r) { const sp = D().track[r.space]; const def = racerDef(r.id); return !!(sp && sp.kind === 'portico') || !!(def && def.power.effect === 'alwaysSheltered'); }

  async function playBatch(m) {
    const prev = G.shown;
    G.BV = prev && prev.view.race && prev.view.phase === 'race' ? boardView(prev.view) : (prev ? boardView(prev.view) : { racers: [], tokens: [], you: 0 });
    const moves = m.steps.filter((s) => s.k === 'move').length;
    const quick = moves > 8 ? 0.55 : 1;
    const sp0 = G.speed; if (quick < 1) G.speed = G.speed * 1.8;
    try {
      for (const st of m.steps) await playStep(st, m);
    } catch (err) { console.error('playBatch', err); }
    G.speed = sp0;
    clearPop(); spotHide();
    if (G.board) { try { G.board.follow(null); } catch { /* */ } }
    G.narrKeep = false;
    await hold(250);
  }

  async function playStep(st, m) {
    const b = G.board;
    const follow = (id) => { if (b && id) { try { b.follow(id); } catch { /* */ } } };
    switch (st.k) {
      case 'turn':
        // la carta del corridore di turno entra di lato e resta finché non si muove
        G.actRacer = st.racer; renderRail();
        follow(st.racer); narrate(st); spotShow(st.racer, st.p, null, 'side');
        if (st.p === you() && !G.demo) bigText(t('yourTurn'), 'mine');
        await hold(650); break;
      case 'roll': {
        follow(st.racer);
        if (st.animate && b) { SFX.play('dieRattle'); await guard(b.rollDie({ values: st.dice, by: st.racer }), 6000); SFX.play('thud'); shake(); sparkAt({ racer: st.racer }, { count: 8, spread: 40 }); }
        narrate(st);
        if (st.value != null && st.animate) bigText((st.value >= 6 ? '★ ' : '') + st.value, st.value >= 6 ? 'six' : 'num');
        await hold(readTime(st, 650)); break;
      }
      case 'move': {
        if (st.why === 'roll') spotHide();
        follow(st.racer);
        const r = bvRacer(st.racer); if (r) r.space = st.to; pushBV();
        const back = st.to < st.from; const n = Math.min(8, Math.abs(st.to - st.from));
        for (let i = 0; i < n; i++) setTimeout(() => SFX.play('hop', i), 160 * i + 120);
        if (back && st.why !== 'roll') { SFX.play('trombone'); shake(); flash('#f0435a'); }
        // volata finale: le ultime caselle si guardano col fiato sospeso
        const tense = st.to >= D().track.length - 6 && !back;
        G.el.board.classList.toggle('tense', tense);
        narrate(st);
        const anim = b ? guard(b.playStep(st), 400 + 330 * n + 1500) : sleep(300);
        await anim;
        if (!back && n >= 5) sparkAt({ racer: st.racer }, { count: 10, spread: 50 });
        await hold(st.why === 'roll' ? 450 : readTime(st, 700));
        G.el.board.classList.remove('tense'); break;
      }
      case 'swap': {
        const a = bvRacer(st.a), c = bvRacer(st.b);
        if (a && c) { const ta = a.space; a.space = st.aTo != null ? st.aTo : c.space; c.space = st.bTo != null ? st.bTo : ta; }
        pushBV(); narrate(st, { racer: st.a }); SFX.play('power'); flash('#5ad1ff');
        sparkAt({ racer: st.a }); sparkAt({ racer: st.b });
        await guard(b && b.playStep(st), 3000); await hold(readTime(st, 900)); break;
      }
      case 'power': {
        // il potere è il momento del personaggio: carta grande al centro, lampo nel suo colore, zoom
        const pr = bvRacer(st.racer); const pp = st.p != null ? st.p : (pr ? pr.owner : null);
        camFocus({ racer: st.racer }); SFX.play('power'); narrate(st);
        spotShow(st.racer, pp, '⚡ ' + t('powerPop'), 'center'); flash(pp != null ? seatColor(pp) : '#ffd43b');
        sparkAt({ racer: st.racer }, { count: 18, spread: 90 });
        await guard(b && b.playStep(st), 2500); await hold(readTime(st, 1300)); spotHide(); follow(st.racer); break;
      }
      case 'space':
        follow(st.racer); narrate(st); popCard('space', { racer: st.racer }, spaceNode(st)); sparkAt({ racer: st.racer }, { count: 10, spread: 50, colors: ['#63e6a5', '#fff4d6'] });
        await guard(b && b.playStep(st), 2500); await hold(readTime(st, 1100)); clearPop(); break;
      case 'event':
        narrate(st); popCard('event', { racer: st.racer }, eventNode(st)); SFX.play('announce'); flash('#5ad1ff'); bigText(BP.lang === 'it' ? 'EVENTO!' : 'EVENT!', 'event');
        await hold(readTime(st, 1500)); clearPop(); break;
      case 'shield': narrate(st); await guard(b && b.playStep(st), 1500); await hold(readTime(st, 900)); break;
      case 'stuck': setStatus(st.racer, st.why === 'osteria' ? { stuck: true } : { skip: true }); pushBV(); narrate(st); SFX.play('trombone'); shake(); await guard(b && b.playStep(st), 2000); await hold(readTime(st, 900)); break;
      case 'skip': narrate(st); await guard(b && b.playStep(st), 2000); await hold(readTime(st, 800)); break;
      case 'free': setStatus(st.racer, st.why === 'rested' ? { skip: false, stuck: false } : (st.why === 'event' ? { skip: false } : { stuck: false })); pushBV(); narrate(st); await guard(b && b.playStep(st), 2000); await hold(readTime(st, 800)); break;
      case 'token': setStatus(st.racer, { boost: !!st.on }); pushBV(); narrate(st); SFX.play(st.on ? 'item' : 'pop'); await guard(b && b.playStep(st), 1500); await hold(readTime(st, 800)); break;
      case 'extraRoll': case 'chainCap': narrate(st); await hold(readTime(st, 800)); break;
      case 'finish': {
        const r = bvRacer(st.racer); if (r) r.place = st.place; pushBV();
        camFocus({ racer: st.racer });
        narrate(st); SFX.play('fanfare'); flash('#ffd43b');
        spotShow(st.racer, st.p != null ? st.p : (r ? r.owner : null), (MEDAL[st.place - 1] || '🏁') + ' +' + (st.points || 0), 'center');
        if (window.JUICE && !G.lessMotion) window.JUICE.confetti();
        await guard(b && b.playStep(st), 2500); await hold(readTime(st, 1500)); spotHide(); break;
      }
      case 'choice': narrate(st); await hold(readTime(st, 700)); break;
      case 'draftStart': narrate(st); await hold(500); break;
      case 'draftPick': narrate(st, { racer: st.racer }); SFX.play('pop'); await hold(G.el.ov.hidden ? 850 : 300); break;
      case 'runnerChosen': await hold(200); break;
      case 'raceStart': G.BV = { racers: st.runners.map((r) => { const def = racerDef(r.racer) || {}; return { id: r.racer, owner: r.p, name: def.name, type: r.racer, tags: def.tags, space: 0, status: {}, color: seatColor(r.p) }; }), tokens: [], you: you() == null ? 0 : you() };
        ovHide(); await playReveal(st); pushBV();
        // panoramica: prima il traguardo in cima a San Luca, poi la partenza, poi tutta la pista
        if (b && !G.lessMotion) {
          camFocus({ space: D().track.length - 1 }); bigText('🏁 ' + BP.spaceName(D().track.length - 1), 'goal'); await hold(1300);
          camFocus({ space: 0 }); await hold(900);
        }
        if (b) { try { b.fit(); } catch { /* */ } } break;
      case 'raceEnd': narrate(st); await playPodium(st); break;
      case 'gameEnd': narrate(st); SFX.play('fanfare'); await hold(1800); break;
      default: if (st.text) { narrate(st); await hold(900); }
    }
  }

  // ================================================================ barra in alto (gara + classifica)
  function renderBar() {
    const v = G.shown.view; const e = G.el;
    const n = v.numRaces;
    const raceNo = Math.min(n, v.raceNo + (v.phase === 'over' ? 0 : 1));
    const chips = v.players.map((pl) => {
      const active = v.phase === 'race' && v.race && v.race.phase !== 'over' && E_active(v) === pl.id;
      const si = seatInfo(pl.id);
      return h('div', { class: 'chip-p' + (active ? ' active' : '') + (pl.id === v.you ? ' me' : ''), style: { '--pc': seatColor(pl.id) }, title: si.name },
        h('span', { class: 'cp-av' }, avatarEl(pl.id)), h('span', { class: 'cp-n' }, si.name), h('b', { class: 'cp-pts' }, String(pl.points)), si.bot && !si.human ? null : null, G.shown.seats[pl.id] && G.shown.seats[pl.id].bot ? h('i', { class: 'cp-bot' }, '🤖') : null);
    });
    e.bar.replaceChildren(h('div', { class: 'g-race' }, h('span', null, t('raceOf', { k: raceNo, n })), v.phase === 'race' && v.race ? h('small', null, 'R' + v.race.round) : null), h('div', { class: 'g-chips' }, chips));
  }
  const E_active = (v) => (v.race.phase === 'choice' && v.race.pending ? v.race.pending.p : v.race.active);

  // ================================================================ pannello inferiore
  const myRacerState = () => { const v = G.shown.view; return v.race && v.you != null ? v.race.racers[v.race.byPlayer[v.you]] : null; };
  function statusWords(r) {
    const out = [];
    const def = racerDef(r.id);
    if (r.skip) out.push(['⏸', t('st_skip')]);
    if (r.stuck) out.push(['🍷', t('st_stuck')]);
    if (r.turbo) out.push(['🚀', t('st_turbo')]);
    if (r.idle && !r.skip && !r.stuck) out.push(['💤', t('st_idle')]);
    const sp = D().track[r.pos];
    if ((sp && sp.kind === 'portico') || (def && def.power.effect === 'alwaysSheltered')) out.push(['🏛', t('st_shield')]);
    if (r.fin) out.push(['🏁', t('st_fin')]);
    return out;
  }
  function badges(v, r) {
    const out = [];
    const others = Object.values(v.race.racers).filter((x) => x.id !== r.id && !x.fin);
    if (others.length && others.every((x) => x.pos > r.pos)) out.push(['⬆', t('badge_last')]);
    const arco = D().track.findIndex((s) => s.kind === 'arco');
    if (arco >= 0 && r.pos >= arco) out.push(['⛰', t('badge_climb')]);
    statusWords(r).forEach((s) => out.push(s));
    return out;
  }

  function renderPanel() {
    if (!G.shown || !G.el) return;
    const v = G.shown.view; const e = G.el; const m = G.shown;
    const busy = G.playing || G.queue.length > 0;
    G.el.board.classList.toggle('my-turn', false);
    if (v.phase !== 'race' || !v.race) {
      e.panel.replaceChildren(h('div', { class: 'pn-wait' }, v.phase === 'draft' ? t('draftTitle') : v.phase === 'choose' ? t('chooseTitle') : t('finalTitle')));
      return;
    }
    const race = v.race;
    const actor = E_active(v);
    const mine = !busy && v.you != null && m.legal && m.legal.length > 0;
    const ar = race.racers[race.byPlayer[actor]] || race.racers[race.pending && race.pending.racer];
    if (!ar) { e.panel.replaceChildren(); return; }
    const def = racerDef(ar.id);
    let content;
    if (mine && race.phase === 'choice' && race.pending && race.pending.p === v.you) {
      const pen = race.pending;
      const opts = pen.options.map((o, i) => h('button', { class: 'btn btn-big choice-b ' + (i ? 'btn-cyan' : 'btn-yellow'), type: 'button', disabled: !!G.inflight, onclick: () => act({ type: 'choose', p: v.you, option: i }), onmouseenter: () => hl([o.to]), onfocus: () => hl([o.to]) },
        h('span', { class: 'cb-l' }, tx(o.label)), h('small', { class: 'cb-s' }, o.to != null ? t('goesTo', { n: o.to }) + ' · ' + BP.spaceName(o.to) : '')));
      hl(pen.options.map((o) => o.to));
      content = [h('div', { class: 'pn-head' }, h('span', { class: 'pn-title' }, t('yourTurn') + ' ' + t('choiceTitle')), portrait(ar.id, 'pn-port'), h('div', { class: 'pn-who' }, h('b', null, tx(def.name)), h('span', null, tx(def.text)))), h('div', { class: 'choice-row' }, opts)];
    } else if (mine) {
      const call = m.legal.some((a) => a.call);
      const rollBtn = (a, label, cls) => h('button', { class: 'btn btn-big roll-b ' + cls, type: 'button', disabled: !!G.inflight, onclick: () => act(a) }, h('span', { class: 'rb-die' }, '🎲'), label);
      G.el.board.classList.add('my-turn');
      content = [h('div', { class: 'pn-head' }, h('span', { class: 'pn-title my' }, t('yourTurn')), portrait(ar.id, 'pn-port'), h('div', { class: 'pn-who' }, h('b', null, tx(def.name)), h('span', null, tx(def.text)))),
        badgesEl(badges(v, ar)),
        call ? h('p', { class: 'pn-hint' }, t('callHelp')) : h('p', { class: 'pn-hint roll' }, t('rollHint')),
        call ? h('div', { class: 'choice-row' }, rollBtn(m.legal.find((a) => a.call === 'even'), t('rollEven'), 'btn-primary'), rollBtn(m.legal.find((a) => a.call === 'odd'), t('rollOdd'), 'btn-yellow'))
          : rollBtn(m.legal[0], t('roll'), 'btn-primary')];
      hl([]);
    } else {
      hl([]);
      const si = seatInfo(actor);
      const isMe = actor === v.you;
      const title = busy ? t('watching') : (isMe ? t('yourTurn') : si.bot && !(G.room && false) ? t('theirTurn', { name: si.name }) : t('theirTurn', { name: si.name }));
      content = [h('div', { class: 'pn-head' }, avatarEl(actor, 'pn-av'), h('span', { class: 'pn-title' }, title), portrait(ar.id, 'pn-port'), h('div', { class: 'pn-who' }, h('b', null, tx(def.name)), h('span', null, tx(def.text)))),
        badgesEl(badges(v, ar)), si.bot && !busy ? h('p', { class: 'pn-hint' }, '🤖 ' + t('botTurn', { name: si.name })) : null, v.you == null ? h('p', { class: 'pn-hint' }, t('spectating')) : null];
    }
    e.panel.classList.toggle('compact', busy);
    e.panel.replaceChildren(...content.filter(Boolean), h('div', { class: 'tbar', hidden: true }, h('i'), h('span')));
    tickTimer();
  }
  const badgesEl = (list) => (list.length ? h('div', { class: 'badges' }, list.map(([i, s]) => h('span', { class: 'badge' }, h('b', null, i), s))) : null);
  function hl(spaces) { try { G.board && G.board.setHighlights({ spaces: spaces.filter((x) => x != null), racers: [] }); } catch { /* */ } }

  function act(a) {
    if (!G.shown || G.inflight) return;
    G.inflight = true; G.sentFor = G.shown.seq;
    SFX.play('click');
    G.send({ t: 'act', id: G.shown.seq, a });
    renderPanel();
    if (G.shown.view.phase === 'draft' || G.shown.view.phase === 'choose') { /* gli overlay si ridisegnano con lo stato nuovo */ }
  }

  // timer: barra che si svuota dalla fine dell'animazione alla scadenza
  function tickTimer() {
    const m = G.shown; if (!m || !G.el) return;
    const bars = G.root.querySelectorAll('.tbar');
    for (const bar of bars) {
      const busy = G.playing || G.queue.length > 0;
      if (!m.deadline || busy || m.over) { bar.hidden = true; continue; }
      const now = Date.now() + G.clockOff; const start = Math.max(m.readyAt || 0, m.now - 50);
      const total = Math.max(1000, m.deadline - start); const left = Math.max(0, m.deadline - now);
      bar.hidden = false;
      bar.firstChild.style.width = Math.min(100, (left / total) * 100) + '%';
      bar.classList.toggle('low', left < 5000);
      bar.lastChild.textContent = Math.ceil(left / 1000) + ' s';
    }
  }

  // ================================================================ colonna laterale (squadre + log)
  const logLines = [];
  function renderExtra() {
    const v = G.shown.view; const e = G.el;
    const teams = v.players.map((pl) => h('div', { class: 'team', style: { '--pc': seatColor(pl.id) } }, avatarEl(pl.id, 'tm-av'), h('span', { class: 'tm-n' }, seatInfo(pl.id).name), h('span', { class: 'tm-r' }, pl.team.map((id) => h('span', { class: 'tm-p' + (pl.spent.includes(id) ? ' spent' : ''), title: BP.racerName(id), onclick: () => showRacer(id) }, portrait(id))))));
    const items = [];
    for (const m of G.shown ? [G.shown] : []) for (const s of m.steps || []) if (s.text) logLines.push(s);
    while (logLines.length > 60) logLines.shift();
    const lg = logLines.slice(-14).reverse().map((s) => h('li', null, h('b', null, STEP_ICON[s.k] || '•'), ' ', tx(s.text)));
    e.extra.replaceChildren(h('div', { class: 'ex-t' }, t('draftTeam')), h('div', { class: 'teams' }, teams), h('ol', { class: 'g-log' }, lg), items);
  }

  // ================================================================ draft
  const tile = (id, o = {}) => {
    const def = racerDef(id) || {};
    return h('button', { class: 'tile' + (o.sel ? ' sel' : '') + (o.dim ? ' dim' : '') + (o.spent ? ' spent' : ''), type: 'button', disabled: !!o.disabled, onclick: o.onclick, 'aria-pressed': o.sel ? 'true' : 'false' },
      portrait(id, 'tl-port'), h('span', { class: 'tl-body' }, h('b', { class: 'tl-name' }, tx(def.name)), h('span', { class: 'tl-power' }, tx(def.text)), o.tag ? h('i', { class: 'tl-tag' }, o.tag) : null));
  };
  function ovHide() { const ov = G.el.ov; ov.hidden = true; ov.replaceChildren(); ov.classList.remove('reveal'); G.el.main.style.visibility = ''; }
  function ovShow(...kids) { const ov = G.el.ov; ov.hidden = false; G.el.main.style.visibility = 'hidden'; ov.replaceChildren(...kids); return ov; }
  function teamsStrip(v) {
    return h('div', { class: 'teams strip' }, v.players.map((pl) => h('div', { class: 'team', style: { '--pc': seatColor(pl.id) } }, avatarEl(pl.id, 'tm-av'), h('span', { class: 'tm-n' }, seatInfo(pl.id).name),
      h('span', { class: 'tm-r' }, Array.from({ length: v.teamSize }, (_, i) => { const id = pl.team[i]; return id ? h('span', { class: 'tm-p', title: BP.racerName(id), onclick: () => showRacer(id) }, portrait(id)) : h('span', { class: 'tm-p empty' }, '·'); })))));
  }
  function renderDraft() {
    const m = G.shown; const v = m.view;
    const d = v.draft; const mine = m.legal && m.legal.length > 0;
    const cur = d.order[d.idx];
    if (!d.pool.includes(G.sel)) G.sel = null;
    const head = mine ? t('draftYou') : t('draftThem', { name: seatInfo(cur).name });
    const grid = h('div', { class: 'tiles' }, d.pool.map((id) => tile(id, { sel: G.sel === id, disabled: !mine, dim: !mine, onclick: () => { G.sel = G.sel === id ? null : id; SFX.play('pop'); renderDraft(); } })));
    const confirm = h('div', { class: 'confirm' }, mine && G.sel ? h('button', { class: 'btn btn-primary btn-big', type: 'button', disabled: !!G.inflight, onclick: () => { act({ type: 'draft', p: v.you, racer: G.sel }); } }, t('draftPick') + ': ' + BP.racerName(G.sel)) : h('span', { class: 'cf-hint' }, t('draftHelp', { n: v.teamSize })));
    ovShow(h('div', { class: 'ov-scroll' }, h('h2', { class: 'ov-h' }, t('draftTitle')), h('div', { class: 'ov-banner' + (mine ? ' my' : '') }, avatarEl(cur), h('span', null, head)), h('div', { class: 'tbar' }, h('i'), h('span')), teamsStrip(v), grid), confirm);
    tickTimer();
  }

  // ================================================================ scelta segreta
  function renderPick() {
    const m = G.shown; const v = m.view; const me = v.you; const pl = me != null ? v.players[me] : null;
    const mineOpen = m.legal && m.legal.length > 0;
    const status = h('div', { class: 'pick-st' }, v.players.map((p) => { const done = p.id === me ? !!p.choice : !!p.chosen || !!p.choice; return h('span', { class: 'ps' + (done ? ' ok' : ''), style: { '--pc': seatColor(p.id) } }, avatarEl(p.id), done ? '✓' : '…', h('small', null, done ? t('chosen') : t('thinking'))); }));
    let body;
    if (!pl) body = h('p', { class: 'ov-sub' }, t('spectating'));
    else {
      if (!pl.team.includes(G.sel) || pl.spent.includes(G.sel)) G.sel = pl.choice || null;
      body = h('div', { class: 'tiles' }, pl.team.map((id) => { const spent = pl.spent.includes(id); return tile(id, { sel: (pl.choice || G.sel) === id, spent, dim: spent, disabled: !mineOpen || spent, tag: spent ? t('spent') : null, onclick: () => { G.sel = id; SFX.play('pop'); renderPick(); } }); }));
    }
    const confirm = h('div', { class: 'confirm' }, mineOpen && G.sel ? h('button', { class: 'btn btn-primary btn-big', type: 'button', disabled: !!G.inflight, onclick: () => act({ type: 'pickRunner', p: me, racer: G.sel }) }, t('chooseGo') + ': ' + BP.racerName(G.sel)) : h('span', { class: 'cf-hint' }, pl && pl.choice ? '🔒 ' + t('locked') : (mineOpen ? t('tapCard') : '')));
    ovShow(h('div', { class: 'ov-scroll' }, h('h2', { class: 'ov-h' }, t('chooseTitle')), h('p', { class: 'ov-sub' }, t('chooseSub')), h('div', { class: 'tbar' }, h('i'), h('span')), status, body), confirm);
    tickTimer();
  }

  // ================================================================ rivelazione, podio, fine
  async function playReveal(st) {
    const runners = st.runners.map((r, i) => h('div', { class: 'rv', style: { '--pc': seatColor(r.p), animationDelay: (i * 220) + 'ms' }, onclick: () => showRacer(r.racer) }, avatarEl(r.p, 'rv-av'), portrait(r.racer, 'rv-port'), h('div', { class: 'rv-b' }, h('b', null, BP.racerName(r.racer)), h('span', null, tx((racerDef(r.racer) || {}).text)))));
    const cd = h('div', { class: 'rv-cd' }, ' ');
    ovShow(h('div', { class: 'ov-scroll rv-wrap' }, h('h2', { class: 'ov-h' }, t('revealTitle')), h('p', { class: 'ov-sub' }, tx(st.text)), h('div', { class: 'rv-list' }, runners)), cd);
    G.el.ov.classList.add('reveal');
    st.runners.forEach((r, i) => setTimeout(() => SFX.play('pop'), i * 220 + 120));
    await hold(2200 + st.runners.length * 220);
    for (const n of ['3', '2', '1']) { cd.textContent = n; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop'); SFX.play('tick'); await hold(750); }
    cd.textContent = t('go'); cd.classList.add('go'); SFX.play('go'); await hold(650);
    ovHide();
  }
  async function playPodium(st) {
    const v = G.latest ? G.latest.view : G.shown.view;
    const places = st.places;
    const gain = {}; places.forEach((p) => { gain[p.p] = p.points; });
    const rows = st.standings.map((s) => ({ p: s.p, from: s.points - (gain[s.p] || 0), to: s.points })).sort((a, b) => b.to - a.to);
    const slot = (pl, cls) => pl ? h('div', { class: 'pd ' + cls, style: { '--pc': seatColor(pl.p) } }, h('div', { class: 'pd-who' }, portrait(pl.racer, 'pd-port'), h('b', null, BP.racerName(pl.racer)), h('span', { class: 'pd-pl' }, avatarEl(pl.p), seatInfo(pl.p).name)), h('div', { class: 'pd-block' }, h('span', { class: 'pd-m' }, MEDAL[pl.place - 1] || ''), h('b', null, '+' + pl.points))) : h('div', { class: 'pd empty' });
    const ranks = rows.map((r) => h('div', { class: 'sr', style: { '--pc': seatColor(r.p) } }, avatarEl(r.p), h('span', { class: 'sr-n' }, seatInfo(r.p).name), h('b', { class: 'sr-p', 'data-to': r.to }, String(r.from))));
    const fac = G.shown.seats[places[0].p] && G.shown.seats[places[0].p].faction;
    const cheer = fac && D().factionById[fac] ? tx(D().factionById[fac].cheer) : '';
    const done = h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => skipHold() }, t('next'));
    ovShow(h('div', { class: 'ov-scroll' }, h('h2', { class: 'ov-h' }, t('podium')), h('div', { class: 'podium3' }, slot(places[1], 'p2'), slot(places[0], 'p1'), slot(places[2], 'p3')), cheer ? h('p', { class: 'ov-cheer', style: { '--pc': seatColor(places[0].p) } }, '“' + cheer + '”') : null, h('div', { class: 'h-title' }, t('points')), h('div', { class: 'standrows' }, ranks)), h('div', { class: 'confirm' }, done));
    SFX.play('fanfare');
    if (!BP.reduce || true) window.FX && window.FX.rain && !G.lessMotion && window.FX.rain({});
    await sleep(500);
    G.el.ov.querySelectorAll('.sr-p').forEach((el) => window.FX.countUp(el, Number(el.dataset.to), 900, Number(el.textContent)));
    await hold(6500);
    ovHide();
  }
  function renderFinal() {
    const m = G.shown; const R = m.results || { scores: [] };
    const sc = (R.scores && R.scores.length ? R.scores : []).slice().sort((a, b) => a.rank - b.rank);
    if (!sc.length) return;
    const win = sc[0]; const wi = seatInfo(win.p);
    const fd = D().factionById[win.faction] || {};
    const tie = sc.length > 1 && sc[1].points === win.points;
    const rows = sc.map((s) => h('tr', { class: s.p === m.you ? 'mine-row' : '', style: { '--pc': seatColor(s.p) } }, h('td', null, String(s.rank)), h('td', null, h('div', { class: 'nmc' }, avatarEl(s.p), h('span', null, seatInfo(s.p).name), h('span', { class: 'fem', html: emblem(s.faction, 20) }))), h('td', { class: 'tot' }, String(s.points)), h('td', null, '🥇' + s.golds + ' 🥈' + s.silvers + ' 🥉' + s.bronzes)));
    const host = G.room && G.room.hostId === G.room.you;
    ovShow(h('div', { class: 'ov-scroll fin' }, h('div', { class: 'win-t' }, '🏆 ' + (win.p === m.you ? t('youWin') : t('winner', { name: wi.name }))), h('div', { class: 'fin-who', style: { '--pc': seatColor(win.p) } }, avatarEl(win.p, 'big'), h('span', { class: 'fem big', html: emblem(win.faction, 56) }), h('b', null, tx(fd.name))),
      h('p', { class: 'ov-cheer', style: { '--pc': seatColor(win.p) } }, '“' + tx(fd.cheer) + '”'),
      h('div', { class: 'tbl-wrap' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, t('player')), h('th', null, t('points')), h('th', null, t('medals')))), h('tbody', null, rows))),
      tie ? h('p', { class: 'muted' }, t('tiebreak')) : null),
    h('div', { class: 'confirm fin-act' }, host ? h('button', { class: 'btn btn-primary btn-big', type: 'button', onclick: () => G.send({ t: 'rematch' }) }, t('rematch')) : h('span', { class: 'cf-hint' }, t('waitHost2')),
      host ? h('button', { class: 'btn btn-yellow', type: 'button', onclick: () => G.send({ t: 'lobby' }) }, t('toLobby')) : null, h('button', { class: 'btn', type: 'button', onclick: () => G.send({ t: 'leave' }) }, t('leave'))));
    if (G.finalShown !== m.seq) { G.finalShown = m.seq; if (!G.lessMotion && window.FX && window.FX.rain) window.FX.rain({}); }
  }

  // ================================================================ schede (tocco su casella o corridore)
  function modal(node, cls) {
    const back = h('div', { class: 'modal-back', onclick: (ev) => { if (ev.target === back) back.remove(); } }, h('div', { class: 'modal-box ' + (cls || '') }, h('button', { class: 'modal-x', type: 'button', onclick: () => back.remove(), 'aria-label': t('close') }, 'X'), node));
    document.body.append(back);
    return back;
  }
  function onPick(p) {
    if (p.kind === 'racer') showRacer(p.id);
    else showSpace(p.id);
  }
  function showRacer(id) {
    const def = racerDef(id); if (!def) return;
    const v = G.shown && G.shown.view;
    const rs = v && v.race && v.race.racers[id];
    const owner = rs ? rs.p : (v ? v.players.findIndex((pl) => pl.team.includes(id)) : -1);
    const status = rs ? statusWords(rs).map(([icon, label]) => ({ icon, label })) : [];
    const card = A().cardEl(def, { size: 'lg', lang: BP.lang, kind: 'racer', status, owner: owner >= 0 ? { colour: seatColor(owner), faction: seatInfo(owner).faction } : null, factions: D().factions });
    const who = owner >= 0 ? h('p', { class: 'ci-owner' }, t('owner') + ': ' + seatInfo(owner).name) : null;
    modal(h('div', { class: 'card-wrap' }, card, who), 'card-modal');
  }
  function showSpace(i) {
    const sp = D().track[i]; if (!sp) return;
    const k = D().kindById[sp.kind] || {}; const z = D().zoneById[sp.zone] || {};
    const special = !['normal'].includes(sp.kind);
    const here = G.shown && G.shown.view.race ? Object.values(G.shown.view.race.racers).filter((r) => r.pos === i) : [];
    modal(h('div', { class: 'sp-card' }, h('div', { class: 'sp-ico' }, KIND_ICON[sp.kind] || '📍'), h('h3', null, t('spaceN', { n: i }) + (sp.name ? ' · ' + tx(sp.name) : '')), h('p', { class: 'sp-zone' }, t('zone') + ': ' + tx(z.name)),
      special ? h('div', { class: 'sp-box' }, h('b', null, tx(k.name)), h('p', null, tx(k.text))) : h('p', null, t('plainSpace')),
      here.length ? h('div', { class: 'sp-here' }, here.map((r) => h('span', { class: 'sp-r', onclick: () => showRacer(r.id) }, portrait(r.id), BP.racerName(r.id)))) : null));
  }

  // ================================================================ aiuto e guida iniziale
  const HELP = {
    it: { goal: 'Una corsa pazza per Bologna, dalla Stazione a San Luca.', steps: ['<b>Scegli la squadra.</b> A turno ognuno prende i suoi corridori. Ogni corridore ha <b>un potere</b> scritto sulla carta.', '<b>Prima di ogni gara</b> scegli in segreto chi corre. Ogni corridore corre <b>una gara sola</b>.', '<b>Al tuo turno tira il dado e avanza.</b> Tutto qui! Caselle speciali e poteri fanno il resto: il gioco ti racconta cosa succede.', '<b>Il primo che arriva al Santuario vince la gara</b> (non serve il numero esatto): <b>oro 3 punti</b>, <b>argento 2</b>, <b>bronzo 1</b>.', '<b>Dopo l’ultima gara vince chi ha più punti.</b>'], golden: ['<b>Ultimo da solo? +2 al tiro.</b> Nessuno resta indietro per sempre.', '<b>Mai due turni persi di fila:</b> se al turno prima eri fermo, ora ti muovi di sicuro.', '<b>Sotto un Portico sei al riparo:</b> nessuno ti può mandare indietro, scambiare o fermare.'], tap: 'Tocca una casella o una carta per leggere cosa fa.' },
    en: { goal: 'A crazy race across Bologna, from the Station to San Luca.', steps: ['<b>Pick your team.</b> In turn, everyone drafts racers. Each racer has <b>one power</b> printed on the card.', '<b>Before each race</b> secretly choose who runs. Each racer runs <b>one race only</b>.', '<b>On your turn, roll the die and move.</b> That\'s it! Special spaces and powers do the rest: the game tells you what happens.', '<b>First to reach the Sanctuary wins the race</b> (no exact roll needed): <b>gold 3 points</b>, <b>silver 2</b>, <b>bronze 1</b>.', '<b>After the last race, most points wins.</b>'], golden: ['<b>Alone in last place? +2 to your roll.</b> Nobody stays behind forever.', '<b>Never two lost turns in a row:</b> if you were stuck last turn, this time you move for sure.', '<b>Under a Portico you\'re sheltered:</b> nobody can send you back, swap you or stop you.'], tap: 'Tap a space or a card to read what it does.' },
  };
  function openHelp() {
    const H = HELP[BP.lang] || HELP.en; const Dd = D();
    const v = G.shown && G.shown.view;
    const pool = v && v.draft && v.draft.pool0 && v.draft.pool0.length ? v.draft.pool0 : Dd.racers.map((r) => r.id);
    const legend = [['⏸', t('st_skip')], ['🍷', t('st_stuck')], ['🚀', t('st_turbo')], ['💤', t('st_idle')], ['🏛', t('st_shield')], ['⬆', t('badge_last')], ['⛰', t('badge_climb')], ['🏁', t('st_fin')]];
    const less = h('label', { class: 'less' }, h('input', { type: 'checkbox', checked: G.lessMotion, onchange: (ev) => setLess(ev.target.checked) }), ' ' + t('lessMotion'), h('small', null, t('lessMotionHelp')));
    modal(h('div', { class: 'help' }, h('h2', null, t('howTitle')), h('p', { class: 'hl-goal' }, H.goal), h('ol', { class: 'hl-steps' }, H.steps.map((s) => h('li', { html: s }))), h('h3', null, t('golden')), h('ul', { class: 'hl-gold' }, H.golden.map((s) => h('li', { html: s }))), h('p', null, H.tap),
      h('h3', null, t('spacesTitle')), h('ul', { class: 'hl-spaces' }, Dd.kinds.filter((k) => !['normal'].includes(k.id)).map((k) => h('li', null, h('b', { class: 'hs-i' }, KIND_ICON[k.id] || '📍'), h('span', null, h('b', null, tx(k.name)), ' ', tx(k.text))))),
      h('h3', null, t('legend')), h('ul', { class: 'hl-leg' }, legend.map(([i, s]) => h('li', null, h('b', null, i), ' ', s))),
      h('h3', null, t('racersTitle')), h('div', { class: 'tiles help-tiles' }, pool.map((id) => tile(id, { onclick: () => showRacer(id) }))), less), 'help-modal');
  }
  function maybeCoach() {
    if (G.demo || store.get('bp-coach', false) || !G.shown || G.shown.view.phase !== 'race' || !(G.shown.legal && G.shown.legal.length)) return;
    store.set('bp-coach', true);
    let i = 0;
    const steps = [['🎲', t('coach1'), t('coach1t')], ['👀', t('coach2'), t('coach2t')], ['🏁', t('coach3'), t('coach3t')]];
    const back = h('div', { class: 'coach' });
    const draw = () => { const [ic, ti, tt] = steps[i]; back.replaceChildren(h('div', { class: 'coach-box' }, h('div', { class: 'co-n' }, (i + 1) + ' / 3'), h('div', { class: 'co-i' }, ic), h('h3', null, (i + 1) + '. ' + ti), h('p', null, tt), h('div', { class: 'co-b' }, h('button', { class: 'btn btn-small', type: 'button', onclick: () => back.remove() }, t('coachSkip')), h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { if (++i >= steps.length) back.remove(); else draw(); } }, i === 2 ? t('coachGo') : t('coachNext'))))); };
    draw(); document.body.append(back);
  }

  function rerender() {
    if (!G.shown || !G.el) return;
    try { G.board && G.board.setLang(BP.lang); } catch { /* */ }
    updateSpeedBtn(); apply(G.shown);
  }
  function rejected(code) { G.inflight = false; G.sentFor = -1; if (G.shown) { renderPanel(); if (G.shown.view.phase === 'draft') renderDraft(); else if (G.shown.view.phase === 'choose') renderPick(); } }
  function accepted() { G.inflight = false; if (G.shown && !G.playing) { renderPanel(); if (G.shown.view.phase === 'draft') renderDraft(); else if (G.shown.view.phase === 'choose') renderPick(); } }
  const state = () => G;
  return { _play: (st) => playStep(st), init, ensure, reset, onState, rerender, rejected, accepted, setRoom, openHelp, showRacer, showSpace, setLess, state, setDemo(v) { G.demo = v; }, lessMotion: () => G.lessMotion };
})();
