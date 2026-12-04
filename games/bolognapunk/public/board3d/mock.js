// BolognaPunk board3d: dati finti (44 caselle, 16 zone) usati finche' track/spaces/zones.json non esistono.
const Z = [
  ['stazione', 'Stazione', 'Station', 0, 1], ['bolognina', 'Bolognina', 'Bolognina', 2, 4], ['tecnopolo', 'Tecnopolo', 'Technopole', 5, 6],
  ['fiera', 'Fiera', 'Fairgrounds', 7, 9], ['pilastro', 'Pilastro', 'Pilastro', 10, 11], ['universita', 'Universita', 'University', 12, 14],
  ['duetorri', 'Due Torri', 'Two Towers', 15, 16], ['quadrilatero', 'Quadrilatero', 'Quadrilatero', 17, 19], ['piazza', 'Piazza Maggiore', 'Main Square', 20, 22],
  ['indipendenza', 'Via Indipendenza', 'Indipendenza St.', 23, 24], ['pratello', 'Pratello', 'Pratello', 25, 27], ['barca', 'La Barca', 'The Ship', 28, 29],
  ['borgopanigale', 'Borgo Panigale', 'Borgo Panigale', 30, 31], ['casalecchio', 'Casalecchio', 'Casalecchio', 32, 34], ['colli', 'Colli', 'Hills', 35, 36],
  ['sanluca', 'San Luca', 'San Luca', 37, 43],
];
const SPECIAL = { 3: 'tram_works', 6: 'boost', 9: 'osteria', 11: 'jail', 14: 'river', 16: 'tower', 19: 'uni', 21: 'swap', 23: 'portico', 26: 'bonus', 29: 'stadium', 31: 'factory', 33: 'slide_back', 35: 'shortcut', 38: 'mystery', 40: 'portico' };

export function mockData() {
  const zones = Z.map(([id, it, en, from, to]) => ({ id, name: { it, en }, landmark: id, from, to }));
  const spaces = [];
  for (let i = 0; i < 44; i++) {
    const zone = zones.find((z) => i >= z.from && i <= z.to);
    const kind = i === 0 ? 'start' : i === 43 ? 'finish' : (SPECIAL[i] || 'normal');
    spaces.push({ i, kind, zone: zone && zone.id });
  }
  const spaceKinds = [
    { id: 'tram_works', name: { it: 'Cantiere del tram', en: 'Tram works' }, text: { it: 'Lavori in corso: salta un turno.', en: 'Roadworks: skip a turn.' }, icon: 'works' },
    { id: 'boost', name: { it: 'Corsia veloce', en: 'Fast lane' }, text: { it: 'Avanza di 3.', en: 'Move 3 ahead.' }, icon: 'boost' },
    { id: 'osteria', name: { it: 'Osteria', en: 'Tavern' }, text: { it: 'Una sosta e un lambrusco.', en: 'A stop and a lambrusco.' }, icon: 'jug' },
    { id: 'jail', name: { it: 'Coda infinita', en: 'Endless queue' }, text: { it: 'Resti bloccato.', en: 'You are stuck.' }, icon: 'cage' },
    { id: 'river', name: { it: 'Canale Navile', en: 'Navile canal' }, text: { it: 'La corrente ti porta indietro.', en: 'The current pulls you back.' }, icon: 'wave' },
    { id: 'tower', name: { it: 'Torre', en: 'Tower' }, text: { it: 'Panorama: tira ancora.', en: 'View: roll again.' }, icon: 'tower' },
    { id: 'uni', name: { it: 'Esame', en: 'Exam' }, text: { it: 'Studia.', en: 'Study.' }, icon: 'book' },
    { id: 'swap', name: { it: 'Scambio', en: 'Swap' }, text: { it: 'Scambia con il piu\' avanti.', en: 'Swap with the leader.' }, icon: 'swap' },
    { id: 'portico', name: { it: 'Portico', en: 'Portico' }, text: { it: 'Al riparo.', en: 'Sheltered.' }, icon: 'arch' },
    { id: 'bonus', name: { it: 'Bonus', en: 'Bonus' }, text: { it: 'Un premio.', en: 'A prize.' }, icon: 'star' },
    { id: 'stadium', name: { it: 'Derby', en: 'Derby' }, text: { it: 'Tifo!', en: 'Cheer!' }, icon: 'light' },
    { id: 'factory', name: { it: 'Fabbrica di moto', en: 'Bike factory' }, text: { it: 'Giro in moto.', en: 'Bike ride.' }, icon: 'bike' },
    { id: 'slide_back', name: { it: 'Buca', en: 'Pothole' }, text: { it: 'Indietro di 4.', en: 'Back 4.' }, icon: 'back' },
    { id: 'shortcut', name: { it: 'Scorciatoia', en: 'Shortcut' }, text: { it: 'Teletrasporto.', en: 'Teleport.' }, icon: 'portal' },
    { id: 'mystery', name: { it: 'Imprevisto', en: 'Mystery' }, text: { it: 'Chissa.', en: 'Who knows.' }, icon: '?' },
  ];
  return { track: { spaces }, spaceKinds, zones };
}
