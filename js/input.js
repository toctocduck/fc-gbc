// Tastiera e, se presente, il pad touch. L'oggetto espone solo `dir` e
// `pressed(nome)`, cosi' i test non hanno bisogno di un browser.

export const MOVE_KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};

export const ACTION_KEYS = {
  z: 'a',
  Z: 'a',
  Enter: 'start',
  ' ': 'a',
  x: 'b',
  X: 'b',
  Escape: 'back',
  Backspace: 'back',
  m: 'mute',
  M: 'mute',
};

const MOVE_ORDER = ['up', 'down', 'left', 'right'];

export function createInput() {
  const held = new Set();
  const edges = new Set();
  const order = [];
  let detach = null;

  const input = {
    get dir() {
      for (let i = order.length - 1; i >= 0; i--) {
        const name = order[i];
        if (MOVE_ORDER.includes(name) && held.has(name)) return name;
      }
      return null;
    },
    down: (name) => held.has(name),
    // pressed consuma il fronte di salita: un tasto = una azione.
    pressed(name) {
      if (!edges.has(name)) return false;
      edges.delete(name);
      return true;
    },
    press(name) {
      if (!held.has(name)) {
        held.add(name);
        edges.add(name);
        order.push(name);
      }
      return input;
    },
    release(name) {
      held.delete(name);
      const index = order.lastIndexOf(name);
      if (index !== -1) order.splice(index, 1);
      return input;
    },
    reset() {
      held.clear();
      edges.clear();
      order.length = 0;
      return input;
    },
  };

  input.attach = (target) => {
    if (!target || typeof target.addEventListener !== 'function') return input;
    const onKeyDown = (event) => {
      const move = MOVE_KEYS[event.key];
      const action = ACTION_KEYS[event.key];
      if (move) {
        input.press(move);
        if (typeof event.preventDefault === 'function') event.preventDefault();
        return;
      }
      if (action) {
        input.press(action);
        if (typeof event.preventDefault === 'function') event.preventDefault();
      }
    };
    const onKeyUp = (event) => {
      const move = MOVE_KEYS[event.key];
      const action = ACTION_KEYS[event.key];
      if (move) input.release(move);
      if (action) input.release(action);
    };
    const onBlur = () => input.reset();

    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('blur', onBlur);
    detach = () => {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
    };
    return input;
  };

  input.detach = () => {
    if (detach) detach();
    detach = null;
    return input;
  };

  // Il pad touch resta opzionale: se gli elementi non ci sono, non succede nulla.
  input.attachPad = (pad) => {
    if (!pad) return input;
    const bind = (element, name) => {
      if (!element || typeof element.addEventListener !== 'function') return;
      const start = (event) => {
        input.press(name);
        if (typeof event.preventDefault === 'function') event.preventDefault();
      };
      // Anche le azioni si rilasciano: senza il rilascio `held` resta sporco
      // e i pulsanti successivi non producono piu' un fronte di salita.
      const end = () => {
        input.release(name);
      };
      element.addEventListener('pointerdown', start);
      element.addEventListener('pointerup', end);
      element.addEventListener('pointercancel', end);
      element.addEventListener('pointerleave', end);
    };
    bind(pad.querySelector?.('[data-move="up"]'), 'up');
    bind(pad.querySelector?.('[data-move="down"]'), 'down');
    bind(pad.querySelector?.('[data-move="left"]'), 'left');
    bind(pad.querySelector?.('[data-move="right"]'), 'right');
    bind(pad.querySelector?.('[data-action="a"]'), 'a');
    bind(pad.querySelector?.('[data-action="b"]'), 'b');
    return input;
  };

  return input;
}

export { MOVE_ORDER };
