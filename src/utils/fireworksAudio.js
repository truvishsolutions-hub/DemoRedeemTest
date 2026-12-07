// Synthesized firework sounds (Web Audio, no audio files).

const rand = (a, b) => a + Math.random() * (b - a);

let sharedCtx = null;

/**
 * Call this inside a user tap/click handler. Browsers (especially iOS)
 * only allow audio that was unlocked by a real user gesture.
 */
export const unlockFireworksAudio = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!sharedCtx) sharedCtx = new Ctx();
    if (sharedCtx.state === "suspended") sharedCtx.resume().catch(() => {});
  } catch {
    // audio not available
  }
};

export const createFireworksAudio = () => {
  try {
    const ctx = sharedCtx;
    if (!ctx || ctx.state !== "running") return null;

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);

    const noise = (duration, filterType, freq, volume, when = 0) => {
      const t = ctx.currentTime + when;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      src.connect(filter).connect(gain).connect(master);
      src.start(t);
      src.stop(t + duration);
    };

    return {
      boom(big = false) {
        noise(big ? 0.9 : 0.6, "lowpass", big ? 420 : 650, big ? 1 : 0.7);
        // crackle tail
        const pops = big ? 14 : 8;
        for (let i = 0; i < pops; i++) {
          noise(0.03, "highpass", 3000, rand(0.08, 0.2), 0.15 + Math.random() * 0.7);
        }
      },
      whistle() {
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(900, t);
        osc.frequency.exponentialRampToValueAtTime(2200, t + 0.5);
        gain.gain.setValueAtTime(0.04, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain).connect(master);
        osc.start(t);
        osc.stop(t + 0.6);
      },
    };
  } catch {
    return null;
  }
};


/**
 * One short "gift opened" sound: a soft pop + whoosh followed by a rising
 * sparkly chime. Plays only if audio was unlocked by the user's tap.
 */
export const playGiftOpenSound = () => {
  try {
    const ctx = sharedCtx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    // pop + whoosh (filtered noise)
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(400, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + 0.35);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.exponentialRampToValueAtTime(0.7, now + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    noise.connect(bp).connect(ng).connect(master);
    noise.start(now);
    noise.stop(now + 0.6);

    // low "thump" of the lid popping
    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(180, now);
    thump.frequency.exponentialRampToValueAtTime(60, now + 0.18);
    tg.gain.setValueAtTime(0.6, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thump.connect(tg).connect(master);
    thump.start(now);
    thump.stop(now + 0.25);

    // sparkly rising chime (C6 E6 G6 C7)
    [1046.5, 1318.5, 1568, 2093].forEach((freq, i) => {
      const t = now + 0.12 + i * 0.08;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.75);
    });
  } catch {
    // audio not available
  }
};
