// A quiet generative ambient pad, synthesized with the Web Audio API. No
// audio files: a slow chord progression in a low register, each chord built
// from slightly detuned oscillator pairs through a breathing low-pass filter,
// crossfading into the next chord every so often. It has its own audio
// context and its own on/off preference, separate from the sound effects.

const PREF_KEY = 'arful-solitary.ambient.v1';

const CHORDS = [
  [110.0, 164.81, 220.0, 246.94],  // A2 E3 A3 B3
  [87.31, 130.81, 174.61, 261.63], // F2 C3 F3 C4
  [98.0, 146.83, 196.0, 246.94],   // G2 D3 G3 B3
  [130.81, 196.0, 261.63, 329.63], // C3 G3 C4 E4
];
const CHORD_SECONDS = 14; // attack 5s, hold to 9s, release by 14s
const LEVEL = 0.05; // very low in the mix

let ctx = null;
let master = null;
let timer = null;
let chordIndex = 0;
let playing = false;
let enabled = readPref();

function readPref() {
  try {
    return localStorage.getItem(PREF_KEY) === 'on';
  } catch (err) {
    return false;
  }
}

function writePref() {
  try {
    localStorage.setItem(PREF_KEY, enabled ? 'on' : 'off');
  } catch (err) {
    // storage unavailable: the setting holds for this session only
  }
}

export function ambientEnabled() {
  return enabled;
}

export function setAmbientEnabled(value) {
  enabled = !!value;
  writePref();
  if (enabled) startAmbient();
  else stopAmbient();
  return enabled;
}

// Browsers keep audio locked until a gesture; call this from pointer handlers.
// Brings the pad up quietly if the player left it switched on.
export function unlockAmbient() {
  if (!enabled) return;
  const c = context();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  if (!playing) startAmbient();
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
  master.gain.value = 1;
  master.connect(ctx.destination);
  return ctx;
}

function startAmbient() {
  if (playing) return;
  const c = context();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  const t = c.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(1, t);
  playing = true;
  playChord();
  timer = setInterval(playChord, CHORD_SECONDS * 1000 * 0.85); // chords overlap
}

function stopAmbient() {
  playing = false;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (master && ctx) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(0.0001, t + 0.8); // fade out, no click
  }
}

function playChord() {
  const c = ctx;
  if (!c || !master) return;
  const chord = CHORDS[chordIndex++ % CHORDS.length];
  const t = c.currentTime;
  const end = t + CHORD_SECONDS + 0.5;

  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(LEVEL, t + 5); // slow fade in
  out.gain.setValueAtTime(LEVEL, t + 9);
  out.gain.linearRampToValueAtTime(0.0001, t + CHORD_SECONDS); // slow fade out
  out.connect(master);

  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 640;
  filter.Q.value = 0.4;
  filter.connect(out);

  // A slow LFO on the filter opens and closes the pad as it plays.
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.06;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start(t);
  lfo.stop(end);

  chord.forEach((freq, i) => {
    const weight = (i === 0 ? 1.4 : 1) / chord.length / 2;
    for (const cents of [-3, 3]) {
      const osc = c.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = cents + (Math.random() * 2 - 1) * 2; // gentle chorusing
      const g = c.createGain();
      g.gain.value = weight;
      osc.connect(g).connect(filter);
      osc.start(t);
      osc.stop(end);
    }
  });
}
