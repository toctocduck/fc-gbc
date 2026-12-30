// three.js finto per provare la scena senza browser: basta che non esploda.
// Non disegna niente: serve a far girare il codice vero di scene.js, che e' la
// parte che nessun test in Node toccherebbe.
class Vec {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(v) { return this.set(v, v, v); }
  copy(other) { return this.set(other.x, other.y, other.z); }
  add(other) { this.x += other.x; this.y += other.y; this.z += other.z; return this; }
  multiplyScalar(v) { return this.set(this.x * v, this.y * v, this.z * v); }
}
class Euler extends Vec { constructor() { super(); this.order = 'XYZ'; } }
// Un quaternione, perche' adesso c'e' la fisica: quando un oggetto si ribalta
// non basta piu' una rotazione di Eulero per dire come sta messo.
class Quat {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copy(other) { return this.set(other.x, other.y, other.z, other.w); }
  setFromEuler() { return this; }
}
class Obj {
  constructor(...args) {
    this.args = args;
    // Come in three.js: Mesh(geometria, materiale) si ricorda tutti e due.
    if (args.length >= 2) { this.geometry = args[0]; this.material = args[1]; }
    else if (args.length === 1) { this.geometry = args[0]; }
    this.position = new Vec();
    this.rotation = new Euler();
    this.quaternion = new Quat();
    this.scale = new Vec(1, 1, 1);
    this.children = [];
    this.userData = {};
    this.matrix = {};
    this.visible = true;
    this.repeat = new Vec(1, 1);
    this.offset = new Vec(0, 0);
    this.userData = {};
    this.needsUpdate = false;
    this.wrapS = 1000;
    this.wrapT = 1000;
    this.generateMipmaps = false;
    this.minFilter = 0;
    this.magFilter = 0;
  }
  add(child) { this.children.push(child); return this; }
  remove(child) { this.children = this.children.filter((item) => item !== child); return this; }
  setMatrixAt() {}
  setColorAt() {}
  updateMatrix() {}
  updateProjectionMatrix() {}
  lookAt() {}
  copy(other) { return this; }
  dispose() {}
  setAttribute() {}
  // Le tende sono una striscia di vertici costruita a mano: la geometria finta
  // deve accettare un indice e calcolare le normali, se no la scena vera non si
  // costruisce nel banco di prova.
  setIndex() {}
  computeVertexNormals() {}
  setFromPoints() { return this; }
  getContext() { return null; }
}
class Material extends Obj { constructor(options = {}) { super(options); Object.assign(this, options); } }

function makeCtx() {
  const gradient = { addColorStop() {} };
  return new Proxy({}, {
    get(target, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'measureText') return () => ({ width: 8 });
      if (prop in target) return target[prop];
      return () => {};
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
}

export function installFakeThree() {
  const canvas = () => ({
    width: 64, height: 64,
    getContext: () => makeCtx(),
    style: {},
  });
  globalThis.document = {
    createElement: () => canvas(),
    body: {},
  };
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.requestAnimationFrame = () => 0;

  const THREE = new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'Color') {
        return class Color {
          constructor(value = 0) { this.hex = typeof value === 'number' ? value : 0; }
          setHex(v) { this.hex = v; return this; }
          getHexString() { return Math.max(0, this.hex >>> 0).toString(16).padStart(6, '0').slice(-6); }
          // `lifted` in scene.js alza l'albedo di un colore e ne restituisce
          // l'esadecimale: al banco di prova il colore non si alza (qui la luce
          // non si disegna), ma il metodo deve esserci, altrimenti la scena non
          // si costruisce e il test fallisce per il motivo sbagliato.
          getHex() { return this.hex; }
          multiplyScalar() { return this; }
          clone() { return new Color(this.hex); }
          // Un lerp vero: la nebbia passa da una stanza all'altra per gradi, e
          // senza questo il colore resterebbe quello iniziale per sempre.
          lerp(color, alpha = 1) {
            const mix = (a, b) => Math.round(a + (b - a) * alpha);
            const r = mix((this.hex >> 16) & 0xff, (color.hex >> 16) & 0xff);
            const g = mix((this.hex >> 8) & 0xff, (color.hex >> 8) & 0xff);
            const b = mix(this.hex & 0xff, color.hex & 0xff);
            this.hex = (r << 16) | (g << 8) | b;
            return this;
          }
        };
      }
      if (prop === 'Vector3' || prop === 'Vector2') return Vec;
      if (prop === 'Fog' || prop === 'FogExp2') {
        return class Fog {
          constructor(color = 0, density = 0.01) {
            this.color = new (THREE.Color)(color);
            this.density = density;
            this.near = 1;
            this.far = 100;
          }
        };
      }
      if (prop === 'Matrix4') {
        return class Matrix4 {
          makeTranslation() { return this; }
          makeRotationY() { return this; }
          makeRotationX() { return this; }
          makeRotationZ() { return this; }
          makeScale() { return this; }
          setPosition() { return this; }
          multiplyMatrices() { return this; }
          compose() { return this; }
          identity() { return this; }
        };
      }
      if (prop === 'Object3D' || prop === 'Group' || prop === 'Scene' || prop === 'PerspectiveCamera' || prop === 'OrthographicCamera') return Obj;
      if (prop === 'WebGLRenderer') {
        return class WebGLRenderer extends Obj {
          constructor(options = {}) { super(options); this.domElement = canvas(); this.shadowMap = {}; }
          setPixelRatio() {}
          setSize() {}
          setClearColor() {}
          render() {}
          dispose() {}
        };
      }
      if (/Material$/.test(prop)) return Material;
      // Le geometrie si ricordano il proprio nome oltre agli argomenti: un test
      // che misura gli ingombri deve sapere se una scatola e' una scatola o un
      // piano, altrimenti prende l'altezza per la profondita'.
      if (typeof prop === 'string' && /Geometry$/.test(prop)) {
        const Named = class extends Obj {
          constructor(...args) {
            super(...args);
            this.shape = prop;
          }
        };
        target[prop] = Named;
        return Named;
      }
      if (prop === 'InstancedMesh') {
        return class InstancedMesh extends Obj {
          constructor(geometry, material, count) { super(); this.geometry = geometry; this.material = material; this.count = count; this.instanceMatrix = {}; this.instanceColor = {}; }
        };
      }
      const Any = class extends Obj {};
      if (typeof prop === 'string') target[prop] = Any;
      return Any;
    },
  });
  return THREE;
}
