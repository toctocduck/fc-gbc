import { W, H, SAVE_KEY } from './config.js';
import { drawTile, DOORS } from './tiles.js';
import { drawSprite, playerSprite, npcSprite } from './sprites.js';
import { SCREEN_W, SCREEN_H, tileAt, npcAt, signTextAt, NPCS } from './world.js';
import { createPlayer, updatePlayer, facing, playerPixel } from './player.js';
import { createDialogue, openDialogue, advanceDialogue, drawDialogue } from './dialogue.js';
import { drawText, wrapText, LINE_COLUMNS } from './font.js';
import {
  releaseForDoor,
  formatTime,
  formatTotal,
  releaseTotal,
  jukeboxQueue,
} from './catalog.js';
import { SILENT_AUDIO } from './audio.js';

export const MODES = ['title', 'world', 'dialogue', 'panel'];

// Stato delle quattro schermate del mondo (indice = sy * 2 + sx).
export const SCREEN_LABELS = ['VIL', 'PAR', 'BOS', 'RIV'];

const HUD_W = 34;
const HUD_H = 10;

export function screenIndexOf(gridX, gridY) {
  const sx = Math.min(1, Math.max(0, Math.floor(gridX / SCREEN_W)));
  const sy = Math.min(1, Math.max(0, Math.floor(gridY / SCREEN_H)));
  return sy * 2 + sx;
}

export function createGame(options = {}) {
  const game = {
    catalog: options.catalog || { site: '', releases: [] },
    audio: options.audio || SILENT_AUDIO,
    storage: options.storage || null,
    mode: 'title',
    frame: 0,
    player: createPlayer(4, 8, 'down'),
    dialogue: createDialogue(),
    panel: null,
    seen: new Set(),
    toast: '',
    toastMs: 0,
  };
  return game;
}

export function saveState(game) {
  if (!game.storage) return false;
  try {
    game.storage.setItem(
      SAVE_KEY,
      JSON.stringify({ seen: [...game.seen], mode: game.mode === 'title' ? 'title' : 'world' }),
    );
    return true;
  } catch (error) {
    return false;
  }
}

export function loadState(game) {
  if (!game.storage) return false;
  try {
    const raw = game.storage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (Array.isArray(data?.seen)) game.seen = new Set(data.seen.filter((door) => DOORS.has(door)));
    return true;
  } catch (error) {
    return false;
  }
}

function setToast(game, text, ms = 1200) {
  game.toast = text;
  game.toastMs = ms;
}

// Interazione: si guarda il tile davanti, non quello sotto i piedi.
export function interact(game) {
  const player = game.player;
  const target = facing(player.gridX, player.gridY, player.dir);
  const char = tileAt(target.x, target.y);

  if (DOORS.has(char)) {
    const release = releaseForDoor(game.catalog, char);
    if (!release) {
      openDialogue(game.dialogue, 'QUESTA PORTA E VUOTA: NEL CATALOGO NON C E UNA RELEASE.', '');
      game.mode = 'dialogue';
      return { type: 'empty-door', door: char };
    }
    game.seen.add(char);
    saveState(game);
    game.audio.confirm();
    game.panel = { kind: 'door', door: char, release };
    game.mode = 'panel';
    return { type: 'door', door: char, release };
  }

  const npc = npcAt(target.x, target.y);
  if (npc) {
    openDialogue(game.dialogue, npc.lines, npc.name);
    game.mode = 'dialogue';
    game.audio.blip();
    return { type: 'npc', name: npc.name };
  }

  if (char === 'K') {
    const queue = jukeboxQueue(game.catalog);
    game.audio.confirm();
    game.panel = { kind: 'jukebox', index: 0, queue };
    game.mode = 'panel';
    return { type: 'jukebox', tracks: queue.length };
  }

  if (char === 'S') {
    openDialogue(game.dialogue, signTextAt(target.x, target.y), '');
    game.mode = 'dialogue';
    game.audio.blip();
    return { type: 'sign', x: target.x, y: target.y };
  }

  if (char === 'B') {
    openDialogue(game.dialogue, 'PANCHINA. NON E COMODA MA E QUI DAL 2026.', '');
    game.mode = 'dialogue';
    return { type: 'bench' };
  }

  const flavor = {
    '~': 'ACQUA. QUASI QUASI NO.',
    r: 'UN ARBUSTO. DISEGNATO IN OTTO PIXEL.',
    '#': 'UN MURO. NON SI ATTRAVERSA.',
    R: 'IL TETTO DI UN EDIFICIO.',
    W: 'LA FACCIA DI UN EDIFICIO. LA PORTA E PIU IN LA.',
  }[char];
  openDialogue(game.dialogue, flavor || 'QUI NON C E NULLA DA FARE.', '');
  game.mode = 'dialogue';
  return { type: 'nothing' };
}

export function updateGame(game, input, dtMs = 16) {
  game.frame += 1;
  const events = [];

  if (game.toastMs > 0) {
    game.toastMs = Math.max(0, game.toastMs - dtMs);
    if (game.toastMs === 0) game.toast = '';
  }

  if (game.mode === 'title') {
    if (input.pressed('a') || input.pressed('start')) {
      game.audio.unlock();
      game.audio.jingle();
      loadState(game);
      game.mode = 'world';
      events.push({ type: 'start' });
    }
    return events;
  }

  if (game.mode === 'dialogue') {
    if (input.pressed('a') || input.pressed('b') || input.pressed('start')) {
      const closed = advanceDialogue(game.dialogue);
      if (closed) game.mode = 'world';
    }
    return events;
  }

  if (game.mode === 'panel') {
    events.push(...updatePanel(game, input));
    return events;
  }

  // mode === 'world'
  if (input.pressed('back')) {
    game.mode = 'title';
    game.audio.cancel();
    events.push({ type: 'title' });
    return events;
  }
  if (input.pressed('mute')) {
    const muted = game.audio.toggleMute();
    setToast(game, muted ? 'AUDIO OFF' : 'AUDIO ON');
    events.push({ type: 'mute', muted });
  }
  if (input.pressed('a')) {
    events.push(interact(game));
    return events;
  }
  if (input.pressed('b')) {
    events.push({ type: 'look' });
  }

  const before = screenIndexOf(game.player.gridX, game.player.gridY);
  const moveEvents = updatePlayer(game.player, { dir: input.dir }, dtMs);
  for (const event of moveEvents) {
    if (event.type === 'step') {
      const after = screenIndexOf(event.x, event.y);
      if (after !== before) {
        // Cambio schermata istantaneo: sul GBC il mondo non scorre, si cambia
        // quadro. Il passo viene completato subito per non disegnare fuori area.
        game.player.gridX = event.x;
        game.player.gridY = event.y;
        game.player.fromX = event.x;
        game.player.fromY = event.y;
        game.player.progress = 1;
        game.player.moveMs = 0;
        events.push({ type: 'screen', index: after });
      } else {
        game.audio.step();
      }
    } else if (event.type === 'blocked') {
      events.push(event);
    }
  }
  return events;
}

function updatePanel(game, input) {
  const events = [];
  const panel = game.panel;
  if (!panel) {
    game.mode = 'world';
    return events;
  }
  if (input.pressed('b') || input.pressed('back')) {
    game.panel = null;
    game.mode = 'world';
    game.audio.stop();
    game.audio.cancel();
    return events;
  }
  if (input.pressed('start') && panel.kind === 'jukebox' && panel.queue.length) {
    panel.index = (panel.index + 1) % panel.queue.length;
    game.audio.blip();
    events.push({ type: 'jukebox-select', index: panel.index });
  }
  if (input.pressed('a')) {
    if (panel.kind === 'door') {
      const track = panel.release.tracks[0];
      const url = track?.stream || panel.release.stream;
      if (url) {
        game.audio.play(url);
        events.push({ type: 'play', url });
      } else {
        setToast(game, 'STREAM NON DISPONIBILE');
        events.push({ type: 'play-missing', permalink: panel.release.permalink });
      }
    } else if (panel.kind === 'jukebox' && panel.queue.length) {
      const track = panel.queue[panel.index];
      if (track.stream) {
        game.audio.play(track.stream);
        events.push({ type: 'play', url: track.stream });
      } else {
        setToast(game, 'STREAM NON DISPONIBILE');
        events.push({ type: 'play-missing', permalink: track.permalink });
      }
    }
  }
  return events;
}

function drawTileScreen(screen, screenIndex) {
  const sx = screenIndex % 2;
  const sy = Math.floor(screenIndex / 2);
  for (let row = 0; row < SCREEN_H; row++) {
    for (let col = 0; col < SCREEN_W; col++) {
      const char = tileAt(sx * SCREEN_W + col, sy * SCREEN_H + row);
      drawTile(screen, col * 8, row * 8, char);
    }
  }
}

function drawActors(screen, game, screenIndex) {
  const sx = screenIndex % 2;
  const sy = Math.floor(screenIndex / 2);
  const camX = sx * SCREEN_W * 8;
  const camY = sy * SCREEN_H * 8;

  NPCS.forEach((npc) => {
    if (screenIndexOf(npc.x, npc.y) !== screenIndex) return;
    drawSprite(screen, npc.x * 8 - camX, npc.y * 8 - camY - 8, npcSprite(npc.variant));
  });

  const px = playerPixel(game.player);
  drawSprite(
    screen,
    px.x - camX,
    px.y - camY - 8,
    playerSprite(game.player.dir, game.player.frame),
    game.player.dir === 'left',
  );
}

function drawHud(screen, game, screenIndex) {
  screen.rect(0, 0, HUD_W, HUD_H, 0);
  screen.rect(1, 1, HUD_W - 2, HUD_H - 2, 3);
  drawText(screen, 3, 2, SCREEN_LABELS[screenIndex], 0, HUD_W - 6);
  if (game.toast) {
    drawText(screen, W - game.toast.length * 6 - 3, 2, game.toast, 3);
  }
}

function drawTitle(screen, game) {
  screen.clear(0);
  screen.rect(4, 4, W - 8, H - 8, 1);
  screen.rect(6, 6, W - 12, H - 12, 0);
  drawText(screen, 22, 20, 'FC-GBC', 3);
  drawText(screen, 14, 34, 'UN CATALOGO A PIEDI', 2, W - 28);
  drawText(screen, 14, 46, 'FAIRCAMP 2.0.1', 1, W - 28);
  const releaseCount = game.catalog.releases.length;
  const tracks = game.catalog.releases.reduce((sum, release) => sum + release.tracks.length, 0);
  drawText(screen, 14, 62, `${releaseCount} RELEASE`, 3, W - 28);
  drawText(screen, 14, 72, `${tracks} BRANI`, 3, W - 28);
  if (Math.floor(game.frame / 30) % 2 === 0) {
    drawText(screen, 14, 96, 'Z / INVIO: INIZIA', 2, W - 28);
  }
  drawText(screen, 14, 112, 'FRECCE: CAMMINA', 1, W - 28);
  drawText(screen, 14, 122, 'Z: AGISCI   ESC: TORNA', 1, W - 28);
}

function drawPanel(screen, game) {
  const panel = game.panel;
  if (!panel) return;
  const top = 6;
  screen.rect(0, top, W, H - top * 2, 0);
  screen.rect(2, top + 2, W - 4, H - top * 2 - 4, 3);
  screen.rect(2, top + 2, W - 4, 1, 1);

  let y = top + 6;
  if (panel.kind === 'door') {
    const release = panel.release;
    drawText(screen, 5, y, `PORTA ${panel.door}`, 1, W - 10);
    y += 10;
    const titleLines = wrapText(release.title, LINE_COLUMNS).slice(0, 2);
    titleLines.forEach((line) => {
      drawText(screen, 5, y, line, 0, W - 10);
      y += 8;
    });
    const total = releaseTotal(release);
    const meta = [release.year || '', `${release.tracks.length} BRANI`, total > 0 ? formatTotal(total) : ''];
    drawText(screen, 5, y, meta.filter(Boolean).join('  ').slice(0, LINE_COLUMNS), 2, W - 10);
    y += 10;
    screen.rect(5, y - 2, W - 10, 1, 1);
    release.tracks.slice(0, 3).forEach((track, index) => {
      const label = `${String(index + 1).padStart(2, '0')} ${track.title}`;
      drawText(screen, 5, y, label.slice(0, 20), 0, 100);
      if (track.duration != null) drawText(screen, W - 26, y, formatTime(track.duration), 1, 22);
      y += 8;
    });
    if (release.tracks.length > 3) {
      drawText(screen, 5, y, `+ ALTRI ${release.tracks.length - 3}`, 1, W - 10);
      y += 8;
    }
    drawText(screen, 5, H - 20, 'Z: ASCOLTA  X: ESCI', 1, W - 10);
  } else {
    const queue = panel.queue || [];
    drawText(screen, 5, y, 'JUKEBOX', 1, W - 10);
    y += 10;
    const track = queue[panel.index];
    if (!track) {
      drawText(screen, 5, y, 'NESSUNA TRACCIA', 0, W - 10);
    } else {
      wrapText(track.title, LINE_COLUMNS).slice(0, 2).forEach((line) => {
        drawText(screen, 5, y, line, 0, W - 10);
        y += 8;
      });
      drawText(screen, 5, y + 2, track.releaseTitle.slice(0, 22), 2, W - 10);
      y += 12;
      const position = `${panel.index + 1}/${queue.length}`;
      const time = track.duration != null ? `  ${formatTime(track.duration)}` : '';
      drawText(screen, 5, y, position + time, 1, W - 10);
    }
    drawText(screen, 5, H - 28, 'Z: ASCOLTA', 1, W - 10);
    drawText(screen, 5, H - 20, 'INVIO: PROSSIMO', 1, W - 10);
    drawText(screen, 5, H - 12, 'X: ESCI', 1, W - 10);
  }
}

export function drawGame(screen, game) {
  if (game.mode === 'title') {
    drawTitle(screen, game);
    return;
  }
  const screenIndex = screenIndexOf(game.player.gridX, game.player.gridY);
  screen.clear(0);
  drawTileScreen(screen, screenIndex);
  drawActors(screen, game, screenIndex);
  drawHud(screen, game, screenIndex);

  if (game.mode === 'dialogue') {
    drawDialogue(screen, game.dialogue, game.frame);
  } else if (game.mode === 'panel') {
    drawPanel(screen, game);
  }
}
