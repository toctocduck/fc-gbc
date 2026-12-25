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

// Velocita' di gioco, in pixel al secondo sulla griglia di tile.
export const STEP_MS = 110; // durata di un passo da 8px
export const FRAME_MS = 110; // cambio frame di camminata

export const SAVE_KEY = 'fc-gbc-save-v1';
