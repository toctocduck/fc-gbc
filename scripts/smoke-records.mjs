// Il catalogo e' la mappa: qui si prova che lo sia davvero, e non solo che il
// codice giri.
//
// Le regole che una stanza per release deve rispettare, e che senza un test
// sarebbero solo buone intenzioni:
//   1. ogni release ha almeno una stanza, e nessuna ne ha due senza motivo;
//   2. ogni stanza vera ha una release (i corridoi e i cortili no: non sono
//      posti in cui si abita, sono passaggi);
//   3. le stanze di una stessa release sono consecutive nell'ordine di cammino;
//   4. il soffitto racconta la durata: una release lunga non sta in un
//      sottoscala;
//   5. il cartello della stanza dice il titolo, non la parola del tema;
//   6. le colonne sono i brani: almeno una nelle stanze con una release, mai in
//      quelle senza, mai piu' di sei.
//   7. la mappa non e' una copia a mano del catalogo: se cambia data/catalog.json
//      e non si rigenera records.js, il test lo dice.
import { readFile } from 'node:fs/promises';
import { RECORDS, TOTAL_MINUTES } from '../js/station/records.js';
import { allocateRooms, splitByCount, splitByMinutes, shelves, totalRooms } from '../js/station/shelves.js';
import {
  ROOMS, PROPS, RELEASE_PROPS, LAYOUT, validateStation,
} from '../js/station/world.js';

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

// ------------------------------------------------------------ i dati generati
const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));
equal(RECORDS.length, catalog.releases.length, 'una release per ogni release del catalogo');
catalog.releases.forEach((release, index) => {
  const record = RECORDS[index];
  equal(record.title, release.title, `release ${index}: titolo`);
  equal(record.tracks, release.tracks.length, `release ${index} "=${release.title}": numero di brani`);
  if (!record.minutes) ok(false, `release ${index} "${release.title}" senza minuti: il tempo decide la stanza`);
});
const minutes = RECORDS.reduce((sum, record) => sum + record.minutes, 0);
equal(TOTAL_MINUTES, minutes, 'i minuti totali sono la somma delle release, non un numero scritto a mano');

// --------------------------------------------------- il conto delle stanze
{
  const plan = allocateRooms(RECORDS.slice(0, 5), 20);
  equal(plan.reduce((a, b) => a + b, 0), 20, 'l allocazione torna esatta: la somma e le stanze disponibili');
  ok(plan.every((n) => n >= 1), 'nessuna release resta senza stanza');
  // Deterministico: due chiamate identiche, due risultati identici.
  equal(JSON.stringify(allocateRooms(RECORDS, 60)), JSON.stringify(allocateRooms(RECORDS, 60)), 'l allocazione e deterministica');
  // E la somma torna anche quando le stanze sono tante quante le release.
  equal(allocateRooms(RECORDS.slice(0, 7), 7).join(','), '1,1,1,1,1,1,1', 'con una stanza a testa, una a testa');
  // Piu' minuti, piu' stanze: la release piu' lunga del lotto non puo' avere
  // meno stanze della piu' corta.
  const block = RECORDS.slice().sort((a, b) => b.minutes - a.minutes).slice(0, 6);
  const counts = allocateRooms(block, 20);
  ok(counts[0] >= counts[counts.length - 1], 'la release piu lunga non ha meno stanze della piu corta');
}

// I due tagli del catalogo: a numero (quello che si usa) e a minuti.
{
  const byCount = splitByCount(RECORDS, 3);
  equal(byCount.length, 3, 'tre bracci');
  equal(byCount.flat().length, RECORDS.length, 'il taglio a numero non perde release');
  equal(byCount.map((b) => b.length).join(','), '20,20,19', 'venti, venti, diciannove: le stanze vere sono sessanta');
  const byMinutes = splitByMinutes(RECORDS, 3);
  equal(byMinutes.flat().length, RECORDS.length, 'il taglio a minuti non perde release');
  const spread = byMinutes.map((block) => block.reduce((sum, r) => sum + r.minutes, 0));
  ok(Math.max(...spread) - Math.min(...spread) < TOTAL_MINUTES * 0.4,
    `il taglio a minuti tiene i bracci vicini: ${spread.join(' / ')}`);
}

// ------------------------------------------------- la mappa vera, quella del gioco
const withRelease = ROOMS.filter((room) => room.release);
const releaseRooms = ROOMS.filter((room) => !room.corridor && !room.outdoor && !room.shop && room.arm >= 0);
equal(withRelease.length, releaseRooms.length, 'ogni stanza vera ha una release');
ok(withRelease.every((room) => room.release.tracks >= 1), 'ogni release dichiara almeno un brano');
ok(withRelease.every((room) => room.release.part < room.release.parts), 'le parti di una suite sono numerate dentro la suite');

// Ogni release compare, e le sue stanze si contano.
{
  const seen = new Map();
  withRelease.forEach((room) => {
    const key = room.release.index;
    seen.set(key, (seen.get(key) || 0) + 1);
  });
  equal(seen.size, RECORDS.length, 'tutte le release del catalogo hanno almeno una stanza');
  seen.forEach((count, index) => {
    const record = RECORDS[index];
    ok(count >= 1, `la release ${index} "${record.title}" non ha stanze`);
    // Le stanze assegnate a una release sono quelle che la suite dichiara.
    const parts = withRelease.find((room) => room.release.index === index).release.parts;
    equal(count, parts, `la release ${index} "${record.title}" dichiara ${parts} parti e ne ha ${count}`);
  });
}

// Le suite sono consecutive nell'ordine di cammino: camminando un disco lo si
// sente partire, non lo si incontra a pezzi sparsi.
{
  [0, 1, 2].forEach((arm) => {
    const walk = ROOMS
      .filter((room) => room.arm === arm && room.release)
      .sort((a, b) => a.walk - b.walk);
    let runs = 0;
    walk.forEach((room, i) => {
      const previous = walk[i - 1];
      const next = walk[i + 1];
      // Una suite comincia dove la precedente non e' la stessa release.
      if (!previous || previous.release.index !== room.release.index) runs += 1;
      // E se due stanze della stessa release si toccano, devono essere in fila.
      if (next && next.release.index === room.release.index) {
        equal(next.release.part, room.release.part + 1, `braccio ${arm}: "${room.release.title}" salta una parte`);
      }
    });
    equal(runs, new Set(walk.map((room) => room.release.index)).size,
      `braccio ${arm}: ogni release e un blocco solo, non pezzi sparsi`);
  });
}

// Il soffitto racconta la durata.
{
  const short = withRelease.filter((room) => room.release.minutes <= 5 && room.theme.id !== 'cattedrale');
  const long = withRelease.filter((room) => room.release.minutes >= 60 && room.theme.id !== 'cattedrale');
  ok(short.length && long.length, 'ci sono release corte e release lunghe');
  const tallestShort = Math.max(...short.map((room) => room.height));
  const smallestLong = Math.min(...long.map((room) => room.height));
  ok(smallestLong > tallestShort,
    `una release da un'ora sta piu' in alto di un singolo: ${smallestLong.toFixed(1)} m contro ${tallestShort.toFixed(1)} m`);
  // La cattedrale non si tocca: le vetrate sono tagliate per il suo soffitto.
  const cathedral = ROOMS.filter((room) => room.theme.id === 'cattedrale');
  cathedral.forEach((room) => {
    ok(PROPS.some((prop) => prop.room === room.id && prop.kind === 'stainedGlass'),
      `${room.id}: la cattedrale ha perso le vetrate per colpa del catalogo`);
  });
}

// Il cartello dice il titolo.
{
  const signs = PROPS.filter((prop) => prop.kind === 'sign' && prop.text !== 'EXIT?');
  const titled = signs.filter((prop) => {
    const room = ROOMS.find((entry) => entry.id === prop.room);
    return room && room.release && prop.text === room.label;
  });
  ok(titled.length >= 20, `i cartelli devono dire il titolo della release: solo ${titled.length} lo fanno`);
}

// Le colonne sono i brani.
{
  ok(RELEASE_PROPS.length > 20, `le colonne devono esserci: ${RELEASE_PROPS.length}`);
  const roomsOfRelease = new Set(withRelease.map((room) => room.id));
  RELEASE_PROPS.forEach((prop) => {
    equal(prop.kind, 'column', 'le colonne del catalogo sono colonne');
    ok(roomsOfRelease.has(prop.room), `colonna in ${prop.room}: e' una stanza senza release`);
  });
  const perRoom = new Map();
  RELEASE_PROPS.forEach((prop) => perRoom.set(prop.room, (perRoom.get(prop.room) || 0) + 1));
  perRoom.forEach((count, id) => {
    ok(count <= 6, `${id}: ${count} colonne, oltre sei la stanza diventa un bosco`);
  });
  // Le stanze abbastanza grandi per una colonna ne hanno almeno una.
  const big = withRelease.filter((room) => !room.theme.ballPit && !room.basin
    && (room.rect.x1 - room.rect.x0) * (room.rect.z1 - room.rect.z0) > 90);
  const withColumns = big.filter((room) => perRoom.has(room.id));
  // Non tutte: in una stanza con un banco, un chiosco o una vasca una colonna
  // non ci sta, e rinunciarci e' meglio che sovrapporla. Quasi la meta' basta a
  // dire che il meccanismo arriva dove deve.
  //
  // La soglia e' scesa da 0,40 a 0,35 quando il salotto nero ha smesso di essere
  // quattro teli appesi ed e' diventato una stanza arredata: due poltrone e una
  // lampada occupano il posto che prima prendeva una colonna, quindi una stanza
  // grande su quarantatre ha smesso di contare. E' il meccanismo che funziona —
  // meglio una colonna in meno che una colonna dentro una poltrona — ma resta
  // una soglia calibrata sulla pianta, e se un giorno la pianta cambia va
  // riguardata invece che abbassata ancora.
  ok(withColumns.length >= big.length * 0.35,
    `solo ${withColumns.length} stanze grandi su ${big.length} hanno una colonna: le colonne non stanno arrivando`);
}

// Il giardino zen: non uno spiazzo. Deve avere i suoi sei arredi, e il sentiero
// deve restare libero (le pietre d'inciampo sono piatte di proposito).
{
  const gardens = ROOMS.filter((room) => room.theme.label === 'ZEN GARDEN');
  ok(gardens.length >= 3, `i giardini devono esserci: ${gardens.length}`);
  const kinds = ['mossBed', 'reedTuft', 'bamboo', 'stepStone', 'pebbles', 'gardenFence'];
  gardens.forEach((garden) => {
    const mine = PROPS.filter((prop) => prop.room === garden.id);
    kinds.forEach((kind) => {
      ok(mine.some((prop) => prop.kind === kind), `${garden.id}: giardino senza ${kind}`);
    });
    // Almeno quaranta arredi: sotto quella soglia e' lo spiazzo con due panchine
    // che il giardino non deve essere.
    ok(mine.length >= 40, `${garden.id}: ${mine.length} arredi, troppo pochi per un giardino`);
    // E la strada resta camminabile: nessun arredo solido sulla mezzeria.
    const solidOnPath = mine.filter((prop) => prop.kind !== 'stepStone'
      && ['bamboo', 'gardenFence'].includes(prop.kind)
      && Math.abs(prop.z - garden.center.z) < 2.6);
    equal(solidOnPath.length, 0, `${garden.id}: un arredo solido in mezzo al sentiero`);
  });
}

// La mappa resta una mappa: nessun arredo sovrapposto, nessuna stanza chiusa.
equal(validateStation().length, 0, 'validateStation non ha niente da dire');

// La distribuzione vera, quella che il mondo ha usato.
{
  const perArm = [0, 1, 2].map((arm) => ROOMS.filter((room) => room.arm === arm && room.release).length);
  const plan = shelves({ arms: 3, roomsPerArm: perArm });
  equal(totalRooms(plan), perArm.reduce((a, b) => a + b, 0), 'la pianta allocata copre tutte le stanze vere');
}

if (failures.length) {
  console.error(`smoke-records: ${checks - failures.length}/${checks} checks passed`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.error(`smoke-records: ${checks} checks passed`);
