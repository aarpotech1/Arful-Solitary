// Synthesized sound effects through the Web Audio API. No audio files: every
// sound is a few oscillators and a filtered noise burst with a short envelope.

const PREF_KEY = 'arful-solitary.sound.v1';

let ctx = null;
let master = null;
let noise = null;
let enabled = readPref();

function readPref() {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    return raw === null ? true : raw === 'on';
  } catch (err) {
    return true;
  }
}

function writePref() {
  try {
    localStorage.setItem(PREF_KEY, enabled ? 'on' : 'off');
  } catch (err) {
    // storage unavailable: the setting holds for this session only
  }
}

export function soundEnabled() {
  return enabled;
}

export function setSoundEnabled(value) {
  enabled = !!value;
  writePref();
  if (enabled) unlockAudio();
  return enabled;
}

// Browsers keep audio locked until a gesture; call this from pointer handlers.
export function unlockAudio() {
  const c = context();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

function context() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch (err) {
    ctx = null;
    return null;
  }
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  return ctx;
}

function ready() {
  if (!enabled) return null;
  const c = context();
  if (!c) return null;
  if (c.state === 'suspended') c.resume().catch(() => {});
  return c;
}

function noiseBuffer(c) {
  if (noise) return noise;
  const length = Math.floor(c.sampleRate * 0.5);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  noise = buffer;
  return buffer;
}

function shape(gainNode, when, peak, attack, decay) {
  const g = gainNode.gain;
  g.cancelScheduledValues(when);
  g.setValueAtTime(0.0001, when);
  g.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + attack);
  g.exponentialRampToValueAtTime(0.0001, when + attack + decay);
}

function tone(c, { type = 'sine', from, to, peak, attack, decay, when, filter }) {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, when);
  if (to && to !== from) osc.frequency.exponentialRampToValueAtTime(to, when + attack + decay);

  const g = c.createGain();
  shape(g, when, peak, attack, decay);

  let node = osc;
  if (filter) {
    const f = c.createBiquadFilter();
    f.type = filter.type;
    f.frequency.value = filter.frequency;
    f.Q.value = filter.q || 0.7;
    node.connect(f);
    node = f;
  }
  node.connect(g).connect(master);
  osc.start(when);
  osc.stop(when + attack + decay + 0.05);
}

function hiss(c, { peak, attack, decay, when, type, frequency, q, from, to, playbackRate }) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.playbackRate.value = playbackRate || 1;

  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(frequency, when);
  if (from && to) {
    f.frequency.setValueAtTime(from, when);
    f.frequency.exponentialRampToValueAtTime(to, when + attack + decay);
  }
  f.Q.value = q || 0.8;

  const g = c.createGain();
  shape(g, when, peak, attack, decay);

  src.connect(f).connect(g).connect(master);
  src.start(when);
  src.stop(when + attack + decay + 0.05);
}

// A soft card sliding across the felt.
export function playSlide() {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  hiss(c, {
    peak: 0.11, attack: 0.012, decay: 0.11, when: t,
    type: 'bandpass', from: 1500, to: 620, q: 0.9,
    playbackRate: 0.9 + Math.random() * 0.2,
  });
}

// A low thud for a card locking into a foundation.
export function playThud() {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  tone(c, { type: 'sine', from: 150, to: 54, peak: 0.5, attack: 0.006, decay: 0.17, when: t });
  hiss(c, { peak: 0.14, attack: 0.004, decay: 0.08, when: t, type: 'lowpass', frequency: 420 });
}

// A bright two-note chime when a card flips face up.
export function playChime() {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  tone(c, { type: 'sine', from: 880, peak: 0.22, attack: 0.01, decay: 0.34, when: t });
  tone(c, { type: 'sine', from: 1320, peak: 0.14, attack: 0.012, decay: 0.3, when: t + 0.045 });
}

// A short, dull buzz for a drop that isn't allowed.
export function playBuzz() {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  tone(c, {
    type: 'sawtooth', from: 128, to: 104, peak: 0.22, attack: 0.012, decay: 0.16, when: t,
    filter: { type: 'lowpass', frequency: 640, q: 1.4 },
  });
  tone(c, {
    type: 'square', from: 96, to: 80, peak: 0.12, attack: 0.012, decay: 0.15, when: t + 0.01,
    filter: { type: 'lowpass', frequency: 480, q: 1.2 },
  });
}

// A rising sweep with a shimmer of sparkles for clearing the board.
export function playWin() {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  tone(c, { type: 'triangle', from: 280, to: 1400, peak: 0.24, attack: 0.09, decay: 0.75, when: t });
  tone(c, { type: 'sine', from: 560, to: 2100, peak: 0.1, attack: 0.12, decay: 0.7, when: t + 0.06 });
  hiss(c, { peak: 0.09, attack: 0.18, decay: 0.8, when: t, type: 'highpass', from: 1800, to: 5200, q: 0.6 });

  const notes = [880, 1108.7, 1318.5, 1760];
  notes.forEach((freq, i) => {
    tone(c, { type: 'sine', from: freq, peak: 0.14, attack: 0.008, decay: 0.42, when: t + 0.42 + i * 0.075 });
  });
}
