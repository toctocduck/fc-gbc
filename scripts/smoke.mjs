// Test senza browser: vincoli della piattaforma, mondo, catalogo, licenze e
// macchina a stati. Nessun disegno: il renderer si verifica a occhio, la logica
// si verifica qui. `npm test` deve restare eseguibile in pochi millisecondi.
import { readFile, readdir, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { W, H, TILE, COLS, ROWS, PAL, CAMERA, STEP_MS } from '../js/config.js';
import { TILE_ART, TILE_KEYS, TILE_INDEX, DOORS, WALKABLE, SOLID, NPC_TILES } from '../js/tiles.js';
import { SPRITE_CELLS, spriteRows } from '../js/sprites.js';
import {
  SCREENS, SCREEN_W, SCREEN_H, WORLD_COLS, WORLD_ROWS, validateWorld, tileAt, isWalkable,
  screenIndexOf, npcAt, NPCS, SIGN_TEXTS, signTextAt,
} from '../js/world.js';
import { createPlayer, updatePlayer, facing, playerPixel } from '../js/player.js';
import {
  parseCatalog, emptyCatalog, releaseForDoor, releaseTotal, totalTracks, formatTime,
  formatTotal, jukeboxQueue, releasePageUrl, CATALOG_URL,
} from '../js/catalog.js';
import {
  validateManifest, validateAsset, describeLicense, attributionLines, creditsByKind, creditLine,
} from '../js/licenses.js';
import { createGame, updateGame, interact, paginate, MODES, refreshStats } from '../js/game.js';
import { createUI } from '../js/ui.js';
import { createRenderer as create2dRenderer } from '../js/render2d.js';
import { parseReleasePage, parseDuration, permalinkFor } from './parse-faircamp.mjs';
import { parseM3U, applyStreams, playlistUrl } from './parse-m3u.mjs';
import {
  SPAWN as STATION_SPAWN, TERMINALS as STATION_TERMINALS, ROOMS as STATION_ROOMS,
  WALL_CELLS, LIGHTS, PROPS as STATION_PROPS, DOORS as STATION_DOORS, validateStation,
  isOpenCell as stationOpenCell, roomRect, roomAt as stationRoomAt,
  STATS as STATION_STATS, SEALED as STATION_SEALED, WINGS as STATION_WINGS,
  DOOR_CHEEKS as STATION_CHEEKS, SOLIDS as STATION_SOLIDS, pointFree,
  LOW_WALLS, wallHeightAt, WALL_HEIGHT,
} from '../js/station/world.js';
import { OUTDOOR_THEMES } from '../js/station/themes.js';
import { generateRoute } from '../js/station/layout.js';
import { ROUTE, roomsNeeded, gridFor, releasePositions, bandCapacity } from '../js/station/plan.js';
import { RELEASE_COUNT } from '../js/station/wings.js';
import {
  createViewer, stepViewer, focusTerminal, canStand, standBefore, eyePosition,
} from '../js/station/sim.js';
import { createHud } from '../js/station/hud.js';
import { createStationAudio } from '../js/station/audio.js';
import { RES as STATION_RES, CELL as STATION_CELL, FOCUS, SHOP, KEYS as STATION_KEYS, WALK, RUN, OPENING_TRACK, FOG_DENSITY } from '../js/station/config.js';

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message || 'valore'}: atteso ${JSON.stringify(expected)}, ottenuto ${JSON.stringify(actual)}`);
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------------------------------------------------------------- piattaforma
test('schermo GBC 160x144 con tile 8x8', () => {
  assertEqual(W, 160, 'larghezza');
  assertEqual(H, 144, 'altezza');
  assertEqual(TILE, 8, 'tile');
  assertEqual(COLS, 20, 'colonne');
  assertEqual(ROWS, 18, 'righe');
  assertEqual(PAL.length, 4, 'colori di palette');
});

test('camera ortografica in pixel', () => {
  assertEqual(CAMERA.right - CAMERA.left, W, 'larghezza camera');
  assertEqual(CAMERA.top - CAMERA.bottom, H, 'altezza camera');
  assert(CAMERA.near < 5 && CAMERA.far > 5, 'piano vicino/lontano devono contenere z=0..2');
});

test('ogni tile e un pattern 8x8 di quattro colori', () => {
  const keys = Object.keys(TILE_ART);
  assert(keys.length >= 15, `tile definiti: ${keys.length}`);
  keys.forEach((key) => {
    const rows = TILE_ART[key];
    assertEqual(rows.length, 8, `tile "${key}" righe`);
    rows.forEach((row, index) => {
      assertEqual(row.length, 8, `tile "${key}" riga ${index}`);
      assert(/^[0-3]+$/.test(row), `tile "${key}" riga ${index} usa colori fuori palette: ${row}`);
    });
  });
});

test('indice dell atlante copre tutti i tile senza duplicati', () => {
  assertEqual(TILE_KEYS.length, Object.keys(TILE_ART).length, 'numero celle');
  assertEqual(new Set(TILE_KEYS).size, TILE_KEYS.length, 'chiavi duplicate');
  TILE_KEYS.forEach((key, index) => assertEqual(TILE_INDEX[key], index, `indice di "${key}"`));
});

test('sprite 8x16 con celle stabili', () => {
  assertEqual(SPRITE_CELLS.length, 8, 'celle sprite');
  SPRITE_CELLS.forEach((cell) => {
    const rows = spriteRows(cell);
    assertEqual(rows.length, 16, `sprite "${cell}" righe`);
    rows.forEach((row, index) => {
      assertEqual(row.length, 8, `sprite "${cell}" riga ${index}`);
      assert(/^[0-3.]+$/.test(row), `sprite "${cell}" riga ${index} carattere non valido: ${row}`);
    });
  });
});

// ---------------------------------------------------------------------- mondo
test('quattro schermate da 20x18', () => {
  const problems = validateWorld();
  assertEqual(problems.length, 0, problems.join(' | '));
  assertEqual(SCREENS.length, 4, 'schermate');
  assertEqual(WORLD_COLS, 40, 'colonne mondo');
  assertEqual(WORLD_ROWS, 36, 'righe mondo');
});

test('porte: quattro, non calpestabili, tutte raggiungibili', () => {
  const doors = [];
  for (let y = 0; y < WORLD_ROWS; y++) {
    for (let x = 0; x < WORLD_COLS; x++) {
      const char = tileAt(x, y);
      if (DOORS.has(char)) doors.push({ x, y, char });
      if (DOORS.has(char)) assert(!isWalkable(x, y), `porta ${char} in ${x},${y} e calpestabile`);
    }
  }
  assertEqual(doors.length, 4, 'porte trovate');
  assert(deepEqual(doors.map((door) => door.char).sort(), ['1', '2', '3', '4']), 'porte diverse');

  // BFS dai piedi del giocatore: ogni porta deve avere un tile adiacente raggiungibile.
  const start = { x: 4, y: 8 };
  assert(isWalkable(start.x, start.y), 'la partenza non e calpestabile');
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length) {
    const { x, y } = queue.shift();
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
      const key = `${x + dx},${y + dy}`;
      if (seen.has(key)) return;
      if (!isWalkable(x + dx, y + dy)) return;
      seen.add(key);
      queue.push({ x: x + dx, y: y + dy });
    });
  }
  doors.forEach((door) => {
    const touches = [[0, -1], [0, 1], [-1, 0], [1, 0]]
      .some(([dx, dy]) => seen.has(`${door.x + dx},${door.y + dy}`));
    assert(touches, `porta ${door.char} in ${door.x},${door.y} non raggiungibile`);
  });
});

test('muri e acqua non si attraversano, il prato si', () => {
  assert(!isWalkable(0, 0), 'angolo in alto a sinistra deve essere muro');
  assert(!isWalkable(5, 2), 'lo stagno deve essere solido');
  assert(isWalkable(4, 8), 'la strada deve essere calpestabile');
  SOLID.forEach((char) => assert(!WALKABLE.has(char), `"${char}" non puo essere solido e calpestabile`));
  NPC_TILES.forEach((char) => assert(!WALKABLE.has(char), `l'NPC "${char}" deve bloccare il passo`));
});

test('NPC e cartelli coerenti con la mappa', () => {
  NPCS.forEach((npc) => {
    assertEqual(tileAt(npc.x, npc.y), npc.variant === 1 ? 'b' : 'a', `tile sotto l'NPC in ${npc.x},${npc.y}`);
    assertEqual(npcAt(npc.x, npc.y), npc, 'npcAt deve ritrovare lo stesso NPC');
    assert(npc.lines.length > 0, 'NPC senza battute');
    assert(isWalkable(npc.x, npc.y - 1) || isWalkable(npc.x, npc.y + 1), `NPC ${npc.name} irraggiungibile`);
  });
  Object.entries(SIGN_TEXTS).forEach(([key, lines]) => {
    const [x, y] = key.split(',').map(Number);
    assertEqual(tileAt(x, y), 'S', `cartello in ${key}`);
    assert(deepEqual(signTextAt(x, y), lines), `testo del cartello ${key}`);
  });
});

test('cambio schermata al confine', () => {
  assertEqual(screenIndexOf(0, 0), 0, 'alto-sinistra');
  assertEqual(screenIndexOf(20, 0), 1, 'alto-destra');
  assertEqual(screenIndexOf(0, 18), 2, 'basso-sinistra');
  assertEqual(screenIndexOf(39, 35), 3, 'basso-destra');
});

// ----------------------------------------------------------------- giocatore
test('il passo e interpolato e i muri bloccano', () => {
  const player = createPlayer(4, 8, 'down');
  const events = updatePlayer(player, { dir: 'down' }, 16);
  assertEqual(events[0].type, 'step', 'primo evento');
  assertEqual(player.gridY, 9, 'riga dopo il passo');
  assert(player.moving, 'deve essere in movimento');
  assertEqual(player.progress, 0, 'il passo appena iniziato e a zero');
  // Il frame successivo fa avanzare l interpolazione, non la griglia.
  updatePlayer(player, { dir: 'down' }, 16);
  assertEqual(player.progress > 0 && player.progress < 1, true, 'progress intermedio');
  const pixel = playerPixel(player);
  assert(pixel.y > 64 && pixel.y < 72, `pixel interpolato: ${pixel.y}`);
  updatePlayer(player, { dir: null }, STEP_MS);
  assert(!player.moving, 'il passo deve chiudersi');
  assertEqual(player.gridY, 9, 'la griglia non torna indietro');

  const walled = createPlayer(4, 5, 'up');
  const blocked = updatePlayer(walled, { dir: 'up' }, 16);
  assertEqual(blocked[0].type, 'blocked', 'la porta davanti blocca il passo');
  assertEqual(walled.gridY, 5, 'il giocatore non si muove');
  assertEqual(walled.dir, 'up', 'la direzione cambia anche contro un ostacolo');
});

test('facing guarda il tile davanti, non i piedi', () => {
  assert(deepEqual(facing(4, 8, 'up'), { x: 4, y: 7 }), 'su');
  assert(deepEqual(facing(4, 8, 'down'), { x: 4, y: 9 }), 'giu');
  assert(deepEqual(facing(4, 8, 'left'), { x: 3, y: 8 }), 'sinistra');
  assert(deepEqual(facing(4, 8, 'right'), { x: 5, y: 8 }), 'destra');
});

// ------------------------------------------------------------------ catalogo
await testAsync('catalogo reale valido', async () => {
  const raw = JSON.parse(await readFile(CATALOG_URL, 'utf8'));
  const catalog = parseCatalog(raw);
  assertEqual(catalog.releases.length, 4, 'release nel catalogo');
  assert(catalog.releases.every((release) => release.permalink.startsWith('/')), 'permalink assoluti');
  assert(totalTracks(catalog) >= 20, `tracce: ${totalTracks(catalog)}`);
  catalog.releases.forEach((release) => {
    assert(release.tracks.length > 0, `${release.title} senza tracce`);
    assert(releaseTotal(release) > 0, `${release.title} senza durate`);
    release.tracks.forEach((track) => {
      assert(track.duration === null || track.duration > 0, `${release.title}: durata non valida`);
      assert(track.stream === null || /^https?:\/\//.test(track.stream), `${release.title}: stream non assoluto`);
    });
  });
});

test('catalogo malformato viene rifiutato', () => {
  const cases = [
    [null, 'catalogo non e un oggetto'],
    [{}, 'catalogo senza releases'],
    [{ releases: [{ permalink: '/' }] }, 'release senza title'],
    [{ releases: [{ title: 'X' }] }, 'senza permalink assoluto'],
    [{ releases: [{ title: 'X', permalink: 'x' }] }, 'permalink relativo'],
  ];
  cases.forEach(([raw, label]) => {
    let threw = false;
    try {
      parseCatalog(raw);
    } catch (error) {
      threw = true;
    }
    assert(threw, `doveva fallire: ${label}`);
  });
});

test('porte, jukebox e URL verso il sito', () => {
  const catalog = {
    site: 'https://tommasocroce.it',
    releases: [
      { title: 'A', permalink: '/a/', tracks: [{ title: 'a1', duration: 60, stream: 'https://x/a1.mp3' }], stream: null },
      { title: 'B', permalink: '/b/', tracks: [{ title: 'b1', duration: null, stream: null }], stream: null },
    ],
  };
  assertEqual(releaseForDoor(catalog, '1').title, 'A', 'porta 1');
  assertEqual(releaseForDoor(catalog, '2').title, 'B', 'porta 2');
  assertEqual(releaseForDoor(catalog, '3'), null, 'porta 3 vuota');
  assertEqual(releaseForDoor(catalog, '0'), null, 'porta 0 non esiste');
  assertEqual(releasePageUrl(catalog, '/a/'), 'https://tommasocroce.it/a/', 'URL release');
  const queue = jukeboxQueue(catalog);
  assertEqual(queue.length, 2, 'un brano per release');
  assertEqual(queue[0].stream, 'https://x/a1.mp3', 'stream dal brano');
  assertEqual(formatTime(318), '5:18', 'formattazione durata');
  assertEqual(formatTime(null), '--:--', 'durata assente');
  assertEqual(formatTotal(90), '2 min', 'totali brevi');
  assertEqual(formatTotal(3 * 3600 + 7 * 60), '3 h 07', 'totali lunghi');
  assertEqual(emptyCatalog().releases.length, 0, 'catalogo vuoto');
});

// ------------------------------------------------------------------- licenze
const baseAsset = {
  id: 'tileset', name: 'Tileset', kind: 'art', author: 'Tizio',
  source: 'https://example.org/tileset', license: 'CC0-1.0', modified: false,
};

test('licenze ammesse e rifiutate', () => {
  assertEqual(validateAsset(baseAsset).length, 0, 'CC0 deve passare');
  assertEqual(describeLicense('GPL-3.0').allowed, false, 'GPL rifiutata');
  assertEqual(describeLicense('CC-BY-SA-4.0').allowed, false, 'share-alike rifiutata');
  assertEqual(describeLicense('CC-BY-NC-4.0').allowed, false, 'non commerciale rifiutata');
  assertEqual(describeLicense('CC-BY-ND-4.0').allowed, false, 'no derivati rifiutata');
  assertEqual(describeLicense('MIT').allowed, true, 'MIT ammessa');
  assertEqual(describeLicense('MIT').attribution, false, 'MIT senza attribuzione');
  assertEqual(describeLicense('CC-BY-4.0').attribution, true, 'CC BY con attribuzione');
  assertEqual(describeLicense('boh').allowed, false, 'licenza sconosciuta rifiutata');
});

test('un asset incompleto non passa', () => {
  const wrongLicense = validateAsset({ ...baseAsset, license: 'GPL-3.0' });
  assert(wrongLicense.some((p) => p.includes('rifiutata')), 'deve segnalare la licenza rifiutata');

  const noAttribution = validateAsset({ ...baseAsset, license: 'CC-BY-4.0' });
  assert(noAttribution.some((p) => p.includes('attribuzione')), 'deve pretendere l attribuzione');

  const missing = validateAsset({ id: 'x', name: 'X' });
  assert(missing.length >= 4, `campi mancanti: ${missing.join(' | ')}`);

  const outside = validateAsset({ ...baseAsset, file: 'tileset.png' });
  assert(outside.some((p) => p.includes('assets/')), 'il file deve stare sotto assets/');

  const edited = validateAsset({ ...baseAsset, modified: true });
  assert(edited.some((p) => p.includes('changes')), 'modified senza changes');

  const relSource = validateAsset({ ...baseAsset, source: 'example.org/x' });
  assert(relSource.some((p) => p.includes('URL')), 'source deve essere assoluto');
});

test('manifest: duplicati, versione e raggruppamenti', () => {
  const manifest = { version: 1, assets: [baseAsset, { ...baseAsset, license: 'CC-BY-4.0', attribution: 'Tizio, CC BY 4.0' }] };
  const problems = validateManifest(manifest);
  assert(problems.some((p) => p.includes('duplicato')), 'id duplicato da segnalare');
  assertEqual(validateManifest({ version: 2, assets: [] }).length > 0, true, 'versione sbagliata');
  assertEqual(validateManifest({ version: 1, assets: [] }).length > 0, true, 'assets vuoto');

  const groups = creditsByKind({ assets: [baseAsset, { ...baseAsset, id: 'code', kind: 'code' }] });
  assertEqual(groups.art.length, 1, 'gruppo art');
  assertEqual(groups.code.length, 1, 'gruppo code');
  assertEqual(attributionLines({ assets: [baseAsset] }).length, 0, 'CC0 non richiede attribuzione');
  assertEqual(attributionLines(manifest).length, 1, 'CC BY richiede attribuzione');
  assert(creditLine(baseAsset).includes('Tizio'), 'la riga di credito nomina l autore');
});

await testAsync('manifest del repository valido', async () => {
  const manifest = JSON.parse(await readFile('assets/manifest.json', 'utf8'));
  const problems = validateManifest(manifest);
  assertEqual(problems.length, 0, problems.join(' | '));
  assert(manifest.assets.some((asset) => asset.name.includes('three')), 'three.js deve essere dichiarato');
});

// ------------------------------------------------- macchina a stati del gioco
function fakeInput() {
  const edges = new Set();
  return {
    dir: null,
    pressed(name) {
      if (!edges.has(name)) return false;
      edges.delete(name);
      return true;
    },
    press(name) {
      edges.add(name);
    },
  };
}

function fakeAudio() {
  const calls = [];
  return {
    calls,
    muted: false,
    playing: null,
    unlock: () => calls.push('unlock'),
    blip: () => calls.push('blip'),
    step: () => calls.push('step'),
    confirm: () => calls.push('confirm'),
    cancel: () => calls.push('cancel'),
    jingle: () => calls.push('jingle'),
    tone: () => true,
    toggleMute() { this.muted = !this.muted; calls.push('mute'); return this.muted; },
    play(url) { this.playing = url; calls.push(`play:${url}`); return true; },
    stop() { this.playing = null; calls.push('stop'); },
  };
}

function fakeStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    dump: () => Object.fromEntries(data),
  };
}

function testCatalog() {
  return {
    site: 'https://tommasocroce.it',
    releases: [
      { title: 'Voyages', permalink: '/voyages/', year: 2026, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'Nature Design', duration: 318, stream: 'https://tommasocroce.it/voyages/nature-design.mp3' }] },
      { title: 'Backwards', permalink: '/backwards/', year: 2026, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'Paper Tide', duration: 284, stream: null }] },
      { title: 'teenage furious', permalink: '/teenage-furious/', year: null, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'i need to declutter', duration: 105, stream: null }] },
      { title: 'Ambients', permalink: '/ambients/', year: null, artist: 'Tommaso Croce', cover: null, stream: null, description: '', tracks: [{ title: 'Krasis', duration: 131, stream: null }] },
    ],
  };
}

test('dal titolo al mondo', () => {
  const input = fakeInput();
  const audio = fakeAudio();
  const game = createGame({ catalog: testCatalog(), audio, storage: fakeStorage() });
  assertEqual(game.mode, 'title', 'si parte dal titolo');
  assert(MODES.includes(game.mode), 'modo dichiarato');

  input.press('start');
  const events = updateGame(game, input, 16);
  assertEqual(game.mode, 'world', 'start porta al mondo');
  assert(events.some((event) => event.type === 'mode' && event.mode === 'world'), 'evento mode');
  assertEqual(audio.calls.includes('jingle'), true, 'il jingle deve suonare');
  assertEqual(game.stats.releases, 4, 'statistiche aggiornate');
  assertEqual(game.stats.tracks, 4, 'tracce contate');
});

test('dialogo: pagine, chiusura, nessun disegno', () => {
  const input = fakeInput();
  const game = createGame({ catalog: testCatalog(), audio: fakeAudio() });
  game.mode = 'world';
  game.player = createPlayer(9, 7, 'up');

  input.press('a');
  const opened = updateGame(game, input, 16);
  const dialogueEvent = opened.find((event) => event.type === 'dialogue');
  assert(dialogueEvent, 'evento dialogue');
  assertEqual(game.mode, 'dialogue', 'modo dialogo');
  assertEqual(dialogueEvent.index, 0, 'indice della pagina');
  assertEqual(dialogueEvent.pages, 1, 'tre battute stanno in una pagina');
  assertEqual(dialogueEvent.speaker, 'ARTISTA', 'nome del relatore');

  input.press('a');
  const closed = updateGame(game, input, 16);
  assert(closed.some((event) => event.type === 'dialogue-close'), 'chiusura dialogo');
  assertEqual(game.mode, 'world', 'si torna al mondo');
  assertEqual(paginate(['a', 'b', 'c', 'd']).length, 2, 'paginazione');
});

test('porta: pannello con la release giusta', () => {
  const input = fakeInput();
  const audio = fakeAudio();
  const game = createGame({ catalog: testCatalog(), audio });
  game.mode = 'world';
  game.player = createPlayer(4, 5, 'up');

  input.press('a');
  const events = updateGame(game, input, 16);
  const panelEvent = events.find((event) => event.type === 'panel');
  assert(panelEvent, 'evento panel');
  assertEqual(panelEvent.panel.kind, 'door', 'tipo pannello');
  assertEqual(panelEvent.panel.door, '1', 'numero della porta');
  assertEqual(panelEvent.panel.release.title, 'Voyages', 'release della porta');
  assertEqual(panelEvent.panel.pageUrl, 'https://tommasocroce.it/voyages/', 'URL della pagina');
  assertEqual(game.mode, 'panel', 'modo pannello');
  assertEqual(audio.calls.includes('confirm'), true, 'conferma sonora');
  assert(game.seen.has('1'), 'porta segnata come vista');

  input.press('a');
  const played = updateGame(game, input, 16);
  assert(played.some((event) => event.type === 'play'), 'la traccia deve partire');
  assertEqual(audio.playing, 'https://tommasocroce.it/voyages/nature-design.mp3', 'URL in riproduzione');

  input.press('b');
  const closed = updateGame(game, input, 16);
  assert(closed.some((event) => event.type === 'panel-close'), 'chiusura pannello');
  assertEqual(game.mode, 'world', 'di nuovo nel mondo');
  assertEqual(audio.playing, null, 'la musica si ferma alla chiusura');
});

test('porta senza release: messaggio, non crash', () => {
  const input = fakeInput();
  const game = createGame({ catalog: emptyCatalog(), audio: fakeAudio() });
  game.mode = 'world';
  game.player = createPlayer(4, 5, 'up');
  input.press('a');
  const events = updateGame(game, input, 16);
  assert(events.some((event) => event.type === 'dialogue'), 'deve parlare, non aprire un pannello vuoto');
  assert(game.dialogue.pages[0].join(' ').includes('VUOTA'), 'messaggio comprensibile');
});

test('brano senza stream: toast, non silenzio', () => {
  const input = fakeInput();
  const game = createGame({ catalog: testCatalog(), audio: fakeAudio() });
  game.mode = 'world';
  game.player = createPlayer(4, 5, 'up');
  input.press('a');
  updateGame(game, input, 16);
  // porta 1 chiusa di nuovo e poi la porta 2, che ha lo stream nullo
  input.press('b');
  updateGame(game, input, 16);
  game.player = createPlayer(13, 5, 'up');
  input.press('a');
  updateGame(game, input, 16);
  input.press('a');
  const events = updateGame(game, input, 16);
  assert(events.some((event) => event.type === 'play-missing'), 'evento play-missing');
  assertEqual(game.toast, 'STREAM NON DISPONIBILE', 'toast esplicito');
});

test('jukebox, cambio brano e uscita', () => {
  const input = fakeInput();
  const game = createGame({ catalog: testCatalog(), audio: fakeAudio() });
  game.mode = 'world';
  game.player = createPlayer(9, 10, 'up');
  input.press('a');
  const opened = updateGame(game, input, 16);
  const panelEvent = opened.find((event) => event.type === 'panel');
  assertEqual(panelEvent.panel.kind, 'jukebox', 'tipo pannello');
  assertEqual(panelEvent.panel.queue.length, 4, 'un brano per release');

  input.press('right');
  const next = updateGame(game, input, 16);
  const updated = next.find((event) => event.type === 'panel');
  assertEqual(updated.panel.index, 1, 'indice avanzato');

  input.press('left');
  const back = updateGame(game, input, 16);
  assertEqual(back.find((event) => event.type === 'panel').panel.index, 0, 'indice tornato');
});

test('cambio schermata durante il passo', () => {
  const input = fakeInput();
  const game = createGame({ catalog: testCatalog(), audio: fakeAudio() });
  game.mode = 'world';
  game.player = createPlayer(19, 7, 'right');
  input.dir = 'right';
  const events = updateGame(game, input, 16);
  assert(events.some((event) => event.type === 'screen'), 'evento screen');
  assertEqual(game.screenIndex, 1, 'schermata a destra');
  assertEqual(game.label, 'PAR', 'etichetta hud');
  assertEqual(screenIndexOf(20, 7), 1, 'la cella di arrivo sta nella schermata di destra');
  assertEqual(game.player.moving, false, 'il passo viene completato subito');
});

test('ritorno al titolo e mute', () => {
  const input = fakeInput();
  const audio = fakeAudio();
  const game = createGame({ catalog: testCatalog(), audio });
  game.mode = 'world';
  input.press('mute');
  const muted = updateGame(game, input, 16);
  assert(muted.some((event) => event.type === 'toast' && event.text === 'AUDIO OFF'), 'toast del mute');
  input.press('back');
  const back = updateGame(game, input, 16);
  assertEqual(game.mode, 'title', 'back porta al titolo');
  assert(back.some((event) => event.type === 'mode' && event.mode === 'title'), 'evento mode title');
});

await testAsync('la logica non tocca il DOM', async () => {
  for (const file of ['js/game.js', 'js/world.js', 'js/player.js', 'js/catalog.js', 'js/licenses.js']) {
    const source = await readFile(file, 'utf8');
    assert(!/\bdocument\./.test(source), `${file} usa document`);
    assert(!/\bwindow\./.test(source), `${file} usa window`);
  }
});

await testAsync('gbc.html espone tutti gli id che ui.js cerca', async () => {
  const ui = await readFile('js/ui.js', 'utf8');
  const block = ui.match(/const ids = \[([\s\S]*?)\];/);
  assert(block, 'elenco degli id non trovato in ui.js');
  const ids = [...block[1].matchAll(/'([a-z0-9-]+)'/g)].map((match) => match[1]);
  assert(ids.length >= 15, `id dichiarati: ${ids.length}`);
  const html = await readFile('gbc.html', 'utf8');
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  assertEqual(missing.length, 0, `id mancanti in gbc.html: ${missing.join(', ')}`);
  assert(typeof createUI === 'function', 'createUI esportato');
  assert(html.includes('three.module.js'), 'import map di three.js');
  assert(html.includes('js/main.js'), 'script del gioco');
  assert(!/onclick=/i.test(html), 'niente gestori inline');
});

await testAsync('credits.html legge il manifest e non ha attribuzioni inventate', async () => {
  const html = await readFile('credits.html', 'utf8');
  assert(html.includes('assets/manifest.json'), 'la pagina legge il manifest');
  assert(html.includes('validateManifest'), 'la pagina valida il manifest');
  assert(html.includes('GPL-3.0'), 'Faircamp dichiarato come strumento non ridistribuito');
});

// ------------------------------------------------------- parser di Faircamp
test('parser di una pagina release Faircamp', () => {
  const html = `<!DOCTYPE html><html><head>
    <meta name="description" content="A sampler-based album">
    </head><body>
    <h1 class="release-title">Voyages</h1>
    <ol class="tracklist">
      <li class="track"><a href="/voyages/nature-design.mp3">1. Nature Design</a><span class="duration">5:18</span></li>
      <li class="track"><a href="/voyages/blip-blop-blues.mp3">2. Blip Blop Blues</a><span class="duration">5:26</span></li>
    </ol>
    <p>Release date: November 13, 2026</p>
    </body></html>`;
  const release = parseReleasePage(html, '/voyages/');
  assertEqual(release.title, 'Voyages', 'titolo');
  assertEqual(release.year, 2026, 'anno');
  assertEqual(release.description, 'A sampler-based album', 'descrizione');
  assertEqual(release.tracks.length, 2, 'tracce');
  assertEqual(release.tracks[0].title, 'Nature Design', 'titolo traccia');
  assertEqual(release.tracks[0].duration, 318, 'durata in secondi');
  assertEqual(release.tracks[0].stream, '/voyages/nature-design.mp3', 'stream');
  assertEqual(parseDuration('5:18'), 318, 'mm:ss');
  assertEqual(parseDuration('niente'), null, 'durata assente');
});

test('percorso di build in permalink', () => {
  assertEqual(permalinkFor('/tmp/build', '/tmp/build/index.html'), '/', 'radice');
  assertEqual(permalinkFor('/tmp/build', '/tmp/build/voyages/index.html'), '/voyages/', 'sottocartella');
  assertEqual(permalinkFor('build', 'build/teenage-furious/index.html'), '/teenage-furious/', 'altro prefisso');
});

test('il renderer 2D di riserva disegna dentro il framebuffer', () => {
  const rects = [];
  const ctx = {
    fillStyle: '',
    imageSmoothingEnabled: true,
    fillRect(x, y, w, h) { rects.push([x, y, w, h]); },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const renderer = create2dRenderer(canvas);
  const game = createGame({ catalog: testCatalog(), audio: fakeAudio() });
  assertEqual(canvas.width, W, 'larghezza del framebuffer');
  assertEqual(canvas.height, H, 'altezza del framebuffer');

  renderer.render(game);
  assert(rects.length > 2000, `pixel disegnati: ${rects.length}`);
  rects.forEach(([x, y]) => {
    assert(x >= 0 && x < W && y >= 0 && y < H, `pixel fuori schermo in ${x},${y}`);
  });

  // Cambiare schermata ridisegna tutto, non accumula.
  game.screenIndex = 1;
  const before = rects.length;
  renderer.render(game);
  assert(rects.length - before > 2000, 'la nuova schermata va ridisegnata');
  assertEqual(renderer.software, true, 'il renderer si dichiara software');
});


function fakeDom() {
  const nodes = new Map();
  class Node {
    constructor(tag = 'div') {
      this.tag = tag;
      this.children = [];
      this.className = '';
      this.textContent = '';
      this.hidden = false;
      this.dataset = {};
      this.listeners = 0;
    }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    addEventListener() { this.listeners += 1; }
  }
  const doc = {
    body: { dataset: {} },
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, new Node());
      return nodes.get(id);
    },
    createElement(tag) { return new Node(tag); },
    querySelectorAll() { return []; },
  };
  return { doc, node: (id) => nodes.get(id) };
}

test('il livello HTML mostra tracklist e dialoghi senza toccare il DOM vero', () => {
  const { doc, node } = fakeDom();
  const actions = [];
  const ui = createUI({ document: doc, onAction: (key) => actions.push(key) });
  const catalog = testCatalog();
  const release = catalog.releases[0];
  const game = createGame({ catalog, audio: fakeAudio() });
  refreshStats(game);

  ui.syncHud(game);
  assertEqual(node('hud-label').textContent, 'VIL', 'etichetta HUD');
  assertEqual(node('title-stats').textContent.includes('4 release'), true, 'statistiche nel titolo');

  game.mode = 'dialogue';
  ui.apply(game, [{ type: 'dialogue', speaker: 'ARTISTA', page: ['CIAO'], index: 1, pages: 3 }]);
  assertEqual(node('dialogue-speaker').textContent, 'ARTISTA', 'nome del relatore');
  assertEqual(node('dialogue-text').children.length, 1, 'una riga');
  assertEqual(node('dialogue-page').textContent, '2/3', 'contatore delle pagine');
  assertEqual(doc.body.dataset.mode, 'dialogue', 'modo sul body');

  game.mode = 'panel';
  ui.apply(game, [{ type: 'panel', panel: { kind: 'door', door: '1', release, pageUrl: 'https://tommasocroce.it/voyages/' } }]);
  assertEqual(node('panel-kicker').textContent, 'PORTA 1', 'etichetta porta');
  assertEqual(node('panel-title').textContent, 'Voyages', 'titolo release');
  assertEqual(node('panel-meta').textContent.includes('1 brani'), true, 'meta della release');
  const list = node('panel-body').children[0];
  assertEqual(list.tag, 'ol', 'tracklist come lista ordinata');
  assertEqual(list.children.length, 1, 'una traccia');
  assertEqual(list.children[0].children[2].textContent, '5:18', 'durata formattata');
  const actionsRow = node('panel-actions').children;
  assertEqual(actionsRow.length, 3, 'ascolta, sito, chiudi');
  assertEqual(actionsRow[1].href, 'https://tommasocroce.it/voyages/', 'link alla pagina vera');

  ui.apply(game, [{ type: 'toast', text: 'AUDIO OFF' }]);
  assertEqual(node('toast').textContent, 'AUDIO OFF', 'toast');
  assertEqual(node('toast').hidden, false, 'toast visibile');
});

await testAsync('ogni import relativo punta a un file che esiste', async () => {
  const dirs = ['js', 'js/station', 'scripts'];
  const problems = [];
  let checked = 0;
  for (const dir of dirs) {
    for (const name of await readdir(dir)) {
      if (!/\.(m?js)$/.test(name)) continue;
      const source = await readFile(`${dir}/${name}`, 'utf8');
      const specifiers = [
        ...source.matchAll(/from\s+'(\.\.?\/[^']+)'/g),
        ...source.matchAll(/import\('(\.\.?\/[^']+)'\)/g),
      ].map((match) => match[1]);
      for (const specifier of specifiers) {
        const candidate = resolve(dir, specifier);
        checked += 1;
        try {
          await access(candidate);
        } catch (error) {
          problems.push(`${dir}/${name} -> ${specifier}`);
        }
      }
    }
  }
  assert(checked > 30, `import controllati: ${checked}`);
  assertEqual(problems.length, 0, `import rotti: ${problems.join(', ')}`);
});

// ------------------------------------------------------- playlist M3U del sito
test('le playlist m3u danno gli stream nell ordine della tracklist', () => {
  const text = '\uFEFF#EXTM3U\r\n#EXTINF:318,Nature Design\r\nhttps://tommasocroce.it/voyages/nature-design.mp3\r\n#EXTINF:326,Blip\r\n/nope/blip.mp3\r\n\r\n';
  const urls = parseM3U(text, 'https://tommasocroce.it/voyages/playlist.m3u');
  assertEqual(urls.length, 2, 'due voci nella playlist');
  assertEqual(urls[0], 'https://tommasocroce.it/voyages/nature-design.mp3', 'URL assoluto invariato');
  assertEqual(urls[1], 'https://tommasocroce.it/nope/blip.mp3', 'URL relativo risolto sulla radice');

  const relative = parseM3U('1-a.mp3\n2-b.mp3\n', 'https://tommasocroce.it/voyages/playlist.m3u');
  assertEqual(relative[1], 'https://tommasocroce.it/voyages/2-b.mp3', 'relativo alla cartella della playlist');

  assertEqual(parseM3U('', 'https://x/').length, 0, 'playlist vuota');
  assertEqual(parseM3U('#EXTM3U\nfile:///etc/passwd', 'https://x/').length, 0, 'protocolli non http scartati');
  assertEqual(parseM3U('https://a/1.mp3\nhttps://a/1.mp3', '').length, 1, 'duplicati rimossi');

  assertEqual(playlistUrl('https://tommasocroce.it/', '/voyages/'), 'https://tommasocroce.it/voyages/playlist.m3u', 'URL della playlist');
  assertEqual(playlistUrl('https://tommasocroce.it', 'voyages'), 'https://tommasocroce.it/voyages/playlist.m3u', 'permalink senza barra finale');
});

test('gli stream entrano nel catalogo solo se il conteggio torna', () => {
  const catalog = testCatalog();
  const { catalog: next, report } = applyStreams(catalog, {
    '/backwards/': ['https://tommasocroce.it/backwards/paper-tide.mp3'],
    '/teenage-furious/': [
      'https://tommasocroce.it/teenage-furious/a.mp3',
      'https://tommasocroce.it/teenage-furious/b.mp3',
    ],
  });
  const backwards = next.releases.find((release) => release.permalink === '/backwards/');
  assertEqual(backwards.tracks[0].stream, 'https://tommasocroce.it/backwards/paper-tide.mp3', 'stream del brano');
  assertEqual(backwards.stream, 'https://tommasocroce.it/backwards/paper-tide.mp3', 'stream della release');

  const furious = next.releases.find((release) => release.permalink === '/teenage-furious/');
  assertEqual(furious.tracks[0].stream, null, 'conteggio diverso: resta null');
  const ambients = next.releases.find((release) => release.permalink === '/ambients/');
  assertEqual(ambients.stream, null, 'release senza playlist: resta null');

  assertEqual(catalog.releases[1].tracks[0].stream, null, 'il catalogo di partenza non viene mutato');
  assertEqual(report.map((row) => row.status).join(','), 'manca,ok,conteggio,manca', 'resoconto per release');
});

// ----------------------------------------------------------------- negozio
// Una cella della prima fila di una stanza: ha sempre muro a nord, e' il posto
// giusto per provare che il corpo non attraversa le pareti.
function northWallCell() {
  for (const room of STATION_ROOMS) {
    for (let x = room.cells.x0 + 1; x < room.cells.x1; x += 1) {
      const y = room.cells.y0;
      if (!stationOpenCell(x, y - 1) && stationOpenCell(x - 1, y) && stationOpenCell(x + 1, y)) {
        return { x, y };
      }
    }
  }
  return null;
}

test('la pianta e generata, non disegnata a mano', () => {
  const problems = validateStation();
  assertEqual(problems.length, 0, `problemi nella pianta: ${problems.join(', ')}`);

  assert(STATION_ROOMS.length >= 8, `stanze generate: ${STATION_ROOMS.length}`);
  assert(STATION_ROOMS.length <= 24, `stanze non troppe: ${STATION_ROOMS.length}`);
  const themes = new Set(STATION_ROOMS.map((room) => room.theme.id));
  assert(themes.size >= 6, `ambienti diversi: ${themes.size}`);

  const shop = STATION_ROOMS.find((room) => room.theme.id === 'shop');
  assert(shop, 'il negozio e una delle stanze');
  assert(
    Math.hypot(STATION_SPAWN.x - shop.center.x, STATION_SPAWN.z - shop.center.z) < 12,
    'si parte dentro il negozio',
  );
  assert(stationOpenCell(Math.floor(STATION_SPAWN.x / STATION_CELL), Math.floor(STATION_SPAWN.z / STATION_CELL)), 'partenza calpestabile');

  assertEqual(STATION_DOORS.length, STATION_ROOMS.length - 1, 'una porta per ogni taglio');
  assert(WALL_CELLS.length > 80, `celle di muro: ${WALL_CELLS.length}`);
  assertEqual(STATION_TERMINALS.length, STATION_WINGS + 3, 'un espositore per release, piu giradischi, targa e porta chiusa');
  assertEqual(STATION_TERMINALS.filter((item) => item.kind === 'release').length, STATION_WINGS, 'una release per espositore');
  assert(STATION_TERMINALS.filter((terminal) => terminal.kind === 'release').every((terminal) => terminal.room !== shop.id), 'le release stanno nelle loro sale, non nel negozio');
  assert(STATION_TERMINALS.filter((terminal) => terminal.kind !== 'release').every((terminal) => terminal.room === shop.id || terminal.kind === 'sealed'), 'giradischi e targa restano nel negozio');
  assert(LIGHTS.length >= STATION_ROOMS.length, 'almeno una luce per stanza');
  assertEqual(STATION_RES.w, 320, 'larghezza interna');
  assertEqual(STATION_RES.h, 240, 'altezza interna');
  assertEqual(STATION_CELL, 3.2, 'lato di cella');
});

test('la stessa radice rifa lo stesso percorso, e le porte uniscono stanze diverse', () => {
  const a = generateRoute({ seed: 1234, wings: 4 });
  const b = generateRoute({ seed: 1234, wings: 4 });
  assertEqual(JSON.stringify(a.rooms), JSON.stringify(b.rooms), 'stanze riproducibili');
  assertEqual(JSON.stringify(a.doors), JSON.stringify(b.doors), 'porte riproducibili');
  assertEqual(JSON.stringify(a.order), JSON.stringify(b.order), 'ordine di cammino riproducibile');
  const other = generateRoute({ seed: 4321, wings: 4 });
  assert(JSON.stringify(a.rooms) !== JSON.stringify(other.rooms), 'radice diversa, pianta diversa');

  const owner = new Map();
  a.rooms.forEach((room) => {
    for (let y = room.cells.y0; y <= room.cells.y1; y += 1) {
      for (let x = room.cells.x0; x <= room.cells.x1; x += 1) owner.set(`${x},${y}`, room.id);
    }
  });

  a.doors.forEach((door) => {
    const ids = new Set();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const id = owner.get(`${door.x + dx},${door.y + dy}`);
      if (id) ids.add(id);
    });
    assertEqual(ids.size, 2, `porta ${door.x},${door.y} non unisce due stanze`);
    assertEqual(owner.has(`${door.x},${door.y}`), false, `porta ${door.x},${door.y} dentro una stanza`);
  });

  // Dalla prima stanza si arriva a tutte le altre passando solo per le porte.
  const open = new Set(owner.keys());
  a.doors.forEach((door) => open.add(`${door.x},${door.y}`));
  const first = `${a.rooms[0].cells.x0},${a.rooms[0].cells.y0}`;
  const seen = new Set([first]);
  const queue = [first];
  while (queue.length) {
    const [x, y] = queue.shift().split(',').map(Number);
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
      const key = `${x + dx},${y + dy}`;
      if (seen.has(key) || !open.has(key)) return;
      seen.add(key);
      queue.push(key);
    });
  }
  const unreachable = a.rooms.filter((room) => !seen.has(`${room.cells.x0},${room.cells.y0}`));
  assertEqual(unreachable.length, 0, `stanze irraggiungibili: ${unreachable.map((room) => room.id).join(', ')}`);
});

await testAsync('il percorso attraversa lo stesso numero di ali delle release del catalogo', async () => {
  const catalog = JSON.parse(await readFile('data/catalog.json', 'utf8'));
  assertEqual(STATION_WINGS, catalog.releases.length, 'ali uguali alle release');
  assertEqual(RELEASE_COUNT, catalog.releases.length, 'wings.js allineato al catalogo');

  // Una sala d'ascolto per release, una porta chiusa in fondo, e abbastanza
  // stanze di avvicinamento fra una sala e la successiva.
  const listening = STATION_ROOMS.filter((room) => room.role === 'ascolto');
  assertEqual(listening.length, STATION_WINGS, 'una sala d ascolto per release');
  const walk = [...STATION_ROOMS].sort((a, b) => a.walk - b.walk);
  assertEqual(walk[0].role, 'shop', 'si entra dal negozio');
  assert(walk[walk.length - 1].sealed, 'l ultima stanza e quella della porta chiusa');
  assert(STATION_SEALED, 'la porta chiusa esiste');

  let previous = 0;
  walk.filter((room) => room.role === 'ascolto').forEach((room) => {
    assert(room.walk - previous >= 2, `troppo poca strada prima di ${room.id}: ${room.walk - previous} stanze`);
    assert(!room.corridor, `${room.id}: sala d ascolto dentro un corridoio`);
    previous = room.walk;
  });

  // Corridoi: bassi, stretti, con un tema da corridoio. Sono la pausa fra una
  // sala e l'altra, e prima non esistevano.
  const corridors = walk.filter((room) => room.corridor);
  assert(corridors.length >= 4, 'il percorso deve avere corridoi');
  corridors.forEach((room) => {
    assert(room.theme.low, `${room.id}: ${room.theme.id} non e un ambiente da corridoio`);
    assert(room.height <= 3.7, `${room.id}: corridoio alto ${room.height.toFixed(1)} m`);
    assert(room.rect.z1 - room.rect.z0 <= 3.3 || room.rect.x1 - room.rect.x0 <= 3.3, `${room.id}: corridoio largo`);
  });

  // Proporzioni: una stanza non deve essere un capannone, largo venti metri con
  // il soffitto a due. Il rapporto fra soffitto e lato corto deve stare sopra un
  // quarto.
  STATION_ROOMS.forEach((room) => {
    if (room.outdoor) return;
    const side = Math.min(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0);
    assert(room.height / side >= 0.25, `${room.id}: lato corto ${side.toFixed(1)} m, soffitto ${room.height.toFixed(1)} m`);
  });

  // All'aperto: niente soffitto, parapetto basso, nebbia piu' rada. Il cortile
  // si attraversa per lungo, da una porta all'altra, ed e' li' che si vede la
  // stanza successiva arrivare dalla nebbia invece di comparire.
  const outdoors = walk.filter((room) => room.outdoor);
  assert(outdoors.length >= 1, 'manca un ambiente all aperto');
  outdoors.forEach((room) => {
    assert(room.ceiling === false, `${room.id}: stanza all aperto con soffitto`);
    assert(room.theme.outdoor, `${room.id}: tema ${room.theme.id} non da esterno`);
    assert(!room.corridor, `${room.id}: un cortile non e un corridoio`);
    assert(room.releaseSlot === null, `${room.id}: una sala d ascolto all aperto`);
    assert(room.height >= 2.4 && room.height <= 3.7, `${room.id}: parapetto ${room.height.toFixed(1)} m`);
    assert(room.theme.fog && room.theme.fog.density < FOG_DENSITY, `${room.id}: nebbia non piu rada della stanza chiusa`);
    const span = room.rect.x1 - room.rect.x0;
    assert(span > 60, `${room.id}: cortile lungo ${span.toFixed(0)} m`);
    assert(span > (room.rect.z1 - room.rect.z0) * 3, `${room.id}: il cortile non si attraversa per lungo`);
  });
  // Ogni tema esterno ha la sua nebbia, piu' rada di quella dei locali chiusi.
  assert(OUTDOOR_THEMES.length >= 3, `esterni: ${OUTDOOR_THEMES.length}`);
  OUTDOOR_THEMES.forEach((theme) => {
    assert(theme.outdoor, `${theme.id}: non marcato esterno`);
    assert(theme.fog && theme.fog.density < FOG_DENSITY, `${theme.id}: nebbia ${theme.fog && theme.fog.density}`);
    assert(theme.fog.density > 0.004, `${theme.id}: nebbia troppo rada, si vede il bordo del mondo`);
    assert(theme.height >= 2.4 && theme.height <= 3.7, `${theme.id}: parapetto ${theme.height} m`);
  });
  // I parapetti esistono e stanno in piedi: alti come il cortile, non come il
  // muro. Una cella che tocca anche un locale chiuso resta un muro vero, ed e'
  // la facciata dell'edificio da cui si esce.
  assert(LOW_WALLS.length >= 4, `parapetti: ${LOW_WALLS.length}`);
  LOW_WALLS.forEach((cell) => {
    assert(cell.height < WALL_HEIGHT, `parapetto ${cell.x},${cell.y} alto come un muro`);
    assert(wallHeightAt(cell.x, cell.y) === cell.height, `altezza del muro ${cell.x},${cell.y} incoerente`);
  });
  assertEqual(wallHeightAt(STATION_SEALED.cell.x, STATION_SEALED.cell.y), WALL_HEIGHT, 'la porta chiusa sta su un muro vero');

  // La vasca e' una vasca: profonda, con l'acqua sotto il pavimento.
  const basins = STATION_ROOMS.filter((room) => room.basin);
  assert(basins.length >= 1, 'manca la piscina');
  basins.forEach((room) => {
    assert(room.basin.depth >= 1.2, `${room.id}: vasca profonda ${room.basin.depth} m`);
    assert(room.basin.water < -0.2, `${room.id}: acqua a filo del pavimento`);
    assert(room.basin.x1 - room.basin.x0 >= 4, `${room.id}: vasca larga ${(room.basin.x1 - room.basin.x0).toFixed(1)} m`);
  });
  assert(STATION_STATS.metres > 300, `percorso lungo abbastanza: ${STATION_STATS.metres} m`);

  // Il numero di ali dipende dai dati, non dal codice: piu' release, piu'
  // stanze, e la griglia cresce quando serve.
  assertEqual(roomsNeeded(4), 1 + 4 * (ROUTE.approach + 1) + ROUTE.tail, 'stanze per quattro release');
  assert(roomsNeeded(9) > roomsNeeded(4), 'piu release, piu stanze');
  assert(gridFor(4) <= gridFor(12), 'la griglia cresce con la discografia');
  assertEqual(gridFor(1), 33, 'con una release basta la griglia piccola');
  assert(bandCapacity(33) >= roomsNeeded(4), 'la griglia scelta contiene le stanze');
  const future = generateRoute({ seed: 99, wings: 7 });
  assertEqual(future.releaseRooms.length, 7, 'sette ali, sette sale');
  // Piu' release, piu' ali, piu' uscite: con sette release le fasce all'aperto
  // sono due, e nessuna e' l'ultima del percorso (la porta chiusa sta su un
  // muro). Il numero di stanze al chiuso non cambia per colpa dei cortili.
  const outdoorsFuture = future.rooms.filter((room) => room.outdoor);
  assert(outdoorsFuture.length >= 1, `cortili con sette release: ${outdoorsFuture.length}`);
  const later = generateRoute({ seed: 99, wings: 12 });
  assert(later.rooms.filter((room) => room.outdoor).length >= 2, 'con dodici release i cortili sono due');
  assertEqual(later.releaseRooms.length, 12, 'dodici ali, dodici sale');
  assertEqual(later.rooms.filter((room) => !room.outdoor).length >= roomsNeeded(12), true, 'stanze al chiuso per dodici release');
  assertEqual(future.rooms.filter((room) => !room.outdoor).length >= roomsNeeded(7), true, 'stanze al chiuso sufficienti');
  const lastFuture = future.rooms[future.order[future.order.length - 1]];
  assertEqual(lastFuture.outdoor === undefined || lastFuture.outdoor === false, true, 'la porta chiusa non finisce all aperto');
  future.doors.forEach((door) => {
    assertEqual([door.between[0], door.between[1]].every((index) => future.rooms[index]), true, 'porta su stanze esistenti');
  });
  assert(future.rooms.length >= roomsNeeded(7), 'stanze sufficienti per sette release');
  // Le sale si scelgono fra le stanze larghe, in ordine di cammino.
  const halls = future.order
    .map((roomIndex, position) => (future.rooms[roomIndex].corridor || position === 0 ? null : position))
    .filter((position) => position !== null);
  const positions = releasePositions(halls, 7);
  assertEqual(new Set(positions).size, 7, 'sale in stanze diverse');
  assert(positions.every((at, index) => index === 0 || at > positions[index - 1]), 'sale in ordine di cammino');
  positions.forEach((at) => {
    assert(!future.rooms[future.order[at]].corridor, `sala ${at}: in un corridoio`);
  });
});


test('gli arredi stanno addosso ai muri, non in mezzo alla stanza', () => {
  const furniture = STATION_PROPS.filter((prop) => ['records', 'desk', 'bench', 'shelfRow', 'locker', 'seats'].includes(prop.kind));
  assert(furniture.length > 12, `pochi mobili a muro: ${furniture.length}`);
  furniture.forEach((prop) => {
    const room = STATION_ROOMS.find((entry) => entry.id === prop.room);
    const cos = Math.abs(Math.cos(prop.yaw));
    const sin = Math.abs(Math.sin(prop.yaw));
    const half = (prop.side === 'w' || prop.side === 'e')
      ? (cos * prop.width + sin * prop.depth) / 2
      : (sin * prop.width + cos * prop.depth) / 2;
    const face = prop.side === 'w' || prop.side === 'e' ? prop.x : prop.z;
    const wallLine = prop.side === 'w' ? room.rect.x0
      : prop.side === 'e' ? room.rect.x1
        : prop.side === 'n' ? room.rect.z0 : room.rect.z1;
    const gap = Math.abs(Math.abs(face - wallLine) - half);
    assert(gap < 0.12, `${prop.kind} in ${prop.room}: ${gap.toFixed(2)} m dal muro`);
  });
});

test('gli arredi sono solidi, le porte hanno le spalle', () => {
  // Il centro di un mobile non si calpesta: prima si attraversava tutto.
  ['records', 'desk', 'bench', 'locker', 'shelfRow', 'freezer'].forEach((kind) => {
    STATION_PROPS.filter((prop) => prop.kind === kind).forEach((prop) => {
      assert(!pointFree(prop.x, prop.z), `${kind} in ${prop.room} attraversabile`);
    });
  });

  // Le spalle restringono la porta: il centro della cella resta libero, i due
  // lati no.
  assert(STATION_CHEEKS.length >= STATION_DOORS.length * 2, 'una spalla per lato di ogni porta');
  STATION_DOORS.forEach((door) => {
    const half = STATION_CELL / 2;
    assert(pointFree(door.x, door.z), `porta ${door.x},${door.z}: passaggio chiuso`);
    const sideA = door.axis === 'x' ? { x: door.x, z: door.z - half + 0.3 } : { x: door.x - half + 0.3, z: door.z };
    const sideB = door.axis === 'x' ? { x: door.x, z: door.z + half - 0.3 } : { x: door.x + half - 0.3, z: door.z };
    assert(!pointFree(sideA.x, sideA.z) && !pointFree(sideB.x, sideB.z), `porta ${door.x},${door.z}: spalle non solide`);
  });

  // E la vasca non si attraversa.
  STATION_ROOMS.filter((room) => room.basin).forEach((room) => {
    const b = room.basin;
    assert(!pointFree((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), `${room.id}: si cammina sull'acqua`);
  });
  assert(STATION_SOLIDS.length > 40, `pochi ingombri: ${STATION_SOLIDS.length}`);
});

test('il corpo non attraversa i muri e scivola lungo le pareti', () => {
  const cell = northWallCell();
  assert(cell, 'c e almeno una parete a nord');
  const start = { x: (cell.x + 0.5) * STATION_CELL, z: (cell.y + 0.5) * STATION_CELL };
  const wallZ = cell.y * STATION_CELL;

  assert(canStand(start.x, start.z), 'il punto di partenza e calpestabile');
  assertEqual(stationOpenCell(0, 0), false, 'l angolo della griglia e muro');
  assertEqual(canStand(1.6, 1.6), false, 'dentro un muro non si sta');

  const viewer = createViewer({ x: start.x, z: start.z, yaw: 0 });
  let minZ = viewer.z;
  for (let i = 0; i < 200; i += 1) {
    stepViewer(viewer, { forward: 1 }, 0.05);
    assert(canStand(viewer.x, viewer.z), `passo ${i}: posizione dentro un muro`);
    minZ = Math.min(minZ, viewer.z);
  }
  assert(minZ > wallZ, `il muro regge, z minima ${minZ.toFixed(2)}`);

  // Passo diagonale contro la parete nord: deve fermarsi e scivolare, non incastrarsi.
  const slider = createViewer({ x: start.x, z: start.z, yaw: -Math.PI / 4 });
  for (let i = 0; i < 40; i += 1) {
    stepViewer(slider, { forward: 1 }, 0.05);
    assert(canStand(slider.x, slider.z), `diagonale, passo ${i}: dentro un muro`);
  }
  assert(slider.z > wallZ, `diagonale: il muro regge, z ${slider.z.toFixed(2)}`);
  assert(Math.abs(slider.x - start.x) > 0.3, `diagonale: scivola lungo il muro, x ${slider.x.toFixed(2)}`);
});

test('shift fa correre quasi il doppio, e il muro ferma anche chi corre', () => {
  assert(STATION_KEYS.run.includes('Shift'), 'Shift e un tasto di corsa');
  assert(RUN > 1.4 && RUN < 2.4, `moltiplicatore di corsa plausibile: ${RUN}`);

  const start = { ...STATION_SPAWN, yaw: Math.PI / 2 };
  function travel(speedMul, frames) {
    const viewer = createViewer(start);
    const from = { x: viewer.x, z: viewer.z };
    for (let i = 0; i < frames; i += 1) stepViewer(viewer, { forward: 1, speedMul }, 0.05);
    return { distance: Math.hypot(viewer.x - from.x, viewer.z - from.z), viewer };
  }

  const walked = travel(1, 20);
  const ran = travel(RUN, 20);
  assert(ran.distance / walked.distance > 1.4, `corsa piu veloce del passo: ${(ran.distance / walked.distance).toFixed(2)}x`);
  assert(ran.distance / walked.distance < 2.4, `corsa non sproporzionata: ${(ran.distance / walked.distance).toFixed(2)}x`);
  assert(Math.abs(ran.viewer.speed - WALK * RUN) < 0.12, `regime di corsa a ${ran.viewer.speed.toFixed(2)} m/s`);

  // Correggere la rotta a tutta velocita' non deve far passare il muro nord.
  const cell = northWallCell();
  const sprinter = createViewer({ x: (cell.x + 0.5) * STATION_CELL, z: (cell.y + 0.5) * STATION_CELL, yaw: 0 });
  let maxSpeed = 0;
  for (let i = 0; i < 120; i += 1) {
    stepViewer(sprinter, { forward: 1, speedMul: RUN }, 0.05);
    maxSpeed = Math.max(maxSpeed, sprinter.speed);
    assert(canStand(sprinter.x, sprinter.z), `corsa, passo ${i}: dentro il muro`);
  }
  assert(maxSpeed > WALK * 1.6, `velocita massima raggiunta: ${maxSpeed.toFixed(2)}`);
  assert(sprinter.z > cell.y * STATION_CELL, `il muro tiene anche correndo: z ${sprinter.z.toFixed(2)}`);
});

test('il dondolio della testa cresce con la velocita', () => {
  const slow = { x: 0, z: 0, eyeY: 1.62, bob: Math.PI / 2, speed: 0 };
  const fast = { x: 0, z: 0, eyeY: 1.62, bob: Math.PI / 2, speed: WALK * RUN };
  const slowRise = eyePosition(slow).y - slow.eyeY;
  const fastRise = eyePosition(fast).y - fast.eyeY;
  assert(slowRise > 0 && fastRise > 0, 'la testa sale mentre si cammina');
  assert(fastRise > slowRise * 1.5, `corsa piu marcata: ${fastRise.toFixed(3)} contro ${slowRise.toFixed(3)}`);
});

test('ogni terminale si legge da davanti e non da dietro', () => {
  const viewer = createViewer(STATION_SPAWN);
  STATION_TERMINALS.forEach((terminal) => {
    assert(standBefore(viewer, terminal.id, 1.4), `${terminal.label}: posto davanti non calpestabile`);
    const focus = focusTerminal(viewer);
    assert(focus, `${terminal.label}: niente in focus`);
    assertEqual(focus.id, terminal.id, `${terminal.label}: focus sul terminale sbagliato`);
    assert(focus.distance < FOCUS, `${terminal.label}: distanza oltre il limite`);
    viewer.yaw += Math.PI;
    assertEqual(focusTerminal(viewer), null, `${terminal.label}: si legge anche girandosi`);
  });
});

test('gli arredi stanno dentro la stanza e non sui punti di lettura', () => {
  assert(STATION_PROPS.length >= 30, `arredi generati: ${STATION_PROPS.length}`);
  assert(STATION_PROPS.filter((prop) => prop.kind === 'records').length >= 2, 'il negozio ha i suoi espositori');
  assert(STATION_PROPS.filter((prop) => prop.kind === 'sign').every((prop) => prop.text && prop.text.length > 3), 'ogni insegna ha un testo');

  STATION_PROPS.forEach((prop) => {
    const room = STATION_ROOMS.find((item) => item.id === prop.room);
    assert(room, `arredo ${prop.kind} senza stanza`);
    const rect = roomRect(room);
    const cos = Math.abs(Math.cos(prop.yaw));
    const sin = Math.abs(Math.sin(prop.yaw));
    const halfX = (cos * prop.width + sin * prop.depth) / 2;
    const halfZ = (sin * prop.width + cos * prop.depth) / 2;
    assert(prop.x - halfX >= rect.x0 - 0.6 && prop.x + halfX <= rect.x1 + 0.6, `arredo ${prop.kind} fuori in x da ${prop.room}`);
    assert(prop.z - halfZ >= rect.z0 - 0.6 && prop.z + halfZ <= rect.z1 + 0.6, `arredo ${prop.kind} fuori in z da ${prop.room}`);
    STATION_TERMINALS.forEach((terminal) => {
      assert(
        Math.hypot(prop.x - terminal.standX, prop.z - terminal.standZ) > 1.0,
        `arredo ${prop.kind} addosso a ${terminal.id}`,
      );
    });
  });
});

await testAsync('il brano di apertura e uno stream vero del catalogo', async () => {
  const raw = JSON.parse(await readFile('data/catalog.json', 'utf8'));
  const streams = raw.releases
    .flatMap((release) => (release.tracks || []).map((track) => track.stream))
    .filter(Boolean);
  assert(streams.includes(OPENING_TRACK.url), 'l URL del brano di apertura non e nel catalogo');
  assert(OPENING_TRACK.url.startsWith('https://tommasocroce.it/'), 'il brano arriva dal sito');
  assertEqual(OPENING_TRACK.loop, true, 'il brano di apertura va in loop');
  assert(OPENING_TRACK.label.includes('Paper Tide'), 'etichetta del brano di apertura');
});

test('il brano di apertura passa loop e volume all elemento audio, e il mute lo ferma', () => {
  const created = [];
  class FakeAudio {
    constructor(url) {
      this.src = url;
      this.paused = true;
      this.loop = false;
      this.volume = 1;
      created.push(this);
    }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    addEventListener() {}
  }
  const audio = createStationAudio({ Audio: FakeAudio });
  assertEqual(audio.play(OPENING_TRACK.url, { loop: true, volume: 0.7 }), true, 'play accettato');
  assertEqual(created[0].loop, true, 'il loop arriva all elemento audio');
  assertEqual(created[0].volume, 0.7, 'il volume arriva all elemento audio');
  assertEqual(audio.paused, false, 'la traccia risulta in riproduzione');

  audio.setMuted(true);
  assertEqual(audio.paused, true, 'il mute ferma la traccia');
  assertEqual(audio.play(OPENING_TRACK.url, { loop: true }), false, 'da muto non riparte');
});

await testAsync('la scena riceve three da main.js, che prova due CDN e dice cosa e fallito', async () => {
  const scene = await readFile('js/station/scene.js', 'utf8');
  assert(!/from 'three'/.test(scene), 'scene.js importa ancora three come modulo nudo');
  assert(scene.includes('installThree'), 'manca il punto in cui la scena riceve three');

  const main = await readFile('js/station/main.js', 'utf8');
  assert(main.includes('unpkg.com/three'), 'manca il primo CDN');
  assert(main.includes('cdn.jsdelivr.net/npm/three'), 'manca il secondo CDN');
  assert(main.includes('createScene(canvas, { bySlot, three })'), 'three non viene passato a createScene');
  assert(main.includes('describe('), 'gli errori non vengono mostrati per esteso');
  assert(main.includes('OPENING_TRACK'), 'main.js non conosce il brano di apertura');
});

test('i pannelli del negozio mostrano il catalogo', () => {
  const { doc, node } = fakeDom();
  const played = [];
  const hud = createHud({ document: doc, onPlay: (url) => played.push(url) });
  const catalog = testCatalog();
  const release = catalog.releases[1];
  const terminal = STATION_TERMINALS.find((item) => item.kind === 'release');

  hud.setStatus('4 release / 1 brani');
  assertEqual(node('station-status').textContent, '4 release / 1 brani', 'stato in alto');
  hud.setRoom('PISCINA COPERTA');
  assertEqual(node('station-room').textContent, 'PISCINA COPERTA', 'stanza corrente in alto');
  hud.setPrompt('ESPOSITORE 1 / E PER LEGGERE');
  assertEqual(node('station-prompt').hidden, false, 'prompt visibile');

  const panel = hud.openTerminal(terminal, { catalog, release });
  assertEqual(panel.kind, 'release', 'pannello release');
  assertEqual(node('panel').hidden, false, 'pannello aperto');
  assertEqual(node('panel-kicker').textContent, terminal.label, 'etichetta del modulo');
  assertEqual(node('panel-title').textContent, release.title, 'titolo della release');
  assertEqual(node('panel-meta').textContent.includes('1 brani'), true, 'meta con i brani');
  const body = node('panel-body').children[0];
  assertEqual(body.className, 'release-body', 'corpo della release');
  const list = body.children[0];
  assertEqual(list.tag, 'ol', 'tracklist come lista ordinata');
  assertEqual(list.children[0].children[1].textContent, release.tracks[0].title, 'titolo traccia');
  assertEqual(list.children[0].children[2].textContent, formatTime(release.tracks[0].duration), 'durata');
  const actions = node('panel-actions').children;
  assertEqual(actions.length, 4, 'ascolta, sito, tracklist, chiudi');
  assertEqual(actions[0].disabled, true, 'senza stream il pulsante e spento');
  assertEqual(actions[1].href, 'https://tommasocroce.it/backwards/', 'link alla pagina vera');

  // Con uno stream disponibile il pulsante si accende.
  hud.openTerminal(terminal, { catalog, release: catalog.releases[0] });
  assertEqual(node('panel-actions').children[0].disabled, false, 'con lo stream il pulsante e attivo');

  const radio = STATION_TERMINALS.find((item) => item.kind === 'radio');
  hud.openTerminal(radio, { catalog });
  assertEqual(node('panel-title').textContent, 'GIRADISCHI', 'pannello radio');
  assertEqual(node('panel-body').children[0].tag, 'ul', 'elenco radio');

  const plaque = STATION_TERMINALS.find((item) => item.kind === 'credits');
  hud.openTerminal(plaque, { catalog });
  assertEqual(node('panel-title').textContent, 'LA BOTTEGA', 'pannello placca');
  assertEqual(node('panel-actions').children[0].href, 'credits.html', 'link ai credits');

  assertEqual(hud.close(), true, 'chiusura');
  assertEqual(node('panel').hidden, true, 'pannello nascosto');
  assertEqual(doc.body.dataset.mode, 'station', 'modo tornato al negozio');
  assertEqual(played.length, 0, 'niente audio senza clic');
});

await testAsync('ogni arredo generato ha un disegno, e ogni tema un arredo che esiste', async () => {
  const scene = await readFile('js/station/scene.js', 'utf8');
  const drawn = new Set([...scene.matchAll(/prop\.kind === '([a-zA-Z]+)'/g)].map((match) => match[1]));
  const used = new Set(STATION_PROPS.map((prop) => prop.kind));
  used.forEach((kind) => assert(drawn.has(kind), `arredo ${kind} senza disegno in scena`));

  const { THEMES } = await import('../js/station/themes.js');
  const { PROP_SIZES } = await import('../js/station/world.js');
  THEMES.forEach((theme) => {
    assert(theme.label && theme.pattern, `tema ${theme.id} incompleto`);
    theme.props.forEach((kind) => assert(PROP_SIZES[kind], `tema ${theme.id}: arredo ${kind} senza misure`));
  });
  const listening = THEMES.find((theme) => theme.id === 'ascolto');
  assert(listening, 'manca il tema della sala d ascolto');
  assertEqual(STATION_PROPS.filter((prop) => prop.kind === 'sign' && prop.text === 'PROSSIMA USCITA').length, 1, 'la targa della porta chiusa');
});

test('la porta chiusa racconta la prossima uscita e cosa manca alla pianta', () => {
  const { doc, node } = fakeDom();
  const hud = createHud({ document: doc });
  const catalog = testCatalog();
  const terminal = STATION_TERMINALS.find((item) => item.kind === 'sealed');
  assert(terminal, 'il negozio ha una porta chiusa');

  // Percorso piu' corto del catalogo: due release fuori pianta, elencate.
  const panel = hud.openTerminal(terminal, { catalog, wings: 2 });
  assertEqual(panel.kind, 'sealed', 'pannello della porta chiusa');
  assertEqual(node('panel-title').textContent, 'PROSSIMA USCITA', 'titolo');
  assert(node('panel-meta').textContent.includes(`${catalog.releases.length} release`), 'meta con il catalogo');
  const body = node('panel-body').children[0];
  const html = JSON.stringify(body, (key, value) => value);
  const pending = catalog.releases.slice(2).map((release) => release.title);
  pending.forEach((title) => assert(html.includes(title), `manca ${title} fra le release fuori pianta`));
  assert(html.includes('rifare la build'), 'non dice come allungare il percorso');
  assertEqual(node('panel-actions').children[1].textContent, 'CHIUDI', 'si chiude');

  // Percorso lungo quanto il catalogo: niente da segnalare.
  const full = hud.openTerminal(terminal, { catalog, wings: catalog.releases.length });
  assert(!JSON.stringify(full.body).includes('rifare la build'), 'con la pianta completa non chiede la build');
  hud.close();
});

await testAsync('wings.js e la build dicono lo stesso numero di release del catalogo', async () => {
