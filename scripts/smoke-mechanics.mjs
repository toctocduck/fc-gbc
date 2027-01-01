// Le meccaniche nuove, provate senza browser: la torcia che si scarica, la
// sagoma che compare solo al buio, e l'ascolto. Qui c'e' la parte che si puo'
// sbagliare in silenzio (percentuali, soglie,cooldown) senza che nessuno se ne
// accorga guardando lo schermo.
import { readFile } from 'node:fs/promises';
import { createTorch, TORCH_DEFAULTS } from '../js/station/torch.js';
import { placePresence } from '../js/station/presence.js';
import { createListener } from '../js/station/listen.js';
import { KEYS, TORCH, SIT, EYE } from '../js/station/config.js';
import {
  ROOMS, roomRect, roomAt, pointFree, ZONES, zoneAt,
  SLEEVE_PROPS, COLLECTION, SEATS, PROPS, PROP_SIZES, SPAWN, footprint,
} from '../js/station/world.js';
import { CELL } from '../js/station/config.js';
import {
  createViewer, stepViewer, eyePosition, focusSleeve, focusSlot, focusSeat, sit, standUp,
} from '../js/station/sim.js';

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

// ------------------------------------------------------------------ sedersi
// La poltrona piu' facile da provare: la prima seduta del primo salotto nero,
// che e' il posto per cui la meccanica esiste.
{
  const armchair = SEATS.find((seat) => seat.kind === 'armchair');
  ok(Boolean(armchair), 'nel mondo non c e nessuna poltrona');
  ok(SEATS.length > 100, `le sedute sono ${SEATS.length}: gli arredi non ci sono arrivati`);
  equal(new Set(SEATS.map((seat) => seat.kind)).has('bench'), true, 'le panche non si possono usare');

  // Ci si mette davanti alla poltrona, a un metro e mezzo, guardandola.
  const seat = armchair;
  const front = { x: seat.x + Math.sin(seat.yaw) * 1.5, z: seat.z + Math.cos(seat.yaw) * 1.5 };
  const viewer = createViewer({ x: front.x, z: front.z, yaw: seat.yaw });
  const focus = focusSeat(viewer);
  ok(focus && Math.abs(focus.x - seat.x) < 0.01 && Math.abs(focus.z - seat.z) < 0.01,
    'guardando la poltrona da davanti non la si trova');

  // Di spalle quella poltrona non si trova: il cono e' un cono, non un raggio.
  // Non si pretende che non si trovi *niente* — in un salotto ci sono piu'
  // poltrone, e girandosi se ne trova un'altra, che e' il comportamento giusto.
  const behind = createViewer({ x: front.x, z: front.z, yaw: seat.yaw + Math.PI });
  const away = focusSeat(behind);
  ok(!away || Math.hypot(away.x - seat.x, away.z - seat.z) > 0.01,
    'guardando dall altra parte si trova ancora la stessa poltrona');

  // Sedersi: il corpo va sulla seduta, gli occhi scendono, la testa si gira
  // verso il davanti della sedia.
  const before = eyePosition(viewer).y;
  near(before, EYE, 0.001, 'prima di sedersi gli occhi non sono all altezza di cammino');
  sit(viewer, focus);
  near(viewer.x, seat.x, 0.001, 'seduti non si e sulla seduta (x)');
  near(viewer.z, seat.z, 0.001, 'seduti non si e sulla seduta (z)');
  near(eyePosition(viewer).y, SIT.eye.armchair, 0.001, 'da seduti gli occhi non scendono');
  ok(eyePosition(viewer).y < before - 0.3, 'da seduti la testa non scende abbastanza');
  near(viewer.yaw, seat.yaw + Math.PI, 0.001, 'seduti non si guarda verso il davanti della sedia');

  // Da seduti il dondolio non c'e' e il corpo non cammina, nemmeno se qualcuno
  // chiama `stepViewer` con un intento pieno.
  const steady = eyePosition(viewer);
  equal(steady.y, eyePosition(viewer).y, 'da seduti la testa dondola');
  const startX = viewer.x;
  const stepped = stepViewer(viewer, { forward: 1, strafe: 1, speedMul: 3 }, 0.05);
  equal(stepped.moved, 0, 'da seduti ci si sposta');
  near(viewer.x, startX, 0.0001, 'da seduti il corpo scivola');

  // Alzarsi: si e' in piedi, su un punto libero, all altezza di cammino, e non
  // dentro la poltrona.
  standUp(viewer);
  equal(viewer.seat, null, 'alzandosi la seduta resta occupata');
  near(eyePosition(viewer).y, EYE - Math.max(0, viewer.sink), 0.06, 'in piedi gli occhi non tornano su');
  ok(pointFree(viewer.x, viewer.z), 'alzandosi si finisce dentro un mobile o un muro');
  ok(Math.hypot(viewer.x - seat.x, viewer.z - seat.z) > 0.5, 'alzandosi si resta seduti nello stesso punto');
  // E si puo' camminare di nuovo.
  stepViewer(viewer, { forward: 1 }, 0.05);
  ok(viewer.speed > 0, 'dopo essersi alzati non si cammina');

  // Alzarsi due volte non fa niente: la seconda chiamata non deve spostare il
  // giocatore all indietro.
  const afterX = viewer.x;
  equal(standUp(viewer), false, 'alzarsi da in piedi non deve riuscire');
  near(viewer.x, afterX, 0.0001, 'alzarsi da in piedi ha spostato il corpo');
}

// ------------------------------------------------- una seduta dietro un muro
// Il difetto visto negli screenshot: un corridoio vuoto con "ENTER: SIT DOWN"
// per una poltrona nella stanza accanto. Il raggio e' 3,2 m e un corridoio ha
// il muro a un metro e mezzo, quindi la seduta era nel cono e vicina: solo la
// linea di vista puo' dire di no.
//
// Il giro e' su tutte le sedute e su ventiquattro posizioni attorno a ognuna,
// non su un caso scelto a mano: quello che conta e' che *nessuna* posizione con
// un ostacolo in mezzo possa usare la seduta, e che le posizioni libere la
// usino ancora. La seconda meta' del controllo e' quella che tiene il filtro
// onesto: senza, un `return false` in fondo a `reachable` passerebbe il test.
{
  const STEPS = 24;
  const REACH = 2.2;
  let blocked = 0;
  let open = 0;
  SEATS.forEach((seat) => {
    for (let step = 0; step < STEPS; step += 1) {
      const angle = (step / STEPS) * Math.PI * 2;
      const ux = Math.cos(angle);
      const uz = Math.sin(angle);
      const px = seat.x + ux * REACH;
      const pz = seat.z + uz * REACH;
      if (!pointFree(px, pz, 0.12)) continue;
      // Si guarda la seduta: in avanti e' (-sin yaw, -cos yaw), quindi lo yaw
      // per puntare -u e' atan2(ux, uz). Sbagliarlo di 180 gradi renderebbe il
      // test inutile, perche' si guarderebbe dall'altra parte.
      const viewer = createViewer({ x: px, z: pz, yaw: Math.atan2(ux, uz) });
      // L'ostacolo in mezzo, campionato come fa `reachable`: ci si ferma
      // settanta centimetri prima del centro, che e' la seduta stessa ed e'
      // solida.
      let crossed = false;
      const stop = REACH - 0.7;
      for (let d = 0.15; d < stop; d += 0.12) {
        if (!pointFree(px - ux * d, pz - uz * d, 0.12)) { crossed = true; break; }
      }
      const found = focusSeat(viewer);
      const mine = Boolean(found) && Math.hypot(found.x - seat.x, found.z - seat.z) < 0.05;
      if (crossed) {
        blocked += 1;
        ok(!mine, `con un ostacolo in mezzo si usa ancora la seduta ${seat.kind}, a ${REACH} m`);
      } else if (mine) {
        open += 1;
      }
    }
  });
  ok(blocked >= 20, `solo ${blocked} posizioni con un ostacolo in mezzo: il test non prova niente`);
  ok(open >= 20, `solo ${open} sedute raggiungibili a ${REACH} m: il filtro dice di no a tutto`);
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

// ------------------------------------------------------- i corridoi, a piedi
// Un corridoio e' profondo una cella, 3,2 m: la griglia degli arredi parte da
// 2,6 m dal muro, quindi li' non capitava mai un mobile a terra e in cento
// stanze di corridoio c'erano solo cartelli. Adesso ce ne va uno, appoggiato al
// muro lungo, e la misura che lo ammette e' quella vera: che da un capo
// all'altro si passi ancora. Il test la rifa' da fuori, con il raggio del corpo
// e gli ingombri veri, perche' e' l'unico modo in cui questa cosa puo'
// rompersi — ed e' gia' successo due volte: quattordici corridoi chiusi, la
// validazione che pianta "uscita non raggiungibile" e tre ali del palazzo
// irraggiungibili.
const corridors = ROOMS.filter((room) => !room.outdoor
  && Math.min(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0) <= CELL + 0.01);
ok(corridors.length > 90, `corridoi: ${corridors.length}`);

// L'attraversabilita' qui si calcola a mano, con le misure degli ingombri e il
// raggio del corpo, senza chiedere niente a `pointFree`: il test deve poter dire
// di no al codice che sta provando. Per ogni fetta del corridoio si prendono gli
// arredi solidi che la attraversano, si allargano di 34 cm e si guarda che cosa
// resta libero. Una fetta senza niente di libero e' un tappo; due fette che non
// si toccano sono un tappo anche se qualcosa di libero c'e' sempre.
const RADIUS = 0.34;
let stuck = 0;
let furnished = 0;
let hugging = 0;
corridors.forEach((room) => {
  const { x0, x1, z0, z1 } = room.rect;
  const along = x1 - x0 >= z1 - z0;
  const from = along ? x0 : z0;
  const to = along ? x1 : z1;
  const wallA = (along ? z0 : x0) + RADIUS;
  const wallB = (along ? z1 : x1) - RADIUS;
  const solids = PROPS
    .filter((prop) => prop.room === room.id && PROP_SIZES[prop.kind] && PROP_SIZES[prop.kind].solid)
    .map((prop) => footprint(prop));
  let previous = null;
  let blockedAt = false;
  for (let t = from + 0.3; t <= to - 0.3; t += 0.25) {
    // Intervalli occupati su questa fetta.
    const used = solids
      .filter((box) => (along ? box.x0 - RADIUS <= t && box.x1 + RADIUS >= t : box.z0 - RADIUS <= t && box.z1 + RADIUS >= t))
      .map((box) => (along ? [box.z0 - RADIUS, box.z1 + RADIUS] : [box.x0 - RADIUS, box.x1 + RADIUS]))
      .sort((a, b) => a[0] - b[0]);
    const free = [];
    let cursor = wallA;
    used.forEach(([lo, hi]) => {
      if (lo > cursor) free.push([cursor, Math.min(lo, wallB)]);
      cursor = Math.max(cursor, hi);
    });
    if (cursor < wallB) free.push([cursor, wallB]);
    const open = free.filter(([lo, hi]) => hi - lo > 0.001);
    if (!open.length) { blockedAt = true; break; }
    previous = previous === null
      ? open
      : open.filter(([lo, hi]) => previous.some(([plo, phi]) => lo <= phi && hi >= plo));
    if (!previous.length) { blockedAt = true; break; }
  }
  if (blockedAt) stuck += 1;
  // Un mobile a terra in corridoio: appoggiato al muro, non in mezzo ai piedi.
  const mine = PROPS.filter((prop) => prop.room === room.id
    && PROP_SIZES[prop.kind].place === 'floor'
    && (room.theme.extra || []).includes(prop.kind));
  if (mine.length) furnished += 1;
  mine.forEach((prop) => {
    const box = footprint(prop);
    const gap = Math.min(box.z0 - z0, z1 - box.z1, box.x0 - x0, x1 - box.x1);
    if (gap > 0.35) hugging += 1;
  });
});
equal(stuck, 0, `corridoi con un tappo: ${stuck}`);
equal(hugging, 0, `mobili in mezzo al corridoio invece che al muro: ${hugging}`);
// Non tutti i corridoi devono avere un mobile a terra: quelli d'ospedale sono
// gia' pieni di letti addossati, e li' un pezzo in piu' chiuderebbe il passo.
ok(furnished > corridors.length * 0.35, `corridoi con un mobile a terra: ${furnished} su ${corridors.length}`);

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

// La regola era "quattro metri e mezzo davanti, altrimenti niente". Ma le sale
// sono dodici metri per otto e i corridoi sedici per tre: in un corridoio,
// guardando di traverso, quattro metri e mezzo davanti non esistono, e la
// sagoma non c'era mai. Misurato su ogni stanza, ogni metro e otto direzioni:
// compariva nel 42% dei casi, contro il 56% di adesso, e dove c'e' spazio
// davanti adesso compare nel 98% dei casi. Le direzioni mute che restano sono
// quelle in cui la parete e' a un metro e mezzo, dove una sagoma sarebbe
// addosso: quella e' la regola, non un difetto.
const midRect = { x0: 0, z0: 0, x1: 10.4, z1: 10.4 };
const mid = placePresence({ x: 5.2, z: 5.2, yaw: 0 }, room, midRect);
equal(mid.visible, true, 'in una stanza da dieci metri la sagoma compare anche se la parete e piu vicina di quattro e mezzo');
ok(mid.forward >= 3.7 - 0.001, `la sagoma non si avvicina sotto i 3,7 metri (${mid.forward.toFixed(2)})`);
ok(mid.forward < 4.5, `il minimo scende solo quanto serve (${mid.forward.toFixed(2)})`);

// Il corridoio: di traverso la parete e' a un metro e mezzo e non c'e' posto,
// lungo il corridoio c'e' spazio e la sagoma deve esserci. E' il verso in cui
// si cammina, quindi e' il caso che conta.
const corridorRect = { x0: 0, z0: 0, x1: 16, z1: 3.2 };
equal(placePresence({ x: 8, z: 1.6, yaw: Math.PI / 2 }, room, corridorRect).visible, true, 'lungo il corridoio la sagoma compare');
equal(placePresence({ x: 8, z: 1.6, yaw: 0 }, room, corridorRect).visible, false, 'di traverso in un corridoio la sagoma non compare: sarebbe addosso');

// Un mobile sul raggio. Prima la ricerca era una riga sola e bastava una cassa
// di un metro e mezzo per lasciare la stanza senza sagoma: e' successo davvero
// nel negozio, e l'unico modo di accorgersene e' stato il harness. Adesso si
// guarda anche di fianco, e il posto scelto deve essere libero davvero.
const wideRect = { x0: 0, z0: 0, x1: 20, z1: 20 };
const crateBand = (x) => Math.abs(x - 10) < 1;
const dodged = placePresence({ x: 10, z: 10, yaw: 0 }, room, wideRect, { free: (x) => !crateBand(x) });
equal(dodged.visible, true, 'un mobile davanti non spegne la sagoma: si guarda anche di fianco');
ok(dodged.lateral > 1, `la sagoma si scansa dal mobile (${dodged.lateral.toFixed(2)} m di lato)`);
ok(!crateBand(dodged.x), 'la sagoma non sta dentro il mobile');
equal(placePresence({ x: 10, z: 10, yaw: 0 }, room, wideRect, { free: () => false }).visible, false, 'se ogni posto e occupato la sagoma non compare');

// Ogni stanza ha almeno una direzione in cui la sagoma c'e': quella in cui si
// cammina, lungo il lato lungo. Una stanza muta in tutte le direzioni sarebbe
// una stanza senza il buio.
let mute = 0;
ROOMS.forEach((entry) => {
  if (entry.outdoor) return;
  const box = roomRect(entry);
  const wide = box.x1 - box.x0 >= box.z1 - box.z0;
  const spot = placePresence(
    { x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2, yaw: wide ? Math.PI / 2 : 0 },
    entry,
    box,
  );
  if (!spot.visible) mute += 1;
});
equal(mute, 0, `ogni stanza ha una direzione in cui la sagoma c'e (${mute} mute)`);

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
ok(visibleCount > 500, `la sagoma compare in quasi tutte le stanze (${visibleCount} casi su ${ROOMS.length * 8})`);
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

// ------------------------------------------------------------- la stanza che si sente
// Tenere premuto C deve dire dove si e', non solo che il tasto risponde. Quello
// che si puo' sbagliare in silenzio sono i numeri: un profilo che assorda, uno
// che non si sente, un tema del gioco che non cade in nessuna famiglia.
const { TONES, TONE_NAMES, AMBIENT, QUIET, toneFor, checkTone, SHORE_TONE } = await import('../js/station/roomtone.js');
const { THEMES } = await import('../js/station/themes.js');

equal(TONE_NAMES.length, 8, 'otto famiglie di stanze');
TONE_NAMES.forEach((name) => {
  const problems = checkTone(TONES[name]);
  equal(problems.join('; '), '', `il profilo ${name} sta nei limiti`);
});
ok(Object.values(TONES).every((tone) => tone.presence > AMBIENT * 1.1),
  'ascoltare deve alzare il ronzio sopra il riposo');
ok(QUIET < AMBIENT, 'la soglia di silenzio sta sotto il riposo');

// Le famiglie si distinguono: se due suonassero uguali, averle non serve.
const decays = new Set(Object.values(TONES).map((tone) => tone.decay.toFixed(2)));
equal(decays.size, TONE_NAMES.length, 'nessuna famiglia ha la stessa coda di un altra');
ok(TONES.vault.decay > TONES.hall.decay && TONES.hall.decay > TONES.narrow.decay,
  'la cattedrale dura piu di una sala, la sala piu di un corridoio');
ok(TONES.soft.decay < TONES.narrow.decay, 'le palline assorbono piu di un corridoio');
ok(TONES.open.decay < TONES.hall.decay, 'all aperto la coda e piu corta che in una sala');
ok(TONES.vault.toneHz < TONES.open.toneHz, 'la volta e piu scura dell aria aperta');

// Ogni tema del gioco deve cadere in una famiglia conosciuta.
THEMES.forEach((theme) => {
  const tone = toneFor({ theme, outdoor: false, corridor: false });
  ok(TONE_NAMES.includes(Object.keys(TONES).find((name) => TONES[name] === tone)),
    `il tema ${theme.id} non ha una famiglia`);
});
// Ogni stanza vera, idem: e' la garanzia che nessuna resti muta.
ROOMS.forEach((room) => {
  const tone = toneFor(room);
  ok(tone && Number.isFinite(tone.presence), `la stanza ${room.id} non ha una voce`);
});

// La regola, caso per caso.
const cathedral = ROOMS.find((room) => room.theme.id === 'cattedrale');
if (cathedral) equal(toneFor(cathedral), TONES.vault, 'una cattedrale suona come una volta');
const pool = ROOMS.find((room) => room.theme.basin);
if (pool) equal(toneFor(pool), TONES.water, 'una vasca suona come acqua');
const pit = ROOMS.find((room) => room.theme.ballPit);
if (pit) equal(toneFor(pit), TONES.soft, 'un parco giochi suona come palline');
const outdoor = ROOMS.find((room) => room.outdoor);
if (outdoor) equal(toneFor(outdoor), TONES.open, 'un cortile suona come l aperto');
// Le due sale coi tendaggi: la stessa pianta, due suoni opposti. La nera e' la
// piu' sorda del gioco, la bianca una delle piu' lunghe, e nessuna delle due
// suona come una sala.
const black = ROOMS.find((room) => room.theme.id === 'salottonero');
const white = ROOMS.find((room) => room.theme.id === 'salottobianco');
if (black && white) {
  equal(toneFor(black), TONES.velvet, 'il salotto nero suona di stoffa');
  equal(toneFor(white), TONES.stone, 'il salotto bianco suona di pietra');
  ok(TONES.velvet.decay < TONES.hall.decay, 'la stanza coi tendaggi coda piu corta di una sala');
  ok(TONES.stone.decay > TONES.hall.decay, 'il salotto bianco coda piu lunga di una sala');
  ok(TONES.velvet.toneHz < TONES.stone.toneHz, 'la stanza nera non e piu sorda della bianca');
  ok(TONES.velvet.highHz >= 80, 'il ronzio della stanza nera non e la corrente');
}
const corridor = ROOMS.find((room) => room.corridor);
if (corridor) equal(toneFor(corridor), TONES.narrow, 'un corridoio suona stretto');
const hall = ROOMS.find((room) => !room.corridor && !room.outdoor && !room.theme.basin
  && !room.theme.ballPit && !room.theme.curtain && room.theme.id !== 'cattedrale');
if (hall) equal(toneFor(hall), TONES.hall, 'una sala suona come una sala');
equal(toneFor(null), TONES.hall, 'senza stanza si sente la sala');
equal(SHORE_TONE, TONES.open, 'la riva suona come l aperto');

// ------------------------------------------------------------------- i passi
// Il piede e' l'unico strumento che dice su cosa si sta camminando. Qui si
// controllano i numeri: una superficie che assorda, una che non si sente, un
// pavimento del gioco senza passo, e due materiali che suonano uguali.
{
  const { STEPS, STEP_NAMES, STEP_SURFACES, stepFor, checkStep } = await import('../js/station/roomtone.js');
  equal(STEP_NAMES.length, 6, 'sei superfici sotto i piedi');
  STEP_NAMES.forEach((name) => {
    equal(checkStep(STEPS[name]).join('; '), '', `la superficie ${name} sta nei limiti`);
  });

  // Ogni pattern che il gioco usa deve avere un passo: un pavimento muto e' un
  // posto dove si cammina nel vuoto.
  const patterns = new Set(THEMES.map((theme) => theme.pattern));
  patterns.forEach((pattern) => {
    ok(Boolean(STEP_SURFACES[pattern]), `il pavimento ${pattern} non ha un passo`);
    ok(STEP_NAMES.includes(STEP_SURFACES[pattern]), `il pavimento ${pattern} punta a una superficie che non esiste`);
  });

  // E i materiali devono distinguersi, se no averne sei non serve.
  ok(STEPS.soft.toneHz < STEPS.hard.toneHz, 'la moquette non e piu sorda della pietra');
  ok(STEPS.soft.gain < STEPS.hard.gain, 'la moquette non e piu leggera della pietra');
  ok(STEPS.grit.grains > STEPS.hard.grains, 'la ghiaia non e fatta di grani');
  ok(STEPS.grit.toneHz > STEPS.hard.toneHz, 'la ghiaia non e piu aspra della pietra');
  ok(STEPS.grass.gain <= STEPS.soft.gain, 'l erba non e piu leggera della moquette');
  ok(STEPS.sand.grains > 1 && STEPS.sand.toneHz < STEPS.grass.toneHz, 'la sabbia non e sabbia');
  const decays = new Set(STEP_NAMES.map((name) => STEPS[name].decay.toFixed(2)));
  equal(decays.size, STEP_NAMES.length, 'due superfici durano uguale');
  // Il peso c'e' su tutti: senza, un passo e' un clic.
  STEP_NAMES.forEach((name) => {
    ok(STEPS[name].thump >= 40 && STEPS[name].thump <= 200, `${name}: il colpo del peso non c e`);
    ok(STEPS[name].spread > 0, `${name}: il passo non varia mai, si sente il loop`);
  });

  // La mappa dalle stanze vere.
  const wooden = ROOMS.find((room) => room.theme.pattern === 'wood');
  if (wooden) equal(stepFor(wooden), STEPS.wood, 'un pavimento di legno suona di legno');
  const gritty = ROOMS.find((room) => room.theme.pattern === 'gravel');
  if (gritty) equal(stepFor(gritty), STEPS.grit, 'la ghiaia suona di ghiaia');
  const carpeted = ROOMS.find((room) => room.theme.pattern === 'carpet');
  if (carpeted) equal(stepFor(carpeted), STEPS.soft, 'una moquette suona di moquette');
  const chevroned = ROOMS.find((room) => room.theme.pattern === 'chevron');
  if (chevroned) equal(stepFor(chevroned), STEPS.hard, 'lo zigzag e pietra');
  equal(stepFor(null), STEPS.hard, 'senza stanza si cammina su pietra');

  // E il collegamento con la camminata: i passi devono nascere dal dondolio,
  // cioe' dal corpo, e non da un timer separato che va fuori tempo.
  const audioSource = await readFile('js/station/audio.js', 'utf8');
  ok(/function step\(profile/.test(audioSource), 'audio.js non sa fare un passo');
  ok(audioSource.includes('STEPS'), 'audio.js non conosce le superfici');
  const walk = await readFile('js/station/main.js', 'utf8');
  ok(walk.includes('audio.step('), 'la camminata non chiama i passi');
  ok(/viewer\.bob \/ Math\.PI/.test(walk), 'i passi non sono legati al dondolio del passo');
  ok(walk.includes('!viewer.seat'), 'da seduti si sentono i passi');
}

// E il collegamento: la scena del suono deve avere una stanza da suonare.
const audioSource = await readFile('js/station/audio.js', 'utf8');
ok(audioSource.includes("from './roomtone.js'"), 'audio.js non conosce le stanze');
ok(audioSource.includes('function setRoom'), 'audio.js non sa cambiare stanza');
ok(audioSource.includes('createConvolver'), 'la coda della stanza non usa il convolutore');
ok(main.includes('setRoom'), 'main.js non dice all audio in che stanza si trova');
ok(main.includes('toneFor'), 'main.js non chiede il carattere della stanza');

// Senza WebAudio il modulo resta zitto ma non si rompe: il gioco deve partire
// anche dove AudioContext non c'e'.
const { createStationAudio } = await import('../js/station/audio.js');
const silentAudio = createStationAudio({ Audio: null });
equal(silentAudio.silent, true, 'senza WebAudio il suono tace');
equal(silentAudio.setRoom(TONES.vault), TONES.vault, 'la stanza si registra anche senza audio');
equal(silentAudio.tone(), TONES.vault, 'e si puo rileggere');
equal(silentAudio.listen(true), false, 'ascoltare senza audio non fa niente');
equal(silentAudio.event(), false, 'senza audio non c e nessun evento');

// ------------------------------------------------------ il mirino sulla carta
// Prendere un disco e' un gesto, non un passaggio: si guarda la busta e si preme
// INVIO. Perche' il gesto esista, il mirino deve cadere sulla busta giusta — e
// qui si sbaglia facilmente, perche' il muro dei dischi e' fatto di caselle una
// sopra l'altra: in pianta sono nello stesso punto, e senza l'altezza si prende
// sempre quella in alto.
{
  const sleeve = SLEEVE_PROPS[0];
  const eye = 1.62;
  // Davanti alla busta, guardandola: si prende.
  const facing = { x: sleeve.x, z: sleeve.z + 1.4, yaw: 0, pitch: 0, eyeY: eye, bob: 0, speed: 0 };
  const hit = focusSleeve(facing);
  ok(hit && hit.text === sleeve.text, 'la busta davanti non si prende');
  equal(hit && hit.index, sleeve.release, 'la busta non dice a che disco appartiene');
  // Di spalle, alla stessa distanza: niente.
  equal(focusSleeve({ ...facing, yaw: Math.PI }), null, 'la busta si prende anche di spalle');
  // Da sei metri: niente. Una busta non si prende da un'altra stanza.
  equal(focusSleeve({ ...facing, z: sleeve.z + 6 }), null, 'la busta si prende da lontano');
  // E in aria: guardare il soffitto non e' guardare la busta.
  equal(focusSleeve({ ...facing, pitch: 1.0 }), null, 'la busta si prende guardando il soffitto');

  // Il muro: tre file, e il mirino deve distinguerle. Si mira alla casella 31
  // (seconda fila) stando in piedi davanti alla undicesima (prima fila): il
  // risultato deve essere la 31, che e' quella che si sta guardando.
  const lower = COLLECTION.slots[31];
  const above = COLLECTION.slots[11];
  equal(above.x, lower.x, 'le due caselle di prova non sono una sopra l\'altra');
  const standing = { x: lower.x, z: lower.z + 1.8, yaw: 0, eyeY: eye };
  const aimed = Math.atan2(lower.y - eye, 1.8);
  equal(focusSlot({ ...standing, pitch: aimed })?.index, lower.index,
    'mirando una casella si prende quella sopra');
  const up = Math.atan2(above.y - eye, 1.8);
  equal(focusSlot({ ...standing, pitch: up })?.index, above.index,
    'la casella in alto non risponde');
  // Fuori portata: da cinque metri il muro non risponde. Non e' pignoleria, e' la
  // differenza fra guardare una casella e premere INVIO in mezzo al negozio
  // sperando che succeda qualcosa. (Spostarsi di lato non serve a provarlo: due
  // metri piu' in la' si e' davanti a un'altra casella, e quella risponde
  // giustamente.)
  equal(focusSlot({ ...standing, z: lower.z + 5, pitch: aimed }), null,
    'la casella risponde da cinque metri');

  // E il gesto e' agganciato: se `useWall` sparisse, INVIO tornerebbe a fare solo
  // le porte, e i dischi non si potrebbero piu' prendere.
  const main = await readFile('js/station/main.js', 'utf8');
  ok(main.includes('function useWall'), 'manca il gesto di INVIO sulle cose');
  ok(main.includes('!useWall()) useExit()'), 'INVIO non prova prima quello che si ha davanti');
  ok(!main.includes('found.add(room.release.index)'), 'il disco si prende ancora passando');
  ok(main.includes('function playRelease'), 'il disco trovato non si puo far suonare');
}

if (failures.length) {
  console.error(`smoke-mechanics: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-mechanics: ${checks} checks passed`);
