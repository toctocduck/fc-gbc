// Asset open source caricati a runtime da GitHub: raw.githubusercontent.com
// manda Access-Control-Allow-Origin: *, quindi GLTFLoader li legge dal browser
// senza proxy. Sono tutti CC0 (Kenney), dichiarati in assets/manifest.json. Se
// il caricamento fallisce la scena resta con gli arredi a scatole di sempre:
// questo modulo e' solo un dizionario di URL, e non sa niente di three.js.
//
// Le texture non stanno piu' qui. Erano il pacchetto "Prototype Textures" di
// Kenney, che sono griglie UV da level design — una con "WALL 1x1 meter" e
// "1024 x 1024" stampato dentro — e su una parete buia quel testo era la cosa
// piu' leggibile della stanza. I materiali ora sono disegnati in
// js/station/materials.js, non si scaricano e non possono sparire.
const RAW = 'https://raw.githubusercontent.com';
const GLB = (path) => `${RAW}/shorepine/kenney/main/3d/${path}`;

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

export function modelUrlFor(key) {
  return MODEL_URLS[key] || null;
}
