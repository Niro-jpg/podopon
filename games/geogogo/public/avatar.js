/* Personaggetti: faccine con colore, occhi, bocca e accessorio personalizzabili (stesso set di GoBonBon). */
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

  function eyesSvg(type, ink) {
    const L = [39, 57], R = [61, 57];
    const dot = ([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="${ink}"/><circle cx="${x + 1.6}" cy="${y - 1.7}" r="1.6" fill="#fff"/>`;
    const happy = ([x, y]) => `<path d="M${x - 5} ${y + 2} Q${x} ${y - 5} ${x + 5} ${y + 2}" stroke="${ink}" stroke-width="3.6" fill="none" stroke-linecap="round"/>`;
    const closed = ([x, y]) => `<path d="M${x - 5} ${y - 1} Q${x} ${y + 5} ${x + 5} ${y - 1}" stroke="${ink}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`;
    const big = ([x, y]) => `<circle cx="${x}" cy="${y}" r="7.6" fill="#fff" stroke="${ink}" stroke-width="2.4"/><circle cx="${x + 0.8}" cy="${y + 0.9}" r="4.3" fill="${ink}"/><circle cx="${x + 2.3}" cy="${y - 0.9}" r="1.6" fill="#fff"/>`;
    const star = ([x, y]) => {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 2.8 : 7;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push(`${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="#FFD43B" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>`;
    };
    const heart = ([x, y]) => `<path d="M${x} ${y + 5.5} C${x - 9} ${y - 0.5} ${x - 5} ${y - 8} ${x} ${y - 3} C${x + 5} ${y - 8} ${x + 9} ${y - 0.5} ${x} ${y + 5.5} Z" fill="#F0435A" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>`;
    const cross = ([x, y]) => `<path d="M${x - 4} ${y - 4} L${x + 4} ${y + 4} M${x + 4} ${y - 4} L${x - 4} ${y + 4}" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>`;
    const sparkly = ([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4.6" ry="6.2" fill="${ink}"/><circle cx="${x + 1.5}" cy="${y - 2.4}" r="1.9" fill="#fff"/><circle cx="${x - 1.6}" cy="${y + 2.4}" r="1" fill="#fff"/>`;
    switch (type) {
      case 1: return happy(L) + happy(R);
      case 2: return big(L) + big(R);
      case 3: return dot(L) + happy(R);
      case 4: return closed(L) + closed(R);
      case 5: return star(L) + star(R);
      case 6: return heart(L) + heart(R);
      case 7: return dot(L) + dot(R)
        + `<path d="M32 47 L44 50.5 M68 47 L56 50.5" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>`;
      case 8: return cross(L) + cross(R);
      case 9: return sparkly(L) + sparkly(R);
      default: return dot(L) + dot(R);
    }
  }

  function mouthSvg(type, ink) {
    const s = `stroke="${ink}" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    switch (type) {
      case 1: return `<path d="M41 67 Q50 82 59 67 Z" fill="#6B2121" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/><path d="M45.5 74.8 Q50 71.5 54.5 74.8 Q50 78 45.5 74.8 Z" fill="#FF7E8A"/>`;
      case 2: return `<path d="M40 66.5 Q50 80 60 66.5 Z" fill="#fff" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/><path d="M42 69.5 L58 69.5" stroke="${ink}" stroke-width="1.4"/>`;
      case 3: return `<ellipse cx="50" cy="71" rx="3.8" ry="4.6" fill="#6B2121" stroke="${ink}" stroke-width="2.2"/>`;
      case 4: return `<path d="M42 68 Q46 72.5 50 68 Q54 72.5 58 68" ${s}/>`;
      case 5: return `<path d="M47 70.5 Q46.8 79 50.5 79 Q54.2 79 54 70.5 Z" fill="#FF7E8A" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="M42 68 Q50 75 58 68" ${s}/>`;
      case 6: return `<path d="M44 70 L56 70" ${s}/>`;
      case 7: return `<path d="M43 73 Q50 66 57 73" ${s}/>`;
      case 8: return `<path d="M44.6 70.4 L46.6 74.6 L48.6 71.3 Z" fill="#fff" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="M42 68 Q50 75 58 68" ${s}/>`;
      case 9: return `<path d="M41 70 Q44.5 66 48 70 Q51.5 74 55 70 Q57 68 59 69" ${s}/>`;
      default: return `<path d="M42 68 Q50 76 58 68" ${s}/>`;
    }
  }

  function accSvg(type, ink) {
    const o = `stroke="${ink}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
    switch (type) {
      case 1: // ciuffo
        return `<path d="M42 27 Q38 13 50 9 Q46 17 53 20 Q55 10 66 12 Q57 17 59 27 Z" fill="#6B4A2B" ${o}/>`;
      case 2: // corona
        return `<path d="M32 31 L35 13 L43.5 22.5 L50 9 L56.5 22.5 L65 13 L68 31 Z" fill="#FFD43B" ${o}/>
          <circle cx="50" cy="24" r="2.8" fill="#F0435A"/><circle cx="39.5" cy="26" r="2" fill="#5AB8F5"/><circle cx="60.5" cy="26" r="2" fill="#5AB8F5"/>`;
      case 3: // cappellino da festa
        return `<path d="M37 31 L50 3.5 L63 31 Z" fill="#FF6B9A" ${o}/>
          <path d="M41.5 22 L56 15 M44.5 28.5 L59.5 21.5" stroke="#FFF3B0" stroke-width="3" stroke-linecap="round"/>
          <circle cx="50" cy="4.5" r="4.4" fill="#FFD43B" ${o}/>`;
      case 4: // berretto
        return `<path d="M21 41 Q22 17 50 16 Q78 17 79 41 Q50 33 21 41 Z" fill="#F0544F" ${o}/>
          <path d="M58 37.5 Q80 29 93 38 Q82 45 60 42 Z" fill="#C93C38" ${o}/>
          <circle cx="50" cy="16.5" r="3" fill="#C93C38" stroke="${ink}" stroke-width="2"/>`;
      case 5: // fiocco
        return `<path d="M66 27 L54 18 Q51 27 54 36 Z" fill="#FF7EB6" ${o}/>
          <path d="M66 27 L78 18 Q81 27 78 36 Z" fill="#FF7EB6" ${o}/>
          <circle cx="66" cy="27" r="4" fill="#F2559A" ${o}/>`;
      case 6: // occhiali tondi
        return `<circle cx="39" cy="57" r="9.5" fill="rgba(255,255,255,.25)" stroke="${ink}" stroke-width="2.6"/>
          <circle cx="61" cy="57" r="9.5" fill="rgba(255,255,255,.25)" stroke="${ink}" stroke-width="2.6"/>
          <path d="M48.5 56 Q50 54 51.5 56 M29.5 55 L18.5 51 M70.5 55 L81.5 51" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
      case 7: // cuffie
        return `<path d="M17 56 Q16 17 50 17 Q84 17 83 56" stroke="#3B3B48" stroke-width="5" fill="none" stroke-linecap="round"/>
          <rect x="9" y="46" width="13" height="21" rx="6" fill="#F0544F" ${o}/>
          <rect x="78" y="46" width="13" height="21" rx="6" fill="#F0544F" ${o}/>`;
      case 8: { // fiore
        let petals = '';
        for (let i = 0; i < 5; i++) {
          const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
          petals += `<circle cx="${(31 + 6 * Math.cos(a)).toFixed(1)}" cy="${(27 + 6 * Math.sin(a)).toFixed(1)}" r="5" fill="#fff" stroke="${ink}" stroke-width="1.8"/>`;
        }
        return petals + `<circle cx="31" cy="27" r="4.2" fill="#FFD43B" stroke="${ink}" stroke-width="1.8"/>`;
      }
      case 9: // cilindro
        return `<rect x="36" y="5" width="28" height="24" rx="3" fill="#2B2B33" ${o}/>
          <rect x="36.5" y="20" width="27" height="5" fill="#E8455A"/>
          <ellipse cx="50" cy="29.5" rx="21" ry="4.6" fill="#2B2B33" ${o}/>`;
      case 10: // berretto di lana
        return `<path d="M23 42 Q23 13 50 13 Q77 13 77 42 Z" fill="#5AB8F5" ${o}/>
          <rect x="21" y="34" width="58" height="11" rx="5.5" fill="#3C93D0" ${o}/>
          <circle cx="50" cy="11" r="6.2" fill="#fff" ${o}/>`;
      case 11: // aureola
        return `<ellipse cx="50" cy="15" rx="17" ry="5.2" fill="none" stroke="${ink}" stroke-width="7"/>
          <ellipse cx="50" cy="15" rx="17" ry="5.2" fill="none" stroke="#FFD43B" stroke-width="4"/>`;
      case 12: // occhiali da sole
        return `<path d="M28 51 H48 V58 Q48 64 41.5 64 H34.5 Q28 64 28 58 Z" fill="#1E1E26" ${o}/>
          <path d="M52 51 H72 V58 Q72 64 65.5 64 H58.5 Q52 64 52 58 Z" fill="#1E1E26" ${o}/>
          <path d="M48 53 H52 M28 52 L18.5 49 M72 52 L81.5 49" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M32 54 L36 54 M56 54 L60 54" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>`;
      case 13: // antenne
        return `<path d="M42 30 L34 11 M58 30 L66 11" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
          <circle cx="34" cy="10" r="4.8" fill="#FFD43B" ${o}/><circle cx="66" cy="10" r="4.8" fill="#FFD43B" ${o}/>`;
      default: return '';
    }
  }

  function svg(a) {
    a = a || {};
    const color = COLORS[((a.color | 0) % COLORS.length + COLORS.length) % COLORS.length];
    const line = mix(color, 'black', 0.62);
    const ink = luminance(color) < 0.4 ? '#FFF8E7' : '#22301A';
    const featInk = ink;
    const accInk = '#22301A';
    const eyes = ((a.eyes | 0) % EYES + EYES) % EYES;
    const mouth = ((a.mouth | 0) % MOUTHS + MOUTHS) % MOUTHS;
    const acc = ((a.acc | 0) % ACCS + ACCS) % ACCS;
    // faccina tonda in stile "testa" (niente corpo/piedi)
    return `<svg viewBox="0 0 100 100" class="avatar-svg" aria-hidden="true">
      <circle cx="50" cy="59" r="34" fill="${color}"/>
      <path d="M16.6 64 A34 34 0 0 0 83.4 64 A34 27 0 0 1 16.6 64 Z" fill="${mix(color, 'black', 0.12)}"/>
      <circle cx="50" cy="59" r="34" fill="none" stroke="${line}" stroke-width="3.6"/>
      <path d="M28 40 Q34 31 44 29" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".5"/>
      <ellipse cx="29.5" cy="66.5" rx="6" ry="3.6" fill="#FF7E9D" opacity=".55"/>
      <ellipse cx="70.5" cy="66.5" rx="6" ry="3.6" fill="#FF7E9D" opacity=".55"/>
      <g class="av-eyes">${eyesSvg(eyes, featInk)}</g>
      <g class="av-mouth">${mouthSvg(mouth, featInk)}</g>
      ${accSvg(acc, accInk)}
    </svg>`;
  }

  function random() {
    const r = (n) => Math.floor(Math.random() * n);
    return { color: r(COLORS.length), eyes: r(EYES), mouth: r(MOUTHS), acc: r(ACCS) };
  }

  return { COLORS, COUNTS, svg, random };
})();
