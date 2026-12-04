/* BolognaPunk: utilita' condivise (DOM, lingua, dati di gioco). */
window.BP = (() => {
  'use strict';
  const BP = {};
  BP.$ = (s, el = document) => el.querySelector(s);
  BP.h = function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };
  BP.fill = (el, ...kids) => { el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false)); };
  BP.store = {
    get(k, def, session) {
      try { const v = (session ? sessionStorage : localStorage).getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; }
    },
    set(k, v, session) {
      try { (session ? sessionStorage : localStorage).setItem(k, JSON.stringify(v)); } catch { /* storage non disponibile */ }
    },
  };
  BP.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  BP.isTouch = window.matchMedia('(pointer: coarse)').matches;

  // ---------------------------------------------------------------- lingua (chiave condivisa con il resto di PoDoPon)
  const STR = window.I18N;
  BP.lang = BP.store.get('zg-ui', 'en');
  if (!STR[BP.lang]) BP.lang = 'en';
  BP.setLang = (l) => { BP.lang = STR[l] ? l : 'en'; BP.store.set('zg-ui', BP.lang); };
  BP.t = (key, vars) => {
    let s = (STR[BP.lang] && STR[BP.lang][key]) ?? STR.en[key] ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
    return s;
  };
  // campo localizzato { it, en } dei dati
  BP.tx = (o) => (o && typeof o === 'object' ? (o[BP.lang] ?? o.en ?? o.it ?? '') : (o == null ? '' : String(o)));
  BP.has = (key) => !!(STR[BP.lang] && STR[BP.lang][key] != null) || (STR.en[key] != null);

  // ---------------------------------------------------------------- dati di gioco (arrivano dal server o dalla demo)
  BP.D = null;
  BP.setData = (msg) => {
    const by = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
    const D = { track: msg.track || [], kinds: msg.kinds || [], zones: msg.zones || [], racers: msg.racers || [], events: msg.events || [], factions: msg.factions || [], config: msg.config || {} };
    D.kindById = by(D.kinds); D.zoneById = by(D.zones); D.racerById = by(D.racers); D.eventById = by(D.events); D.factionById = by(D.factions);
    BP.D = D;
  };
  // nome di una casella (nome proprio se notevole, altrimenti tipo + zona)
  BP.spaceName = (i) => {
    const sp = BP.D.track[i]; if (!sp) return String(i);
    if (sp.name) return BP.tx(sp.name);
    const k = BP.D.kindById[sp.kind], z = BP.D.zoneById[sp.zone];
    return sp.kind === 'normal' ? BP.tx(z && z.name) : BP.tx(k && k.name) + ' (' + BP.tx(z && z.name) + ')';
  };
  BP.racerName = (id) => { const r = BP.D.racerById[id]; return r ? BP.tx(r.name) : String(id); };
  BP.factionColor = (id) => { const f = BP.D.factionById[id]; return (f && (f.colour || f.color)) || '#a37cf0'; };

  BP.COLORS = ['#ff6b9a', '#5ad1ff', '#ffd43b', '#63e6a5', '#ff8a3d', '#c9a0ff'];
  BP.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  BP.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return BP;
})();
