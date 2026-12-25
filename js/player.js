import { STEP_MS } from './config.js';
import { isWalkable } from './world.js';

const DELTAS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export function createPlayer(gridX, gridY, dir = 'down') {
  return {
    gridX,
    gridY,
    fromX: gridX,
    fromY: gridY,
    dir,
    frame: 0,
    progress: 1,
    moveMs: 0,
    moving: false,
  };
}

export function facing(gridX, gridY, dir) {
  const delta = DELTAS[dir] || DELTAS.down;
  return { x: gridX + delta.dx, y: gridY + delta.dy };
}

// Un passo per volta, con interpolazione: la logica non sa nulla di rendering.
export function updatePlayer(player, input, dtMs) {
  const events = [];

  if (player.moving) {
    player.progress = Math.min(1, player.progress + dtMs / STEP_MS);
    if (player.progress >= 1) {
      player.moving = false;
      player.moveMs = 0;
      player.fromX = player.gridX;
      player.fromY = player.gridY;
      player.progress = 1;
    }
    return events;
  }

  const dir = input.dir;
  if (!dir) {
    player.frame = 0;
    player.moveMs = 0;
    return events;
  }

  const delta = DELTAS[dir];
  if (!delta) return events;

  if (player.dir !== dir) {
    player.dir = dir;
    events.push({ type: 'turn', dir });
  }

  const target = facing(player.gridX, player.gridY, dir);
  if (!isWalkable(target.x, target.y)) {
    events.push({ type: 'blocked', dir, x: target.x, y: target.y });
    player.frame = 0;
    return events;
  }

  player.fromX = player.gridX;
  player.fromY = player.gridY;
  player.gridX = target.x;
  player.gridY = target.y;
  player.moving = true;
  player.progress = 0;
  player.moveMs = 0;
  player.frame = player.frame === 1 ? 0 : 1;
  events.push({ type: 'step', dir, x: target.x, y: target.y });
  return events;
}

// Posizione in pixel dello schermo, con l'angolo in alto a sinistra del tile.
export function playerPixel(player) {
  const t = player.moving ? player.progress : 1;
  const x = (player.fromX + (player.gridX - player.fromX) * t) * 8;
  const y = (player.fromY + (player.gridY - player.fromY) * t) * 8;
  return { x, y };
}
