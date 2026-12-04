/*
 * Modelli a cubetti (voxel) per la scena 3D della home.
 * Ogni modello è una lista di [x, y, z, colore]; y è l'altezza.
 * Sono dati grafici: per cambiare forma o colori basta modificare qui.
 */
export const PALETTE = {
  pink: '#ff6b9a', pinkDark: '#d9477a', pinkLight: '#ff9dbd',
  yellow: '#ffd43b', yellowDark: '#e0a800',
  cream: '#fff4d6', mint: '#63e6a5', mintDark: '#2fb574',
  cyan: '#5ad1ff', violet: '#a37cf0', orange: '#ffa94d', ink: '#1b1438',
};

// Caramella incartata: corpo ovale a strisce diagonali, due "fiocchi" di carta ai lati
export function candy() {
  const P = PALETTE;
  const out = [];
  const rx = 5.2, ry = 4.2, rz = 4.2;
  for (let x = -5; x <= 5; x++) {
    for (let y = -4; y <= 4; y++) {
      for (let z = -4; z <= 4; z++) {
        const d = (x * x) / (rx * rx) + (y * y) / (ry * ry) + (z * z) / (rz * rz);
        if (d > 1) continue;
        // solo il guscio: l'interno non si vede
        const inner = ((x * x) / ((rx - 1) ** 2) + (y * y) / ((ry - 1) ** 2) + (z * z) / ((rz - 1) ** 2)) < 1;
        if (inner) continue;
        const stripe = (((x + y + 40) % 5) + 5) % 5;
        let color = stripe === 0 ? P.yellow : stripe === 1 ? P.pinkLight : P.pink;
        if (y < -2) color = stripe === 0 ? P.yellowDark : P.pinkDark;
        out.push([x, y, z, color]);
      }
    }
  }
  // fiocchi: coni che si allargano verso l'esterno
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 4; i++) {
      const r = 0.6 + i * 0.75;
      const x = side * (6 + i);
      for (let y = -4; y <= 4; y++) {
        for (let z = -4; z <= 4; z++) {
          const d = Math.hypot(y, z);
          if (d <= r && d > r - 1.2) out.push([x, y, z, (y + z + i) % 2 === 0 ? P.yellow : P.cream]);
        }
      }
    }
    out.push([side * 6, 0, 0, P.yellowDark]);
  }
  return out;
}

// Cubetti che galleggiano attorno alla caramella: [x, y, z, colore, dimensione]
export const FLOATERS = [
  [-13, 6, -2, PALETTE.mint, 2], [12, 7, 3, PALETTE.cyan, 2], [-11, -6, 4, PALETTE.violet, 1.5],
  [13, -5, -3, PALETTE.orange, 1.5], [0, 10, -5, PALETTE.yellow, 1], [-4, -9, 5, PALETTE.cream, 1],
  [6, -9, -4, PALETTE.mint, 1], [-15, 0, 5, PALETTE.pinkLight, 1],
];

// Pavimento a scacchi sotto la caramella (isola sospesa)
export function island(radius = 9) {
  const out = [];
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const d = Math.hypot(x, z);
      if (d > radius) continue;
      out.push([x, -8, z, (x + z) % 2 === 0 ? '#3d3170' : '#4a3d86']);
      if (d < radius - 2) out.push([x, -9, z, '#2d2357']);
      if (d < radius - 5) out.push([x, -10, z, '#231a47']);
    }
  }
  return out;
}
