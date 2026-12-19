// Synthesized sound only — no audio files. A little piston engine whose
// pitch follows the throttle, wind rush that grows with speed, a chime for
// each ring, a stall horn, and a soft thump on touchdown.

let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 620;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engine.connect(filter).connect(engineGain).connect(ctx.destination);
  engine.start();

  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  noise.connect(band).connect(windGain).connect(ctx.destination);
  noise.start();
}

export function updateAudio(throttle, speed, stalling) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(52 + throttle * 88, t, 0.08);
  engineGain.gain.setTargetAtTime(0.015 + throttle * 0.05, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.09, speed / 900), t, 0.15);
  if (stalling && Math.random() < 0.06) beep(880, 0.09, 0.05, 'square');
}

export function ringChime(combo) {
  beep(660 + combo * 60, 0.16, 0.09, 'sine');
  setTimeout(() => beep(990 + combo * 60, 0.22, 0.08, 'sine'), 90);
}
export function touchdownThump() { beep(72, 0.28, 0.16, 'sine'); }
export function gearClunk() { beep(180, 0.12, 0.08, 'triangle'); }
export function fanfare() {
  [523, 659, 784, 1047].forEach((n, i) => setTimeout(() => beep(n, 0.34, 0.09, 'triangle'), i * 140));
}
export function toggleMute() {
  muted = !muted;
  if (ctx && muted) { engineGain.gain.value = 0; windGain.gain.value = 0; }
  return muted;
}

function beep(freq, dur, vol, type) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + dur);
}
