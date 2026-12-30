// Il piano della stazione, senza geometria: quanti bracci, quanto sono larghi,
// quante stanze servono per ognuno, quanto deve essere grande la griglia.
//
// Prima era un percorso solo: una catena a zig-zag che dal negozio arriva alla
// porta in fondo passando per sessantasei stanze. Chi camminava non sceglieva
// mai niente. Adesso la stazione e' un albero: il negozio e' il tronco, e da li'
// partono tre bracci indipendenti, ognuno lungo quanto basta per essere una
// camminata intera e non un corridoio di passaggio. In fondo a ogni braccio c'e'
// una porta che riporta all'inizio: non si finisce, si ricomincia da un'altra
// parte.
//
// Le fasce non sono tutte uguali: una fascia larga (sala) e una stretta
// (corridoio) si alternano. Senza corridoi il negozio era una fila di stanzoni
// tutti uguali, larghi come piazze e bassi come cantine: le proporzioni sono
// meta' dell'atmosfera. Con i corridoi il passo e' di 3.2 m e il soffitto e'
// vicino, poi si apre una sala.
//
// Questo file non importa niente: lo usano config.js (per la griglia) e
// layout.js (per la pianta), quindi non puo' dipendere da nessuno dei due.

export const ROUTE = {
  arms: 3,            // bracci: il negozio in mezzo, uno a sinistra e uno a destra
  wings: 12,          // ali di stanze per braccio: fisse, non legate alle release
  armWidth: 33,       // celle di larghezza di un braccio (105 m)
  shopDepth: 4,       // righe del negozio: una sala larga, non un corridoio
  minWidth: 4,        // celle minime di larghezza di una stanza
  // Il negozio e' una stanza, non una fascia: quattro celle di larghezza e tre
  // di profondita' (12,8 x 9,6 m), con l'atrio sotto che smista le tre uscite.
  // Prima era largo quanto l'intero braccio centrale -- 105 x 12,8 m, milledue-
  // cento metri quadri con due lampade -- e sembrava una sala d'attesa, non un
  // negozio di dischi.
  entranceWidth: 4,
  approach: 3,        // stanze fra una fascia e la successiva, prima di un'altra sala
  tail: 2,            // stanze dopo l'ultima sala, fino alla porta in fondo
  corridorDepth: 1,   // una fascia di corridoio e' profonda una cella (3.2 m)
  minBand: 3,         // profondita' minima di una sala, in celle (9.6 m)
  maxBand: 4,         // profondita' massima di una sala (12.8 m)
  corridorEvery: 2,   // una fascia di corridoio ogni due fasce
  widths: 6,          // celle minime per ospitare una stanza in una fascia
  maxArmHeight: 140,  // righe disponibili per un braccio: ci sta comodo

  // Ogni due fasce larghe una e' all'aperto: un cortile, una strada, un
  // giardino. Non e' un locale in piu' da arredare, e' l'uscita: il percorso
  // esce dal chiuso e rientra, e da fuori si vede la facciata da cui si e'
  // usciti. Una fascia all'aperto e' una stanza sola lunga quanto il braccio,
  // quindi si attraversa tutta in linea retta.
  outdoorEvery: 2,    // una fascia all'aperto ogni due fasce larghe
  outdoorMin: 4,      // profondita' minima di un cortile, in celle (12.8 m)
  outdoorMax: 6,      // profondita' massima (19.2 m)
};

// Quante stanze stanno affiancate in una fascia di un braccio largo `width`.
export function roomsPerBand(width = ROUTE.armWidth) {
  return Math.max(3, Math.floor((width - 1) / ROUTE.widths));
}

// Quante stanze al chiuso servono in un braccio. Le fasce all'aperto si
// aggiungono a queste: sono cortili, non stanze da arredare. Il numero non
// dipende dal catalogo: con 4 release o con 59 il percorso e' lo stesso.
export function roomsNeeded(wings = ROUTE.wings) {
  const count = Math.max(1, Math.floor(wings));
  return 1 + count * (ROUTE.approach + 1) + ROUTE.tail;
}

// La fascia numero `index` e' un corridoio? Una si' e una no, a partire dalla
// seconda: si entra dal negozio, si attraversa un corridoio, poi una sala.
export function isCorridorBand(index) {
  return index % ROUTE.corridorEvery === ROUTE.corridorEvery - 1;
}

// La fascia numero `index` e' all'aperto? Solo le fasce larghe, e solo una ogni
// `outdoorEvery`: la seconda, poi la sesta, poi la decima. La prima resta al
// chiuso (si entra da dentro), e ogni cortile ha dopo di se' almeno una fascia
// di stanze: uscire e rientrare e' il ritmo del percorso.
export function isOutdoorBand(index) {
  if (index <= 0) return false;
  if (index % ROUTE.corridorEvery !== 0) return false;
  return (index / ROUTE.corridorEvery) % ROUTE.outdoorEvery === 1;
}

// La larghezza totale della griglia: i bracci affiancati, un muro fra l'uno e
// l'altro, e i due muri di bordo.
export function gridWidth(arms = ROUTE.arms, width = ROUTE.armWidth) {
  return 2 + arms * width + (arms - 1);
}

// Dove comincia la prima cella del braccio `index`.
export function armX0(index, width = ROUTE.armWidth) {
  return 1 + index * (width + 1);
}

// La riga in cui comincia la prima fascia di ogni braccio: sotto il negozio,
// con una riga di muro in mezzo.
// Sotto il negozio ci sono due file: quella di muro con la sua porta, e l'atrio
// che smista. I bracci cominciano dopo, oltre la fila di muro dei loro ingressi.
export function armsY0(shopDepth = ROUTE.shopDepth) {
  return shopDepth + 3;
}

// Quante stanze in tutto, negozio e corridoi d'ingresso compresi. Serve ai test
// e alle statistiche, non alla geometria.
export function stationRooms(wings = ROUTE.wings, arms = ROUTE.arms) {
  // Il negozio, l'atrio, i corridoi d'ingresso dei bracci laterali, e i bracci.
  return 2 + (arms - 1) + arms * roomsNeeded(wings);
}
