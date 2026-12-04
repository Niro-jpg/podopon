// BolognaPunk board3d: parti DOM condivise tra il tabellone 3D e il ripiego 2D
// (palette, icone pixel 8x8, CSS, utilita' sui colori e sui nomi).

export const PAL = {
  indigo: '#1b1438', p1: '#2d2357', p2: '#3d3170', p3: '#4a3d86', brick: '#c96a4a', brickD: '#a34f35',
  pink: '#ff6b9a', cyan: '#5ad1ff', mint: '#63e6a5', yellow: '#ffd43b', cream: '#fff4d6', orange: '#ff8a3d', violet: '#c9a0ff',
};

// colori dei posti di default (stessi di BP.COLORS dello shell)
export const SEAT_COLORS = ['#ff6b9a', '#5ad1ff', '#ffd43b', '#63e6a5', '#ff8a3d', '#c9a0ff'];

// ---- icone pixel 8x8: o contorno, f riempimento, h luce, d ombra
export const GLYPHS = {
  works: ['........', 'oooooooo', 'ohfhfhfo', 'ofhfhfho', 'oooooooo', '.o....o.', '.o....o.', 'oo....oo'],
  arch: ['..oooo..', '.ohhffo.', 'ohffffdo', 'ofo..ofo', 'ofo..ofo', 'ofo..ofo', 'ofo..ofo', 'oooooooo'],
  jug: ['..oooo..', '.ohffdo.', '..ohfo..', '.ohhffdo', 'ohfffffo', 'ohfffffo', '.ohfffdo', '..oooo..'],
  tower: ['...oo...', '..ohfo..', '..ofdo..', '..ohfo..', '..ofdo..', '..ohfo..', '.ohffdo.', 'oooooooo'],
  wave: ['........', '........', '.oo..oo.', 'ohhoohho', 'offffffd', '.oddddo.', '........', '........'],
  bike: ['........', '...oo...', '..offo..', '.offffo.', 'ooffffoo', 'o.oooo.o', '.oo..oo.', '........'],
  light: ['oooooooo', 'ohhffffo', 'oooooooo', '...oo...', '.o.oo.o.', '...oo...', '...oo...', '..oooo..'],
  book: ['.oooooo.', 'ohhfffdo', 'ohoooodo', 'ohfffddo', 'ohoooodo', 'ohfffddo', '.oooooo.', '........'],
  boost: ['.o..o...', '.fo.fo..', '..fo.fo.', '...fo.fo', '..fo.fo.', '.fo.fo..', '.o..o...', '........'],
  back: ['...o..o.', '..of.of.', '.fo.fo..', 'of.of...', '.fo.fo..', '..of.of.', '...o..o.', '........'],
  portal: ['..oooo..', '.ohffho.', 'ohf..fho', 'of....fo', 'of....fo', 'ohf..fdo', '.ofdddo.', '..oooo..'],
  cage: ['oooooooo', 'ofofofdo', 'ofofofdo', 'ofofofdo', 'ofofofdo', 'ofofofdo', 'oooooooo', '........'],
  star: ['...oo...', '...ho...', 'oohffhoo', '.offfdo.', '..offdo.', '.ofdodo.', '.od..do.', '........'],
  swap: ['..o.....', '.ofo....', 'offffffo', '.ofo....', '....ofo.', 'offffffo', '....ofo.', '.....o..'],
  question: ['..oooo..', '.ohhffo.', '.oo.ofdo', '...ofdo.', '..ofdo..', '..ofo...', '........', '..oo....'],
  rails: ['........', 'fo....of', 'fo.ff.of', 'fo.ffoof', 'fo.ffoof', 'fo.ff.of', 'fo....of', '........'],
  walk: ['...ff...', '...ff...', '..ffff..', '.f.ff.f.', '...ff...', '..f..f..', '..f..f..', '.ff..ff.'],
  gate: ['oooooooo', 'ohfhfhfo', 'ofhfhfho', 'oooooooo', 'o......o', 'o......o', 'o......o', 'oo....oo'],
  flag: ['oooooo..', 'ohffffo.', 'ohfffdo.', 'ooooooo.', 'o.......', 'o.......', 'o.......', 'oo......'],
  // stati dei corridori
  st_stuck: ['..oooo..', '.o....o.', '.o....o.', 'oooooooo', 'ohffffdo', 'ohffoodo', 'ohffoodo', 'oooooooo'],
  st_skip: ['.oooooo.', '..ffffo.', '.....fo.', '....fo..', '...fo...', '..fo....', '.offffo.', '.oooooo.'],
  st_shield: ['oooooooo', 'ohhffffo', 'ohffffdo', 'ohffffdo', '.offffdo', '..offdo.', '...oo...', '........'],
  st_boost: ['....oo..', '...ofo..', '..ofdo..', '.offfoo.', '..oofdo.', '...ofo..', '...oo...', '........'],
};

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return '#' + [r, g, b].map((v) => f(k >= 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join('');
}
export function glyphSvg(name, color = '#ffd43b', size = 18) {
  const bmp = GLYPHS[name] || GLYPHS.question;
  const map = { f: color, h: shade(color, 0.5), d: shade(color, -0.35), o: '#1b1438' };
  let r = '';
  bmp.forEach((row, y) => { for (let x = 0; x < 8; x++) { const c = map[row[x]]; if (c) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`; } });
  return `<svg class="bb-ico" viewBox="0 0 8 8" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}

// testo localizzato da {it,en} | stringa
export function loc(v, lang, fallback = '') {
  if (v == null) return fallback;
  if (typeof v === 'string') return v;
  return v[lang] || v.en || v.it || Object.values(v)[0] || fallback;
}
export const zoneName = (z, lang) => (z ? loc(z.name, lang, z.id) : '');

export function hash(str) {
  let h = 2166136261;
  str = String(str);
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// colore del corridore: r.color > view.seatColors[owner] > opts.colors > palette
export function ownerColor(view, owner, opts, own) {
  if (own) return own;
  const o = Number(owner);
  const sc = view && view.seatColors;
  if (sc && sc[o]) return sc[o];
  const pl = view && view.players && view.players[o];
  if (pl && (pl.color || pl.colour)) return pl.color || pl.colour;
  if (opts && opts.colors) { try { const c = typeof opts.colors === 'function' ? opts.colors(o) : opts.colors[o]; if (c) return c; } catch { /* */ } }
  return SEAT_COLORS[((o % 6) + 6) % 6] || SEAT_COLORS[0];
}

let cssDone = false;
export function injectCSS() {
  if (cssDone || document.getElementById('bb-css')) { cssDone = true; return; }
  cssDone = true;
  const s = document.createElement('style');
  s.id = 'bb-css';
  s.textContent = `
.bb-wrap{position:relative;width:100%;height:100%;min-height:200px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;background:transparent;cursor:grab;--u:1}
.bb-wrap.bb-drag{cursor:grabbing}
.bb-wrap canvas{position:absolute;left:0;top:0;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges;image-rendering:pixelated;display:block}
.bb-ov{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-family:'Pixelify Sans',system-ui,sans-serif}
.bb-zoom{position:absolute;right:8px;bottom:8px;display:flex;flex-direction:column;gap:4px;z-index:20}
.bb-zb{width:34px;height:34px;font:400 16px/1 'Press Start 2P',monospace;color:#fff4d6;background:rgba(45,35,87,.92);border:2px solid #4a3d86;border-radius:6px;cursor:pointer;box-shadow:2px 2px 0 rgba(8,5,22,.6);padding:0}
.bb-l{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap}
.bb-zn{font:700 calc(11px*var(--u))/1.1 'Pixelify Sans',system-ui,sans-serif;color:#fff4d6;background:rgba(27,20,56,.86);border:2px solid #4a3d86;padding:1px calc(5px*var(--u));box-shadow:2px 2px 0 rgba(8,5,22,.6)}
.bb-sn{display:flex;align-items:center;justify-content:center;min-width:calc(20px*var(--u));height:calc(18px*var(--u));padding:0 3px;background:#fff4d6;color:#1b1438;border:2px solid #1b1438;border-radius:4px;box-shadow:2px 2px 0 rgba(8,5,22,.6);font:400 calc(8px*var(--u))/1 'Press Start 2P',monospace}
.bb-ic{display:flex;align-items:center;justify-content:center;width:calc(26px*var(--u));height:calc(26px*var(--u));background:rgba(27,20,56,.92);border:2px solid var(--c,#ffd43b);border-radius:6px;box-shadow:2px 2px 0 rgba(8,5,22,.6);animation:bbbob 1.6s ease-in-out infinite alternate}
.bb-ic .bb-ico{width:calc(18px*var(--u));height:calc(18px*var(--u));image-rendering:pixelated}
.bb-ic.lg{width:calc(32px*var(--u));height:calc(32px*var(--u))}
.bb-ic.lg .bb-ico{width:calc(24px*var(--u));height:calc(24px*var(--u))}
.bb-bn{font:400 calc(9px*var(--u))/1 'Press Start 2P',monospace;color:#1b1438;background:var(--c,#63e6a5);border:2px solid #1b1438;padding:calc(4px*var(--u)) calc(6px*var(--u));box-shadow:2px 2px 0 rgba(8,5,22,.7)}
.bb-rc{display:flex;flex-direction:column;align-items:center;gap:2px}
.bb-rc .nm{display:flex;align-items:center;justify-content:center;min-width:calc(15px*var(--u));height:calc(15px*var(--u));padding:0 2px;font:400 calc(7px*var(--u))/1 'Press Start 2P',monospace;color:#1b1438;border:2px solid #1b1438;border-radius:4px;box-shadow:1px 1px 0 rgba(8,5,22,.7)}
.bb-rc.you .nm{border-color:#fff4d6}
.bb-rc.hl .nm{box-shadow:0 0 0 2px #ffd43b}
.bb-rc.full .nm{font:700 calc(11px*var(--u))/1 'Pixelify Sans',system-ui,sans-serif;padding:0 calc(5px*var(--u));height:calc(18px*var(--u))}
.bb-rc .st{display:flex;gap:1px}
.bb-rc .st .bb-ico{width:calc(12px*var(--u));height:calc(12px*var(--u))}
.bb-pop{animation:bbpop .5s ease-out}
.bb-big{font:400 calc(34px*var(--u))/1 'Press Start 2P',monospace;color:#fff4d6;text-shadow:3px 3px 0 #1b1438,-2px -2px 0 #1b1438,2px -2px 0 #1b1438,-2px 2px 0 #1b1438;transform-origin:50% 100%}
.bb-big.in{animation:bbbig .26s cubic-bezier(.2,1.6,.4,1) both}
.bb-big.out{animation:bbout .28s ease-in both}
.bb-fly{font:400 calc(10px*var(--u)) 'Press Start 2P',monospace;color:#fff4d6;text-shadow:2px 2px 0 #1b1438}
@keyframes bbbob{from{margin-top:0}to{margin-top:-4px}}
@keyframes bbpop{0%{transform:scale(.2)}60%{transform:scale(1.4)}100%{transform:scale(1)}}
@keyframes bbbig{from{transform:scale(.1);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes bbout{from{transform:scale(1);opacity:1}to{transform:scale(.05);opacity:0}}
.bb2d{position:relative;width:100%;height:100%;min-height:200px;overflow:auto;background:linear-gradient(#1b1438,#2d2357);padding:8px;box-sizing:border-box;font-family:'Pixelify Sans',system-ui,sans-serif;color:#fff4d6;--u:1}
.bb2d-grid{display:grid;gap:5px;max-width:900px;margin:0 auto;grid-auto-flow:row}
.bb2d-t{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;min-height:58px;padding:3px 2px;background:#3d3170;border:3px solid #4a3d86;border-radius:6px;cursor:pointer;box-shadow:2px 2px 0 rgba(8,5,22,.5);font-size:10px;text-align:center}
.bb2d-t.alt{background:#4a3d86}
.bb2d-t.sp{border-color:var(--c)}
.bb2d-t.hl{box-shadow:0 0 0 3px #63e6a5}
.bb2d-t.flash{animation:bb2dflash .6s}
.bb2d-t .no{font:400 8px/1 'Press Start 2P',monospace;color:#9a8ee6}
.bb2d-chips{display:flex;flex-wrap:wrap;gap:2px;justify-content:center}
.bb2d-chip{min-width:18px;height:18px;border:2px solid #1b1438;border-radius:50%;display:flex;align-items:center;justify-content:center;font:400 8px/1 'Press Start 2P',monospace;color:#1b1438;cursor:pointer}
.bb2d-chip.you{border-color:#fff4d6}
.bb2d-chip.hl{box-shadow:0 0 0 2px #ffd43b}
.bb2d-die{position:absolute;left:50%;top:40%;width:64px;height:64px;margin:-32px 0 0 -32px;display:flex;align-items:center;justify-content:center;background:#fff4d6;color:#1b1438;border:4px solid var(--c,#ff6b9a);border-radius:10px;font:400 30px/1 'Press Start 2P',monospace;box-shadow:4px 4px 0 rgba(8,5,22,.6);pointer-events:none;z-index:9}
@keyframes bb2dflash{0%{background:#fff4d6}100%{background:#3d3170}}
@keyframes bb2dflip{0%{transform:rotateX(0) scale(.4)}50%{transform:rotateX(540deg) scale(1.2)}100%{transform:rotateX(720deg) scale(1)}}
`;
  document.head.appendChild(s);
}
