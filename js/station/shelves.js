// Il catalogo diventa la pianta.
//
// Ogni release occupa un certo numero di stanze, e quante ne occupa dipende da
// quanto dura: un album da ottantasette minuti e' un appartamento di stanze, un
// singolo da tre minuti e' una stanza sola. Camminare un braccio vuol dire
// attraversare un pezzo di discografia in ordine, dall'inizio alla fine.
//
// Le tre regole, e ognuna serve a una cosa che si vede camminando:
//
// 1. minimo una stanza a release. Anche il singolo da due minuti e' un posto in
//    cui si entra: se certe release non avessero una porta, il catalogo non
//    sarebbe la mappa, sarebbe un campione.
// 2. il resto delle stanze va in proporzione ai minuti, con il metodo dei resti
//    piu' grossi. Serve *esatto*: la somma deve dare il numero di stanze che il
//    braccio ha davvero, altrimenti restano stanze senza release o release
//    senza stanza, e la pianta non torna.
// 3. i bracci durano uguale. Si taglia la sequenza del catalogo in blocchi
//    contigui di minuti quasi uguali: tre camminate da venti minuti invece di
//    una da un'ora e due da tre minuti.
//
// Contigui e non a caso: l'ordine di cammino e' l'ordine del catalogo, quindi il
// braccio e' un periodo, non un campione. Chi riconosce una release sa dove si
// trova.
import { RECORDS } from './records.js';

// Quante stanze tocca a ogni release di una lista, dato il numero di stanze
// disponibili. Restituisce un array di interi che somma esattamente a `budget`.
export function allocateRooms(records, budget) {
  if (!Array.isArray(records) || !records.length) return [];
  const rooms = records.map(() => 1);
  const spare = Math.floor(budget) - records.length;
  if (spare < 0) {
    throw new Error(`allocazione impossibile: ${records.length} release in ${budget} stanze, ne serve almeno una a testa`);
  }
  if (spare === 0) return rooms;
  const minutes = records.reduce((sum, record) => sum + Math.max(0, record.minutes || 0), 0);
  // Se nessuna release dichiara una durata, il tempo non puo' decidere: si
  // divide per numero di brani, che e' l'unica misura che c'e'.
  const weight = (record) => (minutes > 0
    ? Math.max(0, record.minutes || 0)
    : Math.max(1, record.tracks || 1));
  const total = records.reduce((sum, record) => sum + weight(record), 0) || records.length;
  const exact = records.map((record) => (weight(record) / total) * spare);
  const taken = exact.map((value) => Math.floor(value));
  const used = taken.reduce((sum, value) => sum + value, 0);
  // I resti piu' grossi per primi, a parita' di resto l'indice piu' basso: il
  // risultato non deve dipendere dall'ordine in cui il motore ha iterato.
  const order = records
    .map((record, index) => ({ index, rest: exact[index] - taken[index] }))
    .sort((a, b) => (b.rest - a.rest) || (a.index - b.index));
  for (let i = 0; i < spare - used; i += 1) taken[order[i].index] += 1;
  return taken.map((value, index) => rooms[index] + value);
}

// Taglia il catalogo in `arms` blocchi contigui di minuti quasi uguali.
// Restituisce un array di array di release, in ordine.
export function splitByMinutes(records, arms) {
  const count = Math.max(1, Math.floor(arms));
  if (count === 1) return [records.slice()];
  const total = records.reduce((sum, record) => sum + Math.max(1, record.minutes || 0), 0);
  const cuts = [];
  let sum = 0;
  const cumulative = records.map((record) => {
    sum += Math.max(1, record.minutes || 0);
    return sum;
  });
  for (let part = 1; part < count; part += 1) {
    const target = (total * part) / count;
    let best = cuts.length ? cuts[cuts.length - 1] + 1 : 0;
    let bestGap = Infinity;
    for (let i = best; i < records.length - (count - part); i += 1) {
      const gap = Math.abs(cumulative[i] - target);
      if (gap < bestGap) { bestGap = gap; best = i + 1; }
    }
    cuts.push(best);
  }
  const blocks = [];
  let from = 0;
  cuts.forEach((cut) => {
    blocks.push(records.slice(from, cut));
    from = cut;
  });
  blocks.push(records.slice(from));
  return blocks;
}

// Taglia il catalogo in `arms` blocchi contigui di release in numero quasi
// uguale. E' la divisione che si usa, e non quella a minuti, per una ragione
// che i numeri impongono: le stanze vere della stazione sono sessanta in tutto,
// venti per braccio, e le release cinquantanove. Con un minimo di una stanza a
// testa l'unica divisione possibile e' quella a numero. Il tempo resta la
// misura di quanto e' grande la stanza, non di quante stanze toccano.
export function splitByCount(records, arms) {
  const count = Math.max(1, Math.floor(arms));
  const blocks = [];
  let from = 0;
  for (let part = 0; part < count; part += 1) {
    const size = Math.floor(records.length / count) + (part < records.length % count ? 1 : 0);
    blocks.push(records.slice(from, from + size));
    from += size;
  }
  return blocks;
}

// La pianta del catalogo: per ogni braccio, la lista di release con le sue
// stanze. `roomsPerArm` e' quante stanze ha davvero quel braccio.
export function shelves({ arms = 3, roomsPerArm = [], balance = 'count', records = RECORDS } = {}) {
  const blocks = balance === 'minutes' ? splitByMinutes(records, arms) : splitByCount(records, arms);
  return blocks.map((block, index) => {
    const budget = roomsPerArm[index] ?? block.length;
    const counts = allocateRooms(block, budget);
    return block.map((record, i) => ({ record, rooms: counts[i] }));
  });
}

// Quante stanze in tutto chiede il catalogo, con un dato numero di stanze per
// braccio. Serve ai test e alle statistiche.
export function totalRooms(plan) {
  return plan.reduce((sum, shelf) => sum + shelf.reduce((n, entry) => n + entry.rooms, 0), 0);
}
