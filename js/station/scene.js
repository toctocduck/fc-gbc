// three.js con vocazione 32 bit: risoluzione interna 320x240, nessun
// antialiasing, nebbia densa, texture piccole con filtro nearest, geometria a
// scatole.
//
// La scena non conosce la pianta: la legge da world.js. Qui si traducono stanze,
// arredi, terminali e luci in mesh. Il negozio e' la prima stanza, le altre sono
// gli ambienti liminali che si aprono dietro, ognuno con il suo pavimento, il suo
// soffitto, il suo colore e i suoi arredi.
import { RES, CELL, GRID, WALL_H, FOG_DENSITY, COLORS, SHOP } from './config.js';
import {
  WALL_CELLS, TERMINALS, LIGHTS, ROOMS, PROPS, isOpenCell, roomAt,
} from './world.js';
import { eyePosition } from './sim.js';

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

// Il monitor del terminale: poche righe leggibili, il resto lo dice il pannello DOM.
export function screenTexture(title, sub, accent = COLORS.screen) {
  return makeTexture(192, 128, (ctx, w, h) => {
    ctx.fillStyle = '#07101a';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = 'rgba(83,232,255,0.07)';
      ctx.fillRect(0, y, w, 1);
    }
    ctx.fillStyle = hex(accent);
    ctx.font = 'bold 15px monospace';
    wrapText(ctx, title, w - 24).forEach((line, index) => {
      ctx.fillText(line, 12, 26 + index * 18);
    });
    ctx.fillStyle = 'rgba(159,240,255,0.7)';
    ctx.font = '11px monospace';
    ctx.fillText(String(sub || '').toUpperCase(), 12, h - 26);
    ctx.fillStyle = hex(accent);
    ctx.fillRect(12, h - 16, 8, 2);
    ctx.fillRect(24, h - 16, 4, 2);
  });
}

// Copertina esposta: e' una copertina in negozio, letta di sfuggita sulle mensole.
export function sleeveTexture(release, accent = COLORS.neon, label = 'DN') {
  return makeTexture(160, 160, (ctx, w, h) => {
    ctx.fillStyle = hex(accent);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0a0812';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = hex(accent);
    ctx.fillRect(8, 8, w - 16, 6);

    ctx.font = 'bold 9px monospace';
    ctx.fillText(`${label} / 33 GIRI`, 16, 26);

    ctx.fillStyle = '#f6f0ff';
    ctx.font = 'bold 16px monospace';
    wrapText(ctx, release?.title || 'VUOTO', w - 32).forEach((line, index) => {
      ctx.fillText(line, 16, 50 + index * 19);
    });

    ctx.fillStyle = 'rgba(246,240,255,0.55)';
    ctx.font = '10px monospace';
    const meta = release && release.tracks && release.tracks.length
      ? `${release.year || '----'} / ${release.tracks.length} BRANI`
      : 'BANCO / SERVIZIO';
    ctx.fillText(meta, 16, h - 28);

    // Un disco che esce dalla copertina, in alto a destra.
    ctx.beginPath();
    ctx.arc(w - 34, 40, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,8,18,0.9)';
    ctx.fill();
    ctx.strokeStyle = hex(accent);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 34, 40, 5, 0, Math.PI * 2);
    ctx.fillStyle = hex(accent);
    ctx.fill();

    for (let i = 0; i < 26; i += 1) {
      ctx.fillStyle = i % 4 === 0 ? hex(accent) : 'rgba(246,240,255,0.3)';
      ctx.fillRect(16 + i * 4, h - 18, i % 2 ? 2 : 1, 6);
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

export function rugTexture() {
  return makeTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#150f20';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,79,163,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = 'rgba(83,232,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = 'rgba(246,240,255,0.5)';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(SHOP.name, w / 2, h / 2 - 2);
    ctx.font = '8px monospace';
    ctx.fillStyle = 'rgba(246,240,255,0.3)';
    ctx.fillText(SHOP.tagline.toUpperCase(), w / 2, h / 2 + 12);
    noise(ctx, w, h, 120, 0.5);
  });
}

export function createScene(canvas, options = {}) {
  const { bySlot = [], three = null } = options;
  if (three) installThree(three);
  ensureThree();
  const content = { bySlot };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(RES.w, RES.h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(new THREE.Color(COLORS.fog), 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(COLORS.fog, FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(70, RES.w / RES.h, 0.06, 110);
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.AmbientLight(0x5a4468, 0.55));

  const slotColors = [COLORS.neon, COLORS.neonAlt, COLORS.lamp, 0x9a6bff];

  // Fondo sotto tutto: se un buco nella pianta si vede, si vede nero, non bianco.
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID * CELL, GRID * CELL),
    new THREE.MeshBasicMaterial({ color: COLORS.fog }),
  );
  base.rotation.x = -Math.PI / 2;
  base.position.set((GRID * CELL) / 2, -0.04, (GRID * CELL) / 2);
  scene.add(base);

  // ------------------------------------------------------- pavimenti e soffitti
  // Una stanza, un pavimento: il pattern viene dalla famiglia, il colore pure.
  const rainMaps = [];
  ROOMS.forEach((room) => {
    const width = room.rect.x1 - room.rect.x0;
    const depth = room.rect.z1 - room.rect.z0;
    const floorMap = patternTexture(room.theme.pattern, room.theme.floor);
    floorMap.wrapS = THREE.RepeatWrapping;
    floorMap.wrapT = THREE.RepeatWrapping;
    floorMap.repeat.set(Math.max(1, width / 3.2), Math.max(1, depth / 3.2));
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshLambertMaterial({ map: floorMap }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(room.center.x, 0.004, room.center.z);
    scene.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshLambertMaterial({ color: room.theme.ceil }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(room.center.x, room.height, room.center.z);
    scene.add(ceiling);
  });

  // Le porte sono celle aperte senza stanza: pavimento e soffitto neutri.
  const thresholdMap = patternTexture('concrete', 0x8a8a8a);
  thresholdMap.wrapS = THREE.RepeatWrapping;
  thresholdMap.wrapT = THREE.RepeatWrapping;
  thresholdMap.repeat.set(1, 1);
  const thresholdMaterial = new THREE.MeshLambertMaterial({ map: thresholdMap });
  const thresholdCeil = new THREE.MeshLambertMaterial({ color: COLORS.ceiling });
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
      // L'architrave della porta sta all'altezza del soffitto piu' basso dei due
      // locali: altrimenti sopra la testa si vedrebbe il vuoto nero.
      const around = [
        roomAt(cx - CELL, cz), roomAt(cx + CELL, cz),
        roomAt(cx, cz - CELL), roomAt(cx, cz + CELL),
      ].filter(Boolean);
      const sill = around.length ? Math.min(...around.map((room) => room.height)) : WALL_H - 0.4;
      const ceil = new THREE.Mesh(doorFloor, thresholdCeil);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cx, sill - 0.03, cz);
      scene.add(ceil);
    }
  }

  // Muri: una sola geometria instanziata, colore per cella preso dalla prima
  // stanza che la parete chiude. Una parete condivisa da due stanze tiene uno dei
  // due colori: e' il prezzo di un solo draw call invece di trecento.
  const wallGeometry = new THREE.BoxGeometry(CELL, WALL_H, CELL);
  const wallMaterial = new THREE.MeshLambertMaterial({ map: wallTexture() });
  const walls = new THREE.InstancedMesh(wallGeometry, wallMaterial, WALL_CELLS.length);
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  WALL_CELLS.forEach((cell, index) => {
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
    const { width: w, depth: d, height: h } = prop;
    const accent = prop.color;

    if (prop.kind === 'records') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials.wood);
      box.position.y = h / 2;
      group.add(box);
      const trim = new THREE.Mesh(
        new THREE.PlaneGeometry(w, 0.03),
        new THREE.MeshBasicMaterial({ color: accent }),
      );
      trim.position.set(0, h - 0.05, d / 2 + 0.006);
      group.add(trim);
      addSpineRow(prop.x, prop.z, prop.yaw, w, h + 0.15, accent);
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
    } else if (prop.kind === 'pool') {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(w, d), materials.water);
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.05;
      group.add(water);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.12, d + 0.5), new THREE.MeshLambertMaterial({ color: 0xd9eef3 }));
      rim.position.y = 0.02;
      group.add(rim);
      const waterTop = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.12 }),
      );
      waterTop.rotation.x = -Math.PI / 2;
      waterTop.position.y = 0.07;
      group.add(waterTop);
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
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(w * 0.55, 6, 5), materials.green);
      leaves.position.y = h * 0.75;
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
      for (let i = 0; i < 3; i += 1) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(w / 3 - 0.08, 0.1, d * 0.7), materials.metal);
        seat.position.set(-w / 3 + i * (w / 3), h * 0.55, 0);
        group.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(w / 3 - 0.08, h * 0.6, 0.08), materials.metal);
        back.position.set(-w / 3 + i * (w / 3), h * 0.85, -d * 0.3);
        back.rotation.x = -0.12;
        group.add(back);
      }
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
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 6), materials.dark);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx * (w / 2 - 0.06), 0.06, sz * (d / 2 - 0.06));
        group.add(wheel);
      });
    }

    scene.add(group);
    return group;
  }

  PROPS.forEach(buildProp);

  // Tutti i dorsi dei dischi in una sola mesh instanziata: centinaia di scatole
  // costano un draw call, che su una scheda qualsiasi del 1995 era gia' troppo.
  const spineGeometry = new THREE.BoxGeometry(1, 1, 1);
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

  // ------------------------------------------------------------ terminali d'ascolto
  const turntables = [];
  const consoles = TERMINALS.map((terminal) => {
    const release = terminal.kind === 'release' ? content.bySlot[terminal.slot] : null;
    const accent = terminal.kind === 'release'
      ? slotColors[terminal.slot % slotColors.length]
      : (terminal.kind === 'sealed' ? COLORS.neon : COLORS.lamp);
    const title = terminal.kind === 'release' ? (release?.title || 'VUOTO') : terminal.label;
    const sub = terminal.kind === 'release'
      ? (release ? `${release.tracks.length} brani` : 'nessuna release')
      : (terminal.kind === 'radio'
        ? 'premi per ascoltare'
        : (terminal.kind === 'sealed' ? 'porta chiusa' : 'autori e licenze'));

    const group = new THREE.Group();
    group.position.set(terminal.x + terminal.n.x * 0.16, 0, terminal.z + terminal.n.z * 0.16);
    group.rotation.y = Math.atan2(terminal.n.x, terminal.n.z);

    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.92, 0.32),
      new THREE.MeshLambertMaterial({ color: COLORS.metal }),
    );
    pedestal.position.y = 0.46;
    group.add(pedestal);

    const trim = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.03),
      new THREE.MeshBasicMaterial({ color: accent }),
    );
    trim.position.set(0, 0.9, 0.162);
    group.add(trim);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.52),
      new THREE.MeshBasicMaterial({ map: screenTexture(title, sub, accent) }),
    );
    screen.position.set(0, 1.16, 0.04);
    screen.rotation.x = -0.12;
    group.add(screen);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.62, 0.1),
      new THREE.MeshLambertMaterial({ color: 0x1b1526 }),
    );
    frame.position.set(0, 1.16, -0.02);
    frame.rotation.x = -0.12;
    group.add(frame);

    if (terminal.kind === 'radio') {
      // Piatto del giradischi sul banco: gira, e si vede che gira.
      const platter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12),
        new THREE.MeshLambertMaterial({ color: 0x0d0a14 }),
      );
      platter.position.set(0.3, 0.94, 0.12);
      group.add(platter);
      const label = new THREE.Mesh(
        new THREE.CircleGeometry(0.055, 10),
        new THREE.MeshBasicMaterial({ color: COLORS.neon }),
      );
      label.rotation.x = -Math.PI / 2;
      label.position.set(0.3, 0.957, 0.12);
      group.add(label);
      turntables.push(platter);
    }

    scene.add(group);

    // Copertina sopra il monitor, sulla parete: e' la release, in grande.
    const sleeve = new THREE.Mesh(
      new THREE.PlaneGeometry(1.26, 1.26),
      new THREE.MeshLambertMaterial({
        map: sleeveTexture(release || { title: terminal.label, year: null, tracks: [] }, accent, terminal.kind === 'release' ? 'DN' : 'SHOP'),
        emissive: 0x120c1c,
      }),
    );
    sleeve.position.set(terminal.x + terminal.n.x * 0.03, 2.0, terminal.z + terminal.n.z * 0.03);
    sleeve.rotation.y = Math.atan2(terminal.n.x, terminal.n.z);
    scene.add(sleeve);

    return { terminal, group, screen };
  });

  // ------------------------------------------------------------------- luci
  const lights = LIGHTS.map((item, index) => {
    const light = new THREE.PointLight(item.color, item.intensity, item.distance, 1.8);
    light.position.set(item.x, item.y, item.z);
    light.userData.phase = index * 1.7;
    light.userData.base = item.intensity;
    scene.add(light);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 6, 4),
      new THREE.MeshBasicMaterial({ color: item.color }),
    );
    bulb.position.copy(light.position);
    scene.add(bulb);
    return light;
  });

  // Polvere sospesa: nelle luci si vede, altrove no.
  const dustCount = 220;
  const dustGeometry = new THREE.BufferGeometry();
  const positions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    positions[i * 3] = Math.random() * GRID * CELL;
    positions[i * 3 + 1] = Math.random() * WALL_H;
    positions[i * 3 + 2] = Math.random() * GRID * CELL;
  }
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({ color: 0xffd6ee, size: 0.03, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  scene.add(dust);

  let elapsed = 0;

  return {
    render(viewer, dtMs = 16) {
      const dt = Math.min(dtMs, 90) / 1000;
      elapsed += dt;
      const eye = eyePosition(viewer);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.set(viewer.pitch, viewer.yaw, 0);

      // Correndo il campo visivo si allarga di poco: e' l'unico segnale di velocita'
      // che non costa geometria, e a 320x240 si vede subito.
      const targetFov = 70 + Math.min(1, (viewer.speed || 0) / 3.2) * 4;
      if (Math.abs(camera.fov - targetFov) > 0.01) {
        camera.fov += (targetFov - camera.fov) * 0.12;
        camera.updateProjectionMatrix();
      }

      lights.forEach((light) => {
        const flicker = 0.92 + 0.08 * Math.sin(elapsed * 2.1 + light.userData.phase) + 0.02 * Math.sin(elapsed * 13.3);
        light.intensity = light.userData.base * flicker;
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

      turntables.forEach((platter) => {
        platter.rotation.y = elapsed * 1.7;
      });

      dust.rotation.y = elapsed * 0.015;
      dust.position.y = Math.sin(elapsed * 0.27) * 0.12;

      renderer.render(scene, camera);
    },
    // La scala la fa il CSS: il framebuffer resta 320x240.
    resize() {
      renderer.setSize(RES.w, RES.h, false);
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
    info: () => ({
      rooms: ROOMS.length,
      walls: WALL_CELLS.length,
      props: PROPS.length,
      spines: spines.length,
      consoles: consoles.length,
      lights: lights.length,
    }),
  };
}
