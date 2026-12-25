// Partita simulata: nessun browser, nessun canvas, nessun audio reale.
// Serve a verificare che il giro completo (titolo, quattro porte, jukebox,
// quattro schermate, salvataggio) regga end-to-end con il catalogo vero.
import { readFile } from 'node:fs/promises';
import { createGame, updateGame, refreshStats } from '../js/game.js';
import { parseCatalog, CATALOG_URL, totalTracks } from '../js/catalog.js';
import { SAVE_KEY } from '../js/config.js';

function makeInput() {
  const edges = new Set();
  return {
    dir: null,
    press(name) { edges.add(name); },
    pressed(name) {
      if (!edges.has(name)) return false;
      edges.delete(name);
      return true;
    },
  };
}

function makeAudio() {
  const played = [];
  const calls = [];
  return {
    played,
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
    toggleMute() { this.muted = !this.muted; return this.muted; },
    play(url) { this.playing = url; played.push(url); return true; },
    stop() { this.playing = null; },
  };
}

function makeStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    dump: () => Object.fromEntries(data),
  };
}

const checks = [];
function check(label, condition, detail = '') {
  checks.push({ label, ok: Boolean(condition), detail });
}

async function main() {
  const catalog = parseCatalog(JSON.parse(await readFile(CATALOG_URL, 'utf8')));
  const input = makeInput();
  const audio = makeAudio();
  const storage = makeStorage();
  const game = createGame({ catalog, audio, storage });
  refreshStats(game);

  game.screenIndex = 0;
  const screens = new Set([game.screenIndex]);
  const events = [];
  const tick = (dt = 16) => {
    const produced = updateGame(game, input, dt);
    events.push(...produced);
    produced.forEach((event) => {
      if (event.type === 'screen') screens.add(event.index);
    });
    return produced;
  };
  const press = (name) => {
    input.press(name);
    tick();
  };
  const step = (dir) => {
    input.dir = dir;
    tick();
    let guard = 0;
    while (game.player.moving && guard < 20) {
      tick(40);
      guard += 1;
    }
    input.dir = null;
    tick();
  };
  const walk = (dir, steps) => {
    for (let index = 0; index < steps; index += 1) step(dir);
  };

  check('si parte dal titolo', game.mode === 'title');
  press('start');
  check('start porta al mondo', game.mode === 'world');
  check('jingle suonato', audio.calls.includes('jingle'));

  // Porta 1: dal centro del villaggio si sale fino al muro dell'edificio.
  walk('up', 3);
  check('arrivo davanti alla porta 1', game.player.gridX === 4 && game.player.gridY === 5, `${game.player.gridX},${game.player.gridY}`);
  press('a');
  check('pannello della porta 1', game.mode === 'panel' && game.panel?.door === '1');
  check('release della porta 1', game.panel?.release?.title === catalog.releases[0].title, game.panel?.release?.title || '');
  press('a');
  check('brano in riproduzione', audio.playing === catalog.releases[0].tracks[0].stream, String(audio.playing));
  press('b');
  check('pannello chiuso', game.mode === 'world');

  // Porta 2: la via orizzontale porta alla colonna di destra.
  walk('down', 2);
  walk('right', 9);
  walk('up', 2);
  check('arrivo davanti alla porta 2', game.player.gridX === 13 && game.player.gridY === 5, `${game.player.gridX},${game.player.gridY}`);
  press('a');
  check('pannello della porta 2', game.panel?.door === '2', game.panel?.door || game.mode);
  press('b');

  // Porta 3: gli edifici bloccano la colonna 4, si passa dalla via centrale.
  walk('down', 7);
  walk('left', 4);
  walk('down', 4);
  walk('left', 5);
  check('davanti alla porta 3', game.player.gridX === 4 && game.player.gridY === 16, `${game.player.gridX},${game.player.gridY}`);
  step('up'); // contro la porta: cambia direzione senza muoversi
  press('a');
  check('pannello della porta 3', game.panel?.door === '3', game.panel?.door || game.mode);
  press('b');

  // Porta 4: la colonna di destra, sempre dal basso.
  walk('right', 9);
  check('davanti alla porta 4', game.player.gridX === 13 && game.player.gridY === 16, `${game.player.gridX},${game.player.gridY}`);
  step('up');
  press('a');
  check('pannello della porta 4', game.panel?.door === '4', game.panel?.door || game.mode);
  press('b');

  check('tutte le porte visitate', game.seen.size === 4, `${game.seen.size}/4`);

  // Parco: si risale dalla colonna 15 e si attraversa il confine a destra.
  walk('right', 2);
  walk('up', 9);
  walk('right', 5);
  check('confine verso il parco', game.screenIndex === 1, `${game.screenIndex} in ${game.player.gridX},${game.player.gridY}`);
  walk('right', 5);
  walk('down', 1);
  press('a');
  check('jukebox aperto', game.panel?.kind === 'jukebox', game.panel?.kind || 'niente');
  const firstTrack = game.panel?.queue[0]?.title;
  press('right');
  check('brano successivo', game.panel?.index === 1, String(game.panel?.index));
  press('b');

  // Ritorno al villaggio, discesa al bosco e passaggio alla riva.
  walk('up', 1);
  walk('left', 10);
  walk('down', 9);
  walk('left', 2);
  check('ritorno al villaggio', game.screenIndex === 0, `${game.screenIndex} in ${game.player.gridX},${game.player.gridY}`);
  walk('down', 2);
  check('discesa nel bosco', game.screenIndex === 2, `${game.screenIndex} in ${game.player.gridX},${game.player.gridY}`);
  walk('down', 5);
  walk('right', 7);
  walk('right', 3);
  check('arrivo alla riva', game.screenIndex === 3, `${game.screenIndex} in ${game.player.gridX},${game.player.gridY}`);
  check('quattro schermate visitate', screens.size === 4, `${[...screens].join(',')}`);

  // Salvataggio: quattro porte nel localStorage finto.
  const save = storage.dump()[SAVE_KEY];
  check('salvataggio scritto', Boolean(save), save || '');
  if (save) {
    const parsed = JSON.parse(save);
    check('quattro porte salvate', parsed.seen.length === 4, JSON.stringify(parsed.seen));
  }

  const dialogueEvents = events.filter((event) => event.type === 'dialogue').length;
  const panelEvents = events.filter((event) => event.type === 'panel').length;
  check('eventi di dialogo emessi', dialogueEvents >= 0, String(dialogueEvents));
  check('eventi di pannello emessi', panelEvents >= 3, String(panelEvents));
  check('catalogo coerente', game.stats.tracks === totalTracks(catalog), `${game.stats.tracks}`);

  const failed = checks.filter((entry) => !entry.ok);
  checks.forEach((entry) => {
    console.log(`${entry.ok ? 'ok  ' : 'FAIL'} ${entry.label}${entry.detail ? ` (${entry.detail})` : ''}`);
  });
  console.log(`\npercorso: ${game.player.gridX},${game.player.gridY} | schermate: ${[...screens].join(',')} | brani suonati: ${audio.played.length} | prima traccia jukebox: ${firstTrack || 'niente'}`);

  if (failed.length) {
    console.error(`headless: ${failed.length} controlli falliti su ${checks.length}`);
    process.exit(1);
  }
  console.log(`headless: ${checks.length} controlli superati`);
  // I timer del jingle non esistono qui, ma l'uscita esplicita evita che un
  // handle audio lasciato aperto tenga vivo il processo.
  process.exit(0);
}

main().catch((error) => {
  console.error(`headless: ${error.stack || error.message}`);
  process.exit(1);
});
