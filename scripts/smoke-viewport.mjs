// La misura del disegno e il campo visivo, provati senza browser.
//
// Le due regole che contano: il framebuffer e' lo schermo diviso un intero (se
// no i pixel escono larghi uno o due a caso, che era il difetto vero sui
// portatili), e l'orizzontale non sfonda il tetto, altrimenti su un 32:9 si
// guarda dentro un occhio di pesce.
import { renderSize, fovFor, handStretch, BASE, FOV, H_FOV_MAX } from '../js/station/viewport.js';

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

function near(actual, expected, tolerance, message) {
  checks += 1;
  if (!(Math.abs(actual - expected) <= tolerance)) failures.push(`${message}: ${actual} invece di ${expected} (+-${tolerance})`);
}

// ------------------------------------------------------------- le due macchine
// Il MacBook Air 13" del 2015: 1440x900, non-retina. Era lo schermo col problema.
const mac = renderSize(1440, 900);
equal(mac.scale, 2, 'il Mac va a due volte');
equal(mac.w, 720, 'il Mac disegna 720 in largo');
equal(mac.h, 450, 'il Mac disegna 450 in alto');
equal(mac.w * mac.scale, 1440, 'la larghezza del Mac e esatta');
equal(mac.h * mac.scale, 900, 'l altezza del Mac e esatta');
near(mac.aspect, 1.6, 0.001, 'il Mac e 16:10');

// Il desktop col 35" ultrawide: 3440x1440, 21:9.
const wide = renderSize(3440, 1440);
equal(wide.scale, 3, 'il wide va a tre volte');
equal(wide.h, 480, 'il wide disegna 480 in alto, come il vecchio 4:3');
ok(Math.abs(wide.w * wide.scale - 3440) <= wide.scale, 'la larghezza del wide sta in un pixel');
equal(wide.h * wide.scale, 1440, 'l altezza del wide e esatta');
near(wide.aspect, 3440 / 1440, 0.01, 'il wide e 2,39:1, non 21:9 esatto');

// ------------------------------------------------------------- casi noti
const full = renderSize(1920, 1080);
equal(full.scale, 2, '1920x1080 va a due volte');
equal(full.w, 960, '1920x1080 disegna 960');
equal(full.h, 540, '1920x1080 disegna 540');
equal(full.w * full.scale, 1920, '1920x1080 e esatto in largo');

const uhd = renderSize(3840, 2160);
equal(uhd.scale, 5, '4K va a cinque volte');
equal(uhd.w, 768, '4K disegna 768');
equal(uhd.h, 432, '4K disegna 432');
equal(uhd.w * uhd.scale, 3840, '4K e esatto in largo');
equal(uhd.h * uhd.scale, 2160, '4K e esatto in alto');

const small = renderSize(1366, 768);
equal(small.scale, 2, 'un portatile da 1366 va a due volte');
equal(small.h, 384, 'un portatile da 1366 disegna 384');
equal(small.w * small.scale, 1366, 'la larghezza di 1366 e esatta');

// Un 4:3 resta un 4:3: la forma non si inventa niente.
const box = renderSize(1024, 768);
near(box.aspect, 4 / 3, 0.01, 'un 4:3 resta 4:3');

// ------------------------------------------------------- niente da misurare
equal(renderSize(0, 0), null, 'zero per zero non e una misura');
equal(renderSize(-100, 400), null, 'una misura negativa non e una misura');
equal(renderSize(Number.NaN, 400), null, 'NaN non e una misura');
equal(renderSize(1200, Infinity), null, 'Infinity non e una misura');

// I limiti si possono stringere: servono a chi vuole un disegno piu' grosso.
const capped = renderSize(3840, 2160, BASE.h, { maxScale: 3 });
equal(capped.scale, 3, 'il tetto sulla scala si rispetta');
const floored = renderSize(800, 600, BASE.h, { minScale: 2 });
equal(floored.scale, 2, 'il minimo sulla scala si rispetta');
equal(floored.w, 400, 'con la scala forzata a due, 800 disegna 400');
// Una finestra stretta e alta non deve scegliere la scala sull'altezza e poi
// sfondare la larghezza minima: scende di una scala e disegna quello che ha.
const narrow = renderSize(320, 748);
equal(narrow.scale, 1, 'un riquadro stretto scende a una volta');
equal(narrow.w, 320, 'e disegna la larghezza che ha');
ok(narrow.w * narrow.scale >= 320, 'e non sfonda lo schermo');
// Niente da disegnare: no.
equal(renderSize(100, 100), null, 'un disegno sotto i 320 px di larghezza non e una misura');

// ------------------------------------------------------------ la proprieta'
// Su qualunque schermo: il disegno riempie il vetro a meno di un blocco di
// pixel, e non scende sotto una misura disegnabile.
for (let w = 320; w <= 4200; w += 173) {
  for (let h = 240; h <= 2400; h += 127) {
    const size = renderSize(w, h);
    ok(size !== null, `manca la misura per ${w}x${h}`);
    if (!size) continue;
    ok(Math.abs(size.w * size.scale - w) <= size.scale, `larghezza fuori di un blocco a ${w}x${h}: ${size.w * size.scale}`);
    ok(Math.abs(size.h * size.scale - h) <= size.scale, `altezza fuori di un blocco a ${w}x${h}: ${size.h * size.scale}`);
    ok(size.w >= 320 && size.h >= 240, `misura troppo piccola a ${w}x${h}`);
    ok(size.scale >= 1 && size.scale <= 6, `scala fuori range a ${w}x${h}: ${size.scale}`);
  }
}

// --------------------------------------------------------- il campo visivo
near(fovFor(4 / 3), FOV, 0.01, 'un 4:3 tiene i settanta gradi di sempre');
near(fovFor(16 / 10), FOV, 0.01, 'un 16:10 e dentro il tetto');
near(fovFor(16 / 9), FOV, 0.01, 'un 16:9 e dentro il tetto');
near(fovFor(21 / 9), FOV, 0.01, 'un 21:9 e dentro il tetto');

// Il tetto: sopra, l'orizzontale resta fermo e il verticale scende.
const ultra = fovFor(32 / 9);
ok(ultra < FOV, 'un 32:9 deve abbassare il verticale');
const horizontal = (vertical, aspect) => (2 * Math.atan(Math.tan((vertical * Math.PI / 180) / 2) * aspect)) * 180 / Math.PI;
near(horizontal(ultra, 32 / 9), H_FOV_MAX, 0.01, 'un 32:9 tiene l orizzontale al tetto');
near(horizontal(FOV, 21 / 9), 117.1, 0.2, 'un 21:9 arriva a 117 gradi, e va bene');

equal(fovFor(0), FOV, 'un aspect impossibile non cambia il campo visivo');
equal(fovFor(Number.NaN), FOV, 'NaN non cambia il campo visivo');

// ------------------------------------------------------------- le mani
near(handStretch(4 / 3), 1, 0.0001, 'su 4:3 le mani stanno dove sono state posate');
ok(handStretch(16 / 9) > 1.3, 'su 16:9 le mani si allontanano');
ok(handStretch(21 / 9) > handStretch(16 / 9), 'piu lo schermo e largo, piu si allontanano');
equal(handStretch(0), 1, 'un aspect impossibile non sposta le mani');

// La proprieta' vera: un oggetto in mano resta alla stessa frazione di schermo,
// su qualunque forma, tetto compreso. E' il difetto che si vedrebbe a occhio:
// l'iPod che scivola verso il centro appena lo schermo si allarga.
const fraction = (x, z, fov, aspect) => (x / -z) / (Math.tan((fov * Math.PI / 180) / 2) * aspect);
[16 / 10, 16 / 9, 21 / 9, 32 / 9, 4 / 3].forEach((aspect) => {
  const before = fraction(0.155, -0.36, FOV, BASE.w / BASE.h);
  const after = fraction(0.155 * handStretch(aspect), -0.36, fovFor(aspect), aspect);
  near(after, before, 0.0005, `l iPod non resta al suo posto su ${aspect.toFixed(2)}:1`);
});

if (failures.length) {
  console.error(`smoke-viewport: ${checks - failures.length}/${checks} checks passed`);
  failures.slice(0, 12).forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-viewport: ${checks} checks passed`);
