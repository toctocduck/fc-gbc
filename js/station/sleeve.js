// La busta del disco appesa al muro: un quadrato da 1,15 m, disegnato invece che
// caricato.
//
// Perche' disegnata. Le copertine vere stanno su tommascroce.it e quel server
// non manda `Access-Control-Allow-Origin`: un'immagine senza CORS non si puo'
// dare a WebGL come texture, quindi nel mondo non si vedrebbe niente (nella HUD
// si', perche' li' e' un <img> e il canvas non c'entra). Finche'
// quell'intestazione non c'e', la copertina si disegna, e la si disegna come la
// disegnerebbe uno che stampa buste in casa: un fondo, un motivo geometrico, il
// titolo in basso.
//
// Il motivo e i colori vengono dal titolo, con un hash: lo stesso disco ha
// sempre la stessa copertina, e due dischi diversi non si somigliano. Non e' un
// caso estetico, e' una promessa che il test puo' controllare — e la stessa
// promessa serve al gioco, perche' una copertina che cambia a ogni partita non
// e' una copertina, e' rumore.
//
// Niente three e niente DOM qui dentro: solo il disegno 2D, come neon.js. Cosi'
// i test possono chiedere che aspetto avra' una busta senza accendere un
// browser, e la scena resta l'unico posto che sa cosa sia una texture.

// Sei palette notturne: fondo scuro, inchiostro chiaro, un accento. Sono le
// stesse famiglie di colore delle stanze, quindi una busta non stona sul muro
// su cui e' appesa.
const PALETTES = [
  { paper: '#101823', ink: '#e6dfd0', accent: '#b8542f' },
  { paper: '#1c1210', ink: '#f0d9b5', accent: '#7f2f4f' },
  { paper: '#0b1a15', ink: '#dfe8df', accent: '#3f7f6f' },
  { paper: '#171423', ink: '#d9d2e8', accent: '#5f4f9f' },
  { paper: '#1f1a12', ink: '#efe3c8', accent: '#9f7f2f' },
  { paper: '#101418', ink: '#d8dee6', accent: '#4f6f8f' },
];

// FNV-1a a 32 bit: corto, deterministico e senza dipendenze. Non serve una
// funzione crittografica, serve che la stessa stringa dia sempre lo stesso
// numero su ogni macchina.
export function hashText(text) {
  let hash = 0x811c9dc5;
  for (const character of String(text)) {
    hash ^= character.codePointAt(0) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

// L'aspetto di una busta, senza disegnarla: quattro motivi e un quarto di giro
// bastano a distinguere sessanta dischi, e avanzano.
export function sleeveSpec(text) {
  const seed = hashText(text);
  return {
    text: String(text),
    palette: PALETTES[seed % PALETTES.length],
    // 0 cerchi, 1 bande, 2 diagonale, 3 griglia di punti.
    motif: (seed >>> 3) % 4,
    turn: (seed >>> 7) % 4,
    // Un decimo di scarto, sempre diverso, perche' due buste con lo stesso
    // motivo non finiscano con il disegno perfettamente sovrapposto.
    offset: ((seed >>> 11) % 5) / 10,
  };
}

// Il titolo spezzato in righe di al massimo `perLine` caratteri. A mano e non
// con `measureText` per una ragione precisa: cosi' la funzione e' pura, il test
// la controlla senza contesto 2D, e il disegno non cambia con il font che il
// sistema decide di avere.
export function wrapTitle(text, perLine = 11, maxLines = 3) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= perLine) {
      line = candidate;
      return;
    }
    if (line) lines.push(line);
    // Una parola piu' lunga della riga si taglia: meglio troncare che far
    // uscire il testo dalla busta.
    line = word.length > perLine ? word.slice(0, perLine - 1) + '.' : word;
  });
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  kept[maxLines - 1] = last.length >= perLine ? `${last.slice(0, perLine - 3)}...` : `${last}...`;
  return kept;
}

// Il disegno vero. `spec` arriva da `sleeveSpec`, cosi' la scena puo' chiedere
// l'aspetto una volta e la texture dopo, e i due non possono discordare.
export function paintSleeve(ctx, w, h, spec) {
  const { palette, motif, turn, offset } = spec;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, w, h);

  // Il motivo occupa i due terzi alti della busta: sotto ci sta il titolo, e il
  // titolo deve restare leggibile a 1,15 m di distanza, che in questo gioco e'
  // la distanza da cui si guarda un muro.
  const field = h * 0.66;
  ctx.save();
  ctx.translate(w / 2, field / 2);
  ctx.rotate((turn * Math.PI) / 2);
  ctx.fillStyle = palette.accent;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = Math.max(1, w / 64);
  if (motif === 0) {
    // Cerchi concentrici, sfalsati di poco: un'etichetta, non un bersaglio.
    for (let i = 1; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.arc(w * (offset - 0.1), 0, (field / 2) * (i / 5), 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? palette.accent : palette.ink;
      ctx.fill();
    }
  } else if (motif === 1) {
    // Bande orizzontali, larghe a caso ma sempre uguali per lo stesso disco.
    const bars = 4 + Math.round(offset * 10) % 3;
    const bar = field / (bars * 2);
    for (let i = 0; i < bars; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? palette.accent : palette.paper;
      ctx.fillRect(-w / 2, -field / 2 + i * bar * 2, w, bar);
    }
  } else if (motif === 2) {
    // Due triangoli: meta' busta di un colore, meta' dell'altro, con una linea
    // chiara in mezzo.
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.moveTo(-w / 2, field / 2);
    ctx.lineTo(w / 2, field / 2);
    ctx.lineTo(w / 2, -field / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.beginPath();
    ctx.moveTo(-w / 2, field / 2);
    ctx.lineTo(w / 2, -field / 2);
    ctx.stroke();
  } else {
    // Griglia di punti: la piu' quieta delle quattro, e la piu' leggibile da
    // lontano quando il motivo e' venuto a un disco che si guarda di sfuggita.
    const step = field / 6;
    ctx.fillStyle = palette.ink;
    for (let row = 1; row < 6; row += 1) {
      for (let col = -2; col <= 2; col += 1) {
        const shift = row % 2 === 0 ? step / 2 : 0;
        ctx.beginPath();
        ctx.arc(col * step + shift + offset * step, -field / 2 + row * step, Math.max(1, w / 40), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // Il titolo, su fino a tre righe, e il bordo inchiostro: la busta deve avere
  // un filo di margine, altrimenti sul muro sembra un buco.
  const lines = wrapTitle(spec.text);
  const size = Math.max(7, Math.round(w / 13));
  ctx.fillStyle = palette.ink;
  ctx.font = `bold ${size}px monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  lines.forEach((line, index) => {
    ctx.fillText(line, w * 0.07, field + size * (1.15 + index));
  });

  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = Math.max(1, w / 64);
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}

// La stessa cosa ma in un colore solo, per chi vuole una busta spenta (il
// retro, o una copia consumata). Non serve oggi: la tengo perche' il retro del
// pannello la usa come fondo e non voglio un secondo colore inventato in scena.
export const SLEEVE_BACK = '#0d0a10';
