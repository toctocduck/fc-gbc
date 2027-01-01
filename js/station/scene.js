// three.js con vocazione 32 bit: risoluzione interna 320x240, nessun
// antialiasing, nebbia densa, texture piccole con filtro nearest, geometria a
// scatole.
//
// La scena non conosce la pianta: la legge da world.js. Qui si traducono stanze,
// arredi e luci in mesh. Il negozio e' la prima stanza, le altre sono gli
// ambienti liminali che si aprono dietro, ognuno con il suo pavimento, il suo
// soffitto, il suo colore e i suoi arredi. L'unica cosa che non appartiene a
// nessuna stanza e' l'iPod: sta in mano, attaccato alla camera.
import {
  RES, CELL, WALL_H, FOG_DENSITY, COLORS, TORCH, ALBEDO_CURVE, AMBIENT,
} from './config.js';
import { chevronZig, curtainField } from './profile.js';
import { wallMaterialFor, paintWall } from './materials.js';
import {
  WALL_CELLS, LOW_WALLS, LIGHTS, ROOMS, PROPS, LOOSE, SKIRTS, DOORS, DOOR_CHEEKS,
  CANALS, CANAL_CELLS, ZONES, STATUE_SCALE, GRID_W, GRID_H, EXITS, SHORE,
  isOpenCell, roomAt, roomRect, wallHeightAt, pointFree, skylineBlocks, fogDensityFor,
  inShore, NAVES, NAVE_PIER, navePoint, BRIDGES, COLLECTION,
} from './world.js';
import { eyePosition } from './sim.js';
import { PROPS as SHORE_PROPS, GULLS, HORIZON, WAVES, SEGMENTS } from './shore.js';
import { seaWaves, seaHeight } from './sea.js';
import { createIpod, IPOD_REST } from './ipod.js';
import { createPhysics } from './physics.js';
import { createFlashlight, TORCH_HAND } from './flashlight.js';
import { fovFor, handStretch, FOV } from './viewport.js';
import { placePresence } from './presence.js';
import { makePropBuilder } from './decor.js';
import { paintNeon } from './neon.js';
import { sleeveSpec, paintSleeve } from './sleeve.js';
import { modelUrlFor } from './remote.js';
import { createGeometryCache } from './geometry.js';

// Il disegno del neon vive in neon.js, senza three: qui si riesporta perche' il
// resto della scena e gli arredi lo usano da sempre da questo modulo.
export { paintNeon };

// three.js non si importa piu' come modulo nudo: lo passa main.js, che puo'
// provare piu' di un CDN e dire all'utente quale dei due ha fallito. Cosi' un
// import map bloccato o un CDN giu' non si portano dietro tutto il negozio.
let THREE = null;

export function installThree(three) {
  THREE = three || null;
  return THREE;
}

function ensureThree() {
  if (!THREE) throw new Error('three.js non e stato passato alla scena');
  return THREE;
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// Il canvas si tiene, non solo la texture: la busta di un disco si ridipinge
// quando arriva la copertina vera, e per farlo serve il contesto 2D che l'ha
// disegnata la prima volta.
function makeCanvasTexture(w, h, painter) {
  ensureThree();
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  painter(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { canvas, ctx, texture };
}

function makeTexture(w, h, painter) {
  return makeCanvasTexture(w, h, painter).texture;
}

const hex = (value) => `#${new THREE.Color(value).getHexString()}`;

const noise = (ctx, w, h, amount, alpha) => {
  for (let i = 0; i < amount; i += 1) {
    const x = Math.floor(Math.random() * w);
    const y = Math.floor(Math.random() * h);
    const size = Math.random() < 0.8 ? 1 : 2;
    ctx.fillStyle = `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.fillRect(x, y, size, size);
  }
};

// Testo su piu' righe dentro una larghezza, senza misurare a mano ogni volta.
function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(' ');
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const attempt = line ? `${line} ${word}` : word;
    if (ctx.measureText(attempt).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = attempt;
    }
  });
  if (line) lines.push(line);
  return lines;
}

// --------------------------------------------------------------- materiali
// Ogni stanza ha il suo pavimento: il pattern cambia con la famiglia, il colore
// con la stanza. Il disegno e' in scala di grigi chiari e il colore lo mette il
// materiale, cosi' una sola funzione serve undici ambienti.
export function patternTexture(pattern = 'concrete', base = 0xcccccc, accent = null, size = 64) {
  const dark = 'rgba(0,0,0,0.28)';
  const light = 'rgba(255,255,255,0.16)';
  return makeTexture(size, size, (ctx, w, h) => {
    ctx.fillStyle = hex(base);
    ctx.fillRect(0, 0, w, h);

    if (pattern === 'wood') {
      const plank = 8;
      for (let y = 0; y < h; y += plank) {
        ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.05})`;
        ctx.fillRect(0, y, w, plank - 1);
        ctx.fillStyle = dark;
        ctx.fillRect(0, y + plank - 1, w, 1);
        const seam = Math.floor(Math.random() * w);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(seam, y, 1, plank - 1);
        for (let i = 0; i < 6; i += 1) {
          ctx.fillStyle = 'rgba(0,0,0,0.10)';
          ctx.fillRect(Math.random() * w, y + Math.random() * (plank - 1), 4 + Math.random() * 10, 1);
        }
      }
    } else if (pattern === 'tile') {
      const tile = 16;
      for (let y = 0; y < h; y += tile) {
        for (let x = 0; x < w; x += tile) {
          const shade = Math.random() < 0.5 ? 0.03 : 0.09;
          ctx.fillStyle = `rgba(255,255,255,${shade})`;
          ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
        }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.30)';
      for (let i = 0; i <= w; i += tile) {
        ctx.beginPath();
        ctx.moveTo(i + 0.5, 0);
        ctx.lineTo(i + 0.5, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i + 0.5);
        ctx.lineTo(w, i + 0.5);
        ctx.stroke();
      }
      // Riflesso dell'acqua sulle mattonelle.
      ctx.fillStyle = 'rgba(200,240,255,0.10)';
      ctx.fillRect(0, 6, w, 3);
      ctx.fillRect(0, 38, w, 2);
    } else if (pattern === 'wallpaper') {
      for (let x = 0; x < w; x += 8) {
        ctx.fillStyle = x % 16 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)';
        ctx.fillRect(x, 0, 4, h);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      for (let y = 0; y < h; y += 12) {
        for (let x = 4; x < w; x += 16) ctx.fillRect(x, y + 4, 2, 2);
      }
      // Macchie di umidita' in basso: il segnale che nessuno passa da anni.
      ctx.fillStyle = 'rgba(90,70,20,0.14)';
      ctx.fillRect(0, h - 12, w, 12);
    } else if (pattern === 'linoleum') {
      for (let i = 0; i < 260; i += 1) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, 31, w, 1);
      ctx.fillRect(31, 0, 1, h);
    } else if (pattern === 'carpet') {
      for (let i = 0; i < 900; i += 1) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.16)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }
      for (let x = 0; x < w; x += 3) {
        ctx.fillStyle = 'rgba(0,0,0,0.05)';
        ctx.fillRect(x, 0, 1, h);
      }
    } else if (pattern === 'terrazzo') {
      ctx.fillStyle = hex(base);
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 220; i += 1) {
        const palette = ['rgba(255,255,255,0.35)', 'rgba(0,0,0,0.25)', 'rgba(120,90,80,0.30)', 'rgba(90,120,120,0.30)'];
        ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
        ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, 0, w, 1);
      ctx.fillRect(0, 0, 1, h);
    } else if (pattern === 'gravel') {
      for (let i = 0; i < 420; i += 1) {
        const radius = 0.6 + Math.random() * 1.6;
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.24)';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pattern === 'asphalt') {
      for (let i = 0; i < 500; i += 1) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.20)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      }
      // Chiazza piu' chiara al centro: l'asfalto vecchio si sbianca.
      ctx.fillStyle = 'rgba(200,205,215,0.045)';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (pattern === 'grass') {
      for (let i = 0; i < 900; i += 1) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(140,190,120,0.16)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, y, 1, 1 + Math.random() * 2);
      }
    } else if (pattern === 'slate') {
      // Lastre nere: quattro corsi di pietra con la fuga scura in mezzo. Il
      // pavimento delle logge non e' una texture decorata, e' pietra, e la
      // differenza si vede quando la torcia lo attraversa di taglio.
      const slab = 32;
      for (let y = 0; y < h; y += slab) {
        for (let x = 0; x < w; x += slab) {
          ctx.fillStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.045})`;
          ctx.fillRect(x + 1, y + 1, slab - 2, slab - 2);
        }
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      for (let i = 0; i <= w; i += slab) {
        ctx.beginPath();
        ctx.moveTo(i + 0.5, 0);
        ctx.lineTo(i + 0.5, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i + 0.5);
        ctx.lineTo(w, i + 0.5);
        ctx.stroke();
      }
      for (let i = 0; i < 24; i += 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.035)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 9, 1);
      }
    } else if (pattern === 'chevron') {
      // Il pavimento a zigzag della stanza rossa: due colori, una V sola. Si
      // disegna con una spezzata per banda e non riga per riga, perche' una
      // banda e' un poligono e un poligono si riempie una volta — la versione a
      // rettangoli faceva quattromila fillRect per tessera, e le tessere sono
      // una per stanza.
      //
      // La V ha periodo `w/2` e ampiezza una banda: a 64 px combacia con se
      // stessa sul bordo, quindi il pavimento si puo' ripetere senza cuciture.
      // L'ombra della fuga non c'e': la stanza e' gia' buia, e un pavimento che
      // si scurisce due volte diventa grigio.
      const dark = accent ? hex(accent) : 'rgba(0,0,0,0.62)';
      const band = Math.max(6, Math.round(h / 5));
      const period = w / 2;
      const zig = (x) => chevronZig(x, period, band);
      const stripe = (offset) => {
        ctx.beginPath();
        ctx.moveTo(0, zig(0) + offset);
        for (let x = 1; x <= w; x += 1) ctx.lineTo(x, zig(x) + offset);
        for (let x = w; x >= 0; x -= 1) ctx.lineTo(x, zig(x) + offset + band);
        ctx.closePath();
        ctx.fill();
      };
      ctx.fillStyle = dark;
      for (let offset = -band * 2; offset < h + band * 2; offset += band * 2) stripe(offset);
    } else if (pattern === 'marble') {
      // Marmo chiaro: venature lunghe, non macchie. Si disegnano come linee
      // spezzate che attraversano la lastra, poi una seconda passata piu' tenue
      // accanto alla prima, che e' come si comporta una vena.
      for (let i = 0; i < 5; i += 1) {
        const startY = Math.random() * h;
        ctx.strokeStyle = `rgba(120,116,104,${0.18 + Math.random() * 0.16})`;
        ctx.lineWidth = 0.6 + Math.random() * 1.2;
        ctx.beginPath();
        ctx.moveTo(0, startY);
        let y = startY;
        for (let x = 0; x <= w; x += 8) {
          y += (Math.random() - 0.5) * 7;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(0, startY + 1.5);
        let y2 = startY + 1.5;
        for (let x = 0; x <= w; x += 8) {
          y2 += (Math.random() - 0.5) * 7;
          ctx.lineTo(x, y2);
        }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(0, 0, w, 2);
    } else if (pattern === 'white') {
      ctx.fillStyle = hex(base);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 1);
      for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(w - 6, 0, 6, h);
    } else {
      for (let i = 0; i < 40; i += 1) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(14, h);
      ctx.stroke();
    }

    ctx.fillStyle = accent ? hex(accent) : light;
    ctx.globalAlpha = 0.05;
    ctx.fillRect(0, 0, w, 2);
    ctx.globalAlpha = 1;
    noise(ctx, w, h, 160, 0.35);
  });
}

// Muri: il disegno viene da materials.js, il colore arriva dall'istanza, quindi
// la stessa texture serve undici stanze senza sbiadire. Prima erano le
// "Prototype Textures" di Kenney scaricate da GitHub: griglie UV da level
// design, con "WALL 1x1 meter" stampato sopra. In una stanza buia quel testo
// era la cosa piu' leggibile della parete.
export function wallTexture(pattern = 'plaster', seed = 3) {
  // `paintWall` vuole (contesto, lato, pattern, seme): passare anche l'altezza
  // sposta tutto di un posto, il pattern diventa 256 e il seme diventa il nome,
  // e ogni muro della casa ricade sull'intonaco. E' successo, e per un po' tutte
  // le pareti hanno avuto la stessa faccia.
  return makeTexture(256, 256, (ctx, w) => paintWall(ctx, w, pattern, seed));
}

// Una texture di muro per tema, costruita una volta e riusata: i gruppi di muri
// sono uno per tema, e rifare il disegno a ogni gruppo vorrebbe dire ventitre
// canvas identici in memoria.
const wallMaps = new Map();
function wallMapFor(themeId) {
  if (!themeId) return wallTexture();
  const cached = wallMaps.get(themeId);
  if (cached) return cached;
  const entry = wallMaterialFor(themeId);
  // Il seme viene dal nome del tema: lo stesso tema ha la stessa parete a ogni
  // caricamento, e due temi non hanno le stesse macchie.
  let seed = 7;
  for (let index = 0; index < themeId.length; index += 1) seed = (seed * 31 + themeId.charCodeAt(index)) % 100003;
  const map = makeTexture(256, 256, (ctx, w) => paintWall(ctx, w, entry.pattern, seed));
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  // La cella e' 3,2 x 7,6 m: la ripetizione verticale segue l'altezza, cosi' le
  // piastrelle restano quadrate anche su una parete alta sette metri. Arrotondata
  // a un intero: con 4,75 giri ogni cella finisce a meta' disegno, e il muro
  // successivo ricomincia da capo -- una cucitura ogni 3,2 m, che su una
  // piastrella si vede benissimo. Un giro in piu' cambia il formato del 5 per
  // cento: non si vede.
  map.repeat.set(entry.repeat, Math.max(entry.repeat, Math.round(entry.repeat * (WALL_H / CELL))));
  wallMaps.set(themeId, map);
  return map;
}

// Vetrina sulla strada: pioggia, insegne fuori fuoco, notte.
export function streetTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, hex(COLORS.street));
    gradient.addColorStop(1, '#1a1030');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 10; i += 1) {
      const color = Math.random() < 0.5 ? '255,79,163' : (Math.random() < 0.6 ? '83,232,255' : '255,194,122');
      ctx.fillStyle = `rgba(${color},${0.08 + Math.random() * 0.16})`;
      ctx.fillRect(Math.floor(Math.random() * w), Math.floor(Math.random() * (h * 0.6)), 1 + Math.floor(Math.random() * 4), 8 + Math.floor(Math.random() * 20));
    }

    ctx.strokeStyle = 'rgba(200,220,255,0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 26; i += 1) {
      const x = Math.floor(Math.random() * w);
      const y = Math.floor(Math.random() * h);
      ctx.beginPath();
      ctx.moveTo(x + 0.5, y);
      ctx.lineTo(x + 0.5, y + 3 + Math.floor(Math.random() * 5));
      ctx.stroke();
    }
  });
}

// Insegna al neon: testo con alone, sfondo trasparente, mescolato in addizione.
export function neonTexture(text, color = COLORS.neon) {
  return makeTexture(256, 64, (ctx, w, h) => paintNeon(ctx, w, h, text, color));
}

// La copertina appesa. Una texture per titolo, non per stanza: le stanze di una
// suite sono lo stesso disco, quindi la stessa busta — e la si disegna una volta
// sola anche quando le stanze sono otto.
const SLEEVES = new Map();

// Due misure e non una, perche' i due disegni non hanno bisogno della stessa
// carta. La busta dipinta e' un disegno a campiture: a 128 px e' gia' finita, e
// sessanta texture da 128 costano quattro megabyte. La copertina vera e' una
// fotografia con un titolo scritto piccolo piccolo dentro, e a 128 quel titolo
// diventa fango: da 256 in su' si legge, e si legge solo per le copertine che
// arrivano davvero.
const SLEEVE_PAINTED = 128;
const SLEEVE_PHOTO = 256;

export function sleeveTexture(text, cover = null) {
  const key = String(text);
  const found = SLEEVES.get(key);
  if (found) {
    if (!found.cover && cover) found.cover = cover;
    return found.texture;
  }
  const spec = sleeveSpec(key);
  const entry = makeCanvasTexture(SLEEVE_PAINTED, SLEEVE_PAINTED, (ctx, w, h) => paintSleeve(ctx, w, h, spec));
  entry.cover = cover;
  SLEEVES.set(key, entry);
  return entry.texture;
}

// La copertina vera, se il server la lascia arrivare.
//
// L'URL e' nell'm3u, riga `#EXTIMG`, e il gioco ce l'ha da sempre: quello che
// manca e' `Access-Control-Allow-Origin` su tommascroce.it. Senza, WebGL
// rifiuta l'immagine come texture (nella HUD si vede lo stesso, perche' li' e'
// un `<img>` e il canvas non c'entra). Invece di scegliere adesso, si prova:
// una richiesta sola, la prima copertina, e se passa si ridipinge ogni busta
// dentro il suo canvas. Se non passa, resta il disegno — che non e' un ripiego
// di fortuna, e' la busta che il gioco ha oggi.
//
// `coversChecked` e' di modulo e non di scena: la prova si fa una volta per
// pagina, anche se la scena viene ricostruita.
let coversChecked = false;

function upgradeSleeves(remote) {
  if (!remote || coversChecked) return;
  const entries = [...SLEEVES.values()].filter((entry) => entry.cover);
  if (!entries.length) return;
  coversChecked = true;
  const repaint = (entry) => (tex) => {
    if (!tex || !tex.image) return;
    const image = tex.image;
    // Il canvas si allarga adesso, non prima: una copertina che non arriva non
    // deve costare la memoria di una copertina che c'e'. Ridimensionare il
    // canvas invalida la texture, e `needsUpdate` qui sotto la fa risalire —
    // l'ingombro sulla parete non cambia, perche' le UV del pannello sono 0..1.
    if (entry.canvas.width !== SLEEVE_PHOTO) {
      entry.canvas.width = SLEEVE_PHOTO;
      entry.canvas.height = SLEEVE_PHOTO;
    }
    const width = entry.canvas.width;
    const height = entry.canvas.height;
    entry.ctx.clearRect(0, 0, width, height);
    // Le copertine di faircamp sono quadrate (480x480), ma la stessa cartella
    // serve anche l'immagine dell'artista, che e' 480x213: se un giorno una
    // copertina arriva non quadrata si incornicia, non si schiaccia.
    const scale = Math.min(width / image.width, height / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    entry.ctx.fillStyle = '#0d0a10';
    entry.ctx.fillRect(0, 0, width, height);
    entry.ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    // Una fotografia a 256 px con il filtro nearest, vista da tre metri, stride
    // come una moquette: i mipmap servono al rimpicciolimento. L'ingrandimento
    // resta nearest, quindi la copertina da vicino e' squadrata come tutto il
    // resto del gioco — e' solo la distanza a diventare liscia.
    entry.texture.generateMipmaps = true;
    entry.texture.minFilter = THREE.NearestMipmapLinearFilter;
    entry.texture.needsUpdate = true;
  };
  remote.texture(entries[0].cover, (first) => {
    if (!first) return;
    entries.forEach((entry) => {
      if (entry === entries[0]) repaint(entry)(first);
      else remote.texture(entry.cover, repaint(entry));
    });
  });
}


// Scambia la mappa procedurale di un materiale con la texture remota del tema
// quando arriva: stessa ripetizione, stesso filtro nearest. Se non arriva
// (rete giu', URL sbagliato) resta la mappa procedurale di sempre.
// Un rettangolo meno un altro rettangolo: fino a quattro pezzi. Serve al fondo
// sotto tutto, che sotto una passerella non c'e' — li' il pavimento scende di
// trenta metri e un piano a meno due e mezzo lo tapperebbe.
function cutRect(rect, hole) {
  if (hole.x0 >= rect.x1 - 1e-6 || hole.x1 <= rect.x0 + 1e-6
    || hole.z0 >= rect.z1 - 1e-6 || hole.z1 <= rect.z0 + 1e-6) return [rect];
  const pieces = [];
  if (hole.z0 > rect.z0 + 1e-6) pieces.push({ x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: hole.z0 });
  if (hole.z1 < rect.z1 - 1e-6) pieces.push({ x0: rect.x0, x1: rect.x1, z0: hole.z1, z1: rect.z1 });
  const z0 = Math.max(rect.z0, hole.z0);
  const z1 = Math.min(rect.z1, hole.z1);
  if (hole.x0 > rect.x0 + 1e-6) pieces.push({ x0: rect.x0, x1: hole.x0, z0, z1 });
  if (hole.x1 < rect.x1 - 1e-6) pieces.push({ x0: hole.x1, x1: rect.x1, z0, z1 });
  return pieces;
}

// Un colore di tema, passato per la curva dell'albedo (vedi ALBEDO_CURVE in
// config.js): alza le ombre e lascia stare i chiari. Una funzione sola per tutti
// i posti in cui un colore del tema diventa una superficie — muri, parapetti,
// battiscopa, pavimenti, soffitti — cosi' se un giorno si cambia idea sulla luce
// si cambia qui e non in dodici punti.
export function lifted(color) {
  const lift = new THREE.Color(color);
  lift.r = Math.pow(lift.r, ALBEDO_CURVE);
  lift.g = Math.pow(lift.g, ALBEDO_CURVE);
  lift.b = Math.pow(lift.b, ALBEDO_CURVE);
  return lift.getHex();
}

export function createScene(canvas, options = {}) {
  const { three = null, motion = true, remote = null, found = [] } = options;
  if (three) installThree(three);
  ensureThree();
  // `high-performance` e non `low-power`: la scena e' fatta di migliaia di mesh
  // e di una ventina di luci, e chiedere al sistema la scheda parsimoniosa era
  // una richiesta che il disegno smentiva. La parsimonia si fa con la nebbia e
  // con i pixel grossi, non lasciando che il lavoro finisca sull'integrata.
  // Le geometrie si chiedono per misura: i pavimenti di due stanze uguali sono
  // lo stesso piano, non due (vedi geometry.js). Il mare resta fuori perche' lo
  // si anima vertice per vertice.
  const geo = createGeometryCache(THREE);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(RES.w, RES.h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(new THREE.Color(COLORS.fog), 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(COLORS.fog, FOG_DENSITY);

  // Il fondo si allontana: fuori si vede oltre il parapetto, e una citta' a
  // cento metri non e' un dettaglio da ritagliare col piano lontano.
  const SKY_RADIUS = 150;
  const camera = new THREE.PerspectiveCamera(70, RES.w / RES.h, 0.06, 320);
  camera.rotation.order = 'YXZ';
  // La camera sta dentro la scena perche' l'iPod e' un suo figlio: cosi' resta in
  // mano qualunque cosa si guardi, senza conti per frame.
  scene.add(camera);

  // La luce d'ambiente e' quella di una stanza chiusa: fuori e' la luna, e la
  // scena la alza quando si e' all'aperto (vedi `sky` piu' sotto).
  const ambient = new THREE.AmbientLight(AMBIENT.color, AMBIENT.intensity);
  scene.add(ambient);

  // ---------------------------------------------------------------- il cielo
  // Sopra i cortili non c'e' un soffitto, c'e' il cielo: una calotta con un
  // gradiente notturno, esclusa dalla nebbia (altrimenti sarebbe nera), con
  // qualche stella e la sagoma della citta' oltre i parapetti. Da dentro non si
  // vede niente di tutto questo, perche' il soffitto lo copre: e' quello che
  // rende l'uscita un'uscita e non una stanza piu' grande.
  const skyTexture = makeTexture(8, 64, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#04060d');
    gradient.addColorStop(0.5, '#0a1322');
    gradient.addColorStop(0.84, '#17253a');
    gradient.addColorStop(1, '#22303f');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  });
  const sky = new THREE.Mesh(
    geo.sphere(SKY_RADIUS, 16, 12),
    new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  // La stazione non e' quadrata: il centro della pianta e' il centro della
  // griglia, non il centro di un lato.
  const worldW = GRID_W * CELL;
  const worldD = GRID_H * CELL;
  sky.position.set(worldW / 2, 0, worldD / 2);
  sky.renderOrder = -2;
  scene.add(sky);

  // Stelle: meta' superiore della calotta, punti che non si muovono.
  const starCount = 260;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const height = 0.08 + Math.random() * 0.92;
    const radius = Math.sqrt(1 - height * height) * (SKY_RADIUS - 4);
    starPositions[i * 3] = Math.cos(angle) * radius;
    starPositions[i * 3 + 1] = height * (SKY_RADIUS - 4);
    starPositions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ color: 0xdfe9ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false, depthWrite: false }),
  );
  stars.position.copy(sky.position);
  stars.renderOrder = -1;
  scene.add(stars);

  // La citta' oltre il muro: casamenti neri che la nebbia sbiadisce fin quasi a
  // sparire. Sono il motivo per cui il cortile non finisce nel vuoto, e non si
  // possono raggiungere. Dove stanno lo decide world.js, che conosce la pianta:
  // qui si costruiscono soltanto. Prima la posizione era un anello di raggio
  // 80-132 metri intorno al centro della griglia, e la griglia e' 329 x 186:
  // ventinove casamenti cadevano dentro le stanze, lastre nere in mezzo ai
  // corridoi che si attraversavano, perche' un fondale non ha collisione.
  const skylineMaterial = new THREE.MeshBasicMaterial({ color: 0x101823 });
  const skyline = new THREE.Group();
  skylineBlocks().forEach((block) => {
    const mesh = new THREE.Mesh(
      geo.box(block.width, block.height, block.depth),
      skylineMaterial,
    );
    mesh.position.set(block.x, block.height / 2 - 0.4, block.z);
    mesh.rotation.y = block.yaw;
    skyline.add(mesh);
  });
  scene.add(skyline);

  // La nebbia di ogni stanza, calcolata una volta: la densita' la decide
  // `fogDensityFor` in world.js, che la misura sulla diagonale della stanza,
  // gli esterni hanno quella del loro tema, piu' rada e piu' fredda. Serve una
  // tabella e non un calcolo per frame, altrimenti si allocano colori sessanta
  // volte al secondo.
  const FOG_BY_ROOM = new Map(ROOMS.map((room) => [
    room.id,
    {
      density: fogDensityFor(room),
      color: new THREE.Color(room.theme.fog ? room.theme.fog.color : COLORS.fog),
    },
  ]));

  // Fondo sotto tutto: se un buco nella pianta si vede, si vede nero, non bianco.
  // Sta sotto il fondo delle vasche, altrimenti coprirebbe l'acqua.
  const baseMaterial = new THREE.MeshBasicMaterial({ color: COLORS.fog });
  const basePieces = BRIDGES.reduce(
    (pieces, bridge) => pieces.flatMap((piece) => cutRect(piece, bridge.rect)),
    [{ x0: 0, x1: worldW, z0: 0, z1: worldD }],
  );
  basePieces.forEach((piece) => {
    const width = piece.x1 - piece.x0;
    const depth = piece.z1 - piece.z0;
    if (width < 0.02 || depth < 0.02) return;
    const base = new THREE.Mesh(geo.plane(width, depth), baseMaterial);
    base.rotation.x = -Math.PI / 2;
    base.position.set((piece.x0 + piece.x1) / 2, -2.6, (piece.z0 + piece.z1) / 2);
    scene.add(base);
  });

  // ------------------------------------------------------- pavimenti e soffitti
  // Una stanza, un pavimento: il pattern viene dalla famiglia, il colore pure.
  const rainMaps = [];
  // Il pavimento attorno alla vasca: quattro pezzi, non un piano solo, perche'
  // la vasca e' un buco vero e sotto l'acqua si deve vedere il fondo.
  const floorPiece = (room, x0, x1, z0, z1) => {
    const width = x1 - x0;
    const depth = z1 - z0;
    // Il canale tocca i due lati corti della stanza: due dei quattro pezzi di
    // pavimento hanno larghezza zero, e un piano largo zero non si disegna.
    if (width < 0.02 || depth < 0.02) return;
    // `patternAccent` esiste per i pavimenti a due colori: senza, lo zigzag non
    // avrebbe il secondo colore da cui prendere il nome.
    const accent = room.theme.patternAccent === undefined ? null : lifted(room.theme.patternAccent);
    const map = patternTexture(room.theme.pattern, lifted(room.theme.floor), accent);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, width / 3.2), Math.max(1, depth / 3.2));
    const piece = new THREE.Mesh(
      geo.plane(width, depth),
      new THREE.MeshLambertMaterial({ map }),
    );
    piece.rotation.x = -Math.PI / 2;
    piece.position.set((x0 + x1) / 2, 0.004, (z0 + z1) / 2);
    scene.add(piece);
  };

  let ceilings = 0;
  ROOMS.forEach((room) => {
    const { x0, x1, z0, z1 } = room.rect;
    if (room.bridge) {
      // Il pavimento della passerella e' una L, non un rettangolo: lo disegna
      // il blocco qui sotto, insieme al pozzo.
    } else if (room.basin) {
      const b = room.basin;
      floorPiece(room, x0, x1, z0, b.z0);
      floorPiece(room, x0, x1, b.z1, z1);
      floorPiece(room, x0, b.x0, b.z0, b.z1);
      floorPiece(room, b.x1, x1, b.z0, b.z1);
    } else {
      floorPiece(room, x0, x1, z0, z1);
    }
    const width = x1 - x0;
    const depth = z1 - z0;

    // All'aperto il soffitto non c'e'. Prima c'era un piano all'altezza del
    // muro anche sui cortili, e la stanza senza soffitto diventava una scatola
    // grigia alta tre metri: il difetto peggiore di tutti, perche' si vedeva
    // subito che mancava il cielo.
    if (!room.ceiling) return;
    const ceiling = new THREE.Mesh(
      geo.plane(width, depth),
      new THREE.MeshLambertMaterial({ color: lifted(room.theme.ceil) }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(room.center.x, room.height, room.center.z);
    scene.add(ceiling);
    ceilings += 1;
  });


  // ------------------------------------------------------------ la passerella
  // Un cortile per braccio non ha piu' il pavimento: ha un ballatoio largo
  // 3.4 m che corre lungo la facciata e, in fondo, attraversa il vuoto. Il resto
  // della fascia e' un pozzo di trenta metri con un bosco in fondo. Non e'
  // decorazione: e' l'unico punto del gioco in cui si vede sotto il pavimento,
  // e la ringhiera che lo separa dal ballatoio e' anche il solido che ferma il
  // passo (vedi BRIDGE_RAILS in world.js: la linea e' una sola).
  const bridgeSteel = new THREE.MeshLambertMaterial({ color: 0x2c2e33 });
  const bridgeGround = new THREE.MeshLambertMaterial({ color: 0x141f16 });
  const bridgeLeaf = new THREE.MeshLambertMaterial({ color: 0x1f3a26 });
  const pitSkin = new THREE.MeshLambertMaterial({ map: wallTexture(), color: 0x7e858d });
  let bridgeRails = 0;
  let bridgePits = 0;
  let bridgeTrees = 0;
  BRIDGES.forEach((bridge) => {
    const room = bridge.room;
    bridge.legs.forEach((leg) => {
      floorPiece(room, leg.x0, leg.x1, leg.z0, leg.z1);
      // Il fianco della campata: trenta centimetri di soletta, altrimenti da
      // fuori il pavimento e' un foglio di carta.
      const slab = new THREE.Mesh(
        geo.box(Math.max(0.02, leg.x1 - leg.x0), 0.3, Math.max(0.02, leg.z1 - leg.z0)),
        bridgeSteel,
      );
      slab.position.set((leg.x0 + leg.x1) / 2, -0.16, (leg.z0 + leg.z1) / 2);
      scene.add(slab);
      // Le mensole sotto il ballatoio, una ogni otto metri: senza, il piano
      // sembra appoggiato al niente.
      for (let x = leg.x0 + 4; x < leg.x1 - 1; x += 8) {
        const brace = new THREE.Mesh(geo.box(0.16, 0.16, bridge.deck + 0.3), bridgeSteel);
        brace.position.set(x, -0.36, leg.z0 + bridge.deck / 2);
        scene.add(brace);
      }
    });

    [bridge.rails.gallery, bridge.rails.crossing].forEach((rail) => {
      const alongX = rail.x1 - rail.x0 > rail.z1 - rail.z0;
      const cx = (rail.x0 + rail.x1) / 2;
      const cz = (rail.z0 + rail.z1) / 2;
      const length = alongX ? rail.x1 - rail.x0 : rail.z1 - rail.z0;
      [1.02, 0.56].forEach((y) => {
        const bar = new THREE.Mesh(
          alongX ? geo.box(length, 0.07, 0.07) : geo.box(0.07, 0.07, length),
          bridgeSteel,
        );
        bar.position.set(cx, y, cz);
        scene.add(bar);
        bridgeRails += 1;
      });
      const posts = Math.max(2, Math.round(length / 3.5));
      for (let i = 0; i <= posts; i += 1) {
        const t = i / posts;
        const post = new THREE.Mesh(geo.box(0.09, 1.04, 0.09), bridgeSteel);
        post.position.set(alongX ? rail.x0 + length * t : cx, 0.52, alongX ? cz : rail.z0 + length * t);
        scene.add(post);
        bridgeRails += 1;
      }
    });

    // Il pozzo: quattro pareti che continuano la facciata verso il basso, il
    // fondo, e il bosco che e' cresciuto li' sotto.
    const cavity = bridge.void;
    const cw = cavity.x1 - cavity.x0;
    const cd = cavity.z1 - cavity.z0;
    const deep = bridge.depth;
    const pitWall = (w, d, x, z) => {
      const piece = new THREE.Mesh(geo.box(w, deep, d), pitSkin);
      piece.position.set(x, -deep / 2, z);
      scene.add(piece);
    };
    pitWall(cw + 0.6, 0.3, (cavity.x0 + cavity.x1) / 2, cavity.z0);
    pitWall(cw + 0.6, 0.3, (cavity.x0 + cavity.x1) / 2, cavity.z1);
    pitWall(0.3, cd, cavity.x0, (cavity.z0 + cavity.z1) / 2);
    pitWall(0.3, cd, cavity.x1, (cavity.z0 + cavity.z1) / 2);
    const pitFloor = new THREE.Mesh(geo.plane(cw, cd), bridgeGround);
    pitFloor.rotation.x = -Math.PI / 2;
    pitFloor.position.set((cavity.x0 + cavity.x1) / 2, -deep, (cavity.z0 + cavity.z1) / 2);
    scene.add(pitFloor);
    bridgePits += 1;

    // Il bosco: coni istanziati, cinquantaquattro per pozzo, alti fra sette e
    // diciotto metri. Da trenta metri sotto la chioma arriva a dieci metri dal
    // ballatoio, che e' la quota giusta perche' ci si sporga a guardarla.
    const trunks = 54;
    const trunks3 = new THREE.InstancedMesh(geo.cone(1, 1, 5), bridgeLeaf, trunks);
    let seed = (0x2f6b1d ^ Math.round(cavity.x0 * 7 + cavity.z0 * 13)) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed >>> 8) / 0x1000000;
    };
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < trunks; i += 1) {
      const tall = 7 + rand() * 11;
      const wide = 0.9 + rand() * 1.4;
      matrix.makeScale(wide, tall, wide);
      matrix.setPosition(
        cavity.x0 + 0.9 + rand() * (cw - 1.8),
        -deep + tall / 2,
        cavity.z0 + 0.9 + rand() * (cd - 1.8),
      );
      trunks3.setMatrixAt(i, matrix);
    }
    trunks3.instanceMatrix.needsUpdate = true;
    scene.add(trunks3);
    bridgeTrees += trunks;

    // Due veli di foschia dentro il pozzo: la nebbia della stanza e' tarata
    // sulla stanza, e a trenta metri sotto serve un'aria diversa.
    [0.34, 0.68].forEach((at, index) => {
      const haze = new THREE.Mesh(
        geo.plane(cw + 1.2, cd + 1.2),
        new THREE.MeshBasicMaterial({
          color: room.theme.fog.color,
          transparent: true,
          opacity: 0.52 - index * 0.14,
          depthWrite: false,
          fog: false,
        }),
      );
      haze.rotation.x = -Math.PI / 2;
      haze.position.set((cavity.x0 + cavity.x1) / 2, -deep * at, (cavity.z0 + cavity.z1) / 2);
      scene.add(haze);
    });
  });

  // ----------------------------------------------------------------- le navate
  // La cattedrale era la stanza con due colonne sparse e il soffitto piatto: si
  // vedeva una sala, non una chiesa. Adesso la navata si costruisce, sopra gli
  // arredi che `world.js` ha gia' messo in fila: due arcate lungo i corridoi
  // laterali, un arco traverso davanti al presbiterio, il rosone sul fondo, il
  // rivestimento dell'altare e i gradini. Gli archi sono a listelli perche' con
  // le scatole non si ritaglia un semicerchio dentro un muro, e a 320x240 sei
  // listelli sono un arco.
  const naveStone = new THREE.MeshLambertMaterial({ color: 0xa89f90 });
  const naveDark = new THREE.MeshLambertMaterial({ color: 0x7d7568 });
  let naves = 0;
  let naveArches = 0;
  let roseWindows = 0;
  // La stanza a cui appartiene il pezzo che si sta disegnando: serve a marcare
  // ogni trave, cosi' i test possono contare gli archi di una navata sola.
  let naveRoom = null;

  // Una trave di pietra: `along` e' l'asse su cui corre la lunghezza, `fix` la
  // coordinata sull'altro asse.
  const naveBar = (along, fix, centre, width, y0, y1, thickness, material, arch = false) => {
    const height = Math.max(0.02, y1 - y0);
    const size = along === 'x'
      ? geo.box(width, height, thickness)
      : geo.box(thickness, height, width);
    const mesh = new THREE.Mesh(size, material);
    mesh.position.set(
      along === 'x' ? centre : fix,
      (y0 + y1) / 2,
      along === 'x' ? fix : centre,
    );
    mesh.userData.nave = { room: naveRoom, along, fix, centre, width, y0, y1, arch };
    scene.add(mesh);
    return mesh;
  };

  // Il muro fra l'arco e la linea di colmo, listello per listello: a ogni quota
  // l'apertura si stringe come un semicerchio, e quello che resta ai due lati e'
  // pieno. Se il colmo dell'arco non arriva al soffitto, sopra ci va una fascia
  // piena larga quanto la corda.
  const naveArch = (along, fix, mid, radius, spring, top, thickness, material, steps = 6, band = null) => {
    const apex = Math.min(top, spring + radius);
    // Il numero dell'apertura: i listelli di un arco sono tanti pezzi, e i test
    // devono poter contare gli archi, non i pezzi. `naveArches` conta le
    // aperture, quindi il primo arco e' la zero.
    const opening = { room: naveRoom, id: naveArches };
    for (let i = 0; i < steps; i += 1) {
      const y0 = spring + ((apex - spring) * i) / steps;
      const y1 = spring + ((apex - spring) * (i + 1)) / steps;
      const rise = Math.max(0, Math.min(1, (y1 - spring) / radius));
      const half = radius * Math.sqrt(Math.max(0, 1 - rise * rise));
      const width = radius - half;
      if (width < 0.03) continue;
      [-1, 1].forEach((side) => {
        // Un filo di sovrapposizione: senza, fra un listello e l'altro si vede
        // il soffitto, e l'arco diventa un pettine.
        const slat = naveBar(along, fix, mid + (side * (half + width / 2)), width, y0 - 0.012, y1 + 0.012, thickness, material, true);
        slat.userData.nave.opening = opening.id;
      });
    }
    // La fascia sopra il colmo e' larga quanto la campata, non quanto la luce:
    // se no sopra ogni pilastro resta un buco di un metro fra un arco e
    // l'altro, e la parete sembra un muro con i denti.
    if (top > apex) {
      const cap = naveBar(along, fix, mid, band ?? radius * 2, apex, top, thickness, material, true);
      cap.userData.nave.opening = opening.id;
    }
    naveArches += 1;
  };

  const rosone = () => makeTexture(96, 96, (ctx, w, h) => {
    const petals = ['#8f3f6f', '#2f5f9f', '#2f8f6f', '#bf8f2f', '#7f3f8f', '#3f6fbf', '#a8532f', '#2f8f8f'];
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#140f18';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = petals[i % petals.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, w * 0.47, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6);
      ctx.closePath();
      ctx.fill();
    }
    // Le razze di pietra e i due cerchi: senza, dodici spicchi colorati sono
    // una ruota di fortuna.
    ctx.strokeStyle = '#241c16';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i += 1) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const a = (i * Math.PI) / 6;
      ctx.lineTo(cx + Math.cos(a) * w * 0.47, cy + Math.sin(a) * w * 0.47);
      ctx.stroke();
    }
    [0.47, 0.34, 0.16].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, w * r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.fillStyle = '#f0d68a';
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.09, 0, Math.PI * 2);
    ctx.fill();
  });
  let roseMap = null;

  NAVES.forEach((nave) => {
    const room = ROOMS.find((entry) => entry.id === nave.room);
    if (!room) return;
    naves += 1;
    naveRoom = nave.room;
    const spring = nave.spring;
    const top = room.height;
    const along = nave.axis;
    const across = along === 'x' ? 'z' : 'x';
    const at = (d, v) => navePoint(nave, d, v);
    const coord = (point) => (along === 'x' ? point.x : point.z);
    const sideOf = (point) => (along === 'x' ? point.z : point.x);

    // Le due arcate: una campata per ogni coppia di pilastri consecutivi. La
    // luce e' quella fra le facce dei pilastri, non fra i centri: un arco che
    // parte dal centro del pilastro se lo mangia.
    const radius = (nave.baysD[1] - nave.baysD[0] - NAVE_PIER) / 2;
    for (let i = 0; i + 1 < nave.baysD.length; i += 1) {
      const mid = (nave.baysD[i] + nave.baysD[i + 1]) / 2;
      [-nave.half, nave.half].forEach((v) => {
        const centre = at(mid, v);
        naveArch(along, sideOf(centre), coord(centre), radius, spring, top, 0.34, naveStone, 6, radius * 2 + NAVE_PIER);
      });
    }

    // Le nervature del soffitto. Un soffitto piatto sopra una navata con gli
    // archi si legge come il coperchio di una scatola: una costola di traverso
    // per campata, una di colmo, e la volta si vede senza costruirla. Le costole
    // si fermano dentro la fascia, non nel vuoto del corridoio.
    nave.baysD.forEach((d) => {
      const spot = at(d, 0);
      naveBar(across, coord(spot), sideOf(spot), nave.half * 2 + 0.3, room.height - 0.3, room.height, 0.28, naveStone);
    });
    const ridgeFrom = at(0.3, 0);
    const ridgeTo = at(nave.length - 0.4, 0);
    naveBar(along, sideOf(ridgeFrom), (coord(ridgeFrom) + coord(ridgeTo)) / 2,
      Math.abs(coord(ridgeTo) - coord(ridgeFrom)), room.height - 0.26, room.height, 0.3, naveDark);

    // L'arco traverso del presbiterio: parte dalle facce interne dei pilastri
    // della prima coppia e chiude la navata prima dell'altare.
    const chancel = at(nave.chancel, 0);
    naveArch(across, coord(chancel), sideOf(chancel), nave.half - NAVE_PIER / 2, spring, top, 0.4, naveDark, 8, nave.half * 2);

    // Niente cornice continua alla quota d'imposta: passava sopra le aperture
    // e chiudeva ogni arco con una trave, cioe' li rendeva dei rettangoli. Il
    // capitello di ogni pilastro basta a segnare dove parte l'arco.

    // Il presbiterio: rivestimento di pietra sul fondo, rosone sopra, e due
    // gradini che portano all'altare. I gradini sono bassi di proposito: la
    // telecamera non sale, e uno scalino alto si attraverserebbe con i piedi
    // dentro.
    const wall = at(0.16, 0);
    naveBar(across, coord(wall), sideOf(wall), 3.4, 0.2, 2.6, 0.28, naveDark);
    const plinth = at((0.3 + 3.4) / 2, 0);
    naveBar(along, sideOf(plinth), coord(plinth), 3.1, 0, 0.2, 4.2, naveStone);
    const step = at((3.4 + 4.2) / 2, 0);
    naveBar(along, sideOf(step), coord(step), 0.8, 0, 0.1, 4.6, naveStone);

    if (nave.rose) {
      if (!roseMap) roseMap = rosone();
      const rose = new THREE.Mesh(
        geo.circle(nave.rose.radius, 16),
        new THREE.MeshBasicMaterial({ map: roseMap }),
      );
      const spot = at(0.3, 0);
      rose.position.set(along === 'x' ? spot.x : spot.x, nave.rose.y, along === 'x' ? spot.z : spot.z);
      // La faccia deve guardare la navata, cioe' il verso in cui cresce la
      // distanza dall'abside.
      if (along === 'x') rose.rotation.y = nave.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      else rose.rotation.y = nave.dir > 0 ? 0 : Math.PI;
      rose.userData.rose = { room: nave.room, y: nave.rose.y, radius: nave.rose.radius };
      scene.add(rose);
      // La ghiera di pietra intorno al vetro.
      const ring = new THREE.Mesh(geo.torus(nave.rose.radius + 0.09, 0.12, 6, 14), naveDark);
      ring.position.copy(rose.position);
      ring.rotation.copy(rose.rotation);
      scene.add(ring);
      roseWindows += 1;
    }
  });

  // ---------------------------------------------------------------- le vasche
  // Una piscina coperta senza piscina era il difetto piu' evidente: c'era un
  // piano azzurro appoggiato al pavimento. Adesso la vasca e' scavata, con
  // sponde piastrellate, acqua a -0,32, fondo a -1,65 e un filo di pietra
  // intorno. Si vede da qualunque punto della sala, ed e' solida.
  const tileMap = patternTexture('tile', 0x9fd8e8);
  tileMap.wrapS = THREE.RepeatWrapping;
  tileMap.wrapT = THREE.RepeatWrapping;
  const tileMaterial = new THREE.MeshLambertMaterial({ map: tileMap });
  const stoneMaterial = new THREE.MeshLambertMaterial({ color: 0xd9e7ea });
  const waterMaterial = new THREE.MeshLambertMaterial({
    color: 0x2f8fa8, transparent: true, opacity: 0.62, emissive: 0x061a20,
  });
  const waterTopMaterial = new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.18 });

  ROOMS.filter((room) => room.basin && room.basin.canal === undefined).forEach((room) => {
    const b = room.basin;
    const bw = b.x1 - b.x0;
    const bd = b.z1 - b.z0;
    const cx = (b.x0 + b.x1) / 2;
    const cz = (b.z0 + b.z1) / 2;

    const bottom = new THREE.Mesh(geo.plane(bw, bd), tileMaterial);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(cx, -b.depth, cz);
    scene.add(bottom);

    // Le quattro sponde, dallo zero al fondo: sono quello che rende la vasca
    // una vasca e non un disegno.
    const wallsOfPool = [
      { w: bw, d: 0.12, x: cx, z: b.z0 },
      { w: bw, d: 0.12, x: cx, z: b.z1 },
      { w: 0.12, d: bd, x: b.x0, z: cz },
      { w: 0.12, d: bd, x: b.x1, z: cz },
    ];
    wallsOfPool.forEach((side) => {
      const wall = new THREE.Mesh(geo.box(side.w, b.depth, side.d), tileMaterial);
      wall.position.set(side.x, -b.depth / 2, side.z);
      scene.add(wall);
    });

    // Bordo in pietra: 22 cm di sporgenza e 7 cm di altezza. Era un gradino di
    // 30 per 12, e letto di taglio sembrava una recinzione intorno all'acqua:
    // adesso e' un filo di pietra, e la vasca si legge come un buco nel
    // pavimento invece che come una cosa chiusa dentro.
    const coping = 0.22;
    [
      { w: bw + coping * 2, d: coping, x: cx, z: b.z0 - coping / 2 },
      { w: bw + coping * 2, d: coping, x: cx, z: b.z1 + coping / 2 },
      { w: coping, d: bd, x: b.x0 - coping / 2, z: cz },
      { w: coping, d: bd, x: b.x1 + coping / 2, z: cz },
    ].forEach((side) => {
      const edge = new THREE.Mesh(geo.box(side.w, 0.07, side.d), stoneMaterial);
      edge.position.set(side.x, 0.035, side.z);
      scene.add(edge);
    });

    // L'acqua arriva alla sponda: prima restava 12 cm dentro, e quel filo di
    // piastrella intorno al pelo dell'acqua era la seconda cosa che faceva
    // sembrare la vasca separata dal resto della stanza.
    const water = new THREE.Mesh(geo.plane(bw - 0.02, bd - 0.02), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, b.water, cz);
    scene.add(water);
    const sheen = new THREE.Mesh(geo.plane(bw - 0.02, bd - 0.02), waterTopMaterial);
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.set(cx, b.water + 0.01, cz);
    scene.add(sheen);

    // Niente corsie e niente scaletta: erano una corda e due corrimano d'acciaio
    // in mezzo all'acqua, cioe' le uniche cose che la dividevano in settori. Una
    // vasca abbandonata e' una superficie sola.
  });

  // -------------------------------------------------------------- i canali
  // L'acqua che passa sotto i muri. Non e' una vasca piu' lunga: e' una striscia
  // sola, disegnata una volta per tutto il gruppo, quindi il fondo non ha
  // giunzioni ai muri e l'acqua e' un piano continuo da una stanza all'altra.
  // Ai due estremi non c'e' bordo: c'e' una fessura scura a filo d'acqua, larga
  // come il canale, e l'acqua sembra entrare sotto il muro invece di fermarsi.
  const slotMaterial = new THREE.MeshBasicMaterial({ color: 0x05171d });
  const slipMaterial = new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.22 });
  CANALS.forEach((canal) => {
    const width = canal.z1 - canal.z0;
    const length = canal.x1 - canal.x0;
    const cx = (canal.x0 + canal.x1) / 2;
    const cz = (canal.z0 + canal.z1) / 2;

    const bottom = new THREE.Mesh(geo.plane(length, width), tileMaterial);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(cx, -canal.depth, cz);
    scene.add(bottom);

    // Solo le due sponde lunghe: i lati corti sono aperti, per definizione.
    [canal.z0, canal.z1].forEach((z) => {
      const side = new THREE.Mesh(geo.box(length, canal.depth, 0.12), tileMaterial);
      side.position.set(cx, -canal.depth / 2, z);
      scene.add(side);
    });

    const water = new THREE.Mesh(geo.plane(length, width - 0.02), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, canal.water, cz);
    scene.add(water);
    const sheen = new THREE.Mesh(geo.plane(length, width - 0.02), waterTopMaterial);
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.set(cx, canal.water + 0.01, cz);
    scene.add(sheen);

    // Le due estremita': una fessura scura sotto il pelo dell'acqua e un filo di
    // luce sopra. E' tutto quello che serve per far leggere uno sfioro.
    [[canal.x0, 1], [canal.x1, -1]].forEach(([x, sign]) => {
      const slot = new THREE.Mesh(geo.box(0.16, 0.62, width), slotMaterial);
      slot.position.set(x - sign * 0.02, canal.water - 0.16, cz);
      scene.add(slot);
      const lip = new THREE.Mesh(geo.plane(0.34, width - 0.16), slipMaterial);
      lip.rotation.x = -Math.PI / 2;
      lip.position.set(x - sign * 0.2, canal.water + 0.006, cz);
      scene.add(lip);
    });
  });

  // Le porte sono celle aperte senza stanza: il pavimento e' neutro, il muro
  // sopra il passaggio lo costruisce l'architrave piu' sotto.
  const thresholdMap = patternTexture('concrete', 0x8a8a8a);
  thresholdMap.wrapS = THREE.RepeatWrapping;
  thresholdMap.wrapT = THREE.RepeatWrapping;
  thresholdMap.repeat.set(1, 1);
  const thresholdMaterial = new THREE.MeshLambertMaterial({ map: thresholdMap });
  const doorFloor = geo.plane(CELL, CELL);
  for (let y = 1; y < GRID_H - 1; y += 1) {
    for (let x = 1; x < GRID_W - 1; x += 1) {
      const cx = (x + 0.5) * CELL;
      const cz = (y + 0.5) * CELL;
      if (!isOpenCell(x, y)) continue;
      if (roomAt(cx, cz)) continue;
      if (!roomAt(cx - CELL, cz) && !roomAt(cx + CELL, cz) && !roomAt(cx, cz - CELL) && !roomAt(cx, cz + CELL)) continue;
      const floor = new THREE.Mesh(doorFloor, thresholdMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, 0.004, cz);
      scene.add(floor);
    }
  }

  // Spalle e architrave: la porta era una cella aperta larga 3.2 m, cioe' un
  // muro mancante. Adesso il passaggio e' 1.7 m, alto 2.2, e le spalle sono
  // solide come il muro (vedi DOOR_CHEEKS in world.js).
  const jambMaterial = new THREE.MeshLambertMaterial({ map: wallTexture(), color: 0x9a8fa8 });
  // L'architrave era quasi nera: da lontano, in fondo a un corridoio, si leggeva
  // come un muro messo di traverso, e ci si camminava sotto. Adesso ha la
  // texture del muro, un tono piu' scuro: e' chiaro che e' il muro sopra il vano.
  const lintelMaterial = new THREE.MeshLambertMaterial({ map: wallTexture(), color: 0x635a6e });
  const JAMB_H = 2.2;
  DOOR_CHEEKS.forEach((cheek) => {
    const width = cheek.x1 - cheek.x0;
    const depth = cheek.z1 - cheek.z0;
    const jamb = new THREE.Mesh(geo.box(width, JAMB_H, depth), jambMaterial);
    jamb.position.set((cheek.x0 + cheek.x1) / 2, JAMB_H / 2, (cheek.z0 + cheek.z1) / 2);
    scene.add(jamb);
  });
  // L'architrave: sopra il passaggio il muro e' pieno per tutta la cella e fino
  // al soffitto piu' alto dei due locali. Prima era una lastra larga quanto il
  // vano e profonda meta' cella, e sopra le spalle restavano due fessure; sopra
  // le porte che danno sul cortile c'era un piano appeso a mezz'aria, alto
  // quanto il locale, con il cielo intorno. Adesso la porta e' un tunnel dentro
  // il muro: sotto non c'e' niente da vedere, sopra nemmeno.
  DOORS.forEach((door) => {
    const around = [
      roomAt(door.x - CELL, door.z), roomAt(door.x + CELL, door.z),
      roomAt(door.x, door.z - CELL), roomAt(door.x, door.z + CELL),
    ].filter(Boolean);
    const top = around.length ? Math.max(...around.map((room) => room.height)) : WALL_H - 0.4;
    const block = new THREE.Mesh(
      geo.box(CELL, Math.max(0.2, top - JAMB_H), CELL),
      lintelMaterial,
    );
    block.position.set(door.x, (top + JAMB_H) / 2, door.z);
    scene.add(block);
  });

  // Muri: una sola geometria instanziata, colore per cella preso dalla prima
  // stanza che la parete chiude. Una parete condivisa da due stanze tiene uno dei
  // due colori: e' il prezzo di un solo draw call invece di trecento.
  // I muri: una faccia per lato esposto, non un cubo per cella.
  //
  // Una cella di muro sta fra due stanze diverse, e un cubo ha una texture
  // sola: per forza una delle due vede il materiale dell'altra. Era il difetto
  // del negozio, che mostrava le piastrelle del corridoio accanto. Con una
  // faccia per lato, ogni stanza vede il proprio muro, e la faccia che non si
  // puo' vedere (perche' di la' c'e' altro muro) non viene nemmeno disegnata:
  // si risparmiano triangoli, non se ne aggiungono.
  const tallCells = WALL_CELLS.filter((cell) => wallHeightAt(cell.x, cell.y) >= WALL_H
    && !CANAL_CELLS.has(`${cell.x},${cell.y}`));
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  const wallGeometry = geo.plane(CELL, WALL_H);
  // Le quattro facce: dove sta la faccia rispetto al centro della cella, e come
  // gira una faccia che nasce verso +z. L'ordine e' (dx, dz, rotazione).
  const FACES = [
    [1, 0, Math.PI / 2],
    [-1, 0, -Math.PI / 2],
    [0, 1, 0],
    [0, -1, Math.PI],
  ];
  const wallGroups = new Map();
  tallCells.forEach((cell) => {
    FACES.forEach(([dx, dz, yaw]) => {
      const nx = cell.x + dx;
      const ny = cell.y + dz;
      // La faccia esiste solo dove di la' c'e' spazio aperto: contro un'altra
      // cella di muro sarebbe un piano invisibile dentro la pietra.
      if (!isOpenCell(nx, ny)) return;
      const room = roomAt((nx + 0.5) * CELL, (ny + 0.5) * CELL);
      const key = room ? room.theme.id : 'none';
      if (!wallGroups.has(key)) wallGroups.set(key, { room, faces: [] });
      wallGroups.get(key).faces.push({ cell, dx, dz, yaw });
    });
  });
  wallGroups.forEach(({ room, faces }) => {
    const material = new THREE.MeshLambertMaterial({ map: wallMapFor(room ? room.theme.id : null) });
    const walls = new THREE.InstancedMesh(wallGeometry, material, faces.length);
    faces.forEach((face, index) => {
      // Sul piano della faccia, non al centro della cella: altrimenti il muro
      // sta mezzo metro dentro la stanza.
      const x = (face.cell.x + 0.5) * CELL + (face.dx * CELL) / 2;
      const z = (face.cell.y + 0.5) * CELL + (face.dz * CELL) / 2;
      matrix.makeRotationY(face.yaw);
      matrix.setPosition(x, WALL_H / 2, z);
      walls.setMatrixAt(index, matrix);
      tint.setHex(room ? lifted(room.theme.wall) : COLORS.wall);
      walls.setColorAt(index, tint);
    });
    walls.instanceMatrix.needsUpdate = true;
    if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
    // Le facce si dichiarano: il test della scena ricostruisce da qui la stanza
    // che sta di la' e controlla che il materiale sia il suo.
    walls.userData.wallTheme = room ? room.theme.id : 'none';
    walls.userData.wallFaces = faces.map((face) => ({
      x: face.cell.x, y: face.cell.y, dx: face.dx, dz: face.dz,
    }));
    scene.add(walls);
  });

  // Sopra l'acqua il muro resta: sotto i 2,6 m la cella e' aperta, sopra e' pieno
  // fino al soffitto. E' l'architrave che rende il taglio un passaggio d'acqua e
  // non un muro mancante, e senza non si capirebbe dove finisce l'edificio.
  const CANAL_HEAD = 2.6;
  CANALS.forEach((canal) => {
    canal.cells.forEach((cell) => {
      const height = Math.max(CANAL_HEAD + 0.4, wallHeightAt(cell.x, cell.y));
      const block = new THREE.Mesh(
        geo.box(CELL, height - CANAL_HEAD, CELL),
        jambMaterial,
      );
      block.position.set((cell.x + 0.5) * CELL, (height + CANAL_HEAD) / 2, (cell.y + 0.5) * CELL);
      scene.add(block);
    });
  });

  // I parapetti: una scatola alta quanto la stanza, schiacciata in Y. Con la
  // cimasa in pietra sopra, che e' quello che li fa leggere come un muro di
  // recinzione e non come un muro tagliato a meta'.
  if (LOW_WALLS.length) {
    const parapetGeometry = geo.box(CELL, 1, CELL);
    const parapetMaterial = new THREE.MeshLambertMaterial({ map: wallTexture() });
    const parapets = new THREE.InstancedMesh(parapetGeometry, parapetMaterial, LOW_WALLS.length);
    const copingMaterial = new THREE.MeshLambertMaterial({ color: 0x6f7480 });
    LOW_WALLS.forEach((cell, index) => {
      matrix.compose(
        new THREE.Vector3((cell.x + 0.5) * CELL, cell.height / 2, (cell.y + 0.5) * CELL),
        new THREE.Quaternion(),
        new THREE.Vector3(1, cell.height, 1),
      );
      parapets.setMatrixAt(index, matrix);
      const room = roomAt((cell.x + 0.5) * CELL, (cell.y + 0.5) * CELL);
      tint.setHex(room ? lifted(room.theme.wall) : COLORS.wall);
      parapets.setColorAt(index, tint);
      const coping = new THREE.Mesh(geo.box(CELL, 0.12, CELL + 0.08), copingMaterial);
      coping.position.set((cell.x + 0.5) * CELL, cell.height + 0.06, (cell.y + 0.5) * CELL);
      scene.add(coping);
    });
    parapets.instanceMatrix.needsUpdate = true;
    if (parapets.instanceColor) parapets.instanceColor.needsUpdate = true;
    scene.add(parapets);
  }

  // Battiscopa: una mesh sola per tutte le pareti. 18 cm di altezza bastano a
  // far leggere dove finisce il pavimento e a dare la misura di una stanza.
  if (SKIRTS.length) {
    const skirtGeometry = geo.box(CELL, 0.18, 0.06);
    const skirtMaterial = new THREE.MeshLambertMaterial({ color: 0x171220 });
    const skirtMesh = new THREE.InstancedMesh(skirtGeometry, skirtMaterial, SKIRTS.length);
    const skirtMatrix = new THREE.Matrix4();
    const quilt = new THREE.Color();
    SKIRTS.forEach((skirt, index) => {
      skirtMatrix.makeRotationY(skirt.yaw);
      skirtMatrix.setPosition(skirt.x, 0.09, skirt.z);
      skirtMesh.setMatrixAt(index, skirtMatrix);
      const room = ROOMS.find((entry) => entry.id === skirt.room);
      quilt.setHex(room ? lifted(room.theme.wall) : COLORS.wall).multiplyScalar(0.42);
      skirtMesh.setColorAt(index, quilt);
    });
    skirtMesh.instanceMatrix.needsUpdate = true;
    if (skirtMesh.instanceColor) skirtMesh.instanceColor.needsUpdate = true;
    scene.add(skirtMesh);
  }
  // Listello a 1,05 m: stesso registro dei battiscopa, una mesh sola in piu',
  // e ogni parete lunga prende una riga orizzontale che la fa leggere come
  // pannellata invece che come una lastra liscia.
  if (SKIRTS.length) {
    const dadoGeometry = geo.box(CELL, 0.07, 0.05);
    const dadoMaterial = new THREE.MeshLambertMaterial({ color: 0x171220 });
    const dadoMesh = new THREE.InstancedMesh(dadoGeometry, dadoMaterial, SKIRTS.length);
    const dadoMatrix = new THREE.Matrix4();
    const dadoTint = new THREE.Color();
    SKIRTS.forEach((skirt, index) => {
      dadoMatrix.makeRotationY(skirt.yaw);
      dadoMatrix.setPosition(skirt.x, 1.05, skirt.z);
      dadoMesh.setMatrixAt(index, dadoMatrix);
      const room = ROOMS.find((entry) => entry.id === skirt.room);
      dadoTint.setHex(room ? lifted(room.theme.wall) : COLORS.wall).multiplyScalar(0.55);
      dadoMesh.setColorAt(index, dadoTint);
    });
    dadoMesh.instanceMatrix.needsUpdate = true;
    if (dadoMesh.instanceColor) dadoMesh.instanceColor.needsUpdate = true;
    scene.add(dadoMesh);
  }

  // ---------------------------------------------------------------- le tende
  // Il salotto nero non ha quattro tende appese: ha tende al posto delle pareti.
  // Ogni cella di muro di una stanza con `curtain` prende un pannello di pieghe
  // dal pavimento al soffitto, e tutte le celle di tutte le stanze con lo stesso
  // colore finiscono in una InstancedMesh sola: duecento pannelli costano un
  // disegno, non duecento. E' il motivo per cui le tende sono passate da arredo
  // (era `drape`, quattro per stanza, con la parete che si vedeva in mezzo) a
  // trattamento del muro.
  //
  // Il pannello e' una striscia di vertici con il profilo a onda: le pieghe sono
  // geometria e non una texture, perche' la luce radente della torcia deve
  // trovare un fianco di piega da illuminare. Una tenda piatta con una striscia
  // chiara dipinta sopra si vede subito che e' un disegno.
  const curtained = [...new Map(ROOMS.filter((room) => room.theme.curtain)
    .map((room) => [room.theme.id, room.theme])).values()];
  // Il velluto non copre la copertina. Dove una stanza appende la busta del
  // disco il pannello della tenda non c'e', e le pieghe di fianco fanno da
  // cornice: senza, nei tre salotti neri la copertina stava dietro la stoffa —
  // un oggetto dietro a un altro, il difetto piu' facile da vedere e il piu'
  // difficile da spiegare a chi lo guarda.
  const sleeveSpots = PROPS.filter((prop) => prop.kind === 'sleeve');
  const curtainBehindSleeve = (skirt) => sleeveSpots.some((sleeve) => sleeve.room === skirt.room
    && Math.hypot(sleeve.x - skirt.x, sleeve.z - skirt.z) < sleeve.width / 2 + 0.35);
  curtained.forEach((theme) => {
    const spots = SKIRTS.filter((skirt) => {
      const room = ROOMS.find((entry) => entry.id === skirt.room);
      return room && room.theme.id === theme.id && !curtainBehindSleeve(skirt);
    });
    if (!spots.length) return;
    // Una piega ogni 26 cm: piu' fitta diventa un frullato a 320 pixel di
    // risoluzione interna, piu' larga sembra una colonna.
    const folds = Math.max(4, Math.round(CELL / 0.26));
    const height = theme.height - 0.12;
    // La profondita' della piega e quanto il pannello sta staccato dal muro sono
    // la stessa decisione: il colmo va *dentro* il muro, quindi il pannello si
    // scosta almeno di altrettanto. Prima erano 5 cm di piega e 7 di scarto; con
    // 7,5 cm di piega servono almeno 10, se no il colmo sparisce nella parete e
    // della tenda resta la faccia concava, cioe' una fila di strisce.
    const depth = 0.075;
    // La staffa di legno a un metro da terra sporge di 5 cm: col colmo a 5 cm la
    // tenda e la staffa si toccherebbero, e due facce sullo stesso piano litigano
    // per il pixel. Il margine la scavalca.
    const lift = depth + 0.05;
    const field = curtainField({ cell: CELL, height, folds, rows: 17, samples: 8, amplitude: depth, wander: 0.35, sway: 0.14, hollow: 0.1 });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(field.positions, 3));
    // Il grigio per vertice e' il velluto: il ventre della piega beve la luce, il
    // colmo la tiene, e l'orlo in basso e' piu' scuro del resto.
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(field.shade, 3));
    geometry.setIndex(field.indices);
    geometry.computeVertexNormals();
    // Phong e non Lambert, per una ragione sola: il velluto ha un riflesso che
    // si vede di taglio. Il gioco e' fatto di Lambert perche' e' piatto come una
    // PlayStation, ma una tenda piatta e' un muro colorato — la lucentezza bassa
    // e larga e' quello che la fa leggere come stoffa quando la torcia la prende
    // di striscio. Lo specchio e' il colore della stanza schiarito poco: un
    // riflesso bianco su velluto rosso si vede subito che e' plastica.
    const material = new THREE.MeshPhongMaterial({
      color: theme.curtain.color,
      vertexColors: true,
      shininess: 7,
      specular: new THREE.Color(theme.curtain.color).multiplyScalar(0.3),
      // La stanza sta da una parte sola, ma il pannello e' visto anche di
      // taglio dal vano della porta: una faccia sola lascerebbe un buco nero.
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    const curtainMatrix = new THREE.Matrix4();
    const curtainTint = new THREE.Color();
    spots.forEach((spot, index) => {
      // Lo spot del battiscopa e' gia' 3,5 cm dentro la stanza; il resto lo
      // mette `lift`, che e' la piega piu' un margine, e va *verso l'interno*:
      // il vettore del lato punta dalla parete dentro la stanza, quindi si somma.
      // Con il segno meno la tenda finiva 7 cm dall'altra parte del muro, e dalla
      // stanza si vedeva la parete nuda: nessun test lo diceva, perche' i pannelli
      // c'erano tutti — solo dal lato sbagliato.
      const normal = { x: Math.sin(spot.yaw), z: Math.cos(spot.yaw) };
      curtainMatrix.makeRotationY(spot.yaw);
      curtainMatrix.setPosition(spot.x + normal.x * lift, 0.06, spot.z + normal.z * lift);
      mesh.setMatrixAt(index, curtainMatrix);
      // Nessun pannello ha lo stesso tono del vicino: una fila identica si legge
      // come una texture, e la stoffa appesa non lo e' mai.
      curtainTint.setHex(theme.curtain.color).multiplyScalar(0.9 + ((index * 37) % 11) / 55);
      mesh.setColorAt(index, curtainTint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.userData = { curtain: theme.id, panels: spots.length };
    scene.add(mesh);
  });

  // ---------------------------------------------------------------- arredi
  const spines = [];
  const signMeshes = [];
  const materials = {
    metal: new THREE.MeshLambertMaterial({ color: COLORS.metal }),
    dark: new THREE.MeshLambertMaterial({ color: 0x141019 }),
    wood: new THREE.MeshLambertMaterial({ color: 0x3a2b3f }),
    water: new THREE.MeshLambertMaterial({ color: 0x2e6b78 }),
    green: new THREE.MeshLambertMaterial({ color: 0x2f5238 }),
  };

  // La targa. Gli oggetti di questo mondo che non servono a niente hanno tutti
  // una didascalia scritta a macchina, come i cartellini di un museo: senza,
  // sarebbero soltanto arredi sbagliati invece che battute. La texture si
  // disegna al volo, una per targa, e il testo e' quello che il chiamante ha
  // messo nell'arredo.
  const plaque = (text, width = 1.0, height = 0.36) => {
    // La targa e' piccola ma va letta da vicino, e a 320x240 "vicino" vuol dire
    // un metro: la texture e' quindi piu' definita di quanto la scena userebbe
    // per un muro, e il carattere e' grosso. Una didascalia illeggibile e' una
    // didascalia che non c'e'.
    const map = makeTexture(256, 96, (pen, w, h) => {
      pen.fillStyle = '#c9a227';
      pen.fillRect(0, 0, w, h);
      pen.strokeStyle = '#2a2112';
      pen.lineWidth = 5;
      pen.strokeRect(4, 4, w - 8, h - 8);
      pen.fillStyle = '#241c10';
      pen.font = 'bold 21px monospace';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      const words = String(text || '').toUpperCase().split(' ');
      const lines = [];
      let line = '';
      words.forEach((word) => {
        const next = line ? `${line} ${word}` : word;
        if (next.length > 16 && line) {
          lines.push(line);
          line = word;
        } else {
          line = next;
        }
      });
      if (line) lines.push(line);
      const step = h / (lines.length + 1);
      lines.forEach((entry, index) => pen.fillText(entry, w / 2, step * (index + 1)));
    });
    // Due facce: davanti la stampa, dietro il fondo dorato. Una lastra sola
    // spariva guardandola da dietro, che e' il contrario di quello che fa una
    // targa appoggiata a una stecca in mezzo a una stanza.
    const group = new THREE.Group();
    const back = new THREE.Mesh(
      geo.box(width, height, 0.02),
      new THREE.MeshLambertMaterial({ color: 0x6f5a16 }),
    );
    group.add(back);
    const face = new THREE.Mesh(
      geo.plane(width, height),
      new THREE.MeshBasicMaterial({ map }),
    );
    face.position.z = 0.012;
    group.add(face);
    group.userData.plaque = { face, back };
    return group;
  };

  const addSpineRow = (x, z, yaw, length, y, color, count) => {
    const total = count || Math.max(8, Math.floor(length / 0.075));
    for (let i = 0; i < total; i += 1) {
      const t = (i + 0.5) / total;
      const along = (t - 0.5) * (length - 0.1);
      spines.push({
        x: x + Math.cos(yaw) * along,
        z: z - Math.sin(yaw) * along,
        y,
        yaw,
        width: 0.055 + Math.random() * 0.02,
        height: 0.26 + Math.random() * 0.07,
        depth: 0.02,
        color,
        dim: 0.35 + Math.random() * 0.5,
      });
    }
  };

  const buildProp = makePropBuilder({
    THREE,
    scene,
    materials,
    signMeshes,
    rainMaps,
    addSpineRow,
    neonTexture,
    sleeveTexture,
    streetTexture,
    plaque,
    statueScale: STATUE_SCALE,
    loadModel: remote ? (url, cb) => remote.model(url, cb) : null,
  });
  // Gli arredi si costruiscono tutti, ma quelli spostabili si ricordano il loro
  // gruppo: sono gli unici che qualcuno ha il diritto di muovere. La chiave e'
  // l'indice in PROPS, che e' anche l'id che world.js da' a LOOSE: due liste
  // costruite dalla stessa enumerazione, e la corrispondenza si vede qui.
  const propGroups = new Map();
  PROPS.forEach((prop, index) => { propGroups.set(`p${index}`, buildProp(prop)); });
  const loose = LOOSE.map((prop) => ({ ...prop, group: propGroups.get(prop.id) }));
  // Il livello fisico, quando arriva il motore. Fino ad allora e' null e nessuno
  // se ne accorge: gli arredi stanno dove sono nati.
  let physicsLayer = null;

  // -------------------------------------------------------------- le palline
  // Una piscina di palline sono duemila sfere: una mesh sola, istanziata, e il
  // colore per istanza. La superficie e' a cumuli, altrimenti sembra moquette.
  if (ZONES.length) {
    const palette = [0xff6f91, 0xffd166, 0x6fd6ff, 0xb0f2a0, 0xf5a3ff, 0xfff4d6];
    const balls = [];
    ZONES.forEach((zone) => {
      const area = (zone.x1 - zone.x0) * (zone.z1 - zone.z0);
      const count = Math.min(1500, Math.round(area * 8));
      for (let i = 0; i < count; i += 1) {
        const x = zone.x0 + Math.random() * (zone.x1 - zone.x0);
        const z = zone.z0 + Math.random() * (zone.z1 - zone.z0);
        // Cumuli: due onde larghe, poi il caso. Un piano di palline si legge
        // subito come un tappeto, e il tappeto non e' una piscina.
        const pile = 0.45 + 0.22 * Math.sin(x * 0.7 + z * 0.2) * Math.cos(z * 0.9);
        balls.push({
          x,
          y: 0.12 + pile * (0.9 + Math.random() * 0.55),
          z,
          r: 0.085 + Math.random() * 0.045,
          color: palette[(Math.random() * palette.length) | 0],
        });
      }
    });
    // Una geometria, un materiale, una mesh: le palline sono tutte la stessa
    // sfera, cambiano solo per posa e colore, che vivono nelle matrici.
    const ballGeometry = geo.sphere(1, 6, 4);
    const ballMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const ballMesh = new THREE.InstancedMesh(ballGeometry, ballMaterial, Math.max(1, balls.length));
    const ballDummy = new THREE.Object3D();
    const ballTint = new THREE.Color();
    balls.forEach((ball, index) => {
      ballDummy.position.set(ball.x, ball.y, ball.z);
      ballDummy.rotation.set(0, 0, 0);
      ballDummy.scale.setScalar(ball.r);
      ballDummy.updateMatrix();
      ballMesh.setMatrixAt(index, ballDummy.matrix);
      ballTint.setHex(ball.color);
      ballMesh.setColorAt(index, ballTint);
    });
    ballMesh.count = balls.length;
    ballMesh.instanceMatrix.needsUpdate = true;
    if (ballMesh.instanceColor) ballMesh.instanceColor.needsUpdate = true;
    scene.add(ballMesh);
  }
  // Tutti i dorsi dei dischi in una sola mesh instanziata: centinaia di scatole
  // costano un draw call, che su una scheda qualsiasi del 1995 era gia' troppo.
  const spineGeometry = geo.box(1, 1, 1);
  const spineMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const spineMesh = new THREE.InstancedMesh(spineGeometry, spineMaterial, Math.max(1, spines.length));
  const dummy = new THREE.Object3D();
  spines.forEach((spine, index) => {
    dummy.position.set(spine.x, spine.y, spine.z);
    dummy.rotation.set(0, spine.yaw, 0);
    dummy.scale.set(spine.width, spine.height, spine.depth);
    dummy.updateMatrix();
    spineMesh.setMatrixAt(index, dummy.matrix);
    tint.setHex(spine.color).multiplyScalar(spine.dim);
    spineMesh.setColorAt(index, tint);
  });
  spineMesh.count = spines.length;
  spineMesh.instanceMatrix.needsUpdate = true;
  if (spineMesh.instanceColor) spineMesh.instanceColor.needsUpdate = true;
  scene.add(spineMesh);

  // ------------------------------------------------------------------- luci
  // Le lampade sono duecento: una per stanza, e le stanze sono centosettanta.
  // Accenderle tutte vorrebbe dire un ciclo da duecento luci per ogni pixel, che
  // a 320x240 si sente e su una scheda integrata non parte nemmeno. Se ne
  // accendono diciotto per volta, le piu' vicine: la nebbia a trenta metri
  // nasconde gia' tutto, quindi la stanza illuminata e' sempre quella in cui si
  // sta e quella che si vede dalla porta.
  const POOL_SIZE = 18;
  const LIGHT_RADIUS = 46;
  const visitedRooms = new Set();
  const pool = [];
  for (let i = 0; i < POOL_SIZE; i += 1) {
    const light = new THREE.PointLight(0xffffff, 0, 1, 1.8);
    light.color = new THREE.Color(0xffffff);
    light.position.set(0, -60, 0);
    light.userData.phase = i * 1.7;
    light.userData.base = 0;
    light.userData.room = '';
    light.userData.dim = 1;
    scene.add(light);
    pool.push(light);
  }
  let poolAt = { x: NaN, z: NaN };
  function aimLights(x, z) {
    const near = [];
    LIGHTS.forEach((item, index) => {
      const distance = Math.hypot(item.x - x, item.z - z);
      if (distance > LIGHT_RADIUS) return;
      near.push({ item, index, distance });
    });
    near.sort((a, b) => a.distance - b.distance);
    pool.forEach((light, slot) => {
      const pick = near[slot];
      if (!pick) {
        light.intensity = 0;
        light.userData.base = 0;
        light.userData.room = '';
        light.position.set(0, -60, 0);
        return;
      }
      const item = pick.item;
      light.position.set(item.x, item.y, item.z);
      if (light.color && light.color.setHex) light.color.setHex(item.color);
      light.distance = item.distance;
      light.userData.phase = pick.index * 1.7;
      light.userData.base = item.intensity;
      const owner = roomAt(item.x, item.z);
      const roomId = owner ? owner.id : '';
      light.userData.room = roomId;
      light.userData.dim = visitedRooms.has(roomId) ? TORCH.dimVisited : 1;
    });
    poolAt = { x, z };
  }
  const lights = pool;

  // Gli apparecchi restano tutti: il filo, il paralume, il bulbo. Sono quello
  // che fa capire quanto e' alto il soffitto, e costano una scatola a stanza.
  LIGHTS.forEach((item) => {
    if (item.outdoor) return;
    // Un lucernario e uno spiraglio non hanno un apparecchio appeso: la stanza
    // prende luce da un'apertura, e il filo con il paralume racconterebbe il
    // contrario di quello che si vede.
    if (item.mood && item.mood !== 'bulb') return;
    const drop = Math.max(0.3, (item.ceil || item.y + 1) - (item.y + 0.1));
    const cord = new THREE.Mesh(
      geo.cylinder(0.012, 0.012, drop, 4),
      new THREE.MeshLambertMaterial({ color: 0x141019 }),
    );
    cord.position.set(item.x, item.y + drop / 2 + 0.1, item.z);
    scene.add(cord);

    const shade = new THREE.Mesh(
      geo.cone(0.26, 0.2, 8, 1, true),
      new THREE.MeshLambertMaterial({ color: 0x1b1526, side: THREE.DoubleSide }),
    );
    shade.position.set(item.x, item.y + 0.1, item.z);
    scene.add(shade);

    const bulb = new THREE.Mesh(
      geo.sphere(0.09, 6, 4),
      new THREE.MeshBasicMaterial({ color: item.color }),
    );
    bulb.position.set(item.x, item.y + 0.1, item.z);
    scene.add(bulb);
  });

  // ------------------------------------------ il lucernario e lo spiraglio
  // Le stanze non sono illuminate tutte allo stesso modo: `world.js` decide il
  // carattere di ognuna (`lightMoodFor`), e qui si disegna quello che il
  // carattere promette.
  //
  // Un lucernario non e' un buco nel soffitto: e' un quadrato chiaro sul
  // soffitto, una pozza sul pavimento, e una luce alta. Tagliare la soletta
  // vorrebbe dire aprire la geometria dei soffitti per un'apertura che da sotto
  // non si guarda di taglio, e costerebbe una mesh per stanza.
  //
  // Uno spiraglio e' una riga di luce alla base di una parete: costa un
  // rettangolo, e in una stanza buia si vede da trenta metri.
  //
  // Tutte e due le cose stanno in una InstancedMesh per tipo, quindi tre disegni
  // in tutto, non uno per stanza.
  const roomOf = new Map(ROOMS.map((room) => [room.id, room]));
  const roomsWithMood = (mood) => [...new Set(LIGHTS
    .filter((item) => !item.outdoor && item.mood === mood)
    .map((item) => item.room))]
    .map((id) => roomOf.get(id))
    .filter(Boolean);
  const skyRooms = roomsWithMood('sky');
  const crackRooms = roomsWithMood('crack');
  const moodDummy = new THREE.Object3D();

  if (skyRooms.length) {
    // Il bagliore sul soffitto e la pozza sul pavimento sono la stessa forma: un
    // cerchio chiaro al centro che si spegne sul bordo, in additivo. Due macchie
    // per stanza, una in alto e una in basso, in una InstancedMesh sola.
    const SEGMENTS = 24;
    const disc = new THREE.BufferGeometry();
    const discPositions = [0, 0, 0];
    const discColors = [1, 1, 1];
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      const angle = (segment / SEGMENTS) * Math.PI * 2;
      discPositions.push(Math.cos(angle), Math.sin(angle), 0);
      discColors.push(0, 0, 0);
    }
    const discIndices = [];
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      discIndices.push(0, 1 + segment, 1 + ((segment + 1) % SEGMENTS));
    }
    disc.setAttribute('position', new THREE.Float32BufferAttribute(discPositions, 3));
    disc.setAttribute('color', new THREE.Float32BufferAttribute(discColors, 3));
    disc.setIndex(discIndices);
    const pools = new THREE.InstancedMesh(
      disc,
      new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      skyRooms.length * 2,
    );
    const tint = new THREE.Color();
    skyRooms.forEach((room, index) => {
      const width = room.rect.x1 - room.rect.x0;
      const depth = room.rect.z1 - room.rect.z0;
      // Un lucernario e' un'apertura, non una plafoniera: oltre il metro e mezzo
      // di lato diventa un pannello acceso e la stanza perde il carattere.
      const side = Math.max(0.6, Math.min(1.7, Math.min(width, depth) * 0.17));
      moodDummy.rotation.set(-Math.PI / 2, 0, 0);
      // In alto: freddo, stretto, quasi bianco.
      moodDummy.position.set(room.center.x, room.height - 0.05, room.center.z);
      moodDummy.scale.set(side, side, 1);
      moodDummy.updateMatrix();
      pools.setMatrixAt(index * 2, moodDummy.matrix);
      pools.setColorAt(index * 2, tint.setHex(0xdfeaff));
      // In basso: piu' largo e piu' caldo, perche' e' luce che ha attraversato
      // la stanza e ha preso il colore del pavimento.
      moodDummy.position.set(room.center.x, 0.03, room.center.z);
      moodDummy.scale.set(side * 2.6, side * 2.6, 1);
      moodDummy.updateMatrix();
      pools.setMatrixAt(index * 2 + 1, moodDummy.matrix);
      pools.setColorAt(index * 2 + 1, tint.setHex(0xbfae93));
    });
    pools.instanceMatrix.needsUpdate = true;
    if (pools.instanceColor) pools.instanceColor.needsUpdate = true;
    pools.userData = { mood: 'sky' };
    scene.add(pools);
  }

  if (crackRooms.length) {
    const strips = new THREE.InstancedMesh(
      geo.plane(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffe3b0, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
      crackRooms.length,
    );
    const tint = new THREE.Color();
    crackRooms.forEach((room, index) => {
      // Il pezzo di parete piu' lontano da una porta: uno spiraglio dove passa
      // la gente sarebbe un tappeto luminoso sull'uscio.
      const skirts = SKIRTS.filter((skirt) => skirt.room === room.id);
      let best = null;
      skirts.forEach((skirt) => {
        const nearestDoor = DOORS.reduce((best, door) => Math.min(best, Math.hypot(door.x - skirt.x, door.z - skirt.z)), Infinity);
        if (!best || nearestDoor > best.nearestDoor) best = { skirt, nearestDoor };
      });
      if (!best) return;
      const { skirt } = best;
      const normal = { x: Math.sin(skirt.yaw), z: Math.cos(skirt.yaw) };
      // Dentro la stanza, davanti alla parete: il vettore del lato punta verso
      // l'interno, quindi si somma. Col segno meno la riga finiva nel muro.
      moodDummy.position.set(skirt.x + normal.x * 0.09, 0.04, skirt.z + normal.z * 0.09);
      moodDummy.rotation.set(0, skirt.yaw, 0);
      moodDummy.scale.set(Math.min(2.2, CELL * 0.7), 0.03, 1);
      moodDummy.updateMatrix();
      strips.setMatrixAt(index, moodDummy.matrix);
      // Ogni stanza ha la sua luce: lo spiraglio e' del colore della lampada che
      // quella stanza avrebbe avuto, non di un giallo uguale per tutte.
      tint.setHex(room.theme.light);
      strips.setColorAt(index, tint);
    });
    strips.instanceMatrix.needsUpdate = true;
    if (strips.instanceColor) strips.instanceColor.needsUpdate = true;
    strips.userData = { mood: 'crack' };
    scene.add(strips);
  }

  // ------------------------------------------------------------------- l'iPod
  // Il lettore che si tiene in mano: sta davanti alla camera, in basso a destra,
  // con il cavo delle cuffie che esce dall'inquadratura. Non e' un menu: e'
  // quello che si sta ascoltando, sempre visibile.
  const ipod = createIpod(THREE, { document: globalThis.document, motion });
  camera.add(ipod.group);

  // ------------------------------------------------------------ la torcia in mano
  // L'oggetto, non solo la luce: la canna a sinistra, con la mano che la
  // stringe. Il fascio parte dalla lente (`hand.lens`), quindi non c'e' piu' un
  // cono che sembra uscire da dietro l'iPod.
  const hand = createFlashlight(THREE, { document: globalThis.document, motion });
  camera.add(hand.group);

  // ------------------------------------------------------------------ la torcia
  // Un cono attaccato alla camera, non una lampada della stanza: accendendola si
  // vede piu' avanti, non si accende il soffitto. Parte dalla lente della torcia
  // che si vede a sinistra, e punta quasi dritta davanti: il fascio e' quello di
  // una torcia tenuta in mano, non di un riflettore sulla faccia. E' spenta
  // all'inizio, e la batteria la gestisce torch.js: qui arriva solo la
  // luminosita' da mostrare.
  const torchLight = new THREE.SpotLight(0xffe9c0, 0, TORCH.beam, TORCH.halfAngle, 0.55, 1.25);
  torchLight.position.set(hand.lens.x, hand.lens.y, hand.lens.z);
  const torchTarget = new THREE.Object3D();
  // Quasi parallelo allo sguardo, con una leggera convergenza: la pozza di luce
  // cade davanti ai piedi invece di finire fuori campo a sinistra.
  torchTarget.position.set(hand.lens.x * 0.4, -0.12, -1.6);
  camera.add(torchTarget);
  torchLight.target = torchTarget;
  camera.add(torchLight);
  let torchLevel = 1;   // 0..1, quanto e' accesa adesso
  // Il verticale di base e di quanto vanno allontanate le mani: li decide
  // `resize`, perche' dipendono dalla forma dello schermo e non dalla scena.
  let baseFov = FOV;
  let handScale = 1;
  // L'inquadratura del tutorial, quando c'e': `null` vuol dire "gli occhi di chi
  // cammina", che e' lo stato normale.
  let cinemaShot = null;

  // ---------------------------------------------------------------- la sagoma
  // Un pezzo di nero con il bordo morbido, grande quanto una persona, che sta
  // nella stanza in cui si e' e si vede solo con la torcia spenta. Non insegue e
  // non si avvicina: se la luce si accende, sparisce.
  const figureTexture = makeTexture(48, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#050409';
    ctx.shadowColor = '#0b0812';
    ctx.shadowBlur = 9;
    // testa
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.15, w * 0.16, 0, Math.PI * 2);
    ctx.fill();
    // busto
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.22);
    ctx.lineTo(w * 0.74, h * 0.42);
    ctx.lineTo(w * 0.68, h * 0.68);
    ctx.lineTo(w * 0.32, h * 0.68);
    ctx.lineTo(w * 0.26, h * 0.42);
    ctx.closePath();
    ctx.fill();
    // gambe
    ctx.fillRect(w * 0.36, h * 0.66, w * 0.11, h * 0.32);
    ctx.fillRect(w * 0.53, h * 0.66, w * 0.11, h * 0.32);
  });
  const figure = new THREE.Mesh(
    geo.plane(0.95, 1.9),
    new THREE.MeshBasicMaterial({
      map: figureTexture, transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide,
    }),
  );
  figure.visible = false;
  figure.renderOrder = 1;
  scene.add(figure);
  let figureAlpha = 0;
  // Dove sta la sagoma adesso, e in che stanza: il posto scelto non cambia se
  // ci si gira, cambia solo entrando in un'altra stanza o avvicinandosi.
  const figureSpot = { x: 0, z: 0 };
  let presenceAnchor = null;
  let presenceRoom = null;

  // Polvere sospesa: nelle luci si vede, altrove no.
  const dustCount = 220;
  const dustGeometry = new THREE.BufferGeometry();
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    positions[i * 3] = Math.random() * worldW;
    positions[i * 3 + 1] = Math.random() * WALL_H;
    positions[i * 3 + 2] = Math.random() * worldD;
  }
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({ color: 0xffd6ee, size: 0.03, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  scene.add(dust);

  // ------------------------------------------------------------------- la riva
  // La sabbia comincia dove finisce il muro sud della stazione. Non e' un altro
  // mondo e non si raggiunge con un teletrasporto: e' il terreno che sta fuori
  // dal passaggio del braccio di mezzo, e ci si arriva a piedi. Il gruppo sta
  // sull'origine delle coordinate locali di shore.js, cosi' gli arredi arrivano
  // gia' al loro posto e qui si continua a disegnare in coordinate locali.
  const shore = new THREE.Group();
  shore.position.set(SHORE.origin.x, 0, SHORE.origin.z);
  scene.add(shore);

  const sandW = SHORE.sand.x1 - SHORE.sand.x0;
  const sandD = SHORE.sand.z1 - SHORE.sand.z0;
  const sandCX = (SHORE.sand.x0 + SHORE.sand.x1) / 2 - SHORE.origin.x;
  const waterline = SHORE.waterline - SHORE.origin.z;
  const seaW = SHORE.water.x1 - SHORE.water.x0;
  const seaD = SHORE.water.z1 - SHORE.water.z0;

  // La sabbia: chiara e fredda, con le increspature lasciate dall'acqua. E' un
  // piano solo, perche' qui non ci sono muri da girare intorno.
  const sandMap = makeTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#cbb491';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 0.34, 0.5);
    // Le onde di sabbia: righe larghe e basse, parallele alla riva.
    ctx.strokeStyle = 'rgba(150,128,96,0.5)';
    for (let i = 0; i < 26; i += 1) {
      const y = (i / 26) * h + (i % 3) * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y + Math.sin(x * 0.09 + i) * 1.6);
      ctx.stroke();
    }
  });
  sandMap.wrapS = THREE.RepeatWrapping;
  sandMap.wrapT = THREE.RepeatWrapping;
  sandMap.repeat.set(sandW / 5, sandD / 4.5);
  const sand = new THREE.Mesh(
    geo.plane(sandW, sandD),
    new THREE.MeshLambertMaterial({ map: sandMap }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(sandCX, 0, sandD / 2);
  shore.add(sand);

  // La lingua di sabbia che risale nel passaggio. Le celle del budello non sono
  // stanze, quindi non hanno pavimento: senza questo pezzo, uscendo dalla porta
  // si camminerebbe sul vuoto per sei metri e mezzo.
  const tongue = new THREE.Mesh(
    geo.plane(CELL, 9.6),
    new THREE.MeshLambertMaterial({ map: sandMap }),
  );
  tongue.rotation.x = -Math.PI / 2;
  tongue.position.set(0, 0.002, -4.8);
  shore.add(tongue);

  // La battigia: la stessa sabbia ma bagnata, piu' scura, dove arriva la schiuma.
  const wetSand = new THREE.Mesh(
    geo.plane(sandW, 6.4),
    new THREE.MeshLambertMaterial({ color: 0x9c8b70 }),
  );
  wetSand.rotation.x = -Math.PI / 2;
  wetSand.position.set(sandCX, 0.006, waterline - 3.2);
  shore.add(wetSand);

  // La passerella di legno: dalla porta all'acqua, dritta sul budello. E' il
  // segno che questo posto d'estate e' pieno e d'inverno no.
  const plankMap = makeTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#8a7359';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 0.22, 0.55);
    ctx.strokeStyle = 'rgba(52,40,28,0.55)';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, (i / 4) * h + 3);
      ctx.lineTo(w, (i / 4) * h + 3);
      ctx.stroke();
    }
  });
  plankMap.wrapS = THREE.RepeatWrapping;
  plankMap.wrapT = THREE.RepeatWrapping;
  plankMap.repeat.set(1, sandD / 1.5);
  const walkway = new THREE.Mesh(
    geo.box(2.6, 0.09, sandD - 0.6),
    new THREE.MeshLambertMaterial({ map: plankMap }),
  );
  walkway.position.set(0, 0.045, (sandD - 0.6) / 2);
  shore.add(walkway);

  // Il mare. Un piano con i vertici spostati da cinque onde: la luce radente
  // accende i fianchi e lascia il resto nero. Di notte e' un muro, e va bene:
  // e' quello che si vede da una spiaggia d'inverno.
  const waves = seaWaves(WAVES);
  const seaGeo = new THREE.PlaneGeometry(seaW, seaD, SEGMENTS.x, SEGMENTS.z); // animata: mai condivisa
  const seaMaterial = new THREE.MeshPhongMaterial({
    color: 0x243038, specular: 0x8ea4b0, shininess: 52, flatShading: false,
  });
  const sea = new THREE.Mesh(seaGeo, seaMaterial);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(sandCX, 0, waterline + seaD / 2);
  shore.add(sea);

  // La schiuma: due righe bianche che scorrono verso riva, e una texture di
  // strappi. Non e' simulata: e' disegnata, come tutto il resto.
  const foamMap = makeTexture(128, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 30; i += 1) {
      const y = Math.random() * h;
      const x = Math.random() * w;
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6 + Math.random() * 18, y + (Math.random() - 0.5) * 2);
      ctx.stroke();
    }
  });
  foamMap.wrapS = THREE.RepeatWrapping;
  foamMap.wrapT = THREE.RepeatWrapping;
  foamMap.repeat.set(seaW / 60, 1);
  const foamMaterial = new THREE.MeshBasicMaterial({
    map: foamMap, transparent: true, opacity: 0.4, depthWrite: false,
  });
  const foam = new THREE.Mesh(geo.plane(seaW, 7), foamMaterial);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(sandCX, 0.03, waterline + 3.2);
  shore.add(foam);

  // L'orizzonte: gli alberghi e le gru del porto, piatti e lontanissimi. Stanno
  // dentro la nebbia della riva: si vedono come una fila di denti neri sopra
  // l'acqua, e non si raggiungono.
  HORIZON.forEach((bar) => {
    const width = bar.x1 - bar.x0;
    const depth = bar.z1 - bar.z0;
    const box = new THREE.Mesh(
      geo.box(width, bar.height, depth),
      new THREE.MeshBasicMaterial({ color: bar.color }),
    );
    box.position.set((bar.x0 + bar.x1) / 2, bar.height / 2 - 0.4, (bar.z0 + bar.z1) / 2);
    shore.add(box);
  });

  // Gli oggetti della riva, uno per `kind`: pochi, e chiusi.
  const shoreMat = (color) => new THREE.MeshLambertMaterial({ color });
  const snowCover = new THREE.MeshLambertMaterial({ color: 0xd7dee2 });
  SHORE_PROPS.forEach((prop) => {
    const width = prop.x1 - prop.x0;
    const depth = prop.z1 - prop.z0;
    const cx = (prop.x0 + prop.x1) / 2;
    const cz = (prop.z0 + prop.z1) / 2;
    if (prop.kind === 'walkway') return;              // gia' costruita sopra
    if (prop.kind === 'puddle') {
      const puddle = new THREE.Mesh(
        geo.plane(width, depth),
        new THREE.MeshBasicMaterial({ color: 0x2b3a44, transparent: true, opacity: 0.85 }),
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(cx, 0.012, cz);
      shore.add(puddle);
      return;
    }
    if (prop.kind === 'rock') {
      const rock = new THREE.Mesh(geo.box(width, prop.height, depth), shoreMat(prop.color));
      rock.position.set(cx, prop.height / 2, cz);
      rock.rotation.y = 0.2;
      shore.add(rock);
      return;
    }
    if (prop.kind === 'umbrellas') {
      // Gli ombrelloni chiusi, legati a fascio: tre cilindri piegati e una legatura.
      for (let i = 0; i < 3; i += 1) {
        const pole = new THREE.Mesh(geo.cylinder(0.11, 0.13, prop.height, 6), shoreMat(prop.color));
        pole.position.set(prop.x0 + 0.8 + i * 1.6, prop.height / 2, cz);
        pole.rotation.z = 0.16 - i * 0.08;
        shore.add(pole);
        const wrap = new THREE.Mesh(geo.cylinder(0.13, 0.13, 0.3, 6), shoreMat(0x6c5b45));
        wrap.position.set(prop.x0 + 0.8 + i * 1.6, prop.height * 0.42, cz);
        wrap.rotation.z = 0.16 - i * 0.08;
        shore.add(wrap);
      }
      return;
    }
    if (prop.kind === 'bin') {
      const bin = new THREE.Mesh(geo.cylinder(width / 2, width / 2.3, prop.height, 8), shoreMat(prop.color));
      bin.position.set(cx, prop.height / 2, cz);
      shore.add(bin);
      return;
    }
    if (prop.kind === 'tower') {
      // La torretta del bagnino: quattro gambe, una piattaforma, una ringhiera.
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const leg = new THREE.Mesh(geo.box(0.16, prop.height - 1, 0.16), shoreMat(0x7d6b56));
        leg.position.set(cx + sx * (width / 2 - 0.2), (prop.height - 1) / 2, cz + sz * (depth / 2 - 0.2));
        shore.add(leg);
      });
      const deck = new THREE.Mesh(geo.box(width, 0.18, depth), shoreMat(prop.color));
      deck.position.set(cx, prop.height - 1, cz);
      shore.add(deck);
      const roof = new THREE.Mesh(geo.box(width + 0.4, 0.12, depth + 0.4), snowCover);
      roof.position.set(cx, prop.height + 0.9, cz);
      shore.add(roof);
      [[-1, 0], [1, 0]].forEach(([sx]) => {
        const post = new THREE.Mesh(geo.box(0.1, 1, 0.1), shoreMat(0x7d6b56));
        post.position.set(cx + sx * (width / 2 - 0.15), prop.height - 0.5, cz + depth / 2 - 0.15);
        shore.add(post);
      });
      return;
    }
    // Il bagno chiuso e la fila di cabine: una scatola con le serrande.
    const box = new THREE.Mesh(geo.box(width, prop.height, depth), shoreMat(prop.color));
    box.position.set(cx, prop.height / 2, cz);
    shore.add(box);
    const shutters = Math.max(1, Math.round(width / 2.2));
    for (let i = 0; i < shutters; i += 1) {
      const shutter = new THREE.Mesh(
        geo.box(Math.min(1.8, width / shutters - 0.3), prop.height * 0.62, 0.08),
        shoreMat(0x6d7c85),
      );
      shutter.position.set(
        prop.x0 + (i + 0.5) * (width / shutters),
        prop.height * 0.36,
        prop.z1 + 0.05,
      );
      shore.add(shutter);
    }
    // Un filo di neve sul tetto: e' febbraio, e il vento ha portato la sabbia.
    if (prop.kind === 'bagno' || prop.kind === 'hut') {
      const cap = new THREE.Mesh(geo.box(width + 0.3, 0.1, depth + 0.3), snowCover);
      cap.position.set(cx, prop.height + 0.05, cz);
      shore.add(cap);
    }
  });

  // I gabbiani: due ali e un corpo, fermi sulla battigia.
  const gullMaterial = new THREE.MeshLambertMaterial({ color: 0xe8ecef, side: THREE.DoubleSide });
  const gulls = GULLS.map((gull) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(geo.box(0.16, 0.13, 0.34), gullMaterial);
    group.add(body);
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(geo.plane(0.42, 0.16), gullMaterial);
      wing.position.set(side * 0.27, 0.03, -0.02);
      wing.rotation.z = side * 0.22;
      group.add(wing);
    });
    const head = new THREE.Mesh(geo.box(0.09, 0.09, 0.1), gullMaterial);
    head.position.set(0, 0.11, -0.18);
    group.add(head);
    group.position.set(gull.x, 0.14, gull.z);
    group.rotation.y = gull.yaw;
    shore.add(group);
    return group;
  });

  // Le onde e la schiuma si muovono solo quando si possono vedere: da dentro la
  // stazione il mare e' dietro il muro. Sono comunque 65x31 vertici, non una
  // simulazione: e' la stessa somma di seni che il test controlla in Node.
  let seaClock = 0;
  const seaPosition = seaGeo.attributes && seaGeo.attributes.position ? seaGeo.attributes.position : null;
  const seaRest = seaPosition && seaPosition.array ? Float32Array.from(seaPosition.array) : null;
  const shoreFog = { density: SHORE.fog.density, color: new THREE.Color(SHORE.fog.color) };

  function seaTick(dt) {
    if (!seaPosition || !seaRest || !seaPosition.array) return;
    seaClock += dt;
    const array = seaPosition.array;
    for (let i = 0; i < array.length; i += 3) {
      const x = seaRest[i];
      const z = seaRest[i + 1];
      array[i + 2] = seaHeight(waves, x + sandCX, z + seaD / 2 + waterline, seaClock);
    }
    seaPosition.needsUpdate = true;
    if (seaGeo.computeVertexNormals && Math.round(seaClock * 12) % 3 === 0) seaGeo.computeVertexNormals();
    foamMap.offset.x = (seaClock * 0.05) % 1;
    foamMaterial.opacity = 0.3 + 0.14 * Math.sin(seaClock * 0.8);
    gulls.forEach((gull, index) => {
      gull.position.y = 0.14 + Math.sin(seaClock * 1.1 + index) * 0.012;
    });
  }

  // Le targhe delle porte: da lontano dicono tutte EXIT?, da vicino una sola
  // resta una promessa. La texture si ridisegna solo quando il testo cambia.
  const exitSigns = signMeshes.filter((mesh) => mesh.userData && mesh.userData.plate);
  const plateNear = 7;
  const plateState = new Map();
  // Un numero stabile per porta: da li' viene il ritmo dello sfarfallio, cosi'
  // due targhe vicine non battono insieme e non serve nessun numero a caso.
  const plateSeed = (id) => {
    let hash = 0;
    for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 997;
    return hash;
  };

  // La targa che mente non tiene le sue lettere: ogni tanto una cade nel buio
  // per un decimo di secondo, sempre in un punto diverso. Quella che dice la
  // verita' resta accesa e ferma. Lo sfarfallio e' nel disegno della texture,
  // non nell'opacita' del cartello: si vede che manca la lettera, non che la
  // lampada si e' abbassata.
  function plateFault(exit, text, time) {
    if (!text || text === 'EXIT') return -1;
    const seed = plateSeed(exit.id);
    const period = 2.4 + (seed % 7) * 0.23;
    const phase = (seed % 13) * 0.17;
    const spot = (((time + phase) % period) + period) % period / period;
    if (spot > 0.05) return -1;
    const cycle = Math.floor((time + phase) / period);
    return (cycle * 5 + seed) % text.length;
  }

  function paintSign(mesh, text, fault = -1) {
    const material = mesh.material;
    const texture = material && material.map;
    const canvas = texture && texture.image;
    if (!canvas || !canvas.getContext) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    paintNeon(ctx, canvas.width || 256, canvas.height || 64, text, 0x53e8ff, fault);
    texture.needsUpdate = true;
    return true;
  }
  function updatePlates(eye, time = 0) {
    exitSigns.forEach((mesh) => {
      const id = mesh.userData.exit;
      const exit = EXITS.find((item) => item.id === id);
      if (!exit) return;
      const near = Math.hypot(exit.x - eye.x, exit.z - eye.z) < plateNear;
      const text = near ? exit.plate.near : exit.plate.far;
      // A distanza le targhe non sfarfallano: non e' un dettaglio da vedere da
      // quindici metri, e ogni ridisegno e' una texture da rifare.
      const fault = near ? plateFault(exit, text, time) : -1;
      const previous = plateState.get(id);
      if (previous && previous.text === text && previous.fault === fault) return;
      plateState.set(id, { text, fault });
      paintSign(mesh, text, fault);
    });
  }

  let elapsed = 0;

  // ---------------------------------------------------------- il muro dei dischi
  // La collezione ha una forma, e la forma sta sul muro di fondo del negozio: una
  // casella per disco, che mostra la copertina solo quando quel disco l'hai
  // trovato. Non e' un contatore che sale nell'angolo dello schermo, e' un posto
  // che cambia, e sta davanti alla porta da cui si entra.
  //
  // Ogni casella ha il suo materiale perche' ogni casella ha la sua copertina, e
  // la texture e' la stessa della busta appesa nella stanza del disco: quando
  // arriva la fotografia vera si aggiorna anche qui, e la parete non costa un
  // disegno in piu'.
  // Il fondo ha la griglia delle caselle dipinta: al primo passo del gioco la
  // collezione e' vuota, e senza griglia la parete e' un rettangolo nero — che
  // non dice "cinquantanove posti liberi", dice "niente". Le caselle si disegnano
  // una volta in una texture, non una mesh per casella: il tetto di geometria e'
  // a mille pezzi e qui si sta larghi.
  const boardTexture = makeTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#241b16';
    ctx.fillRect(0, 0, w, h);
    const spanX = COLLECTION.x1 - COLLECTION.x0;
    const spanY = COLLECTION.y1 - COLLECTION.y0;
    COLLECTION.slots.forEach((slot) => {
      const u = (slot.x - COLLECTION.slot / 2 - COLLECTION.x0) / spanX;
      const v = (slot.y - COLLECTION.slot / 2 - COLLECTION.y0) / spanY;
      const size = COLLECTION.slot / spanX;
      const sizeY = COLLECTION.slot / spanY;
      // Un incavo scuro con il filo chiaro in alto: la casella vuota si legge
      // come un posto, e la copertina che ci finisce sopra e' piu' chiara.
      ctx.fillStyle = '#150f0d';
      ctx.fillRect(u * w, h - (v + sizeY) * h, Math.max(1, size * w), Math.max(1, sizeY * h));
      ctx.strokeStyle = 'rgba(201, 162, 39, 0.30)';
      ctx.lineWidth = 1;
      ctx.strokeRect(u * w + 0.5, h - (v + sizeY) * h + 0.5, Math.max(1, size * w) - 1, Math.max(1, sizeY * h) - 1);
    });
  });
  const board = new THREE.Mesh(
    geo.box(COLLECTION.x1 - COLLECTION.x0 + 0.14, COLLECTION.y1 - COLLECTION.y0 + 0.14, 0.06),
    new THREE.MeshLambertMaterial({ map: boardTexture, color: 0x8a8378 }),
  );
  board.position.set(
    (COLLECTION.x0 + COLLECTION.x1) / 2,
    (COLLECTION.y0 + COLLECTION.y1) / 2,
    COLLECTION.z - 0.035,
  );
  scene.add(board);
  const collectionSlots = COLLECTION.slots.map((slot) => {
    const mesh = new THREE.Mesh(
      geo.plane(COLLECTION.slot, COLLECTION.slot),
      new THREE.MeshBasicMaterial({ map: sleeveTexture(slot.title, slot.cover) }),
    );
    mesh.position.set(slot.x, slot.y, slot.z + 0.012);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  // Accende le caselle dei dischi trovati: all'avvio con quello che il giocatore
  // aveva gia', e ogni volta che ne trova uno. Restituisce quanti ne ha accesi,
  // perche' il chiamante non deve tenere un secondo conto per sbaglio.
  const setFound = (indices) => {
    const set = new Set(indices || []);
    let lit = 0;
    collectionSlots.forEach((mesh, position) => {
      const on = set.has(COLLECTION.slots[position].index);
      mesh.visible = on;
      if (on) lit += 1;
    });
    return lit;
  };
  setFound(found);

  // Ultima cosa, dopo gli arredi: le buste possono diventare le copertine vere,
  // se il server lo permette. Una richiesta sola, e se non passa resta il
  // disegno (vedi upgradeSleeves).
  upgradeSleeves(remote);

  return {
    // La torcia: main.js dice se e' accesa e quanto, la scena accende l'alone
    // sulla lente e alza la mano. L'interruttore (`on`) e la carica sono due cose
    // diverse: con la batteria agli sgoccioli la luce manca a tratti e la mano
    // resta in pugno. Il cono lo accende il frame, insieme alla presenza della
    // mano: una torcia che illumina prima di essersi alzata non esiste.
    torch(state = {}) {
      torchLevel = Math.max(0, Math.min(1, Number(state.brightness) || 0));
      hand.setLevel(torchLevel, state.on === true);
      return torchLevel;
    },
    // Le stanze gia' attraversate restano un po' piu' scure: il percorso davanti
    // si vede meglio di quello che ci si e' lasciati dietro.
    markVisited(id) {
      visitedRooms.add(id);
      lights.forEach((light) => {
        if (light.userData.room === id) light.userData.dim = TORCH.dimVisited;
      });
    },
    // ------------------------------------------------------- la camera del tutorial
    // Un'inquadratura, non un teletrasporto: `main.js` da' un punto e un bersaglio
    // in metri e la scena ci mette la camera al posto degli occhi. Tutto il resto
    // del disegno (nebbia, lampade, sagoma, cielo) segue lo stesso punto, perche'
    // il punto da cui si guarda e' una cosa sola: se la nebbia restasse quella
    // del corpo, l'inquadratura mostrerebbe un posto con la nebbia di un altro.
    //
    // Le cose in mano spariscono: l'iPod e la torcia sono attaccati alla camera e
    // in un'inquadratura del negozio sarebbero due oggetti appesi al nulla in
    // primo piano.
    cinema(shot = null) {
      cinemaShot = shot && shot.eye && shot.look ? shot : null;
      // Lo sguardo si scrive come lo scrive la camminata (beccheggio e imbardata)
      // e non con `lookAt`: e' la stessa convenzione degli occhi del giocatore,
      // quindi un'inquadratura e un passo non possono guardare in due modi
      // diversi — e se domani cambia l'ordine delle rotazioni, cambia per tutti.
      if (cinemaShot) {
        const dx = cinemaShot.look.x - cinemaShot.eye.x;
        const dy = cinemaShot.look.y - cinemaShot.eye.y;
        const dz = cinemaShot.look.z - cinemaShot.eye.z;
        const flat = Math.hypot(dx, dz) || 1;
        cinemaShot = {
          ...cinemaShot,
          yaw: Math.atan2(-dx, -dz),
          pitch: Math.atan2(dy, flat),
        };
      }
      if (!cinemaShot) {
        if (hand.group) hand.group.visible = true;
        if (ipod.group) ipod.group.visible = true;
      }
      return cinemaShot;
    },
    render(viewer, dtMs = 16) {
      const dt = Math.min(dtMs, 90) / 1000;
      elapsed += dt;
      const eye = cinemaShot ? cinemaShot.eye : eyePosition(viewer, motion ? 1 : 0);
      camera.position.set(eye.x, eye.y, eye.z);
      if (cinemaShot) camera.rotation.set(cinemaShot.pitch, cinemaShot.yaw, 0);
      else camera.rotation.set(viewer.pitch, viewer.yaw, 0);

      // Correndo il campo visivo si allarga di poco: e' l'unico segnale di velocita'
      // che non costa geometria, e a 320x240 si vede subito. In un'inquadratura
      // il campo visivo lo decide l'inquadratura: un obiettivo da 50 gradi su un
      // muro di copertine non e' lo stesso di un obiettivo da 62 su un pozzo.
      const targetFov = cinemaShot
        ? (cinemaShot.fov || baseFov)
        : baseFov + Math.min(1, (viewer.speed || 0) / 3.2) * 4;
      if (Math.abs(camera.fov - targetFov) > 0.01) {
        camera.fov += (targetFov - camera.fov) * 0.12;
        camera.updateProjectionMatrix();
      }

      // Il cielo segue la testa invece di stare al centro della pianta: la riva
      // sta fuori dalla griglia, e una calotta ferma la lascerebbe sotto un cielo
      // che non c'e'. E' lo stesso cielo della stazione, perche' il mondo e' uno.
      sky.position.set(eye.x, 0, eye.z);
      stars.position.set(eye.x, 0, eye.z);

      // Le targhe delle porte: EXIT? da lontano, NO EXIT da vicino, tranne una.
      updatePlates(eye, elapsed);

      // Le diciotto lampade accese seguono chi cammina: si ricalcola l'elenco
      // solo quando ci si e' spostati di quattro metri, non a ogni fotogramma.
      if (!(Math.hypot(eye.x - poolAt.x, eye.z - poolAt.z) < 4)) aimLights(eye.x, eye.z);
      lights.forEach((light) => {
        if (!light.userData.base) return;
        const flicker = 0.92 + 0.08 * Math.sin(elapsed * 2.1 + light.userData.phase) + 0.02 * Math.sin(elapsed * 13.3);
        light.intensity = light.userData.base * flicker * (light.userData.dim || 1);
      });

      // Una insegna ogni tanto sfarfalla davvero, come un tubo vecchio.
      signMeshes.forEach((mesh, index) => {
        const phase = mesh.userData.phase;
        const dip = index % 5 === 1 ? Math.max(0, Math.sin(elapsed * 7.3 + phase) - 0.94) * 8 : 0;
        mesh.material.opacity = Math.max(0.55, 0.94 + 0.06 * Math.sin(elapsed * 3.1 + phase) - dip);
      });

      rainMaps.forEach((map, index) => {
        map.offset.y = ((elapsed * (0.22 + index * 0.01)) % 1);
      });

      dust.rotation.y = elapsed * 0.015;
      dust.position.y = Math.sin(elapsed * 0.27) * 0.12;

      // La nebbia del locale in cui si sta. Dentro e' fitta e violacea, fuori
      // e' rada e blu: la stanza dopo si vede solo quando ci si e' dentro, e il
      // cortile si apre un pezzo per volta invece di comparire tutto insieme
      // appena si apre la porta. Il passaggio dura un secondo e mezzo, il tempo
      // di attraversare la soglia.
      const here = roomAt(eye.x, eye.z);
      // Sulla riva non c'e' stanza: e' sabbia fuori dalla griglia, e la nebbia
      // e' quella degli esterni. Una regola sola, nessun cambio di livello.
      const onShore = !here && inShore(eye.x, eye.z);
      // Il mare si anima solo quando lo si puo' vedere: dalla stanza in fondo al
      // braccio di mezzo si vede il budello, non l'acqua.
      if (onShore || Math.hypot(eye.x - SHORE.doorway.x, eye.z - SHORE.waterline) < 30) seaTick(dt);
      // Sulla soglia non c'e' una stanza (la porta e' una cella aperta senza
      // locale): li' la nebbia resta quella che c'era, invece di saltare alla
      // densita' di default e tornare indietro due passi dopo. Era quello il
      // respiro che si vedeva attraversando ogni porta.
      const target = onShore ? shoreFog : (here ? FOG_BY_ROOM.get(here.id) : null);
      const blend = Math.min(0.6, 1 - Math.exp(-dt * 2.2));
      if (target) {
        scene.fog.density += (target.density - scene.fog.density) * blend;
        scene.fog.color.lerp(target.color, blend);
        renderer.setClearColor(scene.fog.color, 1);
      }
      // Senza soffitto non c'e' niente che rimandi la luce in basso: fuori
      // l'ambiente si alza, altrimenti il selciato resta nero. Anche sulla riva:
      // e' notte, e la luna e' l'unica cosa che illumina la sabbia.
      const outdoors = onShore || !!(here && here.outdoor);
      // Con la torcia spenta la stanza e' piu' scura, ma non nera: il posto
      // resta attraversabile, solo meno leggibile.
      const gloom = 0.78 + 0.22 * torchLevel;
      const ambientWanted = (outdoors ? 0.95 : 0.55) * gloom;
      ambient.intensity += (ambientWanted - ambient.intensity) * blend;

      // La sagoma: il posto lo si sceglie una volta, quando compare, e poi resta
      // quello finche' si e' nella stanza. Prima veniva ricalcolata a ogni frame
      // davanti agli occhi, quindi girandosi c'era sempre una silhouette davanti
      // a dove si guardava: sembrava un'ombra proiettata, non una presenza. Si
      // vede solo con la torcia spenta, e compare e sparisce con una dissolvenza
      // breve, cosi' non appare di colpo.
      if (!here || here.id !== presenceRoom) {
        presenceRoom = here ? here.id : null;
        presenceAnchor = null;
      }
      // Con la luce accesa, e la sagoma ormai svanita, il posto si puo' ancora
      // spostare: nessuno la vede. Appena la luce si spegne il posto si ferma
      // dov'e', e da li' in poi girare la testa non la sposta piu'.
      const canReseat = torchLevel >= 0.12 && !figure.visible;
      const spot = placePresence(viewer, here, here ? roomRect(here) : null, {
        anchor: canReseat ? null : presenceAnchor,
        free: (x, z) => pointFree(x, z, 0.34),
      });
      presenceAnchor = spot.anchor;
      const wantFigure = spot.visible && torchLevel < 0.12;
      const wanted = wantFigure ? spot.alpha : 0;
      const speed = wanted > figureAlpha ? 2.4 : 6;
      figureAlpha += (wanted - figureAlpha) * Math.min(1, dt * speed);
      figure.visible = figureAlpha > 0.02;
      if (spot.visible) {
        figureSpot.x = spot.x;
        figureSpot.z = spot.z;
      }
      if (figure.visible) {
        figure.position.set(figureSpot.x, 0.95, figureSpot.z);
        // sempre di faccia a chi guarda: non e' un oggetto, e' una presenza
        figure.rotation.y = Math.atan2(eye.x - figureSpot.x, eye.z - figureSpot.z);
        figure.material.opacity = figureAlpha;
      }

      ipod.tick(elapsed, (viewer.speed || 0) > 0.45);
      hand.tick(elapsed, (viewer.speed || 0) > 0.45);
      // Larghezza dello schermo: le due cose in mano stanno al bordo, e con un
      // orizzontale piu' largo di 4:3 ci finirebbero solo se le si allontana
      // dall'asse. Va fatto dopo il tick, che riscrive la x a ogni frame.
      if (handScale !== 1) {
        ipod.group.position.x = IPOD_REST.x * handScale;
        hand.group.position.x = TORCH_HAND.x * handScale;
      }
      // Il fascio cresce con la mano: la torcia illumina quando e' in pugno, e
      // mentre scende si spegne. Senza questo, per mezzo secondo la stanza si
      // illuminerebbe da una torcia ancora in tasca.
      torchLight.intensity = TORCH.intensity * torchLevel * hand.presence();
      torchLight.visible = torchLight.intensity > 0.001;
      // Dopo il tick, che riscrive la visibilita' della mano a ogni frame.
      if (cinemaShot) {
        hand.group.visible = false;
        ipod.group.visible = false;
        torchLight.visible = false;
      }

      renderer.render(scene, camera);
    },
    // Quello che l'iPod deve mostrare: lo schermo lo disegna lui, la scena fa
    // solo da tramite per non far sapere a main.js come e' fatta la mesh.
    nowPlaying(track) {
      ipod.setTrack(track);
    },
    elapsed(seconds) {
      ipod.setElapsed(seconds);
    },
    saved(value) {
      ipod.setSaved(value);
    },
    // Pausa o ripresa: la placca lo scrive in alto, al posto del tempo che scorre.
    paused(value) {
      ipod.setPaused(value);
    },
    // Per il banco di prova: se la sagoma sta venendo su o se ne sta andando.
    presence: () => ({ visible: figure.visible, alpha: figureAlpha, x: figureSpot.x, z: figureSpot.z }),
    // Per il banco di prova: la nebbia del momento. Un test puo' cosi' vedere
    // che entrando in un cortile la nebbia si e' davvero aperta.
    fog: () => ({ density: scene.fog.density, color: scene.fog.color.getHexString() }),
    // La misura del disegno non e' piu' fissa: lo schermo e' il gioco, e il
    // framebuffer e' lo schermo diviso un intero (la regola sta in viewport.js).
    // Qui si applicano le tre conseguenze: la camera prende l'aspect nuovo, il
    // verticale scende se l'orizzontale sfonderebbe il tetto, e le due cose in
    // mano si allontanano dall'asse per restare ai bordi.
    resize(width, height) {
      const w = Math.max(320, Math.round(Number(width) || RES.w));
      const h = Math.max(240, Math.round(Number(height) || RES.h));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      baseFov = fovFor(camera.aspect);
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
      handScale = handStretch(camera.aspect);
      ipod.group.position.x = IPOD_REST.x * handScale;
      hand.group.position.x = TORCH_HAND.x * handScale;
      // La luce parte dalla lente, che sta sulla canna: si sposta tutto lo
      // stesso pezzo, non si moltiplica il punto. Moltiplicare anche la lente
      // allontanerebbe il fascio dalla canna di qualche centimetro, e a schermo
      // il fascio uscirebbe da un punto che non e' la torcia.
      const shift = TORCH_HAND.x * (handScale - 1);
      torchLight.position.x = hand.lens.x + shift;
      torchTarget.position.x = hand.lens.x * 0.4 + shift;
      return { w, h, aspect: camera.aspect, fov: baseFov, handScale };
    },
    // La fisica si accende qui, quando il motore e' arrivato. Arriva per
    // iniezione, come three: questo file non sa da dove viene ne' che versione
    // sia, riceve qualcosa che sa fare World e Body.
    physics(engine) {
      if (!loose.length || !engine || physicsLayer) return physicsLayer;
      physicsLayer = createPhysics({ CANNON: engine, loose, doors: DOORS });
      return physicsLayer;
    },
    dispose() {
      scene.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const list = Array.isArray(node.material) ? node.material : [node.material];
          list.forEach((material) => {
            if (material.map) material.map.dispose();
            material.dispose();
          });
        }
      });
      renderer.dispose();
    },
    // La scena vera, per i test: serve a misurare gli ingombri senza disegnare.
    scene,
    // Il muro dei dischi: si accende con gli indici delle release trovate.
    setFound,
    info: () => ({
      collection: collectionSlots.length,
      rooms: ROOMS.length,
      walls: tallCells.length,
      parapets: LOW_WALLS.length,
      // Le passerelle: quante, quanti pezzi di ringhiera, quanti pozzi e quanti
      // alberi in fondo. Un numero solo non basta a dire se una passerella e'
      // stata costruita: senza ringhiere sarebbe un buco e basta.
      bridges: BRIDGES.length,
      bridgeRails,
      bridgePits,
      bridgeTrees,
      props: PROPS.length,
      // Quanti arredi possono essere spostati, e quanti corpi rigidi esistono
      // adesso: zero finche' il motore fisico non e' arrivato.
      loose: loose.length,
      physics: physicsLayer ? physicsLayer.info() : null,
      spines: spines.length,
      ceilings,
      stars: starCount,
      ipod: true,
      torch: true,
      presence: true,
      // Dove sta la camera adesso: serve al banco di prova per dire se
      // l'inquadratura del tutorial l'ha davvero spostata.
      camera: {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
        fov: camera.fov,
        cinema: Boolean(cinemaShot),
      },
      lights: lights.length,
      // Quante stanze per carattere di luce: il banco di prova ci mette un
      // numero, se domani una modifica riporta tutte le stanze alla lampadina.
      moods: {
        bulb: roomsWithMood('bulb').length,
        sky: skyRooms.length,
        crack: crackRooms.length,
      },
      lightFixtures: LIGHTS.length,
      exits: EXITS.length,
      // L'acqua che passa sotto i muri: quanti canali, quante celle d'acqua e
      // quante piscine di palline. Sono i tre numeri che dicono se la scena ha
      // davvero costruito quello che la pianta ha deciso.
      canals: CANALS.length,
      canalCells: CANAL_CELLS.size,
      ballPits: ZONES.length,
      // Le navate: quante stanze hanno un asse, quanti archi sono stati
      // disegnati sopra i pilastri e quanti rosoni. Se la pianta decide una
      // navata e la scena non la costruisce, questi numeri lo dicono.
      naves,
      naveArches,
      roseWindows,
      // Le due mani, in coordinate camera: l'iPod a destra, la torcia a sinistra,
      // e il punto da cui parte il fascio. Sono i numeri che decidono se la torcia
      // sembra uscire dalla mano o da dietro il lettore, e a occhio non si misurano.
      hands: {
        ipod: { x: ipod.group.position.x, y: ipod.group.position.y, z: ipod.group.position.z },
        // La torcia in mano, cioe' la posizione di riposo: quella animata cambia
        // a ogni frame, e un test che la misura deve misurare il pugno, non il
        // fotogramma.
        torch: { x: hand.rest.x, y: hand.rest.y, z: hand.rest.z },
        // Dove sta adesso, cioe' dove sta mentre sale o scende.
        torchNow: { x: hand.group.position.x, y: hand.group.position.y, z: hand.group.position.z },
        presence: hand.presence(),
        shown: hand.shown(),
      },
      hand: hand.stats(),
      torchLight: {
        x: torchLight.position.x, y: torchLight.position.y, z: torchLight.position.z,
        intensity: torchLight.intensity,
        on: torchLight.visible === true,
      },
      torchGlow: hand.glowOpacity(),
      // La riva: quanti oggetti, quante onde, dove comincia, e se le targhe
      // delle porte si sono davvero potute ridisegnare.
      shore: {
        props: SHORE_PROPS.length,
        gulls: gulls.length,
        horizon: HORIZON.length,
        waves: waves.length,
        waveHeight: Math.round(waves.reduce((sum, wave) => sum + wave.amplitude * 2, 0) * 100) / 100,
        group: { x: shore.position.x, z: shore.position.z },
        sand: { x0: SHORE.sand.x0, x1: SHORE.sand.x1, z0: SHORE.sand.z0, z1: SHORE.sand.z1 },
        waterline: SHORE.waterline,
        fog: { density: shoreFog.density, color: `#${shoreFog.color.getHexString()}` },
      },
      plates: {
        exits: exitSigns.length,
        redrawn: Array.from(plateState.keys()).length,
        text: Array.from(plateState.values()).map((plate) => plate.text),
        faults: Array.from(plateState.entries())
          .filter(([, plate]) => plate.fault >= 0)
          .map(([id, plate]) => `${id}:${plate.fault}`),
      },
    }),
  };
}