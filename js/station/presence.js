// La sagoma: sta nella stanza in cui si e' adesso, in un punto scelto una volta
// sola, e c'e' solo finche' la torcia e' spenta. Non si avvicina, non insegue,
// non fa niente: se la luce si accende sparisce, se si resta al buio resta li'.
// E' l'unica cosa che il buio aggiunge invece di togliere.
//
// Il posto lo si sceglie quando compare, davanti agli occhi, e poi resta quello:
// girandosi la sagoma non si sposta. Prima era ricalcolata a ogni frame nella
// direzione dello sguardo, e il risultato era una silhouette sempre davanti a
// chiunque guardasse, cioe' un'ombra proiettata addosso, che non ha senso. Il
// posto torna a essere scelto solo quando si cambia stanza o quando ci si
// avvicina troppo: li' la sagoma si ritira e il chiamante dimentica l'ancora.
//
// Sta qui e non nella scena perche' e' geometria da quattro righe: la stanza,
// il punto davanti agli occhi, i limiti del locale. Cosi' si puo' controllare
// che non finisca mai dentro un muro o dentro un mobile, che e' l'unico modo in
// cui questa cosa potrebbe rompersi. Il test di "c'e' posto" arriva da fuori,
// come funzione: qui non si importa il mondo.
export const PRESENCE_DEFAULTS = {
  reach: 9.5,        // metri davanti, se la stanza e' abbastanza profonda
  margin: 1.25,      // quanto restare lontani dalle pareti
  minDistance: 4.5,  // piu' vicino di cosi' non compare, se la stanza lo consente
  nearest: 3.7,      // il minimo puo' scendere fin qui, mai piu' giu'
  maxLateral: 3.2,   // se finirebbe troppo di lato, meglio niente
  alphaFrom: 4.5,    // distanza da cui comincia a farsi vedere
  alphaTo: 9.0,      // distanza da cui e' pieno
  closeBy: 3.4,      // sotto questa distanza si ritira e cambia posto
  anchor: null,      // { x, z } scelto nei frame precedenti, se c'e'
  free: null,        // (x, z) => true se li' non c'e' un mobile
};

// I posti da provare, in ordine: prima dove si vorrebbe stare, poi di lato,
// poi piu' vicino. Gli scostamenti laterali non sono un abbellimento: la
// ricerca era una riga sola, e bastava una cassa larga un metro e mezzo — o uno
// scaffale, o una poltrona — sul raggio perche' la stanza non avesse piu'
// nessuna sagoma. In un negozio di dodici metri per nove e' successo davvero, e
// l'unico modo di accorgersene e' stato il harness che piantava "al buio la
// sagoma non compare": niente crash, niente che sembrasse rotto, il gioco aveva
// solo perso l'unica cosa che il buio aggiunge.
const CANDIDATES = [
  [1, 0], [1, 1.5], [1, -1.5], [1, 2.8], [1, -2.8],
  [0.85, 0], [0.85, 1.5], [0.85, -1.5],
  [0.7, 0], [0.7, 1.5], [0.7, -1.5],
  [0.58, 0],
];

export function placePresence(viewer, room, rect, options = {}) {
  const cfg = { ...PRESENCE_DEFAULTS, ...options };
  const hidden = { visible: false, x: 0, z: 0, distance: 0, forward: 0, lateral: 0, alpha: 0, anchor: null, kept: false };
  if (!room || !rect || !viewer) return hidden;

  const width = rect.x1 - rect.x0;
  const depth = rect.z1 - rect.z0;
  if (!(width > 2.2) || !(depth > 2.2)) return hidden;

  // Il margine si stringe nelle stanze piccole, altrimenti in un locale di una
  // cella sola la fascia utile sarebbe vuota e la sagoma non comparirebbe mai.
  const marginX = Math.min(cfg.margin, width / 2 - 0.35);
  const marginZ = Math.min(cfg.margin, depth / 2 - 0.35);

  const fx = -Math.sin(viewer.yaw);
  const fz = -Math.cos(viewer.yaw);
  // Verso laterale, per gli scostamenti: destra dell'occhio.
  const rx = -fz;
  const rz = fx;
  const free = typeof cfg.free === 'function' ? cfg.free : () => true;

  // Distanza, componente avanti e componente di lato di un punto rispetto agli
  // occhi. Servono per scegliere; per tenere il posto scelto conta la distanza.
  function measure(x, z) {
    const dx = x - viewer.x;
    const dz = z - viewer.z;
    return {
      distance: Math.hypot(dx, dz),
      forward: dx * fx + dz * fz,
      lateral: Math.abs(dx * -fz + dz * fx),
    };
  }

  function alphaFor(distance) {
    const grown = (distance - cfg.alphaFrom) / Math.max(0.1, cfg.alphaTo - cfg.alphaFrom);
    return Math.max(0.25, Math.min(1, grown));
  }

  const anchor = cfg.anchor;
  if (anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.z)) {
    const inside = anchor.x > rect.x0 && anchor.x < rect.x1 && anchor.z > rect.z0 && anchor.z < rect.z1;
    const spot = measure(anchor.x, anchor.z);
    // Il posto vale finche' e' dentro la stanza, lontano abbastanza da vedersi
    // e libero: nessun ricalcolo legato allo sguardo, che e' il punto.
    if (inside && spot.distance >= cfg.closeBy && free(anchor.x, anchor.z)) {
      return {
        visible: true,
        x: anchor.x,
        z: anchor.z,
        distance: spot.distance,
        forward: spot.forward,
        lateral: spot.lateral,
        alpha: alphaFor(spot.distance),
        anchor: { x: anchor.x, z: anchor.z },
        kept: true,
      };
    }
    // Troppo vicina, fuori dalla stanza o dentro un mobile: si ritira. Il
    // chiamante vede anchor null e al frame dopo ne sceglie un'altra.
    return hidden;
  }

  // Quanto spazio resta davanti prima della parete, tolti i margini: e' il
  // massimo "avanti" che questa stanza offre in questa direzione.
  function spaceAhead() {
    let space = Infinity;
    if (Math.abs(fx) > 1e-6) {
      const wall = fx > 0 ? rect.x1 - marginX : rect.x0 + marginX;
      space = Math.min(space, (wall - viewer.x) / fx);
    }
    if (Math.abs(fz) > 1e-6) {
      const wall = fz > 0 ? rect.z1 - marginZ : rect.z0 + marginZ;
      space = Math.min(space, (wall - viewer.z) / fz);
    }
    return Math.max(0, space);
  }

  // La distanza minima non e' un numero fisso. In una sala da dieci metri per
  // dieci, guardando verso la parete piu' vicina, quei quattro metri e mezzo
  // davanti non esistono e la sagoma non comparirebbe mai da quella parte: ma
  // una stanza non deve avere direzioni mute, perche' si entra guardando dove
  // capita e le sale sono dozzine. Percio' il minimo scende con lo spazio che
  // c'e', e si ferma a `nearest`: sotto quella distanza la sagoma si
  // ritirerebbe da sola al frame dopo (closeBy) e comparirebbe e sparirebbe a
  // ogni frame, che e' peggio che non vederla.
  const space = spaceAhead();
  const minForward = Math.max(cfg.nearest, Math.min(cfg.minDistance, space * 0.98));
  // Le soglie si provano in ordine: prima la distanza che si vorrebbe (quattro
  // metri e mezzo, o meno se la stanza e' corta), poi il minimo assoluto. Senza
  // il secondo giro, in un corridoio da tre metri per sedici bastava un mobile
  // al centro perche' l'unico posto buono sparisse: la sala restava muta anche
  // guardando nel verso giusto, che e' il caso in cui la sagoma serve di piu'.

  // Un tentativo a una certa distanza e a un certo scostamento laterale: la
  // parete puo' accorciarlo, e allora il punto si sposta, che e' esattamente il
  // caso da misurare invece che da dare per buono.
  function attempt(scale, side, floor) {
    const wantedX = viewer.x + fx * cfg.reach * scale + rx * side;
    const wantedZ = viewer.z + fz * cfg.reach * scale + rz * side;
    const x = Math.max(rect.x0 + marginX, Math.min(rect.x1 - marginX, wantedX));
    const z = Math.max(rect.z0 + marginZ, Math.min(rect.z1 - marginZ, wantedZ));
    const spot = measure(x, z);
    const visible = spot.forward >= floor && spot.lateral <= cfg.maxLateral;
    return {
      visible,
      x,
      z,
      distance: spot.distance,
      forward: spot.forward,
      lateral: spot.lateral,
      alpha: visible ? alphaFor(spot.distance) : 0,
      anchor: visible ? { x, z } : null,
      kept: false,
    };
  }

  // Si prova la lista e si prende il primo posto visibile e libero. Se non ce
  // n'e' nessuno — una stanza stipata, o una direzione dove la parete e' a un
  // metro — meglio nessuna sagoma che una sagoma dentro uno scaffale.
  for (const floor of [minForward, cfg.nearest]) {
    for (const [scale, side] of CANDIDATES) {
      const spot = attempt(scale, side, floor);
      if (spot.visible && free(spot.x, spot.z)) return spot;
    }
  }
  return hidden;
}
