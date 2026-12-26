// Il piano del percorso, senza geometria: quante stanze servono, quanto deve
// essere grande la griglia, dove cadono i corridoi e i cortili.
//
// Il percorso non dipende piu' dal catalogo. Prima una release, un'ala: la pianta
// si allungava a ogni disco pubblicato, e con 59 release sarebbero servite 239
// stanze, cioe' due chilometri di camminata per arrivare in fondo. Adesso la
// lunghezza e' fissa e la discografia sta tutta nell'iPod che si tiene in mano:
// si cammina per vedere i posti, si ascolta in shuffle, e la scaletta la sceglie
// chi cammina salvando i brani che gli piacciono.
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
  wings: 15,           // ali di stanze: fisse, non legate al numero di release
  minWidth: 4,        // celle minime di larghezza di una stanza
  entranceWidth: 6,   // il negozio all'ingresso e' piu' largo: ci sta il banco
  approach: 3,        // stanze fra una fascia e la successiva, prima di un'altra sala
  tail: 2,            // stanze dopo l'ultima sala, fino alla porta chiusa
  corridorDepth: 1,   // una fascia di corridoio e' profonda una cella (3.2 m)
  minBand: 3,         // profondita' minima di una sala, in celle (9.6 m)
  maxBand: 4,         // profondita' massima di una sala (12.8 m)
  corridorEvery: 2,   // una fascia di corridoio ogni due fasce
  widths: 6,          // celle minime per ospitare una stanza in una fascia
  grids: [33, 49, 65, 81, 97, 113, 129],

  // Ogni due fasce larghe una e' all'aperto: un cortile, una strada, un
  // giardino. Non e' un locale in piu' da arredare, e' l'uscita: il percorso
  // esce dal chiuso e rientra, e da fuori si vede la facciata da cui si e'
  // usciti. Una fascia all'aperto e' una stanza sola lunga quanto la griglia,
  // quindi si attraversa tutta in linea retta. Non conta nel numero di stanze
  // necessarie: e' un luogo di passaggio, non una stanza di avvicinamento.
  outdoorEvery: 2,    // una fascia all'aperto ogni due fasce larghe
  outdoorMin: 4,      // profondita' minima di un cortile, in celle (12.8 m)
  outdoorMax: 6,      // profondita' massima (19.2 m)
};

// Quante stanze stanno affiancate in una fascia.
export function roomsPerBand(grid = ROUTE.grids[0]) {
  return Math.max(3, Math.floor((grid - 1) / ROUTE.widths));
}

// Quante stanze al chiuso servono. Le fasce all'aperto si aggiungono a queste:
// sono cortili, non stanze da arredare. Il numero non dipende dal catalogo:
// con 4 release o con 59 il percorso e' lo stesso.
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

// Stima per difetto, fasce tutte larghe: il numero di stanze che una griglia
// contiene di sicuro. Serve solo a scegliere la griglia, quindi meglio
// abbondare: una griglia in piu' costa nulla, una pianta che non entra e' un
// errore in avvio.
export function bandCapacity(grid) {
  return roomsPerBand(grid) * Math.floor((grid - 1) / (ROUTE.maxBand + 1));
}

// La griglia piu' piccola che contiene tutte le stanze necessarie. La pianta
// cresce a scatti: 33 celle finche' basta, poi 49, poi 65.
export function gridFor(wings = ROUTE.wings) {
  const need = roomsNeeded(wings);
  const fit = ROUTE.grids.find((grid) => bandCapacity(grid) >= need);
  return fit || ROUTE.grids[ROUTE.grids.length - 1];
}
