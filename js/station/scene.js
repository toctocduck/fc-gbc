// three.js con vocazione 32 bit: risoluzione interna 320x240, nessun
// antialiasing, nebbia densa, texture piccole con filtro nearest, geometria a
// scatole. Il negozio e' costruito cosi': muri, espositori pieni di copertine,
// mensole, insegne al neon, vetrine sulla strada bagnata.
import * as THREE from 'three';
import { RES, CELL, GRID, WALL_H, FOG_DENSITY, COLORS, SHOP } from './config.js';
import {
  WALL_CELLS, TERMINALS, WINDOWS, LIGHTS, ROOMS,
  CRATES, SHELVES, SIGNS, RUGS, STRIPS,
} from './world.js';
import { eyePosition } from './sim.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function makeTexture(w, h, painter) {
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
export function wallTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = hex(COLORS.wall);
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);
    ctx.fillStyle = 'rgba(255,79,163,0.06)';
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillStyle = 'rgba(83,232,255,0.05)';
    ctx.fillRect(0, 0, w, 6);
    noise(ctx, w, h, 200, 0.4);
  });
}

export function floorTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = hex(COLORS.floor);
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        const shade = Math.random() < 0.5 ? 0.04 : 0.09;
        ctx.fillStyle = `rgba(255,255,255,${shade})`;
        ctx.fillRect(x, y, 16, 16);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    for (let i = 0; i <= w; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i + 0.5, 0);
      ctx.lineTo(i + 0.5, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i + 0.5);
      ctx.lineTo(w, i + 0.5);
      ctx.stroke();
    }
    // Riflesso dei neon sul pavimento lucido.
    ctx.fillStyle = 'rgba(255,79,163,0.07)';
    ctx.fillRect(8, 0, 3, h);
    ctx.fillStyle = 'rgba(83,232,255,0.06)';
    ctx.fillRect(40, 0, 2, h);
    noise(ctx, w, h, 240, 0.45);
  });
}

// Vetrina sulla strada: pioggia, insegne fuori fuoco, notte.
export function streetTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, hex(COLORS.street));
    gradient.addColorStop(1, '#1a1030');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    // Insegne lontane: rettangoli sfocati.
    for (let i = 0; i < 10; i += 1) {
      const color = Math.random() < 0.5 ? '255,79,163' : (Math.random() < 0.6 ? '83,232,255' : '255,194,122');
      ctx.fillStyle = `rgba(${color},${0.08 + Math.random() * 0.16})`;
      ctx.fillRect(Math.floor(Math.random() * w), Math.floor(Math.random() * (h * 0.6)), 1 + Math.floor(Math.random() * 4), 8 + Math.floor(Math.random() * 20));
    }

    // Pioggia: righe corte, quasi verticali.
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
    // Le due estremita' del tubo.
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

export function createScene(canvas, content = { bySlot: [] }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(RES.w, RES.h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(new THREE.Color(COLORS.fog), 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(COLORS.fog, FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(70, RES.w / RES.h, 0.06, 55);
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.AmbientLight(0x5a4468, 0.5));

  const slotColors = [COLORS.neon, COLORS.neonAlt, COLORS.lamp, 0x9a6bff];

  // Muri: una sola geometria instanziata, le celle che toccano un locale.
  const wallGeometry = new THREE.BoxGeometry(CELL, WALL_H, CELL);
  const wallMaterial = new THREE.MeshLambertMaterial({ map: wallTexture() });
  const walls = new THREE.InstancedMesh(wallGeometry, wallMaterial, WALL_CELLS.length);
  const matrix = new THREE.Matrix4();
  WALL_CELLS.forEach((cell, index) => {
    matrix.makeTranslation((cell.x + 0.5) * CELL, WALL_H / 2, (cell.y + 0.5) * CELL);
    walls.setMatrixAt(index, matrix);
  });
  walls.instanceMatrix.needsUpdate = true;
  scene.add(walls);

  const floorMap = floorTexture();
  floorMap.wrapS = THREE.RepeatWrapping;
  floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(GRID * 1.5, GRID * 1.5);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID * CELL, GRID * CELL),
    new THREE.MeshLambertMaterial({ map: floorMap }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((GRID * CELL) / 2, 0, (GRID * CELL) / 2);
  scene.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(GRID * CELL, GRID * CELL),
    new THREE.MeshLambertMaterial({ color: COLORS.ceiling }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set((GRID * CELL) / 2, WALL_H, (GRID * CELL) / 2);
  scene.add(ceiling);

  // Plafoniere: solo pannelli emissivi, la luce vera sono i PointLight.
  STRIPS.forEach((strip) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(strip.width, strip.depth),
      new THREE.MeshBasicMaterial({ color: strip.color }),
    );
    panel.rotation.x = Math.PI / 2;
    panel.position.set(strip.x, WALL_H - 0.03, strip.z);
    scene.add(panel);
  });

  // Tappeto del banco: una decalcomania che si cammina sopra.
  const rugMap = rugTexture();
  RUGS.forEach((rug) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(rug.width, rug.depth),
      new THREE.MeshLambertMaterial({ map: rugMap, transparent: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(rug.x, 0.014, rug.z);
    scene.add(mesh);
  });

  // ------------------------------------------------------- espositori e copertine
  const crateMaterial = new THREE.MeshLambertMaterial({ color: 0x241c31 });
  CRATES.forEach((crate) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(crate.length, crate.height, crate.depth),
      crateMaterial,
    );
    box.position.set(crate.x, crate.height / 2, crate.z);
    box.rotation.y = crate.yaw;
    scene.add(box);

    // Bordo luminoso sul davanti: da lontano si capisce dove sono i dischi.
    const trim = new THREE.Mesh(
      new THREE.PlaneGeometry(crate.length, 0.03),
      new THREE.MeshBasicMaterial({ color: slotColors[crate.slot] || COLORS.neonAlt }),
    );
    trim.position.set(crate.x + Math.sin(crate.yaw) * (crate.depth / 2 + 0.005), crate.height - 0.06, crate.z + Math.cos(crate.yaw) * (crate.depth / 2 + 0.005));
    trim.rotation.y = crate.yaw;
    scene.add(trim);
  });

  SHELVES.forEach((shelf) => {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(shelf.length, 0.05, shelf.depth),
      new THREE.MeshLambertMaterial({ color: 0x2a2138 }),
    );
    board.position.set(shelf.x, shelf.y, shelf.z);
    board.rotation.y = shelf.yaw;
    scene.add(board);

    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(shelf.length, 0.02),
      new THREE.MeshBasicMaterial({ color: COLORS.neonAlt }),
    );
    glow.position.set(
      shelf.x + Math.sin(shelf.yaw) * (shelf.depth / 2 + 0.006),
      shelf.y - 0.035,
      shelf.z + Math.cos(shelf.yaw) * (shelf.depth / 2 + 0.006),
    );
    glow.rotation.y = shelf.yaw;
    scene.add(glow);
  });

  // Tutti i dorsi dei dischi in una sola mesh instanziata: centinaia di scatole
  // costano un draw call, che su una scheda qualsiasi del 1995 era gia' troppo.
  const spines = [];
  CRATES.forEach((crate) => {
    const count = Math.max(8, Math.floor(crate.length / 0.082));
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const along = (t - 0.5) * (crate.length - 0.1);
      spines.push({
        x: crate.x + Math.cos(crate.yaw) * along,
        z: crate.z - Math.sin(crate.yaw) * along,
        y: crate.height + 0.15,
        yaw: crate.yaw,
        width: 0.062,
        height: 0.28 + Math.random() * 0.05,
        depth: 0.02,
        color: slotColors[crate.slot] || COLORS.neonAlt,
        dim: 0.35 + Math.random() * 0.45,
      });
    }
  });
  SHELVES.forEach((shelf) => {
    const count = Math.max(10, Math.floor(shelf.length / 0.075));
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const along = (t - 0.5) * (shelf.length - 0.08);
      spines.push({
        x: shelf.x + Math.cos(shelf.yaw) * along,
        z: shelf.z - Math.sin(shelf.yaw) * along,
        y: shelf.y + 0.17,
        yaw: shelf.yaw,
        width: 0.055,
        height: 0.3,
        depth: 0.02,
        color: slotColors[(i + Math.floor(shelf.x)) % slotColors.length],
        dim: 0.3 + Math.random() * 0.5,
      });
    }
  });

  const spineGeometry = new THREE.BoxGeometry(1, 1, 1);
  const spineMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const spineMesh = new THREE.InstancedMesh(spineGeometry, spineMaterial, spines.length);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  spines.forEach((spine, index) => {
    dummy.position.set(spine.x, spine.y, spine.z);
    dummy.rotation.set(0, spine.yaw, 0);
    dummy.scale.set(spine.width, spine.height, spine.depth);
    dummy.updateMatrix();
    spineMesh.setMatrixAt(index, dummy.matrix);
    tint.setHex(spine.color).multiplyScalar(spine.dim);
    spineMesh.setColorAt(index, tint);
  });
  spineMesh.instanceMatrix.needsUpdate = true;
  if (spineMesh.instanceColor) spineMesh.instanceColor.needsUpdate = true;
  scene.add(spineMesh);

  // ------------------------------------------------------------ insegne al neon
  const signMeshes = SIGNS.map((sign, index) => {
    const texture = neonTexture(sign.text, sign.color);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(sign.width, sign.height),
      new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 1,
      }),
    );
    mesh.position.set(sign.x, sign.y, sign.z);
    mesh.rotation.y = sign.yaw;
    mesh.userData.phase = index * 2.1;
    scene.add(mesh);
    return mesh;
  });

  // ------------------------------------------------------------ terminali d'ascolto
  const turntables = [];
  const consoles = TERMINALS.map((terminal) => {
    const release = terminal.kind === 'release' ? content.bySlot[terminal.slot] : null;
    const accent = terminal.kind === 'release' ? slotColors[terminal.slot] : COLORS.lamp;
    const title = terminal.kind === 'release' ? (release?.title || 'VUOTO') : terminal.label;
    const sub = terminal.kind === 'release'
      ? (release ? `${release.tracks.length} brani` : 'nessuna release')
      : (terminal.kind === 'radio' ? 'premi per ascoltare' : 'autori e licenze');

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

  // ------------------------------------------------- vetrine sulla strada bagnata
  const rainMaps = [];
  WINDOWS.forEach((window) => {
    const map = streetTexture();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    rainMaps.push(map);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(window.width, window.height),
      new THREE.MeshBasicMaterial({ map }),
    );
    glass.position.set(window.x + window.n.x * 0.03, window.y, window.z + window.n.z * 0.03);
    glass.rotation.y = Math.atan2(window.n.x, window.n.z);
    scene.add(glass);

    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(window.width + 0.16, window.height + 0.16, 0.06),
      new THREE.MeshLambertMaterial({ color: 0x191226 }),
    );
    rim.position.set(window.x + window.n.x * 0.01, window.y, window.z + window.n.z * 0.01);
    rim.rotation.y = Math.atan2(window.n.x, window.n.z);
    scene.add(rim);
  });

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
        const dip = index === 1 ? Math.max(0, Math.sin(elapsed * 7.3 + phase) - 0.94) * 8 : 0;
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
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach((material) => {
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
      crates: CRATES.length,
      shelves: SHELVES.length,
      signs: SIGNS.length,
      spines: spines.length,
      consoles: consoles.length,
      lights: lights.length,
    }),
  };
}
