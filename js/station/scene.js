// three.js con vocazione 32 bit: risoluzione interna 320x240, nessun
// antialiasing, nebbia densa, texture piccole con filtro nearest, geometria a
// scatole.
//
// La scena non conosce la pianta: la legge da world.js. Qui si traducono stanze,
// arredi e luci in mesh. Il negozio e' la prima stanza, le altre sono gli
// ambienti liminali che si aprono dietro, ognuno con il suo pavimento, il suo
// soffitto, il suo colore e i suoi arredi. L'unica cosa che non appartiene a
// nessuna stanza e' l'iPod: sta in mano, attaccato alla camera.
import { RES, CELL, GRID, WALL_H, FOG_DENSITY, COLORS, SHOP, TORCH } from './config.js';
import {
  WALL_CELLS, LOW_WALLS, LIGHTS, ROOMS, PROPS, SKIRTS, DOORS, DOOR_CHEEKS,
  CANALS, CANAL_CELLS, ZONES,
  isOpenCell, roomAt, roomRect, wallHeightAt, pointFree,
} from './world.js';
import { eyePosition } from './sim.js';
import { createIpod } from './ipod.js';
import { createFlashlight } from './flashlight.js';
import { placePresence } from './presence.js';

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

function makeTexture(w, h, painter) {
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
  return texture;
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

// Muri: un disegno neutro, il colore arriva dall'istanza, quindi la stessa
// texture serve undici stanze senza sbiadire.
export function wallTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, h - 6, w, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);
    noise(ctx, w, h, 220, 0.3);
  });
}

export function floorTexture() {
  return patternTexture('linoleum', COLORS.floor, COLORS.neon);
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
  return makeTexture(256, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    let size = 34;
    ctx.font = `bold ${size}px monospace`;
    while (ctx.measureText(String(text)).width > w - 24 && size > 12) {
      size -= 2;
      ctx.font = `bold ${size}px monospace`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = hex(color);
    ctx.shadowBlur = 12;
    ctx.fillStyle = hex(color);
    ctx.fillText(String(text), w / 2, h / 2);
    ctx.shadowBlur = 22;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(String(text), w / 2, h / 2);
    ctx.shadowBlur = 0;
    ctx.fillStyle = hex(color);
    ctx.fillRect(6, h / 2 - 1, 6, 2);
    ctx.fillRect(w - 12, h / 2 - 1, 6, 2);
  });
}


export function createScene(canvas, options = {}) {
  const { three = null, motion = true } = options;
  if (three) installThree(three);
  ensureThree();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(RES.w, RES.h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(new THREE.Color(COLORS.fog), 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(COLORS.fog, FOG_DENSITY);

  // Il fondo si allontana: fuori si vede oltre il parapetto, e una citta' a
  // cento metri non e' un dettaglio da ritagliare col piano lontano.
  const SKY_RADIUS = 150;
  const camera = new THREE.PerspectiveCamera(70, RES.w / RES.h, 0.06, 200);
  camera.rotation.order = 'YXZ';
  // La camera sta dentro la scena perche' l'iPod e' un suo figlio: cosi' resta in
  // mano qualunque cosa si guardi, senza conti per frame.
  scene.add(camera);

  // La luce d'ambiente e' quella di una stanza chiusa: fuori e' la luna, e la
  // scena la alza quando si e' all'aperto (vedi `sky` piu' sotto).
  const ambient = new THREE.AmbientLight(0x5a4468, 0.55);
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
    new THREE.SphereGeometry(SKY_RADIUS, 16, 12),
    new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  sky.position.set((GRID * CELL) / 2, 0, (GRID * CELL) / 2);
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

  // La citta' oltre il muro: casamenti neri a novanta metri, che la nebbia
  // sbiadisce fin quasi a sparire. Non si possono raggiungere: sono il motivo
  // per cui il cortile non finisce nel vuoto.
  const skylineMaterial = new THREE.MeshBasicMaterial({ color: 0x101823 });
  const skyline = new THREE.Group();
  for (let i = 0; i < 44; i += 1) {
    const angle = (i / 44) * Math.PI * 2 + Math.random() * 0.06;
    const distance = 80 + Math.random() * 52;
    const width = 8 + Math.random() * 18;
    const depth = 8 + Math.random() * 18;
    const height = 9 + Math.random() * 22;
    const block = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), skylineMaterial);
    block.position.set(
      (GRID * CELL) / 2 + Math.cos(angle) * distance,
      height / 2 - 0.4,
      (GRID * CELL) / 2 + Math.sin(angle) * distance,
    );
    block.rotation.y = Math.random() * Math.PI;
    skyline.add(block);
  }
  scene.add(skyline);

  // La nebbia di ogni stanza, calcolata una volta: i locali chiusi tengono la
  // densita' di sempre, gli esterni hanno quella del loro tema, piu' rada e
  // piu' fredda. Serve una tabella e non un calcolo per frame, altrimenti si
  // allocano colori sessanta volte al secondo.
  const FOG_INDOOR = { density: FOG_DENSITY, color: new THREE.Color(COLORS.fog) };
  const FOG_BY_ROOM = new Map(ROOMS.map((room) => [
    room.id,
    {
      density: room.theme.fog ? room.theme.fog.density : FOG_DENSITY,
      color: new THREE.Color(room.theme.fog ? room.theme.fog.color : COLORS.fog),
    },
  ]));

  // Fondo sotto tutto: se un buco nella pianta si vede, si vede nero, non bianco.
  // Sta sotto il fondo delle vasche, altrimenti coprirebbe l'acqua.
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID * CELL, GRID * CELL),
    new THREE.MeshBasicMaterial({ color: COLORS.fog }),
  );
  base.rotation.x = -Math.PI / 2;
  base.position.set((GRID * CELL) / 2, -2.6, (GRID * CELL) / 2);
  scene.add(base);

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
    const map = patternTexture(room.theme.pattern, room.theme.floor);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, width / 3.2), Math.max(1, depth / 3.2));
    const piece = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshLambertMaterial({ map }),
    );
    piece.rotation.x = -Math.PI / 2;
    piece.position.set((x0 + x1) / 2, 0.004, (z0 + z1) / 2);
    scene.add(piece);
  };

  let ceilings = 0;
  ROOMS.forEach((room) => {
    const { x0, x1, z0, z1 } = room.rect;
    if (room.basin) {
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
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshLambertMaterial({ color: room.theme.ceil }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(room.center.x, room.height, room.center.z);
    scene.add(ceiling);
    ceilings += 1;
  });

  // ---------------------------------------------------------------- le vasche
  // Una piscina coperta senza piscina era il difetto piu' evidente: c'era un
  // piano azzurro appoggiato al pavimento. Adesso la vasca e' scavata, con
  // sponde piastrellate, acqua a -0,32, fondo a -1,65, bordo in pietra e
  // scaletta. Si vede da qualunque punto della sala, ed e' solida.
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

    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), tileMaterial);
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
      const wall = new THREE.Mesh(new THREE.BoxGeometry(side.w, b.depth, side.d), tileMaterial);
      wall.position.set(side.x, -b.depth / 2, side.z);
      scene.add(wall);
    });

    // Bordo in pietra: 30 cm di sporgenza, 12 cm di altezza. E' il gradino che
    // fa capire che sotto c'e' acqua e non vernice.
    const coping = 0.3;
    [
      { w: bw + coping * 2, d: coping, x: cx, z: b.z0 - coping / 2 },
      { w: bw + coping * 2, d: coping, x: cx, z: b.z1 + coping / 2 },
      { w: coping, d: bd, x: b.x0 - coping / 2, z: cz },
      { w: coping, d: bd, x: b.x1 + coping / 2, z: cz },
    ].forEach((side) => {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(side.w, 0.11, side.d), stoneMaterial);
      edge.position.set(side.x, 0.055, side.z);
      scene.add(edge);
    });

    const water = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.24, bd - 0.24), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, b.water, cz);
    scene.add(water);
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.24, bd - 0.24), waterTopMaterial);
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.set(cx, b.water + 0.01, cz);
    scene.add(sheen);

    // Corsie: due corde galleggianti, che danno la misura della vasca.
    [1 / 3, 2 / 3].forEach((t, lane) => {
      const rope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, bw - 0.5, 6),
        new THREE.MeshLambertMaterial({ color: lane ? 0xe8e8e8 : 0xd0433f }),
      );
      rope.rotation.z = Math.PI / 2;
      rope.position.set(cx, b.water + 0.05, b.z0 + bd * t);
      scene.add(rope);
    });

    // Scaletta inox a una estremita'.
    const steel = new THREE.MeshLambertMaterial({ color: 0xc8d2d6 });
    [-0.28, 0.28].forEach((offset) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), steel);
      rail.position.set(b.x0 + 0.9 + offset, -0.7, b.z0 + 0.35);
      scene.add(rail);
    });
    [0, -0.35, -0.7, -1.05].forEach((height) => {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 6), steel);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(b.x0 + 0.9, height, b.z0 + 0.35);
      scene.add(rung);
    });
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

    const bottom = new THREE.Mesh(new THREE.PlaneGeometry(length, width), tileMaterial);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.set(cx, -canal.depth, cz);
    scene.add(bottom);

    // Solo le due sponde lunghe: i lati corti sono aperti, per definizione.
    [canal.z0, canal.z1].forEach((z) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(length, canal.depth, 0.12), tileMaterial);
      side.position.set(cx, -canal.depth / 2, z);
      scene.add(side);
    });

    const water = new THREE.Mesh(new THREE.PlaneGeometry(length, width - 0.14), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, canal.water, cz);
    scene.add(water);
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(length, width - 0.14), waterTopMaterial);
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.set(cx, canal.water + 0.01, cz);
    scene.add(sheen);

    // Le due estremita': una fessura scura sotto il pelo dell'acqua e un filo di
    // luce sopra. E' tutto quello che serve per far leggere uno sfioro.
    [[canal.x0, 1], [canal.x1, -1]].forEach(([x, sign]) => {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, width), slotMaterial);
      slot.position.set(x - sign * 0.02, canal.water - 0.16, cz);
      scene.add(slot);
      const lip = new THREE.Mesh(new THREE.PlaneGeometry(0.34, width - 0.16), slipMaterial);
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
  const doorFloor = new THREE.PlaneGeometry(CELL, CELL);
  for (let y = 1; y < GRID - 1; y += 1) {
    for (let x = 1; x < GRID - 1; x += 1) {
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
  const lintelMaterial = new THREE.MeshLambertMaterial({ color: 0x1a1522 });
  const JAMB_H = 2.2;
  DOOR_CHEEKS.forEach((cheek) => {
    const width = cheek.x1 - cheek.x0;
    const depth = cheek.z1 - cheek.z0;
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(width, JAMB_H, depth), jambMaterial);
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
      new THREE.BoxGeometry(CELL, Math.max(0.2, top - JAMB_H), CELL),
      lintelMaterial,
    );
    block.position.set(door.x, (top + JAMB_H) / 2, door.z);
    scene.add(block);
  });

  // Muri: una sola geometria instanziata, colore per cella preso dalla prima
  // stanza che la parete chiude. Una parete condivisa da due stanze tiene uno dei
  // due colori: e' il prezzo di un solo draw call invece di trecento.
  const wallGeometry = new THREE.BoxGeometry(CELL, WALL_H, CELL);
  const wallMaterial = new THREE.MeshLambertMaterial({ map: wallTexture() });
  // Le celle che toccano solo cortili non sono muri da sette metri e sessanta:
  // sono parapetti alti quanto il cortile, e sopra ci passa lo sguardo. Stanno
  // in una mesh a parte, con la loro altezza, mentre i muri veri restano quelli.
  // Le celle che il canale attraversa non sono muri: sono il taglio nell'intonaco
  // dentro cui passa l'acqua, e si disegnano dopo, con l'architrave sopra.
  const tallCells = WALL_CELLS.filter((cell) => wallHeightAt(cell.x, cell.y) >= WALL_H
    && !CANAL_CELLS.has(`${cell.x},${cell.y}`));
  const walls = new THREE.InstancedMesh(wallGeometry, wallMaterial, tallCells.length);
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  tallCells.forEach((cell, index) => {
    matrix.makeTranslation((cell.x + 0.5) * CELL, WALL_H / 2, (cell.y + 0.5) * CELL);
    walls.setMatrixAt(index, matrix);
    // Il colore della stanza adiacente piu' vicina: prima le facce, poi gli angoli.
    const neighbours = [
      [cell.x + 1, cell.y], [cell.x - 1, cell.y], [cell.x, cell.y + 1], [cell.x, cell.y - 1],
      [cell.x + 1, cell.y + 1], [cell.x - 1, cell.y - 1], [cell.x + 1, cell.y - 1], [cell.x - 1, cell.y + 1],
    ];
    let color = COLORS.wall;
    for (const [nx, ny] of neighbours) {
      const room = roomAt((nx + 0.5) * CELL, (ny + 0.5) * CELL);
      if (room) { color = room.theme.wall; break; }
    }
    tint.setHex(color);
    walls.setColorAt(index, tint);
  });
  walls.instanceMatrix.needsUpdate = true;
  if (walls.instanceColor) walls.instanceColor.needsUpdate = true;
  scene.add(walls);

  // Sopra l'acqua il muro resta: sotto i 2,6 m la cella e' aperta, sopra e' pieno
  // fino al soffitto. E' l'architrave che rende il taglio un passaggio d'acqua e
  // non un muro mancante, e senza non si capirebbe dove finisce l'edificio.
  const CANAL_HEAD = 2.6;
  CANALS.forEach((canal) => {
    canal.cells.forEach((cell) => {
      const height = Math.max(CANAL_HEAD + 0.4, wallHeightAt(cell.x, cell.y));
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(CELL, height - CANAL_HEAD, CELL),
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
    const parapetGeometry = new THREE.BoxGeometry(CELL, 1, CELL);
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
      tint.setHex(room ? room.theme.wall : COLORS.wall);
      parapets.setColorAt(index, tint);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(CELL, 0.12, CELL + 0.08), copingMaterial);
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
    const skirtGeometry = new THREE.BoxGeometry(CELL, 0.18, 0.06);
    const skirtMaterial = new THREE.MeshLambertMaterial({ color: 0x171220 });
    const skirtMesh = new THREE.InstancedMesh(skirtGeometry, skirtMaterial, SKIRTS.length);
    const skirtMatrix = new THREE.Matrix4();
    const quilt = new THREE.Color();
    SKIRTS.forEach((skirt, index) => {
      skirtMatrix.makeRotationY(skirt.yaw);
      skirtMatrix.setPosition(skirt.x, 0.09, skirt.z);
      skirtMesh.setMatrixAt(index, skirtMatrix);
      const room = ROOMS.find((entry) => entry.id === skirt.room);
      quilt.setHex(room ? room.theme.wall : COLORS.wall).multiplyScalar(0.42);
      skirtMesh.setColorAt(index, quilt);
    });
    skirtMesh.instanceMatrix.needsUpdate = true;
    if (skirtMesh.instanceColor) skirtMesh.instanceColor.needsUpdate = true;
    scene.add(skirtMesh);
  }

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

  function buildProp(prop) {
    const group = new THREE.Group();
    group.position.set(prop.x, prop.y, prop.z);
    group.rotation.y = prop.yaw;
    // Chi e' questo gruppo, per chi lo guarda da fuori: i test misurano gli
    // ingombri veri e si accorgono di un arredo che vola.
    group.userData.prop = { kind: prop.kind, room: prop.room, x: prop.x, y: prop.y, z: prop.z };
    const { width: w, depth: d, height: h } = prop;
    const accent = prop.color;

    if (prop.kind === 'records') {
      // Cassa aperta: fondo, spalle, schienale e un labbro davanti. I dischi
      // stanno dentro, in tre file, e si vedono di taglio. Prima erano una
      // scatola chiusa con i dorsi disegnati 15 cm sopra il coperchio.
      const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), materials.wood);
      bottom.position.y = 0.04;
      group.add(bottom);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), materials.wood);
      back.position.set(0, h / 2, -d / 2 + 0.025);
      group.add(back);
      [-1, 1].forEach((side) => {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, d), materials.wood);
        cheek.position.set(side * (w / 2 - 0.025), h / 2, 0);
        group.add(cheek);
      });
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.04), materials.wood);
      lip.position.set(0, h - 0.07, d / 2 - 0.02);
      group.add(lip);
      [0.3, 0.52, 0.74].forEach((level) => {
        const divider = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.02, d - 0.08), materials.metal);
        divider.position.set(0, level - 0.16, 0);
        group.add(divider);
        addSpineRow(prop.x, prop.z, prop.yaw, w - 0.16, level, accent);
      });
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.02, 0.02),
        new THREE.MeshBasicMaterial({ color: accent }),
      );
      trim.position.set(0, h - 0.005, d / 2 + 0.01);
      group.add(trim);
    } else if (prop.kind === 'desk') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), materials.metal);
      top.position.y = h;
      group.add(top);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.05), materials.dark);
        leg.position.set(sx * (w / 2 - 0.08), h / 2, sz * (d / 2 - 0.08));
        group.add(leg);
      });
    } else if (prop.kind === 'sign') {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          map: neonTexture(prop.text || SHOP.name, accent),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      mesh.position.z = 0.02;
      mesh.userData.phase = signMeshes.length * 2.1;
      signMeshes.push(mesh);
      group.add(mesh);
    } else if (prop.kind === 'window') {
      const map = streetTexture();
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(Math.max(1, w / 3.2), 1);
      rainMaps.push(map);
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map }),
      );
      glass.position.z = 0.03;
      group.add(glass);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.06), materials.dark);
      rim.position.z = 0.01;
      group.add(rim);
    } else if (prop.kind === 'pillar') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: prop.color }));
      box.position.y = h / 2;
      group.add(box);
    } else if (prop.kind === 'skylight') {
      const light = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ color: 0xe8fbff }),
      );
      light.rotation.x = Math.PI / 2;
      light.position.y = -0.02;
      group.add(light);
    } else if (prop.kind === 'puddle') {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 9), new THREE.MeshLambertMaterial({ color: 0x1d2a33 }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set(1, d / w, 1);
      mesh.position.y = 0.012;
      group.add(mesh);
    } else if (prop.kind === 'shutter') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), new THREE.MeshLambertMaterial({ color: 0x8f8f8f }));
      group.add(box);
      for (let i = 0; i < 8; i += 1) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.04, 0.02), materials.dark);
        rib.position.set(0, -h / 2 + 0.2 + i * (h / 9), 0.06);
        group.add(rib);
      }
    } else if (prop.kind === 'plant') {
      const pot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), materials.dark);
      pot.position.y = 0.18;
      group.add(pot);
      // Il fusto: senza, la chioma restava sette centimetri sopra il bordo del
      // vaso e sembrava appoggiata all'aria.
      const stemTop = h * 0.75;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.05, w * 0.07, stemTop - 0.3, 6), materials.wood);
      stem.position.y = (stemTop + 0.3) / 2;
      group.add(stem);
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(w * 0.55, 6, 5), materials.green);
      leaves.position.y = stemTop;
      leaves.scale.y = 1.4;
      group.add(leaves);
    } else if (prop.kind === 'bench') {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), materials.wood);
      seat.position.y = h;
      group.add(seat);
      [[-1], [1]].forEach(([sx]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, d * 0.8), materials.metal);
        leg.position.set(sx * (w / 2 - 0.16), h / 2, 0);
        group.add(leg);
      });
    } else if (prop.kind === 'locker') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: 0x5c6470 }));
      box.position.y = h / 2;
      group.add(box);
      for (let i = 1; i < 4; i += 1) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.02, h - 0.1, 0.02), materials.dark);
        line.position.set(-w / 2 + (i * w) / 4, h / 2, d / 2 + 0.005);
        group.add(line);
      }
    } else if (prop.kind === 'car') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 0.62, d), new THREE.MeshLambertMaterial({ color: 0x3c3f46 }));
      body.position.y = 0.48;
      group.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.5, d * 0.9), materials.dark);
      cabin.position.set(-w * 0.06, 0.98, 0);
      group.add(cabin);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 8), materials.dark);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx * (w / 2 - 0.5), 0.28, sz * (d / 2));
        group.add(wheel);
      });
    } else if (prop.kind === 'door') {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), new THREE.MeshLambertMaterial({ color: 0x2a2028 }));
      group.add(panel);
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      handle.position.set(w / 2 - 0.14, 0, 0.05);
      group.add(handle);
    } else if (prop.kind === 'seats') {
      // La seduta poggia su quattro gambe: prima erano tre gusci appesi a 39 cm
      // da terra, senza niente sotto, e si vedeva il pavimento passarci sotto.
      const seatY = h * 0.55;
      const seatBottom = seatY - 0.05;
      for (let i = 0; i < 3; i += 1) {
        const offset = -w / 3 + i * (w / 3);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(w / 3 - 0.08, 0.1, d * 0.7), materials.metal);
        seat.position.set(offset, seatY, 0);
        group.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(w / 3 - 0.08, h * 0.6, 0.08), materials.metal);
        back.position.set(offset, h * 0.85, -d * 0.3);
        back.rotation.x = -0.12;
        group.add(back);
        [-1, 1].forEach((sz) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, seatBottom, 0.07), materials.dark);
          leg.position.set(offset, seatBottom / 2, sz * (d * 0.7 / 2 - 0.07));
          group.add(leg);
        });
      }
      // Longherina a terra: lega le tre sedute e chiude la fila.
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.06, 0.06), materials.dark);
      rail.position.set(0, 0.1, d * 0.7 / 2 - 0.07);
      group.add(rail);
    } else if (prop.kind === 'shelfRow') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: 0x6a6f76 }));
      box.position.y = h / 2;
      group.add(box);
      [0.4, 0.75].forEach((level) => {
        const board = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.04, d + 0.16), materials.metal);
        board.position.y = h * level;
        group.add(board);
        addSpineRow(prop.x, prop.z, prop.yaw, w - 0.2, h * level + 0.16, accent);
      });
    } else if (prop.kind === 'freezer') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: 0x7d8488 }));
      box.position.y = h / 2;
      group.add(box);
      const lid = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, d - 0.1), new THREE.MeshBasicMaterial({ color: 0xcfeaff }));
      lid.rotation.x = -Math.PI / 2;
      lid.position.y = h + 0.01;
      group.add(lid);
    } else if (prop.kind === 'cart') {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), new THREE.MeshLambertMaterial({ color: 0x8b8f95 }));
      basket.position.y = h * 0.7;
      group.add(basket);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.04), materials.metal);
      handle.position.set(0, h, -d / 2);
      group.add(handle);
      // Il cestello era appeso sopra le ruote, con 34 cm di vuoto in mezzo: le
      // quattro aste lo legano al telaio, e due montanti reggono la maniglia.
      const basketBottom = h * 0.7 - 0.2;
      const basketTop = h * 0.7 + 0.2;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, basketBottom - 0.1, 0.04), materials.dark);
        post.position.set(sx * (w / 2 - 0.06), (basketBottom + 0.1) / 2, sz * (d / 2 - 0.06));
        group.add(post);
      });
      [[-1], [1]].forEach(([sx]) => {
        const upright = new THREE.Mesh(new THREE.BoxGeometry(0.04, h - basketTop, 0.04), materials.metal);
        upright.position.set(sx * (w / 2 - 0.06), (h + basketTop) / 2, -d / 2);
        group.add(upright);
      });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 6), materials.dark);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx * (w / 2 - 0.06), 0.06, sz * (d / 2 - 0.06));
        group.add(wheel);
      });
    } else if (prop.kind === 'tree') {
      // Tronco storto e tre palle di chioma scure: a 320x240 un albero e' una
      // sagoma, e la sagoma basta a dire che si e' fuori.
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.045, w * 0.075, h * 0.55, 6), materials.wood);
      trunk.position.y = h * 0.275;
      group.add(trunk);
      [[0, 0.62, 0, 1], [-0.16, 0.5, 0.1, 0.62], [0.18, 0.52, -0.08, 0.58]].forEach(([dx, up, dz, scale]) => {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(w * 0.42 * scale, 6, 5), materials.green);
        crown.position.set(dx * w, h * up, dz * h);
        crown.scale.y = 0.85;
        group.add(crown);
      });
      // Qualche ramo basso: la chioma non deve galleggiare sul tronco.
      [[0.35, 0.42], [-0.3, 0.38]].forEach(([dx, up]) => {
        const branch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.06, 0.06), materials.wood);
        branch.position.set(dx * w * 0.4, h * up, 0);
        branch.rotation.z = dx > 0 ? 0.5 : -0.5;
        group.add(branch);
      });
    } else if (prop.kind === 'lamp') {
      // Lampione: palo, braccio, testa. La testa e' accesa, il palo no.
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 6), materials.metal);
      pole.position.y = h / 2;
      group.add(pole);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 7, 5), new THREE.MeshBasicMaterial({ color: accent }));
      head.position.y = h;
      group.add(head);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.14, 8, 1, true), materials.dark);
      cap.position.y = h + 0.12;
      group.add(cap);
      // Alone: un disco trasparente sotto la testa, che nella nebbia si vede
      // prima della testa stessa.
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 6),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.16, depthWrite: false }),
      );
      halo.position.y = h;
      group.add(halo);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.22, 6), materials.dark);
      base.position.y = 0.11;
      group.add(base);
    } else if (prop.kind === 'hedge') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials.green);
      body.position.y = h / 2;
      group.add(body);
      // Cimatura irregolare: tre blocchi piu' bassi sopra, sfalsati.
      for (let i = 0; i < 3; i += 1) {
        const lump = new THREE.Mesh(
          new THREE.BoxGeometry(w / 3.4, 0.16, d * 0.9),
          new THREE.MeshLambertMaterial({ color: 0x27512f }),
        );
        lump.position.set(-w / 3 + i * (w / 3), h + 0.04, (i % 2 ? 0.05 : -0.05));
        group.add(lump);
      }
    } else if (prop.kind === 'planter') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.8, d), new THREE.MeshLambertMaterial({ color: 0x585e66 }));
      box.position.y = h * 0.4;
      group.add(box);
      const soil = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, d * 0.86), new THREE.MeshLambertMaterial({ color: 0x1d1a17 }));
      soil.rotation.x = -Math.PI / 2;
      soil.position.y = h * 0.8 + 0.005;
      group.add(soil);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(w * 0.3, 6, 4), materials.green);
      bush.position.y = h * 0.8 + w * 0.24;
      bush.scale.y = 0.8;
      group.add(bush);
    } else if (prop.kind === 'gateSeats') {
      // Tre sedute affiancate, la traversa sotto, i braccioli a dividere. La
      // seduta e' larga sei metri perche' in aeroporto si aspetta in fila.
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.34, d * 0.5), materials.metal);
      rail.position.y = 0.17;
      group.add(rail);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), new THREE.MeshLambertMaterial({ color: 0x2b3a44 }));
      seat.position.y = 0.42;
      group.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, 0.12), new THREE.MeshLambertMaterial({ color: 0x2b3a44 }));
      back.position.set(0, 0.675, -d / 2 + 0.06);
      group.add(back);
      [-1, 0, 1].forEach((which) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, d * 0.9), materials.metal);
        arm.position.set(which * (w / 2 - 0.08), 0.55, 0.02);
        group.add(arm);
      });
    } else if (prop.kind === 'board') {
      // Il tabellone delle partenze: pannello nero, due file di righe chiare, e
      // una riga sola accesa. Non c'e' testo: a 320x240 sarebbe illeggibile, e
      // quello che deve dire lo dice la forma.
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), materials.dark);
      group.add(panel);
      for (let row = 0; row < 2; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          const lit = row === 0 && col === 0;
          const line = new THREE.Mesh(
            new THREE.PlaneGeometry(w * 0.24, 0.09),
            new THREE.MeshBasicMaterial({ color: lit ? 0xffd166 : 0x2f6f5f, transparent: true, opacity: lit ? 1 : 0.8 }),
          );
          line.position.set(-w * 0.3 + col * w * 0.3, 0.34 - row * 0.42, 0.04);
          group.add(line);
        }
      }
    } else if (prop.kind === 'gateDoor') {
      // La porta d'imbarco: telaio, vetro smerigliato, e la striscia di gomma
      // bassa che c'e' in tutti gli aeroporti.
      const post = new THREE.MeshLambertMaterial({ color: 0x9aa4a8 });
      [-1, 1].forEach((side) => {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, d), post);
        jamb.position.set(side * (w / 2 - 0.07), 0, 0);
        group.add(jamb);
      });
      const head = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), post);
      head.position.set(0, h / 2 - 0.07, 0);
      group.add(head);
      const glassPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.34, h - 0.3),
        new THREE.MeshLambertMaterial({ color: 0xcfe6ea, transparent: true, opacity: 0.4 }),
      );
      glassPanel.position.z = 0.02;
      group.add(glassPanel);
      const seal = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.12, d), materials.dark);
      seal.position.set(0, -h / 2 + 0.06, 0);
      group.add(seal);
    } else if (prop.kind === 'column') {
      // La colonna: base, fusto, capitello. Arriva al soffitto, ed e' l'unico
      // arredo che lo fa: e' quello che fa leggere una navata.
      const stone = new THREE.MeshLambertMaterial({ color: 0xb8b0a2 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.32, d + 0.26), stone);
      base.position.y = 0.16;
      group.add(base);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, h - 0.6, d * 0.82), stone);
      shaft.position.y = h / 2;
      group.add(shaft);
      const capital = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.28, d + 0.2), stone);
      capital.position.y = h - 0.14;
      group.add(capital);
    } else if (prop.kind === 'pew') {
      // Il banco: seduta, schienale, gambe e inginocchiatoio. La panca vuota e'
      // quello che rende una chiesa una chiesa piu' di qualunque vetrata.
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d * 0.7), materials.wood);
      seat.position.y = 0.45;
      group.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, 0.1), materials.wood);
      back.position.set(0, 0.7, -d / 2 + 0.1);
      group.add(back);
      [-1, 1].forEach((side) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.39, d * 0.6), materials.wood);
        leg.position.set(side * (w / 2 - 0.2), 0.195, 0);
        group.add(leg);
      });
      const kneeler = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.2), materials.wood);
      kneeler.position.set(0, 0.15, d / 2 - 0.14);
      group.add(kneeler);
    } else if (prop.kind === 'stainedGlass') {
      // La vetrata: pannello diviso in quattro per sei riquadri, ognuno di un
      // colore, con le nervature scure fra l'uno e l'altro.
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), materials.dark);
      group.add(frame);
      const panes = [0x8f3f6f, 0x2f5f9f, 0x2f8f6f, 0xbf8f2f, 0x7f3f8f, 0x3f6fbf];
      for (let row = 0; row < 6; row += 1) {
        for (let col = 0; col < 4; col += 1) {
          const pw = (w - 0.3) / 4;
          const ph = (h - 0.3) / 6;
          const pane = new THREE.Mesh(
            new THREE.PlaneGeometry(pw - 0.04, ph - 0.04),
            new THREE.MeshBasicMaterial({ color: panes[(row * 4 + col) % panes.length] }),
          );
          pane.position.set(-w / 2 + 0.15 + pw / 2 + col * pw, h / 2 - 0.15 - ph / 2 - row * ph, 0.04);
          group.add(pane);
        }
      }
    } else if (prop.kind === 'altar') {
      // L'altare: blocco, tovaglia, e due ceri. E' il punto in fondo alla
      // navata, e da lontano deve leggersi come un volume bianco.
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, d), new THREE.MeshLambertMaterial({ color: 0x6f6455 }));
      base.position.y = 0.5;
      group.add(base);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.1, d + 0.16), new THREE.MeshLambertMaterial({ color: 0xd9d2c4 }));
      slab.position.y = 1.05;
      group.add(slab);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.24, d + 0.04), new THREE.MeshLambertMaterial({ color: 0xe8e2d4 }));
      cloth.position.y = 0.9;
      group.add(cloth);
      [-0.3, 0.3].forEach((side) => {
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.34, 5), new THREE.MeshLambertMaterial({ color: 0xe8e2d4 }));
        stick.position.set(side * w, 1.27, 0);
        group.add(stick);
      });
    } else if (prop.kind === 'candle') {
      // Un cero su un piedistallo: la fiamma e' una sfera piccola, accesa.
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.14, 8), materials.metal);
      foot.position.y = 0.07;
      group.add(foot);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.92, 6), materials.metal);
      stem.position.y = 0.62;
      group.add(stem);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.09, 0.12, 8), materials.metal);
      cup.position.y = 1.14;
      group.add(cup);
      const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 6), new THREE.MeshLambertMaterial({ color: 0xe6dbc8 }));
      wax.position.y = 1.28;
      group.add(wax);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
      flame.position.y = 1.38;
      group.add(flame);
    } else if (prop.kind === 'slide') {
      // Lo scivolo: quattro montanti, la piattaforma, il tetto e la discesa a
      // scalini. Tutto sovradimensionato, e tutto dentro le palline.
      const tower = new THREE.MeshLambertMaterial({ color: 0xd05a7a });
      const deck = new THREE.MeshLambertMaterial({ color: 0xf0c85a });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, h * 0.8, 0.18), tower);
        post.position.set(sx * (w * 0.3), h * 0.4, sz * (d * 0.24) - d * 0.12);
        group.add(post);
      });
      const platform = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.16, d * 0.48), deck);
      platform.position.set(0, h * 0.46, -d * 0.14);
      group.add(platform);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.16, d * 0.54), tower);
      roof.position.set(0, h * 0.8, -d * 0.14);
      group.add(roof);
      // La discesa: quattordici scalini che scendono verso +z, ognuno un filo
      // piu' basso del precedente. Con una rampa sola si vedeva un piano
      // inclinato, non uno scivolo.
      const steps = 14;
      for (let i = 0; i < steps; i += 1) {
        const t = i / (steps - 1);
        const step = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.14, d * 0.033 + 0.04), deck);
        step.position.set(0, h * 0.46 - t * (h * 0.40), -d * 0.14 + d * 0.28 + t * d * 0.24);
        group.add(step);
      }
    } else if (prop.kind === 'climbingFrame') {
      // La struttura da arrampicata: quattro montanti, le traverse, il tetto a
      // punta. Dentro le palline ci si entra, non ci si passa davanti.
      const pipe = new THREE.MeshLambertMaterial({ color: 0x4f7fd0 });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, h * 0.86, 0.16), pipe);
        post.position.set(sx * (w / 2 - 0.1), h * 0.43, sz * (d / 2 - 0.1));
        group.add(post);
      });
      for (let i = 0; i < 3; i += 1) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.1, 0.12), pipe);
        bar.position.set(0, h * 0.3 + i * h * 0.22, -d / 2 + 0.1);
        group.add(bar);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.14, d * 0.9), new THREE.MeshLambertMaterial({ color: 0xf0c85a }));
      top.position.y = h * 0.86;
      group.add(top);
    } else if (prop.kind === 'softBlock') {
      // Il cubo morbido: due volumi, i colori dei parchi gioco.
      const big = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, d), new THREE.MeshLambertMaterial({ color: 0x6fd6a0 }));
      big.position.y = h * 0.36;
      group.add(big);
      const small = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, h * 0.28, d * 0.7), new THREE.MeshLambertMaterial({ color: 0xf0c85a }));
      small.position.y = h * 0.86;
      group.add(small);
    } else if (prop.kind === 'escalator') {
      // La scala mobile ferma: gradini, fiancate e corrimano. E' lunga quanto la
      // galleria, e da sola dice "centro commerciale chiuso" meglio di dieci
      // negozi con la saracinesca abbassata.
      const metal = new THREE.MeshLambertMaterial({ color: 0x7d848a });
      const treads = 16;
      for (let i = 0; i < treads; i += 1) {
        const t = i / (treads - 1);
        const step = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.16, d / treads + 0.06), metal);
        step.position.set(0, 0.1 + t * (h * 0.66), -d / 2 + (i + 0.5) * (d / treads));
        group.add(step);
      }
      [-1, 1].forEach((side) => {
        const flank = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, h * 0.5, d),
          new THREE.MeshLambertMaterial({ color: 0x5b6167 }),
        );
        flank.position.set(side * (w / 2 - 0.11), h * 0.25, 0);
        group.add(flank);
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.1, d * 0.94),
          new THREE.MeshLambertMaterial({ color: 0x1d2124 }),
        );
        rail.position.set(side * (w / 2 - 0.11), h * 0.52, 0);
        group.add(rail);
      });
    } else if (prop.kind === 'kiosk') {
      // Il chiosco in mezzo alla galleria: bancone, quattro montanti, tetto.
      const counter = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, d * 0.34), new THREE.MeshLambertMaterial({ color: 0x8d7f6a }));
      counter.position.set(0, 0.5, -d * 0.3);
      group.add(counter);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.14), materials.metal);
        post.position.set(sx * (w / 2 - 0.1), h / 2, sz * (d / 2 - 0.1));
        group.add(post);
      });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), new THREE.MeshLambertMaterial({ color: 0xc9c1ae }));
      roof.position.y = h - 0.09;
      group.add(roof);
    } else if (prop.kind === 'rakedBed') {
      // La sabbia rastrellata: una lastra bassa e le righe. Le righe sono
      // geometria, non texture, cosi' da vicino si vedono ancora.
      const sand = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: 0xbfae8f }));
      sand.position.y = h / 2;
      group.add(sand);
      const grooves = Math.floor(w / 0.34);
      for (let i = 0; i < grooves; i += 1) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, d * 0.92), new THREE.MeshLambertMaterial({ color: 0x8f8270 }));
        line.position.set(-w / 2 + 0.2 + i * 0.34, h + 0.01, 0);
        group.add(line);
      }
    } else if (prop.kind === 'stone') {
      // La pietra nel giardino zen: tre volumi sfalsati, il primo piu' basso.
      const rock = new THREE.MeshLambertMaterial({ color: 0x6b6b66 });
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.42, d), rock);
      lower.position.y = h * 0.21;
      group.add(lower);
      const middle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.38, d * 0.76), rock);
      middle.position.y = h * 0.58;
      group.add(middle);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, h * 0.22, d * 0.46), rock);
      upper.position.y = h * 0.88;
      group.add(upper);
    } else if (prop.kind === 'lantern') {
      // La lanterna di pietra: piede, fusto, la luce dentro la cassa, il tetto.
      const stone = new THREE.MeshLambertMaterial({ color: 0x77756c });
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.24, 8), stone);
      foot.position.y = 0.12;
      group.add(foot);
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.24, h * 0.52, 0.24), stone);
      stem.position.y = 0.24 + (h * 0.52) / 2;
      group.add(stem);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), new THREE.MeshLambertMaterial({ color: 0xf0e0b0 }));
      body.position.y = 1.37;
      group.add(body);
      const roofStone = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.2, 0.78), stone);
      roofStone.position.y = 1.68;
      group.add(roofStone);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), stone);
      cap.position.y = 1.83;
      group.add(cap);
    }

    scene.add(group);
    return group;
  }

  PROPS.forEach(buildProp);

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
