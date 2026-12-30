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
  // Le pareti di stoffa, cioe' il salotto nero: il velluto mangia gli acuti e
  // accorcia la coda, quindi resta il ronzio della lampada — 60 e 90 Hz, che e'
  // la corrente — e nient'altro. E' la stanza piu' silenziosa del gioco, ed e'
  // l'unica in cui "silenzio" non vuol dire "niente": vuol dire una cosa sola.
  velvet: {
    label: 'curtained room',
    lowHz: 60, highHz: 90, toneHz: 200,
    presence: 0.15, decay: 0.62, damp: 0.68, falloff: 3.2, beat: 0,
  },
  // Il salotto bianco: le stesse tende, ma il doppio dell'altezza e il pavimento
  // di pietra, quindi la coda torna — due secondi e mezzo, chiari. La differenza
  // fra le due sale si sente prima di capire perche'.
  stone: {
    label: 'stone room',
    lowHz: 62, highHz: 93, toneHz: 540,
    presence: 0.1, decay: 2.85, damp: 0.18, falloff: 1.9, beat: 0.04,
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
// --------------------------------------------------------------- i passi
// Un walking simulator senza passi cammina nel vuoto: il piede e' l'unico
// strumento che dice su cosa si sta camminando, e il pavimento di questa casa
// cambia undici volte. Sei superfici, e si scelgono dal pattern del pavimento,
// che e' gia' la cosa che il posto dichiara.
//
// I numeri:
//   toneHz   dove taglia il filtro: alto = pietra, basso = moquette
//   decay    quanto dura il colpo
//   gain     quanto forte, e dipende da quanto e' duro il materiale
//   grains   quanti colpi dentro un passo: la ghiaia non e' un colpo solo
//   thump    il colpo basso del peso, in Hz: senza, un passo e' un clic
//   spread   di quanto cambia il tono a ogni passo, se no in venti metri si
//            sente che sono due campioni in loop
export const STEPS = {
  hard: { label: 'stone', toneHz: 2600, decay: 0.085, gain: 0.5, grains: 1, thump: 118, spread: 0.12 },
  wood: { label: 'wood', toneHz: 1450, decay: 0.12, gain: 0.52, grains: 1, thump: 94, spread: 0.15 },
  soft: { label: 'carpet', toneHz: 480, decay: 0.17, gain: 0.3, grains: 1, thump: 66, spread: 0.1 },
  grit: { label: 'gravel', toneHz: 3600, decay: 0.19, gain: 0.46, grains: 4, thump: 88, spread: 0.22 },
  grass: { label: 'grass', toneHz: 2100, decay: 0.21, gain: 0.26, grains: 3, thump: 58, spread: 0.3 },
  sand: { label: 'sand', toneHz: 1150, decay: 0.23, gain: 0.3, grains: 3, thump: 62, spread: 0.26 },
};

export const STEP_NAMES = Object.keys(STEPS);

export function checkStep(step) {
  const problems = [];
  if (!step || typeof step !== 'object') return ['superficie assente'];
  const number = (key, min, max) => {
    const value = step[key];
    if (!Number.isFinite(value)) problems.push(`${key} non e un numero`);
    else if (value < min || value > max) problems.push(`${key} fuori da ${min}..${max}: ${value}`);
  };
  number('toneHz', 200, 6000);
  number('decay', 0.03, 0.5);
  number('gain', 0.05, 0.8);
  number('grains', 1, 6);
  number('thump', 40, 200);
  number('spread', 0, 0.5);
  return problems;
}

// Il pattern del pavimento dice la superficie. I pattern non sono i temi: due
// stanze con lo stesso pavimento devono suonare uguali, ed e' il motivo per cui
// la tabella e' per pattern e non per stanza.
export const STEP_SURFACES = {
  tile: 'hard',
  marble: 'hard',
  slate: 'hard',
  terrazzo: 'hard',
  chevron: 'hard',
  white: 'hard',
  concrete: 'hard',
  wood: 'wood',
  linoleum: 'wood',
  carpet: 'soft',
  wallpaper: 'soft',
  gravel: 'grit',
  asphalt: 'grit',
  grass: 'grass',
};

export function stepFor(room) {
  const pattern = room && room.theme ? room.theme.pattern : null;
  return STEPS[STEP_SURFACES[pattern] || 'hard'];
}

export function toneFor(room) {
  if (!room) return TONES.hall;
  const theme = room.theme || {};
  if (theme.id === 'cattedrale') return TONES.vault;
  if (theme.ballPit) return TONES.soft;
  if (theme.basin) return TONES.water;
  // I tendaggi: la stoffa sta bassa in tutte e due le sale, e a distinguerle e'
  // la luminanza del velluto — scuro vuol dire assorbe, chiaro vuol dire rimanda.
  // Non e' acustica da manuale, e' la regola che il posto gia' dichiara con i
  // colori: una stanza nera e una stanza bianca non possono suonare uguali.
  if (theme.curtain) {
    const hex = theme.curtain.color;
    const light = (((hex >> 16) & 0xff) * 0.299 + ((hex >> 8) & 0xff) * 0.587 + (hex & 0xff) * 0.114) / 255;
    return light < 0.35 ? TONES.velvet : TONES.stone;
  }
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
