/* Personaggetti a pixel: testa a blocchi (ottagono a gradini) con colore, occhi, bocca e accessorio personalizzabili.
   Tutto disegnato con rettangoli su una griglia 20x20, ombreggiatura piatta a due toni, niente curve. */
window.AVATAR = (() => {
  'use strict';

  const COLORS = [
    '#8BD448', '#C2E35A', '#6FD6A8', '#3FC1C9', '#5AB8F5', '#6C8CF5', '#A37CF0', '#F28DB8',
    '#F26B5B', '#FFA94D', '#FFD43B', '#C9925E', '#B9C3CA', '#F3EEDD', '#5A5A66',
  ];
  const EYES = 10;
  const MOUTHS = 10;
  const ACCS = 14;
  const COUNTS = { color: COLORS.length, eyes: EYES, mouth: MOUTHS, acc: ACCS };
  const INK = '#1b1438';

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(hex, target, amt) {
    const [r, g, b] = hexToRgb(hex);
    const t = target === 'black' ? 0 : 255;
    const f = (c) => Math.round(c + (t - c) * amt).toString(16).padStart(2, '0');
    return '#' + f(r) + f(g) + f(b);
  }
  function luminance(hex) {
    const [r, g, b] = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  // rettangolo su griglia
  const R = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;

  // forma della testa: per ogni riga [x0, x1) (ottagono a gradini, 14 x 14 celle)
  const HEAD = [
    [5, 15], [4, 16], [3, 17], [3, 17], [3, 17], [3, 17], [3, 17], [3, 17], [3, 17], [3, 17], [3, 17], [3, 17], [4, 16], [5, 15],
  ]; // righe 5..18
  const HEAD_Y = 5;
  const inHead = (x, y) => {
    const r = HEAD[y - HEAD_Y];
    return !!r && x >= r[0] && x < r[1];
  };
  // run di celle per riga che soddisfano un test
  function runs(test, fill, y0, y1) {
    let out = '';
    for (let y = y0; y < y1; y++) {
      let x = 0;
      while (x < 20) {
        if (!test(x, y)) { x++; continue; }
        let e = x;
        while (e < 20 && test(e, y)) e++;
        out += R(x, y, e - x, 1, fill);
        x = e;
      }
    }
    return out;
  }
  // contorno: celle fuori dalla testa che ne toccano una (4 direzioni)
  const inOutline = (x, y) => !inHead(x, y) && (inHead(x - 1, y) || inHead(x + 1, y) || inHead(x, y - 1) || inHead(x, y + 1));

  function eyesSvg(type, ink) {
    const ys = 10;
    const dot = (x) => R(x, ys, 2, 3, ink) + R(x + 1, ys, 1, 1, '#fff');
    const happy = (x) => R(x - 1, ys + 1, 1, 1, ink) + R(x, ys, 2, 1, ink) + R(x + 2, ys + 1, 1, 1, ink);
    const closed = (x) => R(x - 1, ys, 1, 1, ink) + R(x, ys + 1, 2, 1, ink) + R(x + 2, ys, 1, 1, ink);
    const big = (x) => R(x - 1, ys - 1, 4, 4, INK) + R(x, ys, 2, 2, '#fff') + R(x + 1, ys + 1, 1, 1, INK);
    const star = (x) => R(x, ys - 1, 1, 1, '#ffd43b') + R(x - 1, ys, 3, 1, '#ffd43b') + R(x, ys + 1, 1, 1, '#ffd43b')
      + R(x, ys + 2, 1, 1, INK) + R(x + 1, ys + 1, 1, 1, INK) + R(x - 1, ys + 1, 1, 1, INK);
    const heart = (x) => R(x - 1, ys, 1, 2, '#f0435a') + R(x + 1, ys, 1, 2, '#f0435a') + R(x, ys + 1, 1, 2, '#f0435a') + R(x - 1, ys, 3, 1, '#f0435a') + R(x, ys + 2, 1, 1, '#f0435a');
    const cross = (x) => R(x - 1, ys, 1, 1, ink) + R(x + 1, ys, 1, 1, ink) + R(x, ys + 1, 1, 1, ink) + R(x - 1, ys + 2, 1, 1, ink) + R(x + 1, ys + 2, 1, 1, ink);
    const sparkly = (x) => R(x, ys - 1, 2, 5, ink) + R(x + 1, ys, 1, 1, '#fff') + R(x, ys + 2, 1, 1, '#fff');
    const L = 6, Rr = 12;
    switch (type) {
      case 1: return happy(L) + happy(Rr);
      case 2: return big(L) + big(Rr);
      case 3: return dot(L) + happy(Rr);
      case 4: return closed(L) + closed(Rr);
      case 5: return star(L + 1) + star(Rr + 1);
      case 6: return heart(L + 1) + heart(Rr + 1);
      case 7: return dot(L) + dot(Rr) + R(5, ys - 2, 3, 1, ink) + R(12, ys - 2, 3, 1, ink) + R(4, ys - 3, 1, 1, ink) + R(15, ys - 3, 1, 1, ink);
      case 8: return cross(L + 1) + cross(Rr + 1);
      case 9: return sparkly(L) + sparkly(Rr);
      default: return dot(L) + dot(Rr);
    }
  }

  function mouthSvg(type, ink) {
    switch (type) {
      case 1: // bocca aperta con lingua
        return R(7, 14, 6, 1, ink) + R(7, 15, 6, 2, '#6b2121') + R(8, 17, 4, 1, ink) + R(9, 16, 2, 1, '#ff7e8a');
      case 2: // sorriso con i denti
        return R(7, 14, 6, 3, INK) + R(8, 14, 4, 2, '#fff') + R(9, 14, 1, 2, '#e3e0d0');
      case 3: // "o"
        return R(9, 14, 2, 3, INK) + R(9, 15, 2, 1, '#6b2121');
      case 4: // ondulata
        return R(7, 15, 1, 1, ink) + R(8, 14, 1, 1, ink) + R(9, 15, 1, 1, ink) + R(10, 14, 1, 1, ink) + R(11, 15, 1, 1, ink) + R(12, 14, 1, 1, ink);
      case 5: // linguaccia
        return R(7, 14, 1, 1, ink) + R(8, 15, 4, 1, ink) + R(12, 14, 1, 1, ink) + R(9, 16, 2, 2, '#ff7e8a') + R(9, 17, 2, 1, '#e0566a');
      case 6: // dritta
        return R(8, 15, 4, 1, ink);
      case 7: // triste
        return R(7, 16, 1, 1, ink) + R(8, 15, 4, 1, ink) + R(12, 16, 1, 1, ink);
      case 8: // dentino
        return R(7, 14, 1, 1, ink) + R(8, 15, 4, 1, ink) + R(12, 14, 1, 1, ink) + R(8, 16, 1, 1, '#fff');
      case 9: // sghembo
        return R(7, 16, 1, 1, ink) + R(8, 15, 3, 1, ink) + R(11, 14, 2, 1, ink);
      default: // sorriso
        return R(7, 14, 1, 1, ink) + R(8, 15, 4, 1, ink) + R(12, 14, 1, 1, ink);
    }
  }

  function accSvg(type, ink) {
    switch (type) {
      case 1: // ciuffo
        return R(9, 1, 2, 3, '#6b4a2b') + R(7, 3, 2, 2, '#6b4a2b') + R(11, 2, 2, 3, '#6b4a2b') + R(8, 4, 5, 1, '#4a3119');
      case 2: // corona
        return R(5, 2, 2, 3, '#ffd43b') + R(9, 1, 2, 4, '#ffd43b') + R(13, 2, 2, 3, '#ffd43b') + R(5, 5, 10, 2, '#ffd43b')
          + R(5, 6, 10, 1, '#e0a800') + R(9, 5, 2, 1, '#f0435a') + R(7, 5, 1, 1, '#5ad1ff') + R(12, 5, 1, 1, '#5ad1ff');
      case 3: // cappellino da festa
        return R(9, 0, 2, 1, '#ffd43b') + R(9, 1, 2, 1, '#ff6b9a') + R(8, 2, 4, 1, '#ff6b9a') + R(7, 3, 6, 1, '#ff6b9a') + R(6, 4, 8, 1, '#d9477a')
          + R(9, 2, 1, 1, '#fff4d6') + R(8, 3, 1, 1, '#fff4d6') + R(11, 3, 1, 1, '#fff4d6');
      case 4: // berretto
        return R(6, 2, 8, 1, '#f0544f') + R(5, 3, 10, 2, '#f0544f') + R(5, 5, 10, 1, '#c93c38') + R(14, 5, 5, 1, '#c93c38') + R(14, 4, 4, 1, '#f0544f') + R(9, 1, 2, 1, '#c93c38');
      case 5: // fiocco
        return R(12, 3, 2, 3, '#ff7eb6') + R(16, 3, 2, 3, '#ff7eb6') + R(14, 4, 2, 1, '#d9477a') + R(12, 5, 2, 1, '#d9477a') + R(16, 5, 2, 1, '#d9477a');
      case 6: // occhiali tondi
        return R(5, 9, 4, 1, ink) + R(5, 12, 4, 1, ink) + R(5, 10, 1, 2, ink) + R(8, 10, 1, 2, ink)
          + R(11, 9, 4, 1, ink) + R(11, 12, 4, 1, ink) + R(11, 10, 1, 2, ink) + R(14, 10, 1, 2, ink)
          + R(9, 10, 2, 1, ink) + R(3, 10, 2, 1, ink) + R(15, 10, 2, 1, ink);
      case 7: // cuffie
        return R(4, 3, 12, 1, '#cfd3e6') + R(3, 4, 1, 6, '#cfd3e6') + R(16, 4, 1, 6, '#cfd3e6') + R(5, 2, 10, 1, '#cfd3e6')
          + R(1, 9, 3, 5, '#f0544f') + R(16, 9, 3, 5, '#f0544f') + R(1, 13, 3, 1, '#c93c38') + R(16, 13, 3, 1, '#c93c38');
      case 8: // fiore
        return R(4, 1, 1, 1, '#fff') + R(3, 2, 3, 1, '#fff') + R(4, 3, 1, 1, '#fff') + R(4, 2, 1, 1, '#ffd43b') + R(3, 2, 1, 1, '#ff7eb6') + R(5, 2, 1, 1, '#ff7eb6');
      case 9: // cilindro
        return R(7, 0, 6, 4, '#3b3b4d') + R(7, 3, 6, 1, '#e8455a') + R(5, 4, 10, 1, '#3b3b4d') + R(7, 0, 1, 3, '#55556b');
      case 10: // berretto di lana
        return R(7, 2, 6, 1, '#5ab8f5') + R(6, 3, 8, 1, '#5ab8f5') + R(5, 4, 10, 2, '#3c93d0') + R(9, 0, 2, 2, '#fff4d6');
      case 11: // aureola
        return R(7, 0, 6, 1, '#ffd43b') + R(6, 1, 1, 2, '#ffd43b') + R(13, 1, 1, 2, '#ffd43b') + R(7, 3, 6, 1, '#e0a800');
      case 12: // occhiali da sole
        return R(5, 10, 4, 3, '#1e1e26') + R(11, 10, 4, 3, '#1e1e26') + R(9, 10, 2, 1, '#1e1e26') + R(3, 10, 2, 1, '#1e1e26') + R(15, 10, 2, 1, '#1e1e26')
          + R(6, 10, 1, 1, '#8c8fb0') + R(12, 10, 1, 1, '#8c8fb0');
      case 13: // antenne
        return R(7, 2, 1, 3, ink) + R(12, 2, 1, 3, ink) + R(6, 0, 2, 2, '#ffd43b') + R(12, 0, 2, 2, '#ffd43b');
      default: return '';
    }
  }

  function svg(a) {
    a = a || {};
    const color = COLORS[((a.color | 0) % COLORS.length + COLORS.length) % COLORS.length];
    const line = mix(color, 'black', 0.62);
    const shade = mix(color, 'black', 0.18);
    const light = mix(color, 'white', 0.38);
    const ink = luminance(color) < 0.4 ? '#fff8e7' : INK;
    const accInk = INK;
    const eyes = ((a.eyes | 0) % EYES + EYES) % EYES;
    const mouth = ((a.mouth | 0) % MOUTHS + MOUTHS) % MOUTHS;
    const acc = ((a.acc | 0) % ACCS + ACCS) % ACCS;
    // testa a blocchi: contorno scuro, colore pieno, fascia in ombra sotto, riflesso a gradini in alto a sinistra
    return `<svg viewBox="0 0 20 20" class="avatar-svg" shape-rendering="crispEdges" aria-hidden="true">
      ${runs(inOutline, line, 3, 20)}
      ${runs(inHead, color, HEAD_Y, HEAD_Y + 14)}
      ${runs((x, y) => inHead(x, y) && y >= 16, shade, 16, 19)}
      ${R(6, 5, 2, 1, light)}${R(5, 6, 1, 1, light)}${R(4, 7, 1, 2, light)}
      ${R(4, 13, 2, 1, '#ff7e9d')}${R(14, 13, 2, 1, '#ff7e9d')}
      <g class="av-eyes">${eyesSvg(eyes, ink)}</g>
      <g class="av-mouth">${mouthSvg(mouth, ink)}</g>
      ${accSvg(acc, accInk)}
    </svg>`;
  }

  function random() {
    const r = (n) => Math.floor(Math.random() * n);
    return { color: r(COLORS.length), eyes: r(EYES), mouth: r(MOUTHS), acc: r(ACCS) };
  }

  return { COLORS, COUNTS, svg, random };
})();
