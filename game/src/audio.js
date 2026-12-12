// Every sound is synthesized with WebAudio — no audio files, no network.
// A soft stone-hall drone under plucked notes for pickups, a deep bell for
// the golden key, and a rising arpeggio when a vault floor is cleared.
let ctx = null;
let master = null;
let muted = false;
let droneNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo, delay) {
  if (!ensureAudio() || muted) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ensureAudio() || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass"; filter.frequency.value = filterFreq || 900;
  const gain = ctx.createGain(); gain.gain.value = vol || 0.15;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start();
}

export const sfx = {
  step() { noiseBurst(0.05, 0.035, 500); },
  gem(combo) { const base = 660 * Math.pow(1.059, Math.min(combo || 0, 12)); tone(base, 0.22, "triangle", 0.16); tone(base * 2, 0.16, "sine", 0.07); },
  oil() { tone(392, 0.25, "sine", 0.14, 587); },
  heart() { tone(523, 0.3, "triangle", 0.16); tone(784, 0.35, "triangle", 0.14, null, 0.09); },
  key() { tone(196, 0.9, "sine", 0.28); tone(392, 0.9, "sine", 0.16); tone(587, 0.7, "triangle", 0.12, null, 0.08); tone(1175, 0.5, "sine", 0.08, null, 0.16); },
  locked() { tone(147, 0.22, "square", 0.07); tone(139, 0.3, "square", 0.07, null, 0.13); },
  gate() { noiseBurst(0.7, 0.2, 240); tone(98, 0.8, "sawtooth", 0.06, 65); tone(784, 0.6, "triangle", 0.12, null, 0.25); },
  hurt() { tone(330, 0.3, "sawtooth", 0.14, 110); noiseBurst(0.18, 0.12, 700); },
  dash() { noiseBurst(0.16, 0.09, 1800); },
  portal() { tone(440, 0.45, "sine", 0.16, 1320); tone(220, 0.45, "triangle", 0.1, 660); },
  spike() { tone(880, 0.12, "square", 0.06, 440); },
  sentinelNear() { tone(233, 0.4, "triangle", 0.07, 220); },
  clear() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55, "triangle", 0.16, null, i * 0.11)); },
  victory() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.7, "triangle", 0.17, null, i * 0.14)); },
  gameOver() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, "triangle", 0.16, null, i * 0.17)); },
  click() { tone(740, 0.08, "triangle", 0.1); },
};

export function startDrone() {
  if (!ensureAudio() || droneNodes) return;
  const gain = ctx.createGain(); gain.gain.value = 0.035; gain.connect(master);
  const a = ctx.createOscillator(); a.type = "sine"; a.frequency.value = 73.4;
  const b = ctx.createOscillator(); b.type = "sine"; b.frequency.value = 110.2;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.014;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  a.connect(gain); b.connect(gain);
  a.start(); b.start(); lfo.start();
  droneNodes = { a, b, lfo, gain };
}
