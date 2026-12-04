/* Galleria delle carte: mostra tutti i 24 corridori, i 10 eventi e i 6 emblemi.
   Dati da window.ART_DATA (art-data.js, generato con `node games/bolognapunk/tools/build-art-data.js`).
   Opzioni URL: ?size=sm|md|lg  ?lang=en  ?only=racers,events,emblems,pawns,states */
import { cardEl, portraitInfo, emblemSVG, pawnIcon, RECIPE_NAMES } from './art.js';

const app = document.getElementById('app');
const q = new URLSearchParams(location.search);
let lang = q.get('lang') === 'en' ? 'en' : 'it';
const size = ['sm', 'md', 'lg'].includes(q.get('size')) ? q.get('size') : 'md';
const only = q.get('only');
const data = window.ART_DATA;

const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const want = (s) => !only || only.split(',').includes(s);
function section(id, title) { const t = h('h2', null, title); t.id = id; app.appendChild(t); }

function cell(card, kind, factions, extra) {
  const c = h('div', 'cell');
  c.appendChild(cardEl(card, Object.assign({ lang, kind, size, factions }, extra || {})));
  if (!q.get('clean')) {
    const info = portraitInfo(card, kind);
    const m = h('div', 'meta', card.id + ' · ' + info.recipe);
    if (info.fallback) m.appendChild(h('span', 'fb', ' · FALLBACK'));
    c.appendChild(m);
  }
  return c;
}

function render() {
  app.innerHTML = '';
  document.documentElement.lang = lang;
  document.getElementById('lang-it').setAttribute('aria-pressed', String(lang === 'it'));
  document.getElementById('lang-en').setAttribute('aria-pressed', String(lang === 'en'));
  if (!data) { app.appendChild(h('p', null, 'Manca art-data.js: esegui node games/bolognapunk/tools/build-art-data.js')); return; }
  const { racers, events, factions } = data;
  const fmap = Object.fromEntries(factions.map((f) => [f.id, f]));
  const fallbacks = [];
  racers.forEach((c) => { if (portraitInfo(c, 'racer').fallback) fallbacks.push('racer:' + c.id); });
  events.forEach((c) => { if (portraitInfo(c, 'event').fallback) fallbacks.push('event:' + c.id); });

  if (want('racers')) { section('racers', 'Corridori (' + racers.length + ')'); const g = h('div', 'grid'); racers.forEach((c) => g.appendChild(cell(c, 'racer', fmap))); app.appendChild(g); }
  if (want('events')) { section('events', 'Eventi (' + events.length + ')'); const g = h('div', 'grid'); events.forEach((c) => g.appendChild(cell(c, 'event', fmap))); app.appendChild(g); }

  if (want('emblems')) {
    section('emblems', 'Emblemi delle associazioni (' + factions.length + ')');
    const er = h('div', 'grid');
    factions.forEach((f) => {
      const d = h('div', 'tile'); const s = h('span'); s.innerHTML = emblemSVG(f, 96); d.appendChild(s);
      d.appendChild(h('span', null, (f.name && (f.name[lang] || f.name.it)) || f.id));
      const sm = h('span'); sm.innerHTML = emblemSVG(f, 24) + emblemSVG(f, 16); sm.style.display = 'flex'; sm.style.gap = '6px'; d.appendChild(sm);
      er.appendChild(d);
    });
    app.appendChild(er);
  }

  if (want('pawns')) {
    section('pawns', 'Pedine (pawnIcon, 12x12)');
    const pr = h('div', 'grid');
    racers.forEach((c) => { const d = h('div', 'tile'); const bg = h('span', 'bg'); bg.innerHTML = pawnIcon(c, 12) + pawnIcon(c, 24) + pawnIcon(c, 48); d.appendChild(bg); d.appendChild(h('span', null, c.id)); pr.appendChild(d); });
    app.appendChild(pr);
  }

  if (want('states')) {
    section('states', 'Stati: proprietario e chip di stato');
    const g = h('div', 'grid');
    const r = racers[0];
    ['sm', 'md', 'lg'].forEach((sz) => {
      const c = h('div', 'cell');
      c.appendChild(cardEl(r, { lang, size: sz, kind: 'racer', factions: fmap, owner: { colour: '#ff6b9a', faction: factions[0] },
        status: [{ icon: '⏸', label: lang === 'en' ? 'Skips a turn' : 'Salta un turno' }, { icon: '⚡', label: '+2' }] }));
      c.appendChild(h('div', 'meta', 'owner + status, ' + sz));
      g.appendChild(c);
    });
    app.appendChild(g);
  }

  section('report', 'Report');
  const rp = h('div'); rp.id = 'report';
  rp.appendChild(h('div', null, 'Ricette: ' + RECIPE_NAMES.join(', ')));
  rp.appendChild(h('div', null, racers.length + ' corridori, ' + events.length + ' eventi, ' + factions.length + ' fazioni'));
  rp.appendChild(h('div', null, 'Fallback generico: ' + (fallbacks.length ? fallbacks.join(', ') : 'nessuno')));
  app.appendChild(rp);
  window.__fallbacks = fallbacks;
  app.dataset.ready = '1';
}

document.getElementById('lang-it').addEventListener('click', () => { lang = 'it'; render(); });
document.getElementById('lang-en').addEventListener('click', () => { lang = 'en'; render(); });
render();
if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
