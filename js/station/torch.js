// La torcia in mano: una batteria che scende mentre la luce e' accesa e risale
// mentre e' spenta, con la ricarica piu' veloce se si cammina invece di stare
// fermi. Non e' un orologio: e' la ragione per cui a un certo punto si sceglie
// di camminare al buio, che e' anche l'unico momento in cui si vede qualcosa
// che con la luce addosso non c'e'.
//
// Nessun DOM e nessun three.js qui: solo numeri, cosi' la curva si puo' provare
// in Node senza aprire un browser.
export const TORCH_DEFAULTS = {
  capacity: 100,
  secondsOn: 90,     // da carica piena, con la luce accesa
  low: 22,           // sotto questa percentuale la luce non e' piu' continua
  rechargeMoving: 1.0,
  rechargeStill: 0.3,
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createTorch(options = {}) {
  const cfg = { ...TORCH_DEFAULTS, ...options };
  const drain = cfg.capacity / Math.max(1, cfg.secondsOn);
  let level = cfg.capacity;
  let on = false;
  let dead = false;
  let clock = 0;

  function brightness() {
    if (!on || level <= 0) return 0;
    if (level >= cfg.low) return 1;
    // Sotto la soglia la luce pulsa e ogni tanto manca del tutto: e' il segnale
    // che la batteria sta finendo, prima che si spenga.
    const ratio = level / cfg.low;
    const pulse = 0.62 + 0.38 * Math.sin(clock * 17.3);
    const drop = Math.max(0, Math.sin(clock * 5.1) - 0.68) * 2.6;
    return clamp(ratio * (0.55 + 0.45 * pulse) - drop, 0, 1);
  }

  function snapshot(justDied = false) {
    return {
      level,
      ratio: level / cfg.capacity,
      on,
      dead,
      low: level < cfg.low,
      brightness: brightness(),
      justDied,
    };
  }

  function update(dt, state = {}) {
    const step = clamp(Number(dt) || 0, 0, 0.25);
    clock += step;
    let justDied = false;
    if (on) {
      level = clamp(level - drain * step, 0, cfg.capacity);
      if (level === 0) {
        on = false;
        dead = true;
        justDied = true;
      }
    } else {
      const moving = state.moving !== false;
      const rate = moving ? cfg.rechargeMoving : cfg.rechargeStill;
      level = clamp(level + rate * step, 0, cfg.capacity);
      if (level > cfg.low * 0.4) dead = false;
    }
    return snapshot(justDied);
  }

  function toggle() {
    if (level <= 0) {
      dead = true;
      on = false;
      return false;
    }
    on = !on;
    return on;
  }

  return {
    update,
    toggle,
    brightness,
    level: () => level,
    isOn: () => on,
    isDead: () => dead,
    capacity: cfg.capacity,
    // Per i test: rimettere la batteria dove serve senza aspettare i secondi.
    setLevel(value) {
      level = clamp(Number(value) || 0, 0, cfg.capacity);
      if (level === 0) {
        on = false;
        dead = true;
      }
      return level;
    },
    state: () => snapshot(false),
  };
}
