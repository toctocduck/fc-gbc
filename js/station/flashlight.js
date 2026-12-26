// La torcia nella mano sinistra: corpo metallico, lente avanti, una mano che la
// stringe. Attaccata alla camera come l'iPod, quindi non si perde mai di vista.
//
// Prima la torcia era solo un cono di luce figlio della camera, messo alla
// stessa altezza dell'iPod: la stanza si illuminava, ma il fascio sembrava
// uscire da dietro il lettore, perche' il lettore gli stava davanti. Qui l'
// oggetto c'e', sta a sinistra, e la luce parte dalla lente: `lens` e' quel
// punto in coordinate camera, e scene.js lo usa per la SpotLight.
//
// A 320x240 non serve altro: geometrie piccole, materiali spenti, e una macchia
// calda sulla lente che si accende con la batteria.

const COLORS = {
  barrel: 0x3b4048,
  head: 0x555c66,
  lip: 0x2b2f36,
  skin: 0xb98a63,
};

// Il gruppo in coordinate camera: basso a sinistra, come l'iPod e' basso a
// destra. L'imbardata negativa gira la canna verso il centro dell'inquadratura:
// senza, si vedrebbe solo un cilindro di punta.
const HAND = {
  x: -0.27,
  y: -0.115,
  z: -0.34,
  pitch: 0.08,
  yaw: -0.52,
  roll: 0.14,
  barrel: 0.145, // quanto e' avanti la lente, in metri
};

// Il pugno e' un dato, non uno stato: se qualcuno lo sposta, la luce resta
// indietro e la torcia si stacca dalla mano.
Object.freeze(HAND);

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Dove finisce la lente, in coordinate camera. La rotazione e' la stessa del
// gruppo, rifatta a mano: basta un vettore, e cosi' la funzione si puo' provare
// in Node senza three.js.
export function lensPoint() {
  const sinYaw = Math.sin(HAND.yaw);
  const cosYaw = Math.cos(HAND.yaw);
  const sinPitch = Math.sin(HAND.pitch);
  const cosPitch = Math.cos(HAND.pitch);
  // Direzione locale della canna, cioe' -z, ruotata di imbardata e beccheggio.
  const x = -HAND.barrel * sinYaw;
  const z = -HAND.barrel * cosYaw;
  const y = -z * sinPitch;
  return {
    x: HAND.x + x,
    y: HAND.y + y,
    z: HAND.z + z * cosPitch,
  };
}

export const TORCH_HAND = HAND;

// Un alone al posto della lente: un disco additivo con un gradiente, cosi' non
// e' un cerchio netto ma una macchia che sbiadisce. Quando la torcia e' spenta
// non si vede, e resta il metallo.
function makeGlowTexture(THREE, doc) {
  const canvas = doc.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
    gradient.addColorStop(0.5, 'rgba(255, 226, 160, 0.3)');
    gradient.addColorStop(1, 'rgba(255, 214, 140, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

export function createFlashlight(THREE, options = {}) {
  const doc = options.document || globalThis.document;
  // Con meno movimento richiesto la torcia resta ferma in mano: e' il dondolio
  // che da' fastidio, non il fatto di vederla.
  const still = options.motion === false;
  const group = new THREE.Group();

  // Canna. Il cilindro nasce lungo y, quindi si corica sull'asse z.
  const metal = new THREE.MeshLambertMaterial({ color: COLORS.barrel, emissive: 0x1c2027 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.115, 8), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, -0.038);
  group.add(barrel);

  // Due gole per l'impugnatura, dove stanno le dita.
  [-0.004, -0.022].forEach((z) => {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.0184, 0.0184, 0.009, 8), metal);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(0, 0, z);
    group.add(rib);
  });

  // Testa: si allarga verso la lente, e il bordo e' piu' scuro della canna.
  // Attenzione ai due raggi: il cilindro nasce col primo raggio verso +y, che
  // dopo la rotazione guarda la camera, quindi il largo va per secondo.
  const headMetal = new THREE.MeshLambertMaterial({ color: COLORS.head, emissive: 0x20242a });
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0275, 0.048, 8), headMetal);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0, -0.112);
  group.add(head);

  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0292, 0.0292, 0.010, 8),
    new THREE.MeshLambertMaterial({ color: COLORS.lip, emissive: 0x14161a }),
  );
  lip.rotation.x = Math.PI / 2;
  lip.position.set(0, 0, -0.140);
  group.add(lip);

  // Tappo dietro, perche' la canna non finisca nel nulla.
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0172, 0.0172, 0.008, 8), metal);
  cap.rotation.x = Math.PI / 2;
  cap.position.set(0, 0, 0.022);
  group.add(cap);

  const glowMaterial = new THREE.MeshBasicMaterial({
    map: makeGlowTexture(THREE, doc),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.10), glowMaterial);
  glow.position.set(0, 0, -0.146);
  glow.visible = false;
  glow.renderOrder = 4;
  group.add(glow);

  // La mano: palmo dietro, dita davanti alla canna, pollice sotto. Poca roba, ma
  // abbastanza perche' la torcia stia in mano e non a mezz'aria.
  const skin = new THREE.MeshLambertMaterial({ color: COLORS.skin, emissive: 0x2a1e15 });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.078, 0.036), skin);
  palm.position.set(0.006, -0.040, 0.012);
  palm.rotation.z = 0.14;
  group.add(palm);

  [0.014, -0.011, -0.036].forEach((y, index) => {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.017, 0.032), skin);
    finger.position.set(-0.001 - index * 0.002, y, 0.004);
    finger.rotation.z = -0.10;
    group.add(finger);
  });

  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.046, 0.020), skin);
  thumb.position.set(-0.022, -0.030, 0.016);
  thumb.rotation.z = -0.62;
  thumb.rotation.x = 0.2;
  group.add(thumb);

  group.position.set(HAND.x, HAND.y, HAND.z);
  group.rotation.set(HAND.pitch, HAND.yaw, HAND.roll);
  group.renderOrder = 3;

  let sway = 0;
  let level = 0;

  function setLevel(value) {
    const next = clamp(Number(value) || 0, 0, 1);
    glowMaterial.opacity = 0.8 * Math.pow(next, 0.75);
    glow.visible = next > 0.004;
    level = next;
    return level;
  }

  return {
    group,
    // Il punto da cui deve partire la luce: la lente, non la camera.
    lens: lensPoint(),
    glowOpacity: () => glowMaterial.opacity,
    setLevel,
    state: () => level,
    tick(elapsed, moving) {
      sway += 0.016;
      const bob = still ? 0 : Math.sin(sway * 1.7) * (moving ? 0.006 : 0.0022);
      group.position.y = HAND.y + bob;
      group.rotation.z = HAND.roll + (still ? 0 : Math.sin(sway * 1.1) * (moving ? 0.03 : 0.012));
    },
    dispose: () => {},
  };
}