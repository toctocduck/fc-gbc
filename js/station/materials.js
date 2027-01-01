// I materiali delle pareti e dei pavimenti, disegnati a mano in un canvas.
//
// Prima di questo file le pareti prendevano le "Prototype Textures" di Kenney
// dal repository GitHub di Calinou: sono griglie di prova per il level design,
// e una di quelle immagini ha stampato sopra "WALL / 1x1 meter / 1024x1024".
// In una stanza buia quel testo si legge benissimo, ed e' l'unica cosa che si
// legge. Non sono materiali: sono fogli di calibrazione.
//
// Qui ogni pattern e' disegnato in scala di grigi e poi moltiplicato per il
// colore del tema (che arriva come colore di istanza), quindi la stessa texture
// serve undici stanze senza sbiadire ed e' sempre coerente col resto della
// stanza. Le regole che rendono una texture credibile a 320x240:
//
// - si disegna *oltre* i bordi (le funzioni prendono i punti fuori dal canvas e
//   li rifanno dentro), se no la ripetizione mostra una cucitura;
// - il disegno grande conta piu' del rumore: macchie, colature, giunti sfasati;
// - ogni piastrella e ogni mattone ha il suo tono, non lo stesso;
// - i giunti hanno una faccia in luce e una in ombra, perche' una linea nera
//   piatta sembra disegnata col pennarello.
//
// Niente testo, niente numeri, niente lettere: un test lo controlla.

// Un generatore deterministico: la stessa stanza ha la stessa parete a ogni
// caricamento, e il disegno non cambia se si ricarica la pagina.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Un punto del canvas che si ripete: -3 su 256 fa 253. Serve per disegnare le
// forme a cavallo del bordo senza tagliarle.
const wrap = (value, size) => ((value % size) + size) % size;

function blob(ctx, x, y, radius, size, color, alpha) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx + radius < 0 || cy + radius < 0 || cx - radius > size || cy - radius > size) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Grana fina: puntini chiari e scuri. E' l'ultimo passaggio di quasi tutti i
// materiali, e senza, una superficie liscia sembra plastica.
function grain(ctx, size, rng, count, spread = 0.5) {
  for (let index = 0; index < count; index += 1) {
    const light = rng() < 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + Math.floor(rng() * 2 * spread);
    ctx.fillRect(Math.floor(x), Math.floor(y), s, s);
  }
}

// ---------------------------------------------------------------- intonaco
// La parete piu' comune: tinta unita con macchie di ripresa, un velo di sporco
// in basso e due o tre crepe sottili. Feriale di proposito.
function plaster(ctx, size, rng) {
  ctx.fillStyle = '#d8d6d2';
  ctx.fillRect(0, 0, size, size);
  for (let index = 0; index < 26; index += 1) {
    blob(ctx, rng() * size, rng() * size, 8 + rng() * 34, size,
      rng() < 0.5 ? '#e6e4e0' : '#cbc8c3', 0.10 + rng() * 0.10);
  }
  // Le riprese di cazzuola: archi larghi, quasi invisibili, che danno la
  // direzione del gesto di chi ha intonacato.
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 6;
  for (let index = 0; index < 5; index += 1) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.arc(x, y, 40 + rng() * 60, rng() * Math.PI, rng() * Math.PI + 1.2);
    ctx.stroke();
  }
  // Lo sporco e' una macchia larga, non un gradiente dal basso: la texture si
  // ripete, e un gradiente verticale dentro la texture diventa una cucitura
  // orizzontale ogni 1,6 metri di parete.
  blob(ctx, rng() * size, rng() * size, size * 0.42, size, '#8f8577', 0.07);
  blob(ctx, rng() * size, rng() * size, size * 0.28, size, '#9b9186', 0.05);
  // Crepe: una spezzata che si assottiglia.
  for (let index = 0; index < 2; index += 1) {
    let x = rng() * size;
    let y = rng() * size;
    ctx.strokeStyle = 'rgba(40,36,32,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 6; step += 1) {
      x += (rng() - 0.5) * 18;
      y += 6 + rng() * 10;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  grain(ctx, size, rng, 900);
}

// ---------------------------------------------------------------- cemento
// Gettato in casseforme: grana grossa, i segni orizzontali delle tavole e
// qualche macchia di umidita'.
function concrete(ctx, size, rng) {
  ctx.fillStyle = '#cfcfcb';
  ctx.fillRect(0, 0, size, size);
  for (let index = 0; index < 40; index += 1) {
    blob(ctx, rng() * size, rng() * size, 6 + rng() * 30, size,
      rng() < 0.5 ? '#dedddb' : '#bfbfbb', 0.10 + rng() * 0.12);
  }
  // Gli aggregati: sassolini chiari e scuri, di misura diversa.
  for (let index = 0; index < 240; index += 1) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(60,60,58,0.18)';
    const r = 0.6 + rng() * 1.8;
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // I giunti delle tavole: una riga chiara con l'ombra sotto, ogni 64 px.
  for (let y = 0; y < size; y += 64) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, y, size, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y + 1, size, 2);
  }
  // Un'efflorescenza: la macchia biancastra che il cemento fa quando assorbe.
  blob(ctx, rng() * size, rng() * size, 26, size, '#f2f1ee', 0.16);
  grain(ctx, size, rng, 1200, 0.8);
}

// ---------------------------------------------------------------- piastrelle
// `cells` piastrelle per lato: giunto con bevel (luce in alto, ombra in basso),
// tono diverso per ognuna, sporco dentro i giunti.
function tile(ctx, size, rng, cells = 2) {
  const step = size / cells;
  // Il fondo del giunto e' l'ombra fra due piastrelle: scuro, se no la fuga
  // sparisce e la parete sembra una griglia disegnata a matita.
  ctx.fillStyle = '#8b8884';
  ctx.fillRect(0, 0, size, size);
  for (let cy = 0; cy < cells; cy += 1) {
    for (let cx = 0; cx < cells; cx += 1) {
      const x = cx * step;
      const y = cy * step;
      const tone = 0.90 + rng() * 0.16;
      const base = Math.round(222 * tone);
      ctx.fillStyle = `rgb(${base},${base},${base - 4})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      // Il bevel: una linea chiara sul bordo alto e sinistro, una scura in
      // basso a destra. Sono quattro rettangoli da un pixel, ed e' quello che
      // fa leggere una piastrella come smaltata invece che come un quadrato.
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(x + 2, y + 2, step - 4, 2);
      ctx.fillRect(x + 2, y + 2, 2, step - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 2, y + step - 4, step - 4, 2);
      ctx.fillRect(x + step - 4, y + 2, 2, step - 4);
      // La macchia nella piastrella, diversa in ognuna.
      if (rng() < 0.5) blob(ctx, x + rng() * step, y + rng() * step, 6 + rng() * 14, size, 'rgba(255,255,255,0.5)', 0.06);
    }
  }
  // Il giunto sporco: puntini scuri dentro le fughe.
  for (let index = 0; index < 400; index += 1) {
    const x = rng() * size;
    const y = rng() * size;
    const onVertical = Math.abs(wrap(x, step)) < 2;
    const onHorizontal = Math.abs(wrap(y, step)) < 2;
    if (!onVertical && !onHorizontal) continue;
    ctx.fillStyle = 'rgba(40,38,34,0.20)';
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  }
  grain(ctx, size, rng, 500);
}

// ---------------------------------------------------------------- mattoni
// Corsi sfalsati di mezzo mattone, malta incassata, ogni mattone col suo tono.
function brick(ctx, size, rng, courses = 8) {
  const height = size / courses;
  const width = height * 2.2;
  ctx.fillStyle = '#b9b3a8';
  ctx.fillRect(0, 0, size, size);
  for (let course = 0; course < courses; course += 1) {
    const y = course * height;
    const offset = course % 2 === 0 ? 0 : width / 2;
    for (let x = -width; x < size + width; x += width) {
      const bx = x + offset;
      const tone = 0.86 + rng() * 0.20;
      const r = Math.round(198 * tone);
      const g = Math.round(186 * tone);
      const b = Math.round(172 * tone);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(bx + 2, y + 2, width - 4, height - 4);
      // Il filo di luce sotto il mattone e l'ombra sopra: la malta sta dietro.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(bx + 2, y + 2, width - 4, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(bx + 2, y + height - 3, width - 4, 1);
    }
  }
  grain(ctx, size, rng, 1400, 0.8);
}

// ---------------------------------------------------------------- assi
// Tavole verticali con la venatura lunga e un nodo ogni tanto.
function wood(ctx, size, rng, planks = 4) {
  const width = size / planks;
  ctx.fillStyle = '#c9bda9';
  ctx.fillRect(0, 0, size, size);
  for (let plank = 0; plank < planks; plank += 1) {
    const x = plank * width;
    const tone = 0.9 + rng() * 0.16;
    const base = Math.round(206 * tone);
    ctx.fillStyle = `rgb(${base},${Math.round(base * 0.94)},${Math.round(base * 0.82)})`;
    ctx.fillRect(x + 1, 0, width - 2, size);
    // La venatura: linee quasi verticali, una ogni pochi pixel, di lunghezza
    // diversa. Sono quello che distingue il legno da una cartella colorata.
    for (let index = 0; index < 14; index += 1) {
      const gx = x + 2 + rng() * (width - 4);
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(90,70,50,0.16)' : 'rgba(255,245,230,0.18)';
      ctx.lineWidth = 0.6 + rng();
      const start = rng() * size;
      const length = 20 + rng() * (size * 0.7);
      ctx.beginPath();
      ctx.moveTo(gx, start);
      ctx.quadraticCurveTo(gx + (rng() - 0.5) * 5, start + length / 2, gx + (rng() - 0.5) * 3, start + length);
      ctx.stroke();
    }
    // Il nodo.
    if (rng() < 0.6) {
      const nx = x + width / 2;
      const ny = rng() * size;
      ctx.strokeStyle = 'rgba(80,60,42,0.30)';
      ctx.lineWidth = 1;
      for (let ring = 1; ring <= 3; ring += 1) {
        ctx.beginPath();
        ctx.ellipse(nx, ny, ring * 2.2, ring * 3.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Il giunto fra due assi: ombra netta.
    ctx.fillStyle = 'rgba(50,38,26,0.42)';
    ctx.fillRect(x, 0, 2, size);
    ctx.fillStyle = 'rgba(255,246,232,0.20)';
    ctx.fillRect(x + 2, 0, 1, size);
  }
  grain(ctx, size, rng, 700);
}

// ---------------------------------------------------------------- carta da parati
// Righe verticali e un motivo piccolo fra una e l'altra: il muro di un
// corridoio d'albergo. La moquette stava anche sulle pareti, ed era la cosa piu'
// sbagliata della stanza: la carta da parati e' l'unico muro che deve *sembrare*
// tessuto ma non esserlo.
function wallpaper(ctx, size, rng) {
  ctx.fillStyle = '#d7d4cf';
  ctx.fillRect(0, 0, size, size);
  const period = 32;
  for (let x = 0; x < size; x += period) {
    // La riga: una chiara e una scura affiancate, cosi' si legge in rilievo
    // anche su una parete in penombra.
    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    ctx.fillRect(x, 0, 2, size);
    ctx.fillStyle = 'rgba(90,84,76,0.14)';
    ctx.fillRect(x + 2, 0, 1, size);
  }
  // Il motivo: un quadrifoglio di punti, uno ogni due righe, sfalsato in
  // verticale. Piccolo di proposito: a 256 la parete si vede da vicino.
  for (let x = period / 2; x < size; x += period * 2) {
    for (let y = period; y < size; y += period * 2) {
      ctx.fillStyle = 'rgba(120,104,86,0.20)';
      [[0, -3], [0, 3], [-3, 0], [3, 0]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 1.4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Le macchie di umidita' e lo sporco in basso: una carta da parati vecchia non
  // e' uniforme, e una parete uniforme sembra una texture.
  for (let index = 0; index < 10; index += 1) {
    blob(ctx, rng() * size, rng() * size, 10 + rng() * 26, size, '#a89a86', 0.06 + rng() * 0.05);
  }
  grain(ctx, size, rng, 700);
}

// ---------------------------------------------------------------- moquette
// La moquette di un corridoio d'albergo: trama fitta e un disegno a rombi
// appena percettibile.
function carpet(ctx, size, rng) {
  ctx.fillStyle = '#c6c6c4';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let x = -size; x < size * 2; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, size);
    ctx.lineTo(x + size, 0);
    ctx.stroke();
  }
  // L'ordito: migliaia di trattini corti, che a distanza diventano la peluria.
  for (let index = 0; index < 5200; index += 1) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.20)';
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 2);
  }
  // Il disegno della moquette: due toni larghi che si alternano, perche' una
  // moquette a tinta unica in un corridoio e' un tappeto di cemento.
  for (let index = 0; index < 8; index += 1) {
    blob(ctx, rng() * size, rng() * size, size * 0.16, size,
      rng() < 0.5 ? '#d2d0cc' : '#b8b6b2', 0.10);
  }
}

// ---------------------------------------------------------------- metallo
// Lamiera spazzolata: righe orizzontali, ogni tanto un'ombra che le interrompe.
function metal(ctx, size, rng) {
  ctx.fillStyle = '#cfd2d4';
  ctx.fillRect(0, 0, size, size);
  for (let index = 0; index < 260; index += 1) {
    const y = rng() * size;
    ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 0.5 + rng();
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rng() - 0.5) * 2);
    ctx.stroke();
  }
  for (let index = 0; index < 6; index += 1) {
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(0, rng() * size, size, 2 + rng() * 6);
  }
  grain(ctx, size, rng, 500);
}

// Il catalogo dei muri. `paint` e' la funzione, `note` il perche' in una riga.
export const WALL_PATTERNS = {
  plaster: { paint: plaster, note: 'intonaco, il default di un interno qualunque' },
  concrete: { paint: concrete, note: 'cemento a vista: garage, sottopassi, magazzini' },
  tile: { paint: (ctx, size, rng) => tile(ctx, size, rng, 2), note: 'grès grande, pareti lavabili' },
  tilefine: { paint: (ctx, size, rng) => tile(ctx, size, rng, 4), note: 'piastrelle piccole, bagni e reparti' },
  brick: { paint: (ctx, size, rng) => brick(ctx, size, rng, 8), note: 'mattoni a vista' },
  wood: { paint: (ctx, size, rng) => wood(ctx, size, rng, 4), note: 'perlinato, sale d\'ascolto e barche' },
  carpet: { paint: carpet, note: 'moquette, e i pavimenti che si calpestano' },
  wallpaper: { paint: wallpaper, note: 'carta da parati: righe e un motivo piccolo' },
  metal: { paint: metal, note: 'lamiera spazzolata, vani di servizio' },
};

// Un tema, un muro. `repeat` e' quante volte la texture gira su una cella di
// 3,2 m: 1 vuol dire un disegno ogni 3,2 m (intonaco), 3 vuol dire piastrelle
// da 40 cm (bagni). Sotto non c'e' piu' il file remoto che le sostituiva.
export const WALL_MATERIALS = {
  shop: { pattern: 'plaster', repeat: 2 },
  ascolto: { pattern: 'wood', repeat: 2 },
  pool: { pattern: 'tile', repeat: 3 },
  backrooms: { pattern: 'tilefine', repeat: 2 },
  mall: { pattern: 'tile', repeat: 2 },
  office: { pattern: 'plaster', repeat: 2 },
  garage: { pattern: 'concrete', repeat: 2 },
  hotel: { pattern: 'wallpaper', repeat: 2 },
  hospital: { pattern: 'tilefine', repeat: 3 },
  airport: { pattern: 'tile', repeat: 2 },
  supermarket: { pattern: 'tile', repeat: 2 },
  storage: { pattern: 'concrete', repeat: 2 },
  gate: { pattern: 'concrete', repeat: 2 },
  cattedrale: { pattern: 'brick', repeat: 2 },
  parco: { pattern: 'plaster', repeat: 2 },
  salottonero: { pattern: 'tilefine', repeat: 2 },
  salottobianco: { pattern: 'tile', repeat: 2 },
  cortile: { pattern: 'plaster', repeat: 2 },
  strada: { pattern: 'concrete', repeat: 2 },
  giardino: { pattern: 'plaster', repeat: 2 },
  zen: { pattern: 'wood', repeat: 2 },
  piazzale: { pattern: 'concrete', repeat: 2 },
  ponte: { pattern: 'metal', repeat: 3 },
};

// Un tema senza materiale dichiarato non resta con la parete nuda: prende
// l'intonaco, che e' quello che sta sotto a tutto.
export function wallMaterialFor(themeId, fallback = 'plaster') {
  const entry = WALL_MATERIALS[themeId];
  if (entry && WALL_PATTERNS[entry.pattern]) return entry;
  return { pattern: fallback, repeat: 2 };
}

// Disegna un materiale su un canvas gia' pronto. Torna il pattern davvero usato
// (non quello chiesto: un nome sbagliato ricade sull'intonaco), cosi' i test
// possono controllare il ricadere senza un DOM.
export function paintWall(ctx, size, pattern, seed = 1) {
  const name = WALL_PATTERNS[pattern] ? pattern : 'plaster';
  const rng = mulberry32(seed);
  WALL_PATTERNS[name].paint(ctx, size, rng);
  return name;
}
