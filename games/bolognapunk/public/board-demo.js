// Demo autonoma del tabellone 3D (gioco dell'oca): vista finta, pulsanti per ogni animazione.
// Parametri: ?data=<base> ?lang=it|en ?reduced=1 ?force2d=1 ?compact=1 ?racers=N
// Debug: ?focus=<casella>&zoom=<z> ?freeze=die&t=0.6&v=5 (ferma il lancio a t secondi), ?view=six|follow|climb|finish, ?test=die (verifica del dado)
import { createBoard, mockData } from './board3d.js';

const q = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const host = $('#host'), bar = $('#bar'), msg = $('#msg');
if (q.get('compact')) document.body.classList.add('compact');

async function loadJson(name) {
  const base = q.get('data');
  const tries = [base && base.replace(/\/$/, '') + '/' + name, './data/' + name, '/play/bolognapunk/data/' + name, '../data/' + name, '/data/' + name, '/games/bolognapunk/data/' + name].filter(Boolean);
  for (const u of tries) { try { const r = await fetch(u); if (!r.ok) continue; return await r.json(); } catch { /* prossimo */ } }
  return null;
}
async function loadData() {
  const [t, s, z] = await Promise.all([loadJson('track.json'), loadJson('spaces.json'), loadJson('zones.json')]);
  const tr = t && (t.spaces || t);
  const zn = z && (z.zones || z);
  if (Array.isArray(tr) && tr.length > 3 && Array.isArray(zn) && zn.some((x) => Number.isFinite(x.from))) return { track: { spaces: tr }, spaceKinds: Array.isArray(s) ? s : (s && (s.kinds || s.spaces)) || [], zones: zn, real: true };
  return { ...mockData(), real: false };
}

const TYPES = ['umarell', 'rider', 'punkabbestia', 'sfoglina', 'hacker', 'dj', 'oste', 'vigilessa', 'tifosa', 'goliardo'];
const NAMES = { umarell: ['Umarell', 'Umarell'], rider: ['Rider', 'Rider'], punkabbestia: ['Punkabbestia', 'Punk'], sfoglina: ['Sfoglina', 'Pasta maker'], hacker: ['Hacker', 'Hacker'], dj: ['DJ', 'DJ'], oste: ['Oste', 'Innkeeper'], vigilessa: ['Vigilessa', 'Warden'], tifosa: ['Tifosa', 'Fan'], goliardo: ['Goliardo', 'Goliard'] };
const SEAT = ['#ff6b9a', '#5ad1ff', '#ffd43b', '#63e6a5', '#ff8a3d', '#c9a0ff'];
let data = null, board = null, N = 44;
let opt = { lang: q.get('lang') || 'it', reduced: q.get('reduced') === '1', force2d: q.get('force2d') === '1' };
let view = null, hlOn = false, followOn = false, uid = 1;

function mkRacer(owner, space) { const type = TYPES[(uid + owner) % TYPES.length]; const n = NAMES[type]; return { id: 'r' + uid++, owner, type, name: { it: n[0], en: n[1] }, space, status: {} }; }
function mockView() {
  const k = Math.max(1, Math.min(6, Number(q.get('racers')) || 4));
  const racers = [];
  const spots = [0, 3, 7, 12, 19, 26];
  for (let i = 0; i < k; i++) racers.push(mkRacer(i, spots[i % spots.length]));
  racers[1] && (racers[1].status = { shield: true });
  return { you: 0, seatColors: SEAT, racers, tokens: [{ kind: 'dog', space: 9 }] };
}
const push = () => board.setState(view);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const me = () => view.racers.find((r) => r.owner === 0) || view.racers[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const actions = {
  roll(v) { return board.rollDie({ value: v || 1 + Math.floor(Math.random() * 6), by: me().id }); },
  roll2() { return board.rollDie({ values: [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)], by: me().id }); },
  everyone() { return (async () => { for (const r of view.racers) await board.rollDie({ value: 1 + Math.floor(Math.random() * 6), by: r.id }); })(); },
  async move(d) {
    const r = me(); const from = r.space, to = Math.max(0, Math.min(N - 1, from + d));
    r.space = to; push(); await board.playStep({ k: 'move', racer: r.id, from, to, why: d < 0 ? 'space' : undefined });
  },
  async power() { await board.playStep({ k: 'power', racer: me().id }); const r = me(); const from = r.space, to = Math.min(N - 1, from + 4); r.space = to; push(); await board.playStep({ k: 'move', racer: r.id, from, to, why: 'power' }); },
  async swap() { const a = view.racers[0], b = view.racers[1] || a; const t = a.space; a.space = b.space; b.space = t; push(); await board.playStep({ k: 'swap', a: a.id, b: b.id }); },
  async finish() { const r = me(); const from = r.space; r.space = N - 1; push(); await board.playStep({ k: 'move', racer: r.id, from, to: N - 1 }); r.place = 1 + view.racers.filter((x) => x.place).length; push(); await board.playStep({ k: 'finish', racer: r.id, place: r.place }); },
  async space() { const r = me(); await board.playStep({ k: 'space', racer: r.id, space: r.space, kind: 'x' }); },
  async stuck() { const r = me(); r.status = { ...r.status, stuck: true }; push(); await board.playStep({ k: 'stuck', racer: r.id }); },
  async free() { const r = me(); r.status = {}; push(); await board.playStep({ k: 'free', racer: r.id }); },
  async teleport() { const r = me(); const from = r.space, to = Math.min(N - 1, from + 10); r.space = to; push(); await board.playStep({ k: 'teleport', racer: r.id, from, to }); },
  add() { const at = me().space; if (view.racers.filter((r) => r.space === at).length >= 6) return; view.racers.push(mkRacer(view.racers.length % 6, at)); push(); },
  six() { const at = me().space; while (view.racers.filter((r) => r.space === at).length < 6) view.racers.push(mkRacer(view.racers.length % 6, at)); push(); },
  leader() { board.focus('leader'); },
  fit() { followOn = false; board.follow(null); board.fit(); },
  follow() { followOn = !followOn; board.follow(followOn ? me().id : null); },
  hl() { hlOn = !hlOn; board.setHighlights(hlOn ? { spaces: [me().space + 1, me().space + 2, me().space + 3], racers: [me().id] } : {}); },
  lang() { opt.lang = opt.lang === 'it' ? 'en' : 'it'; board.setLang(opt.lang); status(); },
  reduced() { opt.reduced = !opt.reduced; mount(); },
  force2d() { opt.force2d = !opt.force2d; mount(); },
};

function status() { msg.textContent = (board.usingWebGL ? 'WebGL' : '2D') + ' | ' + opt.lang + (opt.reduced ? ' | reduced' : '') + (data.real ? ' | data' : ' | mock'); }
function mount() {
  if (board) board.dispose();
  host.replaceChildren();
  board = createBoard(host, { track: data.track, spaceKinds: data.spaceKinds, zones: data.zones, lang: opt.lang, reducedMotion: opt.reduced, force2d: opt.force2d, me: 0, onPick: (p) => { msg.textContent = 'pick ' + p.kind + ' ' + p.id; window.__lastPick = p; } });
  board.setState(view); window.__board = board; status();
}
function buildBar() {
  const add = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', () => fn()); bar.appendChild(b); return b; };
  for (let i = 1; i <= 6; i++) add('Roll ' + i, () => actions.roll(i));
  add('Roll ?', () => actions.roll()); add('2 dice', actions.roll2); add('Everyone', actions.everyone);
  add('+3', () => actions.move(3)); add('+8', () => actions.move(8)); add('-2', () => actions.move(-2));
  add('Power', actions.power); add('Swap', actions.swap); add('Space', actions.space); add('Stuck', actions.stuck); add('Free', actions.free); add('Teleport', actions.teleport); add('Finish', actions.finish);
  add('Leader', actions.leader); add('Fit', actions.fit); add('Follow', actions.follow); add('Highlight', actions.hl);
  add('+Racer', actions.add); add('6 on one', actions.six);
  add('IT/EN', actions.lang); add('Reduced', actions.reduced); add('2D', actions.force2d);
}

async function init() {
  data = await loadData(); N = data.track.spaces.length;
  view = mockView(); buildBar(); mount();
  window.__actions = actions; window.__view = view;
  const ready = (ms) => sleep(ms);
  // gancci di debug per gli screenshot
  const v = Number(q.get('v')) || 3;
  if (q.get('view') === 'six') actions.six();
  if (q.get('focus')) { board.focus({ space: Number(q.get('focus')), zoom: Number(q.get('zoom')) || undefined }); await ready(1200); }
  if (q.get('freeze') === 'die') { await ready(600); board.rollDie({ value: v, by: me().id, freezeAt: Number(q.get('t')) || 0.6 }); }
  if (q.get('view') === 'six') { actions.six(); if (!q.get('focus')) { await ready(400); board.focus({ space: me().space }); } }
  if (q.get('view') === 'follow') { board.follow(me().id); }
  if (q.get('view') === 'climb') { const r = me(); r.space = N - 6; push(); await ready(300); board.focus({ space: N - 4, zoom: 2.2 }); }
  if (q.get('view') === 'finish') { const r = me(); r.space = N - 1; r.place = 1; view.racers[1].space = N - 1; view.racers[1].place = 2; push(); await ready(300); board.focus({ space: N - 2, zoom: 2.4 }); }
  if (q.get('test') === 'steps') {
    const out = []; const pump = (s) => board._debug.pump(s);
    const run = async (name, fn, sec) => { try { const p = fn(); pump(sec); await p; out.push(name + ':ok'); } catch (e) { out.push(name + ':ERR ' + e.message); } };
    const r = me(), b = view.racers[1];
    await run('move', () => { const f = r.space; r.space += 7; push(); return board.playStep({ k: 'move', racer: r.id, from: f, to: r.space, why: 'power' }); }, 3);
    await run('back', () => { const f = r.space; r.space -= 3; push(); return board.playStep({ k: 'move', racer: r.id, from: f, to: r.space }); }, 3);
    await run('swap', () => { const t = r.space; r.space = b.space; b.space = t; push(); return board.playStep({ k: 'swap', a: r.id, b: b.id }); }, 3);
    await run('power', () => board.playStep({ k: 'power', racer: r.id }), 3);
    await run('space', () => board.playStep({ k: 'space', racer: r.id, space: 9 }), 3);
    await run('stuck', () => board.playStep({ k: 'stuck', racer: r.id }), 3);
    await run('free', () => board.playStep({ k: 'free', racer: r.id }), 3);
    await run('teleport', () => { const f = r.space; r.space += 5; push(); return board.playStep({ k: 'teleport', racer: r.id, from: f, to: r.space }); }, 3);
    await run('slide', () => { const f = r.space; r.space += 4; push(); return board.playStep({ k: 'slide', racer: r.id, from: f, to: r.space }); }, 3);
    await run('token', () => board.playStep({ k: 'token', kind: 'dog', space: 20 }), 3);
    await run('finish', () => { r.space = N - 1; r.place = 1; push(); return board.playStep({ k: 'finish', racer: r.id, place: 1 }); }, 3);
    await run('unknown', () => board.playStep({ k: 'zzz' }), 1);
    const pre = document.createElement('pre'); pre.id = 'testout'; pre.textContent = out.join(' | '); document.body.appendChild(pre);
  }
  if (q.get('test') === 'die') {
    await ready(500);
    const res = board.usingWebGL ? board._debug.verifyDie(200) : null;
    // lanci reali (con rAF) per tutti i valori: la faccia letta dalla matrice dell'oggetto vivo
    const live = [];
    const pre = document.createElement('pre'); pre.id = 'testout'; document.body.appendChild(pre);
    const show = () => { pre.textContent = JSON.stringify({ kinematic: res, live, liveOk: live.length === 6 && live.every((x) => x.ok) }); };
    show();
    window.addEventListener('error', (e) => { pre.textContent += ' ERR ' + e.message; });
    for (let k = 1; k <= 6; k++) { try { const pr = board.rollDie({ value: k, by: me().id, reduced: k > 1, onSettle: (i) => { live.push({ requested: k, top: i.top, ok: i.ok, flat: +i.flat.toFixed(5) }); show(); } }); board._debug.pump(k > 1 ? 1.6 : 4.5); await pr; } catch (e) { live.push({ exc: e.message + (e.stack || '').slice(0, 300) }); break; } }
    show();
  }
}
init();
