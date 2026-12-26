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
import { parsePlaylist, buildCatalog, parseInfo } from './catalog-from-m3u.mjs';
import {
  SPAWN as STATION_SPAWN, ROOMS as STATION_ROOMS,
  WALL_CELLS, LIGHTS, PROPS as STATION_PROPS, DOORS as STATION_DOORS, validateStation,
  isOpenCell as stationOpenCell, roomRect, roomAt as stationRoomAt,
  STATS as STATION_STATS, SEALED as STATION_SEALED, WINGS as STATION_WINGS,
  DOOR_CHEEKS as STATION_CHEEKS, SOLIDS as STATION_SOLIDS, pointFree,
  LOW_WALLS, wallHeightAt, WALL_HEIGHT, EXIT as STATION_EXIT,
} from '../js/station/world.js';
import { OUTDOOR_THEMES } from '../js/station/themes.js';
import { generateRoute } from '../js/station/layout.js';
import { ROUTE, roomsNeeded, gridFor, bandCapacity } from '../js/station/plan.js';
import {
  createViewer, stepViewer, focusExit, standBeforeExit, canStand, eyePosition,
} from '../js/station/sim.js';
import { createHud } from '../js/station/hud.js';
import { createStationAudio } from '../js/station/audio.js';
import { createPlaylist, playableTracks, toM3U, m3uFileName, shuffle } from '../js/station/playlist.js';
import {
  RES as STATION_RES, CELL as STATION_CELL, SHOP, KEYS as STATION_KEYS, WALK, RUN, FOG_DENSITY, EXIT_REACH,
} from '../js/station/config.js';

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
  assertEqual(catalog.releases.length, 59, 'release nel catalogo');
  assert(catalog.releases.every((release) => release.permalink.startsWith('/')), 'permalink assoluti');
  assertEqual(totalTracks(catalog), 289, 'brani nel catalogo');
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
      // Solo gli import veri, cioe' le righe che cominciano con import o export:
      // il testo "from './x.js'" dentro una stringa (per esempio una prova che
      // controlla il sorgente di un altro file) non e' un import di questo.
      const specifiers = [
        ...source.matchAll(/^\s*(?:import|export)[^'"]*?from\s+'(\.\.?\/[^']+)'/gm),
        ...source.matchAll(/^\s*import\s+'(\.\.?\/[^']+)'/gm),
        ...source.matchAll(/^\s*[^/\n]*\bimport\(\s*'(\.\.?\/[^']+)'\s*\)/gm),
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

  assert(STATION_ROOMS.length >= 12, `stanze generate: ${STATION_ROOMS.length}`);
  assert(STATION_ROOMS.length <= 40, `stanze non troppe: ${STATION_ROOMS.length}`);
  const themes = new Set(STATION_ROOMS.map((room) => room.theme.id));
  assert(themes.size >= 8, `ambienti diversi: ${themes.size}`);

  const shop = STATION_ROOMS.find((room) => room.theme.id === 'shop');
  assert(shop, 'il negozio e una delle stanze');
  assertEqual(shop.walk, 0, 'il negozio e la prima stanza del percorso');
  assert(STATION_SPAWN, 'la partenza esiste');
  assert(pointFree(STATION_SPAWN.x, STATION_SPAWN.z), 'si parte in un punto calpestabile');

  // Il percorso entra, esce all'aperto e rientra: senza un cortile non ci
  // sarebbe nessun posto in cui il soffitto manca.
  assert(STATION_ROOMS.some((room) => room.outdoor), 'manca un ambiente all aperto');
  assert(STATION_ROOMS.some((room) => room.corridor), 'manca un corridoio');

  // L'uscita: una porta sul muro esterno, davanti alla quale ci si mette.
  assertEqual(STATION_EXIT.id, 'uscita', 'l uscita ha un id');
  assert(!stationOpenCell(STATION_EXIT.cell.x, STATION_EXIT.cell.y), 'la porta e muro, non passaggio');
  assert(pointFree(STATION_EXIT.standX, STATION_EXIT.standZ), 'davanti alla porta ci si sta in piedi');
  assertEqual(wallHeightAt(STATION_EXIT.cell.x, STATION_EXIT.cell.y), WALL_HEIGHT, 'la porta sta su un muro vero');
});

test('la stessa radice rifa lo stesso percorso, e le porte uniscono stanze diverse', () => {
  const a = generateRoute({ seed: 1234 });
  const b = generateRoute({ seed: 1234 });
  assertEqual(JSON.stringify(a.rooms), JSON.stringify(b.rooms), 'stanze riproducibili');
  assertEqual(JSON.stringify(a.doors), JSON.stringify(b.doors), 'porte riproducibili');
  assertEqual(JSON.stringify(a.order), JSON.stringify(b.order), 'ordine di cammino riproducibile');
  const other = generateRoute({ seed: 4321 });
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

test('il percorso non dipende piu dal catalogo', () => {
  // La pianta ha una lunghezza fissa: la discografia sta nell'iPod, non nelle
  // stanze. Se qualcuno rimette la dipendenza, questo test lo dice.
  assertEqual(roomsNeeded(), 1 + ROUTE.wings * (ROUTE.approach + 1) + ROUTE.tail, 'stanze dalle ali fisse');
  assertEqual(generateRoute().rooms.length, generateRoute({ wings: ROUTE.wings }).rooms.length, 'stessa pianta con le ali del piano');
  assertEqual(STATION_STATS.wings, ROUTE.wings, 'il mondo usa le ali del piano');
  assertEqual(STATION_ROOMS.length, generateRoute({ seed: 20261226 }).rooms.length, 'stessa pianta con la stessa radice');
  STATION_ROOMS.forEach((room) => {
    assertEqual(room.releaseSlot, undefined, `${room.id}: c e ancora uno slot di release`);
    assert(room.role !== 'ascolto', `${room.id}: ruolo da sala d ascolto`);
  });
  // La griglia scelta e' quella del piano, e contiene le stanze al chiuso.
  assertEqual(gridFor(), gridFor(ROUTE.wings), 'griglia coerente con le ali');
  assert(bandCapacity(gridFor()) >= roomsNeeded(), 'la griglia contiene le stanze necessarie');
  assert(gridFor(12) >= gridFor(4), 'la griglia cresce se le ali crescono');
});

test('proporzioni: corridoi bassi, sale piu alte, cortili senza soffitto', () => {
  const walk = [...STATION_ROOMS].sort((a, b) => a.walk - b.walk);
  assert(walk[walk.length - 1].sealed, 'l ultima stanza e quella della porta in fondo');

  walk.filter((room) => room.corridor).forEach((room) => {
    assert(room.theme.low, `${room.id}: ${room.theme.id} non e un ambiente da corridoio`);
    assert(room.height <= 3.7, `${room.id}: corridoio alto ${room.height.toFixed(1)} m`);
    assert(room.rect.z1 - room.rect.z0 <= 3.3 || room.rect.x1 - room.rect.x0 <= 3.3, `${room.id}: corridoio largo`);
  });

  walk.filter((room) => !room.outdoor && !room.corridor).forEach((room) => {
    const side = Math.min(room.rect.x1 - room.rect.x0, room.rect.z1 - room.rect.z0);
    assert(room.height / side >= 0.25, `${room.id}: lato corto ${side.toFixed(1)} m, soffitto ${room.height.toFixed(1)} m`);
  });

  const outdoors = walk.filter((room) => room.outdoor);
  outdoors.forEach((room) => {
    assertEqual(room.ceiling, false, `${room.id}: stanza all aperto con soffitto`);
    assert(room.theme.outdoor, `${room.id}: tema ${room.theme.id} non da esterno`);
    assert(!room.corridor, `${room.id}: un cortile non e un corridoio`);
    assert(room.height >= 2.4 && room.height <= 3.7, `${room.id}: parapetto ${room.height.toFixed(1)} m`);
    assert(room.theme.fog && room.theme.fog.density < FOG_DENSITY, `${room.id}: nebbia non piu rada della stanza chiusa`);
    const span = room.rect.x1 - room.rect.x0;
    assert(span > (room.rect.z1 - room.rect.z0) * 2, `${room.id}: il cortile non si attraversa per lungo`);
  });
  assert(OUTDOOR_THEMES.length >= 3, `esterni: ${OUTDOOR_THEMES.length}`);
  OUTDOOR_THEMES.forEach((theme) => {
    assert(theme.fog && theme.fog.density < FOG_DENSITY && theme.fog.density > 0.004, `${theme.id}: nebbia ${theme.fog && theme.fog.density}`);
  });
  assert(LOW_WALLS.length >= 4, `parapetti: ${LOW_WALLS.length}`);
  LOW_WALLS.forEach((cell) => {
    assert(cell.height < WALL_HEIGHT, `parapetto ${cell.x},${cell.y} alto come un muro`);
    assertEqual(wallHeightAt(cell.x, cell.y), cell.height, `altezza del muro ${cell.x},${cell.y}`);
  });

  const basins = STATION_ROOMS.filter((room) => room.basin);
  assert(basins.length >= 1, 'manca la piscina');
  basins.forEach((room) => {
    assert(room.basin.depth >= 1.2, `${room.id}: vasca profonda ${room.basin.depth} m`);
    assert(room.basin.water < -0.2, `${room.id}: acqua a filo del pavimento`);
  });
  assert(STATION_STATS.metres > 400, `percorso lungo abbastanza: ${STATION_STATS.metres} m`);
  assert(STATION_STATS.props > 40, `arredi: ${STATION_STATS.props}`);
});

await testAsync('la discografia intera entra nel catalogo', async () => {
  const raw = JSON.parse(await readFile('data/catalog.json', 'utf8'));
  const catalog = parseCatalog(raw);
  assertEqual(catalog.releases.length, 59, 'release nel catalogo');
  assertEqual(totalTracks(catalog), 289, 'brani nel catalogo');
  const tracks = catalog.releases.flatMap((release) => release.tracks);
  assertEqual(tracks.filter((track) => track.stream).length, 289, 'ogni brano ha uno stream');
  assert(tracks.every((track) => track.stream.startsWith('https://tommasocroce.it/')), 'gli stream vengono dal sito');
  assert(tracks.every((track) => track.duration > 0), 'ogni brano ha una durata');
  assert(tracks.every((track) => track.artist), 'ogni brano ha un artista');
  const permalinks = new Set(catalog.releases.map((release) => release.permalink));
  assertEqual(permalinks.size, catalog.releases.length, 'permalink unici');
  const covers = catalog.releases.filter((release) => release.cover && release.cover.startsWith('https://tommasocroce.it/'));
  assertEqual(covers.length, catalog.releases.length, 'ogni release ha la sua copertina');

  // La playlist da cui nasce il catalogo resta nel repo: e' la fonte.
  const m3u = await readFile('data/playlist.m3u', 'utf8');
  assertEqual((m3u.match(/^#EXTALB:/gm) || []).length, catalog.releases.length, 'una #EXTALB per release');
  assertEqual((m3u.match(/^#EXTINF:/gm) || []).length, totalTracks(catalog), 'una #EXTINF per brano');
});

await testAsync('ogni release e del suo moniker, nessun nome inventato', async () => {
  const raw = JSON.parse(await readFile('data/catalog.json', 'utf8'));
  const catalog = parseCatalog(raw);
  const byTitle = new Map(catalog.releases.map((release) => [release.title, release]));

  // La playlist nomina Jangwa in quattro brani di Time Cracks e Novo Dia, ma in
  // A Found Box non nomina nessuno: il disco e' di Dilating Times, e la fonte e'
  // la pagina artista del sito, non un'ipotesi.
  const found = byTitle.get('A Found Box');
  assert(found, 'A Found Box non e nel catalogo');
  assertEqual(found.artist, 'Dilating Times', 'A Found Box e di Dilating Times');
  assert(found.tracks.every((track) => track.artist === 'Dilating Times'), 'A Found Box: brani non attribuiti al moniker');
  ['Time Cracks', 'Novo Dia'].forEach((title) => {
    const release = byTitle.get(title);
    assert(release, `${title} non e nel catalogo`);
    assertEqual(release.artist, 'Jangwa', `${title} e di Jangwa`);
    assert(release.tracks.every((track) => track.artist === 'Jangwa'), `${title}: brani senza moniker`);
  });

  // Le attribuzioni a mano vivono in data/artists.json insieme alla loro fonte.
  const overrides = JSON.parse(await readFile('data/artists.json', 'utf8'));
  const names = Object.entries(overrides.releases || {});
  assert(names.length > 0, 'data/artists.json non dichiara nessun moniker');
  names.forEach(([title, artist]) => {
    assert(overrides.sources && overrides.sources[title], `${title}: manca la fonte del moniker`);
    assert(byTitle.has(title), `${title}: moniker per una release che non esiste`);
    assertEqual(byTitle.get(title).artist, artist, `${title}: moniker non applicato`);
  });

  // Se un album non nomina nessuno e nessuno lo dichiara, il campo resta vuoto:
  // la build non ricade sul nome vero dell'autore.
  const parsed = parsePlaylist([
    '#EXTIMG:https://tommasocroce.it/ignota/release_1_480.jpg',
    '#EXTALB:Ignota',
    '#EXTINF:60,  \u2013 1. Prova',
    'https://tommasocroce.it/ignota/01.opus',
    '',
  ].join('\n'));
  const built = buildCatalog(parsed, { releases: [] }, {});
  assertEqual(built.releases[0].artist, '', 'album senza autore resta senza autore');
  assertEqual(built.releases[0].tracks[0].artist, '', 'brano senza autore resta senza autore');
  assertEqual(built.releases[0].tracks[0].title, 'Prova', 'titolo letto anche senza autore');
  assertEqual(parseInfo('  \u2013 3. Sweeping').artist, '', 'artista vuoto nel tag');
});

// Generatore deterministico per le prove della scaletta.
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

await testAsync('la scaletta: tutto il catalogo in shuffle, senza ripetizioni immediate', async () => {
  const catalog = parseCatalog(JSON.parse(await readFile('data/catalog.json', 'utf8')));
  const tracks = playableTracks(catalog);
  assertEqual(tracks.length, totalTracks(catalog), 'tutti i brani sono suonabili');
  assert(tracks.every((track) => track.id === track.stream), 'l id di un brano e il suo stream');
  assert(tracks.every((track) => track.cover), 'ogni brano porta con se la copertina del disco');

  const playlist = createPlaylist(catalog, { rng: seeded(7) });
  const drawn = [];
  let previousId = null;
  for (let i = 0; i < 900; i += 1) {
    const track = playlist.next();
    assert(track, 'la scaletta non si svuota');
    assert(track.id !== previousId, `brano ripetuto due volte di fila dopo ${i} passi`);
    previousId = track.id;
    drawn.push(track.id);
  }
  // 900 passi su 289 brani: il mazzo e' stato rimescolato almeno tre volte, e in
  // ogni giro i brani sono tutti diversi.
  const firstDeck = new Set(drawn.slice(0, tracks.length));
  assertEqual(firstDeck.size, tracks.length, 'il primo giro contiene tutto il catalogo');

  const before = playlist.current();
  const back = playlist.prev();
  assert(back, 'si torna indietro di un brano');
  assert(back.id !== before.id || tracks.length === 1, 'indietro cambia brano');

  // Stessa radice, stessa scaletta: e' cosi' che si prova senza browser.
  const again = createPlaylist(catalog, { rng: seeded(7) });
  const repeated = Array.from({ length: 10 }, () => again.next().id);
  assertEqual(JSON.stringify(repeated), JSON.stringify(drawn.slice(0, 10)), 'stessa radice, stessa scaletta');

  // shuffle() non tocca la lista che riceve.
  const source = [1, 2, 3, 4, 5];
  const mixed = shuffle(source, seeded(3));
  assertEqual(JSON.stringify(source), '[1,2,3,4,5]', 'la lista di partenza resta');
  assertEqual(mixed.length, source.length, 'nessun brano perso nel mescolamento');
});

test('preferiti: si aggiungono, si tolgono e restano in ordine', () => {
  const catalog = testCatalog();
  const withStreams = {
    ...catalog,
    releases: catalog.releases.map((release, index) => ({
      ...release,
      tracks: release.tracks.map((track) => ({ ...track, stream: track.stream || `https://tommasocroce.it/t${index}.mp3` })),
    })),
  };
  const playlist = createPlaylist(withStreams, { rng: seeded(1) });
  assertEqual(playlist.favourites().length, 0, 'si parte senza preferiti');

  const first = playlist.tracks[0];
  const second = playlist.tracks[1];
  assertEqual(playlist.toggle(first), true, 'il primo brano entra');
  assertEqual(playlist.toggle(second), true, 'il secondo brano entra');
  assertEqual(playlist.has(first), true, 'has() vede il brano');
  assertEqual(playlist.favourites().map((track) => track.id).join(','), `${first.id},${second.id}`, 'ordine di salvataggio');
  assertEqual(playlist.toggle(first), false, 'lo stesso brano si toglie');
  assertEqual(playlist.has(first), false, 'e sparisce dai preferiti');
  assertEqual(playlist.favourites().length, 1, 'resta solo il secondo');
  assertEqual(playlist.remove(second.id), true, 'si toglie per id');
  assertEqual(playlist.remove(second.id), false, 'toglierlo due volte non fa niente');
  assertEqual(playlist.toggle({ id: 'non-esiste' }), false, 'un brano che non c e non entra');
});

test('la m3u e un file che un lettore apre', () => {
  const rows = [
    { id: 'a', artist: 'Tommaso Croce', title: 'Paper Tide', duration: 284, stream: 'https://tommasocroce.it/backwards/paper-tide.opus' },
    { id: 'b', artist: 'Jangwa', title: 'Subatomic Bonfire', duration: 191.4, stream: 'https://tommasocroce.it/kolp/subatomic.opus' },
  ];
  const text = toM3U(rows);
  const lines = text.trimEnd().split('\n');
  assertEqual(lines[0], '#EXTM3U', 'intestazione');
  assertEqual(lines[1], '#PLAYLIST:Night Walk - Tommaso Croce', 'playlist name');
  assertEqual(lines[2], '#EXTINF:284,Tommaso Croce - Paper Tide', 'durata e artista del primo brano');
  assertEqual(lines[3], 'https://tommasocroce.it/backwards/paper-tide.opus', 'URL del primo brano');
  assertEqual(lines[4], '#EXTINF:191,Jangwa - Subatomic Bonfire', 'la durata e arrotondata');
  assertEqual(lines[5], 'https://tommasocroce.it/kolp/subatomic.opus', 'URL del secondo brano');
  assert(text.endsWith('\n'), 'il file finisce con un a capo');
  assertEqual(lines.length, 6, 'nessuna riga in piu');
  assertEqual(toM3U([]).trimEnd().split('\n').length, 2, 'scaletta vuota: solo intestazione');
  assertEqual(m3uFileName(new Date(2026, 11, 26)), 'tommaso-croce-scaletta-2026-12-26.m3u', 'nome del file');
});

test('il pannello della scaletta mostra i brani e il pulsante di scaricamento', () => {
  const { doc, node } = fakeDom();
  const downloads = [];
  const hud = createHud({ document: doc, onDownload: (tracks) => downloads.push(tracks.length) });
  const tracks = [{ id: 'a', artist: 'Tommaso Croce', title: 'Paper Tide', releaseTitle: 'Backwards', duration: 284, cover: 'https://tommasocroce.it/backwards/cover.jpg' }];

  const panel = hud.playlistPanel({ tracks, catalog: testCatalog() });
  assertEqual(panel.kind, 'playlist', 'tipo di pannello');
  assertEqual(node('panel-title').textContent, 'YOUR PLAYLIST', 'title');
  assert(node('panel-meta').textContent.includes('1 saved tracks'), 'meta with the count');
  const body = node('panel-body').children[0];
  assertEqual(body.tag, 'div', 'corpo del pannello');
  const list = body.children[0];
  assertEqual(list.tag, 'ol', 'la lista');
  assertEqual(list.children.length, 1, 'una riga per brano');
  const row = list.children[0];
  assertEqual(row.tag, 'li', 'riga');
  assert(row.children[0].src.includes('cover.jpg'), 'la copertina del disco');
  const actions = node('panel-actions').children;
  assertEqual(actions[0].textContent, 'DOWNLOAD THE M3U', 'download button');
  assertEqual(actions[0].disabled, false, 'attivo con almeno un brano');
  assertEqual(hud.close(), true, 'si chiude');

  // Senza brani il pulsante e' spento e il pannello dice come si salva.
  const empty = hud.playlistPanel({ tracks: [], catalog: testCatalog() });
  assertEqual(node('panel-actions').children[0].textContent, 'NOTHING TO DOWNLOAD', 'with no tracks there is nothing to download');
  assertEqual(node('panel-actions').children[0].disabled, true, 'pulsante spento');
  const emptyList = node('panel-body').children[0].children[0];
  assertEqual(emptyList.tag, 'ol', 'lista vuota');
  assert(emptyList.children[0].textContent.includes('E saves'), 'it says how to save');
  assertEqual(empty.kind, 'playlist', 'pannello vuoto');
});

test('l uscita si usa da davanti e non da dietro', () => {
  const viewer = createViewer(STATION_SPAWN);
  assert(standBeforeExit(viewer), 'davanti alla porta ci si sta');
  const focus = focusExit(viewer);
  assert(focus, 'la porta in fondo entra in focus');
  assertEqual(focus.id, 'uscita', 'il focus e la porta, non altro');
  assert(focus.distance < EXIT_REACH, 'distanza entro il limite');
  viewer.yaw += Math.PI;
  assertEqual(focusExit(viewer), null, 'girandosi non si usa piu');
  viewer.yaw -= Math.PI;
  viewer.x += 12;
  assertEqual(focusExit(viewer), null, 'da lontano non si usa');
});

test('gli arredi stanno addosso ai muri, non in mezzo alla stanza', () => {
  const furniture = STATION_PROPS.filter((prop) => ['desk', 'bench', 'shelfRow', 'locker', 'seats', 'window', 'sign'].includes(prop.kind));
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
    assert(gap < 0.16, `${prop.kind} in ${prop.room}: ${gap.toFixed(2)} m dal muro`);
  });
});

test('gli arredi sono solidi, le porte hanno le spalle', () => {
  const solid = STATION_PROPS.filter((prop) => ['desk', 'bench', 'locker', 'shelfRow', 'freezer', 'plant', 'tree', 'car'].includes(prop.kind));
  assert(solid.length > 10, `arredi solidi: ${solid.length}`);
  solid.forEach((prop) => {
    const inside = STATION_SOLIDS.some((box) => box.kind === prop.kind
      && prop.x >= box.x0 - 0.9 && prop.x <= box.x1 + 0.9
      && prop.z >= box.z0 - 0.9 && prop.z <= box.z1 + 0.9);
    assert(inside, `${prop.kind} in ${prop.room} non ha un ingombro solido`);
  });
  assertEqual(STATION_CHEEKS.length, STATION_DOORS.length * 2, 'due spalle per porta');
  STATION_CHEEKS.forEach((cheek) => {
    const wide = cheek.x1 - cheek.x0;
    const deep = cheek.z1 - cheek.z0;
    assert(wide > 0.2 && deep > 0.2, 'spalla degenere');
  });
  // Niente piu' leggii: gli unici ingombri sono arredi, spalle e vasche.
  const kinds = new Set(STATION_SOLIDS.map((box) => box.kind));
  assert(!kinds.has('leggio'), 'c e ancora un leggio solido');
  assert(STATION_SOLIDS.every((box) => typeof box.kind === 'string'), 'ogni ingombro dice cos e');
});

test('il corpo non attraversa i muri e scivola lungo le pareti', () => {
  const cell = northWallCell();
  assert(cell, 'serve una cella con muro a nord');
  const viewer = createViewer({ x: (cell.x + 0.5) * STATION_CELL, z: (cell.y + 0.5) * STATION_CELL, yaw: 0 });
  const startZ = viewer.z;
  for (let i = 0; i < 60; i += 1) stepViewer(viewer, { forward: 1 }, 0.016);
  assert(viewer.z > startZ - STATION_CELL * 0.9, 'il muro a nord ferma il passo');
  // Scivolamento: contro il muro, spingendo in diagonale, si avanza di lato.
  const before = viewer.x;
  for (let i = 0; i < 60; i += 1) stepViewer(viewer, { forward: 1, strafe: 1 }, 0.016);
  assert(Math.abs(viewer.x - before) > 0.3 || !canStand(viewer.x + 0.4, viewer.z), 'contro il muro si scivola di lato');
  assert(pointFree(viewer.x, viewer.z), 'non si finisce dentro un muro');
});

test('shift fa correre quasi il doppio, e il muro ferma anche chi corre', () => {
  const cell = northWallCell();
  const viewer = createViewer({ x: (cell.x + 0.5) * STATION_CELL, z: (cell.y + 0.5) * STATION_CELL, yaw: Math.PI });
  for (let i = 0; i < 30; i += 1) stepViewer(viewer, { forward: 1 }, 0.016);
  const slow = viewer.speed;
  for (let i = 0; i < 30; i += 1) stepViewer(viewer, { forward: 1, speedMul: RUN }, 0.016);
  const fast = viewer.speed;
  assert(fast > slow * 0.85, `correndo si va piu forte: ${slow.toFixed(2)} / ${fast.toFixed(2)}`);
  assert(pointFree(viewer.x, viewer.z), 'anche correndo non si attraversa il muro');
});

test('il dondolio della testa cresce con la velocita', () => {
  const still = eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 0, bob: 0 });
  assertEqual(still.y, 1.62, 'da fermo la testa non balla');
  const walkAmp = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 1.7, bob: Math.PI / 2 }).y - 1.62);
  const runAmp = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }).y - 1.62);
  assert(runAmp > walkAmp, 'correndo il dondolio e piu ampio');
});

test('with less motion the head stays still while walking', () => {
  const still = eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 0);
  assertEqual(still.y, 1.62, 'with the bob off the eye does not move');
  const half = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 0.5).y - 1.62);
  const full = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 1).y - 1.62);
  assert(half > 0 && half < full, 'at half amplitude the bob is half');
  const clamped = Math.abs(eyePosition({ x: 0, z: 0, eyeY: 1.62, speed: 3.4, bob: Math.PI / 2 }, 4).y - 1.62);
  assertEqual(clamped, full, 'an absurd amplitude does not exaggerate the bob');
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
  assert(listening && listening.label, 'manca il tema della stanza d ascolto');
  assertEqual(STATION_PROPS.filter((prop) => prop.kind === 'sign' && prop.text === 'EXIT').length, 1, 'the exit sign');
  // Niente scaffali di dischi e niente giradischi: la musica sta in mano.
  const world = await import('../js/station/world.js');
  assertEqual(world.TERMINALS, undefined, 'il mondo non ha piu terminali');
  assert(!PROP_SIZES.records, 'esiste ancora il mobile dei dischi');
  THEMES.forEach((theme) => {
    assert(!theme.props.includes('records'), `tema ${theme.id}: ha ancora uno scaffale di dischi`);
  });
});

await testAsync('la scena costruisce l iPod e lo tiene in mano', async () => {
  const scene = await readFile('js/station/scene.js', 'utf8');
  assert(scene.includes('ipod.js'), 'la scena non importa l iPod');
  assert(scene.includes('createIpod(THREE'), 'la scena non costruisce l iPod');
  assert(scene.includes('camera.add(ipod.group)'), 'l iPod non e attaccato alla camera');
  assert(scene.includes('scene.add(camera)'), 'la camera non sta nella scena: l iPod non avrebbe un genitore');
  assert(scene.includes('ipod.tick('), 'l iPod non viene aggiornato a ogni frame');
  assert(scene.includes('ipod.setSaved'), 'l iPod non sa se il brano e salvato');
  assert(!scene.includes('TERMINALS'), 'la scena disegna ancora i terminali');
  assert(!scene.includes('sleeveTexture'), 'la scena disegna ancora copertine appese al muro');

  const ipod = await readFile('js/station/ipod.js', 'utf8');
  assert(ipod.includes('TubeGeometry'), 'manca il cavo delle cuffie');
  assert(ipod.includes('CanvasTexture'), 'manca lo schermo');
  assert(ipod.includes('CatmullRomCurve3'), 'il cavo non ha un percorso');
  assert(/SHUFFLE/.test(ipod), 'lo schermo non dice che si suona in shuffle');
  assert(ipod.includes('crossOrigin'), 'le copertine non sono chieste in CORS');
});

await testAsync('il suono: play passa volume e onEnded, il mute lo ferma', async () => {
  const created = [];
  class FakeAudio {
    constructor(url) {
      this.src = url;
      this.listeners = {};
      this.paused = true;
      this.currentTime = 12.5;
      this.volume = 1;
      this.loop = false;
      created.push(this);
    }
    addEventListener(name, fn) { (this.listeners[name] || (this.listeners[name] = [])).push(fn); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    fire(name) { (this.listeners[name] || []).forEach((fn) => fn()); }
  }
  const audio = createStationAudio({ Audio: FakeAudio });
  assertEqual(audio.silent, true, 'senza WebAudio il ronzio non esiste, ma gli stream si');
  let ended = 0;
  assertEqual(audio.play('https://tommasocroce.it/x.opus', { volume: 0.7, onEnded: () => { ended += 1; } }), true, 'play accettato');
  assertEqual(created.length, 1, 'un solo elemento audio');
  assertEqual(created[0].volume, 0.7, 'volume passato');
  assertEqual(created[0].loop, false, 'un brano per volta, non in loop');
  assertEqual(audio.time, 12.5, 'il tempo letto dall elemento');

  // Pausa e ripresa sullo stesso elemento: il brano si ferma dove e', non
  // ricomincia da capo, e riprendere non crea un secondo lettore.
  assertEqual(audio.pause(), true, 'pausa accettata');
  assertEqual(created[0].paused, true, 'l elemento si ferma davvero');
  assertEqual(audio.paused, true, 'il lettore sa di essere in pausa');
  assertEqual(audio.togglePause(), 'playing', 'lo stesso tasto riprende');
  assertEqual(created[0].paused, false, 'riparte dallo stesso elemento');
  assertEqual(created.length, 1, 'riprendere non crea un secondo elemento');
  assertEqual(audio.togglePause(), 'paused', 'e si ferma di nuovo');
  assertEqual(audio.resume(), true, 'resume esplicito');
  assertEqual(audio.paused, false, 'di nuovo in ascolto');

  created[0].fire('ended');
  assertEqual(ended, 1, 'alla fine del brano si passa al successivo');
  assertEqual(audio.paused, true, 'l elemento e stato lasciato andare');
  assertEqual(audio.togglePause(), null, 'senza brano la pausa non ha niente da fermare');

  assertEqual(audio.toggleMuted(), true, 'muto');
  assertEqual(audio.play('https://tommasocroce.it/y.opus'), false, 'da muto non riparte');
  assertEqual(audio.toggleMuted(), false, 'audio attivo');
});

await testAsync('main.js: tasti dell iPod e scaricamento della scaletta', async () => {
  const main = await readFile('js/station/main.js', 'utf8');
  ['KEYS.save', 'KEYS.next', 'KEYS.prev', 'KEYS.list', 'KEYS.export'].forEach((key) => {
    assert(main.includes(key), `main.js non usa ${key}`);
  });
  assert(main.includes('toM3U'), 'main.js non costruisce la m3u');
  assert(main.includes('m3uFileName'), 'main.js non da un nome al file');
  assert(main.includes('Blob'), 'il file non viene costruito nel browser');
  assert(main.includes('the catalogue did not arrive'), 'a catalogue that cannot be read stays silent');
  assert(main.includes('prefers-reduced-motion'), 'main.js ignores the request for less motion');
  assert(main.includes('motion: !prefersStill()'), 'the scene knows nothing about less motion');
  assert(main.includes('saidExitHint'), 'the door warning repeats at every ENTER');
  assert(main.includes('URL.createObjectURL'), 'manca il link di scaricamento');
  assert(main.includes('createPlaylist'), 'main.js non usa la scaletta');
  assert(main.includes('localStorage'), 'i preferiti non sopravvivono al ricaricamento');
  assert(!main.includes('OPENING_TRACK'), 'c e ancora il brano di apertura fisso');
  assert(!main.includes('focusTerminal'), 'main.js punta ancora i terminali');
  assert(main.includes('KEYS.pause'), 'main.js non risponde allo spazio');
  assert(main.includes('togglePause'), 'main.js non ha la pausa');
  assert(main.includes('setTransport'), 'i tasti del trasporto non sono collegati all HUD');
  assert(main.includes('scene.paused'), 'l iPod non sa quando e in pausa');
  const config = await readFile('js/station/config.js', 'utf8');
  assert(!config.includes('OPENING_TRACK'), 'config.js ha ancora il brano di apertura');
  assert(!config.includes('FOCUS_DOT'), 'config.js ha ancora il cono dei terminali');
});

// --------------------------------------------------------------------- fine
if (failures.length) {
  console.error(`smoke: ${failures.length} test falliti su ${passed + failures.length}`);
  failures.forEach((line) => console.error(`  x ${line}`));
  process.exit(1);
}
console.log(`smoke: ${passed} test passati`);
