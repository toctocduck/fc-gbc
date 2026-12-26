// Ascoltare: si tiene premuto C, la musica scende quasi a zero, il ronzio della
// stanza sale, e dopo un secondo abbondante si sente un rumore lontano, una
// volta sola. Non serve a niente, se non a sapere che il posto e' grande, e a
// distinguere una porta da un muro senza guardare.
//
// La regola sta qui, senza audio e senza DOM: quando scatta l'evento e quando
// non scatta si prova nei test.
export const LISTEN_DEFAULTS = {
  holdAfter: 1.2,   // secondi di pressione prima che si senta qualcosa
  cooldown: 20,     // secondi prima che ne scatti un altro
  duck: 0.18,       // quanto resta la musica mentre si ascolta
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createListener(options = {}) {
  const cfg = { ...LISTEN_DEFAULTS, ...options };
  let held = 0;
  let cooldown = 0;
  let armed = true;
  let fired = 0;

  function update(dt, isHeld) {
    const step = clamp(Number(dt) || 0, 0, 0.25);
    cooldown = Math.max(0, cooldown - step);
    let ready = false;
    if (isHeld) {
      held += step;
      if (armed && cooldown === 0 && held >= cfg.holdAfter) {
        ready = true;
        armed = false;
        cooldown = cfg.cooldown;
        fired += 1;
      }
    } else {
      held = 0;
      // Chi lascia il tasto riarma: senza questo, un evento solo per visita.
      armed = true;
    }
    return {
      listening: Boolean(isHeld),
      duck: isHeld ? cfg.duck : 1,
      held,
      cooldown,
      ready,
      fired,
    };
  }

  return {
    update,
    state: () => ({ held, cooldown, armed, fired }),
    ready: () => armed && cooldown === 0,
  };
}
