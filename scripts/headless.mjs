#!/usr/bin/env node
// Partita simulata senza browser: input finto, schermo finto, motore vero.
// Serve a scoprire errori che i test unitari non vedono (cicli, cambi di stato,
// disegno fuori area) senza aprire un browser.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { W, H, PAL } from '../js/config.js';
import { Screen } from '../js/screen.js';
import { createInput } from '../js/input.js';
import { createAudio } from '../js/audio.js';
import { parseCatalog, releaseForDoor } from '../js/catalog.js';
import { createGame, updateGame, drawGame } from '../js/game.js';

const here = dirname(fileURLToPath(import.meta.url));
const DT = 16;
const MAX_FRAMES = 4000;

const calls = [];
const ctx = {
  imageSmoothingEnabled: true,
  fillStyle: '',
  fillRect(x, y, w, h) {
    calls.push({ x, y, w, h, style: this.fillStyle });
  },
};

function fakeCanvas() {
  return { width: 0, height: 0, getContext: () => ctx };
}

function checkFrame() {
  for (const call of calls) {
    if (call.x < 0 || call.y < 0 || call.x + call.w > W || call.y + call.h > H) {
      throw new Error(`disegno fuori schermo: ${JSON.stringify(call)}`);
    }
    if (!PAL.includes(call.style)) throw new Error(`colore fuori palette: ${call.style}`);
  }
  calls.length = 0;
}

const raw = JSON.parse(await readFile(join(here, '..', 'data', 'catalog.json'), 'utf8'));
const catalog = parseCatalog(raw);

const screen = new Screen(fakeCanvas());
const input = createInput();
const audio = createAudio();
const game = createGame({ catalog, audio, storage: null });

const log = [];
let frames = 0;

function advance(times = 1) {
  for (let i = 0; i < times; i++) {
    if (frames++ > MAX_FRAMES) throw new Error('troppi frame: probabile ciclo infinito');
    updateGame(game, input, DT);
    drawGame(screen, game);
    checkFrame();
  }
}

function tap(name) {
  input.press(name);
  advance(1);
  input.release(name);
  advance(1);
}

function walk(dir, tiles) {
  let moved = 0;
  input.press(dir);
  let guard = 0;
  while (moved < tiles && guard++ < 400) {
    const before = `${game.player.gridX},${game.player.gridY}`;
    advance(1);
    const after = `${game.player.gridX},${game.player.gridY}`;
    if (before !== after) moved++;
  }
  input.release(dir);
  advance(2);
  return moved;
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

// 1. avvio
expect(game.mode === 'title', 'non parte dal titolo');
tap('a');
expect(game.mode === 'world', 'il tasto A non avvia il gioco');
log.push('avvio dal titolo');

// 2. raggiungere la porta 1 e aprirla
const stepsUp = walk('up', 3);
expect(game.player.gridY === 5, `posizione inattesa: ${game.player.gridY}`);
expect(stepsUp === 3, `passi eseguiti: ${stepsUp}`);
game.player.dir = 'up';
tap('a');
expect(game.mode === 'panel', 'la porta non apre il pannello');
expect(game.panel.release.title === releaseForDoor(catalog, '1').title, 'release sbagliata');
log.push('porta 1 aperta: ' + game.panel.release.title);

// 3. provare a suonare senza stream, poi chiudere
tap('a');
expect(game.toast === 'STREAM NON DISPONIBILE', `toast inatteso: ${game.toast}`);
tap('b');
expect(game.mode === 'world', 'il pannello non si chiude');

// 4. attraversare il confine di schermata
game.player.gridX = 18;
game.player.gridY = 7;
const crossed = walk('right', 2);
expect(crossed === 2, `passi al confine: ${crossed}`);
expect(game.player.gridX === 20, `x dopo il confine: ${game.player.gridX}`);
log.push('cambio schermata a 20,7');

// 5. incontrare il tecnico
game.player.gridX = 34;
game.player.gridY = 5;
game.player.dir = 'up';
tap('a');
expect(game.mode === 'dialogue', 'NPC senza dialogo');
expect(game.dialogue.speaker === 'TECNICO', 'nome NPC sbagliato');
let guard = 0;
while (game.mode === 'dialogue' && guard++ < 30) tap('a');
expect(game.mode === 'world', 'il dialogo non si chiude');
log.push('dialogo con il tecnico');

// 6. jukebox
game.player.gridX = 9;
game.player.gridY = 10;
game.player.dir = 'up';
tap('a');
expect(game.mode === 'panel' && game.panel.kind === 'jukebox', 'jukebox non aperto');
tap('start');
expect(game.panel.index === 1, `indice jukebox: ${game.panel.index}`);
tap('a');
expect(game.toast === 'STREAM NON DISPONIBILE', 'jukebox senza stream non segnalato');
tap('b');

// 7. passeggiata lunga: nessun crash, nessun disegno fuori area
for (const dir of ['down', 'right', 'down', 'left', 'up', 'left', 'up', 'right']) {
  walk(dir, 4);
}
log.push(`passeggiata fino a ${game.player.gridX},${game.player.gridY}`);

// 8. ritorno al titolo
tap('back');
expect(game.mode === 'title', 'ESC non torna al titolo');
tap('a');
expect(game.mode === 'world', 'non si riparte');

log.forEach((line) => console.log('ok   ' + line));
console.log(`\n${frames} frame simulati, nessun errore`);
process.exit(0);
