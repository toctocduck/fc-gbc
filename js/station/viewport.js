// Quanto grande deve essere il riquadro del gioco, in pixel veri.
//
// Il framebuffer e' 640x480 e resta 640x480: il CSS lo ingrandisce. Un fattore
// non intero fa pero' pixel di larghezza diversa nella stessa immagine — due
// colonne larghe 2 e una larga 3 — e si vede sui bordi verticali delle porte,
// come una griglia che pulsa mentre si cammina.
//
// Quindi: sopra il 2x si scende all'intero piu' vicino, e il riquadro prende
// esattamente 640*k per 480*k. Sotto il 2x un intero lascerebbe il gioco in un
// francobollo (a 1x sono 640 pixel su uno schermo da 1400), quindi li' si
// accetta la misura che ci sta: a quelle dimensioni i pixel sono grandi
// abbastanza che la differenza non si conta.
//
// Nessun DOM qui: due numeri entrano, due numeri escono, e la regola si prova.

export const BASE = { w: 640, h: 480 };

export function scaleFor(availW, availH, baseW = BASE.w, baseH = BASE.h) {
  const width = Number(availW);
  const height = Number(availH);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return 0;
  if (width <= 0 || height <= 0) return 0;
  if (!(baseW > 0) || !(baseH > 0)) return 0;
  const fit = Math.min(width / baseW, height / baseH);
  if (!(fit > 0)) return 0;
  return fit >= 2 ? Math.floor(fit) : fit;
}

// La misura del riquadro, oppure null quando non c'e' niente da misurare: chi
// chiama, su null, lascia fare al CSS invece di scrivere uno zero da qualche
// parte.
export function frameSize(availW, availH, baseW = BASE.w, baseH = BASE.h) {
  const scale = scaleFor(availW, availH, baseW, baseH);
  if (!scale) return null;
  return {
    scale,
    integer: scale >= 2,
    width: Math.round(baseW * scale),
    height: Math.round(baseH * scale),
  };
}
