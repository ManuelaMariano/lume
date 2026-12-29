// lume. — microinterações: flash, sons sintetizados (sem arquivos de terceiros) e revelação.
import { state } from './store.js';
import { prefersReducedMotion } from './utils.js';

let lastFlash = 0;
export function cameraFlash() {
  if (!state.settings.flash || prefersReducedMotion()) return;
  const now = Date.now();
  if (now - lastFlash < 2500) return; // evita flashes repetidos
  lastFlash = now;
  const f = document.createElement('div');
  f.className = 'fx-flash';
  document.body.append(f);
  setTimeout(() => f.remove(), 520);
  playSound('shutter');
}

let actx;
/** Sons gerados com Web Audio — próprios do projeto, sem licença externa. */
export function playSound(kind) {
  if (!state.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    const out = actx.createGain(); out.gain.value = 0.18; out.connect(actx.destination);
    if (kind === 'shutter') {
      const buf = actx.createBuffer(1, actx.sampleRate * 0.12, actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const src = actx.createBufferSource(); src.buffer = buf;
      const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400;
      src.connect(bp).connect(out); src.start(t);
      const src2 = actx.createBufferSource(); src2.buffer = buf; src2.connect(bp); src2.start(t + 0.09);
    } else if (kind === 'print') {
      for (let i = 0; i < 6; i++) {
        const o = actx.createOscillator(); const g = actx.createGain();
        o.type = 'square'; o.frequency.value = 180 + (i % 2) * 40;
        g.gain.setValueAtTime(0, t + i * 0.09); g.gain.linearRampToValueAtTime(0.25, t + i * 0.09 + 0.01); g.gain.linearRampToValueAtTime(0, t + i * 0.09 + 0.07);
        o.connect(g).connect(out); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.08);
      }
    } else if (kind === 'pop') {
      const o = actx.createOscillator(); const g = actx.createGain();
      o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(1320, t + 0.08);
      g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.16);
    }
  } catch { /* som é opcional */ }
}
