// Gli arredi delle stanze, uno per tipo. Stanno in un modulo loro e non dentro
// scene.js per una ragione pratica: la scena e' gia' il file piu' lungo del
// progetto, e un arredo nuovo non deve costringere a rileggere i muri.
//
// Il modulo non conosce la pianta: riceve dal chiamante quello che serve, cioe'
// THREE, la scena, i materiali condivisi, i due registri che animano insegne e
// vetrine, la funzione che disegna una targa e il fattore della statua.
import { modelUrlFor } from './remote.js';
import { createGeometryCache } from './geometry.js';

export function makePropBuilder(ctx) {
  const {
    THREE, scene, materials, signMeshes, rainMaps, addSpineRow,
    neonTexture, sleeveTexture, streetTexture, plaque, statueScale,
  } = ctx;


  // Le geometrie si chiedono qui, per misura: due sedie identiche in due stanze
  // diverse sono la stessa scatola, non due. Vedi geometry.js.
  const geo = createGeometryCache(THREE);

  // Il materiale di un pezzo pieno, uno per colore: due gambe di sedia grigie in
  // due stanze diverse sono lo stesso materiale. Non si condivide niente che
  // venga toccato dopo — le insegne hanno il loro, perche' sfarfallano una per
  // una, e i pannelli dipinti pure.
  const plainMaterials = new Map();
  const M = (color) => {
    const key = String(color);
    const hit = plainMaterials.get(key);
    if (hit) return hit;
    const material = new THREE.MeshLambertMaterial({ color });
    plainMaterials.set(key, material);
    return material;
  };

  // Scala un modello GLB dentro l'ingombro dell'arredo (w x h x d) e lo
  // appoggia a terra al centro del gruppo: le proporzioni restano del
  // modello, il volume no.
  const fitModel = (obj, group, w, d, h) => {
    const inner = new THREE.Group();
    inner.add(obj);
    const box = new THREE.Box3().setFromObject(inner);
    const sx = box.max.x - box.min.x || 1;
    const sy = box.max.y - box.min.y || 1;
    const sz = box.max.z - box.min.z || 1;
    const s = Math.min(w / sx, d / sz, (h > 0 ? h : sy) / sy);
    inner.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(inner);
    const center = box2.getCenter(new THREE.Vector3());
    inner.position.set(-center.x, -box2.min.y, -center.z);
    while (group.children.length) group.remove(group.children[0]);
    group.add(inner);
  };

  // Un pannello si guarda da due lati. Prima erano lastre a una faccia sola, e
  // succedevano due cose nello stesso pezzo di geometria: superata di fianco la
  // lastra spariva, e messa una faccia anche di dietro il testo si sarebbe letto
  // allo specchio. Qui davanti c'e' la figura illuminata, dietro il fondo scuro
  // del pannello: nessuna faccia invisibile, nessun testo rovesciato.
  const panelPair = (width, height, map, options = {}) => {
    const group = new THREE.Group();
    const front = new THREE.Mesh(
      geo.plane(width, height),
      new THREE.MeshBasicMaterial({
        map,
        transparent: options.transparent !== false,
        blending: options.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: !options.additive,
      }),
    );
    front.position.z = 0.022;
    if (options.userData) Object.assign(front.userData, options.userData);
    group.add(front);
    const back = new THREE.Mesh(
      geo.plane(width, height),
      new THREE.MeshBasicMaterial({ color: options.back === undefined ? 0x120e18 : options.back }),
    );
    back.rotation.y = Math.PI;
    back.position.z = -0.022;
    back.userData.panelBack = true;
    group.add(back);
    group.userData.panel = { front, back };
    return group;
  };

  // Ogni oggetto assurdo porta la sua targa su una stecca: la stecca la tiene
  // attaccata a terra, la targa dice perche' e' li'. Senza la stecca la lastra
  // resterebbe appesa per aria, e il banco di prova ha ragione a lamentarsene.
  const label = (group, text, x = -0.7, height = 0.9) => {
    const post = new THREE.Mesh(geo.cylinder(0.022, 0.022, height, 5), materials.metal);
    post.position.set(x, height / 2, 0.06);
    group.add(post);
    const plate = plaque(text);
    plate.position.set(x, height, 0.06);
    group.add(plate);
    return plate;
  };

function buildProp(prop) {
  const group = new THREE.Group();
  group.position.set(prop.x, prop.y, prop.z);
  group.rotation.y = prop.yaw;
  // Chi e' questo gruppo, per chi lo guarda da fuori: i test misurano gli
  // ingombri veri e si accorgono di un arredo che vola.
  group.userData.prop = { kind: prop.kind, room: prop.room, x: prop.x, y: prop.y, z: prop.z };
  const { width: w, depth: d, height: h } = prop;
  const accent = prop.color;

  if (prop.kind === 'records') {
    // Cassa aperta: fondo, spalle, schienale e un labbro davanti. I dischi
    // stanno dentro, in tre file, e si vedono di taglio. Prima erano una
    // scatola chiusa con i dorsi disegnati 15 cm sopra il coperchio.
    const bottom = new THREE.Mesh(geo.box(w, 0.08, d), materials.wood);
    bottom.position.y = 0.04;
    group.add(bottom);
    const back = new THREE.Mesh(geo.box(w, h, 0.05), materials.wood);
    back.position.set(0, h / 2, -d / 2 + 0.025);
    group.add(back);
    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(geo.box(0.05, h, d), materials.wood);
      cheek.position.set(side * (w / 2 - 0.025), h / 2, 0);
      group.add(cheek);
    });
    const lip = new THREE.Mesh(geo.box(w, 0.14, 0.04), materials.wood);
    lip.position.set(0, h - 0.07, d / 2 - 0.02);
    group.add(lip);
    [0.3, 0.52, 0.74].forEach((level) => {
      const divider = new THREE.Mesh(geo.box(w - 0.1, 0.02, d - 0.08), materials.metal);
      divider.position.set(0, level - 0.16, 0);
      group.add(divider);
      addSpineRow(prop.x, prop.z, prop.yaw, w - 0.16, level, accent);
    });
    const trim = new THREE.Mesh(
      geo.box(w, 0.02, 0.02),
      new THREE.MeshBasicMaterial({ color: accent }),
    );
    trim.position.set(0, h - 0.005, d / 2 + 0.01);
    group.add(trim);
  } else if (prop.kind === 'desk') {
    const top = new THREE.Mesh(geo.box(w, 0.06, d), materials.metal);
    top.position.y = h;
    group.add(top);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const leg = new THREE.Mesh(geo.box(0.05, h, 0.05), materials.dark);
      leg.position.set(sx * (w / 2 - 0.08), h / 2, sz * (d / 2 - 0.08));
      group.add(leg);
    });
  } else if (prop.kind === 'sign') {
    // La targa delle porte e le insegne: due facce, e la faccia di dietro e' il
    // fondo del pannello. Il testo si ridisegna sulla faccia davanti (vedi
    // `paintSign` in scene.js).
    const sign = panelPair(w, h, neonTexture(prop.text || SHOP.name, accent), {
      transparent: true,
      additive: true,
      userData: {
        phase: signMeshes.length * 2.1,
        // Le targhe delle porte sanno smentirsi: `plate` porta il testo da
        // lontano e quello da vicino, e la scena ridisegna la texture quando ci
        // si avvicina.
        plate: prop.plate || null,
        exit: prop.exit || null,
      },
    });
    signMeshes.push(sign.userData.panel.front);
    group.add(sign);
  } else if (prop.kind === 'sleeve') {
    // La busta del disco appesa al muro. E' un pannello opaco, non un'insegna:
    // la copertina si guarda, non si illumina. La cornice dietro serve a dare
    // spessore, altrimenti sul muro e' un adesivo, e un adesivo grande un metro
    // e mezzo si vede subito che non e' un oggetto.
    // Il pannello si appende: `y` e' dove comincia la busta, non dove sta il suo
    // centro. Prima il centro stava a 1,5 metri, quindi la copertina scendeva
    // fino a novantacinque centimetri da terra e un'inquadratura che la
    // puntava a occhio la mostrava mezza fuori dal quadro.
    const hung = new THREE.Group();
    hung.position.y = h / 2;
    group.add(hung);
    const sleeve = panelPair(w, h, sleeveTexture(prop.text, prop.cover), { transparent: false, back: 0x0d0a10 });
    hung.add(sleeve);
    const frame = new THREE.Mesh(geo.box(w + 0.05, h + 0.05, 0.03), materials.dark);
    frame.position.z = -0.026;
    hung.add(frame);
    // La numerazione della parte, in un angolo: "2/3" come il lato di un disco.
    // Solo per le suite, che sono l'unico caso in cui due stanze hanno la stessa
    // copertina e vanno distinte.
    if (prop.parts > 1) {
      const mark = plaque(`${prop.part + 1}/${prop.parts}`);
      mark.position.set(w / 2 - 0.16, -h / 2 + 0.1, 0.05);
      mark.scale.setScalar(0.55);
      hung.add(mark);
    }
  } else if (prop.kind === 'window') {
    const map = streetTexture();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, w / 3.2), 1);
    rainMaps.push(map);
    const glass = new THREE.Mesh(
      geo.plane(w, h),
      new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }),
    );
    glass.position.z = 0.028;
    group.add(glass);
    // La cornice e' quattro barre intorno al vetro, non una lastra piena piu'
    // grande di lui: la lastra stava davanti al vetro e lo copriva, quindi la
    // finestra era un rettangolo nero con un bordo, e la strada che ci sta
    // dietro non si e' mai vista in nessuna partita.
    const bar = 0.08;
    [
      [w + 0.16, bar, 0, h / 2 + bar / 2],
      [w + 0.16, bar, 0, -h / 2 - bar / 2],
      [bar, h + 0.16, -w / 2 - bar / 2, 0],
      [bar, h + 0.16, w / 2 + bar / 2, 0],
    ].forEach(([bw, bh, bx, by]) => {
      const rim = new THREE.Mesh(geo.box(bw, bh, 0.06), materials.dark);
      rim.position.set(bx, by, 0);
      group.add(rim);
    });
  } else if (prop.kind === 'pillar') {
    const box = new THREE.Mesh(geo.box(w, h, d), new THREE.MeshLambertMaterial({ color: prop.color }));
    box.position.y = h / 2;
    group.add(box);
  } else if (prop.kind === 'skylight') {
    const light = new THREE.Mesh(
      geo.plane(w, d),
      new THREE.MeshBasicMaterial({ color: 0xe8fbff }),
    );
    light.rotation.x = Math.PI / 2;
    light.position.y = -0.02;
    group.add(light);
  } else if (prop.kind === 'puddle') {
    const mesh = new THREE.Mesh(geo.circle(w / 2, 9), new THREE.MeshLambertMaterial({ color: 0x1d2a33 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(1, d / w, 1);
    mesh.position.y = 0.012;
    group.add(mesh);
  } else if (prop.kind === 'shutter') {
    const box = new THREE.Mesh(geo.box(w, h, 0.08), new THREE.MeshLambertMaterial({ color: 0x8f8f8f }));
    group.add(box);
    for (let i = 0; i < 8; i += 1) {
      const rib = new THREE.Mesh(geo.box(w - 0.08, 0.04, 0.02), materials.dark);
      rib.position.set(0, -h / 2 + 0.2 + i * (h / 9), 0.06);
      group.add(rib);
    }
  } else if (prop.kind === 'plant') {
    const pot = new THREE.Mesh(geo.box(w, 0.36, d), materials.dark);
    pot.position.y = 0.18;
    group.add(pot);
    // Il fusto: senza, la chioma restava sette centimetri sopra il bordo del
    // vaso e sembrava appoggiata all'aria.
    const stemTop = h * 0.75;
    const stem = new THREE.Mesh(geo.cylinder(w * 0.05, w * 0.07, stemTop - 0.3, 6), materials.wood);
    stem.position.y = (stemTop + 0.3) / 2;
    group.add(stem);
    const leaves = new THREE.Mesh(geo.sphere(w * 0.55, 6, 5), materials.green);
    leaves.position.y = stemTop;
    leaves.scale.y = 1.4;
    group.add(leaves);
  } else if (prop.kind === 'bench') {
    const seat = new THREE.Mesh(geo.box(w, 0.12, d), materials.wood);
    seat.position.y = h;
    group.add(seat);
    [[-1], [1]].forEach(([sx]) => {
      const leg = new THREE.Mesh(geo.box(0.1, h, d * 0.8), materials.metal);
      leg.position.set(sx * (w / 2 - 0.16), h / 2, 0);
      group.add(leg);
    });
  } else if (prop.kind === 'locker') {
    const box = new THREE.Mesh(geo.box(w, h, d), new THREE.MeshLambertMaterial({ color: 0x5c6470 }));
    box.position.y = h / 2;
    group.add(box);
    for (let i = 1; i < 4; i += 1) {
      const line = new THREE.Mesh(geo.box(0.02, h - 0.1, 0.02), materials.dark);
      line.position.set(-w / 2 + (i * w) / 4, h / 2, d / 2 + 0.005);
      group.add(line);
    }
  } else if (prop.kind === 'car') {
    const body = new THREE.Mesh(geo.box(w, 0.62, d), new THREE.MeshLambertMaterial({ color: 0x3c3f46 }));
    body.position.y = 0.48;
    group.add(body);
    const cabin = new THREE.Mesh(geo.box(w * 0.55, 0.5, d * 0.9), materials.dark);
    cabin.position.set(-w * 0.06, 0.98, 0);
    group.add(cabin);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const wheel = new THREE.Mesh(geo.cylinder(0.28, 0.28, 0.18, 8), materials.dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * (w / 2 - 0.5), 0.28, sz * (d / 2));
      group.add(wheel);
    });
  } else if (prop.kind === 'bed') {
    // Letto d'ospedale: telaio, materasso e cuscino. Se il modello GLB arriva
    // lo rimpiazza dentro lo stesso ingombro, questa resta la forma di riserva.
    const frame = new THREE.Mesh(geo.box(w, 0.2, d), new THREE.MeshLambertMaterial({ color: 0x9aa3ad }));
    frame.position.y = 0.24;
    group.add(frame);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const leg = new THREE.Mesh(geo.cylinder(0.04, 0.04, 0.14, 6), materials.metal);
      leg.position.set(sx * (w / 2 - 0.06), 0.07, sz * (d / 2 - 0.06));
      group.add(leg);
    });
    const mattress = new THREE.Mesh(geo.box(w - 0.12, 0.18, d - 0.1), new THREE.MeshLambertMaterial({ color: 0xd8d5c8 }));
    mattress.position.y = 0.43;
    group.add(mattress);
    const blanket = new THREE.Mesh(geo.box(w - 0.16, 0.06, d * 0.62), new THREE.MeshLambertMaterial({ color: 0x7fa8b8 }));
    blanket.position.set(0.04, 0.53, d * 0.17);
    group.add(blanket);
    const headboard = new THREE.Mesh(geo.box(0.07, h + 0.3, d), new THREE.MeshLambertMaterial({ color: 0x9aa3ad }));
    headboard.position.set(-w / 2 + 0.035, (h + 0.3) / 2, 0);
    group.add(headboard);
    const pillow = new THREE.Mesh(geo.box(0.32, 0.1, d - 0.34), new THREE.MeshLambertMaterial({ color: 0xf0ede2 }));
    pillow.position.set(-w / 2 + 0.3, 0.55, 0);
    group.add(pillow);
  } else if (prop.kind === 'wheelchair') {
    // Carrozzina: due ruote grandi ai lati, due piccole devant, seduta e schienale.
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x707a86 });
    [[-1], [1]].forEach(([sx]) => {
      const wheel = new THREE.Mesh(geo.cylinder(0.3, 0.3, 0.05, 10), materials.dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * (w / 2 - 0.02), 0.3, 0);
      group.add(wheel);
      const rim = new THREE.Mesh(geo.torus(0.3, 0.02, 5, 12), frameMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.copy(wheel.position);
      group.add(rim);
      const handle = new THREE.Mesh(geo.cylinder(0.025, 0.025, 0.22, 6), frameMat);
      handle.rotation.x = Math.PI / 2 - 0.35;
      handle.position.set(sx * (w / 2 - 0.1), h - 0.12, -d / 2 + 0.12);
      group.add(handle);
    });
    const seat = new THREE.Mesh(geo.box(w - 0.14, 0.06, d - 0.34), new THREE.MeshLambertMaterial({ color: 0x39404a }));
    seat.position.set(0, 0.52, d * 0.06);
    group.add(seat);
    const back = new THREE.Mesh(geo.box(w - 0.12, 0.5, 0.06), new THREE.MeshLambertMaterial({ color: 0x39404a }));
    back.position.set(0, 0.82, -d / 2 + 0.05);
    group.add(back);
    [[-1], [1]].forEach(([sx]) => {
      const caster = new THREE.Mesh(geo.cylinder(0.09, 0.09, 0.05, 8), materials.dark);
      caster.rotation.z = Math.PI / 2;
      caster.position.set(sx * 0.16, 0.09, d / 2 - 0.12);
      group.add(caster);
    });
  } else if (prop.kind === 'door') {
    const panel = new THREE.Mesh(geo.box(w, h, 0.06), new THREE.MeshLambertMaterial({ color: 0x2a2028 }));
    group.add(panel);
    const handle = new THREE.Mesh(geo.sphere(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    handle.position.set(w / 2 - 0.14, 0, 0.05);
    group.add(handle);
  } else if (prop.kind === 'seats') {
    // La seduta poggia su quattro gambe: prima erano tre gusci appesi a 39 cm
    // da terra, senza niente sotto, e si vedeva il pavimento passarci sotto.
    const seatY = h * 0.55;
    const seatBottom = seatY - 0.05;
    for (let i = 0; i < 3; i += 1) {
      const offset = -w / 3 + i * (w / 3);
      const seat = new THREE.Mesh(geo.box(w / 3 - 0.08, 0.1, d * 0.7), materials.metal);
      seat.position.set(offset, seatY, 0);
      group.add(seat);
      const back = new THREE.Mesh(geo.box(w / 3 - 0.08, h * 0.6, 0.08), materials.metal);
      back.position.set(offset, h * 0.85, -d * 0.3);
      back.rotation.x = -0.12;
      group.add(back);
      [-1, 1].forEach((sz) => {
        const leg = new THREE.Mesh(geo.box(0.07, seatBottom, 0.07), materials.dark);
        leg.position.set(offset, seatBottom / 2, sz * (d * 0.7 / 2 - 0.07));
        group.add(leg);
      });
    }
    // Longherina a terra: lega le tre sedute e chiude la fila.
    const rail = new THREE.Mesh(geo.box(w - 0.12, 0.06, 0.06), materials.dark);
    rail.position.set(0, 0.1, d * 0.7 / 2 - 0.07);
    group.add(rail);
  } else if (prop.kind === 'shelfRow') {
    const box = new THREE.Mesh(geo.box(w, h, d), new THREE.MeshLambertMaterial({ color: 0x6a6f76 }));
    box.position.y = h / 2;
    group.add(box);
    [0.4, 0.75].forEach((level) => {
      const board = new THREE.Mesh(geo.box(w - 0.1, 0.04, d + 0.16), materials.metal);
      board.position.y = h * level;
      group.add(board);
      addSpineRow(prop.x, prop.z, prop.yaw, w - 0.2, h * level + 0.16, accent);
    });
  } else if (prop.kind === 'freezer') {
    const box = new THREE.Mesh(geo.box(w, h, d), new THREE.MeshLambertMaterial({ color: 0x7d8488 }));
    box.position.y = h / 2;
    group.add(box);
    const lid = new THREE.Mesh(geo.plane(w - 0.1, d - 0.1), new THREE.MeshBasicMaterial({ color: 0xcfeaff }));
    lid.rotation.x = -Math.PI / 2;
    lid.position.y = h + 0.01;
    group.add(lid);
  } else if (prop.kind === 'cart') {
    const basket = new THREE.Mesh(geo.box(w, 0.4, d), new THREE.MeshLambertMaterial({ color: 0x8b8f95 }));
    basket.position.y = h * 0.7;
    group.add(basket);
    const handle = new THREE.Mesh(geo.box(w, 0.04, 0.04), materials.metal);
    handle.position.set(0, h, -d / 2);
    group.add(handle);
    // Il cestello era appeso sopra le ruote, con 34 cm di vuoto in mezzo: le
    // quattro aste lo legano al telaio, e due montanti reggono la maniglia.
    const basketBottom = h * 0.7 - 0.2;
    const basketTop = h * 0.7 + 0.2;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const post = new THREE.Mesh(geo.box(0.04, basketBottom - 0.1, 0.04), materials.dark);
      post.position.set(sx * (w / 2 - 0.06), (basketBottom + 0.1) / 2, sz * (d / 2 - 0.06));
      group.add(post);
    });
    [[-1], [1]].forEach(([sx]) => {
      const upright = new THREE.Mesh(geo.box(0.04, h - basketTop, 0.04), materials.metal);
      upright.position.set(sx * (w / 2 - 0.06), (h + basketTop) / 2, -d / 2);
      group.add(upright);
    });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const wheel = new THREE.Mesh(geo.cylinder(0.06, 0.06, 0.04, 6), materials.dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * (w / 2 - 0.06), 0.06, sz * (d / 2 - 0.06));
      group.add(wheel);
    });
  } else if (prop.kind === 'tree') {
    // Tronco storto e tre palle di chioma scure: a 320x240 un albero e' una
    // sagoma, e la sagoma basta a dire che si e' fuori.
    const trunk = new THREE.Mesh(geo.cylinder(w * 0.045, w * 0.075, h * 0.55, 6), materials.wood);
    trunk.position.y = h * 0.275;
    group.add(trunk);
    [[0, 0.62, 0, 1], [-0.16, 0.5, 0.1, 0.62], [0.18, 0.52, -0.08, 0.58]].forEach(([dx, up, dz, scale]) => {
      const crown = new THREE.Mesh(geo.sphere(w * 0.42 * scale, 6, 5), materials.green);
      crown.position.set(dx * w, h * up, dz * h);
      crown.scale.y = 0.85;
      group.add(crown);
    });
    // Qualche ramo basso: la chioma non deve galleggiare sul tronco.
    [[0.35, 0.42], [-0.3, 0.38]].forEach(([dx, up]) => {
      const branch = new THREE.Mesh(geo.box(w * 0.5, 0.06, 0.06), materials.wood);
      branch.position.set(dx * w * 0.4, h * up, 0);
      branch.rotation.z = dx > 0 ? 0.5 : -0.5;
      group.add(branch);
    });
  } else if (prop.kind === 'lamp') {
    // Lampione: palo, braccio, testa. La testa e' accesa, il palo no.
    const pole = new THREE.Mesh(geo.cylinder(0.06, 0.09, h, 6), materials.metal);
    pole.position.y = h / 2;
    group.add(pole);
    const head = new THREE.Mesh(geo.sphere(0.19, 7, 5), new THREE.MeshBasicMaterial({ color: accent }));
    head.position.y = h;
    group.add(head);
    const cap = new THREE.Mesh(geo.cylinder(0.26, 0.14, 0.14, 8, 1, true), materials.dark);
    cap.position.y = h + 0.12;
    group.add(cap);
    // Alone: un disco trasparente sotto la testa, che nella nebbia si vede
    // prima della testa stessa.
    const halo = new THREE.Mesh(
      geo.sphere(0.55, 8, 6),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.16, depthWrite: false }),
    );
    halo.position.y = h;
    group.add(halo);
    const base = new THREE.Mesh(geo.cylinder(0.16, 0.2, 0.22, 6), materials.dark);
    base.position.y = 0.11;
    group.add(base);
  } else if (prop.kind === 'hedge') {
    const body = new THREE.Mesh(geo.box(w, h, d), materials.green);
    body.position.y = h / 2;
    group.add(body);
    // Cimatura irregolare: tre blocchi piu' bassi sopra, sfalsati.
    for (let i = 0; i < 3; i += 1) {
      const lump = new THREE.Mesh(
        geo.box(w / 3.4, 0.16, d * 0.9),
        new THREE.MeshLambertMaterial({ color: 0x27512f }),
      );
      lump.position.set(-w / 3 + i * (w / 3), h + 0.04, (i % 2 ? 0.05 : -0.05));
      group.add(lump);
    }
  } else if (prop.kind === 'planter') {
    const box = new THREE.Mesh(geo.box(w, h * 0.8, d), new THREE.MeshLambertMaterial({ color: 0x585e66 }));
    box.position.y = h * 0.4;
    group.add(box);
    const soil = new THREE.Mesh(geo.plane(w * 0.86, d * 0.86), new THREE.MeshLambertMaterial({ color: 0x1d1a17 }));
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = h * 0.8 + 0.005;
    group.add(soil);
    const bush = new THREE.Mesh(geo.sphere(w * 0.3, 6, 4), materials.green);
    bush.position.y = h * 0.8 + w * 0.24;
    bush.scale.y = 0.8;
    group.add(bush);
  } else if (prop.kind === 'gateSeats') {
    // Tre sedute affiancate, la traversa sotto, i braccioli a dividere. La
    // seduta e' larga sei metri perche' in aeroporto si aspetta in fila.
    const rail = new THREE.Mesh(geo.box(w - 0.3, 0.34, d * 0.5), materials.metal);
    rail.position.y = 0.17;
    group.add(rail);
    const seat = new THREE.Mesh(geo.box(w, 0.16, d), new THREE.MeshLambertMaterial({ color: 0x2b3a44 }));
    seat.position.y = 0.42;
    group.add(seat);
    const back = new THREE.Mesh(geo.box(w, 0.35, 0.12), new THREE.MeshLambertMaterial({ color: 0x2b3a44 }));
    back.position.set(0, 0.675, -d / 2 + 0.06);
    group.add(back);
    [-1, 0, 1].forEach((which) => {
      const arm = new THREE.Mesh(geo.box(0.1, 0.26, d * 0.9), materials.metal);
      arm.position.set(which * (w / 2 - 0.08), 0.55, 0.02);
      group.add(arm);
    });
  } else if (prop.kind === 'board') {
    // Il tabellone delle partenze: pannello nero, due file di righe chiare, e
    // una riga sola accesa. Non c'e' testo: a 320x240 sarebbe illeggibile, e
    // quello che deve dire lo dice la forma.
    const panel = new THREE.Mesh(geo.box(w, h, 0.06), materials.dark);
    group.add(panel);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const lit = row === 0 && col === 0;
        const line = new THREE.Mesh(
          geo.plane(w * 0.24, 0.09),
          new THREE.MeshBasicMaterial({
            color: lit ? 0xffd166 : 0x2f6f5f, transparent: true, opacity: lit ? 1 : 0.8,
            side: THREE.DoubleSide,
          }),
        );
        line.position.set(-w * 0.3 + col * w * 0.3, 0.34 - row * 0.42, 0.04);
        group.add(line);
      }
    }
  } else if (prop.kind === 'gateDoor') {
    // La porta d'imbarco: telaio, vetro smerigliato, e la striscia di gomma
    // bassa che c'e' in tutti gli aeroporti.
    const post = new THREE.MeshLambertMaterial({ color: 0x9aa4a8 });
    [-1, 1].forEach((side) => {
      const jamb = new THREE.Mesh(geo.box(0.14, h, d), post);
      jamb.position.set(side * (w / 2 - 0.07), 0, 0);
      group.add(jamb);
    });
    const head = new THREE.Mesh(geo.box(w, 0.14, d), post);
    head.position.set(0, h / 2 - 0.07, 0);
    group.add(head);
    const glassPanel = new THREE.Mesh(
      geo.plane(w - 0.34, h - 0.3),
      new THREE.MeshLambertMaterial({
        color: 0xcfe6ea, transparent: true, opacity: 0.4, side: THREE.DoubleSide,
      }),
    );
    glassPanel.position.z = 0.02;
    group.add(glassPanel);
    const seal = new THREE.Mesh(geo.box(w - 0.2, 0.12, d), materials.dark);
    seal.position.set(0, -h / 2 + 0.06, 0);
    group.add(seal);
  } else if (prop.kind === 'column') {
    // La colonna: base, fusto, capitello. Arriva al soffitto, ed e' l'unico
    // arredo che lo fa: e' quello che fa leggere una navata.
    // Base e capitello stanno DENTRO la misura dichiarata: prima sporgevano di
    // tredici centimetri per lato, la colonna vera era 1,36 invece di 1,10, e
    // nella navata il banco lungo quattro metri le finiva addosso — tre banchi
    // su sei sparivano per un plinto. Il profilo resta (fusto snello, base e
    // capitello pieni), ma e' la misura dichiarata a dettarlo.
    const stone = new THREE.MeshLambertMaterial({ color: 0xb8b0a2 });
    const base = new THREE.Mesh(geo.box(w, 0.32, d), stone);
    base.position.y = 0.16;
    group.add(base);
    const shaft = new THREE.Mesh(geo.box(w * 0.82, h - 0.6, d * 0.82), stone);
    shaft.position.y = h / 2;
    group.add(shaft);
    const capital = new THREE.Mesh(geo.box(w * 0.94, 0.28, d * 0.94), stone);
    capital.position.y = h - 0.14;
    group.add(capital);
  } else if (prop.kind === 'pew') {
    // Il banco: seduta, schienale, gambe e inginocchiatoio. La panca vuota e'
    // quello che rende una chiesa una chiesa piu' di qualunque vetrata.
    const seat = new THREE.Mesh(geo.box(w, 0.12, d * 0.7), materials.wood);
    seat.position.y = 0.45;
    group.add(seat);
    const back = new THREE.Mesh(geo.box(w, 0.5, 0.1), materials.wood);
    back.position.set(0, 0.7, -d / 2 + 0.1);
    group.add(back);
    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(geo.box(0.1, 0.39, d * 0.6), materials.wood);
      leg.position.set(side * (w / 2 - 0.2), 0.195, 0);
      group.add(leg);
    });
    const kneeler = new THREE.Mesh(geo.box(w, 0.08, 0.2), materials.wood);
    kneeler.position.set(0, 0.15, d / 2 - 0.14);
    group.add(kneeler);
  } else if (prop.kind === 'stainedGlass') {
    // La vetrata: pannello diviso in quattro per sei riquadri, ognuno di un
    // colore, con le nervature scure fra l'uno e l'altro.
    const frame = new THREE.Mesh(geo.box(w, h, 0.06), materials.dark);
    group.add(frame);
    const panes = [0x8f3f6f, 0x2f5f9f, 0x2f8f6f, 0xbf8f2f, 0x7f3f8f, 0x3f6fbf];
    for (let row = 0; row < 6; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const pw = (w - 0.3) / 4;
        const ph = (h - 0.3) / 6;
        const pane = new THREE.Mesh(
          geo.plane(pw - 0.04, ph - 0.04),
          new THREE.MeshBasicMaterial({
            color: panes[(row * 4 + col) % panes.length],
            side: THREE.DoubleSide,
          }),
        );
        pane.position.set(-w / 2 + 0.15 + pw / 2 + col * pw, h / 2 - 0.15 - ph / 2 - row * ph, 0.04);
        group.add(pane);
      }
    }
  } else if (prop.kind === 'altar') {
    // L'altare: blocco, tovaglia, e due ceri. E' il punto in fondo alla
    // navata, e da lontano deve leggersi come un volume bianco.
    const base = new THREE.Mesh(geo.box(w, 1.0, d), new THREE.MeshLambertMaterial({ color: 0x6f6455 }));
    base.position.y = 0.5;
    group.add(base);
    const slab = new THREE.Mesh(geo.box(w + 0.16, 0.1, d + 0.16), new THREE.MeshLambertMaterial({ color: 0xd9d2c4 }));
    slab.position.y = 1.05;
    group.add(slab);
    const cloth = new THREE.Mesh(geo.box(w * 0.9, 0.24, d + 0.04), new THREE.MeshLambertMaterial({ color: 0xe8e2d4 }));
    cloth.position.y = 0.9;
    group.add(cloth);
    [-0.3, 0.3].forEach((side) => {
      const stick = new THREE.Mesh(geo.cylinder(0.035, 0.04, 0.34, 5), new THREE.MeshLambertMaterial({ color: 0xe8e2d4 }));
      stick.position.set(side * w, 1.27, 0);
      group.add(stick);
    });
  } else if (prop.kind === 'candle') {
    // Un cero su un piedistallo: la fiamma e' una sfera piccola, accesa.
    const foot = new THREE.Mesh(geo.cylinder(0.2, 0.24, 0.14, 8), materials.metal);
    foot.position.y = 0.07;
    group.add(foot);
    const stem = new THREE.Mesh(geo.cylinder(0.05, 0.06, 0.92, 6), materials.metal);
    stem.position.y = 0.62;
    group.add(stem);
    const cup = new THREE.Mesh(geo.cylinder(0.15, 0.09, 0.12, 8), materials.metal);
    cup.position.y = 1.14;
    group.add(cup);
    const wax = new THREE.Mesh(geo.cylinder(0.05, 0.05, 0.16, 6), new THREE.MeshLambertMaterial({ color: 0xe6dbc8 }));
    wax.position.y = 1.28;
    group.add(wax);
    const flame = new THREE.Mesh(geo.sphere(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    flame.position.y = 1.38;
    group.add(flame);
  } else if (prop.kind === 'slide') {
    // Lo scivolo: quattro montanti, la piattaforma, il tetto e la discesa a
    // scalini. Tutto sovradimensionato, e tutto dentro le palline.
    const tower = new THREE.MeshLambertMaterial({ color: 0xd05a7a });
    const deck = new THREE.MeshLambertMaterial({ color: 0xf0c85a });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const post = new THREE.Mesh(geo.box(0.18, h * 0.8, 0.18), tower);
      post.position.set(sx * (w * 0.3), h * 0.4, sz * (d * 0.24) - d * 0.12);
      group.add(post);
    });
    const platform = new THREE.Mesh(geo.box(w * 0.62, 0.16, d * 0.48), deck);
    platform.position.set(0, h * 0.46, -d * 0.14);
    group.add(platform);
    const roof = new THREE.Mesh(geo.box(w * 0.7, 0.16, d * 0.54), tower);
    roof.position.set(0, h * 0.8, -d * 0.14);
    group.add(roof);
    // La discesa: quattordici scalini che scendono verso +z, ognuno un filo
    // piu' basso del precedente. Con una rampa sola si vedeva un piano
    // inclinato, non uno scivolo.
    const steps = 14;
    for (let i = 0; i < steps; i += 1) {
      const t = i / (steps - 1);
      const step = new THREE.Mesh(geo.box(w * 0.5, 0.14, d * 0.033 + 0.04), deck);
      step.position.set(0, h * 0.46 - t * (h * 0.40), -d * 0.14 + d * 0.28 + t * d * 0.24);
      group.add(step);
    }
  } else if (prop.kind === 'climbingFrame') {
    // La struttura da arrampicata: quattro montanti, le traverse, il tetto a
    // punta. Dentro le palline ci si entra, non ci si passa davanti.
    const pipe = new THREE.MeshLambertMaterial({ color: 0x4f7fd0 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const post = new THREE.Mesh(geo.box(0.16, h * 0.86, 0.16), pipe);
      post.position.set(sx * (w / 2 - 0.1), h * 0.43, sz * (d / 2 - 0.1));
      group.add(post);
    });
    for (let i = 0; i < 3; i += 1) {
      const bar = new THREE.Mesh(geo.box(w - 0.2, 0.1, 0.12), pipe);
      bar.position.set(0, h * 0.3 + i * h * 0.22, -d / 2 + 0.1);
      group.add(bar);
    }
    const top = new THREE.Mesh(geo.box(w * 0.9, 0.14, d * 0.9), new THREE.MeshLambertMaterial({ color: 0xf0c85a }));
    top.position.y = h * 0.86;
    group.add(top);
  } else if (prop.kind === 'softBlock') {
    // Il cubo morbido: due volumi, i colori dei parchi gioco.
    const big = new THREE.Mesh(geo.box(w, h * 0.72, d), new THREE.MeshLambertMaterial({ color: 0x6fd6a0 }));
    big.position.y = h * 0.36;
    group.add(big);
    const small = new THREE.Mesh(geo.box(w * 0.7, h * 0.28, d * 0.7), new THREE.MeshLambertMaterial({ color: 0xf0c85a }));
    small.position.y = h * 0.86;
    group.add(small);
  } else if (prop.kind === 'kiosk') {
    // Il chiosco in mezzo alla galleria: bancone, quattro montanti, tetto.
    const counter = new THREE.Mesh(geo.box(w, 1.0, d * 0.34), new THREE.MeshLambertMaterial({ color: 0x8d7f6a }));
    counter.position.set(0, 0.5, -d * 0.3);
    group.add(counter);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const post = new THREE.Mesh(geo.box(0.14, h, 0.14), materials.metal);
      post.position.set(sx * (w / 2 - 0.1), h / 2, sz * (d / 2 - 0.1));
      group.add(post);
    });
    const roof = new THREE.Mesh(geo.box(w, 0.18, d), new THREE.MeshLambertMaterial({ color: 0xc9c1ae }));
    roof.position.y = h - 0.09;
    group.add(roof);
  } else if (prop.kind === 'rakedBed') {
    // La sabbia rastrellata: una lastra bassa e le righe. Le righe sono
    // geometria, non texture, cosi' da vicino si vedono ancora.
    const sand = new THREE.Mesh(geo.box(w, h, d), new THREE.MeshLambertMaterial({ color: 0xbfae8f }));
    sand.position.y = h / 2;
    group.add(sand);
    const grooves = Math.floor(w / 0.34);
    for (let i = 0; i < grooves; i += 1) {
      const line = new THREE.Mesh(geo.box(0.05, 0.02, d * 0.92), new THREE.MeshLambertMaterial({ color: 0x8f8270 }));
      line.position.set(-w / 2 + 0.2 + i * 0.34, h + 0.01, 0);
      group.add(line);
    }
  } else if (prop.kind === 'stone') {
    // La pietra nel giardino zen: tre volumi sfalsati, il primo piu' basso.
    const rock = new THREE.MeshLambertMaterial({ color: 0x6b6b66 });
    const lower = new THREE.Mesh(geo.box(w, h * 0.42, d), rock);
    lower.position.y = h * 0.21;
    group.add(lower);
    const middle = new THREE.Mesh(geo.box(w * 0.72, h * 0.38, d * 0.76), rock);
    middle.position.y = h * 0.58;
    group.add(middle);
    const upper = new THREE.Mesh(geo.box(w * 0.44, h * 0.22, d * 0.46), rock);
    upper.position.y = h * 0.88;
    group.add(upper);
  } else if (prop.kind === 'lantern') {
    // La lanterna di pietra: piede, fusto, la luce dentro la cassa, il tetto.
    const stone = new THREE.MeshLambertMaterial({ color: 0x77756c });
    const foot = new THREE.Mesh(geo.cylinder(0.26, 0.3, 0.24, 8), stone);
    foot.position.y = 0.12;
    group.add(foot);
    const stem = new THREE.Mesh(geo.box(0.24, h * 0.52, 0.24), stone);
    stem.position.y = 0.24 + (h * 0.52) / 2;
    group.add(stem);
    const body = new THREE.Mesh(geo.box(0.5, 0.42, 0.5), new THREE.MeshLambertMaterial({ color: 0xf0e0b0 }));
    body.position.y = 1.37;
    group.add(body);
    const roofStone = new THREE.Mesh(geo.box(0.78, 0.2, 0.78), stone);
    roofStone.position.y = 1.68;
    group.add(roofStone);
    const cap = new THREE.Mesh(geo.sphere(0.09, 6, 4), stone);
    cap.position.y = 1.83;
    group.add(cap);
  }

  // ---------------------------------------------------------------- i salotti
  else if (prop.kind === 'armchair') {
    // La poltrona a schienale alto: gambe sottili e spalliera che arriva oltre
    // la testa di chi si siede. Non e' una sedia comoda, e' una sagoma: nella
    // stanza rossa le poltrone si riconoscono controluce, prima di capire che
    // cosa sono. Quattro pezzi soli (seduta, schienale, due braccioli) e il
    // legno a vista sul bordo, perche' e' il contrasto fra il velluto scuro e il
    // legno chiaro a farla leggere come un mobile e non come un blocco.
    const fabric = new THREE.MeshLambertMaterial({ color: 0x3c1a20 });
    const frameWood = new THREE.MeshLambertMaterial({ color: 0x5a4536 });
    const seat = new THREE.Mesh(geo.box(w, 0.22, d * 0.86), fabric);
    seat.position.y = 0.46;
    group.add(seat);
    const cushion = new THREE.Mesh(geo.box(w * 0.84, 0.12, d * 0.72), fabric);
    cushion.position.y = 0.62;
    group.add(cushion);
    const back = new THREE.Mesh(geo.box(w, h - 0.58, 0.16), fabric);
    back.position.set(0, 0.58 + (h - 0.58) / 2, -d / 2 + 0.1);
    group.add(back);
    // Lo schienale si inclina di sei gradi: dritto sembra un pannello.
    back.rotation.x = -0.1;
    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(geo.box(0.14, 0.3, d * 0.8), fabric);
      arm.position.set(side * (w / 2 - 0.07), 0.72, 0.02);
      group.add(arm);
      const leg = new THREE.Mesh(geo.box(0.07, 0.34, 0.07), frameWood);
      leg.position.set(side * (w / 2 - 0.09), 0.17, 0.02);
      group.add(leg);
    });
  } else if (prop.kind === 'floorLamp') {
    // La lampada da terra: una base pesante, uno stelo sottile, un paralume di
    // stoffa. Il paralume e' emissive, non una luce: le luci della scena sono
    // contate e una lampada in piu' per stanza le raddoppierebbe. Basta che il
    // cono sia chiaro perche' l'occhio lo legga come la sorgente.
    const metal = new THREE.MeshLambertMaterial({ color: 0x2a2430 });
    const shade = new THREE.MeshLambertMaterial({ color: 0xf3e2bd, emissive: 0xffc780, emissiveIntensity: 0.35 });
    const base = new THREE.Mesh(geo.cylinder(0.2, 0.24, 0.06, 10), metal);
    base.position.y = 0.03;
    group.add(base);
    const stem = new THREE.Mesh(geo.cylinder(0.025, 0.025, h - 0.5, 6), metal);
    stem.position.y = (h - 0.5) / 2 + 0.06;
    group.add(stem);
    const cone = new THREE.Mesh(geo.cylinder(0.16, 0.3, 0.4, 10), shade);
    cone.position.y = h - 0.2;
    group.add(cone);
  } else if (prop.kind === 'dais') {
    // Il palco del salotto nero: un rialzo in due pezzi, il fianco piu' scuro e
    // il piano rientrato di nove centimetri per lato, cosi' da vicino si vede
    // che e' costruito e non che e' un tappeto.
    const platform = new THREE.Mesh(geo.box(w, h - 0.04, d), materials.dark);
    platform.position.y = (h - 0.04) / 2;
    group.add(platform);
    const top = new THREE.Mesh(
      geo.box(w - 0.18, 0.04, d - 0.18),
      new THREE.MeshLambertMaterial({ color: 0x3a2f45 }),
    );
    top.position.y = h - 0.02;
    group.add(top);
  } else if (prop.kind === 'stoneBowl') {
    // La vasca del salotto bianco: pietra chiara e acqua ferma. Non e' una
    // fontana: non c'e' zampillo e non c'e' rumore, la superficie e' un disco.
    const radius = w / 2;
    const stone = new THREE.MeshLambertMaterial({ color: 0xd9d2c4 });
    const base = new THREE.Mesh(geo.cylinder(radius, radius * 1.02, h * 0.62, 12), stone);
    base.position.y = h * 0.31;
    group.add(base);
    const rim = new THREE.Mesh(
      geo.cylinder(radius * 0.92, radius * 0.92, h * 0.20, 12),
      new THREE.MeshLambertMaterial({ color: 0xefe9dc }),
    );
    rim.position.y = h * 0.72;
    group.add(rim);
    const water = new THREE.Mesh(
      geo.cylinder(radius * 0.8, radius * 0.8, 0.03, 12),
      new THREE.MeshLambertMaterial({ color: 0xbcd0d8 }),
    );
    water.position.y = h * 0.79;
    group.add(water);
  }

  // ---------------------------------------------- gli oggetti che non servono
  // Un oggetto per ambiente, e non e' un arredo: e' la cosa che qualcuno ha
  // lasciato li' e che nessuno ha mai spostato. Ognuno porta la sua targa,
  // perche' la didascalia e' la meta' della battuta: senza, e' solo un mobile
  // messo storto.
  else if (prop.kind === 'umbrellaStand') {
    const drum = new THREE.Mesh(geo.cylinder(0.26, 0.22, 0.7, 10), materials.metal);
    drum.position.y = 0.35;
    group.add(drum);
    const baguette = new THREE.Mesh(geo.cylinder(0.07, 0.05, 1.2, 6), M(0xc79b52));
    baguette.position.set(0.03, 0.95, 0.02);
    baguette.rotation.z = 0.14;
    group.add(baguette);
    label(group, prop.text, -0.6, 0.85);
  } else if (prop.kind === 'chairWall') {
    [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(geo.cylinder(0.04, 0.04, 0.44, 5), materials.wood);
      leg.position.set(x, 0.22, z);
      group.add(leg);
    });
    const seat = new THREE.Mesh(geo.box(0.5, 0.06, 0.46), materials.wood);
    seat.position.y = 0.47;
    group.add(seat);
    const back = new THREE.Mesh(geo.box(0.5, 0.55, 0.05), materials.wood);
    back.position.set(0, 0.78, -0.2);
    group.add(back);
    label(group, prop.text, -0.55, 0.95);
  } else if (prop.kind === 'ducks') {
    [-0.55, 0, 0.55].forEach((x, index) => {
      const scale = 0.85 + index * 0.1;
      const body = new THREE.Mesh(geo.sphere(0.22, 7, 5), M(0xffd23a));
      body.position.set(x, 0.22 * scale, 0);
      body.scale.set(scale, 0.88 * scale, 1.15 * scale);
      group.add(body);
      const head = new THREE.Mesh(geo.sphere(0.13, 7, 5), M(0xffd23a));
      head.position.set(x, 0.42 * scale, 0.16 * scale);
      group.add(head);
      const beak = new THREE.Mesh(geo.cone(0.05, 0.14, 5), M(0xe8702a));
      beak.position.set(x, 0.42 * scale, 0.3 * scale);
      beak.rotation.x = Math.PI / 2;
      group.add(beak);
    });
    label(group, prop.text, -0.78, 0.8);
  } else if (prop.kind === 'wetSign') {
    [-1, 1].forEach((side) => {
      const panel = new THREE.Mesh(geo.box(0.6, 0.86, 0.03), M(0xf0c419));
      panel.position.set(0, 0.43, side * 0.09);
      panel.rotation.x = side * 0.2;
      group.add(panel);
    });
    const hinge = new THREE.Mesh(geo.cylinder(0.03, 0.03, 0.62, 5), materials.dark);
    hinge.position.y = 0.86;
    hinge.rotation.z = Math.PI / 2;
    group.add(hinge);
    label(group, prop.text, -0.5, 0.62);
  } else if (prop.kind === 'trolley') {
    const basket = new THREE.Mesh(geo.box(0.86, 0.44, 0.58), materials.metal);
    basket.position.y = 0.8;
    group.add(basket);
    const handle = new THREE.Mesh(geo.box(0.86, 0.04, 0.04), materials.dark);
    handle.position.set(0, 1.04, -0.3);
    group.add(handle);
    [[-0.36, -0.24], [0.36, -0.24], [-0.36, 0.24], [0.36, 0.24]].forEach(([x, z], index) => {
      const leg = new THREE.Mesh(geo.cylinder(0.02, 0.02, 0.58, 5), materials.metal);
      leg.position.set(x, 0.29, z);
      group.add(leg);
      // La ruota quadrata: e' sempre la stessa, su ogni carrello del mondo.
      const wheel = index === 0
        ? new THREE.Mesh(geo.box(0.12, 0.12, 0.05), materials.dark)
        : new THREE.Mesh(geo.cylinder(0.06, 0.06, 0.05, 8), materials.dark);
      wheel.position.set(x, 0.06, z);
      if (index !== 0) wheel.rotation.z = Math.PI / 2;
      group.add(wheel);
    });
    label(group, prop.text, -0.72, 1.0);
  } else if (prop.kind === 'machine') {
    const body = new THREE.Mesh(geo.box(1.0, 1.5, 0.68), materials.metal);
    body.position.y = 0.75;
    group.add(body);
    const cap = new THREE.Mesh(geo.box(1.05, 0.06, 0.74), materials.dark);
    cap.position.y = 1.52;
    group.add(cap);
    const screen = new THREE.Mesh(geo.box(0.5, 0.3, 0.03), M(0x1b2a1e));
    screen.position.set(0, 1.16, 0.35);
    group.add(screen);
    const slot = new THREE.Mesh(geo.box(0.6, 0.05, 0.03), materials.dark);
    slot.position.set(0, 0.84, 0.35);
    group.add(slot);
    label(group, prop.text, -0.78, 1.0);
  } else if (prop.kind === 'cones') {
    [[-0.5, 0.7], [0, 0.55], [0.5, 0.4]].forEach(([x, height]) => {
      const cone = new THREE.Mesh(geo.cone(0.2, height, 7), M(0xe8702a));
      cone.position.set(x, height / 2, 0);
      group.add(cone);
      const band = new THREE.Mesh(geo.cylinder(0.13, 0.14, 0.07, 7), M(0xf2f0e8));
      band.position.set(x, height * 0.45, 0);
      group.add(band);
    });
    label(group, prop.text, -0.85, 0.75);
  } else if (prop.kind === 'carousel') {
    const base = new THREE.Mesh(geo.cylinder(1.25, 1.3, 0.18, 14), materials.dark);
    base.position.y = 0.09;
    group.add(base);
    const platform = new THREE.Mesh(geo.cylinder(1.15, 1.15, 0.12, 14), materials.metal);
    platform.position.y = 0.24;
    group.add(platform);
    const post = new THREE.Mesh(geo.cylinder(0.06, 0.06, 1.0, 6), materials.metal);
    post.position.y = 0.8;
    group.add(post);
    const bag = new THREE.Mesh(geo.box(0.52, 0.34, 0.2), M(0x6a3b2a));
    bag.position.set(0.62, 0.47, 0.1);
    bag.rotation.y = 0.4;
    group.add(bag);
    label(group, prop.text, -1.15, 0.9);
  } else if (prop.kind === 'boxes') {
    [[-0.32, 0.25], [0.32, 0.25], [0, 0.75]].forEach(([x, y]) => {
      const crate = new THREE.Mesh(geo.box(0.6, 0.5, 0.5), M(0xa8834f));
      crate.position.set(x, y, 0);
      group.add(crate);
    });
    label(group, prop.text, -0.85, 0.95);
  } else if (prop.kind === 'crateOpen') {
    // Una cassa di cartone aperta, con quattro lembi piegati in fuori e le buste
    // ancora dentro, storte. E' il primo oggetto che si guarda entrando, quindi
    // deve dire una cosa vera: le copertine sul muro sono uscite da qui, non sono
    // nate appese.
    const cardboard = M(0xa8834f);
    const flapPaper = M(0x8f6a3c);
    const body = new THREE.Mesh(geo.box(w, h * 0.66, d), cardboard);
    body.position.y = h * 0.33;
    group.add(body);
    // I lembi si aprono verso l'esterno e pendono in giu': piegati verso l'alto
    // sarebbero un coperchio, e la cassa sembrerebbe chiusa. Prima pero'
    // sporgevano di novantacinque centimetri per lato — la cassa disegnata era
    // larga due metri e mezzo dentro una nicchia da uno e trentacinque, e
    // finiva dentro il muro e dentro il mobile di fianco. Appesi al bordo,
    // inclinati appena, occupano quello che dichiarano.
    const fold = 1.35;
    [-1, 1].forEach((side) => {
      const flap = new THREE.Mesh(geo.box(w * 0.94, 0.03, d * 0.34), flapPaper);
      flap.position.set(0, h * 0.66 - 0.03, side * d * 0.5);
      flap.rotation.x = side * fold;
      group.add(flap);
    });
    [-1, 1].forEach((side) => {
      const flap = new THREE.Mesh(geo.box(w * 0.34, 0.03, d * 0.94), flapPaper);
      flap.position.set(side * w * 0.5, h * 0.66 - 0.03, 0);
      flap.rotation.z = side * -fold;
      group.add(flap);
    });
    // Tre buste in piedi: il colore e' quello dei dischi, la copertina no — da
    // fuori sono cartone colorato, e a questa distanza basta.
    [[-0.3, 0.1, 0xd0636f], [0.02, -0.12, 0x6f9fd0], [0.33, 0.04, 0xcbb06a]].forEach(([ox, oz, colour], index) => {
      const sleeve = new THREE.Mesh(geo.box(0.3, 0.3, 0.02), M(colour));
      sleeve.position.set(ox, h * 0.66 + 0.17, oz);
      sleeve.rotation.y = (index - 1) * 0.3;
      group.add(sleeve);
    });
  } else if (prop.kind === 'barrier') {
    const foot = new THREE.Mesh(geo.cylinder(0.22, 0.24, 0.05, 10), materials.dark);
    foot.position.y = 0.025;
    group.add(foot);
    const pole = new THREE.Mesh(geo.cylinder(0.035, 0.035, 0.95, 6), materials.metal);
    pole.position.y = 0.5;
    group.add(pole);
    const belt = new THREE.Mesh(geo.box(1.6, 0.08, 0.02), M(0x8a2b2b));
    belt.position.set(0.85, 0.92, 0);
    group.add(belt);
    label(group, prop.text, -0.35, 0.6);
  } else if (prop.kind === 'roofBox') {
    const stand = new THREE.Mesh(geo.box(0.5, 0.7, 0.4), materials.wood);
    stand.position.y = 0.35;
    group.add(stand);
    const chest = new THREE.Mesh(geo.box(0.56, 0.4, 0.46), M(0x5b3a1e));
    chest.position.y = 0.9;
    group.add(chest);
    const lid = new THREE.Mesh(geo.box(0.62, 0.06, 0.52), M(0x3d2612));
    lid.position.y = 1.13;
    group.add(lid);
    const slot = new THREE.Mesh(geo.box(0.3, 0.03, 0.03), materials.dark);
    slot.position.set(0, 1.09, 0.24);
    group.add(slot);
    label(group, prop.text, -0.62, 1.0);
  } else if (prop.kind === 'deckchair') {
    [[-0.34, -0.62], [0.34, -0.62], [-0.34, 0.62], [0.34, 0.62]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(geo.box(0.06, 0.4, 0.06), materials.wood);
      leg.position.set(x, 0.2, z);
      group.add(leg);
    });
    const seat = new THREE.Mesh(geo.box(0.76, 0.05, 1.2), M(0xd8d2c0));
    seat.position.set(0, 0.44, 0);
    group.add(seat);
    const back = new THREE.Mesh(geo.box(0.76, 0.05, 0.8), M(0xd8d2c0));
    back.position.set(0, 0.72, -0.78);
    back.rotation.x = -0.7;
    group.add(back);
    label(group, prop.text, -0.55, 0.9);
  } else if (prop.kind === 'gnome') {
    const boots = new THREE.Mesh(geo.box(0.36, 0.1, 0.28), materials.dark);
    boots.position.y = 0.05;
    group.add(boots);
    const body = new THREE.Mesh(geo.cone(0.32, 0.62, 8), M(0x3f6bb5));
    body.position.y = 0.36;
    group.add(body);
    const head = new THREE.Mesh(geo.sphere(0.17, 7, 5), M(0xe8b89a));
    head.position.y = 0.76;
    group.add(head);
    const hat = new THREE.Mesh(geo.cone(0.17, 0.4, 7), M(0xc0392b));
    hat.position.y = 1.0;
    group.add(hat);
    const beard = new THREE.Mesh(geo.cone(0.13, 0.24, 6), M(0xf2f0e8));
    beard.position.set(0, 0.63, 0.11);
    beard.rotation.x = Math.PI;
    group.add(beard);
    label(group, prop.text, -0.55, 0.95);
  } else if (prop.kind === 'busStop') {
    const pole = new THREE.Mesh(geo.cylinder(0.04, 0.04, 2.4, 6), materials.metal);
    pole.position.y = 1.2;
    group.add(pole);
    const disc = new THREE.Mesh(geo.cylinder(0.3, 0.3, 0.04, 12), M(0xc0392b));
    disc.position.y = 2.2;
    disc.rotation.x = Math.PI / 2;
    group.add(disc);
    const timetable = new THREE.Mesh(geo.box(0.5, 0.42, 0.03), M(0xf2f0e8));
    timetable.position.set(0, 1.66, 0.03);
    group.add(timetable);
    label(group, prop.text, 0.0, 0.9);
  } else if (prop.kind === 'scarecrow') {
    const pole = new THREE.Mesh(geo.cylinder(0.05, 0.05, 1.9, 6), materials.wood);
    pole.position.y = 0.95;
    group.add(pole);
    const arms = new THREE.Mesh(geo.box(1.5, 0.07, 0.07), materials.wood);
    arms.position.y = 1.44;
    group.add(arms);
    const coat = new THREE.Mesh(geo.box(0.5, 0.62, 0.26), M(0x6b6b3a));
    coat.position.y = 1.12;
    group.add(coat);
    const head = new THREE.Mesh(geo.sphere(0.17, 7, 5), M(0xd9c9a0));
    head.position.y = 1.74;
    group.add(head);
    const hat = new THREE.Mesh(geo.cone(0.22, 0.3, 7), M(0x3a2a1a));
    hat.position.y = 1.99;
    group.add(hat);
    label(group, prop.text, -0.7, 0.95);
  } else if (prop.kind === 'rake') {
    const handle = new THREE.Mesh(geo.cylinder(0.03, 0.03, 1.5, 5), materials.wood);
    handle.position.set(0.1, 0.72, 0);
    handle.rotation.z = 0.28;
    group.add(handle);
    const head = new THREE.Mesh(geo.box(0.54, 0.05, 0.12), M(0x8a8a80));
    head.position.set(-0.32, 1.44, 0);
    group.add(head);
    for (let i = 0; i < 5; i += 1) {
      const tooth = new THREE.Mesh(geo.cylinder(0.014, 0.014, 0.14, 4), M(0x8a8a80));
      tooth.position.set(-0.54 + i * 0.11, 1.36, 0);
      group.add(tooth);
    }
    label(group, prop.text, 0.35, 1.0);
  } else if (prop.kind === 'postbox') {
    const body = new THREE.Mesh(geo.cylinder(0.32, 0.32, 1.2, 12), M(0xa3241f));
    body.position.y = 0.6;
    group.add(body);
    const cap = new THREE.Mesh(geo.cylinder(0.35, 0.35, 0.12, 12), M(0x8a1c18));
    cap.position.y = 1.26;
    group.add(cap);
    const slot = new THREE.Mesh(geo.box(0.34, 0.06, 0.05), materials.dark);
    slot.position.set(0, 0.98, 0.3);
    group.add(slot);
    label(group, prop.text, -0.55, 0.9);
  } else if (prop.kind === 'mossBed') {
    // Il muschio: cuscinetti irregolari, non un piano verde. Nove gocce di
    // raggio diverso, tre verdi, la piu' alta al centro.
    const greens = [M(0x37502c), M(0x45663a), M(0x557a45)];
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2 + 0.6;
      const r = (i === 0) ? 0 : 0.16 + (i % 3) * 0.12;
      const cushion = new THREE.Mesh(geo.sphere(0.28 + (i % 4) * 0.06, 7, 5), greens[i % 3]);
      cushion.position.set(Math.cos(a) * r * w * 0.5, 0.07 + (i % 3) * 0.025, Math.sin(a) * r * d * 0.5);
      cushion.scale.set(1.3, 0.55, 1.1);
      group.add(cushion);
    }
  } else if (prop.kind === 'reedTuft') {
    // L'erba: fili, non un piano. Undici lame piegate in fuori, tre alte al
    // centro, il resto a ventaglio -- la forma che ha un ciuffo quando lo si
    // guarda da vicino.
    const blade = M(0x6d7f45);
    const dry = M(0x8f8a56);
    for (let i = 0; i < 11; i += 1) {
      const a = (i / 11) * Math.PI * 2;
      const height = 0.5 + ((i * 7) % 5) * 0.09;
      const stem = new THREE.Mesh(geo.cone(0.035, height, 4), i % 4 === 0 ? dry : blade);
      stem.position.set(Math.cos(a) * 0.12 * (i % 3), height / 2, Math.sin(a) * 0.12 * (i % 3));
      stem.rotation.z = Math.cos(a) * 0.28;
      stem.rotation.x = -Math.sin(a) * 0.28;
      group.add(stem);
    }
    const tuft = new THREE.Mesh(geo.sphere(0.22, 6, 4), M(0x3f4a2a));
    tuft.position.y = 0.05;
    tuft.scale.set(1.2, 0.35, 1.2);
    group.add(tuft);
  } else if (prop.kind === 'bamboo') {
    // Il bambù: quattro fusti di altezze diverse, i nodi, e le foglie in cima.
    const culm = M(0x6d7f3f);
    const node = M(0x4e5c2c);
    const leaf = M(0x546b33);
    [[0, 0, 3.4, 0.06], [0.3, 0.2, 2.9, 0.05], [-0.26, 0.16, 3.1, 0.055], [0.1, -0.28, 2.6, 0.045]]
      .forEach(([x, z, h, r]) => {
        const stem = new THREE.Mesh(geo.cylinder(r, r * 1.15, h, 6), culm);
        stem.position.set(x, h / 2, z);
        group.add(stem);
        for (let k = 1; k < 4; k += 1) {
          const ring = new THREE.Mesh(geo.cylinder(r * 1.5, r * 1.5, 0.05, 6), node);
          ring.position.set(x, (h / 4) * k, z);
          group.add(ring);
        }
        for (let k = 0; k < 3; k += 1) {
          const blade = new THREE.Mesh(geo.sphere(0.22, 5, 3), leaf);
          blade.position.set(x + (k - 1) * 0.16, h - 0.1 - k * 0.22, z + (k % 2 ? 0.1 : -0.1));
          blade.scale.set(1.6, 0.12, 0.5);
          blade.rotation.y = k * 0.7;
          group.add(blade);
        }
      });
  } else if (prop.kind === 'stepStone') {
    // Le pietre del sentiero: tre dischi sfalsati, grigi diversi, leggermente
    // interrati, cosi' il piede le legge come lastre e non come tappi.
    const greys = [M(0x6b6b66), M(0x595954), M(0x77776f)];
    [[0, 0, 0.46], [0.34, 0.18, 0.34], [-0.28, -0.2, 0.3]].forEach(([x, z, r], i) => {
      const stone = new THREE.Mesh(geo.cylinder(r, r * 1.08, 0.07, 9), greys[i % 3]);
      stone.position.set(x, 0.035, z);
      stone.rotation.y = i * 0.9;
      group.add(stone);
    });
  } else if (prop.kind === 'pebbles') {
    // I sassi: nove, tutti diversi, posati a caso -- un ciottolato si legge
    // dalla varieta', non dal numero.
    const greys = [M(0x7d7d75), M(0x8b8b82), M(0x6a6a63)];
    for (let i = 0; i < 9; i += 1) {
      const a = i * 2.4;
      const rr = 0.3 + (i % 3) * 0.11;
      const pebble = new THREE.Mesh(geo.sphere(rr * 0.42, 5, 4), greys[i % 3]);
      pebble.position.set(Math.cos(a) * rr, rr * 0.3, Math.sin(a) * rr);
      pebble.scale.set(1, 0.6, 1.2);
      pebble.rotation.y = a;
      group.add(pebble);
    }
  } else if (prop.kind === 'gardenFence') {
    // Lo steccato: paletti, due correnti, e il legno scuro del giardino.
    const wood = M(0x4a3c2c);
    const dark = M(0x33291d);
    const slats = Math.max(4, Math.round(w / 0.42));
    for (let i = 0; i < slats; i += 1) {
      const slat = new THREE.Mesh(geo.box(0.09, h, 0.09), wood);
      slat.position.set(-w / 2 + 0.2 + (i * (w - 0.4)) / (slats - 1), h / 2, 0);
      group.add(slat);
    }
    [0.32, 0.78].forEach((level) => {
      const rail = new THREE.Mesh(geo.box(w, 0.07, 0.06), dark);
      rail.position.set(0, h * level, 0);
      group.add(rail);
    });
  } else if (prop.kind === 'statue') {
    // Grisbino, due volte il gatto vero, in oro opaco. Le proporzioni sono
    // quelle del modello del gioco: corpo sferico, stivali, cappello piumato.
    // La scala arriva dall'alto (world.js) perche' "due volte" e' un dato, non
    // un numero scritto qui dentro.
    const gold = M(0xd8b23c);
    const goldDark = M(0xa8862a);
    const stone = M(0x2b2a26);
    const step = new THREE.Mesh(geo.box(2.1, 0.14, 1.5), stone);
    step.position.y = 0.07;
    group.add(step);
    const plinth = new THREE.Mesh(geo.box(1.9, 0.34, 1.3), stone);
    plinth.position.y = 0.31;
    group.add(plinth);
    const slab = new THREE.Mesh(geo.box(1.7, 0.08, 1.15), goldDark);
    slab.position.y = 0.52;
    group.add(slab);
    const cat = new THREE.Group();
    cat.position.y = 0.55;
    cat.scale.setScalar(statueScale);
    group.add(cat);
    const body = new THREE.Mesh(geo.sphere(0.38, 8, 6), gold);
    body.position.y = 0.58;
    body.scale.set(1, 0.95, 1.2);
    cat.add(body);
    const head = new THREE.Group();
    head.position.set(0, 0.98, 0.3);
    cat.add(head);
    const skull = new THREE.Mesh(geo.sphere(0.3, 8, 6), gold);
    head.add(skull);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(geo.cone(0.11, 0.24, 4), gold);
      ear.position.set(side * 0.19, 0.27, -0.03);
      head.add(ear);
      const eye = new THREE.Mesh(geo.sphere(0.07, 6, 4), goldDark);
      eye.position.set(side * 0.12, 0.05, 0.26);
      head.add(eye);
    });
    const nose = new THREE.Mesh(geo.sphere(0.05, 6, 4), goldDark);
    nose.position.set(0, -0.04, 0.3);
    head.add(nose);
    const brim = new THREE.Mesh(geo.cylinder(0.2, 0.2, 0.05, 12), goldDark);
    brim.position.set(0, 0.3, 0.02);
    head.add(brim);
    const crown = new THREE.Mesh(geo.cylinder(0.12, 0.16, 0.14, 12), goldDark);
    crown.position.set(0, 0.38, 0.02);
    head.add(crown);
    const feather = new THREE.Mesh(geo.box(0.04, 0.04, 0.3), goldDark);
    feather.position.set(0.12, 0.42, -0.08);
    feather.rotation.x = -0.5;
    head.add(feather);
    [[-0.2, 0.3], [0.2, 0.3], [-0.2, -0.22], [0.2, -0.22]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(geo.cylinder(0.09, 0.09, 0.3, 6), gold);
      leg.position.set(x, 0.34, z);
      cat.add(leg);
      const boot = new THREE.Mesh(geo.box(0.2, 0.12, 0.3), goldDark);
      boot.position.set(x, 0.18, z + 0.05);
      cat.add(boot);
      const sole = new THREE.Mesh(geo.box(0.22, 0.05, 0.33), goldDark);
      sole.position.set(x, 0.1, z + 0.05);
      cat.add(sole);
    });
    [[0, 0.67, -0.5, 0.1], [0, 0.82, -0.62, 0.09], [0, 0.98, -0.68, 0.08]].forEach(([x, y, z, r]) => {
      const bead = new THREE.Mesh(geo.sphere(r, 6, 4), gold);
      bead.position.set(x, y, z);
      cat.add(bead);
    });
    label(group, prop.text, -1.3, 0.95);
  } else if (prop.kind === 'crates') {
    // Il surplus di un magazzino: casse di legno impilate storte, col bordo a
    // vista. Non sono i cartoni del negozio — quelli sono di cartone e stanno
    // li' perche' il negozio ha appena aperto — e la differenza si vede: qui
    // c'e' la stecca, che e' quello che fa leggere una cassa come una cassa.
    const wood = M(0x8a6b45);
    const slat = M(0x63482d);
    [[0, 0.25, 0.02], [-0.9, 0.72, -0.5], [0.7, 1.03, 0.6]].forEach(([ox, y, turn]) => {
      const crate = new THREE.Mesh(geo.box(w * 0.84, 0.48, d * 0.84), wood);
      crate.position.set(ox * 0.12, y, 0);
      crate.rotation.y = turn;
      group.add(crate);
      const band = new THREE.Mesh(geo.box(w * 0.86, 0.05, d * 0.86), slat);
      band.position.set(crate.position.x, y + 0.16, 0);
      band.rotation.y = turn;
      group.add(band);
    });
  } else if (prop.kind === 'pallets') {
    // Due bancali impilati di piatto: blocchi e traverse, con l'aria fra le
    // assi. Visti di lato dicono subito "qui c'e' roba che aspetta di uscire".
    const pale = M(0x9c7a4e);
    const block = M(0x7a5c38);
    // Il secondo bancale poggia sul primo: un pallet e' alto quattordici
    // centimetri, e a ventiquattro restava un buco d'aria in mezzo.
    [0, 1].forEach((level) => {
      const base = level * 0.14;
      for (let i = -1; i <= 1; i += 1) {
        const foot = new THREE.Mesh(geo.box(w * 0.9, 0.1, d * 0.22), block);
        foot.position.set(0, base + 0.05, i * d * 0.34);
        group.add(foot);
      }
      for (let i = -1; i <= 1; i += 1) {
        const board = new THREE.Mesh(geo.box(w * 0.94, 0.04, d * 0.2), pale);
        board.position.set(0, base + 0.12, i * d * 0.34);
        group.add(board);
      }
    });
  } else if (prop.kind === 'drum') {
    // Un fusto arrugginito, con le due cerchiature. Il colore non e' scelto:
    // e' quello che diventa il metallo verniciato dopo vent'anni di magazzino.
    const barrel = new THREE.Mesh(geo.cylinder(0.29, 0.29, 0.9, 12), M(0x6b4a34));
    barrel.position.y = 0.45;
    group.add(barrel);
    [0.28, 0.62].forEach((y) => {
      const hoop = new THREE.Mesh(geo.cylinder(0.305, 0.305, 0.05, 12), M(0x4a3324));
      hoop.position.y = y;
      group.add(hoop);
    });
    const lid = new THREE.Mesh(geo.cylinder(0.24, 0.24, 0.03, 12), M(0x8a6a4a));
    lid.position.y = 0.9;
    group.add(lid);
  } else if (prop.kind === 'tyres') {
    // Pneumatici impilati storti: quattro ciambelle, ognuna girata un po',
    // perche' in fila perfetta sembrano un tubo.
    for (let i = 0; i < 4; i += 1) {
      const tyre = new THREE.Mesh(geo.torus(0.3, 0.11, 6, 12), M(0x1d1a1d));
      tyre.rotation.x = Math.PI / 2;
      tyre.rotation.z = i * 0.4;
      tyre.position.set(Math.cos(i * 1.7) * 0.05, 0.11 + i * 0.22, Math.sin(i * 1.7) * 0.05);
      group.add(tyre);
    }
  } else if (prop.kind === 'reel') {
    // La bobina di cavo, in piedi come una ruota: due dischi di legno e
    // l'avvolgimento in mezzo. E' l'oggetto che dice "cantiere" senza bisogno
    // di un cartello che scriva CANTIERE.
    const disc = M(0x8d6b45);
    [-1, 1].forEach((side) => {
      const cheek = new THREE.Mesh(geo.cylinder(0.5, 0.5, 0.07, 14), disc);
      cheek.rotation.x = Math.PI / 2;
      cheek.position.set(0, 0.55, side * 0.3);
      group.add(cheek);
    });
    const wound = new THREE.Mesh(geo.cylinder(0.34, 0.34, 0.55, 14), M(0x2b2b2f));
    wound.rotation.x = Math.PI / 2;
    wound.position.y = 0.55;
    group.add(wound);
  } else if (prop.kind === 'ladder') {
    // La scala appoggiata al muro, leggermente inclinata: due montanti e i
    // pioli. In un magazzino non c'e' scala che stia dritta.
    const rail = M(0x9aa0a6);
    [-1, 1].forEach((side) => {
      const stile = new THREE.Mesh(geo.box(0.06, h, 0.06), rail);
      stile.position.set(side * w * 0.42, h / 2, 0);
      group.add(stile);
    });
    for (let i = 0; i < 5; i += 1) {
      const rung = new THREE.Mesh(geo.box(w * 0.88, 0.04, 0.05), M(0xb4b9bf));
      rung.position.set(0, 0.28 + i * (h - 0.5) / 4, 0);
      group.add(rung);
    }
  } else if (prop.kind === 'mattress') {
    // Un materasso nudo appoggiato alla parete: c'e' la macchia, perche' un
    // materasso abbandonato ce l'ha sempre.
    const cloth = new THREE.Mesh(geo.box(w * 0.94, h * 0.94, d * 0.7), M(0xb9b2a2));
    cloth.position.y = h * 0.47;
    cloth.rotation.x = -0.06;
    group.add(cloth);
    const stain = new THREE.Mesh(geo.box(w * 0.3, h * 0.22, 0.02), M(0x8a7f6a));
    stain.position.set(w * 0.1, h * 0.55, d * 0.26);
    group.add(stain);
  } else if (prop.kind === 'mannequin') {
    // Un manichino senza testa in un centro commerciale chiuso: il busto di
    // vetroresina, l'asta, la base. Non e' una persona, e si vede.
    const base = new THREE.Mesh(geo.cylinder(0.24, 0.26, 0.05, 10), materials.metal);
    base.position.y = 0.025;
    group.add(base);
    const pole = new THREE.Mesh(geo.cylinder(0.03, 0.03, 0.75, 6), materials.metal);
    pole.position.y = 0.4;
    group.add(pole);
    const torso = new THREE.Mesh(geo.cylinder(0.2, 0.15, 0.62, 10), M(0xcfc6b4));
    torso.position.y = 1.08;
    group.add(torso);
    const neck = new THREE.Mesh(geo.cylinder(0.07, 0.07, 0.1, 8), M(0xbdb4a2));
    const shoulder = new THREE.Mesh(geo.box(0.5, 0.08, 0.18), M(0xcfc6b4));
    shoulder.position.y = 1.32;
    group.add(shoulder);
    neck.position.y = 1.4;
    group.add(neck);
  } else if (prop.kind === 'bin') {
    // Il bidone coi sacchi fuori: corpo, coperchio aperto, due rotelle. Uno dei
    // sacchi e' caduto, e resta li'.
    const body = new THREE.Mesh(geo.box(w * 0.78, h * 0.68, d * 0.7), M(0x2f4a34));
    body.position.y = h * 0.4;
    group.add(body);
    const lid = new THREE.Mesh(geo.box(w * 0.82, 0.06, d * 0.74), M(0x243a29));
    lid.position.y = h * 0.76;
    lid.rotation.x = -0.22;
    group.add(lid);
    [-1, 1].forEach((side) => {
      const wheel = new THREE.Mesh(geo.cylinder(0.09, 0.09, 0.06, 8), materials.dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * w * 0.3, 0.09, -d * 0.24);
      group.add(wheel);
    });
    const sack = new THREE.Mesh(geo.sphere(0.26, 7, 5), M(0x1a1a1e));
    sack.position.set(w * 0.3, 0.2, d * 0.3);
    sack.scale.set(1, 0.8, 1);
    group.add(sack);
  } else if (prop.kind === 'bicycle') {
    // La bici appoggiata al muro: due ruote, il telaio a due tubi, il manubrio.
    // E' l'oggetto che fa diventare un cortile un cortile.
    const frame = M(0x5a3f2a);
    [-1, 1].forEach((side) => {
      const wheel = new THREE.Mesh(geo.torus(0.3, 0.035, 5, 14), M(0x1c1a1c));
      wheel.position.set(side * w * 0.34, 0.32, 0);
      group.add(wheel);
    });
    const tube = new THREE.Mesh(geo.box(w * 0.62, 0.05, 0.05), frame);
    tube.position.set(0, 0.42, 0);
    tube.rotation.z = 0.16;
    group.add(tube);
    const down = new THREE.Mesh(geo.box(w * 0.4, 0.05, 0.05), frame);
    down.position.set(-w * 0.06, 0.52, 0);
    down.rotation.z = -0.5;
    group.add(down);
    const bars = new THREE.Mesh(geo.box(0.05, 0.05, 0.44), materials.dark);
    bars.position.set(w * 0.3, 0.72, 0);
    group.add(bars);
    const saddle = new THREE.Mesh(geo.box(0.24, 0.05, 0.12), materials.dark);
    saddle.position.set(-w * 0.22, 0.72, 0);
    group.add(saddle);
  } else if (prop.kind === 'newspaperBox') {
    // Il distributore di giornali, col vetro e la fessura: sulla strada di
    // notte e' una scatola che si riconosce a venti metri.
    const box = new THREE.Mesh(geo.box(w * 0.8, h * 0.9, d * 0.7), M(0x26364a));
    box.position.y = h * 0.45;
    group.add(box);
    const window = new THREE.Mesh(geo.box(w * 0.5, h * 0.3, 0.02), M(0x0e141c));
    window.position.set(0, h * 0.62, d * 0.36);
    group.add(window);
    const slot = new THREE.Mesh(geo.box(w * 0.26, 0.03, 0.02), materials.metal);
    slot.position.set(0, h * 0.3, d * 0.36);
    group.add(slot);
  } else if (prop.kind === 'birdBath') {
    // La conchetta degli uccelli: piedistallo, vasca, acqua. Al centro di un
    // giardino e' il punto in cui ci si ferma, ed e' l'unico arredo da esterno
    // che riflette il cielo.
    const stone = M(0x9a978c);
    const stem = new THREE.Mesh(geo.cylinder(0.14, 0.22, h * 0.62, 10), stone);
    stem.position.y = h * 0.31;
    group.add(stem);
    const bowl = new THREE.Mesh(geo.cylinder(0.52, 0.38, 0.16, 14), stone);
    bowl.position.y = h * 0.7;
    group.add(bowl);
    const water = new THREE.Mesh(geo.circle(0.42, 14), materials.water);
    water.rotation.x = -Math.PI / 2;
    water.position.y = h * 0.77;
    group.add(water);
  } else if (prop.kind === 'hoseReel') {
    // Il rotolo della canna dell'acqua, appeso al muro: staffa, tamburo,
    // manovella. D'estate serve, d'inverno resta li'.
    const bracket = new THREE.Mesh(geo.box(0.1, 0.5, 0.14), materials.metal);
    bracket.position.set(-w * 0.3, 0.5, 0);
    group.add(bracket);
    const drum = new THREE.Mesh(geo.cylinder(0.24, 0.24, 0.3, 12), M(0x2f6b3a));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(w * 0.04, 0.5, 0);
    group.add(drum);
    const crank = new THREE.Mesh(geo.box(0.24, 0.04, 0.04), materials.metal);
    crank.position.set(w * 0.04, 0.5, 0.2);
    group.add(crank);
  } else if (prop.kind === 'noticeboard') {
    // La bacheca: legno, feltro, e i fogli lasciati li'. Uno e' storto, perche'
    // una bacheca con i fogli dritti non esiste.
    const frame = new THREE.Mesh(geo.box(w, h, 0.05), materials.wood);
    group.add(frame);
    const felt = new THREE.Mesh(geo.box(w * 0.9, h * 0.86, 0.02), M(0x4a3a2a));
    felt.position.z = 0.035;
    group.add(felt);
    [[-0.28, 0.12, 0.26, 0.3, -0.1], [0.06, 0.24, 0.2, 0.22, 0.06], [0.26, -0.12, 0.24, 0.26, 0.14]].forEach(([x, y, bw, bh, turn]) => {
      const paper = new THREE.Mesh(geo.box(w * bw, h * bh, 0.01), M(0xd8d2c0));
      paper.position.set(w * x, h * y, 0.05);
      paper.rotation.z = turn;
      group.add(paper);
    });
  } else if (prop.kind === 'clock') {
    // L'orologio fermo. Le lancette non sono a un'ora qualsiasi: sono alle
    // tre e venti, che e' l'ora in cui questi posti hanno chiuso.
    const face = new THREE.Mesh(geo.cylinder(w * 0.5, w * 0.5, 0.06, 16), M(0xd8d2c0));
    face.rotation.x = Math.PI / 2;
    group.add(face);
    const rim = new THREE.Mesh(geo.cylinder(w * 0.54, w * 0.54, 0.05, 16), materials.dark);
    rim.rotation.x = Math.PI / 2;
    rim.position.z = -0.03;
    group.add(rim);
    const minute = new THREE.Mesh(geo.box(0.02, w * 0.36, 0.02), materials.dark);
    minute.position.set(0, w * 0.16, 0.05);
    group.add(minute);
    const hour = new THREE.Mesh(geo.box(0.02, w * 0.26, 0.02), materials.dark);
    hour.position.set(w * 0.1, w * 0.08, 0.05);
    hour.rotation.z = -1.1;
    group.add(hour);
  } else if (prop.kind === 'extinguisher') {
    // L'estintore nella cassetta: il rosso e' l'unico colore acceso di un muro
    // grigio, ed e' per questo che si vede.
    const case_ = new THREE.Mesh(geo.box(w * 0.8, h, d), M(0x8f8a80));
    group.add(case_);
    const door = new THREE.Mesh(geo.box(w * 0.68, h * 0.84, 0.02), M(0x24201a));
    door.position.z = d * 0.52;
    group.add(door);
    const tank = new THREE.Mesh(geo.cylinder(0.09, 0.09, h * 0.5, 10), M(0xa3241f));
    tank.position.set(0, 0, d * 0.3);
    group.add(tank);
    const handle = new THREE.Mesh(geo.box(0.16, 0.03, 0.03), materials.dark);
    handle.position.set(0, h * 0.3, d * 0.3);
    group.add(handle);
  } else if (prop.kind === 'radiator') {
    // Il termosifone di ghisa: corpo, alette, e i due tubi che entrano dal
    // pavimento. Freddo, in una stanza dove non c'e' piu' nessuno che lo accende.
    const body = new THREE.Mesh(geo.box(w, h * 0.62, d * 0.7), M(0x8a857a));
    body.position.y = h * 0.52;
    group.add(body);
    for (let i = 0; i < 4; i += 1) {
      const fin = new THREE.Mesh(geo.box(w * 0.98, h * 0.5, 0.02), M(0x6f6a60));
      fin.position.set(0, h * 0.52, d * 0.36 + i * 0.01);
      group.add(fin);
    }
    [-1, 1].forEach((side) => {
      const foot = new THREE.Mesh(geo.box(0.05, h * 0.22, 0.05), M(0x6f6a60));
      foot.position.set(side * w * 0.4, h * 0.11, 0);
      group.add(foot);
    });
  } else if (prop.kind === 'pipes') {
    // I tubi che corrono sul muro: due linee e la staffa che le tiene. Un tubo
    // solo sembra un corrimano, due sembrano un impianto.
    const pipe = M(0x5a5548);
    [-1, 1].forEach((side) => {
      const run = new THREE.Mesh(geo.cylinder(0.06, 0.06, w, 8), pipe);
      run.rotation.z = Math.PI / 2;
      run.position.set(0, h / 2 + side * h * 0.3, 0);
      group.add(run);
    });
    const bracket = new THREE.Mesh(geo.box(0.06, h * 0.7, 0.1), M(0x474338));
    bracket.position.set(-w * 0.28, h / 2, 0);
    group.add(bracket);
    const valve = new THREE.Mesh(geo.cylinder(0.11, 0.11, 0.07, 8), M(0x8a3a24));
    valve.rotation.z = Math.PI / 2;
    valve.position.set(w * 0.24, h / 2 + h * 0.3, 0);
    group.add(valve);
  } else if (prop.kind === 'vending') {
    // Il distributore, ancora acceso: la lastra davanti e' un materiale che non
    // prende luce, cosi' resta luminosa anche nella stanza piu' buia. E' l'unica
    // cosa che in un ufficio di notte tiene accesa una stanza.
    const body = new THREE.Mesh(geo.box(w * 0.92, h * 0.94, d * 0.8), M(0x2a2f38));
    body.position.y = h * 0.47;
    group.add(body);
    const glow = new THREE.Mesh(geo.plane(w * 0.66, h * 0.5), new THREE.MeshBasicMaterial({ color: accent }));
    glow.position.set(0, h * 0.62, d * 0.41);
    group.add(glow);
    const slot = new THREE.Mesh(geo.box(w * 0.4, 0.05, 0.03), materials.dark);
    slot.position.set(0, h * 0.22, d * 0.42);
    group.add(slot);
    const tray = new THREE.Mesh(geo.box(w * 0.5, 0.14, 0.12), materials.dark);
    tray.position.set(0, h * 0.12, d * 0.42);
    group.add(tray);
  } else if (prop.kind === 'stackChairs') {
    // Le sedie impilate, rovesciate una sull'altra: si vede lo schienale di
    // ognuna e il mucchio si legge subito. E' l'arredo che dice "qui si e'
    // chiuso", piu' di qualunque cartello.
    const seat = M(0x3a3f46);
    for (let i = 0; i < 4; i += 1) {
      const pad = new THREE.Mesh(geo.box(w * 0.44, 0.05, d * 0.44), seat);
      pad.position.set(0, 0.42 + i * 0.14, 0);
      pad.rotation.y = i * 0.08;
      group.add(pad);
      const back = new THREE.Mesh(geo.box(w * 0.42, h * 0.34, 0.05), seat);
      back.position.set(0, 0.42 + i * 0.14 + h * 0.17, -d * 0.2);
      group.add(back);
    }
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const leg = new THREE.Mesh(geo.cylinder(0.02, 0.02, 0.42, 5), materials.metal);
      leg.position.set(sx * w * 0.2, 0.21, sz * d * 0.2);
      group.add(leg);
    });
  } else if (prop.kind === 'luggage') {
    // Le valigie di chi non e' mai partito: due rigide, una molle, con la
    // cinghia. In un albergo vuoto sono la cosa piu' triste che ci sia.
    const leather = M(0x6a4a34);
    const canvas = M(0x8a7f66);
    const big = new THREE.Mesh(geo.box(w * 0.7, h * 0.4, d * 0.6), leather);
    big.position.y = h * 0.2;
    group.add(big);
    const top = new THREE.Mesh(geo.box(w * 0.52, h * 0.24, d * 0.44), canvas);
    top.position.set(w * 0.04, h * 0.52, 0);
    top.rotation.y = 0.16;
    group.add(top);
    const strap = new THREE.Mesh(geo.box(0.06, h * 0.42, d * 0.62), materials.dark);
    strap.position.set(-w * 0.12, h * 0.21, 0);
    group.add(strap);
    const tag = new THREE.Mesh(geo.box(0.1, 0.14, 0.01), M(0xd8d2c0));
    tag.position.set(w * 0.28, h * 0.44, d * 0.2);
    group.add(tag);
  } else if (prop.kind === 'tv') {
    // Il televisore a tubo catodico su un mobiletto basso: schermo scuro, due
    // manopole, e l'antenna. Quando e' spento riflette la stanza.
    const stand = new THREE.Mesh(geo.box(w * 0.86, h * 0.4, d * 0.8), materials.wood);
    stand.position.y = h * 0.2;
    group.add(stand);
    const shell = new THREE.Mesh(geo.box(w * 0.62, h * 0.38, d * 0.6), M(0x2c2a2e));
    shell.position.y = h * 0.58;
    group.add(shell);
    const screen = new THREE.Mesh(geo.box(w * 0.44, h * 0.26, 0.02), M(0x101a1c));
    screen.position.set(0, h * 0.6, d * 0.31);
    group.add(screen);
    // Le due manopole stanno sul fianco del cinescopio, non sopra: sopra
    // restavano appese in aria a venticinque centimetri dal mobile.
    [0.5, 0.66].forEach((y) => {
      const knob = new THREE.Mesh(geo.cylinder(0.03, 0.03, 0.03, 8), materials.metal);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(w * 0.22, h * y, d * 0.31);
      group.add(knob);
    });
  } else if (prop.kind === 'mopBucket') {
    // Il secchio col mocio, lasciato in mezzo: giallo, con la leva per
    // strizzare. E' il primo segno che qualcuno e' passato di qui stanotte.
    const bucket = new THREE.Mesh(geo.cylinder(0.24, 0.2, 0.34, 10), M(0xc9a227));
    bucket.position.y = 0.17;
    group.add(bucket);
    const wringer = new THREE.Mesh(geo.box(0.3, 0.1, 0.24), M(0x8f7a1c));
    wringer.position.set(0, 0.38, 0);
    group.add(wringer);
    const handle = new THREE.Mesh(geo.cylinder(0.02, 0.02, 0.9, 5), M(0xb0b0a8));
    handle.position.set(0, 0.75, 0.06);
    handle.rotation.x = 0.2;
    group.add(handle);
    const head = new THREE.Mesh(geo.box(0.22, 0.08, 0.12), M(0xd8d2c0));
    head.position.set(0, 0.32, 0.08);
    group.add(head);
  }

  // Se l'arredo ha un modello GLB open source (campo `model` in SIZES, URL
  // in remote.js), il modello arriva in asincrono e rimpiazza la forma
  // procedurale dentro lo stesso ingombro. Se non arriva, resta la forma.
  if (prop.model && ctx.loadModel) {
    ctx.loadModel(modelUrlFor(prop.model), (obj) => {
      if (!obj) return;
      fitModel(obj, group, w, d, h);
    });
  }

  scene.add(group);
  return group;
}

  return buildProp;
}
