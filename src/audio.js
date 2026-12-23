// Generative rack foley (Web Audio). No audio files.
let ctx, out, noiseBuf;
export let muted = false;
export const setMuted = (m) => { muted = m; };
export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* audio unavailable */ }
}
const live = () => ctx && !muted && ctx.state === 'running';
function env(gain, at, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  return g;
}
function tone(f, dur, gain, type = 'sine', delay = 0, to = f) {
  const at = ctx.currentTime + delay, o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o.connect(env(gain, at, dur));
  o.start(at); o.stop(at + dur + 0.02);
}
function noise(dur, gain, type, f, to = f, delay = 0, q = 0.8) {
  const at = ctx.currentTime + delay, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter();
  s.buffer = noiseBuf; fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, at);
  fl.frequency.exponentialRampToValueAtTime(to, at + dur);
  s.connect(fl).connect(env(gain, at, dur));
  s.start(at, Math.random() * 0.4); s.stop(at + dur + 0.02);
}
export const sfx = {
  hover(i) { if (!live()) return; const p = 1 + i * 0.07;
    noise(0.025, 0.12, 'highpass', 5200 * p); tone(2400 * p, 0.05, 0.025, 'triangle');
    noise(0.16, 0.05, 'bandpass', 900 * p, 2200 * p, 0.01); },
  select() { if (!live()) return; noise(0.04, 0.3, 'highpass', 2500); tone(170, 0.12, 0.2, 'triangle', 0, 90);
    tone(1900, 0.09, 0.03, 'square', 0.015); noise(0.45, 0.07, 'bandpass', 1400, 500, 0.05); },
  cycle(dir) { if (!live()) return; noise(0.28, 0.14, 'bandpass', dir > 0 ? 500 : 2600, dir > 0 ? 2600 : 500, 0, 1.4);
    noise(0.03, 0.2, 'highpass', 3800, 3800, 0.24); tone(1250, 0.14, 0.04, 'triangle', 0.24); },
  pop() { if (!live()) return; tone(520, 0.08, 0.14, 'sine', 0, 950); noise(0.015, 0.1, 'highpass', 4000); },
  latch() { if (!live()) return; noise(0.03, 0.3, 'highpass', 2200); tone(130, 0.1, 0.18);
    tone(880, 0.22, 0.08, 'sine', 0.07); tone(1320, 0.4, 0.07, 'sine', 0.16); },
  back() { if (!live()) return; noise(0.4, 0.1, 'bandpass', 2000, 400);
    [0.22, 0.29, 0.37].forEach((d, i) => tone(1500 - i * 180, 0.07, 0.025, 'triangle', d)); },
};
