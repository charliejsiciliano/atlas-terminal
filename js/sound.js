// Interface sounds: short clips from snd/ in normal audio players, which every browser plays reliably after a click.
// Off until the visitor turns the volume up. Each pack has its own five button sounds; news, web, fly and hum are shared.
export const PACKS = [['space', 'Space'], ['glass', 'Glass'], ['keys', 'Keyboard'], ['retro', 'Retro']];
const BTN = ['tick', 'off', 'on', 'close', 'open'], NAMES = [...BTN, 'news', 'web', 'fly']; // later ones win when two happen at once
const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
let vol = Math.max(0, Math.min(100, +get('atlas-vol') || 0)), pack = PACKS.some(p => p[0] === get('atlas-pack')) ? get('atlas-pack') : 'space', amb = get('atlas-amb') === '1', used = false, next = null, lastFly = 0, timer = 0;
const gain = () => (vol / 100) ** 1.5, src = n => `snd/${BTN.includes(n) ? pack + '/' : ''}${n}.wav?3`;
const mk = () => { const x = new Audio(); x.preload = 'none'; return x; };
export const clips = Object.fromEntries(NAMES.map(n => [n, { i: 0, a: [mk(), mk()] }])); const hum = mk(); hum.loop = true;
// iPhones ignore a page's volume setting, so there the clip itself is made quieter instead
const fixed = (() => { const x = mk(); x.volume = .5; return x.volume !== .5; })(), raw = new Map(), made = new Map();
async function quiet(url, g) {
  if (!raw.has(url)) raw.set(url, fetch(url).then(r => { if (!r.ok) throw Error(url); return r.arrayBuffer(); }).catch(e => { raw.delete(url); throw e; }));
  const b = (await raw.get(url)).slice(0), d = new Int16Array(b, 44); for (let i = 0; i < d.length; i++) d[i] *= g; return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
async function aim(n, xs) { // point a clip's players at the right file and loudness
  const url = src(n), g = gain(), key = url + (fixed ? g : ''); if (xs[0].key !== key) {
    xs.forEach(x => x.key = key); let u = url; if (fixed) { u = await quiet(url, g).catch(() => url); if (xs[0].key !== key) return; const old = made.get(n); made.set(n, u); if (old?.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 4000); }
    xs.forEach(x => { const on = !x.paused && x.loop; x.src = u; x.preload = 'auto'; x.load(); if (on) x.play().catch(() => { }); });
  } if (!fixed) xs.forEach(x => x.volume = g);
}
const ready = () => vol ? Promise.all([...NAMES.map(n => aim(n, clips[n].a)), ...(amb ? [aim('hum', [hum])] : [])]) : Promise.resolve();
const humming = () => { if (amb && vol && used && !document.hidden) { if (hum.paused) aim('hum', [hum]).then(() => amb && vol && hum.play().catch(() => { })); } else hum.pause(); };
function play(k) { const q = clips[k], x = q.a[q.i ^= 1]; if (!x.src) return; try { x.currentTime = 0; } catch { } x.play().catch(() => { }); }
const seen = new Set();
function touch(e) { if (!seen.has(e.type)) { seen.add(e.type); for (const k in clips) clips[k].a.forEach(x => x.load()); if (hum.paused) hum.load(); } if (!used) { used = true; ready(); } if (amb && vol && hum.paused) humming(); } // a click gives the players permission for the rest of the visit
for (const e of ['mousedown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, touch, { capture: true, passive: true });
export function say(k) { if (!vol || !used) return; if (next) { if (NAMES.indexOf(k) > NAMES.indexOf(next)) next = k; return; } next = k; setTimeout(() => { const q = next; next = null; if (vol) play(q); }, 0); }
export function whoosh(ms) { const n = performance.now(); if (!vol || !used || ms < 700 || n - lastFly < 350) return; lastFly = n; play('fly'); }
export const volume = () => vol, packOn = () => pack, ambOn = () => amb;
export function setVolume(v, done) { // done: the slider was let go, so play a sample at the new loudness
  vol = Math.max(0, Math.min(100, Math.round(v))); keep('atlas-vol', vol); if (!fixed && vol) ready(); if (!vol) hum.pause(); clearTimeout(timer); if (done) ready().then(() => { humming(); if (vol) play('on'); }); else if (fixed) timer = setTimeout(ready, 120); else humming();
}
export function setPack(p) { pack = p; keep('atlas-pack', p); if (!vol) return setVolume(50, true); ready().then(() => { play('open'); }); }
export function ambient(v) { amb = v; keep('atlas-amb', v ? '1' : '0'); if (v && !vol) return setVolume(50, true); humming(); }
document.addEventListener('visibilitychange', humming);
