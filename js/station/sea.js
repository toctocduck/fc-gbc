// Il mare davanti alla spiaggia: poche onde, calcolate una volta e sommate nel
// vertex shader della CPU. Non e' un oceano: e' l'Adriatico d'inverno, corto e
// basso, con la schiuma che arriva a riva.
//
// Lo spettro e' quello di JONSWAP, adattato da threejs-water-free (Florin Badita,
// MIT): quel progetto genera la superficie con una FFT su WebGPU, che qui non
// gira (three 0.160, WebGL, 320x240). Dello spettro resta la parte che serve:
// quanta energia c'e' a ogni frequenza, e quindi quanto alta deve essere ogni
// singola onda. Le onde sono cinque, non mille.

export const GRAVITY = 9.81;

// Densita' di energia di JONSWAP a pulsazione `omega`. Stessa formula del
// progetto citato: base di Phillips con il picco di Hasselmann e la sigma che
// cambia lato.
export function jonswap(omega, omegaP, alpha, gamma = 3.3) {
  if (!(omega > 1e-6)) return 0;
  const sigma = omega <= omegaP ? 0.07 : 0.09;
  const peak = Math.exp(
    -((omega - omegaP) * (omega - omegaP)) / (2 * sigma * sigma * omegaP * omegaP),
  );
  const base = ((alpha * GRAVITY * GRAVITY) / Math.pow(omega, 5)) * Math.exp(-1.25 * Math.pow(omegaP / omega, 4));
  return base * Math.pow(gamma, peak);
}

// Pulsazione di picco e costante di equilibrio dalla velocita' del vento e dalla
// fetch: sono le due relazioni empiriche che rendono lo spettro confrontabile
// con un mare vero invece che con un numero scelto a mano.
export function peakFrequency(windSpeed, fetch) {
  return 22 * Math.pow((GRAVITY * GRAVITY) / (windSpeed * fetch), 1 / 3);
}

export function peakAlpha(windSpeed, fetch) {
  return 0.076 * Math.pow((windSpeed * windSpeed) / (GRAVITY * fetch), 0.22);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cinque onde direzionali con l'ampiezza presa dallo spettro: si campiona S a
// frequenze geometriche fra 0,75 e 2,2 volte quella di picco, e l'ampiezza di
// ogni onda e' sqrt(2 S dOmega). Poi si normalizza sull'altezza significativa
// richiesta, cosi' `height` vuol dire davvero "onde di mezzo metro".
export function seaWaves(options = {}) {
  const {
    count = 5,
    windSpeed = 9,
    fetch = 40000,
    height = 0.55,
    heading = 0,
    spread = 0.55,
    seed = 7,
  } = options;
  const omegaP = peakFrequency(windSpeed, fetch);
  const alpha = peakAlpha(windSpeed, fetch);
  const rng = mulberry32(seed);
  const omegas = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1);
    omegas.push(omegaP * (0.75 + 1.45 * t));
  }
  const waves = omegas.map((omega, index) => {
    const next = omegas[index + 1] ?? omega * 1.35;
    const previous = omegas[index - 1] ?? omega / 1.35;
    const dOmega = (next - previous) / 2;
    const amplitude = Math.sqrt(Math.max(0, 2 * jonswap(omega, omegaP, alpha) * dOmega));
    const k = (omega * omega) / GRAVITY;
    const dir = heading + (rng() * 2 - 1) * spread;
    return {
      omega,
      k,
      dir,
      length: (2 * Math.PI) / Math.max(1e-6, k),
      phase: rng() * Math.PI * 2,
      amplitude,
    };
  });
  // Altezza significativa: quattro volte la deviazione standard della superficie.
  const variance = waves.reduce((sum, wave) => sum + (wave.amplitude * wave.amplitude) / 2, 0);
  const wanted = (height / 4) * (height / 4);
  const scale = variance > 1e-12 ? Math.sqrt(wanted / variance) : 0;
  return waves.map((wave) => ({ ...wave, amplitude: wave.amplitude * scale }));
}

// Quota della superficie in un punto e in un istante: la somma delle onde. Le
// onde viaggiano verso `dir`, che sulla spiaggia punta a riva.
export function seaHeight(waves, x, z, time) {
  let y = 0;
  for (let i = 0; i < waves.length; i += 1) {
    const wave = waves[i];
    const along = x * Math.cos(wave.dir) + z * Math.sin(wave.dir);
    y += wave.amplitude * Math.sin(wave.k * along - wave.omega * time + wave.phase);
  }
  return y;
}

// Pendenza locale, per la normale: derivata della stessa somma. Con la normale
// giusta la luce radente d'inverno accende solo i fianchi delle onde.
export function seaSlope(waves, x, z, time) {
  let dx = 0;
  let dz = 0;
  for (let i = 0; i < waves.length; i += 1) {
    const wave = waves[i];
    const along = x * Math.cos(wave.dir) + z * Math.sin(wave.dir);
    const h = wave.amplitude * wave.k * Math.cos(wave.k * along - wave.omega * time + wave.phase);
    dx += h * Math.cos(wave.dir);
    dz += h * Math.sin(wave.dir);
  }
  return { dx, dz };
}

// La schiuma non e' una texture che scorre: e' dove l'onda si alza e dove
// l'acqua e' bassa. Due righe di conto, e la riva si muove da sola.
export function foamAt(waves, x, z, time, shore) {
  const height = seaHeight(waves, x, z, time);
  const nearShore = Math.max(0, 1 - Math.abs(z - shore) / 9);
  const crest = Math.max(0, height) / 0.35;
  return Math.min(1, crest * 0.55 + nearShore * (0.55 + 0.45 * Math.sin(time * 0.9 + x * 0.06)));
}
