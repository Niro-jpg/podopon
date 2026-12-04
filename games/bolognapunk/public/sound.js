/* Effetti sonori sintetizzati con Web Audio (nessun file audio). Si possono disattivare. */
window.SFX = (() => {
  'use strict';
  const KEY = 'zg-sound';
  let enabled = true;
  try { enabled = localStorage.getItem(KEY) !== '0'; } catch { /* */ }
  let ctx = null;
  let master = null;
  const listeners = new Set();

  function audio() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, opts = {}) {
    const c = audio();
    if (!c) return;
    const { type = 'sine', vol = 0.4, at = 0, slide = null, attack = 0.006 } = opts;
    const t0 = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  function noise(dur, opts = {}) {
    const c = audio();
    if (!c) return;
    const { vol = 0.4, at = 0, freq = 300 } = opts;
    const t0 = c.currentTime + at;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  // scala pentatonica: ogni lettera aggiunta suona un po' più acuta
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  const note = (base, semis) => base * Math.pow(2, semis / 12);

  const SOUNDS = {
    tile(n = 1) {
      tone(note(392, PENTA[Math.min(PENTA.length - 1, Math.max(0, n - 1))]), 0.09, { type: 'triangle', vol: 0.22 });
    },
    ok(len = 3) {
      const seq = [0, 4, 7, 12, 16, 19].slice(0, Math.min(6, Math.max(3, len - 1)));
      seq.forEach((s, i) => tone(note(523, s), 0.14, { type: 'triangle', vol: 0.3, at: i * 0.055 }));
    },
    gold() {
      [0, 7, 12, 19, 24].forEach((s, i) => tone(note(1046, s), 0.12, { type: 'sine', vol: 0.18, at: 0.05 + i * 0.04 }));
    },
    bad() {
      tone(196, 0.16, { type: 'square', vol: 0.09, slide: 150 });
      tone(147, 0.2, { type: 'square', vol: 0.07, at: 0.09, slide: 110 });
    },
    taken() {
      tone(587, 0.12, { type: 'triangle', vol: 0.25 });
      tone(440, 0.18, { type: 'triangle', vol: 0.25, at: 0.1 });
    },
    bonus() {
      tone(1175, 0.08, { type: 'sine', vol: 0.22 });
      tone(1568, 0.12, { type: 'sine', vol: 0.22, at: 0.06 });
    },
    count() { tone(660, 0.14, { type: 'sine', vol: 0.35 }); },
    go() {
      tone(988, 0.32, { type: 'triangle', vol: 0.35 });
      tone(1319, 0.32, { type: 'sine', vol: 0.18, at: 0.02 });
    },
    tick() { tone(1100, 0.035, { type: 'square', vol: 0.06 }); },
    quake() {
      noise(0.9, { vol: 0.5, freq: 220 });
      tone(70, 0.8, { type: 'sawtooth', vol: 0.12, slide: 40 });
    },
    out() {
      tone(392, 0.26, { type: 'triangle', vol: 0.3, slide: 370 });
      tone(370, 0.26, { type: 'triangle', vol: 0.3, at: 0.28, slide: 349 });
      tone(349, 0.6, { type: 'triangle', vol: 0.3, at: 0.56, slide: 262 });
    },
    end() {
      [0, 4, 7].forEach((s, i) => tone(note(523, s), 0.22, { type: 'triangle', vol: 0.28, at: i * 0.12 }));
    },
    win() {
      [0, 4, 7, 12].forEach((s, i) => tone(note(523, s), 0.2, { type: 'triangle', vol: 0.3, at: i * 0.11 }));
      tone(note(523, 16), 0.5, { type: 'triangle', vol: 0.3, at: 0.46 });
      tone(note(523, 12), 0.5, { type: 'sine', vol: 0.2, at: 0.46 });
    },
    join() {
      tone(660, 0.07, { type: 'sine', vol: 0.25 });
      tone(990, 0.1, { type: 'sine', vol: 0.25, at: 0.06 });
    },
    click() { tone(880, 0.04, { type: 'triangle', vol: 0.15 }); },
    spawn() {
      tone(1568, 0.07, { type: 'sine', vol: 0.12 });
      tone(2093, 0.09, { type: 'sine', vol: 0.1, at: 0.05 });
    },
    item() {
      [0, 5, 9, 12, 17].forEach((s, i) => tone(note(784, s), 0.1, { type: 'square', vol: 0.07, at: i * 0.045 }));
    },
    freeze() {
      [24, 19, 16, 12].forEach((s, i) => tone(note(523, s), 0.18, { type: 'sine', vol: 0.18, at: i * 0.06 }));
      noise(0.5, { vol: 0.12, freq: 6000, at: 0.05 });
    },
    splat() {
      noise(0.25, { vol: 0.45, freq: 500 });
      tone(160, 0.2, { type: 'sine', vol: 0.3, slide: 60 });
    },
    // combo: sale di tono a ogni parola di fila
    combo(n = 2) {
      const base = note(523, Math.min(12, (n - 2) * 2));
      [0, 4, 7, 12].forEach((s, i) => tone(note(base, s), 0.1, { type: 'square', vol: 0.06, at: i * 0.04 }));
    },
    praise() {
      [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(note(523, s), 0.16, { type: 'triangle', vol: 0.22, at: i * 0.05 }));
      noise(0.4, { vol: 0.08, freq: 8000, at: 0.1 });
    },
    announce() {
      tone(784, 0.1, { type: 'triangle', vol: 0.25 });
      tone(1175, 0.1, { type: 'triangle', vol: 0.25, at: 0.09 });
      tone(1568, 0.18, { type: 'triangle', vol: 0.25, at: 0.18 });
    },
    poof() { noise(0.25, { vol: 0.2, freq: 2500 }); tone(600, 0.15, { type: 'sine', vol: 0.12, slide: 300 }); },
    crack() {
      noise(0.08, { vol: 0.35, freq: 5000 });
      tone(2400, 0.05, { type: 'square', vol: 0.05, slide: 1200 });
    },
    shatter() {
      noise(0.5, { vol: 0.4, freq: 7000 });
      [24, 19, 28, 21].forEach((s, i) => tone(note(1046, s - 12), 0.12, { type: 'sine', vol: 0.12, at: 0.03 + i * 0.05 }));
    },
    wipe() { noise(0.18, { vol: 0.3, freq: 900 }); },
    whoosh() {
      noise(0.9, { vol: 0.35, freq: 1200 });
      tone(200, 0.8, { type: 'sine', vol: 0.12, slide: 700 });
    },
    coin() {
      tone(988, 0.07, { type: 'square', vol: 0.08 });
      tone(1319, 0.18, { type: 'square', vol: 0.08, at: 0.07 });
    },
    magic() {
      [0, 7, 12, 16, 19, 24, 28].forEach((s, i) => tone(note(659, s), 0.25, { type: 'sine', vol: 0.12, at: i * 0.07 }));
    },
    // gioco dell'oca: dado che rimbalza, tonfo, saltelli, potere, trombone triste, fanfara
    dieRattle() { for (let i = 0; i < 7; i++) { noise(0.05, { vol: 0.28, freq: 1800 + (i % 3) * 700, at: i * 0.11 + Math.random() * 0.03 }); tone(520 + (i % 4) * 90, 0.04, { type: 'square', vol: 0.05, at: i * 0.11 }); } },
    thud() { noise(0.18, { vol: 0.5, freq: 380 }); tone(110, 0.2, { type: 'sine', vol: 0.35, slide: 55 }); },
    hop(n = 0) { tone(note(523, PENTA[Math.min(8, n)]), 0.07, { type: 'square', vol: 0.09 }); },
    power() { [0, 4, 7, 12, 16].forEach((s, i) => tone(note(659, s), 0.12, { type: 'triangle', vol: 0.2, at: i * 0.055 })); tone(1568, 0.2, { type: 'sine', vol: 0.1, at: 0.28 }); },
    trombone() { [[196, 0], [185, 0.3], [175, 0.6], [147, 0.9]].forEach(([f, at], i) => tone(f, i === 3 ? 0.7 : 0.28, { type: 'sawtooth', vol: 0.11, at, slide: f * (i === 3 ? 0.8 : 0.97) })); },
    fanfare() { [[0, 0], [0, 0.14], [0, 0.28], [5, 0.42], [4, 0.6], [7, 0.78], [12, 1.0]].forEach(([sm, at], i) => { tone(note(523, sm), i === 6 ? 0.7 : 0.16, { type: 'square', vol: 0.09, at }); tone(note(523, sm - 12), i === 6 ? 0.7 : 0.16, { type: 'triangle', vol: 0.18, at }); }); },
    pop() { tone(500, 0.06, { type: 'sine', vol: 0.2, slide: 900 }); },
    whistle() {
      tone(1760, 0.18, { type: 'sine', vol: 0.2 });
      tone(1760, 0.5, { type: 'sine', vol: 0.2, at: 0.22, slide: 1500 });
    },
  };

  function play(name, ...args) {
    if (!enabled || !SOUNDS[name]) return;
    try { SOUNDS[name](...args); } catch { /* audio non disponibile */ }
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(KEY, enabled ? '1' : '0'); } catch { /* */ }
    if (enabled) play('click');
    listeners.forEach((fn) => fn(enabled));
  }

  // i browser sbloccano l'audio solo dopo un gesto dell'utente
  const unlock = () => { if (enabled) audio(); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  return {
    play,
    get enabled() { return enabled; },
    toggle() { setEnabled(!enabled); },
    onChange(fn) { listeners.add(fn); },
  };
})();
