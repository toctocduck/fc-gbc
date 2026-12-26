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
  minDistance: 4.5,  // piu' vicino di cosi' non compare
  maxLateral: 3.2,   // se finirebbe troppo di lato, meglio niente
  alphaFrom: 4.5,    // distanza da cui comincia a farsi vedere
  alphaTo: 9.0,      // distanza da cui e' pieno
  closeBy: 3.4,      // sotto questa distanza si ritira e cambia posto
  anchor: null,      // { x, z } scelto nei frame precedenti, se c'e'
  free: null,        // (x, z) => true se li' non c'e' un mobile
};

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

  // Un tentativo a una certa distanza: la parete puo' accorciarlo, e allora il
  // punto si sposta di lato, che e' esattamente il caso da scartare.
  function attempt(scale) {
    const wantedX = viewer.x + fx * cfg.reach * scale;
    const wantedZ = viewer.z + fz * cfg.reach * scale;
    const x = Math.max(rect.x0 + marginX, Math.min(rect.x1 - marginX, wantedX));
    const z = Math.max(rect.z0 + marginZ, Math.min(rect.z1 - marginZ, wantedZ));
    const spot = measure(x, z);
    const visible = spot.forward >= cfg.minDistance && spot.lateral <= cfg.maxLateral;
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

  const spot = attempt(1);
  if (!spot.visible) return hidden;
  if (free(spot.x, spot.z)) return spot;

  // Li' c'e' un mobile: si prova piu' vicino, restando davanti. Se nemmeno cosi'
  // si trova posto, meglio nessuna sagoma che una sagoma dentro uno scaffale.
  for (const scale of [0.85, 0.7, 0.58]) {
    const closer = attempt(scale);
    if (closer.visible && free(closer.x, closer.z)) return closer;
  }
  return hidden;
}
