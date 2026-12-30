// L'ingombro vero degli arredi, misurato invece che dichiarato.
//
// Perche' serve. In `world.js` ogni arredo dichiara una larghezza e una
// profondita', e quella misura fa due mestieri: dice al decoratore quanto e'
// grande il pezzo da disegnare, e dice al gioco dove il corpo non passa. Sono
// due mestieri diversi, e finora usavano lo stesso numero. Il risultato si
// vedeva in partita: il bidone dichiarato 90 cm e disegnato 48 fermava il
// giocatore a venti centimetri dalla lamiera (un muro d'aria), la cassa
// dichiarata 1,35 e disegnata 2,57 entrava dentro il muro e dentro i vicini
// (un mobile dentro un altro), e le due cose erano lo stesso errore letto in
// due versi.
//
// Qui non si sceglie niente: si costruisce ogni arredo con il decoratore vero e
// si misura la scatola che ne esce, con la stessa matematica di three (posa,
// rotazione, scala, lungo tutta la catena dei gruppi). Lo strumento serve al
// generatore (`scripts/measure-bounds.mjs` scrive `js/station/bounds.js`) e al
// controllo che quel file sia ancora d'accordo con `decor.js`.
//
// La scatola e' locale: centro dell'arredo nell'origine, asse X la larghezza,
// asse Z la profondita'. Non e' simmetrica apposta — un rastrello ha il manico
// da un lato — e chi la usa deve ruotarla, non allargarla.
import { installFakeThree } from './fake-three.mjs';

// AABB locale di una geometria, letto dagli argomenti del costruttore. Il three
// finto non calcola le scatole, ma si ricorda com'e' stata chiesta la
// geometria: e' abbastanza, perche' qui non si disegna, si misura.
function geometryHalf(geometry) {
  const args = geometry.args || [];
  const shape = geometry.shape || '';
  const arg = (index, fallback = 0) => (typeof args[index] === 'number' ? args[index] : fallback);
  if (shape === 'PlaneGeometry') return [arg(0, 1) / 2, arg(1, 1) / 2, 0];
  if (shape === 'CircleGeometry' || shape === 'RingGeometry') {
    const r = shape === 'RingGeometry' ? arg(1, 1) : arg(0, 1);
    return [r, r, 0];
  }
  if (shape === 'CylinderGeometry') {
    const r = Math.max(arg(0), arg(1));
    return [r, arg(2) / 2, r];
  }
  if (shape === 'ConeGeometry') return [arg(0), arg(1) / 2, arg(0)];
  if (shape === 'SphereGeometry') return [arg(0), arg(0), arg(0)];
  if (shape === 'CapsuleGeometry') return [arg(0), arg(1) / 2 + arg(0), arg(0)];
  // Il toro vive nel piano XY: il raggio e' esterno, lo spessore sta su Z.
  if (shape === 'TorusGeometry') {
    const r = arg(0) + arg(1);
    return [r, r, arg(1)];
  }
  if (shape === 'IcosahedronGeometry' || shape === 'DodecahedronGeometry') {
    return [arg(0), arg(0), arg(0)];
  }
  // Scatola, e per esclusione tutto quello che si comporta come una scatola.
  if (args.length >= 3) return [arg(0) / 2, arg(1) / 2, arg(2) / 2];
  return [0, 0, 0];
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// Matrici 4x4 in colonna-maggiore, come three: composizione posa * rotazione *
// scala, poi moltiplicazione lungo la catena.
function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function matrixOf(node) {
  const position = node.position || { x: 0, y: 0, z: 0 };
  const rotation = node.rotation || { x: 0, y: 0, z: 0 };
  const scale = node.scale || { x: 1, y: 1, z: 1 };
  const sx = scale.x === undefined ? 1 : scale.x;
  const sy = scale.y === undefined ? 1 : scale.y;
  const sz = scale.z === undefined ? 1 : scale.z;
  // Eulero in ordine XYZ, come three: R = Rx * Ry * Rz.
  const cx = Math.cos(rotation.x || 0); const sinX = Math.sin(rotation.x || 0);
  const cy = Math.cos(rotation.y || 0); const sinY = Math.sin(rotation.y || 0);
  const cz = Math.cos(rotation.z || 0); const sinZ = Math.sin(rotation.z || 0);
  const m00 = cy * cz;
  const m01 = -cy * sinZ;
  const m02 = sinY;
  const m10 = cx * sinZ + sinX * sinY * cz;
  const m11 = cx * cz - sinX * sinY * sinZ;
  const m12 = -sinX * cy;
  const m20 = sinX * sinZ - cx * sinY * cz;
  const m21 = sinX * cz + cx * sinY * sinZ;
  const m22 = cx * cy;
  return [
    m00 * sx, m10 * sx, m20 * sx, 0,
    m01 * sy, m11 * sy, m21 * sy, 0,
    m02 * sz, m12 * sz, m22 * sz, 0,
    position.x || 0, position.y || 0, position.z || 0, 1,
  ];
}

// La scatola di un gruppo, in coordinate locali al gruppo stesso.
//
// Le targhe non contano: sono un'insegna appesa a una stecca a novanta
// centimetri da terra, larga un metro, e contarle allargava il collider di mezzo
// metro da un lato solo — cioe' esattamente il muro d'aria che questa misura
// esiste per togliere. La stecca che le tiene conta, perche' e' un palo.
export function localBox(root) {
  const box = {
    x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity,
  };
  const walk = (node, parent) => {
    if (node.userData && node.userData.plaque) return;
    const matrix = multiply(parent, matrixOf(node));
    if (node.geometry) {
      const [hx, hy, hz] = geometryHalf(node.geometry);
      for (let corner = 0; corner < 8; corner += 1) {
        const lx = (corner & 1 ? 1 : -1) * hx;
        const ly = (corner & 2 ? 1 : -1) * hy;
        const lz = (corner & 4 ? 1 : -1) * hz;
        const x = matrix[0] * lx + matrix[4] * ly + matrix[8] * lz + matrix[12];
        const y = matrix[1] * lx + matrix[5] * ly + matrix[9] * lz + matrix[13];
        const z = matrix[2] * lx + matrix[6] * ly + matrix[10] * lz + matrix[14];
        box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
        box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
        box.z0 = Math.min(box.z0, z); box.z1 = Math.max(box.z1, z);
      }
    }
    (node.children || []).forEach((child) => walk(child, matrix));
  };
  walk(root, IDENTITY);
  return box;
}

// Le finte texture che i decoratori chiedono: non si disegnano, si misura.
const textureStub = () => ({
  repeat: { set() {} },
  offset: { set() {} },
  wrapS: 0,
  wrapT: 0,
  needsUpdate: false,
});

// Le dipendenze di `makePropBuilder` che non c'entrano con l'ingombro: materiali
// condivisi, registri delle animazioni, targhe. Stanno qui, in un posto solo,
// perche' il generatore e il controllo devono costruire i pezzi allo stesso
// modo, se no il numero misurato la' non e' quello scritto qua.
function builderContext(THREE) {
  const plain = new Proxy({}, { get: () => new THREE.MeshLambertMaterial({ color: 0x888888 }) });
  return {
    THREE,
    scene: { add() {} },
    materials: plain,
    signMeshes: [],
    rainMaps: [],
    addSpineRow() {},
    neonTexture: textureStub,
    sleeveTexture: textureStub,
    streetTexture: textureStub,
    plaque() {
      const group = new THREE.Group();
      const back = new THREE.Mesh(new THREE.BoxGeometry(1, 0.36, 0.02), new THREE.MeshLambertMaterial({}));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.36), new THREE.MeshBasicMaterial({}));
      face.position.set(0, 0, 0.012);
      group.add(back);
      group.add(face);
      // Come in `scene.js`: la targa si riconosce da qui, e chi misura la salta.
      group.userData.plaque = { face, back };
      return group;
    },
    statueScale: 1,
    loadModel: null,
  };
}

// Un arredo usa il nome del disco nel suo testo solo per le targhe: un titolo
// qualunque va bene per misurare una targa, che ha una misura fissa.
const FIXTURE = {
  text: 'Measured prop', year: 2020, color: 0x808080, yaw: 0, x: 0, z: 0, model: null,
};

// La misura arrotondata al centimetro sopra: un collider che contiene il legno
// e' un muro d'aria massimo di un centimetro, un collider che lo taglia e'
// un pezzo di arredo che si attraversa.
const roundUpTo = (value) => Math.ceil(value / 0.01 - 1e-6) * 0.01;
const roundDownTo = (value) => Math.floor(value / 0.01 + 1e-6) * 0.01;

export async function measurePropBoxes() {
  const THREE = installFakeThree();
  const [{ makePropBuilder }, world] = await Promise.all([
    import('../js/station/decor.js'),
    import('../js/station/world.js'),
  ]);
  const buildProp = makePropBuilder(builderContext(THREE));
  const boxes = {};
  Object.keys(world.PROP_SIZES).sort().forEach((kind) => {
    const size = world.PROP_SIZES[kind];
    const group = buildProp({
      ...FIXTURE,
      kind,
      width: size.width,
      depth: size.depth,
      height: size.height,
      y: size.y ?? 0,
    });
    const box = localBox(group);
    if (!Number.isFinite(box.x0)) return;
    const width = box.x1 - box.x0;
    const depth = box.z1 - box.z0;
    // Un arredo puo' essere un foglio: 2 centimetri di fondo, non zero, se no
    // il collider non c'e' e la pila di dischi si attraversa.
    boxes[kind] = {
      x0: roundDownTo(box.x0),
      x1: roundUpTo(Math.max(box.x1, box.x0 + 0.02)),
      z0: roundDownTo(box.z0),
      z1: roundUpTo(Math.max(box.z1, box.z0 + 0.02)),
      width: roundUpTo(width),
      depth: roundUpTo(depth),
    };
  });
  return boxes;
}

// Il file generato: una riga per arredo, in ordine alfabetico, cosi' il diff di
// un arredo nuovo si legge a colpo d'occhio.
export function renderBoundsFile(boxes) {
  const lines = Object.keys(boxes).sort().map((kind) => {
    const b = boxes[kind];
    const cell = (value) => (value === 0 ? '0' : value.toFixed(2).replace(/0$/, ''));
    return `  ${kind}: { x0: ${cell(b.x0)}, x1: ${cell(b.x1)}, z0: ${cell(b.z0)}, z1: ${cell(b.z1)} },`;
  });
  return `// Generato da \`npm run bounds\`. Non si scrive a mano: la misura viene da
// \`decor.js\` costruito e misurato con three finto, e \`npm run check\` rifa' la
// misura e si lamenta se questo file non e' piu' d'accordo.
//
// A cosa serve. \`SIZES\` in \`world.js\` dice come e' disegnato un arredo: e'
// quello che il decoratore riceve e che decide le proporzioni. Questa tabella
// dice quanto spazio occupa davvero, e da adesso e' l'unica cosa che decide i
// collider e la distanza fra due arredi. Prima erano la stessa misura, e per
// questo c'erano muri d'aria intorno a un bidone alto quarantotto centimetri e
// casse larghe due metri e mezzo infilate in una nicchia da uno e trentacinque.
//
// La scatola e' locale e non simmetrica: x0/x1 sono i bordi veri rispetto al
// centro dell'arredo, quindi un rastrello con il manico da una parte ruota
// attorno al suo perno e non al centro del suo ingombro.
export const PROP_BOUNDS = {
${lines.join('\n')}
};
`;
}
