import { STEP_MS } from './config.js';
import { isWalkable } from './world.js';

// Movimento su griglia: il personaggio occupa un tile e si muove di 8px per
// volta, come nei giochi GBC. Nessuna fisica, nessuna velocita' variabile.
export function createPlayer(gridX = 4, gridY = 8, dir = 'down') {
  return {
    gridX,
    gridY,
    dir,
    fromX: gridX,
    fromY: gridY,
    toX: gridX,
    toY: gridY,
    progress: 1, // 1 = fermo sul tile, 0..1 = passo in corso
    frame: 0,
    moveMs: 0,
  };
}

export const DIRS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export function facing(px, py, dir) {
  const d = DIRS[dir] || DIRS.down;
  return { x: px + d.dx, y: py + d.dy };
}

// Aggiorna il giocatore. `input` espone dir (null o una direzione) e non
// conosce il DOM: e' la funzione che i test esercitano direttamente.
export function updatePlayer(player, input, dtMs) {
  const events = [];
  if (player.progress < 1) {
    player.moveMs += dtMs;
    player.progress = Math.min(1, player.moveMs / STEP_MS);
    if (player.progress >= 1) {
      player.gridX = player.toX;
      player.gridY = player.toY;
      player.progress = 1;
      player.moveMs = 0;
    }
    return events;
  }

  const dir = input.dir;
  if (!dir) {
    player.frame = 0;
    return events;
  }

  player.dir = dir;
  const d = DIRS[dir];
  const targetX = player.gridX + d.dx;
  const targetY = player.gridY + d.dy;
  if (!isWalkable(targetX, targetY)) {
    events.push({ type: 'blocked', x: targetX, y: targetY });
    return events;
  }

  player.fromX = player.gridX;
  player.fromY = player.gridY;
  player.toX = targetX;
  player.toY = targetY;
  player.progress = 0;
  player.moveMs = 0;
  player.frame = player.frame === 0 ? 1 : 0;
  events.push({ type: 'step', x: targetX, y: targetY });
  return events;
}

// Posizione in pixel sullo schermo, interpolata durante il passo.
export function playerPixel(player) {
  const t = player.progress;
  const x = (player.fromX + (player.toX - player.fromX) * t) * 8;
  const y = (player.fromY + (player.toY - player.fromY) * t) * 8;
  return { x: Math.round(x), y: Math.round(y) };
}
