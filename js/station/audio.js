// Audio del negozio: un ronzio continuo fatto con due oscillatori, un blip per i
// tocchi dell'iPod, e un solo elemento <audio> per gli stream veri. Un brano alla
// volta: quando finisce si passa al successivo della scaletta, e la scelta la fa
// main.js. Niente campioni: se il browser non ha WebAudio il modulo resta zitto.
import { TONES, AMBIENT, STEPS } from './roomtone.js';

export function createStationAudio(options = {}) {
  const AudioCtor = options.AudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
  const AudioEl = options.Audio || globalThis.Audio;
  let ctx = null;
  let master = null;
  let hum = null;
  let element = null;
  let muted = false;
  let ducked = 1;      // 1 = musica a volume pieno, 0.18 = si sta ascoltando la stanza
  let baseVolume = 0.85;
  // La stanza che si sente: la decide main.js quando si attraversa una porta,
  // perche' qui non si sa niente della pianta (vedi roomtone.js).
  let tone = TONES.hall;
  let listening = false;

  // Il volume e' una preferenza di chi ascolta, non del brano: un numero fuori
  // scala o una stringa non devono poter azzerare la musica in silenzio.
  function clampVolume(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return baseVolume;
    return Math.max(0, Math.min(1, number));
  }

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
    filter.frequency.value = tone.toneHz;

    const low = audio.createOscillator();
    low.type = 'sine';
    low.frequency.value = tone.lowHz;
    const high = audio.createOscillator();
    high.type = 'sine';
    high.frequency.value = tone.highHz;

    const lfo = audio.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07 + tone.beat;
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
    gain.gain.linearRampToValueAtTime(AMBIENT, audio.currentTime + 2.5);

    hum = { gain, low, high, lfo, filter };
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

  // Il rumore bianco serve a tutte le superfici: un secondo di campioni casuali,
  // costruito una volta e riusato. Non e' un file e non e' una licenza, ed e' la
  // stessa idea della coda della stanza.
  let noiseBuffer = null;
  function noise(audio) {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.max(1, Math.round(audio.sampleRate * 0.5));
    noiseBuffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  // Un passo: il peso (un colpo basso cortissimo) piu' la superficie (rumore
  // filtrato), e la superficie puo' essere fatta di piu' colpi — la ghiaia non
  // e' un clic, sono quattro grani in dieci millisecondi.
  //
  // Il tono cambia a ogni passo di `spread` per cento: con un solo timbro, venti
  // metri di corridoio fanno sentire che e' lo stesso campione ripetuto, ed e'
  // l'unica cosa che un passo sintetizzato non puo' nascondere se la si lascia
  // fissa.
  function step(profile = STEPS.hard) {
    const audio = context();
    if (!audio || muted) return false;
    const now = audio.currentTime;
    const variation = 1 + (Math.random() * 2 - 1) * (profile.spread || 0);

    const out = audio.createGain();
    out.gain.value = profile.gain;
    out.connect(master);

    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(6000, profile.toneHz * variation);
    filter.connect(out);

    const grains = Math.max(1, Math.round(profile.grains || 1));
    for (let grain = 0; grain < grains; grain += 1) {
      const source = audio.createBufferSource();
      source.buffer = noise(audio);
      // Il grano dura meno del passo e parte sfalsato: quattro colpi identici
      // sarebbero un colpo solo, piu' forte.
      source.playbackRate.value = 0.8 + Math.random() * 0.7;
      const at = now + grain * (0.004 + Math.random() * 0.012);
      const envelope = audio.createGain();
      const length = profile.decay * (grain === 0 ? 1 : 0.45);
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(1 / grains, at + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
      source.connect(envelope);
      envelope.connect(filter);
      source.start(at);
      source.stop(at + length + 0.02);
    }

    // Il peso: un colpo basso che c'e' sempre e non si sente come una nota. E'
    // quello che distingue un passo da un tasto premuto.
    const thump = audio.createOscillator();
    thump.type = 'sine';
    thump.frequency.value = profile.thump * variation;
    const body = audio.createGain();
    body.gain.setValueAtTime(profile.gain * 1.1, now);
    body.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, profile.decay * 0.8));
    thump.connect(body);
    body.connect(out);
    thump.start(now);
    thump.stop(now + profile.decay + 0.05);
    return true;
  }

  function stop() {
    if (element) {
      element.pause();
      element.src = '';
      element = null;
    }
  }

  // play(url, { loop, volume, onEnded, onError }): l'URL e' sempre quello del catalogo.
  // `onEnded` e' come il gioco passa al brano dopo: il lettore non decide la
  // scaletta, la decide playlist.js. `onError` e' il brano che non parte.
  function play(url, options = {}) {
    if (!url || !AudioEl) return false;
    stop();
    const media = new AudioEl(url);
    element = media;
    media.preload = 'none';
    media.loop = Boolean(options.loop);
    // Il muto non ferma la riproduzione: il brano va avanti zitto, cosi'
    // togliendo il muto si riprende da dove si era e non da capo.
    media.muted = muted;
    // Il volume lo tiene il lettore, non il brano: senza questo ogni traccia
    // riportava la musica al valore di partenza, e i tasti + e - duravano fino
    // al brano dopo.
    if (typeof options.volume === 'number') baseVolume = clampVolume(options.volume);
    media.volume = baseVolume * ducked;
    // Un brano che non parte lo dice una volta sola: errore dell'elemento e
    // promessa rifiutata sono lo stesso caso, e il chiamante decide cosa
    // scrivere. Se nel frattempo e' partito un altro brano, non si tocca.
    const fail = () => {
      if (element !== media) return;
      element = null;
      options.onError?.();
    };
    media.addEventListener?.('error', fail);
    if (typeof options.onEnded === 'function') {
      const handler = () => {
        if (element === media) element = null;
        options.onEnded();
      };
      media.addEventListener?.('ended', handler);
    }
    // `onStart` e' il contrario di `onError`: dice che il brano e' partito
    // davvero. Serve a chi conta gli errori di fila per decidere se saltare.
    if (typeof options.onStart === 'function') {
      media.addEventListener?.('playing', () => {
        if (element !== media) return;
        options.onStart();
      });
    }
    const started = media.play?.();
    if (started && typeof started.catch === 'function') {
      // Il browser blocca l'audio prima di un gesto: la traccia non e' partita.
      started.catch(fail);
    }
    return true;
  }

  // Pausa e ripresa sullo stesso elemento: fermare e ricreare perderebbe il
  // punto in cui si era. Senza elemento non c'e' niente da mettere in pausa,
  // e si dice con null invece di fingere che sia andata.
  function pause() {
    if (!element) return false;
    if (!element.paused) element.pause?.();
    return true;
  }

  function resume() {
    if (!element) return false;
    const started = element.play?.();
    if (started && typeof started.catch === 'function') {
      // Un browser che rifiuta la ripresa non deve rompere il gioco.
      started.catch(() => {});
    }
    return true;
  }

  // 'paused' o 'playing', null se non c'e' musica: e' quello che il gioco
  // scrive sullo schermo e sul tasto.
  function togglePause() {
    if (!element) return null;
    if (element.paused) {
      resume();
      return 'playing';
    }
    pause();
    return 'paused';
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master) master.gain.value = muted ? 0 : 0.85;
    if (hum?.gain) hum.gain.gain.value = muted ? 0 : 0.055;
    // Il brano non si ferma: si zittisce. Cosi' M non lo fa ripartire da capo.
    if (element) element.muted = muted;
    return muted;
  }

  // Il volume della musica, non di tutto: il ronzio della stanza e i blip
  // restano dove sono. Altrimenti abbassare la musica spegnerebbe anche i
  // segnali che dicono cosa ha appena fatto il tasto.
  function setVolume(value) {
    baseVolume = clampVolume(value);
    if (element) element.volume = baseVolume * ducked;
    return baseVolume;
  }

  // Ascoltare: la musica scende quasi a zero e il ronzio della stanza sale. Non
  // e' un effetto, e' un modo per sentire dove si e' senza guardare.
  function setDuck(amount) {
    const value = Math.max(0, Math.min(1, Number(amount)));
    ducked = Number.isFinite(value) ? value : 1;
    if (element) element.volume = baseVolume * ducked;
    return ducked;
  }

  function listen(active) {
    listening = Boolean(active);
    if (!hum?.gain || !ctx) return false;
    const target = listening ? tone.presence : AMBIENT;
    try {
      hum.gain.gain.cancelScheduledValues?.(ctx.currentTime);
      hum.gain.gain.linearRampToValueAtTime(muted ? 0 : target, ctx.currentTime + 0.35);
    } catch (error) {
      hum.gain.gain.value = muted ? 0 : target;
    }
    return Boolean(active);
  }

  // La coda di una stanza, costruita e non scaricata: un soffio che si spegne,
  // filtrato quanto dice `damp`, lungo quanto dice `decay`. Nessun file, nessuna
  // licenza, e due stanze diverse suonano diverse.
  function impulse(audio, profile) {
    const seconds = Math.max(0.15, Math.min(4, profile.decay));
    const length = Math.max(1, Math.round(audio.sampleRate * seconds));
    const buffer = audio.createBuffer(2, length, audio.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        last += (Math.random() * 2 - 1 - last) * profile.damp;
        data[i] = last * (1 - t) ** profile.falloff;
      }
    }
    return buffer;
  }

  // Il posto in cui si e'. Il ronzio si ritara attraversando una porta, cosi'
  // tenere premuto C dice qualcosa di quel posto e non del gioco: era questo che
  // mancava, non un volume.
  function setRoom(next) {
    tone = next || TONES.hall;
    if (!ctx || !hum) return tone;
    const now = ctx.currentTime;
    const ramp = (param, value) => {
      try {
        param.cancelScheduledValues?.(now);
        param.linearRampToValueAtTime(value, now + 1.1);
      } catch (error) {
        param.value = value;
      }
    };
    ramp(hum.filter.frequency, tone.toneHz);
    ramp(hum.low.frequency, tone.lowHz);
    ramp(hum.high.frequency, tone.highHz);
    ramp(hum.lfo.frequency, 0.07 + tone.beat);
    // Se si sta gia' ascoltando, il livello segue la stanza nuova invece di
    // restare quello di prima.
    if (listening) ramp(hum.gain.gain, muted ? 0 : tone.presence);
    return tone;
  }

  // Il rumore lontano che si sente restando in ascolto: due sinusoidi basse che
  // muoiono, filtrate e passate per la coda della stanza. Non si capisce da dove
  // viene, ed e' il punto.
  function event() {
    const audio = context();
    if (!audio || muted) return false;
    const now = audio.currentTime;
    const out = audio.createGain();
    out.gain.value = Math.max(0.02, tone.presence * 2.2);
    out.connect(master);

    const burst = audio.createBiquadFilter();
    burst.type = 'lowpass';
    burst.frequency.value = tone.toneHz;
    const low = audio.createOscillator();
    low.type = 'sine';
    low.frequency.value = tone.lowHz;
    const high = audio.createOscillator();
    high.type = 'sine';
    high.frequency.value = tone.highHz;
    low.connect(burst);
    high.connect(burst);
    burst.connect(out);

    // La coda: dove il browser sa convolvere il posto acquista una dimensione,
    // e la dimensione e' diversa in un corridoio e in una cattedrale. Dove non
    // sa, resta il colpo secco, che e' meglio di niente.
    if (typeof audio.createConvolver === 'function' && typeof audio.createBuffer === 'function') {
      try {
        const wet = audio.createGain();
        wet.gain.value = 0.85;
        const convolver = audio.createConvolver();
        convolver.buffer = impulse(audio, tone);
        burst.connect(wet);
        wet.connect(convolver);
        convolver.connect(out);
      } catch (error) {
        // niente coda: il colpo secco basta a dire che il tasto risponde
      }
    }

    const end = now + Math.max(0.6, Math.min(4, tone.decay) + 0.4);
    low.start(now);
    high.start(now);
    low.stop(end);
    high.stop(end);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.exponentialRampToValueAtTime(0.0001, end);
    return true;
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
    step,
    play,
    stop,
    pause,
    resume,
    togglePause,
    setMuted,
    setVolume,
    volume: () => baseVolume,
    setDuck,
    setRoom,
    tone: () => tone,
    listen,
    event,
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
