# fc-gbc

Il catalogo Faircamp di [tommasocroce.it](https://tommasocroce.it) trasformato in
una mappa da esplorare a piedi, con i vincoli di un Game Boy Color: 160x144
pixel, tile da 8x8, quattro colori, nessuna rotazione, nessun filtro.

Questo repository e' una prova di fattibilita' funzionante, non un gioco finito.
Serve a rispondere a una domanda sola: il catalogo di un sito Faircamp puo'
diventare l'interfaccia di un gioco senza riscrivere il sito? La risposta che il
codice dimostra e' si', a condizione di tenere il gioco su un percorso separato e
di generare un indice dei contenuti dai sorgenti del sito.

Anteprima: <https://toctocduck.github.io/fc-gbc/>

## Cosa c'e' dentro

- motore 2D scritto a mano, senza dipendenze, canvas 2D a 160x144 con scala
  intera (i pixel restano quadrati);
- mondo di quattro schermate da 20x18 tile: villaggio, parco, bosco, riva;
- movimento su griglia con passo interpolato, collisioni, cambio schermata
  istantaneo come su Game Boy;
- NPC con dialoghi a pagine, targhe, panchina, jukebox;
- quattro porte che aprono le prime quattro release del catalogo, con elenco
  brani;
- suoni generati con oscillatori (nessun file audio nel repository);
- catalogo letto da `data/catalog.json`, generato dai sorgenti Faircamp;
- salvataggio delle porte visitate in `localStorage`;
- 36 test unitari e una partita simulata che girano con Node, senza browser.

## Come si gioca

| tasto | azione |
| --- | --- |
| frecce | cammina |
| Z o Invio | agisci, parla, apri |
| X | esci dal pannello |
| M | audio on/off |
| Esc | torna al titolo |

Su touch compaiono il pad direzionale e i due tasti; sono nascosti quando il
puntatore e' un mouse.

## Comandi

```sh
npm test              # 36 test, nessuna dipendenza
npm run test:headless # partita simulata, 1000+ frame
npm run serve         # http://127.0.0.1:8080/
npm run catalog -- --root ../tommasocroce.it   # rigenera data/catalog.json
```

## Struttura

```
index.html           pagina unica, canvas piu' il pad touch
css/style.css        cornice da console portatile
js/config.js         dimensioni, palette, tempi
js/screen.js         superficie 160x144 con ritaglio ai bordi
js/font.js           font 5x7 esadecimale, 24 colonne di testo
js/tiles.js          disegno dei tile 8x8 e regole di collisione
js/sprites.js        sprite 8x16 del giocatore e degli NPC
js/world.js          le quattro schermate, gli NPC, le targhe
js/player.js         movimento a griglia, testabile senza DOM
js/dialogue.js       box di testo, linguetta del nome, pagine
js/catalog.js        parse e validazione del catalogo
js/audio.js          oscillatori e lettore degli stream
js/input.js          tastiera e pad touch, con fronti di salita
js/game.js           macchina a stati e disegno
js/main.js           avvio, loop, caricamento del catalogo
scripts/             generatore del catalogo, test, partita simulata, server
```

## Il catalogo

`data/catalog.json` e' l'unico contratto tra sito e gioco. Il formato e' questo:

```json
{
  "schema": 1,
  "site": "https://tommasocroce.it",
  "releases": [
    {
      "title": "Voyages",
      "permalink": "/voyages/",
      "stream": null,
      "tracks": [{ "title": "Nature Design", "duration": 213, "stream": null }]
    }
  ]
}
```

Lo script `scripts/build-catalog.mjs` legge le cartelle delle release dal
progetto Faircamp (non l'HTML generato), prende titoli e durate, e scrive il
JSON. Il file attualmente nel repository e' un seed scritto a mano con i titoli
reali delle prime quattro release: le durate e gli URL degli stream mancano.

## Limiti noti, senza giri di parole

1. Gli stream non partono. Faircamp non espone una API e i nomi dei file audio
   pubblicati non sono ricavabili dai sorgenti: vanno letti da una build reale.
   Finche' `stream` e' `null` il pannello della release mostra i brani e dice
   "stream non disponibile". Il gioco resta giocabile, ma non e' ancora un
   lettore.
2. Le durate mancano nello stesso modo: `ffprobe` sui sorgenti le ricava, il seed
   no.
3. Quattro porte, non 59 release. Il mondo e' una mappa disegnata a mano, non
   generata: aggiungere release significa disegnare altri edifici o aggiungere
   un menu.
4. Gli slug dei permalink sono ipotesi. Vanno verificati sulla build pubblicata.
5. Nessuna copertina: gli sprite sono disegnati in pixel, le immagini del sito
   non entrano nel quadro senza conversione a palette GBC.
6. Il font 5x7 copre ASCII stampabile, non le accentate: "citta'" invece di
   "città". Scelta volutamente da console.

## Deploy

GitHub Pages dal branch `main`, cartella radice. Il file `.nojekyll` evita che
Jekyll scarti i moduli ES. Dopo ogni push: Settings > Pages > Deploy from a
branch > `main` / `/ (root)`.

## Licenza

MIT, vedi [LICENSE](LICENSE).
