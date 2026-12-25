# Integrazione con Faircamp e con il motore esistente

Note tecniche di questa prova. Servono a chi deve decidere se e come andare
avanti, non a chi legge il codice.

## 1. Perche' il gioco sta su un percorso separato

Faircamp e' un generatore statico e non ha API, non ha sitemap, non ha entita'
"pagina" esposta. Gli unici agganci sono:

- `site.assets`: file copiati nel sito, tutti piatti, senza sottocartelle;
- `site.metadata`: tag inseriti in `<head>`, con riferimenti `{{file}}`.

Da qui la scelta: il sito HTML resta canonico in `/`, il gioco vive in `/play/`
(o in un repository separato pubblicato su GitHub Pages, come in questa prova) e
i due si parlano con un file: `data/catalog.json`.

Il gioco non legge il DOM del sito. Il sito non sa che il gioco esiste, se non
per un link. E' l'unico modo per non pagare due volte la manutenzione.

## 2. Il catalogo va generato dai sorgenti, non dall'HTML

Gli slug di Faircamp non sono prevedibili (verificato: URL indovinati come
`/quests-music-for-roleplaying/` restituiscono 404). Quindi:

- si leggono le cartelle delle release, con titoli e durate;
- si scrivono `permalink` espliciti, mai dedotti;
- si accetta che il file sia parziale finche' gli URL degli stream non vengono
  presi da una build reale.

`scripts/build-catalog.mjs` fa la prima parte. Per la seconda serve un passo in
piu': costruire il sito reale e mappare file audio -> URL pubblicati, oppure
chiedere a Faircamp di esporre i suoi metadati in un file macchina.

## 3. Cosa cambierebbe innestando lazy-rpg-maker

Il motore gia' esistente (top-down stile GBC, MIT, scene con portali e dialoghi,
export in un solo `game.html`) avrebbe dato gratis: editor mappe, dialoghi,
quest, capitoli. Non e' stato usato qui per tre motivi concreti:

1. `TILE_SIZE = 16` e personaggi alti 24px: l'estetica diventa "GBC da vicino",
   non fedele al pixel 8x8. Accettabile, ma e' un'altra cosa.
2. La musica e' una ricetta tracker dentro il progetto, non un file audio: per
   riprodurre gli stream Faircamp servirebbe modificare `src/shared/music.ts`,
   `sound.ts` e `export-html.ts`.
3. Il progetto ha un formato `version: 14` e un export a file singolo: comodo per
   distribuire, scomodo per leggere un catalogo esterno a runtime.

Se la direzione e' "un gioco completo con capitoli e quest", conviene partire da
li' e aggiungere un lettore del catalogo. Se la direzione e' "il catalogo come
interfaccia, piccolo e manutenibile", questo repository e' gia' la base giusta.

## 4. Cosa serve per gli stream veri

1. Costruire il sito Faircamp reale.
2. Estrarre dalla build la corrispondenza release -> file audio pubblicati.
3. Riempire `stream` per ogni traccia e per ogni release in
   `data/catalog.json`.
4. Verificare i CORS: gli stream serviti dallo stesso dominio del gioco non hanno
   problemi, da un dominio diverso servono header `Access-Control-Allow-Origin`,
   che un hosting statico generico non offre. Se il gioco resta su
   `toctocduck.github.io` e gli stream su `tommasocroce.it`, il browser blocca la
   lettura via Web Audio ma non un normale elemento `<audio>`: il codice usa
   `<audio>`, quindi funziona, senza analisi del segnale.
5. Attenzione alla larghezza di banda: nessuna transcodifica automatica lato
   gioco.

## 5. Come aggiungere una quinta release

1. Aggiungere il tile porta in `js/tiles.js` (cinque e' gia' un numero: `5`).
2. Disegnare l'edificio in `js/world.js`.
3. Aggiungere la porta a `DOORS` e la mappatura in `releaseForDoor`.
4. Il pannello della release funziona senza altre modifiche.

Oltre le otto porte conviene un menu nel villaggio: la mappa a 160x144 non
sopporta un catalogo crescente senza diventare illeggibile.

## 6. Scelte che si possono ribaltare senza dolore

- Il font e' disegnato a mano: si puo' sostituire con un vero font GBC a 8x8,
  cambiando solo `js/font.js`.
- I tile sono pattern testuali: si possono sostituire con uno spritesheet,
  cambiando solo `drawTile`.
- Gli NPC sono dati in `js/world.js`: aggiungerne uno costa cinque righe.
- L'audio e' un oscillatore: sostituirlo con un chip emulator non tocca il gioco.
