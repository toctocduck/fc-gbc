// La sagoma: sta nella stanza in cui si e' adesso, davanti, e c'e' solo finche'
// la torcia e' spenta. Non si avvicina, non insegue, non fa niente: se la luce
// si accende sparisce, se si resta al buio resta li'. E' l'unica cosa che il
// buio aggiunge invece di togliere.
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
  free: null,        // (x, z) => true se li' non c'e' un mobile
};

export function placePresence(viewer, room, rect, options = {}) {
  const cfg = { ...PRESENCE_DEFAULTS, ...options };
  const hidden = { visible: false, x: 0, z: 0, distance: 0, forward: 0, lateral: 0, alpha: 0 };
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

  // Un tentativo a una certa distanza: la parete puo' accorciarlo, e allora il
  // punto si sposta di lato, che e' esattamente il caso da scartare.
  function attempt(scale) {
    const wantedX = viewer.x + fx * cfg.reach * scale;
    const wantedZ = viewer.z + fz * cfg.reach * scale;
    const x = Math.max(rect.x0 + marginX, Math.min(rect.x1 - marginX, wantedX));
    const z = Math.max(rect.z0 + marginZ, Math.min(rect.z1 - marginZ, wantedZ));
    const dx = x - viewer.x;
    const dz = z - viewer.z;
    const forward = dx * fx + dz * fz;
    // Componente perpendicolare al pugno di direzione: se e' grande, la parete
    // ha spinto la sagoma fuori dallo sguardo e non vale la pena mostrarla.
    const lateral = Math.abs(dx * -fz + dz * fx);
    const distance = Math.hypot(dx, dz);
    const visible = forward >= cfg.minDistance && lateral <= cfg.maxLateral;
    const grown = (distance - cfg.alphaFrom) / Math.max(0.1, cfg.alphaTo - cfg.alphaFrom);
    const alpha = visible ? Math.max(0.25, Math.min(1, grown)) : 0;
    return { visible, x, z, distance, forward, lateral, alpha };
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
