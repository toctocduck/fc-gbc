# assets

Qui vive quello che il gioco carica come file, e il manifest che ne dichiara la licenza.

## Regola unica

Ogni file in questa cartella deve comparire in `manifest.json` con `id`, `name`, `kind`, `author`,
`source`, `license`, `modified` e, se e' un file, `file`. `npm run licences` fallisce se:

- manca uno di quei campi;
- la licenza non e' nella lista ammessa (`js/licenses.js`);
- la licenza richiede attribuzione (CC BY, OFL) e la riga `attribution` e' vuota;
- un file nella cartella non e' dichiarato nel manifest;
- `modified` e' `true` senza `changes` che descrive l'adattamento.

## Licenze ammesse

MIT, ISC, BSD-3-Clause, Apache-2.0, CC0-1.0, Unlicense, CC BY 3.0, CC BY 4.0, OFL 1.1.

Escluse, con motivo scritto in `js/licenses.js`: GPL, AGPL, LGPL (copyleft forte), CC BY-SA (share-alike),
CC BY-NC (non commerciale, e il sito accetta donazioni), CC BY-ND (vieta gli adattamenti, e convertire i
colori in palette GBC e' un adattamento).

## Aggiungere un tileset esterno

1. Metti l'immagine qui, per esempio `assets/tileset.png`, piu' un `assets/tileset.json`:

```json
{
  "image": "assets/tileset.png",
  "tileWidth": 16,
  "columns": 16,
  "mapping": { ".": 0, "#": 1, "~": 2, "=": 3, "1": 4, "2": 4, "3": 4, "4": 4 }
}
```

2. Dichiara il pacchetto nel manifest, con autore, fonte e licenza veri. Se e' CC0 non serve attribuzione,
   se e' CC BY devi scrivere la riga di attribuzione.
3. Il renderer dei tile esterni non e' ancora cablato in `js/render3d.js`: il posto giusto e' la funzione
   che genera l'atlante. Finche' non lo fai, il gioco usa i pattern procedurali e il tileset resta inattivo.

## Perche' nessun asset grafico di terzi, per ora

Tile e sprite sono generati da pattern testuali (`js/tiles.js`, `js/sprites.js`) e convertiti in texture a
runtime. E' la scelta piu' sicura sulle licenze e la piu' facile da versionare: un pacchetto CC0 puo' entrare
in qualsiasi momento passando dai controlli qui sopra, ma finche' non c'e' non c'e' nulla da attribuire.
