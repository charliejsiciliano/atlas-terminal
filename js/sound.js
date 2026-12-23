// Interface sounds, made in the browser. Safari gets them as short clips in a normal audio player, because it often keeps Web Audio silent.
let ctx = null, out = null, on = true, amb = false, hum = null, next = null, lastFly = 0;
try { on = localStorage.getItem('atlas-sound') !== '0'; amb = localStorage.getItem('atlas-amb') === '1'; } catch { }
const keep = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { } };
function tone(c, o, f, t, len, vol, type = 'sine', f2 = f) { const s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (f2 !== f) s.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.012, len / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(g).connect(o); s.start(t); s.stop(t + len + .02); }
function wind(c, o, t, len, vol, a, b) { // filtered noise, for flying across the globe
  const n = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; f.type = 'bandpass'; f.Q.value = .9; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + len * .5); f.frequency.exponentialRampToValueAtTime(a, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * .4); g.gain.linearRampToValueAtTime(0, t + len); s.connect(f).connect(g).connect(o); s.start(t);
}
export const SFX = {
  tick: (c, o, t) => { tone(c, o, 1150, t, .07, .22, 'triangle', 760); },
  on: (c, o, t) => { tone(c, o, 587, t, .1, .2); tone(c, o, 880, t + .06, .16, .2); },
  off: (c, o, t) => { tone(c, o, 740, t, .09, .17); tone(c, o, 494, t + .055, .15, .17); },
  open: (c, o, t) => { tone(c, o, 392, t, .22, .17); tone(c, o, 587, t + .05, .28, .15); tone(c, o, 784, t + .1, .34, .09); },
  close: (c, o, t) => { tone(c, o, 523, t, .14, .15); tone(c, o, 349, t + .05, .2, .14); },
  news: (c, o, t) => { tone(c, o, 988, t, .3, .15); tone(c, o, 1319, t + .13, .45, .13); },
  web: (c, o, t) => { [262, 392, 523, 659, 784, 988, 1175, 1568].forEach((f, i) => tone(c, o, f, t + i * .085, .9, .11, 'sine')); wind(c, o, t, 1.5, .2, 300, 1800); },
  fly: (c, o, t, s = 1.2) => wind(c, o, t, s, .32, 170, 620),
};
const RANK = ['tick', 'off', 'on', 'close', 'open', 'news', 'web'];
function wake() { // must run inside a click or key press, or the browser keeps the sound off
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ctx = new A({ latencyHint: 'interactive' }); try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } const k = ctx.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 5; out = ctx.createGain(); out.gain.value = 2.6; out.connect(k).connect(ctx.destination); }
  if (ctx.state !== 'running') { ctx.resume().catch(() => { }); const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } return true; // the silent blip unlocks Safari
}
function run(f) { if (!wake()) return; if (ctx.state === 'running') return f(ctx.currentTime + .01); const t0 = performance.now(); ctx.resume().then(() => { if (performance.now() - t0 < 600) f(ctx.currentTime + .02); }).catch(() => { }); }
const UA = navigator.userAgent, SAFARI = /iP(hone|ad|od)/.test(UA) || (/Safari/.test(UA) && !/Chrom(e|ium)|Android|Edg/.test(UA)); let clips = null, unlocked = false, why = '';
function wav(d, rate) { const b = new DataView(new ArrayBuffer(44 + d.length * 2)), w = (o, t) => [...t].forEach((x, i) => b.setUint8(o + i, x.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, d.length * 2, true); d.forEach((v, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true)); return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' })); }
async function record() { // turn every sound into a clip once, when the page opens
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, len = { tick: .15, on: .35, off: .35, open: .6, close: .4, news: .75, web: 1.8, fly: 1.4 }, got = {}; for (const k in SFX) { const c = new O(1, Math.ceil(44100 * len[k]), 44100), g = c.createGain(); g.gain.value = 1; g.connect(c.destination); SFX[k](c, g, .01); const d = (await c.startRendering()).getChannelData(0), top = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1, up = (k === 'fly' ? .4 : k === 'tick' ? .5 : .7) / top; const u = wav(d.map(v => v * up), 44100); got[k] = { i: 0, a: [new Audio(u), new Audio(u)] }; got[k].a.forEach(x => { x.preload = 'auto'; }); } clips = got;
}
if (SAFARI) record().catch(e => { why = String(e?.name || e); });
function unlock() { if (unlocked || !clips) return; unlocked = true; for (const k in clips) clips[k].a.forEach(x => x.load()); } // a click gives these players permission for the rest of the visit
const synth = (k, s) => run(t => SFX[k](ctx, out, t, s));
function emit(k, s) { // returns whether it really started
  if (!clips) { synth(k, s); return new Promise(r => setTimeout(() => r(ctx?.state === 'running' ? '' : 'blocked'), 350)); } const q = clips[k], x = q.a[q.i ^= 1]; try { x.currentTime = 0; } catch { } return x.play().then(() => why = '', e => { why = e.name; if (e.name !== 'AbortError') synth(k, s); return why; });
}
let used = false; const touch = () => { used = true; if (on) unlock(); if (amb || (on && !SAFARI)) wake(); if (amb && !hum) ambient(true, true); };
for (const e of ['pointerdown', 'mousedown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, e === 'pointerdown' ? () => { used = true; } : touch, { capture: true, passive: true }); // browsers disagree on which of these counts
export function say(k) { // one sound per action, the most important one wins
  if (!on || !used) return; if (next) { if (RANK.indexOf(k) > RANK.indexOf(next)) next = k; return; } next = k; setTimeout(() => { const q = next; next = null; if (on) emit(q); }, 0);
}
export function whoosh(ms) { const n = performance.now(); if (!on || !used || ms < 700 || n - lastFly < 350) return; lastFly = n; emit('fly', Math.min(1.7, ms / 1000)); }
export async function testSound() { // plays the long chord and explains what happened
  unlock(); const e = await emit('web'); return !e ? 'It played. If you heard nothing, this tab or your device is muted.' : /NotAllowed|blocked/.test(e) ? `Your browser blocked it.${SAFARI ? ' In Safari on a Mac, open Safari, Settings, Websites, Auto-Play and allow this site.' : ' Allow sound for this site in the browser settings.'}` : `It could not play (${e}).`;
}
export const clipsReady = () => clips;
export const probe = () => { if (!ctx) return null; const a = ctx.createAnalyser(); a.fftSize = 2048; out.connect(a); return { state: () => ctx.state, peak: () => { const d = new Float32Array(2048); a.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); } }; };
export const soundOn = () => on, ambOn = () => amb;
export function setSound(v) { on = v; keep('atlas-sound', v); if (v) say('on'); }
export function ambient(v, quiet) { // a low, slow space hum
  amb = v; if (!quiet) keep('atlas-amb', v); if (!v) { if (hum) { const h = hum; hum = null; h.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1); setTimeout(() => h.s.forEach(s => s.stop()), 1200); } return; } if (hum || !wake()) return;
  const g = ctx.createGain(), f = ctx.createBiquadFilter(), s = []; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; g.gain.linearRampToValueAtTime(.3, ctx.currentTime + 3); for (const [hz, v, r] of [[65.4, .5, .05], [98, .35, .07], [130.8, .25, .09], [196.5, .13, .11]]) { const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), la = ctx.createGain(); o.frequency.value = hz; o.type = 'triangle'; a.gain.value = v; l.frequency.value = r; la.gain.value = v * .5; l.connect(la).connect(a.gain); o.connect(a).connect(f); o.start(); l.start(); s.push(o, l); } f.connect(g).connect(ctx.destination); hum = { g, s };
}
document.addEventListener('visibilitychange', () => { if (ctx && hum) document.hidden ? ctx.suspend() : ctx.resume(); });
