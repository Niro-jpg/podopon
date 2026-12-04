/* Effetti visivi: particelle su canvas (coriandoli, stelline, caramelle), testi volanti, scritte giganti,
   oggetti che volano da un punto all'altro, flash e scosse. Rispetta "riduci movimento". */
window.FX = (() => {
  'use strict';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = ['#63e6a5', '#ffd43b', '#ff6b9a', '#5ad1ff', '#a37cf0', '#ffa94d', '#fff4d6'];
  let canvas = null;
  let ctx = null;
  let parts = [];
  let running = false;
  let dpr = 1;
  let layer = null;

  function ensure() {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.className = 'fx-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  }
  function getLayer() {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'fx-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    return layer;
  }

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function add(p) {
    if (parts.length > 600) return;
    parts.push(p);
  }

  // esplosione di particelle da un punto (coordinate della finestra)
  function burst(x, y, opts = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    ensure();
    const n = Math.max(3, Math.round((opts.count || 18) * (reduce ? 0.4 : 1)));
    const speed = opts.speed || 6;
    for (let i = 0; i < n; i++) {
      const a = opts.spread != null ? (opts.angle || -Math.PI / 2) + rnd(-opts.spread, opts.spread) : rnd(0, Math.PI * 2);
      const sp = speed * rnd(0.35, 1.1);
      add({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (opts.up ?? 1.5),
        g: opts.gravity ?? 0.22,
        drag: opts.drag ?? 0.97,
        life: 0,
        max: (opts.life || 46) * rnd(0.7, 1.25),
        size: (opts.size || 7) * rnd(0.6, 1.3),
        rot: rnd(0, Math.PI * 2),
        vr: rnd(-0.25, 0.25),
        color: pick(opts.colors || COLORS),
        shape: pick(opts.shapes || ['rect', 'circle', 'star']),
      });
    }
    run();
  }

  // pioggia di coriandoli dall'alto
  function rain(opts = {}) {
    ensure();
    const n = Math.round((opts.count || 120) * (reduce ? 0.3 : 1));
    const w = window.innerWidth;
    for (let i = 0; i < n; i++) {
      add({
        x: rnd(0, w), y: rnd(-window.innerHeight * 0.7, -10),
        vx: rnd(-1.2, 1.2), vy: rnd(2, 4.5), g: 0.03, drag: 0.995,
        life: 0, max: rnd(160, 260), size: rnd(6, 11), rot: rnd(0, 6.28), vr: rnd(-0.15, 0.15),
        wob: rnd(0, 6.28), color: pick(opts.colors || COLORS), shape: pick(opts.shapes || ['rect', 'rect', 'circle', 'star']),
      });
    }
    run();
  }

  // neve che scende su un'area (per il ghiaccio)
  function snow(rect, count = 26) {
    ensure();
    const n = reduce ? 6 : count;
    for (let i = 0; i < n; i++) {
      add({
        x: rnd(rect.left, rect.right), y: rnd(rect.top - 40, rect.top + rect.height * 0.3),
        vx: rnd(-0.6, 0.6), vy: rnd(0.8, 2), g: 0.01, drag: 0.995, life: 0, max: rnd(70, 120),
        size: rnd(4, 8), rot: 0, vr: rnd(-0.05, 0.05), wob: rnd(0, 6.28), color: '#FFFFFF', shape: 'flake',
      });
    }
    run();
  }

  function drawStar(c, r) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? r * 0.38 : r;
      const a = (i * Math.PI) / 4;
      c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
  }

  function draw(p, alpha) {
    const c = ctx;
    c.save();
    c.globalAlpha = alpha;
    c.translate(p.x * dpr, p.y * dpr);
    c.rotate(p.rot);
    const s = p.size * dpr;
    c.fillStyle = p.color;
    switch (p.shape) {
      case 'circle':
        c.beginPath();
        c.arc(0, 0, s / 2, 0, Math.PI * 2);
        c.fill();
        break;
      case 'star':
        drawStar(c, s * 0.75);
        break;
      case 'candy':
        c.beginPath();
        c.ellipse(0, 0, s * 0.55, s * 0.42, 0, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(-s * 0.5, 0); c.lineTo(-s, -s * 0.4); c.lineTo(-s, s * 0.4); c.closePath();
        c.moveTo(s * 0.5, 0); c.lineTo(s, -s * 0.4); c.lineTo(s, s * 0.4); c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,.8)';
        c.lineWidth = Math.max(1, s * 0.12);
        c.beginPath(); c.moveTo(-s * 0.15, -s * 0.35); c.lineTo(s * 0.05, s * 0.35); c.stroke();
        break;
      case 'flake':
        c.strokeStyle = p.color;
        c.lineWidth = Math.max(1, s * 0.18);
        c.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          c.rotate(Math.PI / 3);
          c.beginPath(); c.moveTo(-s / 2, 0); c.lineTo(s / 2, 0); c.stroke();
        }
        break;
      case 'shard':
        c.beginPath();
        c.moveTo(0, -s * 0.6); c.lineTo(s * 0.4, s * 0.4); c.lineTo(-s * 0.35, s * 0.2);
        c.closePath();
        c.fill();
        break;
      case 'coin':
        c.beginPath();
        c.arc(0, 0, s / 2, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#C99A00';
        c.lineWidth = Math.max(1, s * 0.14);
        c.stroke();
        break;
      default:
        c.fillRect(-s / 2, -s / 4, s, s / 2);
    }
    c.restore();
  }

  function run() {
    if (running) return;
    running = true;
    requestAnimationFrame(step);
  }
  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const h = window.innerHeight + 60;
    parts = parts.filter((p) => {
      p.life++;
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.g;
      if (p.wob != null) {
        p.wob += 0.08;
        p.x += Math.sin(p.wob) * 0.8;
      }
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      const fade = Math.max(0, (p.life - p.max * 0.7) / (p.max * 0.3));
      draw(p, 1 - fade);
      return p.life < p.max && p.y < h;
    });
    if (parts.length) requestAnimationFrame(step);
    else {
      running = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function center(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // testo che sale e svanisce (es. "+3")
  function floatText(x, y, text, cls = '') {
    const el = document.createElement('div');
    el.className = 'fx-float ' + cls;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    getLayer().append(el);
    setTimeout(() => el.remove(), 1300);
    return el;
  }

  // un elemento (html) vola da un punto a un elemento di destinazione con un arco
  function flyTo(from, toEl, html, opts = {}) {
    if (!toEl || !from) return Promise.resolve();
    const to = center(toEl);
    const el = document.createElement('div');
    el.className = 'fx-fly ' + (opts.cls || '');
    el.innerHTML = html;
    el.style.left = from.x + 'px';
    el.style.top = from.y + 'px';
    getLayer().append(el);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lift = opts.lift ?? -80;
    const dur = opts.duration || 700;
    const anim = el.animate([
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.45}px), calc(-50% + ${dy * 0.45 + lift}px)) scale(${opts.midScale || 1.35})`, opacity: 1, offset: 0.45 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${opts.endScale || 0.4})`, opacity: 0.9 },
    ], { duration: dur, easing: 'cubic-bezier(.45,.05,.55,.95)', delay: opts.delay || 0, fill: 'both' });
    return new Promise((resolve) => {
      anim.onfinish = () => {
        el.remove();
        resolve();
      };
    });
  }

  // scritta gigante al centro dello schermo
  function splash(text, cls = '', ms = 1100) {
    const el = document.createElement('div');
    el.className = 'fx-splash ' + cls;
    el.innerHTML = `<span>${String(text).replace(/[<>&]/g, '')}</span>`;
    getLayer().append(el);
    setTimeout(() => el.remove(), ms);
    return el;
  }

  function flash(color = 'rgba(255,255,255,.6)') {
    if (reduce) return;
    const el = document.createElement('div');
    el.className = 'fx-flash';
    el.style.background = color;
    getLayer().append(el);
    setTimeout(() => el.remove(), 450);
  }

  // riavvia un'animazione CSS su un elemento
  function kick(el, cls, ms = 600) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    clearTimeout(el['_fx_' + cls]);
    el['_fx_' + cls] = setTimeout(() => el.classList.remove(cls), ms);
  }

  // numero che conta fino al valore finale
  function countUp(el, to, ms = 600, from) {
    if (!el) return;
    const start = from ?? (parseInt(el.textContent, 10) || 0);
    if (start === to) {
      el.textContent = String(to);
      return;
    }
    const t0 = performance.now();
    cancelAnimationFrame(el._countRaf);
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(start + (to - start) * e));
      if (k < 1) el._countRaf = requestAnimationFrame(tick);
    };
    el._countRaf = requestAnimationFrame(tick);
  }

  return { burst, rain, snow, floatText, flyTo, splash, flash, kick, countUp, center, reduce, COLORS };
})();
