// I pezzi di una mano: ellissoidi per palmo, dorso e nocche, falangi su un arco
// per le dita. Nessuna scatola. Una mano di scatole a trenta centimetri dalla
// camera e' un blocco di legno, e a 320x240 si vede subito: ogni faccia e' alta
// decine di pixel e nessuna e' curva. Da qui viene tutto quello che si vede
// della torcia.
//
// Niente three.js importato qui dentro: il modulo riceve THREE, come
// `flashlight.js` e `ipod.js`, cosi' si puo' far girare in Node con il finto
// three dell'harness senza browser.

// Un ellissoide: una sfera unitaria scalata. Costa sedici spicchi e dodici
// paralleli, cioe' niente, e al posto di uno spigolo c'e' una curva.
export function ellipsoid(THREE, material, options = {}) {
  const {
    x = 0, y = 0, z = 0, sx = 0.01, sy = 0.01, sz = 0.01, rotation = null, segments = 16,
  } = options;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, segments, Math.max(8, Math.round(segments * 0.75))),
    material,
  );
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  return mesh;
}

// Una falange fra due punti, con i due raggi diversi: un dito si assottiglia
// verso la punta. `plane` serve a scegliere la rotazione giusta, perche' la
// canna di un cilindro nasce lungo y e va coricata sul piano del dito.
//   'xy'  dita che si arrotolano attorno a una canna orizzontale (la torcia)
//   'xz'  dita che afferrano il bordo verticale di una lastra (l'iPod)
function phalanx(THREE, material, from, to, radiusFrom, radiusTo, plane, segments) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  // Un filo di sovrapposizione alla lunghezza: fra due falangi non deve
  // comparire una fessura, se no il dito sembra spezzato in tre pezzi.
  const length = Math.hypot(dx, dy, dz) * 1.06;
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTo, radiusFrom, length, segments),
    material,
  );
  mesh.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  if (plane === 'xz') {
    // Nel piano x-z il cilindro si corica prima su x (rotazione di 90 gradi
    // attorno a z) e poi gira attorno a y fino all'angolo del dito.
    mesh.rotation.set(0, Math.atan2(dz, -dx), Math.PI / 2);
  } else {
    mesh.rotation.set(0, 0, Math.atan2(dy, dx) - Math.PI / 2);
  }
  return mesh;
}

// Un dito intero: le falangi sugli angoli dati, piu' una sfera su ogni giuntura.
// L'arco e' il modo piu' breve per dire "si arrotola attorno a quello che
// stringe": gli angoli sono in radianti, misurati sul piano scelto, e il centro
// dell'arco e' l'asse di quello che la mano afferra.
export function curledFinger(THREE, options = {}) {
  const {
    material,
    jointMaterial = material,
    plane = 'xy',
    fixed = 0,
    centre = [0, 0],
    radius,
    angles = [],
    radii = [],
    segments = 10,
    jointSegments = 10,
    joints = true,
  } = options;
  const group = new THREE.Group();
  const point = (angle, reach = radius) => {
    const u = centre[0] + Math.cos(angle) * reach;
    const v = centre[1] + Math.sin(angle) * reach;
    return plane === 'xy' ? [u, v, fixed] : [u, fixed, v];
  };
  for (let i = 0; i + 1 < angles.length; i += 1) {
    const from = point(angles[i]);
    const to = point(angles[i + 1]);
    const near = radii[i] ?? radii[radii.length - 1] ?? 0.006;
    const far = radii[i + 1] ?? near;
    group.add(phalanx(THREE, material, from, to, near, far, plane, segments));
  }
  if (joints) {
    angles.forEach((angle, i) => {
      const near = radii[i] ?? radii[radii.length - 1] ?? 0.006;
      const previous = radii[i - 1] ?? near;
      // La nocca e' poco piu' grossa della falange che ci arriva: se e' uguale
      // resta un gradino, se e' troppo diventa una collana di perle.
      const blob = Math.max(near, previous) * 1.08;
      const at = point(angle);
      group.add(ellipsoid(THREE, jointMaterial, {
        x: at[0], y: at[1], z: at[2], sx: blob, sy: blob, sz: blob, segments: jointSegments,
      }));
    });
  }
  return group;
}

// Quante facce, e di che tipo: e' il numero che dice se una mano e' ancora fatta
// di scatole. Lo legge l'harness, non il gioco.
export function handStats(group) {
  const stats = { meshes: 0, boxes: 0, spheres: 0, cylinders: 0, other: 0, minSegments: Infinity };
  const visit = (node) => {
    (node.children || []).forEach((child) => {
      const shape = child.geometry && child.geometry.shape;
      const args = (child.geometry && child.geometry.args) || [];
      if (shape) {
        stats.meshes += 1;
        if (shape === 'BoxGeometry') stats.boxes += 1;
        else if (shape === 'SphereGeometry') {
          stats.spheres += 1;
          stats.minSegments = Math.min(stats.minSegments, args[1] || 0);
        } else if (shape === 'CylinderGeometry') {
          stats.cylinders += 1;
          stats.minSegments = Math.min(stats.minSegments, args[3] || 0);
        } else stats.other += 1;
      }
      visit(child);
    });
  };
  visit(group);
  if (stats.minSegments === Infinity) stats.minSegments = 0;
  return stats;
}
