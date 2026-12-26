// La torcia nella mano sinistra: corpo metallico, lente avanti, e una mano che
// la stringe davvero, con quattro dita arrotolate attorno alla canna, il pollice
// di traverso e il polso che esce dal fondo dell'inquadratura.
//
// Attaccata alla camera come l'iPod, quindi non si perde mai di vista. Prima la
// torcia era solo un cono di luce figlio della camera, messo alla stessa altezza
// dell'iPod: la stanza si illuminava, ma il fascio sembrava uscire da dietro il
// lettore, perche' il lettore gli stava davanti. Qui l'oggetto c'e', sta a
// sinistra, e la luce parte dalla lente: `lens` e' quel punto in coordinate
// camera, e scene.js lo usa per la SpotLight.
//
// La mano compare e sparisce: la torcia non e' un oggetto che si tiene in mano
// anche da spenta, e' un gesto. Accendendo sale dal bordo inferiore con un
// mezzo giro di polso, spegnendo scende e sparisce. Il fascio cresce e cala con
// lei, se no per mezzo secondo la stanza si illuminerebbe da una torcia che non
// c'e' ancora.

import { ellipsoid, curledFinger, handStats } from './hand.js';

const COLORS = {
  barrel: 0x3b4048,
  head: 0x555c66,
  lip: 0x2b2f36,
  skin: 0xc08f68,
  knuckle: 0xc79b76,
  sleeve: 0x2b323d,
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
// indietro e la torcia si stacca dalla mano. La posizione di riposo e' quella
// che la torcia ha quando e' in mano, cioe' a mano alzata.
Object.freeze(HAND);

// L'entrata e l'uscita. `drop` e' di quanto scende per uscire dall'inquadratura:
// a trentaquattro centimetri dalla camera il bordo inferiore e' a 23 cm sotto il
// centro, quindi 32 cm la portano fuori del tutto anche contando la mano.
export const HAND_ANIM = Object.freeze({
  appear: 0.45,  // secondi per salire in mano
  stow: 0.30,    // secondi per sparire: si ripone piu' in fretta di quanto la si tira fuori
  drop: 0.32,    // metri sotto la posizione di riposo
  twist: 0.55,   // radianti di polso ruotato, da riposta
  pitch: -0.30,  // beccheggio da riposta: la torcia punta il pavimento
  shrink: 0.92,  // quanto e' piccola da riposta, per darle distanza
});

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

// La torcia: canna, testa svasata e bordo scuro. I cilindri hanno quattordici
// spicchi invece di otto: a questa distanza dalla camera sei spigoli si contano.
function buildTorch(THREE, group) {
  const metal = new THREE.MeshLambertMaterial({ color: COLORS.barrel, emissive: 0x1c2027 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.115, 14), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, -0.038);
  group.add(barrel);

  // Testa: si allarga verso la lente, e il bordo e' piu' scuro della canna.
  // Attenzione ai due raggi: il cilindro nasce col primo raggio verso +y, che
  // dopo la rotazione guarda la camera, quindi il largo va per secondo.
  const headMetal = new THREE.MeshLambertMaterial({ color: COLORS.head, emissive: 0x20242a });
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0275, 0.048, 16), headMetal);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0, -0.112);
  group.add(head);

  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0292, 0.0292, 0.010, 18),
    new THREE.MeshLambertMaterial({ color: COLORS.lip, emissive: 0x14161a }),
  );
  lip.rotation.x = Math.PI / 2;
  lip.position.set(0, 0, -0.140);
  group.add(lip);

  // Tappo dietro, perche' la canna non finisca nel nulla.
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0172, 0.0172, 0.008, 14), metal);
  cap.rotation.x = Math.PI / 2;
  cap.position.set(0, 0, 0.022);
  group.add(cap);
}

// La mano che stringe la canna. E' l'unica cosa che si guarda davvero in questa
// scena, perche' sta a trenta centimetri dalla faccia: quattro dita arrotolate
// sul lato lontano, il pollice che passa sopra, il dorso sotto la canna, il
// polso che porta fuori quadro.
function buildHand(THREE, group) {
  const skin = new THREE.MeshLambertMaterial({ color: COLORS.skin, emissive: 0x2a1e15 });
  const knuckle = new THREE.MeshLambertMaterial({ color: COLORS.knuckle, emissive: 0x2a1e15 });
  const cloth = new THREE.MeshLambertMaterial({ color: COLORS.sleeve, emissive: 0x12161c });

  const hand = new THREE.Group();

  // Palmo e dorso: due ellissoidi schiacciati, uno sotto la canna e uno verso il
  // polso. Il primo tocca la canna, se no la torcia resta appesa a mezz'aria.
  // Il palmo tocca la canna con la sua faccia superiore e non la attraversa: la
  // pelle che sbuca dal metallo, a questa distanza, si vede come un puntino
  // chiaro sul grigio, ed e' peggio di uno spigolo.
  hand.add(ellipsoid(THREE, skin, {
    x: 0.003, y: -0.031, z: 0.004, sx: 0.034, sy: 0.015, sz: 0.030, rotation: [0, 0, 0.15],
  }));
  hand.add(ellipsoid(THREE, skin, {
    x: 0.005, y: -0.030, z: 0.032, sx: 0.026, sy: 0.013, sz: 0.020,
  }));
  // Il muscolo del pollice: senza, il pollice esce dal nulla.
  hand.add(ellipsoid(THREE, skin, {
    x: 0.018, y: -0.028, z: 0.016, sx: 0.013, sy: 0.012, sz: 0.016,
  }));

  // Quattro dita. Partono da sotto, girano sul lato lontano dalla camera e
  // arrivano in cima alla canna: si vedono le nocche e le punte, che e' come si
  // vede un pugno chiuso da dietro.
  const angles = [-1.920, -3.050, -4.190];
  const radii = [0.0072, 0.0068, 0.0058];
  for (let i = 0; i < 4; i += 1) {
    hand.add(curledFinger(THREE, {
      material: skin,
      jointMaterial: knuckle,
      plane: 'xy',
      fixed: 0.015 - 0.0145 * i,
      radius: 0.0245,
      angles,
      radii,
      segments: 10,
    }));
  }

  // Il pollice passa sopra la canna, sul lato della camera, e va a chiudere
  // l'anello con le punte delle altre dita. Sta piu' indietro, alla base
  // dell'indice: davanti sarebbe un dito solo, non un pollice.
  hand.add(curledFinger(THREE, {
    material: skin,
    jointMaterial: knuckle,
    plane: 'xy',
    fixed: 0.028,
    radius: 0.0255,
    angles: [0.349, 1.152, 1.955],
    radii: [0.0085, 0.0072, 0.0060],
    segments: 10,
  }));

  // Il polso e la manica: un cilindro che scende fuori dal bordo inferiore, cosi'
  // la mano non finisce nel vuoto a meta' avambraccio. Scende corto e inclinato
  // invece di attraversare lo schermo: un avambraccio lungo quindici centimetri
  // puntato verso la camera diventa un tubo in diagonale, e si vede piu' lui
  // della torcia.
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.0190, 0.0165, 0.120, 14), skin);
  wrist.position.set(0.004, -0.040, 0.046);
  wrist.rotation.x = 2.30;
  hand.add(wrist);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0230, 0.040, 14), cloth);
  cuff.position.set(0.004, -0.031, 0.026);
  cuff.rotation.x = 2.30;
  hand.add(cuff);

  hand.userData.part = 'hand';
  group.add(hand);
  return hand;
}

export function createFlashlight(THREE, options = {}) {
  const doc = options.document || globalThis.document;
  // Con meno movimento richiesto la torcia resta ferma in mano: e' il dondolio
  // che da' fastidio, non il fatto di vederla. L'entrata e l'uscita restano:
  // senza, accendere la torcia non direbbe niente.
  const still = options.motion === false;
  const group = new THREE.Group();

  buildTorch(THREE, group);
  const handPart = buildHand(THREE, group);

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

  // La torcia illumina anche la mano che la tiene: senza questa luce addosso, in
  // una stanza buia il pugno resta una macchia scura sopra il metallo, e tutto
  // il lavoro sulle dita non si vede.
  const spill = new THREE.PointLight(0xffe6b8, 0, 0.45, 2);
  spill.position.set(0, 0.018, -0.055);
  group.add(spill);

  group.renderOrder = 3;

  let sway = 0;
  let level = 0;
  // 0 = riposta, 1 = in mano. Si muove verso `want` a ogni frame, e tutto quello
  // che si vede (quota, polso, beccheggio, scala) e' una funzione di questo
  // numero: cosi' l'entrata e l'uscita non possono andare fuori sincrono.
  let drawn = 0;
  let want = 0;
  let lastElapsed = 0;

  function setLevel(value, on = false) {
    const next = clamp(Number(value) || 0, 0, 1);
    glowMaterial.opacity = 0.8 * Math.pow(next, 0.75);
    glow.visible = next > 0.004;
    // La luce sulla mano cresce con la batteria: e' il riflesso della torcia
    // sulle proprie dita, non un lampione acceso accanto.
    spill.intensity = 0.6 * (0.35 + 0.65 * next);
    level = next;
    // La mano segue l'interruttore, non la carica: con la batteria agli sgoccioli
    // la luce manca a tratti, ma la torcia resta in pugno. Se il chiamante manda
    // solo la luminosita', si usa quella.
    want = on || next > 0.15 ? 1 : 0;
    return level;
  }

  function presence() {
    return drawn;
  }

  // La posa e' una funzione di quanto la mano e' fuori dalla tasca: quota,
  // polso, beccheggio e misura. La usano il primo frame e tutti quelli dopo,
  // cosi' non esiste uno stato "in mano" che nessuno ha ancora animato.
  function pose(ease, bob) {
    const away = 1 - ease;
    group.position.set(HAND.x, HAND.y + bob - away * HAND_ANIM.drop, HAND.z);
    group.rotation.set(
      HAND.pitch + away * HAND_ANIM.pitch,
      HAND.yaw,
      HAND.roll + away * HAND_ANIM.twist,
    );
    const scale = HAND_ANIM.shrink + (1 - HAND_ANIM.shrink) * ease;
    group.scale.setScalar(scale);
    group.visible = ease > 0.002;
  }

  // Si parte con la torcia in tasca.
  pose(0, 0);

  return {
    group,
    // Il punto da cui deve partire la luce: la lente, non la camera.
    lens: lensPoint(),
    // La posizione di riposo, quella che serve ai test e a `info()`: la mano
    // animata sta altrove, ma la torcia in mano sta sempre qui.
    rest: { x: HAND.x, y: HAND.y, z: HAND.z },
    glowOpacity: () => glowMaterial.opacity,
    // Quanto e' fuori dalla tasca, da 0 a 1.
    presence,
    shown: () => group.visible,
    stats: () => handStats(handPart),
    setLevel,
    state: () => level,
    tick(elapsed, moving) {
      // Il passo vero, non un sedicesimo di secondo fisso: se la pagina perde
      // frame, l'animazione non deve rallentare fino a sembrare bloccata.
      const dt = clamp((Number(elapsed) || 0) - lastElapsed, 0, 0.12);
      lastElapsed = Number(elapsed) || 0;
      sway += dt;
      // Ferma quando e' arrivata: con `want > drawn` e un confronto stretto, a
      // destinazione raggiunta il passo diventa negativo e la mano oscilla di un
      // decimo avanti e indietro per sempre.
      const step = want === drawn ? 0 : (want > drawn ? dt / HAND_ANIM.appear : -dt / HAND_ANIM.stow);
      drawn = clamp(drawn + step, 0, 1);
      // Curva liscia in entrata e in uscita: parte piano, arriva piano. Con una
      // rampa lineare la mano sembra un ascensore.
      const ease = drawn * drawn * (3 - 2 * drawn);
      const bob = still ? 0 : Math.sin(sway * 1.7) * (moving ? 0.006 : 0.0022);
      pose(ease, bob);
    },
    dispose: () => {},
  };
}
