// Famiglie di stanze. Ogni stanza dietro il negozio e' un ambiente diverso:
// cambiano colore, pattern del pavimento, altezza del soffitto, luce e arredi.
// Sono dati puri, cosi' i test possono controllarli senza disegnare niente.
//
// `outdoor: true` marca gli ambienti all'aperto: niente soffitto, muri bassi
// come parapetti, e una nebbia piu' rada e piu' fredda che lascia vedere la
// citta' oltre il muro invece di chiuderla a tre metri. `fog` e' quello che
// rende l'uscita un'uscita: dentro la nebbia e' densa, fuori si apre.
//
// Ogni tema dichiara due nomi, e non sono la stessa cosa. `label` dice che posto
// e' (serve all'HUD per orientarsi: "INDOOR POOL", "OFFICES"): resta un'etichetta
// di servizio e non finisce mai su un muro. `sign` e' il nome tecnico della
// sensazione che quel posto produce, e quello va scritto al neon sulle pareti:
// "XANTHOPSIA" nelle stanze gialle, "JAMAIS VU" nel corridoio d'albergo. Un
// cartello che scrive "HOTEL CORRIDOR" non aggiunge niente a chi ci sta dentro;
// il termine che nomina l'effetto, si'.
//
// `height` e' il soffitto di una sala. `low: true` marca gli ambienti che
// vogliono stare nei corridoi (soffitto basso, passo stretto) e che in una sala
// larga sembrerebbero capannoni. `basin: true` vuole una vasca nel pavimento e
// quindi una sala.

export const THEMES = [
  {
    id: 'shop',
    sign: 'NIGHT RECORDS',
    label: 'NIGHT RECORDS',
    pattern: 'wood',
    wall: 0x2b2336,
    floor: 0x1b1526,
    ceil: 0x120d19,
    light: 0xffc27a,
    // Una stanza piccola non ha bisogno di una lampada da capannone: con 18 e
    // dodici metri di getto il banco si vede e il resto resta in penombra, che
    // era la luce della prima versione.
    intensity: 18,
    distance: 12,
    // Basso come allora: un negozio, non una galleria. 3,6 e' il minimo che
    // lascia stare la vetrina (1,5 + 1,8) sotto il soffitto.
    height: 3.6,
    // `boxes` non e' arredo: sono le casse di dischi arrivate ieri e non ancora
    // aperte. Stanno li' perche' il negozio ne ha bisogno per sembrare un
    // negozio, e perche' sono la prima cosa spostabile che si incontra: si
    // entra, si urta la pila, e la pila si sposta.
    props: ['desk', 'sign', 'window', 'boxes'],
    extra: ['crates', 'bin', 'ladder', 'noticeboard', 'radiator'],
  },
  {
    // Una stanza con una panca e niente da fare: il posto in cui ci si ferma ad
    // ascoltare quello che l'iPod sta suonando. Non e' piu' la sala di una
    // release, e' solo una stanza piu' quieta delle altre.
    id: 'ascolto',
    sign: 'HYPERACUSIS',
    label: 'LISTENING ROOM',
    pattern: 'carpet',
    wall: 0x3a2b42,
    floor: 0x241a2c,
    ceil: 0x150f1c,
    light: 0xffb3d9,
    intensity: 12,
    distance: 9,
    height: 4.8,
    props: ['bench', 'plant', 'sign'],
    extra: ['stackChairs', 'noticeboard', 'tv', 'crates', 'clock'],
  },
  {
    id: 'pool',
    sign: 'REVERBERATION',
    label: 'INDOOR POOL',
    pattern: 'tile',
    wall: 0xd7edf4,
    floor: 0x8ecbdc,
    ceil: 0xe6f5fa,
    light: 0xdcfbff,
    intensity: 26,
    distance: 22,
    height: 6.4,
    basin: true,
    // `canal` vuole di piu' della vasca: due o tre stanze di fila con la stessa
    // acqua, che passa sotto i muri. Dove non c'e' spazio per il canale (una
    // porta nel mezzo) resta la vasca singola: il tema non si perde.
    canal: true,
    props: ['pillar', 'skylight', 'bench', 'puddle'],
    extra: ['pipes', 'bin', 'mopBucket', 'clock', 'crates'],
  },
  {
    id: 'backrooms',
    sign: 'XANTHOPSIA',
    label: 'YELLOW ROOMS',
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
    // `bin` c'e' perche' i corridoi gialli erano gli unici otto del palazzo
    // senza niente di solido dentro: tutti gli altri pezzi di questo tema stanno
    // appesi al muro, e una stanza di corridoio con tre cartelli e nient'altro
    // per terra resta un disegno.
    extra: ['radiator', 'mattress', 'tv', 'pipes', 'clock', 'bin'],
  },
  {
    id: 'mall',
    sign: 'CLAUSTROPHOBIA',
    label: 'CLOSED GALLERY',
    pattern: 'linoleum',
    wall: 0xd7d3c7,
    floor: 0xbdb5a4,
    ceil: 0xcec9bd,
    light: 0xfff6e0,
    intensity: 24,
    distance: 26,
    height: 5.6,
    // La scala mobile non c'e' piu': era una rampa di nove metri in mezzo alla
    // galleria che non portava a nessun piano, e letta di fianco era un muro
    // messo di traverso. Al suo posto una pozzanghera sotto il lucernario rotto.
    props: ['shutter', 'plant', 'bench', 'skylight', 'kiosk', 'puddle'],
    extra: ['bin', 'mopBucket', 'mannequin', 'stackChairs', 'newspaperBox', 'vending'],
  },
  {
    id: 'office',
    sign: 'DYSCHRONOMETRIA',
    label: 'OFFICES',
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
    extra: ['radiator', 'noticeboard', 'vending', 'clock', 'extinguisher', 'mopBucket'],
  },
  {
    id: 'garage',
    sign: 'DEREALIZATION',
    label: '駐車場',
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
    extra: ['drum', 'tyres', 'crates', 'reel', 'pallets', 'pipes'],
  },
  {
    id: 'hotel',
    sign: 'JAMAIS VU',
    label: 'HOTEL CORRIDOR',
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
    extra: ['luggage', 'noticeboard', 'tv', 'clock', 'stackChairs'],
  },
  {
    id: 'hospital',
    sign: 'HYPOESTHESIA',
    label: 'HOSPITAL WARD',
    pattern: 'white',
    wall: 0xe3ebeb,
    floor: 0xcedfe1,
    ceil: 0xedf5f5,
    light: 0xf2ffff,
    intensity: 23,
    distance: 17,
    height: 3.3,
    low: true,
    props: ['bed', 'wheelchair', 'bench', 'door', 'sign'],
    extra: ['mopBucket', 'vending', 'clock', 'extinguisher', 'radiator'],
  },
  {
    id: 'airport',
    sign: 'DROMOMANIA',
    label: 'DEPARTURE HALL',
    pattern: 'terrazzo',
    wall: 0xd5d8d1,
    floor: 0xc1c5bc,
    ceil: 0xe1e4dd,
    light: 0xf6f7f2,
    intensity: 25,
    distance: 28,
    height: 6.4,
    props: ['seats', 'window', 'sign', 'plant'],
    extra: ['luggage', 'newspaperBox', 'clock', 'noticeboard', 'stackChairs'],
  },
  {
    id: 'supermarket',
    sign: 'ANHEDONIA',
    label: 'EMPTY SUPERMARKET',
    pattern: 'linoleum',
    wall: 0xced5ce,
    floor: 0xb7beb5,
    ceil: 0xdee4de,
    light: 0xf4fff6,
    intensity: 21,
    distance: 17,
    height: 4.6,
    props: ['shelfRow', 'freezer', 'cart', 'sign'],
    extra: ['crates', 'pallets', 'mopBucket', 'stackChairs', 'bin'],
  },
  {
    id: 'storage',
    sign: 'PALINOPSIA',
    label: '창고',
    pattern: 'concrete',
    wall: 0x7a776f,
    floor: 0x605d57,
    ceil: 0x4f4d48,
    light: 0xffd9a0,
    intensity: 16,
    distance: 12,
    height: 4.4,
    props: ['shelfRow', 'locker', 'cart'],
    extra: ['pallets', 'crates', 'drum', 'ladder', 'mattress', 'tyres', 'reel'],
  },
  {
    // Il gate: sedute in fila verso la vetrata, il tabellone, la porta a
    // soffietto del fingersi in partenza. Non e' la sala partenze (quella e'
    // 'airport', larga come una piazza): qui si aspetta, seduti, guardando fuori.
    id: 'gate',
    sign: 'LONGING',
    label: 'GATE B7',
    pattern: 'terrazzo',
    wall: 0xcfd4cf,
    floor: 0xb9c0bb,
    ceil: 0xdde3de,
    light: 0xeaf2ff,
    intensity: 24,
    distance: 24,
    height: 5.6,
    props: ['gateSeats', 'gateSeats', 'gateSeats', 'board', 'gateDoor', 'window', 'plant'],
    extra: ['luggage', 'clock', 'newspaperBox', 'stackChairs', 'vending'],
  },
  {
    // La cattedrale: navata alta, due arcate, rosone. Il soffitto e' il massimo
    // che il muro permette, e serve fino in cima: sugli archi ci corre la fascia
    // che arriva al soffitto.
    id: 'cattedrale',
    sign: 'TREMENDUM',
    label: 'CATHEDRAL',
    pattern: 'white',
    wall: 0x6a6257,
    floor: 0x4a443c,
    ceil: 0x2b2620,
    light: 0xffd9a0,
    intensity: 18,
    distance: 20,
    height: 7.2,
    // Gli arredi della navata (pilastri, banchi, altare, ceri) non stanno qui:
    // li mette `NAVES` in world.js, in fila e lungo l'asse. Un kit di arredi
    // pescati a caso e' esattamente quello che rendeva questa stanza una sala.
    props: [],
    extra: ['stackChairs', 'clock', 'extinguisher', 'noticeboard', 'radiator', 'crates', 'bench', 'plant'],
  },
  {
    // Il parco giochi al chiuso: tutto troppo grande, e in mezzo la piscina di
    // palline. Non e' un arredo, e' il pavimento: si attraversa, rallentando.
    id: 'parco',
    sign: 'REGRESSION',
    label: 'PLAY AREA',
    pattern: 'carpet',
    wall: 0x59467a,
    floor: 0x3b2c52,
    ceil: 0x241a34,
    light: 0xffd0f0,
    intensity: 20,
    distance: 18,
    height: 6.0,
    ballPit: true,
    props: ['slide', 'climbingFrame', 'softBlock', 'bench', 'hoseReel'],
    extra: ['bin', 'birdBath', 'crates', 'bicycle'],
  },
  {
    // Il salotto nero. La stanza e' quella di Twin Peaks — velluto rosso su tutte
    // le pareti, pavimento a zigzag — ma il nome non lo e': "lodge" e' la parola
    // che si copia peggio, e un salotto dice gia' quello che serve (una stanza
    // di ricevimento, con qualcuno che aspetta).
    //
    // Le tende non sono quattro teli appesi: `curtain` vuol dire che ogni cella
    // di muro della stanza prende una gonna di pieghe (scene.js, una sola
    // InstancedMesh per colore), dal pavimento al soffitto. Prima erano un
    // arredo da 2,8 m ripetuto quattro volte, e si vedeva la parete negli spazi
    // in mezzo: la stanza non era una stanza rossa, era una stanza con quattro
    // tende.
    id: 'salottonero',
    sign: 'DISSOCIATION',
    label: 'BLACK PARLOUR',
    pattern: 'chevron',
    // Le due bande del pavimento: il chiaro e' `floor`, lo scuro e'
    // `patternAccent`. Il disegno sta nella texture e non nel materiale, cosi'
    // la stanza puo' restare buia mentre il pavimento resta leggibile — che e'
    // esattamente il trucco della stanza originale.
    patternAccent: 0x121118,
    wall: 0x1d1726,
    floor: 0xf0ece4,
    ceil: 0x0a0710,
    curtain: { color: 0x8f1d2a },
    light: 0xffb27a,
    intensity: 11,
    distance: 12,
    height: 4.6,
    fog: { color: 0x08070c },
    // Solo a mano: le due sale sono un passaggio, e un passaggio che capita due
    // volte in un braccio non e' un passaggio. Fuori dai sacchetti del
    // sorteggio, le mette `SIGNATURE` in world.js, in coppia e in fila.
    manual: true,
    props: ['armchair', 'armchair', 'dais', 'floorLamp'],
    extra: ['tv', 'clock', 'stackChairs', 'noticeboard', 'plant'],
  },
  {
    // Il salotto bianco: la stessa pianta col segno opposto, le stesse tende in
    // avorio, un pavimento a zigzag appena accennato. Nessun angolo, il soffitto
    // il doppio, una luce che non fa ombre perche' viene da tutte le parti. E'
    // la stanza in cui si sta bene e non si capisce perche' se ne debba uscire.
    id: 'salottobianco',
    sign: 'FASCINANS',
    label: 'WHITE PARLOUR',
    pattern: 'chevron',
    patternAccent: 0xcac2b3,
    wall: 0xf2efe6,
    floor: 0xfbf8f1,
    ceil: 0xfbf9f2,
    curtain: { color: 0xefe8da },
    light: 0xffffff,
    intensity: 34,
    distance: 30,
    height: 7.4,
    fog: { color: 0xf4f0e4 },
    manual: true,
    props: ['stoneBowl', 'column', 'column', 'bench', 'armchair'],
    extra: ['clock', 'stackChairs', 'birdBath', 'noticeboard'],
  },
  // ------------------------------------------------------------- all'aperto
  // Quattro esterni, non quattro giapponesi: un cortile interno, una strada,
  // un giardino, un piazzale. Sono lo stesso negozio visto da fuori, la notte
  // in cui nessuno passa. Il soffitto non c'e': `height` qui e' il parapetto,
  // e la nebbia e' piu' rada perche' fuori deve vedere lontano.
  {
    id: 'cortile',
    sign: 'AGORAPHOBIA',
    label: 'COURTYARD',
    pattern: 'gravel',
    wall: 0x3a3d44,
    floor: 0x24262b,
    ceil: 0x0b1018,
    light: 0x9db7ff,
    intensity: 15,
    distance: 30,
    height: 3.2,
    outdoor: true,
    fog: { density: 0.014, color: 0x0c1220 },
    props: ['tree', 'lamp', 'bench', 'planter', 'window', 'bicycle'],
    extra: ['bin', 'drum', 'hoseReel', 'crates', 'birdBath'],
  },
  {
    id: 'strada',
    sign: 'SOLASTALGIA',
    label: 'STREET',
    pattern: 'asphalt',
    wall: 0x35373c,
    floor: 0x1b1d22,
    ceil: 0x0a0e15,
    light: 0xffa757,
    intensity: 19,
    distance: 24,
    height: 2.8,
    outdoor: true,
    fog: { density: 0.013, color: 0x0a0f1a },
    props: ['lamp', 'car', 'puddle', 'hedge', 'window', 'bicycle'],
    extra: ['bin', 'newspaperBox', 'drum', 'reel'],
  },
  {
    id: 'giardino',
    sign: 'TOPOPHILIA',
    label: 'САД',
    pattern: 'grass',
    wall: 0x2b3630,
    floor: 0x1c2620,
    ceil: 0x08101a,
    light: 0xa8d8ff,
    intensity: 13,
    distance: 34,
    height: 2.8,
    outdoor: true,
    fog: { density: 0.012, color: 0x0a1418 },
    props: ['tree', 'hedge', 'bench', 'planter', 'window'],
    extra: ['hoseReel', 'birdBath', 'bicycle', 'bin', 'crates'],
  },
  {
    // Il giardino zen: sabbia rastrellata, pietre, una lanterna. E' l'unico
    // esterno senza strada: non ci si passa, ci si sta. Le righe del rastrello
    // sono geometria, non texture, cosi' si vedono da vicino.
    id: 'zen',
    sign: 'MONO NO AWARE',
    label: 'ZEN GARDEN',
    pattern: 'gravel',
    wall: 0x39403a,
    floor: 0x2a2e28,
    ceil: 0x08101a,
    light: 0xbcd0ff,
    intensity: 12,
    distance: 36,
    height: 2.8,
    outdoor: true,
    fog: { density: 0.011, color: 0x0a1214 },
    props: ['rakedBed', 'stone', 'lantern', 'hedge', 'tree'],
    extra: ['hoseReel', 'birdBath', 'bin', 'crates'],
  },
  {
    id: 'piazzale',
    sign: 'ANOMIE',
    label: 'الميدان',
    pattern: 'concrete',
    wall: 0x43454a,
    floor: 0x282a2f,
    ceil: 0x0c1119,
    light: 0xdfe9ff,
    intensity: 21,
    distance: 38,
    height: 3.4,
    outdoor: true,
    fog: { density: 0.016, color: 0x0d1219 },
    props: ['lamp', 'car', 'planter', 'puddle', 'window'],
    extra: ['bin', 'bicycle', 'newspaperBox', 'drum'],
  },
  {
    // La passerella: il ballatoio di servizio che corre lungo la facciata e, in
    // fondo, il tratto che attraversa il vuoto. Non e' un cortile con gli
    // alberi: e' il punto in cui la stazione smette di avere un pavimento e
    // sotto, trenta metri piu' giu', c'e' un bosco. La luce e' quella che resta
    // in fondo a una gola: fredda e poca.
    id: 'ponte',
    sign: 'ACROPHOBIA',
    label: 'SKYWAY',
    pattern: 'wood',
    wall: 0x313338,
    floor: 0x221b15,
    ceil: 0x070b12,
    light: 0x9fb4d8,
    intensity: 13,
    distance: 24,
    height: 2.6,
    outdoor: true,
    // `manual` perche' la passerella non si sorteggia: la decide la pianta, un
    // cortile per braccio. Pescherla a caso vorrebbe dire un braccio con tre
    // ponti e un braccio senza.
    manual: true,
    fog: { density: 0.017, color: 0x0a0d14 },
    props: ['lamp', 'bench'],
    extra: ['stackChairs', 'luggage', 'clock', 'newspaperBox', 'bin', 'crates'],
  },
];

export const THEME_BY_ID = Object.fromEntries(THEMES.map((theme) => [theme.id, theme]));

// I locali liminali: tutte le famiglie tranne il negozio, che e' l'ingresso e
// resta quello. Anche la stanza d'ascolto entra nel sorteggio: non e' piu' la
// destinazione di una release, e' una stanza come le altre, solo piu' quieta.
export const LIMINAL_THEMES = THEMES.filter((theme) => theme.id !== 'shop');

// Chi sta bene in un corridoio (soffitto basso, niente vasca) e chi vuole una
// sala. Servono a scegliere il tema in base alla forma della stanza: un albergo
// a 3.2 m di larghezza e' un albergo, a 20 m e' un hangar.
export const CORRIDOR_THEMES = LIMINAL_THEMES.filter((theme) => theme.low && !theme.basin && !theme.outdoor);
// `manual: true` sta fuori dai sacchetti: sono gli ambienti che vanno messi in un
// punto preciso, e pescarli a caso vorrebbe dire vederli due volte con due
// significati diversi. Il sorteggio non li conosce, la pianta si'.
export const HALL_THEMES = LIMINAL_THEMES.filter((theme) => !theme.low && !theme.outdoor && !theme.manual);

// Gli esterni: non stanno in un sacchetto insieme agli interni, altrimenti un
// cortile capiterebbe in mezzo alle sale e un aeroporto in un cortile.
export const OUTDOOR_THEMES = LIMINAL_THEMES.filter((theme) => theme.outdoor && !theme.manual);
