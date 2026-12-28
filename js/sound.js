// Interface sounds: short clips from snd/ in normal audio players, which every browser plays reliably after a click.
// Buttons and the background hum each have their own volume, both off until someone turns them up in Settings. Picking a sound while it is off starts it at 15 or 40. Browsers keep a page silent until the first click. A pack has its own five button sounds; news, web and fly are shared.
export const PACKS = [['space', 'Space'], ['glass', 'Glass'], ['keys', 'Keyboard'], ['sonar', 'Sonar']], HUMS = [['void', 'Void'], ['wind', 'Wind'], ['orbit', 'Orbit'], ['signal', 'Signal']];
const BTN = ['tick', 'off', 'on', 'close', 'open'], NAMES = [...BTN, 'news', 'web', 'fly']; // later ones win when two happen at once
const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { } dispatchEvent(new Event('atlas-pref')); };
const pct = v => Math.max(0, Math.min(100, Math.round(v) || 0)), one = (list, k, d) => list.some(p => p[0] === get(k)) ? get(k) : d;
const DV = 15, DH = 40; // where they start when switched on
let vol = pct(get('atlas-vol') ?? 0), pack = one(PACKS, 'atlas-pack', 'sonar'), hv = pct(get('atlas-humvol') ?? 0), kind = one(HUMS, 'atlas-hum', 'signal'), used = false, next = null, lastFly = 0, vt = 0, ht = 0;
const mk = () => { const x = new Audio(); x.preload = 'auto'; return x; }, hush = x => x.play().catch(() => { });

// Loudness is written into the sound itself. iPhones ignore a page's volume setting (and hide that they do), so the players always run at full volume.
const raw = new Map(), gain = v => (v / 100) ** 1.4;
async function clip(name, v) {
  const url = `snd/${name}.wav?5`; if (!raw.has(url)) raw.set(url, fetch(url).then(r => { if (!r.ok) throw Error(url); return r.arrayBuffer(); }).catch(e => { raw.delete(url); throw e; }));
  const b = (await raw.get(url)).slice(0), d = new Int16Array(b, 44), g = gain(v); for (let i = 0; i < d.length; i++) d[i] = d[i] * g; return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
const swap = (x, u) => { const old = x.src; x.src = u; x.load(); if (old.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 3000); };

// ---- buttons: two players per sound, so quick clicks can overlap
export const clips = Object.fromEntries(NAMES.map(n => [n, { i: 0, key: '', a: [mk(), mk()] }]));
const ready = () => vol && !document.hidden ? Promise.all(NAMES.map(async n => {
  const q = clips[n], file = BTN.includes(n) ? `${pack}/${n}` : n, key = file + vol; if (q.key === key) return; q.key = key;
  try { const u = await Promise.all(q.a.map(() => clip(file, vol))); if (q.key === key && !document.hidden) q.a.forEach((x, i) => swap(x, u[i])); } catch { if (q.key === key) q.key = ''; }
})) : Promise.resolve();
function play(k) { const q = clips[k], x = q.a[q.i ^= 1]; if (!x.src || !vol) return; try { x.currentTime = 0; } catch { } hush(x); }

// ---- hum: two players, so a new loudness takes over at the same spot without a gap
export const hums = [mk(), mk()]; hums.forEach(x => x.loop = true); let cur = 0, hkey = '', spot = 0;
let busy = false, rest = 0;
async function humming() {
  if (!hv || !used || document.hidden) { hums.forEach(x => x.pause()); if (!hv) hkey = ''; return; }
  if (busy) return; const key = `hum/${kind}|${hv}`; if (key === hkey) { if (hums[cur].paused) hush(hums[cur]); return; }
  const same = hkey.split('|')[0] === `hum/${kind}`, was = rest; rest = 0; busy = true; // one switch at a time, the newest setting is picked up at the end
  try {
    const u = await clip(`hum/${kind}`, hv), old = hums[cur], x = hums[cur ^= 1]; if (document.hidden) { busy = false; return; } spot = same ? old.currentTime : was; hkey = key; x.pause();
    x.onloadedmetadata = () => { if (spot) try { x.currentTime = spot; } catch { } }; swap(x, u); await Promise.race([hush(x), new Promise(r => setTimeout(r, 1500))]); old.pause();
  } catch { busy = false; return; }
  busy = false; if (!hv || document.hidden || `hum/${kind}|${hv}` !== hkey) humming();
}

const seen = new Set();
function touch(e) { // the first clicks give every player permission for the rest of the visit
  if (!seen.has(e.type)) { seen.add(e.type); for (const x of [...Object.values(clips).flatMap(q => q.a), ...hums]) if (x.paused) x.load(); }
  if (!used) { used = true; ready(); } if (hv && hums[cur].paused) humming();
}
for (const e of ['mousedown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, touch, { capture: true, passive: true });
export function say(k) { if (!vol || !used) return; if (next) { if (NAMES.indexOf(k) > NAMES.indexOf(next)) next = k; return; } next = k; setTimeout(() => { const q = next; next = null; if (vol) play(q); }, 0); }
export function whoosh(ms) { const n = performance.now(); if (!vol || !used || ms < 700 || n - lastFly < 350) return; lastFly = n; play('fly'); }
export const tuned = () => ({ vol, pack, hv, hum: kind });
export function tune(p) { // the account's sound settings, taken on without playing anything new
  const was = JSON.stringify(tuned()); if (p.vol != null) vol = pct(p.vol); if (PACKS.some(x => x[0] === p.pack)) pack = p.pack; if (p.hv != null) hv = pct(p.hv); if (HUMS.some(x => x[0] === p.hum)) kind = p.hum; if (JSON.stringify(tuned()) === was) return; keep('atlas-vol', vol); keep('atlas-pack', pack); keep('atlas-humvol', hv); keep('atlas-hum', kind); if (used) { ready(); humming(); }
}
export const volume = () => vol, packOn = () => pack, humVolume = () => hv, humOn = () => kind;
let heard = 0; // while the slider moves, a click now and then lets you hear the level
export function setVolume(v, done) {
  vol = pct(v); keep('atlas-vol', vol); clearTimeout(vt); if (!vol) return;
  const go = () => { heard = performance.now(); ready().then(() => play('on')); }; if (done) go(); else vt = setTimeout(go, Math.max(60, 320 - (performance.now() - heard)));
}
export function setPack(p) { pack = p; keep('atlas-pack', p); if (!vol) return setVolume(DV, true); ready().then(() => play('open')); }
export function setHumVolume(v) { hv = pct(v); keep('atlas-humvol', hv); clearTimeout(ht); if (!hv) humming(); else ht = setTimeout(humming, 90); }
export function setHum(k) { kind = k; keep('atlas-hum', k); if (!hv) return setHumVolume(DH); humming(); }
// A phone keeps a player on its lock screen for any page that still holds a sound, even a paused one. So when the page goes out of sight every sound is let go, and loaded again on return.
const drop = x => { x.pause(); const u = x.src; if (!u) return; x.removeAttribute('src'); x.load(); if (u.startsWith('blob:')) URL.revokeObjectURL(u); };
function letGo() { rest = hums[cur].currentTime || rest; for (const q of Object.values(clips)) { q.a.forEach(drop); q.key = ''; } hums.forEach(drop); hkey = ''; try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch { } }
const shown = () => { if (document.hidden) return letGo(); seen.clear(); if (used) { ready(); humming(); } };
document.addEventListener('visibilitychange', shown); addEventListener('pagehide', letGo); addEventListener('pageshow', e => e.persisted && shown());
setTimeout(() => { ready(); if (hv) clip(`hum/${kind}`, hv).then(URL.revokeObjectURL, () => { }); }, 2500); // fetched early so the first click already makes a sound
