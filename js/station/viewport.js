// Quanto grande e' il disegno, e con che campo visivo.
//
// Il gioco non sta piu' in un riquadro 4:3 al centro della pagina: lo schermo e'
// il gioco. Questo cambia tre cose che vanno decise insieme, e stanno qui perche'
// si possono provare senza aprire un browser.
//
// 1. La misura. Il framebuffer resta piccolo -- e' quello che da' i pixel grossi
//    -- ma non puo' piu' essere 640x480 fisso: un 16:9 riempito da un 4:3 o lo
//    distorce o lascia due bande nere. Si sceglie quindi quante volte il disegno
//    sta nello schermo (`scale`), e la misura interna diventa schermo diviso
//    `scale`. Su un portatile da 1440x900 la scala e' 2 e il disegno e' 720x450;
//    su un 21:9 da 3440x1440 la scala e' 3 e il disegno e' 1147x480. I pixel
//    restano quadrati e il disegno riempie il vetro.
//
//    Su un 13" non-retina questo e' il guadagno vero: prima il riquadro veniva
//    1032x774, cioe' un ingrandimento di 1,61, e con `pixelated` i pixel
//    uscivano larghi una o due righe a caso. Era quello il "si vede male".
//
// 2. Il campo visivo. Con il verticale fisso a 70 gradi, un 16:9 porta
//    l'orizzontale a 102 e un 21:9 a 118: sono valori da ultrawide, e vanno
//    bene. Un 32:9 arriverebbe a 136, cioe' occhio di pesce: sopra il tetto il
//    verticale scende quanto basta a tenere l'orizzontale fermo.
//
// 3. Le cose in mano. L'iPod e la torcia stanno a una x fissa in coordinate
//    camera. Con il verticale fisso, allargare lo schermo allarga l'orizzontale,
//    e un oggetto a x fissa scivola verso il centro: l'iPod non sarebbe piu' in
//    mano ma davanti alla faccia. `handStretch` dice di quanto allontanarle.
//
// Nessun DOM qui: numeri dentro, numeri fuori.

export const BASE = { w: 640, h: 480 };

// Il verticale di sempre, e il tetto sull'orizzontale: sotto il tetto non si
// tocca niente, sopra il verticale scende.
export const FOV = 70;
export const H_FOV_MAX = 120;

const DEG = Math.PI / 180;

export function renderSize(viewportW, viewportH, baseH = BASE.h, options = {}) {
  const vw = Number(viewportW);
  const vh = Number(viewportH);
  if (!Number.isFinite(vw) || !Number.isFinite(vh)) return null;
  if (vw <= 0 || vh <= 0) return null;
  if (!(baseH > 0)) return null;
  const minScale = Number.isFinite(options.minScale) ? options.minScale : 1;
  const maxScale = Number.isFinite(options.maxScale) ? options.maxScale : 6;
  // La scala si sceglie sull'altezza, che e' quella che decide quanto e' grosso
  // il pixel, e poi si scende finche' la larghezza resta disegnabile: un
  // riquadro stretto e alto (una finestra trascinata) non deve sfondare il muro
  // dei 320 px per colpa di una scala scelta solo sull'altezza.
  const wanted = Math.max(minScale, Math.min(maxScale, Math.max(1, Math.round(vh / baseH))));
  for (let scale = wanted; scale >= minScale; scale -= 1) {
    const w = Math.round(vw / scale);
    const h = Math.round(vh / scale);
    if (w < 320 || h < 240) continue;
    return { w, h, scale, aspect: w / h };
  }
  // Niente da disegnare: chi chiama lascia il framebuffer com'e'.
  return null;
}

// Il verticale che tiene l'orizzontale sotto il tetto. Sotto il tetto non
// cambia niente: un 4:3 con 70 in verticale ha 86 in orizzontale.
export function fovFor(aspect, wanted = FOV, maxHorizontal = H_FOV_MAX) {
  const ratio = Number(aspect);
  if (!Number.isFinite(ratio) || ratio <= 0) return wanted;
  const horizontal = 2 * Math.atan(Math.tan((wanted * DEG) / 2) * ratio);
  if (horizontal <= maxHorizontal * DEG) return wanted;
  const vertical = 2 * Math.atan(Math.tan((maxHorizontal * DEG) / 2) / ratio);
  return vertical / DEG;
}

// Quanto va allontanata dall'asse una cosa che sta in mano perche' resti al
// bordo dello schermo.
//
// La frazione di schermo di un punto a (x, z) e' (x/-z) / (tan(fov/2) * aspect).
// Perche' resti la stessa bisogna moltiplicare x per il rapporto fra i due
// denominatori: non basta l'aspect, perche' sopra il tetto il verticale scende e
// il denominatore cresce meno. Su un 4:3 il fattore e' 1, cioe' le mani stanno
// dove sono state posate.
export function handStretch(aspect, reference = BASE.w / BASE.h, wanted = FOV, maxHorizontal = H_FOV_MAX) {
  const ratio = Number(aspect);
  if (!Number.isFinite(ratio) || ratio <= 0 || !(reference > 0)) return 1;
  const denominator = (a) => Math.tan((fovFor(a, wanted, maxHorizontal) * DEG) / 2) * a;
  const scale = denominator(ratio) / denominator(reference);
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}
