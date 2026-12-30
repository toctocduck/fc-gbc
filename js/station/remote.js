// Asset open source caricati a runtime da GitHub: raw.githubusercontent.com
// manda Access-Control-Allow-Origin: *, quindi TextureLoader e GLTFLoader li
// leggono dal browser senza proxy. Sono tutti CC0 (Kenney), dichiarati in
// assets/manifest.json. Se il caricamento fallisce la scena tiene le texture
// procedurali e gli arredi a scatole di sempre: questo modulo e' solo un
// dizionario di URL, e non sa niente di three.js.
//
// Le texture sono il pacchetto "Prototype Textures" di Kenney (CC0), mirrorato
// nel repo Calinou/kenney-prototype-textures. I numeri 09-12 hanno il nome
// del pezzo disegnato dentro l'immagine e non si usano. Le varianti dark,
// light, green, orange, purple, red sono la stessa griglia in toni diversi:
// il colore vero lo dà il tint del tema (theme.wall / theme.floor), quindi
// qui si scelgono quasi tutte varianti light o green.
const RAW = 'https://raw.githubusercontent.com';
const TEX = (variant, n) =>
  `${RAW}/Calinou/kenney-prototype-textures/master/addons/kenney_prototype_textures/${variant}/texture_${n}.png`;
const GLB = (path) => `${RAW}/shorepine/kenney/main/3d/${path}`;

// Una entry per tema: `wall` e `floor` sono le texture, `wallRepeat` quante
// volte la texture si ripete su una cella muro da 3,2 m (piu' e' alto, piu'
// le mattonelle sono piccole), `floorRepeat` fa lo stesso sul pavimento.
// 01 = griglia 4x4, 02 = piastrelle 2x2, 03 = griglia con diagonali,
// 05 = piastrelle con croci, 06 = scacchiera piccola, 07 = scacchiera 2x2,
// 08 = piastrelle con segni, 13 = piastrelle 2x2 grandi.
export const THEME_TEXTURES = {
  shop: { wall: TEX('purple', '01'), wallRepeat: 2, floor: TEX('light', '07') },
  ascolto: { wall: TEX('light', '08'), wallRepeat: 2, floor: TEX('light', '07') },
  pool: { wall: TEX('light', '01'), wallRepeat: 3, floor: TEX('light', '01') },
  backrooms: { wall: TEX('light', '05'), wallRepeat: 2, floor: TEX('light', '13') },
  mall: { wall: TEX('light', '01'), wallRepeat: 2, floor: TEX('light', '02') },
  office: { wall: TEX('light', '13'), wallRepeat: 2, floor: TEX('light', '06') },
  garage: { wall: TEX('light', '01'), wallRepeat: 3, floor: TEX('light', '02') },
  hotel: { wall: TEX('light', '08'), wallRepeat: 2, floor: TEX('light', '06') },
  // Il reparto d'ospedale: parete con le croci (texture_05, il disegno
  // medico) e pavimento a riquadri piccoli, come il vinile dei reparti.
  // Decisione fissata in smoke-remote.mjs: niente muro di cemento grezzo.
  hospital: { wall: TEX('light', '05'), wallRepeat: 3, floor: TEX('light', '01'), floorRepeat: 2 },
  airport: { wall: TEX('light', '01'), wallRepeat: 2, floor: TEX('light', '02') },
  supermarket: { wall: TEX('light', '02'), wallRepeat: 2, floor: TEX('light', '01'), floorRepeat: 2 },
  storage: { wall: TEX('light', '05'), wallRepeat: 2, floor: TEX('light', '13') },
  gate: { wall: TEX('light', '01'), wallRepeat: 2, floor: TEX('light', '02') },
  cattedrale: { wall: TEX('light', '03'), wallRepeat: 2, floor: TEX('light', '02') },
  parco: { wall: TEX('green', '08'), wallRepeat: 2, floor: TEX('green', '07') },
  // I due salotti non prendono il pavimento da qui: lo zigzag e' disegnato in
  // scene.js e una texture di Kenney sopra lo cancellerebbe. Il muro resta,
  // perche' sotto le tende si vede solo agli angoli.
  salottonero: { wall: TEX('light', '05'), wallRepeat: 2 },
  salottobianco: { wall: TEX('light', '02'), wallRepeat: 2 },
  cortile: { wall: TEX('light', '01'), wallRepeat: 2, floor: TEX('light', '13') },
  strada: { wall: TEX('light', '08'), wallRepeat: 2, floor: TEX('light', '02') },
  giardino: { wall: TEX('green', '01'), wallRepeat: 2, floor: TEX('green', '13') },
  zen: { wall: TEX('green', '05'), wallRepeat: 2, floor: TEX('green', '02') },
  piazzale: { wall: TEX('light', '13'), wallRepeat: 2, floor: TEX('light', '01'), floorRepeat: 2 },
  // La passerella: piastrelle segnate come un vano scala di servizio, e in
  // terra il quadrettato piccolo delle grate di lamiera. Il legno disegnato dal
  // pattern resta per la soletta vista di taglio, dove una texture non arriva.
  ponte: { wall: TEX('light', '08'), wallRepeat: 3, floor: TEX('light', '06') },
};

// I modelli GLB (tutti Kenney, CC0): la chiave la porta SIZES in world.js nel
// campo `model` dell'arredo, e decor.js la traduce in URL con modelUrlFor.
export const MODEL_URLS = {
  bed: GLB('furniture/bedSingle.glb'),
  wheelchair: GLB('prototype/wheelchair.glb'),
  car: GLB('prototype/vehicle.glb'),
  plant: GLB('furniture/pottedPlant.glb'),
  bench: GLB('furniture/bench.glb'),
  lamp: GLB('furniture/lampRoundFloor.glb'),
  desk: GLB('furniture/desk.glb'),
};

export function textureFor(themeId, part) {
  const entry = THEME_TEXTURES[themeId];
  return entry ? entry[part] || null : null;
}

export function textureRepeat(themeId, part) {
  const entry = THEME_TEXTURES[themeId];
  if (!entry) return 1;
  const key = part === 'wall' ? 'wallRepeat' : 'floorRepeat';
  const value = entry[key];
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export function modelUrlFor(key) {
  return MODEL_URLS[key] || null;
}
