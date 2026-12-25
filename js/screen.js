import { W, H, PAL } from './config.js';

// Superficie di disegno a 160x144. Tutto passa da qui: nessuna API DOM
// oltre al contesto 2D, cosi' il rendering resta testabile a testa.
export class Screen {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
  }

  clear(colorIndex = 0) {
    this.rect(0, 0, W, H, colorIndex);
  }

  // Ritaglio sul bordo: come un vero schermo, quello che esce non si vede.
  rect(x, y, w, h, colorIndex) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x) + Math.round(w));
    const y1 = Math.min(H, Math.round(y) + Math.round(h));
    if (x1 <= x0 || y1 <= y0) return;
    this.ctx.fillStyle = PAL[colorIndex];
    this.ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }

  // Disegna un pattern di caratteri '0'-'3' (o '.' per trasparente).
  pattern(x, y, rows, solidColor = null) {
    for (let row = 0; row < rows.length; row++) {
      const line = rows[row];
      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (ch === '.' || ch === ' ') continue;
        const color = solidColor === null ? Number(ch) : solidColor;
        this.rect(x + col, y + row, 1, 1, color);
      }
    }
  }
}

// Scala il canvas al piu' grande fattore intero che entra nella finestra.
// Fattori non interi rovinano la griglia dei pixel, quindi si arrotonda.
export function fitCanvas(canvas, availW = window.innerWidth, availH = window.innerHeight) {
  const scale = Math.max(1, Math.floor(Math.min((availW - 16) / W, (availH - 96) / H)));
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
  return scale;
}
