// Costanti del negozio. Unita': metri. La risoluzione interna e' quella di una
// console a 32 bit, non quella dello schermo: 320x240 ingranditi con i pixel
// quadrati, cosi' il gioco ha lo stesso peso visivo su ogni monitor.
import { TORCH_DEFAULTS } from './torch.js';

export const RES = { w: 320, h: 240 };
export const ASPECT = RES.w / RES.h;

export const CELL = 3.2;        // lato di una cella della griglia

// Il lato della griglia viene dal piano del percorso, non dal catalogo: la
// pianta ha una lunghezza fissa, la discografia sta nell'iPod. Con le ali di
// adesso bastano 33 celle (105 metri per lato).
import { gridFor } from './plan.js';

export const GRID = gridFor();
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

export const EXIT_REACH = 3.0;  // distanza massima per usare la porta in fondo
export const EXIT_DOT = 0.55;   // ampiezza del cono: la porta si guarda
export const FOG_DENSITY = 0.032;

// La pianta si genera da questa radice: stesso numero, stesso negozio.
export const LAYOUT_SEED = 20261226;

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

// Tasti: coerenti con il resto del sito, senza inventare comandi. Sull'iPod che
// si tiene in mano: E salva o toglie il brano che sta suonando, N e P cambiano
// brano, L apre la lista. Invio, davanti alla porta in fondo, scarica la m3u.
// La torcia e la sagoma: la batteria e' la regola che rende il buio una scelta,
// non un incidente. Il fascio e' un cono stretto, il resto della stanza resta
// quello che era: la luce illumina davanti, non accende la stanza.
export const TORCH = {
  ...TORCH_DEFAULTS,
  beam: 26,        // metri di getto
  halfAngle: 0.34, // ampiezza del cono in radianti
  intensity: 2.8,  // a batteria piena
  dimVisited: 0.84, // quanto resta accesa una stanza gia attraversata
};

export const KEYS = {
  forward: ['ArrowUp', 'w', 'W'],
  back: ['ArrowDown', 's', 'S'],
  left: ['ArrowLeft', 'a', 'A'],
  right: ['ArrowRight', 'd', 'D'],
  pause: [' ', 'Spacebar'],
  save: ['e', 'E'],
  next: ['n', 'N'],
  prev: ['p', 'P'],
  list: ['l', 'L'],
  export: ['Enter'],
  close: ['Escape', 'x', 'X'],
  mute: ['m', 'M'],
  run: ['Shift', 'ShiftLeft', 'ShiftRight'],
  torch: ['f', 'F'],
  listen: ['c', 'C'],
  help: ['h', 'H'],
};
