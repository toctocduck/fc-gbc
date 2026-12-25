#!/usr/bin/env node
// Test senza browser: si importano i moduli veri e si controllano le regole del
// gioco. Nessuna dipendenza, nessun framework.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { W, H, TILE, COLS, ROWS, PAL, STEP_MS } from '../js/config.js';
import { Screen } from '../js/screen.js';
import { TILE_ART, DOORS, SOLID, WALKABLE, NPC_TILES } from '../js/tiles.js';
import { playerSprite, npcSprite } from '../js/sprites.js';
import {
  SCREENS,
  validateWorld,
  tileAt,
  isWalkable,
  NPCS,
  npcAt,
  signTextAt,
  WORLD_COLS,
  WORLD_ROWS,
} from '../js/world.js';
import { createPlayer, updatePlayer, playerPixel, facing } from '../js/player.js';
import { createDialogue, openDialogue, advanceDialogue, drawDialogue } from '../js/dialogue.js';
import { drawText, wrapText, normalize, glyphCount, ADVANCE, LINE_COLUMNS } from '../js/font.js';
import { createInput } from '../js/input.js';
import { createAudio } from '../js/audio.js';
import {
  parseCatalog,
  formatTime,
  formatTotal,
  releaseForDoor,
  releaseTotal,
  totalTracks,
  jukeboxQueue,
  emptyCatalog,
} from '../js/catalog.js';
import { createGame, updateGame, drawGame, interact, screenIndexOf, saveState, loadState, SCREEN_LABELS } from '../js/game.js';

const here = dirname(fileURLToPath(import.meta.url));
const results = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, message: error.message });
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, message: error.message });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}: atteso ${JSON.stringify(expected)}, ottenuto ${JSON.stringify(actual)}`);
}

function fakeScreen() {
  const calls = [];
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: '',
    fillRect(x, y, w, h) {
      calls.push({ x, y, w, h, style: this.fillStyle });
    },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const screen = new Screen(canvas);
  return { screen, calls, canvas };
}

function fakeInput() {
  const edges = new Set();
  let dir = null;
  return {
    get dir() {
      return dir;
    },
    set dir(value) {
      dir = value;
    },
    pressed(name) {
      if (!edges.has(name)) return false;
      edges.delete(name);
      return true;
    },
    hold(name) {
      edges.add(name);
    },
  };
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const rawCatalog = JSON.parse(await readFile(join(here, '..', 'data', 'catalog.json'), 'utf8'));
const catalog = parseCatalog(rawCatalog);

function freshGame(extra = {}) {
  const game = createGame({ catalog, audio: silentAudio(), storage: extra.storage || null });
  return game;
}

function silentAudio() {
  const played = [];
  return {
    played,
    unlock: () => null,
    jingle: () => true,
    blip: () => true,
    step: () => true,
    confirm: () => true,
    cancel: () => true,
    toggleMute: () => true,
    play: (url) => {
      played.push(url);
      return true;
    },
    stop: () => {},
    muted: false,
  };
}

function startWorld(game) {
  game.mode = 'world';
  return game;
}

// --- vincoli della console -------------------------------------------------

test('config: schermo da 160x144 in tile da 8x8', () => {
  equal(W, 160, 'larghezza');
  equal(H, 144, 'altezza');
  equal(TILE, 8, 'tile');
  equal(COLS, 20, 'colonne');
  equal(ROWS, 18, 'righe');
  assert(STEP_MS > 0 && STEP_MS < 300, 'passo plausibile');
});

test('config: palette da quattro colori', () => {
  equal(PAL.length, 4, 'colori');
  PAL.forEach((color) => assert(/^#[0-9a-f]{6}$/i.test(color), `colore non esadecimale: ${color}`));
});

test('screen: il ritaglio tiene tutto dentro 160x144', () => {
  const { screen, calls } = fakeScreen();
  screen.rect(-10, -10, 30, 30, 3);
  screen.rect(150, 140, 40, 40, 1);
  equal(calls.length, 2, 'due rettangoli visibili');
  calls.forEach((call) => {
    assert(call.x >= 0 && call.y >= 0, 'origine dentro lo schermo');
    assert(call.x + call.w <= W && call.y + call.h <= H, 'fine dentro lo schermo');
  });
});

// --- mondo -----------------------------------------------------------------

test('world: quattro schermate da 20x18', () => {
  const problems = validateWorld();
  equal(problems.length, 0, `problemi: ${problems.join(', ')}`);
  equal(SCREENS.length, 4, 'schermate');
  equal(WORLD_COLS, 40, 'colonne mondo');
  equal(WORLD_ROWS, 36, 'righe mondo');
});

test('world: ogni tile usato ha un disegno 8x8', () => {
  const used = new Set();
  SCREENS.forEach((rows) => rows.forEach((row) => [...row].forEach((char) => used.add(char))));
  used.forEach((char) => {
    const art = TILE_ART[char];
    assert(art, `tile senza disegno: ${char}`);
    equal(art.length, 8, `righe di ${char}`);
    art.forEach((line) => equal(line.length, 8, `colonne di ${char}`));
  });
});

test('tiles: porte, muri e acqua non si calpestano', () => {
  equal(tileAt(4, 4), '1', 'porta uno');
  assert(!isWalkable(4, 4), 'la porta non e calpestabile');
  assert(!isWalkable(0, 0), 'il muro non e calpestabile');
  assert(isWalkable(4, 5), 'la strada davanti alla porta si calpesta');
  assert(SOLID.has('#') && WALKABLE.has('.'), 'insiemi coerenti');
});

test('world: le quattro porte sono raggiungibili a piedi', () => {
  const seen = new Set(['4,8']);
  const queue = [[4, 8]];
  while (queue.length) {
    const [x, y] = queue.shift();
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || !isWalkable(nx, ny)) return;
      seen.add(key);
      queue.push([nx, ny]);
    });
  }
  assert(seen.size > 500, `area raggiungibile troppo piccola: ${seen.size}`);
  const doors = [];
  SCREENS.forEach((rows, screenIndex) => {
    rows.forEach((row, rowIndex) => {
      [...row].forEach((char, colIndex) => {
        if (!DOORS.has(char)) return;
        const gx = (screenIndex % 2) * 20 + colIndex;
        const gy = Math.floor(screenIndex / 2) * 18 + rowIndex;
        doors.push({ char, gx, gy });
      });
    });
  });
  equal(doors.length, 4, 'porte nel mondo');
  doors.forEach(({ char, gx, gy }) => {
    const front = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => seen.has(`${gx + dx},${gy + dy}`));
    assert(front, `nessun accesso alla porta ${char} in ${gx},${gy}`);
  });
});

test('world: gli NPC stanno su tile marcati e viceversa', () => {
  const marked = [];
  SCREENS.forEach((rows, screenIndex) => {
    rows.forEach((row, rowIndex) => {
      [...row].forEach((char, colIndex) => {
        if (!NPC_TILES.has(char)) return;
        marked.push(`${(screenIndex % 2) * 20 + colIndex},${Math.floor(screenIndex / 2) * 18 + rowIndex}`);
      });
    });
  });
  equal(marked.length, NPCS.length, 'numero di tile NPC');
  NPCS.forEach((npc) => {
    assert(marked.includes(`${npc.x},${npc.y}`), `NPC ${npc.name} fuori posto`);
    assert(npcAt(npc.x, npc.y) === npc, 'npcAt coerente');
    assert(npc.lines.length > 0, 'NPC senza battute');
  });
});

test('world: le targhe hanno testo', () => {
  const [line1, line2] = signTextAt(23, 11);
  assert(line1.length > 0 && line2.length > 0, 'targa vuota');
});

// --- font ------------------------------------------------------------------

test('font: glifi a 5x7 e passo di 6 pixel', () => {
  equal(ADVANCE, 6, 'passo');
  equal(LINE_COLUMNS, 24, 'colonne di testo');
  assert(glyphCount() >= 40, `glifi insufficienti: ${glyphCount()}`);
  equal(normalize('città'), 'CITTA', 'normalizzazione accenti');
  equal(normalize('k:o=em:c'), 'K:O=EM:C', 'caratteri del catalogo');
});

test('font: wrapText rispetta le colonne', () => {
  const lines = wrapText('IL SITO VERO E QUELLO HTML E QUESTO E SOLO UNA MAPPA', 20);
  lines.forEach((line) => assert(line.length <= 20, `riga troppo lunga: ${line}`));
  assert(lines.length >= 2, 'doveva spezzare');
  const flat = wrapText('UNA SOLA RIGA', 20);
  equal(flat.length, 1, 'riga singola');
});

test('font: drawText resta dentro la larghezza massima', () => {
  const { screen, calls } = fakeScreen();
  drawText(screen, 4, 4, 'TESTO LUNGO CHE DEVE ESSERE TAGLIATO', 0, 40);
  calls.forEach((call) => assert(call.x + call.w <= 4 + 40, 'sfora il limite'));
});

// --- sprite e giocatore ----------------------------------------------------

test('sprites: giocatore 8x16, NPC 8x16', () => {
  ['up', 'down', 'left'].forEach((dir) => {
    const rows = playerSprite(dir, 0);
    equal(rows.length, 16, `altezza ${dir}`);
    rows.forEach((line) => equal(line.length, 8, `larghezza ${dir}`));
  });
  const npc = npcSprite(1);
  equal(npc.length, 16, 'altezza NPC');
});

test('player: un passo per volta, poi si ferma sul tile', () => {
  const player = createPlayer(4, 8, 'down');
  const events = updatePlayer(player, { dir: 'up' }, 16);
  equal(events[0].type, 'step', 'evento di passo');
  equal(player.progress, 0, 'passo appena partito');
  updatePlayer(player, { dir: 'up' }, STEP_MS / 2);
  assert(player.progress > 0 && player.progress < 1, 'passo in corso');
  const mid = playerPixel(player);
  assert(mid.y < 64 && mid.y > 56, `posizione interpolata: ${mid.y}`);
  updatePlayer(player, { dir: 'up' }, STEP_MS);
  equal(player.gridY, 7, 'riga raggiunta');
  equal(player.progress, 1, 'passo concluso');
});

test('player: il muro blocca senza muovere', () => {
  const player = createPlayer(19, 6, 'up');
  const events = updatePlayer(player, { dir: 'right' }, 16);
  equal(events[0].type, 'blocked', 'evento di blocco');
  equal(player.gridX, 19, 'non si e mosso');
});

test('player: la porta blocca, si agisce dal tile davanti', () => {
  const player = createPlayer(4, 5, 'up');
  const events = updatePlayer(player, { dir: 'up' }, 16);
  equal(events[0].type, 'blocked', 'la porta non si calpesta');
  const target = facing(player.gridX, player.gridY, player.dir);
  equal(tileAt(target.x, target.y), '1', 'davanti c e la porta uno');
});

// --- dialogo e pannelli ----------------------------------------------------

test('dialogue: pagine da tre righe e chiusura', () => {
  const dialogue = createDialogue();
  openDialogue(dialogue, ['PRIMA BATTUTA MOLTO LUNGA CHE OCCUPA PIU DI UNA RIGA DI TESTO', 'SECONDA', 'TERZA', 'QUARTA'], 'NPC');
  assert(dialogue.visible, 'visibile');
  assert(dialogue.pages.length >= 2, 'almeno due pagine');
  dialogue.pages.forEach((page) => assert(page.length <= 3, 'massimo tre righe per pagina'));
  let guard = 0;
  while (dialogue.visible && guard++ < 20) advanceDialogue(dialogue);
  assert(!dialogue.visible, 'dialogo chiuso');
});

test('dialogue: il nome sta nella linguetta sopra il box', () => {
  const { screen, calls } = fakeScreen();
  const dialogue = createDialogue();
  openDialogue(dialogue, 'CIAO', 'ARTISTA');
  drawDialogue(screen, dialogue, 0);
  const tab = calls.find((call) => call.w > 20 && call.y < 112 && call.y > 95);
  assert(tab, 'linguetta non disegnata');
});

// --- catalogo --------------------------------------------------------------

test('catalog: parse accetta il catalogo reale', () => {
  equal(catalog.releases.length, 4, 'release');
  equal(totalTracks(catalog), 33, 'tracce');
  equal(catalog.site, 'https://tommasocroce.it', 'sito');
});

test('catalog: parse rifiuta cataloghi rotti', () => {
  const bad = [
    [null, 'catalogo non e un oggetto'],
    [{}, 'catalogo senza releases'],
    [{ releases: [{ permalink: '/x/' }] }, 'senza title'],
    [{ releases: [{ title: 'X' }] }, 'senza permalink'],
    [{ releases: [{ title: 'X', permalink: 'x' }] }, 'senza slash'],
  ];
  bad.forEach(([input, reason]) => {
    let thrown = null;
    try {
      parseCatalog(input);
    } catch (error) {
      thrown = error;
    }
    assert(thrown, `doveva fallire: ${reason}`);
  });
});

test('catalog: durate e formattazione', () => {
  equal(formatTime(0), '0:00', 'zero');
  equal(formatTime(204), '3:24', 'tre minuti');
  equal(formatTime(null), '--:--', 'assente');
  equal(formatTotal(0), '0 MIN', 'totale zero');
  equal(formatTotal(3600), '1H 00', 'un ora');
});

test('catalog: le porte prendono le prime quattro release', () => {
  equal(releaseForDoor(catalog, '1').title, 'Voyages', 'porta uno');
  equal(releaseForDoor(catalog, '2').title, 'Backwards', 'porta due');
  equal(releaseForDoor(catalog, '5'), null, 'porta inesistente');
  equal(releaseTotal(releaseForDoor(catalog, '1')), 0, 'durate tutte assenti');
});

test('catalog: il jukebox e deterministico', () => {
  const a = jukeboxQueue(catalog);
  const b = jukeboxQueue(catalog);
  equal(a.length, 4, 'un brano per release');
  equal(a[0].title, b[0].title, 'stesso ordine');
  equal(a[0].title, 'Nature Design', 'primo brano');
  equal(jukeboxQueue(emptyCatalog()).length, 0, 'catalogo vuoto');
});

// --- input e audio ---------------------------------------------------------

test('input: direzione con precedenza al tasto piu recente e fronti consumati', () => {
  const input = createInput();
  equal(input.dir, null, 'fermo');
  input.press('up');
  equal(input.dir, 'up', 'su');
  input.press('right');
  equal(input.dir, 'right', 'destra ha precedenza');
  input.release('right');
  equal(input.dir, 'up', 'torna a su');
  equal(input.pressed('a'), false, 'nessun fronte');
  input.press('a');
  equal(input.pressed('a'), true, 'primo fronte');
  equal(input.pressed('a'), false, 'fronte consumato');
  input.reset();
  equal(input.dir, null, 'reset');
});

test('input: la tastiera mappa frecce e Z', () => {
  const listeners = {};
  const target = {
    addEventListener: (type, handler) => {
      listeners[type] = handler;
    },
    removeEventListener: () => {},
  };
  const input = createInput().attach(target);
  listeners.keydown({ key: 'ArrowLeft', preventDefault: () => {} });
  equal(input.dir, 'left', 'freccia sinistra');
  listeners.keydown({ key: 'z', preventDefault: () => {} });
  equal(input.pressed('a'), true, 'z e il tasto azione');
  listeners.keyup({ key: 'ArrowLeft' });
  equal(input.dir, null, 'rilascio');
});

test('audio: jingle e mute con AudioContext finto', () => {
  const started = [];
  class FakeGain {
    constructor() {
      this.gain = { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} };
    }
    connect() {}
  }
  class FakeOsc {
    constructor() {
      this.frequency = { setValueAtTime: () => {} };
      this.type = 'square';
    }
    connect() {}
    start() {
      started.push(this);
    }
    stop() {}
  }
  const previous = globalThis.AudioContext;
  globalThis.AudioContext = class {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.destination = {};
    }
    createGain() {
      return new FakeGain();
    }
    createOscillator() {
      return new FakeOsc();
    }
    resume() {
      return Promise.resolve();
    }
  };
  try {
    const audio = createAudio();
    equal(audio.jingle(), true, 'jingle suonato');
    equal(started.length, 5, 'cinque note');
    audio.toggleMute();
    equal(audio.tone(440, 0, 10), false, 'mutato');
    const played = [];
    const withMedia = createAudio({ mediaFactory: (url) => ({ url, play: () => played.push(url), pause: () => {} }) });
    equal(withMedia.play('https://example.org/a.mp3'), true, 'stream avviato');
    equal(played.length, 1, 'una riproduzione');
    equal(withMedia.play(null), false, 'senza url non parte');
  } finally {
    if (previous) globalThis.AudioContext = previous;
    else delete globalThis.AudioContext;
  }
});

// --- gioco -----------------------------------------------------------------

test('game: dal titolo al mondo', () => {
  const game = freshGame();
  equal(game.mode, 'title', 'parte dal titolo');
  const input = fakeInput();
  input.hold('a');
  const events = updateGame(game, input, 16);
  equal(game.mode, 'world', 'entra nel mondo');
  equal(events[0].type, 'start', 'evento di avvio');
});

test('game: la porta apre il pannello della release', () => {
  const game = startWorld(freshGame());
  game.player.gridX = 4;
  game.player.gridY = 5;
  game.player.dir = 'up';
  const input = fakeInput();
  input.hold('a');
  updateGame(game, input, 16);
  equal(game.mode, 'panel', 'pannello aperto');
  equal(game.panel.kind, 'door', 'pannello porta');
  equal(game.panel.release.title, 'Voyages', 'release giusta');
  assert(game.seen.has('1'), 'porta segnata');
});

test('game: il pannello si chiude con X e non riproduce senza stream', () => {
  const audio = silentAudio();
  const game = createGame({ catalog, audio });
  startWorld(game);
  game.player.gridX = 4;
  game.player.gridY = 5;
  game.player.dir = 'up';
  let input = fakeInput();
  input.hold('a');
  updateGame(game, input, 16);
  equal(game.mode, 'panel', 'aperto');
  input = fakeInput();
  input.hold('a');
  const events = updateGame(game, input, 16);
  equal(events[0].type, 'play-missing', 'stream assente segnalato');
  equal(audio.played.length, 0, 'niente riproduzione');
  input = fakeInput();
  input.hold('b');
  updateGame(game, input, 16);
  equal(game.mode, 'world', 'tornato al mondo');
  equal(game.panel, null, 'pannello chiuso');
});

test('game: il pannello riproduce quando lo stream esiste', () => {
  const audio = silentAudio();
  const withStream = parseCatalog({
    site: 'https://tommasocroce.it',
    releases: [
      {
        title: 'Prova',
        permalink: '/prova/',
        stream: 'https://example.org/prova.mp3',
        tracks: [{ title: 'Uno', duration: 120, stream: 'https://example.org/uno.mp3' }],
      },
    ],
  });
  const game = createGame({ catalog: withStream, audio });
  startWorld(game);
  game.player.gridX = 4;
  game.player.gridY = 5;
  game.player.dir = 'up';
  const input = fakeInput();
  input.hold('a');
  updateGame(game, input, 16);
  const second = fakeInput();
  second.hold('a');
  const events = updateGame(game, second, 16);
  equal(events[0].type, 'play', 'riproduzione');
  equal(audio.played[0], 'https://example.org/uno.mp3', 'url del brano');
});

test('game: l NPC apre il dialogo, il dialogo si chiude', () => {
  const game = startWorld(freshGame());
  game.player.gridX = 9;
  game.player.gridY = 7;
  game.player.dir = 'up';
  const input = fakeInput();
  input.hold('a');
  const events = updateGame(game, input, 16);
  equal(events[0].type, 'npc', 'evento NPC');
  equal(game.mode, 'dialogue', 'dialogo aperto');
  equal(game.dialogue.speaker, 'ARTISTA', 'nome nella linguetta');
  let guard = 0;
  while (game.mode === 'dialogue' && guard++ < 20) {
    const advance = fakeInput();
    advance.hold('a');
    updateGame(game, advance, 16);
  }
  equal(game.mode, 'world', 'tornato al mondo');
});

test('game: il cambio schermata e immediato', () => {
  const game = startWorld(freshGame());
  game.player.gridX = 19;
  game.player.gridY = 7;
  game.player.dir = 'right';
  const input = fakeInput();
  input.dir = 'right';
  const events = updateGame(game, input, 16);
  const screenEvent = events.find((event) => event.type === 'screen');
  assert(screenEvent, 'evento di cambio schermata');
  equal(screenEvent.index, 1, 'schermata destra');
  equal(game.player.gridX, 20, 'posizione nel nuovo quadro');
  equal(game.player.progress, 1, 'nessun passo a meta');
  equal(screenIndexOf(20, 7), 1, 'indice coerente');
});

test('game: salvataggio e caricamento delle porte viste', () => {
  const storage = memoryStorage();
  const game = freshGame({ storage });
  startWorld(game);
  game.seen.add('3');
  equal(saveState(game), true, 'salvato');
  const other = freshGame({ storage });
  equal(loadState(other), true, 'caricato');
  assert(other.seen.has('3'), 'porta ricordata');
  equal(saveState(createGame({ catalog })), false, 'senza storage non salva');
});

test('game: le quattro schermate hanno etichette corte', () => {
  equal(SCREEN_LABELS.length, 4, 'etichette');
  SCREEN_LABELS.forEach((label) => assert(label.length <= 4, `etichetta lunga: ${label}`));
});

// --- disegno ---------------------------------------------------------------

test('draw: titolo, mondo, dialogo e pannello stanno nel quadro', () => {
  const { screen, calls } = fakeScreen();
  const game = freshGame();

  drawGame(screen, game);
  assert(calls.length > 0, 'schermata del titolo disegnata');

  startWorld(game);
  const before = calls.length;
  drawGame(screen, game);
  assert(calls.length > before, 'mondo disegnato');

  game.player.gridX = 4;
  game.player.gridY = 5;
  game.player.dir = 'up';
  interact(game);
  drawGame(screen, game);
  assert(game.mode === 'panel', 'pannello attivo');

  game.panel = null;
  game.mode = 'dialogue';
  openDialogue(game.dialogue, 'PROVA', 'NPC');
  drawGame(screen, game);
  equal(game.mode, 'dialogue', 'dialogo attivo');
});

test('draw: nessun pixel fuori dallo schermo e nessuna coordinata frazionaria', () => {
  const { screen, calls } = fakeScreen();
  const game = freshGame();
  const modes = ['title', 'world'];
  modes.forEach((mode) => {
    game.mode = mode;
    drawGame(screen, game);
  });
  game.mode = 'dialogue';
  openDialogue(game.dialogue, 'ULTIMA PROVA DI DISEGNO CON TESTO LUNGO', 'ARTISTA');
  drawGame(screen, game);
  game.mode = 'panel';
  game.panel = { kind: 'door', door: '1', release: catalog.releases[0] };
  drawGame(screen, game);
  game.panel = { kind: 'jukebox', index: 0, queue: jukeboxQueue(catalog) };
  drawGame(screen, game);

  assert(calls.length > 100, 'abbastanza chiamate');
  calls.forEach((call) => {
    assert(Number.isInteger(call.x) && Number.isInteger(call.y), 'coordinate intere');
    assert(Number.isInteger(call.w) && Number.isInteger(call.h), 'dimensioni intere');
    assert(call.w > 0 && call.h > 0, 'rettangolo non vuoto');
    assert(call.x >= 0 && call.y >= 0, 'origine dentro');
    assert(call.x + call.w <= W, 'larghezza dentro');
    assert(call.y + call.h <= H, 'altezza dentro');
  });
  const colors = new Set(calls.map((call) => call.style));
  assert(colors.size <= 4, `troppi colori: ${colors.size}`);
  [...colors].forEach((color) => assert(PAL.includes(color), `colore fuori palette: ${color}`));
});

// --- riepilogo -------------------------------------------------------------

const failed = results.filter((result) => !result.ok);
results.forEach((result) => {
  console.log(`${result.ok ? 'ok  ' : 'FAIL'} ${result.name}${result.ok ? '' : ` -> ${result.message}`}`);
});
console.log(`\n${results.length - failed.length}/${results.length} test passati`);
if (failed.length) process.exit(1);
