// La riva: la sabbia che comincia dove finisce il muro sud della stazione.
// Non e' un mondo a parte e non si raggiunge con un teletrasporto: e' il
// terreno che sta fuori dalla porta del braccio di mezzo, e ci si arriva a
// piedi. Per questo il modulo non ha ne' coordinate assolute ne' un'origine
// propria: da' i numeri in coordinate locali (x dal centro della porta, z dal
// filo esterno della facciata, positivo verso il mare) e world.js li mette al
// loro posto nel mondo, una volta sola.
//
// Come world.js, qui non si disegna: la scena legge questi dati, la camminata
// legge le collisioni che world.js ne ricava, e i test attraversano tutto in
// Node senza browser.

// La sabbia corre lungo tutta la facciata: 340 metri di spiaggia vuota, di cui
// si vedono i primi trenta nella nebbia. La misura non e' un dettaglio: se la
// sabbia fosse larga quanto un cortile, dai lati si vedrebbe il vuoto oltre il
// bordo del mondo.
export const SAND = { halfWidth: 170, z0: 0, z1: 46 };

// L'acqua: solida come una vasca e per la stessa ragione, non si cammina dentro.
export const WATER = { z0: SAND.z1, z1: SAND.z1 + 190, depth: 190 };

// La nebbia della riva: quella degli esterni, uguale ai cortili, cosi'
// attraversando la porta non cambia niente. Di notte il mare e' un muro nero a
// quaranta metri, e va bene: e' quello che si vede da una spiaggia d'inverno.
export const FOG = { density: 0.011, color: 0x0a0910 };

// Le onde: mezzo metro, vento di tramontana, fetch corto. E' l'Adriatico.
export const WAVES = {
  count: 5, windSpeed: 9, fetch: 38000, height: 0.55, heading: -Math.PI / 2, spread: 0.5, seed: 17,
};

export const SEGMENTS = { x: 64, z: 30 };

// Gli oggetti: pochi, perche' d'inverno la spiaggia e' vuota. `height` serve al
// disegno, `solid` alla camminata, `kind` al codice che lo costruisce.
export const PROPS = [
  // Il bagno chiuso, serranda abbassata, a due passi dalla porta da cui si esce.
  { kind: 'hut', x0: -9.4, x1: -2.4, z0: 1.4, z1: 4.2, height: 2.8, color: 0x9fb3bf, solid: true, label: 'BAGNO NIVES' },
  // La passerella di legno: dalla porta all'acqua. Non e' un ostacolo, e' il
  // motivo per cui si arriva alla battigia senza affondare nella sabbia.
  { kind: 'walkway', x0: -1.3, x1: 1.3, z0: 0, z1: SAND.z1 - 0.6, height: 0.08, color: 0x8a7359, solid: false },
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
  // cielo, che in una notte senza luna e' la cosa piu' chiara della spiaggia.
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
  const at = { x0: -150, x1: 150, z: 200 };
  for (let i = 0; i < 26; i += 1) {
    const width = 4 + ((i * 7) % 11);
    const height = 3 + ((i * 5) % 9);
    const x = at.x0 + (i / 25) * (at.x1 - at.x0);
    bars.push({ x0: x, x1: x + width, z0: at.z, z1: at.z + 6, height, color: 0x39424b });
  }
  // Due gru: un pilone e un braccio orizzontale, come nel porto di Rimini.
  bars.push({ x0: 96, x1: 98, z0: 204, z1: 206.4, height: 16, color: 0x39424b });
  bars.push({ x0: 84, x1: 100, z0: 204.8, z1: 205.6, height: 15, color: 0x39424b });
  return bars;
})();

export const STATS = {
  props: PROPS.length,
  solids: PROPS.filter((prop) => prop.solid).length,
  gulls: GULLS.length,
  horizon: HORIZON.length,
  sand: SAND,
  water: WATER,
};
