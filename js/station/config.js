// Costanti del negozio. Unita': metri. La risoluzione interna e' quella di una
// console a 32 bit, non quella dello schermo: 320x240 ingranditi con i pixel
// quadrati, cosi' il gioco ha lo stesso peso visivo su ogni monitor.
export const RES = { w: 320, h: 240 };
export const ASPECT = RES.w / RES.h;

export const CELL = 3.2;        // lato di una cella della griglia
export const GRID = 13;         // 13 x 13 celle, circa 41 metri per lato
export const WALL_H = 3.0;      // altezza dei locali
export const EYE = 1.62;        // altezza degli occhi

export const WALK = 1.7;        // metri al secondo: passo lento di proposito
export const RUN = 1.9;         // moltiplicatore con Shift: si attraversa il negozio senza annoiarsi
export const ACCEL = 7.0;
export const FRICTION = 9.0;
export const RADIUS = 0.34;     // ingombro del corpo negli angoli
export const TURN = 0.0022;     // radianti per pixel di mouse

export const FOCUS = 3.4;       // distanza massima per leggere un terminale
export const FOCUS_DOT = 0.66;  // ampiezza del cono di puntamento
export const FOG_DENSITY = 0.058;

// L'insegna del negozio: la usano la scena, la pagina e i pannelli.
export const SHOP = {
  name: 'DISCHI NOTTURNI',
  tagline: 'ascolto libero, tutta la notte',
};

// Palette: violetto quasi nero, neon magenta e ciano, tungsteno caldo sul banco.
export const COLORS = {
  fog: 0x140c1c,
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
