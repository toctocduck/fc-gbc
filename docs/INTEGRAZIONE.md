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

## Cosa manca oggi

`data/catalog.json` contiene quattro release reali con titoli, tracklist e durate verificate, ma `stream: null`
su ogni brano. Il build Faircamp non era disponibile, e gli URL dei file audio non si possono dedurre: tre
tentativi di indovinarli (`/voyages/nature-design.mp3`, `/voyages/nature_design.mp3`,
`/voyages/1-nature-design.mp3`) rispondono 404. Con gli stream a `null` il pannello disabilita "Ascolta",
mostra "STREAM NON DISPONIBILE" e lascia il link alla pagina vera: preferisco un gioco muto e onesto a un gioco
che finge.

Appena `npm run catalog` gira su un build, l'audio parte senza toccare una riga di codice: il negozio abilita
"Ascolta" nel pannello della release e nel giradischi, la pagina Game Boy fa lo stesso nel jukebox. Fino ad
allora i due giochi restano muti per scelta, non per dimenticanza.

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
