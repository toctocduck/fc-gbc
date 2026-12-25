// Famiglie di stanze. Ogni stanza dietro il negozio e' un ambiente diverso:
// cambiano colore, pattern del pavimento, altezza del soffitto, luce e arredi.
// Sono dati puri, cosi' i test possono controllarli senza disegnare niente.
//
// `height` e' il soffitto di una sala. `low: true` marca gli ambienti che
// vogliono stare nei corridoi (soffitto basso, passo stretto) e che in una sala
// larga sembrerebbero capannoni. `basin: true` vuole una vasca nel pavimento e
// quindi una sala.

export const THEMES = [
  {
    id: 'shop',
    label: 'DISCHI NOTTURNI',
    pattern: 'wood',
    wall: 0x2b2336,
    floor: 0x1b1526,
    ceil: 0x120d19,
    light: 0xffc27a,
    intensity: 22,
    distance: 14,
    height: 4.4,
    props: ['records', 'desk', 'sign', 'window'],
  },
  {
    // La stanza in fondo a ogni ala: quella per cui si cammina. Non e' un
    // ambiente liminale, e' un posto dove stare fermi ad ascoltare.
    id: 'ascolto',
    label: 'SALA D ASCOLTO',
    pattern: 'carpet',
    wall: 0x3a2b42,
    floor: 0x241a2c,
    ceil: 0x150f1c,
    light: 0xffb3d9,
    intensity: 12,
    distance: 9,
    height: 4.8,
    props: ['bench', 'plant', 'sign', 'records'],
  },
  {
    id: 'pool',
    label: 'PISCINA COPERTA',
    pattern: 'tile',
    wall: 0xd7edf4,
    floor: 0x8ecbdc,
    ceil: 0xe6f5fa,
    light: 0xdcfbff,
    intensity: 26,
    distance: 22,
    height: 6.4,
    basin: true,
    props: ['pillar', 'skylight', 'bench', 'puddle'],
  },
  {
    id: 'backrooms',
    label: 'STANZE GIALLE',
    pattern: 'wallpaper',
    wall: 0xcdb56a,
    floor: 0x9c8b56,
    ceil: 0xbda85f,
    light: 0xfff2b0,
    intensity: 17,
    distance: 13,
    height: 3.2,
    low: true,
    props: ['puddle', 'door', 'sign'],
  },
  {
    id: 'mall',
    label: 'GALLERIA CHIUSA',
    pattern: 'linoleum',
    wall: 0xd7d3c7,
    floor: 0xbdb5a4,
    ceil: 0xcec9bd,
    light: 0xfff6e0,
    intensity: 24,
    distance: 26,
    height: 5.6,
    props: ['shutter', 'plant', 'bench', 'skylight'],
  },
  {
    id: 'office',
    label: 'UFFICI',
    pattern: 'carpet',
    wall: 0x8d918b,
    floor: 0x6e7068,
    ceil: 0xa7a8a1,
    light: 0xe8f2ea,
    intensity: 19,
    distance: 14,
    height: 3.0,
    low: true,
    props: ['desk', 'locker', 'sign'],
  },
  {
    id: 'garage',
    label: 'PARCHEGGIO',
    pattern: 'concrete',
    wall: 0x6c6e72,
    floor: 0x53555a,
    ceil: 0x494b4f,
    light: 0xffa757,
    intensity: 21,
    distance: 16,
    height: 3.6,
    low: true,
    props: ['pillar', 'car', 'sign', 'puddle'],
  },
  {
    id: 'hotel',
    label: 'CORRIDOIO D ALBERGO',
    pattern: 'carpet',
    wall: 0x6c3a38,
    floor: 0x5b2e2b,
    ceil: 0x492523,
    light: 0xffb27a,
    intensity: 15,
    distance: 11,
    height: 2.9,
    low: true,
    props: ['door', 'bench', 'sign'],
  },
  {
    id: 'hospital',
    label: 'REPARTO',
    pattern: 'white',
    wall: 0xe3ebeb,
    floor: 0xcedfe1,
    ceil: 0xedf5f5,
    light: 0xf2ffff,
    intensity: 23,
    distance: 17,
    height: 3.3,
    low: true,
    props: ['bench', 'door', 'sign'],
  },
  {
    id: 'airport',
    label: 'SALA PARTENZE',
    pattern: 'terrazzo',
    wall: 0xd5d8d1,
    floor: 0xc1c5bc,
    ceil: 0xe1e4dd,
    light: 0xf6f7f2,
    intensity: 25,
    distance: 28,
    height: 6.4,
    props: ['seats', 'window', 'sign', 'plant'],
  },
  {
    id: 'supermarket',
    label: 'SUPERMERCATO VUOTO',
    pattern: 'linoleum',
    wall: 0xced5ce,
    floor: 0xb7beb5,
    ceil: 0xdee4de,
    light: 0xf4fff6,
    intensity: 21,
    distance: 17,
    height: 4.6,
    props: ['shelfRow', 'freezer', 'cart', 'sign'],
  },
  {
    id: 'storage',
    label: 'MAGAZZINO',
    pattern: 'concrete',
    wall: 0x7a776f,
    floor: 0x605d57,
    ceil: 0x4f4d48,
    light: 0xffd9a0,
    intensity: 16,
    distance: 12,
    height: 4.4,
    props: ['shelfRow', 'locker', 'cart'],
  },
];

export const THEME_BY_ID = Object.fromEntries(THEMES.map((theme) => [theme.id, theme]));

// I locali liminali: tutto tranne il negozio e le sale d'ascolto, che hanno un
// tema fisso perche' sono una destinazione, non un passaggio.
export const LIMINAL_THEMES = THEMES.filter((theme) => theme.id !== 'shop' && theme.id !== 'ascolto');

// Chi sta bene in un corridoio (soffitto basso, niente vasca) e chi vuole una
// sala. Servono a scegliere il tema in base alla forma della stanza: un albergo
// a 3.2 m di larghezza e' un albergo, a 20 m e' un hangar.
export const CORRIDOR_THEMES = LIMINAL_THEMES.filter((theme) => theme.low && !theme.basin);
export const HALL_THEMES = LIMINAL_THEMES.filter((theme) => !theme.low);
