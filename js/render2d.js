// Renderer di riserva: canvas 2D, nessuna dipendenza. Serve quando three.js non
// si carica (CDN irraggiungibile) o quando WebGL non c'e'. Disegna gli stessi
// atlanti del renderer 3D: se un giorno i due divergono, questo file e' il
// riferimento semplice da leggere.
import { W, H, TILE, PAL } from './config.js';
import { TILE_ART } from './tiles.js';
import { SPRITE_CELLS, spriteRows } from './sprites.js';
import { NPCS, SCREEN_H, SCREEN_W, screenIndexOf, tileAt } from './world.js';
import { playerPixel } from './player.js';

function paint(ctx, rows, originX, originY, transparentZero) {
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y];
    for (let x = 0; x < row.length; x += 1) {
      const char = row[x];
      if (char === '.' || char === ' ') continue;
      if (transparentZero && char === '0') continue;
      const color = PAL[Number(char)];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(originX + x, originY + y, 1, 1);
    }
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2D non disponibile');
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  let current = -1;

  function drawScreen(index) {
    const sx = index % 2;
    const sy = Math.floor(index / 2);
    ctx.fillStyle = PAL[0];
    ctx.fillRect(0, 0, W, H);
    for (let row = 0; row < SCREEN_H; row += 1) {
      for (let col = 0; col < SCREEN_W; col += 1) {
        const char = tileAt(sx * SCREEN_W + col, sy * SCREEN_H + row);
        const art = TILE_ART[char] || TILE_ART['.'];
        paint(ctx, art, col * TILE, row * TILE, false);
      }
    }
    current = index;
  }

  function drawNpcs(game) {
    NPCS.forEach((npc) => {
      if (screenIndexOf(npc.x, npc.y) !== game.screenIndex) return;
      const cell = SPRITE_CELLS[npc.variant === 1 ? 7 : 6];
      const localX = (npc.x % SCREEN_W) * TILE;
      const localY = (npc.y % SCREEN_H) * TILE - (16 - TILE);
      paint(ctx, spriteRows(cell), localX, localY, true);
    });
  }

  function drawPlayer(game) {
    const pixel = playerPixel(game.player);
    const dir = game.player.dir === 'right' ? 'left' : game.player.dir;
    const cell = `${dir}${game.player.moving ? game.player.frame : 0}`;
    const rows = spriteRows(cell);
    const flip = game.player.dir === 'right';

    if (!flip) {
      paint(ctx, rows, pixel.x, pixel.y - (16 - TILE), true);
      return;
    }
    // Specchiamento a mano: il canvas 2D qui e' a 1:1, quindi si disegna pixel
    // per pixel partendo da destra.
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        const char = row[x];
        if (char === '.' || char === '0') continue;
        ctx.fillStyle = PAL[Number(char)];
        ctx.fillRect(pixel.x + (TILE - 1 - x), pixel.y - (16 - TILE) + y, 1, 1);
      }
    });
  }

  return {
    software: true,
    render(game) {
      if (game.screenIndex !== current) drawScreen(game.screenIndex);
      drawNpcs(game);
      drawPlayer(game);
    },
    // La scala la fa il CSS: il framebuffer resta 160x144.
    resize() {},
    dispose() {},
    info: () => ({ software: true, tileCells: Object.keys(TILE_ART).length, spriteCells: SPRITE_CELLS.length }),
  };
}
