// Il piano del percorso, senza geometria: quante stanze servono, quanto deve
// essere grande la griglia, dove cadono le sale d'ascolto.
//
// Una release, un'ala. Fra una sala d'ascolto e la successiva ci sono stanze di
// avvicinamento: il percorso e' la discografia, attraversata a piedi. Il numero
// di ala viene dal catalogo (js/station/wings.js, generato dalla build), quindi
// quando esce una release nuova la pianta si allunga da sola.
//
// Questo file non importa niente: lo usano config.js (per la griglia) e
// layout.js (per la pianta), quindi non puo' dipendere da nessuno dei due.

export const ROUTE = {
  minWidth: 5,      // celle minime di larghezza di una stanza
  entranceWidth: 8, // il negozio all'ingresso e' piu' largo: ci sta il banco
  approach: 2,      // stanze fra una sala d'ascolto e la successiva
  tail: 2,          // stanze dopo l'ultima sala, fino alla porta chiusa
  minBand: 4,       // altezza minima di una fascia di stanze, in celle
  maxBand: 6,       // altezza massima
  widths: 8,        // celle minime per ospitare una stanza in una fascia
  grids: [33, 49, 65, 81, 97, 113, 129],
};

// Quante stanze stanno affiancate in una fascia.
export function roomsPerBand(grid = ROUTE.grids[0]) {
  return Math.max(3, Math.floor((grid - 1) / ROUTE.widths));
}

// Quante stanze servono per una discografia di `wings` release.
export function roomsNeeded(wings = 1) {
  const count = Math.max(1, Math.floor(wings));
  return 1 + count * (ROUTE.approach + 1) + ROUTE.tail;
}

// Stima per difetto, fasce tutte alte: il numero di stanze che una griglia
// contiene di sicuro. Serve solo a scegliere la griglia, quindi meglio
// abbondare: una griglia in piu' costa nulla, una pianta che non entra e' un
// errore in avvio.
export function bandCapacity(grid) {
  return roomsPerBand(grid) * Math.floor((grid - 1) / (ROUTE.maxBand + 1));
}

// La griglia piu' piccola che contiene tutte le stanze necessarie. La pianta
// cresce a scatti: 33 celle finche' basta, poi 49, poi 65.
export function gridFor(wings = 1) {
  const need = roomsNeeded(wings);
  const fit = ROUTE.grids.find((grid) => bandCapacity(grid) >= need);
  return fit || ROUTE.grids[ROUTE.grids.length - 1];
}

// Posizione di ogni sala d'ascolto nell'ordine di cammino. La prima stanza e' il
// negozio, l'ultima e' quella davanti alla porta chiusa, quindi le sale si
// distribuiscono in mezzo, a distanza regolare.
export function releasePositions(totalRooms, wings = 1) {
  const count = Math.max(1, Math.floor(wings));
  const span = Math.max(count, totalRooms - 1 - ROUTE.tail);
  const positions = [];
  for (let index = 0; index < count; index += 1) {
    const at = 1 + Math.round(((index + 1) * span) / count);
    positions.push(Math.min(totalRooms - 1, Math.max(1, at)));
  }
  return positions;
}
