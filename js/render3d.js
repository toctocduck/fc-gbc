// Renderer three.js. Il mondo resta 2D: camera ortografica in pixel e quad
// texturizzati, un piano per tile. Cosi' three.js fa il lavoro che serve
// (texture, scala, shader, future trasformazioni) senza imporre una prospettiva
// che qui non si usa. Il passo successivo, se mai servisse, e' una camera
// prospettica o un piano inclinato: la logica di gioco non cambia.
import * as THREE from 'three';
import { W, H, PAL, CAMERA, TILE } from './config.js';
import { TILE_ART, TILE_KEYS, TILE_INDEX } from './tiles.js';
import { SPRITE_CELLS, spriteRows } from './sprites.js';
import { SCREEN_H, SCREEN_W, NPCS, screenIndexOf, tileAt } from './world.js';
import { playerPixel } from './player.js';

const SPRITE_W = 8;
const SPRITE_H = 16;

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function paintRows(ctx, originX, rows, transparentZero) {
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      if (char === '.' || char === ' ') return;
      if (transparentZero && char === '0') return;
      const color = PAL[Number(char)];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(originX + x, y, 1, 1);
    });
  });
}

// L'atlante dei tile e' generato dai pattern testuali: nessun file immagine,
// nessuna licenza da allegare, e il risultato e' esattamente quello dei test.
export function bakeTileAtlas() {
  const canvas = makeCanvas(TILE_KEYS.length * TILE, TILE);
  const ctx = canvas.getContext('2d');
  TILE_KEYS.forEach((key, index) => paintRows(ctx, index * TILE, TILE_ART[key], false));
  return canvas;
}

export function bakeSpriteAtlas() {
  const canvas = makeCanvas(SPRITE_CELLS.length * SPRITE_W, SPRITE_H);
  const ctx = canvas.getContext('2d');
  SPRITE_CELLS.forEach((cell, index) => paintRows(ctx, index * SPRITE_W, spriteRows(cell), true));
  return canvas;
}

function textureFromCanvas(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// Un rettangolo per tile, con le UV prese dalla cella dell'atlante.
function buildRoomGeometry(screenIndex, atlasCount) {
  const sx = screenIndex % 2;
  const sy = Math.floor(screenIndex / 2);
  const positions = [];
  const uvs = [];
  const indices = [];
  let vertex = 0;

  for (let row = 0; row < SCREEN_H; row++) {
    for (let col = 0; col < SCREEN_W; col++) {
      const char = tileAt(sx * SCREEN_W + col, sy * SCREEN_H + row);
      const cell = TILE_INDEX[char] ?? TILE_INDEX['.'];
      const u0 = cell / atlasCount;
      const u1 = (cell + 1) / atlasCount;

      const x0 = col * TILE;
      const x1 = x0 + TILE;
      const yTop = H - row * TILE;
      const yBottom = yTop - TILE;

      positions.push(x0, yTop, 0, x1, yTop, 0, x1, yBottom, 0, x0, yBottom, 0);
      // flipY della CanvasTexture e' attivo: il bordo alto dell'immagine e' v=1.
      uvs.push(u0, 1, u1, 1, u1, 0, u0, 0);
      indices.push(vertex, vertex + 1, vertex + 2, vertex + 2, vertex + 3, vertex);
      vertex += 4;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function cellUv(geometry, cellIndex, cells) {
  const uv = geometry.getAttribute('uv');
  const u0 = cellIndex / cells;
  const u1 = (cellIndex + 1) / cells;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    uv.setX(i, u > 0.5 ? u1 : u0);
  }
  uv.needsUpdate = true;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(new THREE.Color(PAL[0]), 1);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    CAMERA.left, CAMERA.right, CAMERA.top, CAMERA.bottom, CAMERA.near, CAMERA.far,
  );
  camera.position.set(0, 0, 5);

  const tileTexture = textureFromCanvas(bakeTileAtlas());
  const spriteTexture = textureFromCanvas(bakeSpriteAtlas());

  const tileMaterial = new THREE.MeshBasicMaterial({ map: tileTexture, depthTest: false, side: THREE.DoubleSide });
  // DoubleSide: quando il giocatore guarda a destra il mesh viene specchiato
  // con scale.x = -1, e con FrontSide la faccia verrebbe scartata.
  const spriteMaterial = new THREE.MeshBasicMaterial({
    map: spriteTexture,
    transparent: true,
    depthTest: false,
    side: THREE.DoubleSide,
  });

  let roomMesh = null;
  let roomIndex = -1;

  const playerGeometry = new THREE.PlaneGeometry(SPRITE_W, SPRITE_H);
  const playerMesh = new THREE.Mesh(playerGeometry, spriteMaterial);
  playerMesh.position.z = 2;
  playerMesh.renderOrder = 3;
  scene.add(playerMesh);

  const npcMeshes = NPCS.map((npc) => {
    const geometry = new THREE.PlaneGeometry(SPRITE_W, SPRITE_H);
    cellUv(geometry, SPRITE_CELLS.indexOf(npc.variant === 1 ? 'npc1' : 'npc0'), SPRITE_CELLS.length);
    const mesh = new THREE.Mesh(geometry, spriteMaterial);
    mesh.position.z = 1;
    mesh.renderOrder = 2;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });

  function buildRoom(screenIndex) {
    if (roomMesh) {
      scene.remove(roomMesh);
      roomMesh.geometry.dispose();
    }
    roomMesh = new THREE.Mesh(buildRoomGeometry(screenIndex, TILE_KEYS.length), tileMaterial);
    roomMesh.renderOrder = 1;
    scene.add(roomMesh);
    roomIndex = screenIndex;
  }

  function updatePlayer(game) {
    const pixel = playerPixel(game.player);
    playerMesh.position.set(pixel.x + SPRITE_W / 2, H - pixel.y, 2);
    // Il lato destro e' il sinistro specchiato, come nel set di sprite.
    const dir = game.player.dir === 'right' ? 'left' : game.player.dir;
    const cell = `${dir}${game.player.moving ? game.player.frame : 0}`;
    const index = SPRITE_CELLS.indexOf(cell);
    if (index !== -1) cellUv(playerGeometry, index, SPRITE_CELLS.length);
    playerMesh.scale.x = game.player.dir === 'right' ? -1 : 1;
  }

  function updateNpcs(game) {
    NPCS.forEach((npc, index) => {
      const mesh = npcMeshes[index];
      const visible = screenIndexOf(npc.x, npc.y) === game.screenIndex;
      mesh.visible = visible;
      if (visible) mesh.position.set(npc.x * TILE + SPRITE_W / 2, H - npc.y * TILE, 1);
    });
  }

  return {
    render(game) {
      if (game.screenIndex !== roomIndex) buildRoom(game.screenIndex);
      updatePlayer(game);
      updateNpcs(game);
      renderer.render(scene, camera);
    },
    // Quando la finestra si allarga non si tocca nulla: la scala la fa il CSS,
    // cosi' i pixel restano quadrati e il canvas resta 160x144.
    resize() {
      renderer.setSize(W, H, false);
    },
    dispose() {
      tileTexture.dispose();
      spriteTexture.dispose();
      if (roomMesh) roomMesh.geometry.dispose();
      renderer.dispose();
    },
    three: THREE,
    info: () => ({ tileCells: TILE_KEYS.length, spriteCells: SPRITE_CELLS.length }),
  };
}
