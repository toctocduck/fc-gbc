// La scala del riquadro, provata senza browser.
//
// Sembra una divisione, ma e' la divisione che decide se il gioco sembra una
// griglia regolare o un mosaico con le colonne di larghezza diversa. Le due
// regole che contano: sopra il 2x la scala e' un intero, e in nessun caso il
// riquadro esce dallo spazio che ha.
import { scaleFor, frameSize, BASE } from '../js/station/viewport.js';

const failures = [];
let checks = 0;

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

function equal(actual, expected, message) {
  checks += 1;
  if (actual !== expected) failures.push(`${message}: ${JSON.stringify(actual)} invece di ${JSON.stringify(expected)}`);
}

// Il framebuffer e' la misura di partenza.
equal(BASE.w, 640, 'il framebuffer e largo 640');
equal(BASE.h, 480, 'il framebuffer e alto 480');

// ------------------------------------------------------------ scale esatte
const twice = frameSize(1280, 960);
equal(twice.width, 1280, 'a due volte la larghezza e il doppio del framebuffer');
equal(twice.height, 960, 'a due volte l altezza e il doppio del framebuffer');
equal(twice.scale, 2, 'due volte e una scala intera');
ok(twice.integer, 'due volte e dichiarata intera');

const thrice = frameSize(1920, 1440);
equal(thrice.scale, 3, 'tre volte esatte');
equal(thrice.width, 1920, 'tre volte: 1920 di larghezza');
equal(thrice.height, 1440, 'tre volte: 1440 di altezza');

// ------------------------------------------------ il caso che conta davvero
// Uno schermo che ci sta 2,4 volte non deve usare 2,4: e' esattamente il
// fattore che fa due colonne da 2 pixel e una da 3.
const wide = frameSize(1536, 1152);
equal(wide.scale, 2, 'due volte e mezzo si scende a due');
equal(wide.width, 1280, 'la larghezza resta un multiplo esatto');
equal(wide.height, 960, 'l altezza resta un multiplo esatto');
equal(wide.width % BASE.w, 0, 'la larghezza e un multiplo del framebuffer');
equal(wide.height % BASE.h, 0, 'l altezza e un multiplo del framebuffer');

const tall = frameSize(4000, 2900);
equal(tall.scale, 6, 'quattromila per duemilanovecento: sei volte');
equal(tall.height, 2880, 'sei volte: 2880, e non 2900');
ok(tall.height <= 2900, 'il riquadro non supera l altezza disponibile');

// ------------------------------------------------------- sotto il 2x
// A 1x il gioco sarebbe un francobollo: li' si prende la misura che ci sta.
const small = scaleFor(1000, 700);
ok(!(small >= 2), 'sotto il 2x la scala non e intera');
const smallFrame = frameSize(1000, 700);
ok(smallFrame && !smallFrame.integer, 'sotto il 2x il riquadro non e dichiarato intero');
ok(smallFrame.width <= 1000 && smallFrame.height <= 700, 'sotto il 2x il riquadro sta nello spazio');

const half = frameSize(320, 240);
equal(half.width, 320, 'a meta si prende meta');
equal(half.scale, 0.5, 'a meta la scala e 0,5');

// ------------------------------------------------------ niente da misurare
// Senza una misura il chiamante deve poter lasciar fare al CSS: null, non zero.
equal(frameSize(0, 0), null, 'zero per zero non e una misura');
equal(frameSize(-100, 400), null, 'una misura negativa non e una misura');
equal(frameSize(Number.NaN, 400), null, 'NaN non e una misura');
equal(frameSize(1200, Infinity), null, 'Infinity non e una misura');
equal(scaleFor(0, 0), 0, 'una scala senza spazio e zero');
// Uno spazio piu' piccolo del gioco non e' un errore: e' una scala frazionaria,
// che il chiamante non applica. Quello che non deve succedere e' che venga
// dichiarata intera.
const tiny = frameSize(10, 10);
ok(tiny !== null && !tiny.integer, 'uno spazio piu piccolo del gioco non e una scala intera');
ok(tiny.width <= 10 && tiny.height <= 10, 'uno spazio piu piccolo del gioco resta dentro');

// ------------------------------------------------------------ la proprieta'
// Su qualunque misura: il riquadro non esce, e sopra il 2x e sempre un multiplo
// esatto del framebuffer.
for (let w = 300; w <= 4200; w += 137) {
  for (let h = 300; h <= 3000; h += 149) {
    const size = frameSize(w, h);
    ok(size !== null, `manca la misura per ${w}x${h}`);
    if (!size) continue;
    ok(size.width <= w && size.height <= h, `il riquadro esce da ${w}x${h}`);
    if (size.scale >= 2) {
      ok(size.width % BASE.w === 0, `larghezza non intera a ${w}x${h}: ${size.width}`);
      ok(size.height % BASE.h === 0, `altezza non intera a ${w}x${h}: ${size.height}`);
    }
  }
}

if (failures.length) {
  console.error(`smoke-viewport: ${checks - failures.length}/${checks} checks passed`);
  failures.slice(0, 12).forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-viewport: ${checks} checks passed`);
