// Che suono fa il posto in cui sei.
//
// Tenere premuto C abbassa la musica e alza la stanza. Fino a ieri la stanza
// era la stessa in tutto il gioco: due sinusoidi a 54 e 81,5 Hz, identiche in un
// corridoio, in una cattedrale e sulla sabbia. Non diceva niente, e la promessa
// scritta nei comandi -- "senti il posto" -- era una promessa non mantenuta.
//
// Qui la stanza ha un carattere, derivato da quello che il posto e' gia': la
// forma (un corridoio e' stretto, una sala e' larga) e il tema (una piscina ha
// acqua, una cattedrale ha una volta, un parco giochi ha le palline). Non e' una
// tabella di ventidue voci da tenere allineata a mano: e' una regola, e i test
// verificano che ogni tema del gioco cada in una delle sei famiglie.
//
// I numeri, in ordine di come si sentono:
//   lowHz, highHz   le due sinusoidi del ronzio, e quanto battono fra loro
//   toneHz          dove taglia il filtro: basso in una volta, aperto all'aperto
//   presence        quanto sale il ronzio mentre si ascolta (0,055 e' il riposo)
//   decay, damp     quanto dura e quanto e' scura la coda: e' la dimensione
//   falloff         come muore la coda: alta = secca, bassa = lunga
//
// Nessun DOM e nessun WebAudio qui: solo numeri, cosi' si provano in Node.

export const AMBIENT = 0.055;   // il ronzio a riposo, con la musica accesa
export const QUIET = 0.006;     // sotto questa la stanza non si sente piu'

export const TONES = {
  // Un corridoio: stretto, sordo, la coda torna subito indietro e si spegne.
  narrow: {
    label: 'corridor',
    lowHz: 58, highHz: 87, toneHz: 360,
    presence: 0.075, decay: 0.55, damp: 0.45, falloff: 3.6, beat: 0,
  },
  // Una sala: la coda c'e', e' quello che dice "questo posto e' grande".
  hall: {
    label: 'hall',
    lowHz: 54, highHz: 81.5, toneHz: 300,
    presence: 0.11, decay: 1.6, damp: 0.22, falloff: 2.4, beat: 0.02,
  },
  // Una cattedrale: bassi che restano, coda lunga, niente alte frequenze.
  vault: {
    label: 'cathedral',
    lowHz: 44, highHz: 66, toneHz: 240,
    presence: 0.14, decay: 3.4, damp: 0.16, falloff: 1.6, beat: 0.01,
  },
  // Una piscina: la coda e' lunga ma bagnata, con le alte che sfarfallano.
  water: {
    label: 'pool',
    lowHz: 66, highHz: 99, toneHz: 430,
    presence: 0.12, decay: 2.1, damp: 0.3, falloff: 2.0, beat: 0.05,
  },
  // All'aperto: nessuna parete che rimandi, quindi quasi nessuna coda, e il
  // filtro aperto perche' l'aria porta anche gli acuti.
  open: {
    label: 'outdoors',
    lowHz: 48, highHz: 72, toneHz: 560,
    presence: 0.09, decay: 0.35, damp: 0.55, falloff: 4.6, beat: 0.03,
  },
  // Le palline: tutto assorbito, la coda muore subito e non torna niente.
  soft: {
    label: 'ball pit',
    lowHz: 70, highHz: 105, toneHz: 260,
    presence: 0.07, decay: 0.28, damp: 0.7, falloff: 5.0, beat: 0,
  },
};

export const TONE_NAMES = Object.keys(TONES);

// La stanza che si sente, da una stanza vera di world.js. L'ordine dei casi e'
// la regola: prima quello che ha una forma sua (la volta), poi quello che ha un
// contenuto (palline, acqua), poi la forma (aperto, stretto), e per ultimo la
// sala, che e' il caso normale.
export function toneFor(room) {
  if (!room) return TONES.hall;
  const theme = room.theme || {};
  if (theme.id === 'cattedrale') return TONES.vault;
  if (theme.ballPit) return TONES.soft;
  if (theme.basin) return TONES.water;
  if (room.outdoor) return TONES.open;
  if (room.corridor || theme.low) return TONES.narrow;
  return TONES.hall;
}

// La riva non e' una stanza: e' sabbia fuori dalla griglia, e si sente come
// l'aperto, perche' e' aperto.
export const SHORE_TONE = TONES.open;

// Un profilo e' un insieme di numeri: o e' tutto dentro i limiti, o il ronzio
// esce a zero o assorda. Il controllo sta qui perche' i test lo chiamano su
// tutti e sei, e perche' un profilo aggiunto domani non deve poter sbagliare.
export function checkTone(tone) {
  const problems = [];
  if (!tone || typeof tone !== 'object') return ['profilo assente'];
  const number = (key, min, max) => {
    const value = tone[key];
    if (!Number.isFinite(value)) problems.push(`${key} non e un numero`);
    else if (value < min || value > max) problems.push(`${key} fuori da ${min}..${max}: ${value}`);
  };
  number('lowHz', 30, 140);
  number('highHz', 30, 200);
  number('toneHz', 120, 1200);
  number('presence', QUIET, 0.2);
  number('decay', 0.15, 4);
  number('damp', 0.05, 0.95);
  number('falloff', 1, 8);
  number('beat', 0, 0.2);
  if (Number.isFinite(tone.lowHz) && Number.isFinite(tone.highHz) && tone.highHz <= tone.lowHz) {
    problems.push('le due sinusoidi non si distinguono');
  }
  return problems;
}
