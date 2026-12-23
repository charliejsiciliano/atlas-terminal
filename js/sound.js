// Interface sounds, made on the spot with Web Audio. No audio files.
let ctx = null, out = null, on = true, amb = false, hum = null, next = null, lastFly = 0;
try { on = localStorage.getItem('atlas-sound') !== '0'; amb = localStorage.getItem('atlas-amb') === '1'; } catch { }
const keep = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { } };
function tone(c, o, f, t, len, vol, type = 'sine', f2 = f) { const s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (f2 !== f) s.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.012, len / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(g).connect(o); s.start(t); s.stop(t + len + .02); }
function wind(c, o, t, len, vol, a, b) { // filtered noise, for flying across the globe
  const n = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; f.type = 'bandpass'; f.Q.value = .9; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + len * .5); f.frequency.exponentialRampToValueAtTime(a, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * .4); g.gain.linearRampToValueAtTime(0, t + len); s.connect(f).connect(g).connect(o); s.start(t);
}
export const SFX = {
  tick: (c, o, t) => { tone(c, o, 1250, t, .045, .16, 'triangle', 900); },
  on: (c, o, t) => { tone(c, o, 587, t, .1, .2); tone(c, o, 880, t + .06, .16, .2); },
  off: (c, o, t) => { tone(c, o, 740, t, .09, .17); tone(c, o, 494, t + .055, .15, .17); },
  open: (c, o, t) => { tone(c, o, 392, t, .22, .17); tone(c, o, 587, t + .05, .28, .15); tone(c, o, 784, t + .1, .34, .09); },
  close: (c, o, t) => { tone(c, o, 523, t, .14, .15); tone(c, o, 349, t + .05, .2, .14); },
  news: (c, o, t) => { tone(c, o, 988, t, .3, .15); tone(c, o, 1319, t + .13, .45, .13); },
  web: (c, o, t) => { [262, 392, 523, 659, 784, 988, 1175, 1568].forEach((f, i) => tone(c, o, f, t + i * .085, .9, .11, 'sine')); wind(c, o, t, 1.5, .2, 300, 1800); },
  fly: (c, o, t, s = 1.2) => wind(c, o, t, s, .32, 170, 620),
};
const RANK = ['tick', 'off', 'on', 'close', 'open', 'news', 'web'];
function wake() { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ctx = new A(); out = ctx.createGain(); out.gain.value = 1.1; out.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); return true; }
let used = false; const first = () => { used = true; if (on || amb) wake(); if (amb) ambient(true, true); }; addEventListener('pointerdown', first, { once: true }); addEventListener('keydown', first, { once: true }); // browsers only allow sound after a click or key
export function say(k) { // one sound per action, the most important one wins
  if (!on || !used) return; if (next) { if (RANK.indexOf(k) > RANK.indexOf(next)) next = k; return; } next = k; setTimeout(() => { const q = next; next = null; if (on && wake()) SFX[q](ctx, out, ctx.currentTime + .01); }, 0);
}
export function whoosh(ms) { const n = performance.now(); if (!on || !used || ms < 700 || n - lastFly < 350 || !wake()) return; lastFly = n; SFX.fly(ctx, out, ctx.currentTime, Math.min(1.7, ms / 1000)); }
export const soundOn = () => on, ambOn = () => amb;
export function setSound(v) { on = v; keep('atlas-sound', v); if (v) say('on'); }
export function ambient(v, quiet) { // a low, slow space hum
  amb = v; if (!quiet) keep('atlas-amb', v); if (!v) { if (hum) { const h = hum; hum = null; h.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1); setTimeout(() => h.s.forEach(s => s.stop()), 1200); } return; } if (hum || !wake()) return;
  const g = ctx.createGain(), f = ctx.createBiquadFilter(), s = []; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; g.gain.linearRampToValueAtTime(.12, ctx.currentTime + 3); for (const [hz, v, r] of [[65.4, .5, .05], [98, .35, .07], [130.8, .25, .09], [196.5, .13, .11]]) { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), la = ctx.createGain(); o.frequency.value = hz; o.type = 'triangle'; a.gain.value = v; l.frequency.value = r; la.gain.value = v * .5; l.connect(la).connect(a.gain); o.connect(a).connect(f); o.start(); l.start(); s.push(o, l); } f.connect(g).connect(ctx.destination); hum = { g, s };
}
document.addEventListener('visibilitychange', () => { if (ctx && hum) document.hidden ? ctx.suspend() : ctx.resume(); });
