// Costanti del negozio. Unita': metri. La risoluzione interna non e' quella
// dello schermo: 640x480, il doppio dei 320x240 di prima, ingranditi con i
// pixel quadrati. Il disegno resta grosso e i pixel restano quadrati, ma i
// dettagli che ci stanno dentro sono il doppio.
import { TORCH_DEFAULTS } from './torch.js';

export const RES = { w: 640, h: 480 };

export const CELL = 3.2;        // lato di una cella della griglia

// La griglia non e' piu' quadrata: la stazione e' larga tre bracci e alta
// quanto il piu' lungo di loro. Le due misure le calcola la pianta, e chi le
// usa le prende da world.js (GRID_W, GRID_H).
export const WALL_H = 7.6;      // altezza massima dei locali, i soffitti variano
// La porta e' una cella aperta larga 3.2 m: senza spalle e architrave sembra un
// muro mancante. Le spalle restringono il passaggio e si collisionano.
export const DOOR_WIDTH = 1.7;
export const EYE = 1.62;        // altezza degli occhi

// Sedersi. E' l'unico verbo contemplativo del gioco, quindi i numeri contano
// meno del gesto: gli occhi scendono, il dondolio del passo sparisce, e il primo
// passo in avanti ti rimette in piedi. Non c'e' un tasto nuovo — e' INVIO, come
// per le porte e per le buste, perche' un gioco che insegna un tasto per ogni
// cosa e' un gioco che si gioca leggendo.
export const SIT = {
  // Raggio e cono piu' larghi di quelli della busta (2,4 m e 30 gradi): una
  // poltrona e' un oggetto grosso e basso, e se per prenderla bisogna puntarla
  // come un francobollo non ci si siede mai.
  reach: 3.2,
  dot: 0.45,
  // Altezza degli occhi da seduti, per tipo di seduta: e' l'unica differenza fra
  // una poltrona e una sdraio, ed e' quella che fa sentire il corpo.
  eye: { armchair: 1.16, bench: 1.02, deckchair: 0.9, chairWall: 1.0 },
};

export const WALK = 1.7;        // metri al secondo: passo lento di proposito
export const RUN = 1.9;         // moltiplicatore con Shift: si attraversa il negozio senza annoiarsi
export const ACCEL = 7.0;
export const FRICTION = 9.0;
export const RADIUS = 0.34;     // ingombro del corpo negli angoli
export const TURN = 0.0022;     // radianti per pixel di mouse

export const EXIT_REACH = 3.0;  // distanza massima per usare la porta in fondo
export const EXIT_DOT = 0.55;   // ampiezza del cono: la porta si guarda
// La curva che alza l'albedo dei colori dei temi.
//
// Le stanze non erano buie per la luce: erano buie perche' i colori dei temi sono
// albedo bassissimo — un muro 0x2b2336 riflette il tre per cento di quello che
// riceve, e la luce, per quanta se ne metta, si moltiplica per quel tre per
// cento. Con l'ambiente a 0.55 le pareti lontane dalle lampade restituivano nero.
//
// La prima idea era un guadagno piatto (×2.5) e sbagliava: misurato tema per
// tema, nove dei ventitre hanno gia' pareti chiare — gate, mall, supermarket,
// aeroporto, piscina, ospedale, la loggia bianca — e un ×2.5 le saturava a bianco
// puro, cioe' cancella la tinta e il tema. Il guadagno serve alle stanze scure,
// non a tutte.
//
// Quindi non un fattore ma una curva, applicata ai canali in lineare e strettamente
// sotto uno: `c^0.667`. Il muro piu' scuro passa dal 3% al 24% (si vede), la
// loggia bianca dal 97% al 99% (non cambia), e la gerarchia — la stanza piu'
// scura resta la piu' scura — e' monotona per costruzione.
export const ALBEDO_CURVE = 1 / 1.8;

export const AMBIENT = { color: 0x6a5680, intensity: 2.2 };

export const FOG_DENSITY = 0.032;

// La pianta si genera da questa radice: stesso numero, stesso negozio.
export const LAYOUT_SEED = 20261226;

// L'insegna del negozio: la usano la scena, la pagina e i pannelli.
export const SHOP = {
  name: 'NIGHT RECORDS',
  tagline: 'free listening, all night long',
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
  dimVisited: 0.6, // quanto resta accesa una stanza gia attraversata
};

// La fisica degli oggetti che si spostano. Non e' la collisione del giocatore:
// quella resta la griglia di pointFree(), che e' esatta, costa niente ed e'
// quella che il bot attraversa a piedi in prova. Qui dentro ci sta solo la roba
// leggera che si spinge, rotola e si ferma.
export const PHYSICS = {
  // Piu' della terra (9,81): un barattolo che cade deve posarsi, non planare.
  // A -18 una cassa arriva a terra in mezzo secondo e non sembra di essere
  // sulla luna, che e' l'unico difetto che la gravita' vera dava a questa scala.
  gravity: -18,
  step: 1 / 60,
  substeps: 3,
  // Il giocatore non e' un corpo rigido dentro la fisica, e non per pigrizia:
  // la sua collisione e' la griglia di pointFree(), e un oggetto spostabile non
  // la blocca -- se la bloccasse, al primo metro di spostamento la collisione
  // mentirebbe. Ma un motore fisico, se gli metti davanti un corpo che avanza
  // dentro una cassa, la espelle: nove metri al secondo, misurati. Quindi la
  // spinta del corpo si calcola qui, con un cerchio ai piedi che da' un impulso
  // limitato alla velocita' di camminata. La fisica fa la parte sua (cadere,
  // ribaltarsi, sbattere contro un muro); l'incontro fra corpo e oggetto lo
  // decidiamo noi, che e' l'unico punto in cui i due sistemi si toccano.
  touch: 0.45,       // raggio del cerchio che spinge, in metri
  walkPush: 2.2,     // la velocita' massima che il corpo puo' dare a un oggetto
                     // (1,7 e' il passo: un po' di piu', cosi' l'oggetto si leva
                     // di torno invece di farsi attraversare)
  pushGain: 14,      // quanto conta la compenetrazione: piu' alto, piu' pronto
  reach: 2.4,        // quanto lontano arriva una spinta volontaria, in metri
  aim: 0.55,         // il coseno del cono: si spinge quello che si guarda
  // Una spinta e' una velocita' piu' un tetto di quantita' di moto: il cartello
  // da due chili parte a 2,8 m/s, il carrello da venti a 1,4. Vedi physics.js.
  shoveSpeed: 2.8,
  shoveMomentum: 34,
  linearDamping: 0.04,   // quasi niente: la frenata e' l'attrito, che e' costante
  angularDamping: 0.8,
  friction: 0.34,
  restitution: 0.06, // niente rimbalzi: gli oggetti di questa stazione sono morti
  sleepSpeed: 0.16,  // sotto questa velocita' un corpo si sta fermando
  sleepTime: 0.45,   // e dopo mezzo secondo dorme, e non costa piu' niente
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
  // Il volume: la musica si abbassa senza spegnerla, e il livello resta per la
  // visita dopo. Il muto e' un'altra cosa e resta su M.
  volumeUp: ['+', '='],
  volumeDown: ['-', '_'],
  run: ['Shift', 'ShiftLeft', 'ShiftRight'],
  torch: ['f', 'F'],
  listen: ['c', 'C'],
  // Spingere: si guarda l'oggetto e si preme K. La K sta dove sta il dito, e non
  // ruba niente a nessun altro comando (E salva, F e' la torcia, C ascolta).
  shove: ['k', 'K'],
  help: ['h', 'H'],
};
