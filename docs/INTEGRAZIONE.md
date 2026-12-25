# Integrazione con Faircamp

Il gioco e' una pagina separata che legge un file JSON. Faircamp resta il sito canonico: non viene modificato,
non viene esteso con plugin, e non serve toccare il suo HTML.

```
tommasocroce.it          Faircamp, tutte le release, generato dal build
tommasocroce.it/play/    questo gioco, pubblicato a parte
```

## Due giochi, un catalogo

`index.html` e' il negozio di dischi in prima persona (moduli in `js/station/`). `gbc.html` e' la versione top-down in
stile Game Boy Color (moduli in `js/`). Sono entrambe complete: nessuna delle due e' una demo. Leggono lo stesso
`data/catalog.json` tramite `js/catalog.js`, quindi non esistono due copie dei dati da tenere allineate.

## Perche' non si legge l'HTML del sito dal browser

Faircamp non espone API, non pubblica una sitemap e gli slug delle release non derivano dal titolo (verificato:
`/voyages/` esiste, `/quests-music-for-roleplaying/` risponde 404). Un cliente che prova a indovinare gli URL
produce 404 e, se il sito cambia tema, smette di funzionare in silenzio.

Per questo il gioco legge `data/catalog.json`, generato una volta per build da `npm run catalog`. Nel JSON gli
URL sono assoluti e verificati alla fonte.

## Rigenerare il catalogo

```
faircamp build --destination /tmp/sito
npm run catalog -- /tmp/sito --merge data/catalog.json
npm test && npm run test:headless
```

Lo script:

1. percorre il build e prende ogni `index.html`;
2. ricava il permalink dalla posizione della cartella (`/voyages/`);
3. estrae titolo, anno, descrizione, tracklist, durate e link ai file audio;
4. normalizza i link in URL assoluti sul sito;
5. se un link audio manca, riusa quello gia' presente in `data/catalog.json` per la stessa release e la stessa
   posizione nella tracklist. Non inventa nulla.

Il parser e' tollerante di proposito: cerca testo e durate nel blocco di ogni voce di lista, non selettori CSS
che cambiano a ogni versione di Faircamp. Quando il markup cambia, il fixture in `scripts/smoke.mjs` va
aggiornato e il test lo segnala.

## La pianta dipende dal catalogo

La pianta del negozio non e' un file di coordinate: e' una funzione del numero di release. Ogni release ha la sua
sala d'ascolto, con il suo leggio e la sua copertina; fra una sala e la successiva ci sono stanze di
avvicinamento, e in fondo al percorso una porta chiusa, che e' il posto della release successiva.

Le fasce alternate sono corridoi profondi una cella (3,2 m): soffitto basso, tema da corridoio (albergo, uffici,
reparto, parcheggio, stanze gialle). Le fasce pari sono sale profonde tre o quattro celle, e il loro soffitto
parte dal tema e sale con la superficie. Il tema viene scelto in base alla forma della stanza: un aeroporto in un
corridoio da tre metri non avrebbe senso, un albergo in una sala da venti nemmeno. Le sale d'ascolto stanno solo
nelle fasce larghe.

Il numero di ali vive in `js/station/wings.js`, che nessuno scrive a mano: lo riscrivono `npm run catalog` e
`npm run streams` leggendo `data/catalog.json`. Quindi l'ordine di lavoro quando esce una release e':

```
faircamp build --destination /tmp/sito
npm run catalog -- /tmp/sito --merge data/catalog.json
npm run check
```

`npm run check` fallisce se `wings.js` e il catalogo non dicono lo stesso numero. Se invece si pubblica senza
rifare la build, il gioco non finge: il pannello della porta chiusa elenca le release presenti nel catalogo ma
non ancora nella pianta, e l'HUD avvisa con un toast.

Cosa cambia quando la discografia cresce: il numero di stanze (una sala piu' `ROUTE.approach` stanze di
avvicinamento per release, piu' `ROUTE.tail` in fondo), la lunghezza del percorso e, quando le stanze non ci
stanno piu', il lato della griglia: 33 celle fino a quattro release, 49 fino a undici, 65 oltre. Non cambia una
riga di codice: `ROUTE` in `plan.js` e' l'unico posto con i numeri da girare.

## Collisioni

Una funzione sola, `pointFree(x, z, radius)` in `js/station/world.js`, decide se un punto e' calpestabile: celle
di muro, ingombri degli arredi solidi (`SOLIDS`), spalle delle porte (`DOOR_CHEEKS`), vasca. La usano il
movimento (`sim.js`), la validazione del mondo e la partita simulata (`scripts/headless-station.mjs`), che cerca
il cammino su una griglia da mezzo metro con la stessa funzione. Se un mobile chiude un passaggio, il test a piedi
non arriva al terminale e la suite fallisce.

## Stato degli stream

`data/catalog.json` contiene quattro release reali con titoli, tracklist e durate verificate, e 30 brani su 30
con lo stream preso dalle `playlist.m3u` che Faircamp pubblica accanto a ogni release. Il pulsante "Ascolta" e'
quindi attivo sia nei pannelli del negozio sia nel jukebox della versione Game Boy. Se un giorno una release
resta senza playlist, quella release torna senza stream: la regola e' che se il numero di file non combacia con
il numero di brani, non si indovina niente.

## Pubblicazione

1. Il repository `toctocduck/fc-gbc` ha Pages attivo dal branch `main`, cartella `/ (root)`, con `.nojekyll`.
   La radice serve il negozio, `/gbc.html` la versione Game Boy, `/credits.html` le licenze.
2. Il gioco risponde su `https://toctocduck.github.io/fc-gbc/`.
3. Per servirlo sotto `tommasocroce.it/play/` ci sono due strade: un reverse proxy che monta il repository
   accanto al build Faircamp, oppure una copia dei file del gioco dentro `play/` nella cartella pubblicata da
   Faircamp. La seconda e' piu' semplice ma va rifatta a ogni deploy del sito.

Se il gioco sta su un dominio diverso, nessun problema: legge solo i propri file e linka il sito con URL
assoluti.

## Licenze

- Il gioco e' MIT. Faircamp e' GPL-3.0 e resta uno strumento di build: non viene ridistribuito con il gioco,
  quindi non ci sono obblighi di copyleft sul gioco. Questa distinzione va tenuta: se un giorno il gioco
  includesse codice Faircamp vendorizzato, la licenza del gioco dovrebbe cambiare.
- three.js e' MIT e viene caricato da CDN, dichiarato in `assets/manifest.json`.
- Un asset grafico o audio di terzi entra solo con licenza ammessa da `js/licenses.js` e riga di attribuzione
  in `credits.html` quando la licenza la richiede.
