// I primi novanta secondi, in due righe.
//
// Il gioco comincia con la musica gia' accesa (startListening fa partire il
// primo brano) ma fino a ieri la prima cosa che si leggeva era "enjoy the walk:
// E saves the track, space pauses it", cioe' un manuale. Due righe, invece:
// la prima dice che il negozio e' chiuso e che cosa sta suonando — sapere il
// titolo e' la differenza fra una radio accesa e una scelta; la seconda dice
// cosa c'e' davanti, perche' il muro dei dischi e' il gioco e da solo non lo
// spiega.
//
// Le righe stanno qui e non dentro main.js perche' il testo si prova: sono
// l'unica parte del gioco che si legge prima di aver capito cosa si sta
// guardando, e una riga sbagliata qui costa piu' di cento stanze.
export const OPENING_DELAY = 6000;

export function openingLines(track = null) {
  const title = track && typeof track.title === 'string' && track.title.trim() ? track.title.trim() : null;
  return [
    title
      ? `the shop is closed, and the iPod is already playing: ${title}`
      : 'the shop is closed, and the iPod is already playing',
    'the wall in front of you is the whole discography: ENTER takes a record off it. E saves the track you are hearing',
  ];
}
