// Costanti della stazione. Unita': metri. La risoluzione interna e' quella di
// una console a 32 bit, non quella dello schermo: 320x240 ingranditi con i
// pixel quadrati, cosi' il gioco ha lo stesso peso visivo su ogni monitor.
export const RES = { w: 320, h: 240 };
export const ASPECT = RES.w / RES.h;

export const CELL = 3.2;        // lato di una cella della griglia
export const GRID = 13;         // 13 x 13 celle, circa 41 metri per lato
export const WALL_H = 3.0;      // altezza dei locali
export const EYE = 1.62;        // altezza degli occhi

export const WALK = 1.7;        // metri al secondo: lenti di proposito
export const ACCEL = 7.0;
export const FRICTION = 9.0;
export const RADIUS = 0.34;     // ingombro del corpo negli angoli
export const TURN = 0.0022;     // radianti per pixel di mouse

export const FOCUS = 3.4;       // distanza massima per leggere un terminale
export const FOCUS_DOT = 0.66;  // ampiezza del cono di puntamento
export const FOG_DENSITY = 0.075;

export const COLORS = {
  fog: 0x0a1a1d,
  concrete: 0x6f7a76,
  ceiling: 0x2b3a3a,
  metal: 0x4a5a58,
  lamp: 0xffd7a0,
  screen: 0x8ff0c0,
  water: 0x0e2c34,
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
};
