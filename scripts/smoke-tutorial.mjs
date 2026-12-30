// Il tutorial: sei inquadrature dentro il mondo.
//
// Perche' un test e non solo un'occhiata. Le inquadrature sono punti in metri
// scelti a mano, e un punto in metri o e' dentro la stanza che guarda o e' dentro
// un muro: nel primo caso si vede il posto, nel secondo si vede il nero. E la
// pagina d'avvio, che non deve piu' essere un papiro, e' una pagina HTML: si
// misura.
import { readFile } from 'node:fs/promises';
import {
  ROOMS, PROPS, COLLECTION, SPAWN, isOpenCell, pointFree,
} from '../js/station/world.js';
import { CELL } from '../js/station/config.js';
import { TUTORIAL, createTutorial } from '../js/station/tutorial.js';

let checks = 0;
const failures = [];
function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}
function same(got, want, message) {
  ok(got === want, `${message}: atteso ${want}, ottenuto ${got}`);
}

const roomAtPoint = (x, z) => ROOMS.find((room) => x > room.rect.x0 && x < room.rect.x1
  && z > room.rect.z0 && z < room.rect.z1);

// ------------------------------------------------------------------ i passi
ok(TUTORIAL.length >= 5, `passi del tutorial: ${TUTORIAL.length}`);
ok(TUTORIAL.length <= 8, `passi del tutorial: ${TUTORIAL.length}, sono un filmato non un manuale`);
same(new Set(TUTORIAL.map((step) => step.id)).size, TUTORIAL.length, 'due passi con lo stesso id');

TUTORIAL.forEach((step, index) => {
  ok(Boolean(step.kicker), `passo ${index} senza occhiello`);
  ok(Boolean(step.title), `passo ${index} senza titolo`);
  ok(Boolean(step.body), `passo ${index} senza testo`);
  // Il testo e' in inglese, come tutto quello che si legge nel mondo, e sta in
  // due frasi: e' una didascalia, non un paragrafo.
  const sentences = (String(step.body).match(/[.!?](\s|$)/g) || []).length;
  ok(sentences >= 1 && sentences <= 2, `passo ${index}: ${sentences} frasi`);
  ok(String(step.body).length <= 180, `passo ${index}: ${String(step.body).length} caratteri`);
  ok(/^[\x20-\x7e]+$/.test(String(step.body)), `passo ${index}: caratteri fuori ASCII (virgolette tipografiche?)`);
  // L'occhiello e il titolo sono corti: una riga sola.
  ok(String(step.kicker).length <= 24, `passo ${index}: occhiello lungo ${step.kicker.length}`);
  ok(String(step.title).length <= 32, `passo ${index}: titolo lungo ${step.title.length}`);
});

// ------------------------------------------------------- le inquadrature
const shots = TUTORIAL.filter((step) => step.shot);
ok(shots.length >= 4, `inquadrature: ${shots.length}`);
shots.forEach((step) => {
  const { eye, look, fov } = step.shot;
  const where = `passo ${step.id}`;
  ok(Number.isFinite(eye.x) && Number.isFinite(eye.y) && Number.isFinite(eye.z), `${where}: camera senza coordinate`);
  ok(Number.isFinite(look.x) && Number.isFinite(look.y) && Number.isFinite(look.z), `${where}: bersaglio senza coordinate`);
  ok(fov >= 45 && fov <= 70, `${where}: campo visivo ${fov} gradi`);
  // La camera sta in una cella aperta del mondo: dentro un muro si vedrebbe il
  // nero, e nessuno saprebbe perche'.
  const cell = { x: Math.floor(eye.x / CELL), y: Math.floor(eye.z / CELL) };
  ok(isOpenCell(cell.x, cell.y), `${where}: la camera e' dentro un muro`);
  // E a un'altezza da persona: non sottoterra e non sul soffitto.
  const room = roomAtPoint(eye.x, eye.z);
  ok(room, `${where}: la camera non e' in nessuna stanza`);
  if (room) {
    ok(eye.y > 1.0 && eye.y < Math.min(1.9, room.height - 0.2), `${where}: camera a ${eye.y} m`);
    const target = roomAtPoint(look.x, look.z);
    ok(target && target.id === room.id, `${where}: guarda in ${target ? target.id : 'nessuna stanza'} da ${room.id}`);
  }
  // Almeno un metro e mezzo dal bersaglio: da piu' vicino si guarda una parete,
  // non un oggetto.
  const away = Math.hypot(look.x - eye.x, look.y - eye.y, look.z - eye.z);
  ok(away > 1.5 && away < 24, `${where}: ${away.toFixed(2)} m dal bersaglio`);
  // Lo spazio davanti alla camera e' libero abbastanza per starci: se c'e' un
  // mobile addosso all'obiettivo la prima inquadratura e' un muro di legno.
  ok(pointFree(eye.x, eye.z, 0.28), `${where}: la camera e' dentro un arredo`);
});

// La prima inquadratura e' la parete dei dischi: e' l'unica cosa che dice in un
// colpo d'occhio di che cosa e' fatto questo posto.
const first = TUTORIAL[0];
ok(first && first.shot, 'il primo passo non e\' un\'inquadratura');
if (first && first.shot) {
  const centreX = (COLLECTION.x0 + COLLECTION.x1) / 2;
  const centreY = (COLLECTION.y0 + COLLECTION.y1) / 2;
  const away = Math.hypot(first.shot.look.x - centreX, first.shot.look.y - centreY);
  // Inquadratura larga: la parete e' larga 5,8 m e il neon sta a destra, quindi
  // il bersaglio e' spostato di un metro buono. Conta che guardi *quella* parete.
  ok(away < 1.8, `il primo passo non guarda la parete dei dischi (${away.toFixed(2)} m dal centro)`);
  ok(first.shot.eye.z > COLLECTION.z + 1.5, 'la camera e\' dentro la parete dei dischi');
  ok(COLLECTION.slots.length > 40, `caselle sul muro: ${COLLECTION.slots.length}`);
}

// L'ultimo passo non e' un'inquadratura: e' la restituzione della camera, e
// succede una volta sola, alla fine.
const blind = TUTORIAL.map((step, index) => ({ step, index })).filter(({ step }) => !step.shot);
same(blind.length, 1, 'passi senza inquadratura');
if (blind.length) same(blind[0].index, TUTORIAL.length - 1, 'il passo senza inquadratura non e\' l\'ultimo');
// Un passo che parla di una cosa che nel mondo non c'e' e' un errore silenzioso:
// il tutorial mostrerebbe il nulla con una didascalia sopra.
const crate = PROPS.find((prop) => prop.kind === 'crateOpen');
ok(crate, 'la cassa del negozio non esiste');
const sleeve = PROPS.find((prop) => prop.kind === 'sleeve');
ok(sleeve, 'nessuna busta appesa nel mondo');
ok(SPAWN && Number.isFinite(SPAWN.x), 'lo spawn non ha coordinate');

// --------------------------------------------------------- la macchina a stati
{
  const tour = createTutorial();
  same(tour.active, false, 'il tutorial parte gia\' attivo');
  same(tour.step(), null, 'c\'e\' un passo prima di cominciare');
  const firstStep = tour.start();
  same(tour.active, true, 'start non attiva');
  same(firstStep.id, TUTORIAL[0].id, 'il primo passo');
  same(tour.index, 0, 'indice dopo start');
  let seen = 1;
  while (tour.active) {
    const before = tour.index;
    const next = tour.next();
    ok(tour.index === before + 1, 'next non avanza di uno');
    if (tour.active) {
      ok(next && next.id, `passo ${tour.index} senza id`);
      seen += 1;
    } else {
      same(next, null, 'next oltre la fine');
    }
    if (seen > TUTORIAL.length + 2) break;
  }
  same(seen, TUTORIAL.length, 'passi attraversati');
  same(tour.active, false, 'dopo l\'ultimo passo il tutorial resta attivo');
  same(tour.index, TUTORIAL.length, 'indice alla fine');
  // Fermarlo a meta' e' il tasto Esc: dopo, `active` e' falso e nessun passo
  // resta da mostrare.
  const stopped = createTutorial();
  stopped.start();
  stopped.next();
  stopped.stop();
  same(stopped.active, false, 'stop non ferma');
  same(stopped.step(), null, 'stop lascia un passo');
  // Un tutorial senza passi non deve rompere niente: e' il caso di un mondo che
  // non ha ne' buste ne' passerelle.
  const empty = createTutorial([]);
  same(empty.start(), null, 'start senza passi');
  same(empty.active, false, 'un tutorial vuoto resta attivo');
  same(empty.count, 0, 'conteggio senza passi');
}

// ------------------------------------------------------- la pagina e il codice
const html = await readFile('index.html', 'utf8');
const hud = await readFile('js/station/hud.js', 'utf8');
const main = await readFile('js/station/main.js', 'utf8');
const scene = await readFile('js/station/scene.js', 'utf8');
const css = await readFile('css/station.css', 'utf8');

['tutorial', 'tutorial-count', 'tutorial-kicker', 'tutorial-title', 'tutorial-body'].forEach((id) => {
  ok(html.includes(`id="${id}"`), `index.html non ha #${id}`);
});
ok(html.includes('class="tutorial"'), 'index.html non ha la striscia del tutorial');
ok(!html.includes('<button id="tutorial'), 'la striscia ha un bottone: nel gioco non se ne preme nessuno');
ok(/Enter<\/kbd> goes on/.test(html), 'la striscia non dice come si va avanti');
ok(/Esc<\/kbd> skips/.test(html), 'la striscia non dice come si salta');

// Il papiro: la schermata d'avvio resta, ma corta. Si misura il testo che sta
// dentro la card, perche' e' quello che nessuno leggeva.
const card = html.slice(html.indexOf('class="start-card"'), html.indexOf('id="start-go"'));
const cardText = card.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
ok(cardText.length > 20, 'la card d\'avvio non dice piu\' niente');
ok(cardText.length < 260, `la card d'avvio e' tornata un papiro: ${cardText.length} caratteri prima del bottone`);
same((html.match(/class="start-line"/g) || []).length, 1, 'righe di spiegazione nella card');

ok(hud.includes('function tutorial('), 'hud.js non sa mostrare un passo del tutorial');
ok(hud.includes('state.tutorial'), 'il tutorial non ferma il tempo: hud.isOpen lo ignora');
ok(main.includes('createTutorial'), 'main.js non crea il tutorial');
ok(main.includes('hud.tutorial(step'), 'main.js non mostra i passi');
ok(main.includes('scene.cinema('), 'main.js non muove la camera');
ok(/tutorial\.active\) \{\s*event\.preventDefault\(\)/.test(main), 'i tasti non vanno avanti nel tutorial');
ok(main.includes('function endTutorial()'), 'manca la fine del tutorial');
ok(/tutorial\.active && scene\) scene\.cinema\(tutorialShot/.test(main), 'l\'inquadratura non dondola');
// La camera del tutorial deve vincere sugli occhi del corpo, e le due cose in
// mano devono sparire: sono attaccate alla camera, in un'inquadratura sarebbero
// due oggetti appesi al nulla.
ok(scene.includes('cinema(shot = null)'), 'scene.js non ha la camera cinematografica');
ok(/const eye = cinemaShot \? cinemaShot\.eye/.test(scene), 'la scena ignora l\'inquadratura');
// Lo sguardo si scrive come quello del giocatore — beccheggio e imbardata — non
// con `lookAt`: una convenzione sola per gli occhi del corpo e per la camera del
// filmato, se no un'inquadratura e un passo guardano in due modi diversi.
ok(scene.includes('cinemaShot.pitch'), 'l\'inquadratura non calcola il beccheggio');
ok(/camera\.rotation\.set\(cinemaShot\.pitch, cinemaShot\.yaw, 0\)/.test(scene), 'l\'inquadratura non orienta la camera');
ok(!scene.includes('camera.lookAt'), 'la camera usa ancora lookAt invece della convenzione del gioco');
ok(/if \(cinemaShot\) \{\s*hand\.group\.visible = false/.test(scene), 'le mani restano inquadrate');
ok(css.includes('.tutorial-strip'), 'la striscia non ha uno stile');
ok(css.includes('data-mode="tutorial"'), 'il tutorial non ha le bande del cinema');
ok(/body\[data-mode="tutorial"\] \.hud \{ opacity: 0; \}/.test(css), 'l\'HUD parla sopra l\'inquadratura');

if (failures.length) {
  console.error(`smoke-tutorial: ${checks - failures.length}/${checks} passati`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.log(`smoke-tutorial: ${checks} checks passed, ${TUTORIAL.length} steps, ${shots.length} shots`);
