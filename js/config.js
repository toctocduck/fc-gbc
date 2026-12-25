// Vincoli Game Boy Color: 160x144 pixel, tile 8x8, palette da 4 colori.
export const W = 160;
export const H = 144;
export const TILE = 8;
export const COLS = W / TILE; // 20
export const ROWS = H / TILE; // 18

// Palette unica del PoC, 4 colori come una palette GBC.
// 0 = contorno/scuro, 1 = scuro, 2 = medio, 3 = chiaro.
// Nota: 0 e' anche il colore trasparente degli sprite.
export const PAL = ['#081820', '#346856', '#88c070', '#e0f8d0'];
export const TRANSPARENT = PAL[0];

export const STEP_MS = 110;
export const FRAME_MS = 110;

export const SAVE_KEY = 'fc-gbc-save-v1';

// La camera e' ortografica in pixel: una unita' tre = un pixel dello schermo.
// Cosi' il mondo resta 2D anche se il renderer e' 3D, e si puo' passare a una
// camera prospettica piu' avanti senza riscrivere la logica di gioco.
export const CAMERA = { left: 0, right: W, top: H, bottom: 0, near: -10, far: 10 };
