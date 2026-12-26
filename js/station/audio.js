// Audio del negozio: un ronzio continuo fatto con due oscillatori, un blip per i
// tocchi dell'iPod, e un solo elemento <audio> per gli stream veri. Un brano alla
// volta: quando finisce si passa al successivo della scaletta, e la scelta la fa
// main.js. Niente campioni: se il browser non ha WebAudio il modulo resta zitto.
export function createStationAudio(options = {}) {
  const AudioCtor = options.AudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
  const AudioEl = options.Audio || globalThis.Audio;
  let ctx = null;
  let master = null;
  let hum = null;
  let element = null;
  let muted = false;

  function context() {
    if (!AudioCtor) return null;
    if (!ctx) {
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume?.();
    return ctx;
  }

  // Il ronzio: due sinusoidi leggermente fuori fase, filtrate, con un respiro lento.
  function startAmbient() {
    if (hum) return hum;
    const audio = context();
    if (!audio) return null;
    const gain = audio.createGain();
    gain.gain.value = 0.0;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const low = audio.createOscillator();
    low.type = 'sine';
    low.frequency.value = 54;
    const high = audio.createOscillator();
    high.type = 'sine';
    high.frequency.value = 81.5;

    const lfo = audio.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoGain = audio.createGain();
    lfoGain.gain.value = 0.006;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    low.connect(filter);
    high.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    low.start();
    high.start();
    lfo.start();
    gain.gain.linearRampToValueAtTime(0.055, audio.currentTime + 2.5);

    hum = { gain, low, high, lfo };
    return hum;
  }

  function blip(frequency = 660, length = 0.09) {
    const audio = context();
    if (!audio || muted) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = frequency;
    gain.gain.value = 0.05;
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + length);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(audio.currentTime + length + 0.02);
  }

  function stop() {
    if (element) {
      element.pause();
      element.src = '';
      element = null;
    }
  }

  // play(url, { loop, volume, onEnded }): l'URL e' sempre quello del catalogo.
  // `onEnded` e' come il gioco passa al brano dopo: il lettore non decide la
  // scaletta, la decide playlist.js.
  function play(url, options = {}) {
    if (!url || !AudioEl || muted) return false;
    stop();
    const media = new AudioEl(url);
    element = media;
    media.preload = 'none';
    media.loop = Boolean(options.loop);
    media.volume = typeof options.volume === 'number' ? options.volume : 0.85;
    media.addEventListener?.('error', () => {
      if (element === media) element = null;
    });
    if (typeof options.onEnded === 'function') {
      const handler = () => {
        if (element === media) element = null;
        options.onEnded();
      };
      media.addEventListener?.('ended', handler);
    }
    const started = media.play?.();
    if (started && typeof started.catch === 'function') {
      // Il browser blocca l'audio prima di un gesto: la traccia non e' partita.
      started.catch(() => {
        if (element === media) element = null;
      });
    }
    return true;
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master) master.gain.value = muted ? 0 : 0.85;
    if (hum?.gain) hum.gain.gain.value = muted ? 0 : 0.055;
    if (muted) stop();
    return muted;
  }

  function dispose() {
    stop();
    if (hum) {
      try {
        hum.low.stop();
        hum.high.stop();
        hum.lfo.stop();
      } catch (error) {
        // gia' fermo
      }
      hum = null;
    }
    ctx?.close?.();
    ctx = null;
    master = null;
  }

  return {
    get silent() {
      return !AudioCtor;
    },
    get playing() {
      return Boolean(element);
    },
    startAmbient,
    blip,
    play,
    stop,
    setMuted,
    toggleMuted: () => setMuted(!muted),
    get muted() {
      return muted;
    },
    get paused() {
      return element ? Boolean(element.paused) : true;
    },
    get time() {
      return element && Number.isFinite(element.currentTime) ? element.currentTime : 0;
    },
    get url() {
      return element ? element.src : null;
    },
    dispose,
    unlock: () => context(),
  };
}
