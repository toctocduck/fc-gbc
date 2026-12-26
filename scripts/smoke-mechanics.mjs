// Le meccaniche nuove, provate senza browser: la torcia che si scarica, la
// sagoma che compare solo al buio, e l'ascolto. Qui c'e' la parte che si puo'
// sbagliare in silenzio (percentuali, soglie,cooldown) senza che nessuno se ne
// accorga guardando lo schermo.
import { readFile } from 'node:fs/promises';
import { createTorch, TORCH_DEFAULTS } from '../js/station/torch.js';
import { placePresence } from '../js/station/presence.js';
import { createListener } from '../js/station/listen.js';
import { KEYS, TORCH } from '../js/station/config.js';
import {
  ROOMS, roomRect, roomAt, pointFree, ZONES, zoneAt,
} from '../js/station/world.js';
import { createViewer, stepViewer, eyePosition } from '../js/station/sim.js';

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

// ------------------------------------------------------------------- torcia
equal(KEYS.torch.join(','), 'f,F', 'F accende la torcia');
equal(KEYS.listen.join(','), 'c,C', 'C fa ascoltare');
equal(TORCH.secondsOn, TORCH_DEFAULTS.secondsOn, 'config e modulo dicono la stessa durata');

const torch = createTorch();
near(torch.level(), 100, 0.001, 'la torcia parte carica');
equal(torch.isOn(), false, 'la torcia parte spenta');
equal(torch.brightness(), 0, 'spenta non fa luce');

equal(torch.toggle(), true, 'F la accende');
equal(torch.brightness(), 1, 'carica fa luce piena');

// Accesa: ottanta secondi e si spegne da sola.
let died = 0;
for (let i = 0; i < 900; i += 1) {
  const state = torch.update(0.1, { moving: true });
  if (state.justDied) died += 1;
}
near(torch.level(), 0, 0.001, 'dopo novanta secondi la batteria e vuota');
equal(torch.isOn(), false, 'a batteria vuota la luce si spegne');
equal(torch.isDead(), true, 'la torcia resta scarica');
equal(died, 1, 'la morte della batteria si annuncia una volta sola');
equal(torch.toggle(), false, 'da scarica non si riaccende');

// Spenta si ricarica: camminando piu' in fretta che da ferma.
const walked = createTorch({ capacity: 100 });
walked.setLevel(0);
for (let i = 0; i < 100; i += 1) walked.update(0.1, { moving: true });
near(walked.level(), 10, 0.01, 'dieci secondi a piedi danno dieci punti');

const stood = createTorch({ capacity: 100 });
stood.setLevel(0);
for (let i = 0; i < 100; i += 1) stood.update(0.1, { moving: false });
near(stood.level(), 3, 0.01, 'da fermo la ricarica e piu lenta');

// Un salto solo non deve bruciare la batteria: il passo e' limitato a un quarto
// di secondo, altrimenti tornando da una scheda in background si trova vuota.
const jump = createTorch();
jump.toggle();
jump.update(30, { moving: true });
near(jump.level(), 99.72, 0.05, 'un aggiornamento enorme non svuota la batteria');

const full = createTorch({ capacity: 100 });
for (let i = 0; i < 600; i += 1) full.update(0.1, { moving: true });
near(full.level(), 100, 0.001, 'la batteria non supera il massimo');

// Sotto la soglia la luce non e' piu' continua: pulsa, e in certi istanti manca.
const low = createTorch();
low.setLevel(TORCH_DEFAULTS.low - 6);
low.toggle();
const samples = [];
for (let i = 0; i < 120; i += 1) samples.push(low.update(0.02, { moving: true }).brightness);
const max = Math.max(...samples);
const min = Math.min(...samples);
ok(max <= 1, 'la luce bassa non supera la luce piena');
ok(max > 0, 'la luce bassa non e spenta del tutto');
ok(max - min > 0.1, 'la luce bassa sfarfalla');
ok(samples.some((value) => value < max * 0.5), 'la luce bassa ha dei vuoti');

// Spenta non consuma: trenta secondi fermi al massimo restano trenta secondi.
const idle = createTorch();
idle.update(30, { moving: false });
near(idle.level(), 100, 0.001, 'da spenta la carica non scende');

// ---------------------------------------------------------------- la sagoma
// Una stanza profonda abbastanza per la sagoma: da quando le sale sono piu'
// basse di un tempo, la prima stanza del percorso puo' essere larga dodici
// metri e profonda nove, e la sagoma a nove metri e mezzo non ci sta. Il test
// non deve dipendere da quale tema capita per primo.
const room = ROOMS.find((entry) => {
  if (entry.outdoor) return false;
  const box = roomRect(entry);
  return box.x1 - box.x0 >= 12.5;
}) || ROOMS[0];
const rect = roomRect(room);
const centre = { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2 };
// Si guarda lungo il lato lungo: le sale sono larghe sedici o venti metri e
// profonde nove e mezzo, e la sagoma compare a nove metri e mezzo davanti.
const FACING = Math.PI / 2;
const ahead = placePresence({ x: centre.x, z: centre.z, yaw: FACING }, room, rect);
ok(ahead.forward > 4, 'la sagoma sta davanti, non addosso');
ok(ahead.lateral <= 3.2, 'la sagoma resta nel cono');
ok(ahead.x >= rect.x0 && ahead.x <= rect.x1 && ahead.z >= rect.z0 && ahead.z <= rect.z1, 'la sagoma sta dentro la stanza');

// Girarsi non deve spostarla: il posto si sceglie quando compare e poi resta.
// Era il difetto segnalato: una silhouette sempre davanti a dove si guarda,
// che sembrava un'ombra proiettata addosso invece di una cosa ferma in stanza.
const stillThere = placePresence({ x: centre.x, z: centre.z, yaw: FACING + Math.PI }, room, rect, { anchor: ahead.anchor });
equal(stillThere.visible, true, 'girandosi la sagoma resta al suo posto');
near(stillThere.x, ahead.x, 0.001, 'girandosi la sagoma non si sposta in x');
near(stillThere.z, ahead.z, 0.001, 'girandosi la sagoma non si sposta in z');
equal(stillThere.kept, true, 'la sagoma tiene il posto scelto prima');
// E girandosi indietro e' ancora la', non una nuova.
const back = placePresence({ x: centre.x, z: centre.z, yaw: FACING }, room, rect, { anchor: stillThere.anchor });
near(back.x, ahead.x, 0.001, 'tornando a guardare la sagoma e la stessa');
// Avvicinandosi troppo si ritira, e il posto si sceglie di nuovo.
const tooClose = placePresence({ x: ahead.x - 1.2, z: ahead.z, yaw: FACING }, room, rect, { anchor: ahead.anchor });
equal(tooClose.visible, false, 'da vicino la sagoma si ritira');
equal(tooClose.anchor, null, 'ritirandosi la sagoma dimentica il posto');
// Dentro un mobile non ci sta: il posto si scarta e se ne sceglie un altro.
const blockedSpot = placePresence(
  { x: centre.x, z: centre.z, yaw: FACING },
  room,
  rect,
  { anchor: { x: ahead.x, z: ahead.z }, free: () => false },
);
equal(blockedSpot.visible, false, 'un posto occupato da un mobile non tiene');

// ------------------------------------------------------------- le palline
// Nella piscina di palline si cammina piano e la testa scende. Sono le due cose
// che fanno sentire la stanza: senza, attraversarla dura come attraversare una
// sala vuota e le palline restano un disegno sul pavimento.
if (ZONES.length) {
  const zone = ZONES[0];
  // Un punto dentro le palline dove ci si sta davvero: in mezzo c'e' lo scivolo.
  let middle = null;
  for (let x = zone.x0 + 0.8; x < zone.x1 - 0.8 && !middle; x += 0.4) {
    for (let z = zone.z0 + 0.8; z < zone.z1 - 0.8 && !middle; z += 0.4) {
      if (pointFree(x, z, 0.34)) middle = { x, z };
    }
  }
  while (middle && !pointFree(middle.x, middle.z + 1.2, 0.34)) middle.z += 0.4;
  ok(!!middle, 'nella piscina di palline non c e un punto libero');
  equal(zoneAt(middle.x, middle.z)?.room, zone.room, 'dentro la zona si e nella zona');
  const inside = createViewer({ x: middle.x, z: middle.z, yaw: 0 });
  // Il confronto e' con la partenza, che e' pavimento libero: un punto qualunque
  // fuori dalla zona puo' cadere dentro un arredo e fermare il passo comunque.
  const outside = createViewer();
  const slow = stepViewer(inside, { forward: 1 }, 0.05).speed;
  const fast = stepViewer(outside, { forward: 1 }, 0.05).speed;
  ok(slow > 0.1, `nelle palline non si cammina affatto (${slow.toFixed(2)})`);
  ok(slow < fast * 0.7, `nelle palline il passo non rallenta (${slow.toFixed(2)} contro ${fast.toFixed(2)})`);
  ok(slow < 0.9, `nelle palline si va troppo spediti (${slow.toFixed(2)})`);
  for (let i = 0; i < 40; i += 1) stepViewer(inside, { forward: 0 }, 0.033);
  ok(eyePosition(inside).y < 1.62 - 0.2, `nelle palline la testa non scende (${eyePosition(inside).y.toFixed(2)})`);
  ok(Math.abs(eyePosition(createViewer({ x: 0, z: 0 })).y - 1.62) < 0.06, 'fuori dalle palline la testa resta alta');
  equal(zoneAt(-5, -5), null, 'fuori da ogni zona non c e zona');
} else {
  ok(false, 'nessuna piscina di palline da provare');
}

const blind = placePresence({ x: centre.x, z: centre.z, yaw: FACING }, null, null);
equal(blind.visible, false, 'senza stanza non c e nessuna sagoma');

const tinyRect = { x0: 0, z0: 0, x1: 3.2, z1: 3.2 };
const tiny = placePresence({ x: 1.6, z: 1.6, yaw: 0 }, room, tinyRect);
ok(tiny.x >= 0 && tiny.x <= 3.2 && tiny.z >= 0 && tiny.z <= 3.2, 'in una stanza di una cella la sagoma resta dentro');
equal(tiny.visible, false, 'in una stanza di una cella la sagoma non compare');

// Tutte le stanze, otto direzioni: se e' visibile sta dentro il locale, e non
// dentro un mobile.
let visibleCount = 0;
let blocked = 0;
ROOMS.forEach((entry) => {
  const box = roomRect(entry);
  const middle = { x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2 };
  for (let step = 0; step < 8; step += 1) {
    const spot = placePresence(
      { x: middle.x, z: middle.z, yaw: (step * Math.PI) / 4 },
      entry,
      box,
      { free: (x, z) => pointFree(x, z, 0.3) },
    );
    if (!spot.visible) continue;
    visibleCount += 1;
    if (!(spot.x > box.x0 && spot.x < box.x1 && spot.z > box.z0 && spot.z < box.z1)) {
      blocked += 1;
    }
    if (!pointFree(spot.x, spot.z, 0.25)) blocked += 1;
  }
});
ok(visibleCount > 100, `la sagoma compare in quasi tutte le stanze (${visibleCount} casi)`);
equal(blocked, 0, 'la sagoma non finisce mai nei muri o dentro un arredo');

// ---------------------------------------------------------------- l'ascolto
const listener = createListener();
let ready = 0;
for (let i = 0; i < 200; i += 1) {
  const state = listener.update(0.02, true);
  if (state.ready) ready += 1;
  if (i === 10) near(state.duck, 0.18, 0.001, 'mentre si ascolta la musica scende');
}
equal(ready, 1, 'tenendo premuto si sente un rumore, una volta sola');
const after = listener.update(0.02, true);
equal(after.ready, false, 'restando premuto non si ripete');

// Rilascio e ripremo subito: il cooldown lo impedisce.
listener.update(0.02, false);
for (let i = 0; i < 100; i += 1) listener.update(0.02, true);
equal(listener.state().fired, 1, 'dentro il cooldown non scatta un secondo rumore');

// Passati i venti secondi, si puo' riascoltare.
for (let i = 0; i < 1100; i += 1) listener.update(0.02, false);
let second = 0;
for (let i = 0; i < 100; i += 1) {
  if (listener.update(0.02, true).ready) second += 1;
}
equal(second, 1, 'dopo il cooldown si puo riascoltare');
near(listener.update(0.02, false).duck, 1, 0.001, 'lasciando il tasto la musica torna');

// ------------------------------------------------------- i collegamenti veri
const config = await readFile('js/station/config.js', 'utf8');
ok(config.includes("torch: ['f', 'F']"), 'config.js dichiara il tasto della torcia');
ok(config.includes("listen: ['c', 'C']"), 'config.js dichiara il tasto dell ascolto');
ok(/export const TORCH/.test(config), 'config.js espone le costanti della torcia');

const scene = await readFile('js/station/scene.js', 'utf8');
ok(scene.includes('SpotLight'), 'la scena ha un fascio di luce, non solo l ambiente');
ok(scene.includes("from './presence.js'"), 'la scena usa la regola della sagoma');
ok(scene.includes('setTorch') || scene.includes('torch('), 'la scena espone la torcia');
ok(scene.includes('markVisited'), 'la scena sa quali stanze si sono gia viste');

const main = await readFile('js/station/main.js', 'utf8');
ok(main.includes('createTorch'), 'main.js crea la torcia');
ok(main.includes('createListener'), 'main.js crea l ascolto');
ok(main.includes('KEYS.torch'), 'main.js risponde al tasto della torcia');
ok(main.includes('markVisited'), 'main.js segna le stanze attraversate');

const hud = await readFile('js/station/hud.js', 'utf8');
ok(hud.includes('setTorch'), 'l hud mostra la batteria');
ok(hud.includes('setListen'), 'l hud mostra quando si ascolta');

const html = await readFile('index.html', 'utf8');
ok(html.includes('station-torch'), 'la pagina ha il posto per la batteria');
ok(html.includes('station-listen'), 'la pagina ha il posto per l ascolto');
ok(/torch/i.test(html), 'the page says there is a torch');

const seen = new Set();
ROOMS.forEach((entry) => seen.add(entry.id));
equal(seen.size, ROOMS.length, 'ogni stanza ha un nome suo');
ok(roomAt(centre.x, centre.z) === room, 'la stanza al centro del locale e quella giusta');

if (failures.length) {
  console.error(`smoke-mechanics: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-mechanics: ${checks} checks passed`);
