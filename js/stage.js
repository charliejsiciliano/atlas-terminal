// The stage: the globe with nothing else on screen. It runs presentations, saved tours and the daily rundown, and films them.
import { $, esc, DB } from './data.js';
import { G, S, offset, openMenus } from './app.js';
import { sync } from './route.js';
import { marked } from './plus.js';
import { say } from './sound.js';
import { coStage } from './stocks.js';
import { tieStage } from './ties.js';
import { webStage } from './web.js';
const I = (d, w = 20) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICON = { prev: I('<path d="M15 5l-7 7 7 7"/>'), next: I('<path d="M9 5l7 7-7 7"/>'), play: I('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'), pause: I('<path d="M8 5v14M16 5v14" stroke-width="3.500"/>'), dot: I('<circle cx="17" cy="7" r="3" fill="currentColor" stroke="none"/><path d="M4 20c4-1 8-5 10.500-10"/>'), menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'), out: I('<path d="M6 6l12 12M18 6L6 18"/>') };
let T = null, el = null, raf = 0, calm = 0, lock = null; // T: what is running
export const stage = () => T;

// ---- the laser: a red dot with a tail that fades
const L = { on: false, cv: null, p: [], raf: 0, x: -99, y: -99, seen: false };
function beam() {
  const c = L.cv.getContext('2d'), r = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, now = performance.now(); if (L.cv.width !== Math.round(W * r) || L.cv.height !== Math.round(H * r)) { L.cv.width = Math.round(W * r); L.cv.height = Math.round(H * r); }
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, W, H); L.p = L.p.filter(q => now - q[2] < 420); c.lineCap = c.lineJoin = 'round';
  for (const [w, a, col] of [[15, .16, '255,40,40'], [7, .55, '255,38,38'], [2.6, .9, '255,150,140']]) for (let i = 1; i < L.p.length; i++) { const p = L.p[i - 1], q = L.p[i], k = 1 - (now - q[2]) / 420; if (k <= 0) continue; c.strokeStyle = `rgba(${col},${a * k})`; c.lineWidth = w * (.25 + .75 * k); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); }
  if (L.seen) { const g = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, 19); g.addColorStop(0, 'rgba(255,60,50,.95)'); g.addColorStop(.3, 'rgba(255,30,30,.55)'); g.addColorStop(1, 'rgba(255,20,20,0)'); c.fillStyle = g; c.beginPath(); c.arc(L.x, L.y, 19, 0, 7); c.fill(); c.fillStyle = '#ff2a22'; c.beginPath(); c.arc(L.x, L.y, 5.5, 0, 7); c.fill(); c.fillStyle = 'rgba(255,225,220,.95)'; c.beginPath(); c.arc(L.x, L.y, 2, 0, 7); c.fill(); }
  L.raf = L.on && (L.p.length || L.moved) ? requestAnimationFrame(beam) : 0; L.moved = false;
}
const trail = e => { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) L.p.push([q.clientX, q.clientY, performance.now()]); L.x = e.clientX; L.y = e.clientY; L.seen = L.moved = true; if (L.on && !L.raf) L.raf = requestAnimationFrame(beam); }, gone = e => { if (e.pointerType !== 'mouse' || e.type === 'pointerleave') { L.seen = false; L.moved = true; if (L.on && !L.raf) L.raf = requestAnimationFrame(beam); } };
export function laser(on = !L.on) {
  if (!L.cv) { L.cv = document.createElement('canvas'); L.cv.id = 'laser'; document.body.append(L.cv); } L.on = on; L.p = []; L.cv.hidden = !on; document.body.classList.toggle('lasing', on); L.moved = true; if (on && !L.raf) L.raf = requestAnimationFrame(beam); const b = el?.querySelector('[data-s=dot]'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
}

// ---- running a list of stops. A stop: { c: camera, t: title, n: note, s: seconds, go: what to show, small, src }
const open_ = () => document.body.classList.contains('menus');
export async function play(o) {
  const host = !o.film && (T?.kind === 'live' || T?.host); if (T) stop(true, host); T = S.stage = { at: -1, host, full: !!document.fullscreenElement, auto: false, on: true, t0: 0, gone: 0, ...o, tap: (x, y, e) => { if (open_()) return false; if (T.kind === 'tour' && !e.target.closest?.('button')) { step(1); return true; } return true; } }; openMenus(false);
  if (!el) { el = document.createElement('div'); el.id = 'stage'; document.body.append(el); el.addEventListener('click', press); } el.hidden = false; el.className = o.kind; const n = o.stops.length;
  el.innerHTML = `${n > 1 && o.auto ? `<div class="segs">${o.stops.map(() => '<i><u></u></i>').join('')}</div>` : ''}${o.title ? `<div class="stt">${o.title}</div>` : ''}<div class="pane" hidden></div><div class="skey"></div><div class="cap" aria-live="polite"></div>${marked() ? '<div class="wm">atlasterminalapp.com</div>' : ''}<div class="ctl">${n > 1 ? `<button data-s="prev" aria-label="Back">${ICON.prev}</button><span class="cnt"></span><button data-s="play" aria-label="Play"></button><button data-s="next" aria-label="Next">${ICON.next}</button>` : ''}${o.kind !== 'rundown' ? `<button data-s="dot" aria-label="Laser pointer, space bar" title="Laser pointer (space bar)">${ICON.dot}</button>` : ''}${o.kind !== 'rundown' ? `<button data-s="menu" aria-pressed="false" aria-label="Show the whole site, M" title="Show the whole site (M)">${ICON.menu}</button>` : ''}<button data-s="out" aria-label="Leave, Escape" title="Leave (Esc)">${ICON.out}</button></div>`;
  document.body.classList.add('bare', 'staging'); offset(); G.spin = false; if (o.kind !== 'rundown' && !o.film) { laser(true); if (!T.full) document.documentElement.requestFullscreen?.().then(() => T && (T.full = true), () => { }); } try { lock = await navigator.wakeLock?.request('screen'); } catch { }
  if (!T) return; wake(); await show(o.at || 0, true); if (!raf) raf = requestAnimationFrame(tick);
}
export function stop(quiet, keep) { // keep: something else on the stage follows
  if (!T) return; const was = T; T = S.stage = null; S.quiet = 0; cancelAnimationFrame(raf); raf = 0; laser(false); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('bare', 'staging', 'menus', 'still', 'talk'); lock?.release?.().catch(() => { }); lock = null; if (document.fullscreenElement && !keep && !(was.host && !quiet)) document.exitFullscreen?.().catch(() => { }); was.end?.(quiet); offset(); G.dirty = true; if (!quiet && was.host) return void play({ kind: 'live', stops: [{ c: null, s: 8 }] }).then(menus); if (!quiet) { sync(); say('close'); }
}
async function show(i, first) {
  const me = T, s = me.stops[i]; if (!s) return; me.at = i; me.gone = 0; me.t0 = performance.now(); me.ready = false; if (!first) say('tick'); const cap = el.querySelector('.cap'); cap.classList.remove('in'); document.body.classList.toggle('talk', !!(s.t || s.n)); el.classList.toggle('brief', !s.n && !s.src); S.hush = me.kind === 'rundown' ? 108 : 62; S.quiet = open_() ? 0 : s.n ? (G.w < G.h ? .58 : .68) : s.t ? .82 : 0;
  el.querySelectorAll('.segs u').forEach((u, k) => u.style.transform = `scaleX(${k < i ? 1 : 0})`); const c = el.querySelector('.cnt'); if (c) c.textContent = `${i + 1} of ${me.stops.length}`; el.querySelector('[data-s=prev]')?.toggleAttribute('disabled', !i); el.querySelector('[data-s=next]')?.toggleAttribute('disabled', me.kind === 'tour' && i === me.stops.length - 1); face();
  const pane = el.querySelector('.pane'); pane.hidden = !s.chart; pane.innerHTML = ''; s.chart?.(pane); try { await s.go?.(first); } catch (e) { console.warn(e); } if (T !== me || me.at !== i) return; const nm = $('#sheet .cnm'); if (nm) nm.classList.toggle('said', (s.t || '').toLowerCase().includes(nm.textContent.toLowerCase())); key(); if (s.c) G.flyTo(s.c[0], Math.max(-80, Math.min(80, s.c[1])), alt(s), first && me.kind === 'live' ? 1 : s.fly || 1700); offset(); if (me.shown) { await me.shown(i); if (T !== me || me.at !== i) return; } me.t0 = performance.now(); me.ready = true;
  cap.innerHTML = `${s.over ? `<small class="ov">${s.over}</small>` : ''}${s.t ? `<h2>${esc(s.t)}</h2>` : ''}${s.n ? `<p>${esc(s.n)}</p>` : ''}${s.src ? `<small>${s.src}</small>` : ''}${s.html || ''}`; if (s.t || s.n || s.html) requestAnimationFrame(() => cap.classList.add('in'));
}
export const alt = s => s.r > .55 ? s.r * G.homeAlt() : s.c[2]; // far views keep the globe the same size on any screen
const face = () => { const b = el?.querySelector('[data-s=play]'); if (b) { b.innerHTML = T.auto && T.on ? ICON.pause : ICON.play; b.setAttribute('aria-label', T.auto && T.on ? 'Pause' : 'Play'); } };
export function step(d) { if (!T) return; const i = T.at + d; if (i < 0) return; if (i >= T.stops.length) { if (T.done) T.done(); return; } return show(i); }
let kt = 0; function key() { // a small key to the line colors, kept in step with what is showing
  const b = el?.querySelector('.skey'); if (!b || !T) return; kt = performance.now(); const off = T.kind === 'rundown' || T.stops[T.at]?.chart || !$('#sheet').hidden || open_(), L = off ? [] : [...coStage(), ...tieStage(), ...webStage()], h = L.map(([n, c, v]) => `<span><i style="background:${c}"></i>${esc(n)}${v ? `<b>${v}</b>` : ''}</span>`).join(''); if (b.innerHTML !== h && b._h !== h) { b.innerHTML = h; b._h = h; }
  const g = $('#legend'), r = !off && !g.hidden && g.childElementCount ? g.getBoundingClientRect() : null; b.style.top = r?.height ? r.bottom + 10 + 'px' : '';
}
function tick(now) {
  raf = T ? requestAnimationFrame(tick) : 0; if (!T) return; if (now - kt > 500) key(); const dt = Math.min(200, now - (T.pt || now)); T.pt = now; if (T.auto && T.on && T.ready && !T.stops[T.at].hold && document.visibilityState === 'visible') { T.gone += dt; const s = T.stops[T.at], k = Math.min(1, T.gone / (s.s * 1000)), u = el.querySelectorAll('.segs u')[T.at]; if (u) u.style.transform = `scaleX(${k})`; if (k >= 1) { if (T.at < T.stops.length - 1) step(1); else { T.on = false; face(); T.done?.(); } } }
  const idle = now - calm > 2600; if (idle !== document.body.classList.contains('still')) document.body.classList.toggle('still', idle);
}
const wake = () => { calm = performance.now(); document.body.classList.remove('still'); };
function press(e) {
  const b = e.target.closest('button[data-s]'); if (T && !b && e.target.closest('.pane') && T.kind === 'tour') return void step(1); if (!b || !T) return; e.stopPropagation(); wake(); const k = b.dataset.s; if (k === 'prev') step(-1); else if (k === 'next') step(1); else if (k === 'play') pause(); else if (k === 'dot') laser(); else if (k === 'menu') menus(); else if (k === 'out') stop(); else T.press?.(k, b); b.blur();
}
export function pause() { if (!T) return; if (!T.auto) { T.auto = T.on = true; T.gone = 0; } else T.on = !T.on; if (T.on && T.at === T.stops.length - 1 && T.gone >= T.stops[T.at].s * 1000) show(0); face(); }
function menus() { const on = document.body.classList.toggle('menus'), b = el.querySelector('[data-s=menu]'); if (b) { b.classList.toggle('lit', on); b.setAttribute('aria-pressed', on); } if (on) S.quiet = 0; else openMenus(false); offset(); G.dirty = true; } // the whole site comes back, and works as it does outside of presenting
addEventListener('keydown', e => { // clickers send PageUp and PageDown
  if (!T || T.film || (!$('#modal')?.hidden && $('#modal')?.firstChild) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || $('#studio')?.firstChild) return; const k = e.key, go = f => { e.preventDefault(); e.stopImmediatePropagation(); wake(); f(); };
  if (k === 'Escape') { if (open_() && (!$('#sheet').hidden || document.body.classList.contains('open') || !$('#tray').hidden)) return; go(() => open_() ? menus() : stop()); } else if (k === ' ') go(() => T.kind === 'rundown' ? pause() : e.repeat || laser()); else if (k === 'ArrowRight' || k === 'PageDown' || k === 'Enter') { if (T.stops.length > 1) go(() => step(1)); } else if (k === 'ArrowLeft' || k === 'PageUp') { if (T.stops.length > 1) go(() => step(-1)); } else if (k === 'm' || k === 'M') { if (T.kind !== 'rundown') go(menus); } else if (k === 'p' || k === 'P') { if (T.stops.length > 1) go(pause); }
}, true);
document.addEventListener('fullscreenchange', () => { if (T?.full && !document.fullscreenElement) { T.host = false; stop(); } }); // the browser keeps Escape for itself in full screen
for (const t of ['pointermove', 'pointerdown']) addEventListener(t, e => { if (!T) return; wake(); if (L.on) trail(e); }, true); addEventListener('pointerup', e => T && L.on && gone(e), true); document.documentElement.addEventListener('pointerleave', e => T && L.on && gone(e));
export const place = iso => DB.by[iso]?.n || '';
