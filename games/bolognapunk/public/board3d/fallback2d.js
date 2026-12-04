// BolognaPunk board3d: ripiego 2D (senza WebGL), stessa API del tabellone 3D.
// Percorso a serpentina di tessere DOM, corridori come chip colorati, dado con rotazione del numero.
import * as UI from './ui.js';
import { styleFor } from './props.js';

const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

export function createFallback(container, opts = {}, D) {
  UI.injectCSS();
  const reduced = !!opts.reducedMotion;
  const onPick = typeof opts.onPick === 'function' ? opts.onPick : () => {};
  let lang = opts.lang || 'en';
  let view = {}, you = opts.me != null ? opts.me : null;
  let hlS = new Set(), hlR = new Set();
  const root = mk('div', 'bb2d'); const grid = mk('div', 'bb2d-grid');
  root.appendChild(grid); container.appendChild(root);
  const n = D.n;
  const cols = 8;
  grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
  const tiles = [];
  D.spaces.forEach((s, i) => {
    const row = Math.floor(i / cols), c = i % cols, col = row % 2 ? cols - 1 - c : c;
    const el = mk('div', 'bb2d-t' + (i % 2 ? ' alt' : ''));
    el.style.gridRow = String(row + 1); el.style.gridColumn = String(col + 1);
    const st = s.kind !== 'normal' ? styleFor(s.kind, D.kinds[s.kind]) : null;
    if (st) { el.classList.add('sp'); el.style.setProperty('--c', st.color); }
    const no = mk('div', 'no'); no.textContent = String(s.i);
    const ic = mk('div'); if (st) ic.innerHTML = UI.glyphSvg(st.glyph, st.color, 16);
    const chips = mk('div', 'bb2d-chips');
    el.append(no, ic, chips);
    el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-id]');
      if (t) onPick({ kind: 'racer', id: t.dataset.id, racer: t.dataset.id }); else onPick({ kind: 'space', id: i, space: i });
    });
    grid.appendChild(el); tiles.push({ el, chips, i });
  });
  function render() {
    for (const t of tiles) { t.chips.replaceChildren(); t.el.classList.toggle('hl', hlS.has(t.i)); }
    for (const r of view.racers || []) {
      const t = tiles[Math.max(0, Math.min(n - 1, r.space | 0))];
      const ch = mk('div', 'bb2d-chip' + (String(r.owner) === String(you) ? ' you' : '') + (hlR.has(r.id) ? ' hl' : ''));
      ch.style.background = UI.ownerColor(view, r.owner, opts, r.color); ch.dataset.id = String(r.id);
      ch.textContent = (UI.loc(r.name, lang, String(r.type || r.id))[0] || '?').toUpperCase();
      t.chips.appendChild(ch);
    }
  }
  render();
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
  const idx = (q) => (q && q.space != null ? q.space : null);
  function flash(i) { const t = tiles[i]; if (!t) return Promise.resolve(); t.el.classList.remove('flash'); void t.el.offsetWidth; t.el.classList.add('flash'); return wait(500); }
  async function rollDie(o = {}) {
    const vals = (Array.isArray(o.values) && o.values.length ? o.values : [o.value != null ? o.value : 1 + Math.floor(Math.random() * 6)]).slice(0, 2);
    let color = '#ff6b9a';
    const r = (view.racers || []).find((q) => String(q.id) === String(o.by) || String(q.owner) === String(o.by));
    if (r) color = UI.ownerColor(view, r.owner, opts, r.color);
    const els = vals.map((v, k) => {
      const d = mk('div', 'bb2d-die'); d.style.setProperty('--c', color); d.style.marginLeft = (-32 + (vals.length > 1 ? (k ? 40 : -40) : 0)) + 'px';
      d.textContent = '?'; if (!reduced) d.style.animation = 'bb2dflip .7s ease-out'; root.appendChild(d); return d;
    });
    for (let f = 0; f < (reduced ? 0 : 6); f++) { els.forEach((d) => { d.textContent = String(1 + Math.floor(Math.random() * 6)); }); await wait(90); }
    els.forEach((d, k) => { d.textContent = String(vals[k]); });
    await wait(900);
    els.forEach((d) => d.remove());
    return { values: vals };
  }
  return {
    usingWebGL: false,
    setState(v) { if (!v) return; view = v; const y = v.you != null ? v.you : null; if (y != null) you = y; render(); },
    setHighlights(h) { hlS = new Set((h && h.spaces) || []); hlR = new Set((h && h.racers) || []); render(); },
    rollDie,
    playStep(st) {
      if (!st || reduced) return Promise.resolve();
      const k = st.k || st.type;
      if (k === 'move' || k === 'teleport' || k === 'slide') return flash(st.to);
      if (k === 'space') return flash(st.space);
      if (k === 'roll') return rollDie({ value: st.value, values: st.values, by: st.racer });
      return Promise.resolve();
    },
    focus(q) { const i = q && idx(q); if (i != null && tiles[i]) tiles[i].el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); },
    follow() {}, setLang(l) { lang = l || lang; render(); }, setYou(s) { you = s; render(); },
    fit() { root.scrollTo && root.scrollTo(0, 0); }, resize() {}, zoomBy() {},
    pointOf(q) {
      let el = null;
      if (q && q.space != null) el = (tiles[q.space] || {}).el; else if (q && q.racer != null) el = root.querySelector(`[data-id="${q.racer}"]`);
      if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    dispose() { root.remove(); },
  };
}
