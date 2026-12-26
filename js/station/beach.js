// La spiaggia: il posto dietro una sola porta, quella che non mente. E' un
// mondo a parte, non una stanza della stazione, perche' il mare non sta dentro
// una griglia di celle da 3,2 metri: qui ci sono sabbia, una passerella di
// legno, un bagno chiuso e l'acqua fino all'orizzonte.
//
// Sta lontanissima dalla stazione in coordinate, cosi' le due scene non si
// vedono mai: la nebbia chiude l'orizzonte a trenta metri, e a cinquemila di
// distanza non c'e' niente da nascondere. Il passaggio da un mondo all'altro e'
// un teletrasporto, che e' quello che fa una porta quando la apri.
//
// Come world.js, questo modulo non disegna: da' i numeri alla scena e le
// collisioni alla camminata, e i test possono attraversarlo in Node.

export const OFFSET = { x: 5200, z: 0 };

export const CELL = 3.2;

// Coordinate locali: la scena mette il gruppo della spiaggia su OFFSET, la
// camminata lavora in coordinate assolute come nel resto del gioco.
export const STAGE = {
  // La sabbia asciutta: da qui si cammina.
  sand: { x0: -70, x1: 70, z0: 0.4, z1: 45.6 },
  // La battigia e il mare: qui no. L'acqua e' solida come una vasca, e per la
  // stessa ragione: non si cammina dentro.
  waterline: 45.6,
  sea: { x0: -180, x1: 180, z0: 45.6, z1: 240 },
  // Il cielo d'inverno: grigio basso, con la luce che arriva di traverso.
  sky: { top: 0x59606b, horizon: 0x9aa6ae },
  fog: { density: 0.0072, color: 0x8d9aa4 },
  ambient: 1.25,
  sun: { color: 0xd9e2ea, intensity: 0.85, from: { x: -60, y: 14, z: 90 } },
  // Le onde: mezzo metro, vento di tramontana, fetch corto. E' l'Adriatico.
  waves: { count: 5, windSpeed: 9, fetch: 38000, height: 0.55, heading: -Math.PI / 2, spread: 0.5, seed: 17 },
  segments: { x: 48, z: 30 },
};

// Gli oggetti: pochi, perche' d'inverno la spiaggia e' vuota. Ogni voce e' una
// scatola o poco piu', e le solide fermano il corpo come un mobile della
// stazione. `height` serve al disegno, `kind` al codice che lo costruisce.
export const PROPS = [
  // Il bagno dove si torna indietro: chiuso, serranda abbassata, e la porta che
  // riporta al negozio e' l'unica cosa aperta della spiaggia.
  { kind: 'hut', x0: -6.6, x1: -2.1, z0: -2.6, z1: 0.6, height: 2.8, color: 0x9fb3bf, solid: true, label: 'BAGNO NIVES' },
  // La passerella di legno: non e' un ostacolo, e' il motivo per cui si arriva
  // all'acqua senza affondare nella sabbia.
  { kind: 'walkway', x0: -1.3, x1: 1.3, z0: 0.6, z1: 45.6, height: 0.08, color: 0x8a7359, solid: false },
  // Il bagno grande, chiuso: una fila di cabine con le serrande giu'.
  { kind: 'bagno', x0: 33, x1: 62, z0: 2.2, z1: 9.6, height: 3.1, color: 0xa7bcc6, solid: true, label: 'BAGNO ROMA' },
  // La torretta del bagnino, chiusa anche quella.
  { kind: 'tower', x0: 15.2, x1: 18.8, z0: 29.6, z1: 33.2, height: 3.4, color: 0xc6d2d8, solid: true },
  // Gli ombrelloni, chiusi e legati in fascio: d'inverno si mettono cosi'.
  { kind: 'umbrellas', x0: -13.4, x1: -7.8, z0: 8.4, z1: 10.2, height: 2.6, color: 0xd9c9a3, solid: true },
  // I cassonetti, uno per l'immondizia e uno per la sabbia.
  { kind: 'bin', x0: 6.4, x1: 7.4, z0: 9.2, z1: 10.2, height: 1.1, color: 0x3f4a52, solid: true },
  { kind: 'bin', x0: 8.2, x1: 9.2, z0: 9.2, z1: 10.2, height: 1.1, color: 0x3f4a52, solid: true },
  // I frangiflutti: quattro blocchi di cemento dove la sabbia finisce.
  { kind: 'rock', x0: 22, x1: 26.4, z0: 41, z1: 43.4, height: 1.2, color: 0x6f7477, solid: true },
  { kind: 'rock', x0: 28, x1: 32.4, z0: 41.4, z1: 43.8, height: 1.1, color: 0x6f7477, solid: true },
  { kind: 'rock', x0: 34, x1: 38.4, z0: 40.8, z1: 43.2, height: 1.3, color: 0x6f7477, solid: true },
  // Le pozzanghere fra i cordoli di sabbia: non solide, sono il riflesso del
  // cielo che nella foto invernale e' la cosa piu' bella della spiaggia.
  { kind: 'puddle', x0: -18, x1: -11, z0: 26, z1: 31, height: 0.01, color: 0x8e9aa2, solid: false },
  { kind: 'puddle', x0: 3, x1: 9.6, z0: 33, z1: 37, height: 0.01, color: 0x8e9aa2, solid: false },
  { kind: 'puddle', x0: -34, x1: -26, z0: 14, z1: 18.6, height: 0.01, color: 0x8e9aa2, solid: false },
];

// I gabbiani: tre, fermi sulla sabbia bagnata, e non sono solidi. Sono l'unica
// cosa che si muove in tutta la scena, e si muovono di poco.
export const GULLS = [
  { x: -9.5, z: 40.2, yaw: 2.1 },
  { x: -7.8, z: 41.6, yaw: 2.6 },
  { x: 12.4, z: 43.1, yaw: 1.4 },
];

// L'orizzonte: gli alberghi e le gru del porto, lontanissimi e piatti. Sono
// scatole nere, come la citta' oltre il muro della stazione.
export const HORIZON = (() => {
  const bars = [];
  const at = { x0: -150, x1: 150, z: 196 };
  for (let i = 0; i < 26; i += 1) {
    const width = 4 + ((i * 7) % 11);
    const height = 3 + ((i * 5) % 9);
    const x = at.x0 + (i / 25) * (at.x1 - at.x0);
    bars.push({ x0: x, x1: x + width, z0: at.z, z1: at.z + 6, height, color: 0x39424b });
  }
  // Due gru: un pilone e un braccio orizzontale, come nel porto di Rimini.
  bars.push({ x0: 96, x1: 98, z0: 200, z1: 202.4, height: 16, color: 0x39424b });
  bars.push({ x0: 84, x1: 100, z0: 200.8, z1: 201.6, height: 15, color: 0x39424b });
  return bars;
})();

const BOXES = PROPS.filter((prop) => prop.solid).map((prop) => ({
  kind: prop.kind,
  x0: prop.x0,
  x1: prop.x1,
  z0: prop.z0,
  z1: prop.z1,
}));

// Il posto in cui si arriva: piedi sulla sabbia, mare davanti. La passerella
// resta in mezzo, e la prima cosa che si vede e' l'acqua.
export const SPAWN = { x: 0, z: 3.2, yaw: Math.PI };

// La porta che riporta al negozio: la porta del bagno chiuso, sul lato sud, con
// davanti un metro di sabbia battuta. `n` punta da fuori verso la porta, come
// per le altre porte del gioco.
export const DOOR = {
  id: 'ritorno',
  label: 'SHOP',
  target: 'shop',
  plate: { far: 'BACK', near: 'BACK TO THE SHOP' },
  x: -4.35,
  z: 0.6,
  n: { x: 0, z: 1 },
  standX: -4.35,
  standZ: 1.7,
};

// Coordinate assolute: quello che serve a sim.js e a main.js.
export const beachSpawn = { x: SPAWN.x + OFFSET.x, z: SPAWN.z + OFFSET.z, yaw: SPAWN.yaw };

export const beachDoor = {
  ...DOOR,
  x: DOOR.x + OFFSET.x,
  z: DOOR.z + OFFSET.z,
  standX: DOOR.standX + OFFSET.x,
  standZ: DOOR.standZ + OFFSET.z,
};

// Si sta in piedi sulla sabbia asciutta e non dentro un ostacolo. L'acqua e'
// solida: la battigia si guarda da mezzo metro, non si attraversa a piedi.
export function beachFree(x, z, radius = 0.34) {
  const lx = x - OFFSET.x;
  const lz = z - OFFSET.z;
  const sand = STAGE.sand;
  if (lx < sand.x0 + radius || lx > sand.x1 - radius) return false;
  if (lz < sand.z0 + radius || lz > sand.z1 - radius) return false;
  if (lz > STAGE.waterline - radius - 0.5) return false;
  for (let i = 0; i < BOXES.length; i += 1) {
    const box = BOXES[i];
    if (lx > box.x0 - radius && lx < box.x1 + radius && lz > box.z0 - radius && lz < box.z1 + radius) return false;
  }
  return true;
}

// Quanto e' lontana l'acqua, in metri: la scena la usa per la schiuma, i test
// per verificare che la battigia sia dove il disegno dice che e'.
export function distanceToShore(x, z) {
  const lz = z - OFFSET.z;
  return STAGE.waterline - lz;
}

export const STATS = {
  props: PROPS.length,
  solids: BOXES.length,
  gulls: GULLS.length,
  horizon: HORIZON.length,
  sand: STAGE.sand,
  waterline: STAGE.waterline,
};
