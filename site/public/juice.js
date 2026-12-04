/* PoDoPon "juice": effetti condivisi da home e giochi. Nessuna dipendenza; si carica nell'<head>. */
(() => {
  'use strict';
  if (window.JUICE) return;
  const COLORS = ['#ff6b9a', '#ffd43b', '#63e6a5', '#5ad1ff', '#a37cf0', '#fff4d6'];
  const root = document.documentElement;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------------------------------------------------------------- tendina tra le pagine
  const wipe = document.createElement('div');
  wipe.className = 'jz-wipe';
  wipe.setAttribute('aria-hidden', 'true');
  wipe.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><b></b>';
  const label = wipe.querySelector('b');
  const nameFor = (path) => {
    const m = path.match(/^\/play\/([^/]+)/);
    if (!m) return 'PoDoPon';
    return { gobonbon: 'GoBonBon', geogogo: 'GeoGoGo', tankoko: 'TanKoKo', bolognapunk: 'BolognaPunk 2027' }[m[1]] || m[1];
  };
  label.textContent = nameFor(location.pathname);
  root.appendChild(wipe);
  const t0 = performance.now();
  const open = () => setTimeout(() => wipe.classList.add('open'), Math.max(0, 380 - (performance.now() - t0)));
  if (document.readyState === 'complete') open();
  else window.addEventListener('load', open, { once: true });
  setTimeout(() => wipe.classList.add('open'), 2500); // mai bloccati dietro la tendina
  window.addEventListener('pageshow', (e) => { if (e.persisted) wipe.classList.add('open'); });

  const section = (path) => (path.match(/^\/play\/[^/]+/) || ['/'])[0];
  function go(url) {
    label.textContent = nameFor(new URL(url, location.href).pathname);
    wipe.classList.remove('open');
    setTimeout(() => { location.href = url; }, 420);
  }
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    let u;
    try { u = new URL(a.href, location.href); } catch { return; }
    if (u.origin !== location.origin) return;
    // solo quando si cambia "mondo" (home <-> gioco, gioco <-> gioco)
    if (section(u.pathname) === section(location.pathname)) return;
    e.preventDefault();
    go(u.href);
  });

  // ---------------------------------------------------------------- scintille
  function burst(x, y, opts = {}) {
    const n = opts.count || 8;
    const spread = opts.spread || 46;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div');
      p.className = 'jz-p' + (opts.big ? ' big' : '');
      const a = (i / n) * Math.PI * 2 + rnd(-0.3, 0.3);
      const d = rnd(spread * 0.5, spread);
      p.style.left = x - 3 + 'px';
      p.style.top = y - 3 + 'px';
      p.style.background = (opts.colors || COLORS)[Math.floor(Math.random() * (opts.colors || COLORS).length)];
      p.style.setProperty('--dx', Math.cos(a) * d + 'px');
      p.style.setProperty('--dy', Math.sin(a) * d + (opts.fall || 0) + 'px');
      root.appendChild(p);
      setTimeout(() => p.remove(), opts.big ? 950 : 560);
    }
  }
  function ring(x, y) {
    const r = document.createElement('div');
    r.className = 'jz-ring';
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    root.appendChild(r);
    setTimeout(() => r.remove(), 360);
  }
  function confetti() {
    const w = innerWidth;
    for (let k = 0; k < 6; k++) {
      setTimeout(() => burst(rnd(w * 0.1, w * 0.9), rnd(innerHeight * 0.15, innerHeight * 0.45), { count: 14, spread: 120, big: true, fall: 80 }), k * 130);
    }
  }
  const CLICKABLE = 'button, a[href], [role="button"], summary, select, input[type="checkbox"], input[type="radio"], label, .card, .gcard';
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest(CLICKABLE);
    if (!el || el.disabled || el.closest('[data-nojuice]')) return;
    burst(e.clientX, e.clientY, { count: 7 });
    ring(e.clientX, e.clientY);
    blip(620 + Math.random() * 120);
  }, { passive: true });

  // ---------------------------------------------------------------- suono leggero (solo dove la pagina lo chiede)
  let ctx = null;
  function blip(freq) {
    if (root.dataset.juiceSound !== '1') return;
    try {
      if (localStorage.getItem('zg-sound') === '0') return;
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = 'square';
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 0.06);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.1);
    } catch { /* audio non disponibile */ }
  }

  // ---------------------------------------------------------------- avvisi e piccoli salti
  let toastEl = null, toastT = 0;
  function toast(text) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'jz-toast'; toastEl.setAttribute('role', 'status'); root.appendChild(toastEl); }
    toastEl.textContent = text;
    toastEl.classList.add('in');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('in'), 1800);
  }
  function bump(el) {
    if (!el) return;
    el.classList.remove('jz-bump');
    void el.offsetWidth;
    el.classList.add('jz-bump');
  }
  // i numeri che cambiano (punteggi, contatori) fanno un saltello: basta data-juice="num"
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      const host = el && el.closest && el.closest('[data-juice="num"]');
      if (host) bump(host);
    }
  });
  const ready = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn());
  ready(() => {
    document.querySelectorAll('[data-juice="num"]').forEach((el) => mo.observe(el, { childList: true, characterData: true, subtree: true }));
    // comparsa a scorrimento per gli elementi marcati
    const items = document.querySelectorAll('[data-juice="reveal"]');
    if (items.length && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.12 });
      items.forEach((el) => { el.classList.add('jz-rv'); io.observe(el); });
    }
  });

  // codice segreto: su, su, giù, giù... coriandoli
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight'];
  let kpos = 0;
  window.addEventListener('keydown', (e) => {
    kpos = e.key === KONAMI[kpos] ? kpos + 1 : (e.key === KONAMI[0] ? 1 : 0);
    if (kpos === KONAMI.length) { kpos = 0; confetti(); toast('★ PoDoPon! ★'); }
  });

  window.JUICE = { burst, ring, confetti, toast, bump, go, blip };
})();
