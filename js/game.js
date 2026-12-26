import { SAVE_KEY } from './config.js';
import { DOORS } from './tiles.js';
import { tileAt, npcAt, signTextAt, screenIndexOf, SCREEN_LABELS } from './world.js';
import { createPlayer, updatePlayer, facing } from './player.js';
import { releaseForDoor, jukeboxQueue, releasePageUrl, totalTracks } from './catalog.js';
import { SILENT_AUDIO } from './audio.js';

export const MODES = ['title', 'world', 'dialogue', 'panel'];

const LINES_PER_PAGE = 3;

export function paginate(lines, size = LINES_PER_PAGE) {
  const pages = [];
  for (let i = 0; i < lines.length; i += size) pages.push(lines.slice(i, i + size));
  return pages.length ? pages : [[]];
}

export function createGame(options = {}) {
  return {
    catalog: options.catalog || { site: '', releases: [] },
    audio: options.audio || SILENT_AUDIO,
    storage: options.storage || null,
    mode: 'title',
    frame: 0,
    player: createPlayer(4, 8, 'down'),
    dialogue: { visible: false, speaker: '', pages: [], index: 0 },
    panel: null,
    seen: new Set(),
    toast: '',
    toastMs: 0,
    screenIndex: 0,
    label: SCREEN_LABELS[0],
    stats: { releases: 0, tracks: 0 },
  };
}

export function refreshStats(game) {
  game.stats = { releases: game.catalog.releases.length, tracks: totalTracks(game.catalog) };
  return game.stats;
}

export function saveState(game) {
  if (!game.storage) return false;
  try {
    game.storage.setItem(SAVE_KEY, JSON.stringify({ seen: [...game.seen] }));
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

function say(game, lines, speaker = '', events = []) {
  const list = Array.isArray(lines) ? lines : [lines];
  game.dialogue = { visible: true, speaker, pages: paginate(list.filter(Boolean)), index: 0 };
  game.mode = 'dialogue';
  events.push({ type: 'dialogue', speaker, page: game.dialogue.pages[0], index: 0, pages: game.dialogue.pages.length });
  return events;
}

function closeDialogue(game, events) {
  game.dialogue.visible = false;
  game.mode = 'world';
  events.push({ type: 'dialogue-close' });
  return events;
}

function openPanel(game, panel, events) {
  game.panel = panel;
  game.mode = 'panel';
  events.push({ type: 'panel', panel });
  return events;
}

function closePanel(game, events) {
  game.panel = null;
  game.mode = 'world';
  game.audio.stop();
  events.push({ type: 'panel-close' });
  return events;
}

// Interazione: si guarda il tile davanti, non quello sotto i piedi.
export function interact(game) {
  const events = [];
  const target = facing(game.player.gridX, game.player.gridY, game.player.dir);
  const char = tileAt(target.x, target.y);

  if (DOORS.has(char)) {
    const release = releaseForDoor(game.catalog, char);
    if (!release) {
      game.audio.cancel();
      return say(game, 'THIS DOOR IS EMPTY: THE CATALOGUE HAS NO RELEASE FOR IT.', '', events);
    }
    game.seen.add(char);
    saveState(game);
    game.audio.confirm();
    return openPanel(
      game,
      { kind: 'door', door: char, release, pageUrl: releasePageUrl(game.catalog, release.permalink) },
      events,
    );
  }

  const npc = npcAt(target.x, target.y);
  if (npc) {
    game.audio.blip();
    return say(game, npc.lines, npc.name, events);
  }

  if (char === 'K') {
    const queue = jukeboxQueue(game.catalog);
    game.audio.confirm();
    return openPanel(game, { kind: 'jukebox', index: 0, queue }, events);
  }

  if (char === 'S') {
    game.audio.blip();
    return say(game, signTextAt(target.x, target.y), '', events);
  }

  if (char === 'B') {
    return say(game, 'A BENCH. NOT COMFORTABLE, BUT IT HAS BEEN HERE SINCE 2026.', '', events);
  }

  const flavor = {
    '~': 'WATER. ALMOST, ALMOST NOT.',
    r: 'A SHRUB. DRAWN IN EIGHT PIXELS.',
    '#': 'A WALL. YOU DO NOT WALK THROUGH IT.',
    R: 'THE ROOF OF A BUILDING.',
    W: 'THE FACE OF A BUILDING. THE DOOR IS FURTHER ON.',
  }[char];
  return say(game, flavor || 'NOTHING TO DO HERE.', '', events);
}

// La logica non disegna e non tocca il DOM: emette eventi che UI e renderer consumano.
export function updateGame(game, input, dtMs = 16) {
  const events = [];
  game.frame += 1;

  if (game.toastMs > 0) {
    game.toastMs = Math.max(0, game.toastMs - dtMs);
    if (game.toastMs === 0) {
      game.toast = '';
      events.push({ type: 'toast', text: '' });
    }
  }

  if (game.mode === 'title') {
    if (input.pressed('a') || input.pressed('start')) {
      game.audio.unlock();
      game.audio.jingle();
      loadState(game);
      game.mode = 'world';
      refreshStats(game);
      events.push({ type: 'mode', mode: 'world' });
    }
    return events;
  }

  if (game.mode === 'dialogue') {
    if (input.pressed('a') || input.pressed('b') || input.pressed('start')) {
      const dialogue = game.dialogue;
      if (dialogue.index + 1 < dialogue.pages.length) {
        dialogue.index += 1;
        game.audio.blip();
        events.push({
          type: 'dialogue',
          speaker: dialogue.speaker,
          page: dialogue.pages[dialogue.index],
          index: dialogue.index,
          pages: dialogue.pages.length,
        });
      } else {
        closeDialogue(game, events);
        events.push({ type: 'mode', mode: 'world' });
      }
    }
    return events;
  }

  if (game.mode === 'panel') {
    if (input.pressed('b') || input.pressed('back')) {
      closePanel(game, events);
      game.audio.cancel();
      events.push({ type: 'mode', mode: 'world' });
      return events;
    }
    if (game.panel?.kind === 'jukebox' && game.panel.queue.length) {
      if (input.pressed('start') || input.pressed('right')) {
        game.panel.index = (game.panel.index + 1) % game.panel.queue.length;
        game.audio.blip();
        events.push({ type: 'panel', panel: game.panel });
      } else if (input.pressed('left')) {
        game.panel.index = (game.panel.index - 1 + game.panel.queue.length) % game.panel.queue.length;
        game.audio.blip();
        events.push({ type: 'panel', panel: game.panel });
      }
    }
    if (input.pressed('a')) {
      const url = game.panel?.kind === 'door'
        ? game.panel.release.tracks[0]?.stream || game.panel.release.stream
        : game.panel?.queue[game.panel.index]?.stream;
      const title = game.panel?.kind === 'door'
        ? game.panel.release.title
        : game.panel?.queue[game.panel.index]?.title;
      if (url) {
        game.audio.play(url);
        events.push({ type: 'play', url, title });
      } else {
        game.toast = 'NO STREAM AVAILABLE';
        game.toastMs = 1600;
        events.push({ type: 'toast', text: game.toast });
        events.push({ type: 'play-missing' });
      }
    }
    return events;
  }

  // mode === 'world'
  if (input.pressed('back')) {
    game.mode = 'title';
    game.audio.stop();
    game.audio.cancel();
    events.push({ type: 'mode', mode: 'title' });
    return events;
  }
  if (input.pressed('mute')) {
    const muted = game.audio.toggleMute();
    game.toast = muted ? 'SOUND OFF' : 'SOUND ON';
    game.toastMs = 1200;
    events.push({ type: 'toast', text: game.toast });
  }
  if (input.pressed('a')) {
    events.push(...interact(game));
    events.push({ type: 'mode', mode: game.mode });
    game.screenIndex = screenIndexOf(game.player.gridX, game.player.gridY);
    game.label = SCREEN_LABELS[game.screenIndex];
    return events;
  }

  const before = screenIndexOf(game.player.gridX, game.player.gridY);
  const moveEvents = updatePlayer(game.player, { dir: input.dir }, dtMs);
  for (const event of moveEvents) {
    if (event.type === 'step') {
      const after = screenIndexOf(event.x, event.y);
      if (after !== before) {
        // Cambio schermata istantaneo: sul GBC il mondo non scorre, si cambia
        // quadro. Il passo viene completato subito per non disegnare fuori area.
        game.player.fromX = event.x;
        game.player.fromY = event.y;
        game.player.progress = 1;
        game.player.moving = false;
        game.screenIndex = after;
        game.label = SCREEN_LABELS[after];
        events.push({ type: 'screen', index: after, label: game.label });
      } else {
        game.audio.step();
      }
    }
  }
  return events;
}
