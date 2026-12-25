// three.js con vocazione 32 bit: risoluzione interna 320x240, nessun
// antialiasing, nebbia densa, texture 64x64 con filtro nearest, geometria a
// scatole. Non e' un compromesso tecnico, e' la direzione estetica: quello che
// su PS1 era un limite qui e' una scelta.
import * as THREE from 'three';
import { RES, CELL, GRID, WALL_H, FOG_DENSITY, COLORS } from './config.js';
import { WALL_CELLS, TERMINALS, WINDOWS, LIGHTS, ROOMS } from './world.js';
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

const noise = (ctx, w, h, amount, alpha) => {
  for (let i = 0; i < amount; i += 1) {
    const x = Math.floor(Math.random() * w);
    const y = Math.floor(Math.random() * h);
    const size = Math.random() < 0.8 ? 1 : 2;
    ctx.fillStyle = `rgba(0,0,0,${alpha * Math.random()})`;
    ctx.fillRect(x, y, size, size);
  }
};

export function wallTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#6b746f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5b635f';
    ctx.fillRect(0, h - 6, w, 6);
    ctx.fillStyle = '#7b847e';
    ctx.fillRect(0, 0, w, 2);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = '#4e5651';
      ctx.fillRect(x, 0, 1, h);
    }
    ctx.fillStyle = '#3f4642';
    ctx.fillRect(3, 12, 2, 2);
    ctx.fillRect(w - 6, 12, 2, 2);
    noise(ctx, w, h, 220, 0.35);
  });
}

export function floorTexture() {
  return makeTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#4a5350';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3f4744';
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        if (((x / 32) + (y / 32)) % 2 === 0) ctx.fillRect(x, y, 32, 32);
      }
    }
    ctx.strokeStyle = '#333a38';
    ctx.lineWidth = 1;
    for (let i = 0; i <= w; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i + 0.5, 0);
      ctx.lineTo(i + 0.5, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i + 0.5);
      ctx.lineTo(w, i + 0.5);
      ctx.stroke();
    }
    noise(ctx, w, h, 260, 0.4);
  });
}

export function waterTexture() {
  return makeTexture(32, 32, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#0a2a33');
    gradient.addColorStop(1, '#04121a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i += 1) {
      ctx.fillStyle = `rgba(120,220,200,${Math.random() * 0.35})`;
      ctx.fillRect(Math.floor(Math.random() * w), Math.floor(Math.random() * h), 1, 1);
    }
  });
}

// Il monitor del terminale: poche righe leggibili, il resto lo dice il pannello DOM.
export function screenTexture(title, sub) {
  return makeTexture(192, 128, (ctx, w, h) => {
    ctx.fillStyle = '#04140f';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = 'rgba(30,120,90,0.16)';
      ctx.fillRect(0, y, w, 1);
    }
    ctx.fillStyle = '#8ff0c0';
    ctx.font = 'bold 15px monospace';
    const words = String(title || '').split(' ');
    let line = '';
    let y = 26;
    words.forEach((word) => {
      const attempt = line ? `${line} ${word}` : word;
      if (ctx.measureText(attempt).width > w - 24) {
        ctx.fillText(line, 12, y);
        line = word;
        y += 18;
      } else {
        line = attempt;
      }
    });
    if (line) ctx.fillText(line, 12, y);
    ctx.fillStyle = '#4fbf96';
    ctx.font = '11px monospace';
    ctx.fillText(String(sub || '').toUpperCase(), 12, h - 26);
    ctx.fillStyle = '#8ff0c0';
    ctx.fillRect(12, h - 16, 6 + ((Date.now() / 400) % 8), 2);
  });
}

// Poster di parete: titolo, anno, numero di brani. Tipografia, non immagine.
export function posterTexture(release) {
  return makeTexture(192, 144, (ctx, w, h) => {
    ctx.fillStyle = '#12181a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8e2c8';
    ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#12181a';
    ctx.fillRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#8ff0c0';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('FC / STAZIONE', 16, 28);

    ctx.fillStyle = '#f2ecd4';
    ctx.font = 'bold 17px monospace';
    const words = String(release?.title || 'VUOTO').split(' ');
    let line = '';
    let y = 54;
    words.forEach((word) => {
      const attempt = line ? `${line} ${word}` : word;
      if (ctx.measureText(attempt).width > w - 32) {
        ctx.fillText(line, 16, y);
        line = word;
        y += 20;
      } else {
        line = attempt;
      }
    });
    if (line) ctx.fillText(line, 16, y);

    ctx.fillStyle = '#c8c2aa';
    ctx.font = '11px monospace';
    const meta = release && release.tracks && release.tracks.length
      ? `${release.year || '----'} / ${release.tracks.length} BRANI`
      : 'TERMINALE DI SERVIZIO';
    ctx.fillText(meta, 16, h - 24);
    for (let i = 0; i < 20; i += 1) {
      ctx.fillStyle = i % 3 === 0 ? '#8ff0c0' : '#3a4a46';
      ctx.fillRect(16 + i * 4, h - 16, i % 2 ? 2 : 1, 6);
    }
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

  const camera = new THREE.PerspectiveCamera(68, RES.w / RES.h, 0.08, 60);
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.AmbientLight(0x5c7a7a, 0.55));

  // Muri: una sola geometria instanziata, 60 celle.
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
  floorMap.repeat.set(GRID, GRID);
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

  // Terminali: piedistallo, monitor inclinato, luce di lettura.
  const consoles = TERMINALS.map((terminal) => {
    const release = terminal.kind === 'release' ? content.bySlot[terminal.slot] : null;
    const title = terminal.kind === 'release' ? (release?.title || 'VUOTO') : terminal.label;
    const sub = terminal.kind === 'release'
      ? (release ? `${release.tracks.length} brani` : 'nessuna release')
      : (terminal.kind === 'radio' ? 'premi per ascoltare' : 'autori e licenze');

    const group = new THREE.Group();
    group.position.set(terminal.x + terminal.n.x * 0.16, 0, terminal.z + terminal.n.z * 0.16);
    group.rotation.y = Math.atan2(terminal.n.x, terminal.n.z);

    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.0, 0.32),
      new THREE.MeshLambertMaterial({ color: COLORS.metal }),
    );
    pedestal.position.y = 0.5;
    group.add(pedestal);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.78, 0.52),
      new THREE.MeshBasicMaterial({ map: screenTexture(title, sub) }),
    );
    screen.position.set(0, 1.22, 0.02);
    screen.rotation.x = -0.12;
    group.add(screen);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.62, 0.1),
      new THREE.MeshLambertMaterial({ color: 0x222c2a }),
    );
    frame.position.set(0, 1.22, -0.04);
    frame.rotation.x = -0.12;
    group.add(frame);

    scene.add(group);

    // Poster sopra il monitor, sulla parete.
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(1.28, 0.96),
      new THREE.MeshLambertMaterial({
        map: posterTexture(release || { title: terminal.label, year: null, tracks: [] }),
        emissive: 0x0b1210,
      }),
    );
    poster.position.set(terminal.x + terminal.n.x * 0.03, 2.0, terminal.z + terminal.n.z * 0.03);
    poster.rotation.y = Math.atan2(terminal.n.x, terminal.n.z);
    scene.add(poster);

    return { terminal, group, screen };
  });

  // Finestre sull'acqua: materiale non illuminato, cosi' restano leggibili nel buio.
  WINDOWS.forEach((window) => {
    const map = waterTexture();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(window.width, window.height),
      new THREE.MeshBasicMaterial({ map }),
    );
    glass.position.set(window.x + window.n.x * 0.03, window.y, window.z + window.n.z * 0.03);
    glass.rotation.y = Math.atan2(window.n.x, window.n.z);
    scene.add(glass);

    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(window.width + 0.16, window.height + 0.16, 0.06),
      new THREE.MeshLambertMaterial({ color: 0x1d2624 }),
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
      new THREE.SphereGeometry(0.12, 6, 4),
      new THREE.MeshBasicMaterial({ color: item.color }),
    );
    bulb.position.copy(light.position);
    scene.add(bulb);
    return light;
  });

  // Polvere sospesa: pochi punti, sempre in movimento lento.
  const dustCount = 260;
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
    new THREE.PointsMaterial({ color: 0xbfe6d8, size: 0.035, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  scene.add(dust);

  let elapsed = 0;

  return {
    render(viewer, dtMs = 16) {
      elapsed += dtMs / 1000;
      const eye = eyePosition(viewer);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.set(viewer.pitch, viewer.yaw, 0);

      lights.forEach((light) => {
        const flicker = 0.9 + 0.1 * Math.sin(elapsed * 2.3 + light.userData.phase) + 0.03 * Math.sin(elapsed * 11.7);
        light.intensity = light.userData.base * flicker;
      });
      dust.rotation.y = elapsed * 0.02;
      dust.position.y = Math.sin(elapsed * 0.3) * 0.15;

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
    info: () => ({ rooms: ROOMS.length, walls: WALL_CELLS.length, consoles: consoles.length, lights: lights.length }),
  };
}
