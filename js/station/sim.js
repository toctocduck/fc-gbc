// Movimento e puntamento, senza rendering e senza DOM.
// Il passo e' separato sugli assi: contro un muro si scivola invece di
// incastrarsi, che e' il difetto classico di questi movimenti a griglia.
import { CELL, WALK, ACCEL, FRICTION, RADIUS, EYE, FOCUS, FOCUS_DOT } from './config.js';
import { isOpenCell, SPAWN, TERMINALS } from './world.js';

const clamp = (value) => Math.max(-1, Math.min(1, value));

export function createViewer(spawn = SPAWN) {
  return { x: spawn.x, z: spawn.z, yaw: spawn.yaw || 0, pitch: 0, vx: 0, vz: 0, speed: 0, bob: 0, eyeY: EYE };
}

// Il corpo e' un cerchio: basta per corridoi da 3.2 m e per gli angoli.
export function canStand(x, z, radius = RADIUS) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const minX = Math.floor((x - radius) / CELL);
  const maxX = Math.floor((x + radius) / CELL);
  const minZ = Math.floor((z - radius) / CELL);
  const maxZ = Math.floor((z + radius) / CELL);
  for (let cy = minZ; cy <= maxZ; cy += 1) {
    for (let cx = minX; cx <= maxX; cx += 1) {
      if (isOpenCell(cx, cy)) continue;
      const nearX = Math.min(Math.max(x, cx * CELL), (cx + 1) * CELL);
      const nearZ = Math.min(Math.max(z, cy * CELL), (cy + 1) * CELL);
      const dx = x - nearX;
      const dz = z - nearZ;
      if (dx * dx + dz * dz < radius * radius) return false;
    }
  }
  return true;
}

// intent: { forward: -1..1, strafe: -1..1, speedMul }
export function stepViewer(viewer, intent = {}, dt = 0.016) {
  const step = Math.min(Math.max(dt, 0), 0.05);
  const forward = clamp(intent.forward || 0);
  const strafe = clamp(intent.strafe || 0);

  const fx = -Math.sin(viewer.yaw);
  const fz = -Math.cos(viewer.yaw);
  const rx = Math.cos(viewer.yaw);
  const rz = -Math.sin(viewer.yaw);

  let wishX = fx * forward + rx * strafe;
  let wishZ = fz * forward + rz * strafe;
  const length = Math.hypot(wishX, wishZ);
  if (length > 0) {
    wishX /= length;
    wishZ /= length;
  }

  const multiplier = Math.max(0.4, Math.min(3, intent.speedMul || 1));
  const speed = WALK * multiplier;
  // Chi corre accelera anche piu' in fretta, altrimenti i primi passi sembrano frenati.
  const rate = length > 0 ? ACCEL * (0.6 + 0.4 * multiplier) : FRICTION;
  const blend = Math.min(1, rate * step);
  viewer.vx += (wishX * speed - viewer.vx) * blend;
  viewer.vz += (wishZ * speed - viewer.vz) * blend;

  const nextX = viewer.x + viewer.vx * step;
  if (canStand(nextX, viewer.z)) viewer.x = nextX;
  else viewer.vx = 0;

  const nextZ = viewer.z + viewer.vz * step;
  if (canStand(viewer.x, nextZ)) viewer.z = nextZ;
  else viewer.vz = 0;

  const speedNow = Math.hypot(viewer.vx, viewer.vz);
  viewer.speed = speedNow;
  viewer.bob += speedNow * step * (speedNow > WALK * 1.2 ? 5.6 : 7.5);
  return { moved: speedNow * step, speed: speedNow };
}

// L'ampiezza del passo cresce con la velocita': a 3 m/s la testa balla di piu'.
export function eyePosition(viewer) {
  const speed = viewer.speed || 0;
  const amplitude = 0.018 + Math.min(0.026, speed * 0.007);
  return { x: viewer.x, y: viewer.eyeY + Math.sin(viewer.bob) * amplitude, z: viewer.z };
}

// Il terminale si legge da vicino e guardandolo: distanza e cono, non un raggio
// che attraversa i muri.
export function focusTerminal(viewer) {
  const fx = -Math.sin(viewer.yaw);
  const fz = -Math.cos(viewer.yaw);
  let best = null;
  let bestScore = -Infinity;

  TERMINALS.forEach((terminal) => {
    const dx = terminal.x - viewer.x;
    const dz = terminal.z - viewer.z;
    const dist = Math.hypot(dx, dz);
    if (dist > FOCUS || dist < 0.2) return;
    const dot = (dx * fx + dz * fz) / dist;
    if (dot < FOCUS_DOT) return;
    const score = dot - dist / (FOCUS * 4);
    if (score > bestScore) {
      bestScore = score;
      best = { ...terminal, distance: dist, dot };
    }
  });

  return best;
}

// Solo per i test e per il rientro dal pannello: riporta il giocatore davanti
// a un terminale senza attraversare muri.
export function standBefore(viewer, terminalId, distance = 1.4) {
  const terminal = TERMINALS.find((item) => item.id === terminalId);
  if (!terminal) return false;
  viewer.x = terminal.x + terminal.n.x * distance;
  viewer.z = terminal.z + terminal.n.z * distance;
  // forward = (-sin yaw, -cos yaw) deve puntare al muro: sin yaw = n.x, cos yaw = n.z
  viewer.yaw = Math.atan2(terminal.n.x, terminal.n.z);
  viewer.pitch = 0;
  viewer.vx = 0;
  viewer.vz = 0;
  return canStand(viewer.x, viewer.z);
}
