// I tasti premuti, per nome e senza sorprese.
//
// Il difetto che questo file esiste per evitare: con Shift premuto il browser
// manda "W", e quando si lascia Shift prima di W il tasto rilasciato arriva come
// "w". Se lo stato tiene le stringhe come sono, "W" resta dentro per sempre e il
// corpo continua a camminare da solo. Quindi si normalizza a minuscolo tutto cio'
// che e' un carattere singolo, in entrata e in uscita, e i comandi si confrontano
// sempre con la forma normalizzata.
//
// Nessun DOM qui: cosi' la sequenza si puo' provare nei test.

// Un carattere solo (lettere, cifre, punteggiatura) diventa minuscolo; i nomi
// lunghi ("Shift", "ArrowUp", "Enter", "Escape") restano come sono.
export function keyName(key) {
  if (typeof key !== 'string') return '';
  return key.length === 1 ? key.toLowerCase() : key;
}

// `lists` e' la mappa dei comandi, per esempio KEYS di config.js:
// { forward: ['ArrowUp', 'w', 'W'], run: ['Shift'], ... }
export function createKeyState(lists = {}) {
  const held = new Set();

  function matches(command, key) {
    const name = keyName(key);
    if (!name) return false;
    return (lists[command] || []).some((raw) => keyName(raw) === name);
  }

  return {
    press(key) {
      const name = keyName(key);
      if (name) held.add(name);
    },
    release(key) {
      const name = keyName(key);
      if (name) held.delete(name);
    },
    clear() {
      held.clear();
    },
    // Il comando e' attivo se almeno uno dei suoi tasti risulta premuto.
    down(command) {
      for (const key of held) {
        if (matches(command, key)) return true;
      }
      return false;
    },
    matches,
    // Quanti tasti sono premuti: serve ai test per accorgersi di un tasto fantasma.
    size() {
      return held.size;
    },
  };
}
