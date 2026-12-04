/* Effetti sonori sintetizzati con Web Audio (nessun file audio). Si possono disattivare. */
window.SFX = (() => {
  'use strict';
  const KEY = 'zg-sound';
  let enabled = true;
  try { enabled = localStorage.getItem(KEY) !== '0'; } catch { /* storage non disponibile */ }
  let ctx = null;
  let master = null;
  const listeners = new Set();
  const last = {};

  function audio() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.3;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const note = (base, semis) => base * Math.pow(2, semis / 12);

  function tone(freq, dur, o = {}) {
    const c = audio();
    if (!c) return;
    const { type = 'sine', vol = 0.3, at = 0, slide = null, attack = 0.005 } = o;
    const t0 = c.currentTime + at;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  let noiseBuf = null;
  function noise(dur, o = {}) {
    const c = audio();
    if (!c) return;
    const { vol = 0.3, at = 0, freq = 800, to = null } = o;
    const t0 = c.currentTime + at;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  const SOUNDS = {
    shot() { noise(0.12, { vol: 0.32, freq: 2400, to: 300 }); tone(220, 0.1, { type: 'square', vol: 0.12, slide: 70 }); },
    enemyShot() { noise(0.1, { vol: 0.15, freq: 1200, to: 200 }); tone(140, 0.12, { type: 'sawtooth', vol: 0.08, slide: 60 }); },
    ricochet() { tone(1700, 0.08, { type: 'triangle', vol: 0.12, slide: 700 }); tone(2400, 0.05, { type: 'square', vol: 0.04, at: 0.01, slide: 1200 }); },
    boom(big) {
      noise(big ? 0.7 : 0.45, { vol: big ? 0.6 : 0.45, freq: 1500, to: 60 });
      tone(big ? 70 : 100, big ? 0.5 : 0.35, { type: 'sine', vol: 0.4, slide: 30 });
    },
    pickup() { [0, 4, 7, 12].forEach((s, i) => tone(note(660, s), 0.09, { type: 'square', vol: 0.08, at: i * 0.05 })); },
    use() { tone(440, 0.12, { type: 'triangle', vol: 0.22, slide: 880 }); },
    charge() { tone(200, 0.6, { type: 'sawtooth', vol: 0.12, slide: 1400 }); },
    beam() { noise(0.3, { vol: 0.3, freq: 6000, to: 800 }); tone(900, 0.3, { type: 'sawtooth', vol: 0.14, slide: 120 }); },
    mine() { tone(300, 0.06, { type: 'square', vol: 0.12 }); tone(220, 0.1, { type: 'square', vol: 0.12, at: 0.07 }); },
    minebeep() { tone(1500, 0.04, { type: 'square', vol: 0.05 }); },
    shield() { tone(900, 0.2, { type: 'sine', vol: 0.2, slide: 300 }); noise(0.15, { vol: 0.1, freq: 5000 }); },
    hit() { tone(180, 0.1, { type: 'square', vol: 0.15, slide: 90 }); },
    ready() { tone(1320, 0.05, { type: 'sine', vol: 0.14 }); tone(1760, 0.07, { type: 'sine', vol: 0.12, at: 0.04 }); },
    roar() { noise(0.9, { vol: 0.45, freq: 500, to: 80 }); tone(70, 0.9, { type: 'sawtooth', vol: 0.3, slide: 38 }); tone(95, 0.9, { type: 'square', vol: 0.12, slide: 50 }); },
    stomp() { noise(0.4, { vol: 0.5, freq: 300, to: 40 }); tone(55, 0.4, { type: 'sine', vol: 0.5, slide: 28 }); },
    windup() { tone(120, 0.7, { type: 'sawtooth', vol: 0.1, slide: 360 }); },
    count() { tone(880, 0.1, { type: 'triangle', vol: 0.22 }); },
    go() { tone(1320, 0.3, { type: 'triangle', vol: 0.25 }); },
    win() { [0, 4, 7, 12].forEach((s, i) => tone(note(523, s), 0.2, { type: 'triangle', vol: 0.28, at: i * 0.11 })); tone(note(523, 16), 0.5, { type: 'triangle', vol: 0.28, at: 0.46 }); },
    lose() { tone(392, 0.25, { type: 'triangle', vol: 0.28, slide: 370 }); tone(349, 0.5, { type: 'triangle', vol: 0.28, at: 0.28, slide: 262 }); },
    wave() { [0, 5, 9].forEach((s, i) => tone(note(330, s), 0.18, { type: 'square', vol: 0.1, at: i * 0.1 })); },
    click() { tone(880, 0.04, { type: 'triangle', vol: 0.15 }); },
    join() { tone(660, 0.07, { type: 'sine', vol: 0.22 }); tone(990, 0.1, { type: 'sine', vol: 0.22, at: 0.06 }); },
    pop() { tone(500, 0.06, { type: 'sine', vol: 0.18, slide: 900 }); },
  };

  function play(name, ...args) {
    if (!enabled || !SOUNDS[name]) return;
    const now = performance.now();
    if (last[name] && now - last[name] < 45) return; // niente raffiche identiche nello stesso istante
    last[name] = now;
    try { SOUNDS[name](...args); } catch { /* audio non disponibile */ }
  }
  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(KEY, enabled ? '1' : '0'); } catch { /* */ }
    if (enabled) play('click');
    listeners.forEach((fn) => fn(enabled));
  }
  const unlock = () => { if (enabled) audio(); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);

  // ---------------------------------------------------------------- musica adattiva (sintetizzata, nessun file)
  // Sequencer a 16 passi con lookahead. Strati e tempo seguono l'intensita (0..1); modalita: play | calm | boss | over.
  const MKEY = 'tk-music';
  let musicOn = true;
  try { musicOn = localStorage.getItem(MKEY) !== '0'; } catch { /* */ }
  const mlist = new Set();
  const M = { want: false, mode: 'play', inten: 0.2, step: 0, nextT: 0, timer: null, bus: null, droneAt: 0 };
  const BASS = [0, 0, 3, 0, 5, 5, 3, 7]; // semitoni dalla fondamentale (la minore), un valore ogni 2 passi
  const BOSS_BASS = [0, 0, 1, 0, 0, 3, 1, 0];
  function mTone(freq, dur, at, o = {}) {
    const c = ctx, { type = 'square', vol = 0.1, slide = null } = o;
    const t0 = at, osc = c.createOscillator(), g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(M.bus); osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  function mNoise(dur, at, vol, freq) {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f); f.connect(g); g.connect(M.bus); src.start(at); src.stop(at + dur + 0.02);
  }
  function mStep(at, step) {
    const I = M.mode === 'boss' ? Math.max(0.85, M.inten) : M.inten, bar = (step >> 4);
    const boss = M.mode === 'boss', root = boss ? 49 : 55;
    if (M.mode === 'over') {
      if (step % 32 === 0) { mTone(55, 3.2, at, { type: 'sawtooth', vol: 0.12 }); mTone(55.7, 3.2, at, { type: 'sawtooth', vol: 0.08 }); }
      return;
    }
    const calm = M.mode === 'calm';
    const s16 = step & 15;
    const bn = (boss ? BOSS_BASS : BASS)[(s16 >> 1) & 7];
    if (calm) { // pad lento e poche note
      if (s16 === 0) { mTone(note(root * 2, [0, 5, 3, 7][bar & 3]), 1.8, at, { type: 'triangle', vol: 0.09 }); mTone(note(root * 3, [0, 5, 3, 7][bar & 3]), 1.8, at, { type: 'sine', vol: 0.05 }); }
      if (s16 === 8) mTone(note(root * 4, [7, 12, 10, 14][bar & 3]), 0.5, at, { type: 'sine', vol: 0.04 });
      return;
    }
    if (s16 % 2 === 0 || I > 0.5) mTone(note(root, bn + (bar & 1 && I > 0.6 ? 0 : 0)), 0.2, at, { type: 'sawtooth', vol: 0.11, slide: note(root, bn) * 0.96 });
    if (s16 % 4 === 0 && (I > 0.1 || boss)) { mTone(120, 0.16, at, { type: 'sine', vol: 0.34, slide: 38 }); }
    if (boss && (s16 === 10 || s16 === 14)) mTone(120, 0.12, at, { type: 'sine', vol: 0.24, slide: 38 });
    if ((s16 === 4 || s16 === 12) && I > 0.45) { mNoise(0.13, at, 0.2, 1200); mTone(190, 0.08, at, { type: 'triangle', vol: 0.1, slide: 120 }); }
    if (s16 % 2 === 1 && I > 0.3) mNoise(0.04, at, 0.07, 6500);
    if (I > 0.65 && s16 % 2 === 0) mTone(note(root * 4, [0, 3, 7, 12, 10, 7, 3, 0][(s16 >> 1) & 7] + (boss ? 1 : 0)), 0.1, at, { type: 'square', vol: 0.04 });
    if (boss && s16 === 0) mTone(note(root * 2, 0), 0.6, at, { type: 'sawtooth', vol: 0.06, slide: note(root * 2, -2) });
  }
  function mTick() {
    if (!enabled || !musicOn || !M.want || !ctx || ctx.state !== 'running') { if (ctx && M.nextT < ctx.currentTime) M.nextT = ctx.currentTime + 0.1; return; }
    if (!M.bus) { M.bus = ctx.createGain(); M.bus.gain.value = 0.55; M.bus.connect(master); }
    const bpm = M.mode === 'boss' ? 132 : M.mode === 'calm' ? 70 : M.mode === 'over' ? 60 : 84 + M.inten * 40;
    const sd = 60 / bpm / 4;
    if (M.nextT < ctx.currentTime) M.nextT = ctx.currentTime + 0.05;
    while (M.nextT < ctx.currentTime + 0.3) { mStep(M.nextT, M.step++); M.nextT += sd; }
  }
  const music = {
    start() { M.want = true; if (!M.timer) M.timer = setInterval(mTick, 60); },
    stop() { M.want = false; },
    setIntensity(v) { M.inten = Math.max(0, Math.min(1, v)); },
    setMode(m) { if (M.mode !== m) { M.mode = m; M.step = 0; } },
    get mode() { return M.mode; },
    sting(kind) { // brevi fanfare sopra la musica
      if (!enabled || !musicOn || !audio()) return;
      if (kind === 'clear') [0, 4, 7, 12, 16].forEach((s, i) => tone(note(392, s), 0.22, { type: 'square', vol: 0.12, at: i * 0.09 }));
      else if (kind === 'record') [0, 7, 12, 19, 24].forEach((s, i) => tone(note(523, s), 0.3, { type: 'triangle', vol: 0.16, at: i * 0.12 }));
    },
    get enabled() { return musicOn; },
    toggle() { musicOn = !musicOn; try { localStorage.setItem(MKEY, musicOn ? '1' : '0'); } catch { /* */ } if (musicOn) audio(); mlist.forEach((fn) => fn(musicOn)); },
    onChange(fn) { mlist.add(fn); },
  };
  Object.assign(SOUNDS, {
    thud() { noise(0.35, { vol: 0.5, freq: 400, to: 50 }); tone(60, 0.35, { type: 'sine', vol: 0.55, slide: 30 }); tone(90, 0.2, { type: 'sine', vol: 0.3, at: 0.12, slide: 40 }); }, // colpo di tamburo
    beepUp(p) { tone(440 + 660 * (p || 0), 0.07, { type: 'square', vol: 0.07 }); }, // rialzo durante il recupero
    revived() { [0, 4, 7, 12, 16].forEach((s, i) => tone(note(523, s), 0.14, { type: 'square', vol: 0.12, at: i * 0.06 })); },
    combo(n) { tone(note(440, Math.min(14, (n || 2) * 2)), 0.12, { type: 'square', vol: 0.1 }); tone(note(660, Math.min(14, (n || 2) * 2)), 0.1, { type: 'triangle', vol: 0.1, at: 0.05 }); },
    milestone() { [0, 7, 12].forEach((s, i) => tone(note(392, s), 0.15, { type: 'sawtooth', vol: 0.12, at: i * 0.07 })); },
    breather() { [0, 7, 4].forEach((s, i) => tone(note(330, s), 0.5, { type: 'sine', vol: 0.1, at: i * 0.18 })); },
    rumble() { noise(1.2, { vol: 0.25, freq: 220, to: 50 }); tone(48, 1.1, { type: 'sine', vol: 0.3, slide: 36 }); },
    stamp() { noise(0.2, { vol: 0.4, freq: 900, to: 100 }); tone(80, 0.25, { type: 'square', vol: 0.3, slide: 40 }); },
  });

  return { play, music, get enabled() { return enabled; }, toggle() { setEnabled(!enabled); }, onChange(fn) { listeners.add(fn); } };
})();
