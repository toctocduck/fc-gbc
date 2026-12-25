// Audio minimale: quattro suoni e un lettore per gli stream Faircamp.
// Nessuna libreria, nessun file: solo oscillatori, come un chip sonoro.

const NOTES = {
  c4: 261.63,
  e4: 329.63,
  g4: 392.0,
  b4: 493.88,
  c5: 523.25,
  e5: 659.25,
  g5: 783.99,
};

export function createAudio(options = {}) {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext || null;
  const mediaFactory =
    options.mediaFactory ||
    ((url) => (typeof globalThis.Audio === 'function' ? new globalThis.Audio(url) : null));

  const audio = {
    ctx: null,
    master: null,
    muted: false,
    media: null,
    playing: null,
    unavailable: !Ctx,
  };

  function ensure() {
    if (audio.ctx || !Ctx) return audio.ctx;
    try {
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.14;
      audio.master.connect(audio.ctx.destination);
    } catch (error) {
      audio.unavailable = true;
      audio.ctx = null;
    }
    return audio.ctx;
  }

  audio.unlock = () => {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      Promise.resolve(ctx.resume()).catch(() => {});
    }
    return ctx;
  };

  function tone(freq, startMs, durationMs, type = 'square', gain = 0.5) {
    const ctx = audio.unlock();
    if (!ctx || audio.muted) return false;
    try {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const t0 = ctx.currentTime + startMs / 1000;
      const t1 = t0 + durationMs / 1000;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(env);
      env.connect(audio.master);
      osc.start(t0);
      osc.stop(t1 + 0.02);
      return true;
    } catch (error) {
      return false;
    }
  }

  audio.tone = tone;
  audio.blip = () => tone(NOTES.e5, 0, 40, 'square', 0.25);
  audio.step = () => tone(NOTES.c4, 0, 22, 'square', 0.12);
  audio.confirm = () => {
    tone(NOTES.e5, 0, 40);
    tone(NOTES.g5, 40, 60);
  };
  audio.cancel = () => {
    tone(NOTES.g4, 0, 40);
    tone(NOTES.c4, 40, 60);
  };
  audio.jingle = () => {
    const first = tone(NOTES.c5, 0, 90);
    tone(NOTES.e5, 90, 90);
    tone(NOTES.g5, 180, 90);
    tone(NOTES.e5, 270, 70);
    tone(NOTES.g5, 340, 140);
    return first;
  };
  audio.toggleMute = () => {
    audio.muted = !audio.muted;
    if (audio.muted) audio.stop();
    return audio.muted;
  };

  // Gli stream arrivano da Faircamp, quindi sono URL esterni: se mancano si
  // lascia l'utente al sito. Non serve un player scritto a mano.
  audio.play = (url) => {
    audio.stop();
    if (!url) return false;
    const media = mediaFactory(url);
    if (!media || typeof media.play !== 'function') return false;
    media.loop = true;
    media.volume = 0.6;
    audio.media = media;
    audio.playing = url;
    try {
      const result = media.play();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (error) {
      audio.playing = null;
      return false;
    }
    return true;
  };

  audio.stop = () => {
    if (audio.media && typeof audio.media.pause === 'function') {
      try {
        audio.media.pause();
      } catch (error) {
        // niente: se il browser rifiuta la pausa non c'e' nulla da fare
      }
    }
    audio.media = null;
    audio.playing = null;
  };

  return audio;
}

export const SILENT_AUDIO = {
  unlock: () => null,
  tone: () => false,
  blip: () => false,
  step: () => false,
  confirm: () => false,
  cancel: () => false,
  jingle: () => false,
  toggleMute: () => true,
  play: () => false,
  stop: () => {},
  muted: true,
  playing: null,
};

export { NOTES };
