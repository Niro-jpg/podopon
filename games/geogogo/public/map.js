/* Mappa del mondo interattiva: SVG già proiettato, zoom con pizzico/rotella, trascinamento, tocco.
   La mappa non contiene nomi né codici: ogni paese ha solo un id numerico opaco. */
window.GeoMap = (() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAP_MOVE = 9; // px: oltre questa distanza è un trascinamento, non un tocco
  const TAP_MS = 800;
  const HIT_PX = 15; // raggio del cerchio di tocco dei paesi minuscoli, in pixel
  const MIN_VIEW_W = 26; // zoom massimo: larghezza minima visibile in unità mappa

  function el(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  }

  function create(map, labels) {
    const W = map.w, H = map.h;
    const root = document.createElement('div');
    root.className = 'gmap';
    const svg = el('svg', { class: 'gmap-svg', preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': labels.map || 'Map' });
    const land = el('g', { class: 'land' });
    const hits = el('g', { class: 'hits' });
    const marks = el('g', { class: 'marks' });
    svg.append(land, hits, marks);
    const paths = new Map();
    const recs = new Map();
    const hitEls = [];
    for (const c of map.c) {
      recs.set(c.i, c);
      const p = el('path', { d: c.d, 'data-i': c.i });
      if (c.p) p.setAttribute('class', 'pl');
      land.append(p);
      paths.set(c.i, p);
      if (c.t && c.p) {
        const ci = el('circle', { cx: c.t[0], cy: c.t[1], r: 6, 'data-i': c.i, class: 'hit' });
        hits.append(ci);
        hitEls.push(ci);
      }
    }
    const lay = document.createElement('div');
    lay.className = 'gmap-labels';
    const ctl = document.createElement('div');
    ctl.className = 'gmap-ctl';
    const mk = (txt, label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gmap-btn';
      b.textContent = txt;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.addEventListener('click', fn);
      return b;
    };
    root.append(svg, lay, ctl);

    // vista: centro (cx, cy) in unità mappa e scala s in pixel per unità
    let cw = 0, ch = 0;
    let cx = W / 2, cy = H / 2, s = 1;
    let home = { x: 0, y: 0, w: W, h: H }; // rettangolo della vista iniziale
    let tapFn = null;
    let raf = 0;
    let userMoved = false;
    let pending = false;

    const minScale = () => Math.min(cw / (W * 1.04), ch / (H * 1.04));
    const maxScale = () => cw / MIN_VIEW_W;
    function clamp() {
      s = Math.max(minScale(), Math.min(maxScale(), s));
      cx = Math.max(0, Math.min(W, cx));
      cy = Math.max(0, Math.min(H, cy));
    }
    function apply() {
      if (!cw || !ch) return;
      clamp();
      const vw = cw / s, vh = ch / s;
      svg.setAttribute('viewBox', `${(cx - vw / 2).toFixed(2)} ${(cy - vh / 2).toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`);
      const r = HIT_PX / s;
      for (const c of hitEls) c.setAttribute('r', r.toFixed(2));
    }
    function schedule() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; apply(); });
    }
    function fitRect(r) {
      if (!cw || !ch) return;
      s = Math.min(cw / r.w, ch / r.h);
      cx = r.x + r.w / 2;
      cy = r.y + r.h / 2;
      apply();
    }
    function rectState(r) {
      const sc = Math.max(minScale(), Math.min(maxScale(), Math.min(cw / r.w, ch / r.h)));
      return { cx: Math.max(0, Math.min(W, r.x + r.w / 2)), cy: Math.max(0, Math.min(H, r.y + r.h / 2)), s: sc };
    }
    // vista verso un rettangolo, con animazione (se consentita)
    function setView(r, animate = true) {
      home = r;
      userMoved = false;
      cancelAnimationFrame(raf);
      if (!cw || !ch) return;
      if (!animate || reduce) { fitRect(r); return; }
      const from = { cx, cy, s };
      const to = rectState(r);
      const t0 = performance.now();
      const dur = 650;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        cx = from.cx + (to.cx - from.cx) * e;
        cy = from.cy + (to.cy - from.cy) * e;
        s = Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e);
        apply();
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    function zoomAt(px, py, factor) {
      cancelAnimationFrame(raf);
      userMoved = true;
      const wx = cx + (px - cw / 2) / s;
      const wy = cy + (py - ch / 2) / s;
      s = Math.max(minScale(), Math.min(maxScale(), s * factor));
      cx = wx - (px - cw / 2) / s;
      cy = wy - (py - ch / 2) / s;
      schedule();
    }
    function panBy(dx, dy) {
      cancelAnimationFrame(raf);
      userMoved = true;
      cx -= dx / s;
      cy -= dy / s;
      schedule();
    }

    // vista che inquadra un paese con un po' di contorno
    function focusRect(id, spread = 2.6) {
      const c = recs.get(id);
      if (!c) return { x: 0, y: 0, w: W, h: H };
      const [bx, by, bw, bh] = c.b;
      const ar = cw && ch ? cw / ch : 1.5;
      let w = Math.max(bw * spread, bh * spread * ar, 70);
      w = Math.min(w, W);
      const h = w / ar;
      return { x: bx + bw / 2 - w / 2, y: by + bh / 2 - h / 2, w, h };
    }

    // ---- gesti
    const ptrs = new Map();
    let g = null;
    let pinch = null;
    svg.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { svg.setPointerCapture(e.pointerId); } catch { /* */ }
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) g = { x0: e.clientX, y0: e.clientY, moved: false, multi: false, t: performance.now() };
      else if (g) {
        g.multi = true;
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      }
    });
    svg.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p || !g) return;
      const rect = svg.getBoundingClientRect();
      if (ptrs.size === 1) {
        if (!g.moved && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > TAP_MOVE) {
          g.moved = true;
          root.classList.add('dragging');
        }
        if (g.moved) panBy(e.clientX - p.x, e.clientY - p.y);
      } else if (ptrs.size === 2 && pinch) {
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        panBy(mx - pinch.mx, my - pinch.my);
        zoomAt(mx - rect.left, my - rect.top, d / pinch.d);
        pinch = { d, mx, my };
        g.moved = true;
        return;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    const end = (e, cancelled) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (ptrs.size === 0 && g) {
        const tap = !g.moved && !g.multi && !cancelled && performance.now() - g.t < TAP_MS;
        g = null;
        root.classList.remove('dragging');
        if (tap && tapFn) {
          const t = document.elementFromPoint(e.clientX, e.clientY);
          const node = t && t.closest ? t.closest('[data-i]') : null;
          const rect = root.getBoundingClientRect();
          tapFn({ id: node ? Number(node.getAttribute('data-i')) : null, x: e.clientX - rect.left, y: e.clientY - rect.top, cx: e.clientX, cy: e.clientY });
        }
      }
    };
    svg.addEventListener('pointerup', (e) => end(e, false));
    svg.addEventListener('pointercancel', (e) => end(e, true));
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-dy * 0.0018));
    }, { passive: false });

    ctl.append(
      mk('+', labels.zoomIn, () => zoomAt(cw / 2, ch / 2, 1.6)),
      mk('−', labels.zoomOut, () => zoomAt(cw / 2, ch / 2, 1 / 1.6)),
      mk('⌂', labels.reset, () => setView(home, true)),
    );

    // ---- dimensioni
    const ro = new ResizeObserver(() => {
      const r = root.getBoundingClientRect();
      const first = !cw || !ch;
      cw = Math.round(r.width);
      ch = Math.round(r.height);
      if (!cw || !ch) return;
      if (first || !userMoved) fitRect(home);
      else apply();
    });
    ro.observe(root);

    // ---- evidenziazioni
    const api = {
      el: root,
      W, H,
      recs,
      setView,
      focusRect,
      onTap(fn) { tapFn = fn; },
      setLabels(l) {
        [l.zoomIn, l.zoomOut, l.reset].forEach((txt, i) => {
          ctl.children[i].title = txt;
          ctl.children[i].setAttribute('aria-label', txt);
        });
        svg.setAttribute('aria-label', l.map);
      },
      mark(id, cls) { const p = paths.get(id); if (p) p.classList.add(cls); },
      unmark(id, cls) { const p = paths.get(id); if (p) p.classList.remove(cls); },
      clearMarks(cls) { for (const p of land.querySelectorAll('.' + cls)) p.classList.remove(cls); },
      ring(id) {
        marks.replaceChildren();
        const c = recs.get(id);
        if (!c) return;
        const [bx, by, bw, bh] = c.b;
        const r = Math.max(bw, bh) * 0.62 + 2.5;
        marks.append(el('circle', { cx: bx + bw / 2, cy: by + bh / 2, r, class: 'ring' }));
      },
      clearRing() { marks.replaceChildren(); },
      // scritta temporanea nel punto toccato (coordinate relative al contenitore)
      label(x, y, text, cls) {
        const d = document.createElement('div');
        d.className = 'gmap-label ' + (cls || '');
        d.textContent = text;
        d.style.left = x + 'px';
        d.style.top = y + 'px';
        lay.append(d);
        setTimeout(() => d.remove(), 1700);
      },
      flash(id, cls, ms = 700) {
        const p = paths.get(id);
        if (!p) return;
        p.classList.add(cls);
        setTimeout(() => p.classList.remove(cls), ms);
      },
      refit() { fitRect(home); },
    };
    return api;
  }

  return { create };
})();
