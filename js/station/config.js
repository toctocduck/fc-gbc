// Costanti del negozio. Unita': metri. La risoluzione interna e' quella di una
// console a 32 bit, non quella dello schermo: 320x240 ingranditi con i pixel
// quadrati, cosi' il gioco ha lo stesso peso visivo su ogni monitor.
export const RES = { w: 320, h: 240 };
export const ASPECT = RES.w / RES.h;

export const CELL = 3.2;        // lato di una cella della griglia

// Il lato della griglia non e' una costante: dipende da quante release ha la
// discografia. Con quattro release bastano 33 celle (105 metri per lato); la
// pianta passa a 49 solo quando le stanze non ci stanno piu'.
import { gridFor } from './plan.js';
import { RELEASE_COUNT } from './wings.js';

export const RELEASES = RELEASE_COUNT;
export const GRID = gridFor(RELEASE_COUNT);
export const WALL_H = 7.6;      // altezza massima dei locali, i soffitti variano
// La porta e' una cella aperta larga 3.2 m: senza spalle e architrave sembra un
// muro mancante. Le spalle restringono il passaggio e si collisionano.
export const DOOR_WIDTH = 1.7;
export const EYE = 1.62;        // altezza degli occhi

export const WALK = 1.7;        // metri al secondo: passo lento di proposito
export const RUN = 1.9;         // moltiplicatore con Shift: si attraversa il negozio senza annoiarsi
export const ACCEL = 7.0;
export const FRICTION = 9.0;
export const RADIUS = 0.34;     // ingombro del corpo negli angoli
export const TURN = 0.0022;     // radianti per pixel di mouse

export const FOCUS = 3.4;       // distanza massima per leggere un terminale
export const FOCUS_DOT = 0.66;  // ampiezza del cono di puntamento
export const FOG_DENSITY = 0.032;

// La pianta si genera da questa radice: stesso numero, stesso negozio.
export const LAYOUT_SEED = 20261226;

// Il brano che parte da solo all'apertura del negozio. E' "Paper Tide", primo
// brano di Backwards: l'URL e' quello del catalogo, non composto a mano.
export const OPENING_TRACK = {
  url: 'https://tommasocroce.it/backwards-paper-tide/opus-96/PIRKLUH4-aI/01%20Tommaso%20Croce%20-%20Paper%20Tide.opus',
  label: 'Backwards / Paper Tide',
  loop: true,
  volume: 0.7,
};

// L'insegna del negozio: la usano la scena, la pagina e i pannelli.
export const SHOP = {
  name: 'DISCHI NOTTURNI',
  tagline: 'ascolto libero, tutta la notte',
};

// Palette di base: violetto quasi nero, neon magenta e ciano, tungsteno sul banco.
// Le stanze dietro il negozio hanno invece i colori della loro famiglia.
export const COLORS = {
  fog: 0x0a0910,
  floor: 0x1b1526,
  wall: 0x2b2336,
  ceiling: 0x120d19,
  metal: 0x3b3348,
  neon: 0xff4fa3,
  neonAlt: 0x53e8ff,
  lamp: 0xffc27a,
  screen: 0x9ff0ff,
  street: 0x0b0812,
};

// Tasti: coerenti con il resto del sito, senza inventare comandi.
export const KEYS = {
  forward: ['ArrowUp', 'w', 'W'],
  back: ['ArrowDown', 's', 'S'],
  left: ['ArrowLeft', 'a', 'A'],
  right: ['ArrowRight', 'd', 'D'],
  interact: ['e', 'E', 'Enter'],
  close: ['Escape', 'x', 'X'],
  mute: ['m', 'M'],
  run: ['Shift', 'ShiftLeft', 'ShiftRight'],
};
