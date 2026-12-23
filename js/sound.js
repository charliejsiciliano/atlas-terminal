// Interface sounds: short clips from snd/ in normal audio players, which every browser (Safari too) plays reliably after a click.
const NAMES = ['tick', 'off', 'on', 'close', 'open', 'news', 'web', 'fly']; // later ones win when two happen at once
let on = true, amb = false, used = false, unlocked = false, next = null, lastFly = 0; try { on = localStorage.getItem('atlas-sound') !== '0'; amb = localStorage.getItem('atlas-amb') === '1'; } catch { }
const keep = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { } }, mk = (n, pre) => { const x = new Audio(`snd/${n}.wav?2`); x.preload = pre; return x; };
export const clips = Object.fromEntries(NAMES.map(n => [n, { i: 0, a: [mk(n, 'auto'), mk(n, 'auto')] }])); const hum = mk('hum', amb ? 'auto' : 'none'); hum.loop = true;
function play(k) { const q = clips[k], x = q.a[q.i ^= 1]; try { x.currentTime = 0; } catch { } x.play().catch(() => { }); }
function touch() { used = true; if (on && !unlocked) { unlocked = true; for (const k in clips) clips[k].a.forEach(x => x.load()); } if (amb && hum.paused) hum.play().catch(() => { }); } // a click gives the players permission for the rest of the visit
for (const e of ['mousedown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, touch, { capture: true, passive: true });
export function say(k) { if (!on || !used) return; if (next) { if (NAMES.indexOf(k) > NAMES.indexOf(next)) next = k; return; } next = k; setTimeout(() => { const q = next; next = null; if (on) play(q); }, 0); }
export function whoosh(ms) { const n = performance.now(); if (!on || !used || ms < 700 || n - lastFly < 350) return; lastFly = n; play('fly'); }
export const soundOn = () => on, ambOn = () => amb;
export function setSound(v) { on = v; keep('atlas-sound', v); if (v) say('on'); }
export function ambient(v) { amb = v; keep('atlas-amb', v); v ? hum.play().catch(() => { }) : hum.pause(); }
document.addEventListener('visibilitychange', () => { if (amb) document.hidden ? hum.pause() : used && hum.play().catch(() => { }); });
