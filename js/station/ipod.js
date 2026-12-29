// L'iPod che si tiene in mano: un Classic giallo, cuffie collegate, cavo che
// esce dall'inquadratura in basso.
//
// Non e' un menu da aprire: e' l'oggetto che rende leggibile quello che si sta
// ascoltando. Lo schermo dice titolo, artista, disco, tempo, se il brano e' gia'
// nei preferiti e che si sta suonando in shuffle. Il resto lo fa l'audio.
//
// Sta attaccato alla camera, quindi non si perde mai di vista e non ha senso
// fisico nella stanza: e' in mano, non appoggiato. Perche' si veda anche in una
// stanza buia la placca e' in MeshBasic (non risente delle luci) e c'e' una
// PointLight debole attaccata alla camera: la luce del corpo illuminato, non
// della stanza.
//
// Lo schermo e' una tela 256x192 ridisegnata solo quando cambia qualcosa: quattro
// volte al secondo per il tempo che scorre, subito quando cambia il brano.

const SCREEN_W = 256;
const SCREEN_H = 192;

// Dove sta l'iPod nella mano, in coordinate camera, quando lo schermo e' 4:3.
// Esportato perche' la scena lo sposta quando lo schermo cambia forma: con un
// orizzontale piu' largo, una x fissa lo porta verso il centro della vista.
export const IPOD_REST = Object.freeze({ x: 0.155, y: -0.175, z: -0.36 });

const COLORS = {
  body: 0xf2c200,
  bodyFace: 0xf7d64a,
  chrome: 0xcfd4da,
  wheel: 0xe8eaee,
  wheelRing: 0xb9bec7,
  screen: 0x05070c,
  ink: '#e9eef7',
  dim: '#8e97a6',
  accent: '#f2c200',
  saved: '#ff5c8a',
};

function noop() {}

function makeScreenCanvas(doc) {
  const canvas = doc.createElement('canvas');
  canvas.width = SCREEN_W;
  canvas.height = SCREEN_H;
  return canvas;
}

// Un cuore disegnato a mano: il carattere dipende dal sistema, e a 256 pixel
// un glifo sbagliato si vede subito.
function heart(ctx, x, y, size, color, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.bezierCurveTo(-8, -4, -8, 6, 0, 12);
  ctx.bezierCurveTo(8, 6, 8, -4, 0, 4);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}...`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}...`;
}

function clock(seconds) {
  const total = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

export function createIpod(THREE, options = {}) {
  const doc = options.document || globalThis.document;
  // Con meno movimento richiesto l'iPod resta in mano, fermo: il dondolio e'
  // quello che da' fastidio, non il fatto di vederlo.
  const still = options.motion === false;
  const group = new THREE.Group();

  // Corpo: 9.3 x 15.5 cm, lo spessore di un Classic. Giallo pieno, opaco.
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.093, 0.155, 0.0098),
    new THREE.MeshLambertMaterial({ color: COLORS.body }),
  );
  group.add(body);

  // Il retro cromato si vede solo di taglio: due millimetri di luce sul bordo.
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(0.090, 0.152, 0.0016),
    new THREE.MeshLambertMaterial({ color: COLORS.chrome }),
  );
  back.position.z = -0.0054;
  group.add(back);

  // Schermo 4:3, come quello vero.
  const screenCanvas = makeScreenCanvas(doc);
  const screenCtx = screenCanvas.getContext('2d');
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.generateMipmaps = false;
  screenTexture.minFilter = THREE.LinearFilter;
  screenTexture.magFilter = THREE.LinearFilter;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.062, SCREEN_H / SCREEN_W * 0.062),
    new THREE.MeshBasicMaterial({ map: screenTexture }),
  );
  screen.position.set(0, 0.0405, 0.0052);
  group.add(screen);

  // Ghiera e tasto centrale. La ghiera non ruota: l'iPod e' in shuffle, e il
  // pollice non si vede muoversi.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.0145, 0.0285, 24),
    new THREE.MeshBasicMaterial({ color: COLORS.wheel }),
  );
  ring.position.set(0, -0.0375, 0.0052);
  group.add(ring);

  const button = new THREE.Mesh(
    new THREE.CircleGeometry(0.0143, 20),
    new THREE.MeshBasicMaterial({ color: COLORS.wheelRing }),
  );
  button.position.set(0, -0.0375, 0.0054);
  group.add(button);

  // Jack delle cuffie in basso a sinistra, e il cavo che esce dallo schermo.
  const jack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.008, 8),
    new THREE.MeshLambertMaterial({ color: 0x2a2e36 }),
  );
  jack.rotation.x = Math.PI / 2;
  jack.position.set(-0.026, -0.0795, 0);
  group.add(jack);

  const cablePoints = [
    new THREE.Vector3(-0.026, -0.082, 0.0),
    new THREE.Vector3(-0.040, -0.135, 0.030),
    new THREE.Vector3(-0.020, -0.205, 0.070),
    new THREE.Vector3(0.035, -0.300, 0.115),
    new THREE.Vector3(0.090, -0.420, 0.150),
  ];
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePoints), 24, 0.0035, 6, false),
    new THREE.MeshLambertMaterial({ color: 0x1d2027 }),
  );
  group.add(cable);

  // La mano: palmo dietro, tre dita sul fianco sinistro, pollice davanti in
  // basso. Poca roba, ma abbastanza perche' l'oggetto stia in mano e non a
  // mezz'aria.
  const skin = new THREE.MeshLambertMaterial({ color: 0xc3936b });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.105, 0.034), skin);
  palm.position.set(0.030, -0.070, -0.020);
  palm.rotation.z = 0.10;
  group.add(palm);

  [-0.012, -0.040, -0.066].forEach((y, index) => {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.020), skin);
    finger.position.set(-0.0545 - index * 0.0015, y - 0.012, 0.0015);
    finger.rotation.z = 0.18;
    group.add(finger);
  });

  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.052, 0.019), skin);
  thumb.position.set(-0.030, -0.088, 0.008);
  thumb.rotation.z = -0.55;
  group.add(thumb);

  group.position.set(IPOD_REST.x, IPOD_REST.y, IPOD_REST.z);
  group.rotation.set(-0.30, -0.20, 0.10);
  group.renderOrder = 3;

  // Un filo di luce addosso all'iPod: nelle stanze buie la placca resta gialla
  // invece di diventare un rettangolo nero.
  const lamp = new THREE.PointLight(0xfff2c4, 0.9, 2.4, 1.6);
  lamp.position.set(0.04, -0.02, -0.10);
  group.add(lamp);

  const state = {
    track: null,
    elapsed: 0,
    saved: false,
    paused: false,
    shuffle: true,
    lastDraw: -1,
    lastSignature: '',
    sway: 0,
  };

  // Copertine: si prova a caricarle dal sito in CORS. Se la risposta non ha i
  // permessi l'immagine non arriva e resta il riquadro disegnato, che e' meglio
  // di un rettangolo nero. Nessun errore in console: e' un di piu', non un
  // requisito.
  const covers = new Map();
  function coverImage(url) {
    if (!url) return null;
    if (covers.has(url)) return covers.get(url);
    const ImageCtor = globalThis.Image;
    if (!ImageCtor) {
      covers.set(url, null);
      return null;
    }
    const image = new ImageCtor();
    image.crossOrigin = 'anonymous';
    covers.set(url, null);
    image.onload = () => {
      covers.set(url, image);
      state.lastSignature = '';
    };
    image.onerror = () => covers.set(url, null);
    image.src = url;
    return null;
  }

  function draw() {
    const ctx = screenCtx;
    if (!ctx) return;
    const { track } = state;
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

    const gradient = ctx.createLinearGradient(0, 0, 0, SCREEN_H);
    gradient.addColorStop(0, '#12161f');
    gradient.addColorStop(0.5, '#080a10');
    gradient.addColorStop(1, '#040609');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

    // Riga di stato: shuffle a sinistra, disco a destra.
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(state.shuffle ? 'SHUFFLE' : 'IN ORDER', 10, 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(clock(state.elapsed), SCREEN_W - 10, 18);
    if (state.paused) {
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.saved;
      ctx.font = 'bold 11px "Courier New", monospace';
      ctx.fillText('PAUSED', SCREEN_W / 2, 18);
    }

    if (!track) {
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.ink;
      ctx.font = 'bold 15px "Courier New", monospace';
      ctx.fillText('no track', 12, 62);
      ctx.fillStyle = COLORS.dim;
      ctx.font = '12px "Courier New", monospace';
      ctx.fillText('press a key to start', 12, 84);
      screenTexture.needsUpdate = true;
      return;
    }

    // Copertina a sinistra, 64x64. Se non c'e', un riquadro con le iniziali del
    // disco: nessun buco nero.
    const image = coverImage(track.cover);
    const boxX = 10;
    const boxY = 34;
    const boxSize = 64;
    if (image) {
      ctx.drawImage(image, boxX, boxY, boxSize, boxSize);
    } else {
      ctx.fillStyle = '#1b2130';
      ctx.fillRect(boxX, boxY, boxSize, boxSize);
      ctx.fillStyle = COLORS.accent;
      ctx.font = 'bold 22px "Courier New", monospace';
      ctx.textAlign = 'center';
      const initials = (track.releaseTitle || track.title || '?').slice(0, 2).toUpperCase();
      ctx.fillText(initials, boxX + boxSize / 2, boxY + boxSize / 2 + 8);
    }

    // Titolo e artista a destra della copertina.
    const textX = boxX + boxSize + 10;
    const textWidth = SCREEN_W - textX - 12;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillText(fitText(ctx, track.title || '', textWidth), textX, boxY + 16);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '11px "Courier New", monospace';
    ctx.fillText(fitText(ctx, track.artist || track.releaseTitle || '', textWidth), textX, boxY + 34);
    ctx.fillText(fitText(ctx, track.releaseTitle || '', textWidth), textX, boxY + 50);

    heart(ctx, textX + 4, boxY + 62, 13, state.saved ? COLORS.saved : COLORS.dim, state.saved);

    // Barra del tempo e durata.
    const track_ = SCREEN_H - 26;
    ctx.fillStyle = '#1b2130';
    ctx.fillRect(10, track_, SCREEN_W - 20, 4);
    const ratio = track.duration ? Math.max(0, Math.min(1, state.elapsed / track.duration)) : 0;
    ctx.fillStyle = state.paused ? COLORS.dim : COLORS.accent;
    ctx.fillRect(10, track_, (SCREEN_W - 20) * ratio, 4);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '10px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(clock(state.elapsed), 10, SCREEN_H - 8);
    ctx.textAlign = 'right';
    ctx.fillText(track.duration ? clock(track.duration) : '--:--', SCREEN_W - 10, SCREEN_H - 8);

    screenTexture.needsUpdate = true;
  }

  draw();

  return {
    group,
    lamp,
    // Un brano nuovo: si ridisegna subito, senza aspettare il tick.
    setTrack(track) {
      state.track = track || null;
      state.elapsed = 0;
      state.lastSignature = '';
      draw();
    },
    setElapsed(seconds) {
      state.elapsed = Number.isFinite(seconds) ? seconds : 0;
    },
    setSaved(saved) {
      if (state.saved === Boolean(saved)) return;
      state.saved = Boolean(saved);
      state.lastSignature = '';
      draw();
    },
    // In pausa lo schermo lo dice, e la barra del tempo smette di essere gialla:
    // altrimenti un brano fermo e uno che suona si vedono uguali.
    setPaused(value) {
      if (state.paused === Boolean(value)) return;
      state.paused = Boolean(value);
      state.lastSignature = '';
      draw();
    },
    setShuffle(value) {
      state.shuffle = Boolean(value);
      state.lastSignature = '';
      draw();
    },
    // Quattro disegni al secondo bastano al tempo che scorre, e non scaldano
    // niente. Il dondolio e' quello di una mano che cammina.
    tick(elapsed, moving) {
      state.sway += 0.016;
      const bob = still ? 0 : Math.sin(state.sway * 1.7) * (moving ? 0.006 : 0.0022);
      group.position.y = IPOD_REST.y + bob;
      group.rotation.z = 0.10 + (still ? 0 : Math.sin(state.sway * 1.1) * (moving ? 0.03 : 0.012));
      const signature = `${state.track ? state.track.id || state.track.title : ''}|${Math.round(state.elapsed)}|${state.saved}|${state.paused}`;
      if (signature !== state.lastSignature || elapsed - state.lastDraw > 0.25) {
        state.lastSignature = signature;
        state.lastDraw = elapsed;
        draw();
      }
    },
    dispose: noop,
  };
}
