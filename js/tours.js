// Presenting: the menu behind the screen button, and saved tours. A tour is a list of views with a title and a note each.
import { $, DB, esc } from './data.js';
import { G, S, meta, setTab, toggle } from './app.js';
import { here, showAt, sync } from './route.js';
import { A, onAccount, signIn, tourDel, tourPut, toursGet } from './account.js';
import { FREE, PLUS, film, gate, marked, modal, plusPage, setMark, shut, studio } from './plus.js';
import { compareNow, compareSet } from './compare.js';
import { companyTab } from './stocks.js';
import { folio } from './folio.js';
import { ICON, play, stage, stop } from './stage.js';
import { toggleWeb, web, syncWeb } from './web.js';
const KEY = 'atlas-tours', T = { list: [], at: null, sel: -1, state: '', loaded: false, timer: {} }, id = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
try { const o = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(o)) T.list = o.filter(t => t?.id && Array.isArray(t.s)); } catch { }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(T.list)); } catch { } }, cur = () => T.list.find(t => t.id === T.at), stopsOf = n => `${n} ${n === 1 ? 'stop' : 'stops'}`;

// ---- a view, written down and shown again
const VIEW = ['borders', 'states', 'labels', 'daynight', 'disputed'];
export function snap() {
  const h = here(), x = { r: +(G.alt / G.homeAlt()).toFixed(3) }; for (const k of VIEW) if (!!S.view[k] !== (k !== 'disputed')) x[k] = !!S.view[k];
  if (h.key === 'compare') Object.assign(x, compareNow()); else if (S.mode === 'stocks' && S.co) x.tab = companyTab(); else if (S.mode === 'portfolio') { x.book = folio.at; x.fv = folio.view; } else if (S.sel && S.tab) x.tab = S.tab; if (web.on && !web.time && !S.mode) { x.web = true; x.trade = web.trade; x.co = web.co; }
  return { h: h.hash, c: [G.lon, G.lat, G.alt].map(v => +v.toFixed(4)), t: h.key === 'compare' ? DB.indBy[x.a]?.name || h.name : h.name || '', n: '', s: 8, x };
}
export async function apply(s) { // put a saved view back on screen
  const x = s.x || {}; for (const k of VIEW) { const on = x[k] ?? (k !== 'disputed'); if (!!S.view[k] !== on) await toggle(k, on); } if (s.h.startsWith('compare')) compareSet(x); if (s.h === 'portfolio') { if (folio.books[x.book]) folio.at = x.book; if (x.fv) folio.view = x.fv; }
  await showAt(s.h, x.tab); if (s.h.startsWith('stock-') || !x.tab) { } else setTab(x.tab); if (!!x.web !== (web.on && !web.time)) await toggleWeb(); if (x.web) { web.trade = x.trade !== false; web.co = x.co !== false; syncWeb(); } G.spin = false;
}
const seen = s => ({ ...s, r: s.x?.r, go: () => apply(s) }); // for the stage
export function present(t, at = 0) { if (!t.s.length) return; const h = here().hash, cam = [G.lon, G.lat, G.alt], was = T.at; edit(null); play({ kind: 'tour', stops: t.s.map(seen), at, name: t.n, end: () => showAt(h).then(() => { G.flyTo(...cam, 900); if (was) edit(was); }) }); }
export const presentNow = () => { edit(null); play({ kind: 'live', stops: [{ c: null, s: 8 }] }); };

// ---- keeping tours: on the account when signed in, in this browser when not
let loading = null; const load = () => loading ||= (async () => {
  try { const o = await toursGet(), mine = new Map(o.tours.map(t => [t.id, t])); for (const t of T.list) if (t.mine !== true && !mine.has(t.id) && t.s.length) { try { await tourPut(t.id, { n: t.n, s: t.s }); mine.set(t.id, t); } catch (e) { if (e.status === 402) mine.set(t.id, { ...t, full: true }); } } else if (t.dirty && mine.has(t.id)) { mine.set(t.id, t); save(t); } T.list = [...mine.values()].map(t => ({ ...t, mine: !t.full })); T.loaded = true; T.max = o.max; store(); if ($('#pop') && !$('#pop').hidden) menu(true); if (T.at) bar(); } catch { } finally { loading = null; }
})();
function save(t) { // shortly after the last change
  t.dirty = true; store(); if (!A.in) { T.state = ''; return bar(); } clearTimeout(T.timer[t.id]); T.state = 'Saving'; bar();
  T.timer[t.id] = setTimeout(async () => { if (!T.list.includes(t) || !t.s.length) { T.state = ''; return bar(); } try { await tourPut(t.id, { n: t.n, s: t.s }); t.dirty = false; t.mine = true; delete t.full; T.state = 'Saved'; } catch (e) { T.state = e.status === 402 ? 'full' : 'Not saved yet'; if (e.status !== 402 && e.status !== 400) T.timer[t.id] = setTimeout(() => save(t), 8000); } store(); bar(); }, 900);
}
async function fresh() {
  const max = A.in ? (A.plus ? PLUS : FREE).tours : 1; if (T.list.length >= max) { if (!A.in) return modal(`<h2>One tour without an account</h2><p>Sign in to save tours and open them on any device. It's free.</p><div class="acts"><a class="btn go" href="${esc(signIn())}">Continue with Google</a><button class="btn" data-mx>Not now</button></div>`); if (!A.plus) return plusPage(`Free accounts keep ${FREE.tours} tours. Delete one, or get Plus for ${PLUS.tours}.`); return modal(`<h2>That's the limit</h2><p>An account can hold ${PLUS.tours} tours. Delete one to add another.</p><div class="acts"><button class="btn go" data-mx>OK</button></div>`); }
  const t = { id: id(), n: `Tour ${T.list.length + 1}`, s: [] }; T.list.unshift(t); store(); edit(t.id);
}

// ---- the menu
const PRES = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.500 4.500h17M5 4.500v10.500h14V4.500M12 15v3M8.500 21l3.500-3 3.500 3"/><path d="M10.500 7.500l4 2.300-4 2.300z" fill="currentColor"/></svg>';
export function menu(on = $('#pop').hidden) {
  const el = $('#pop'); el.hidden = !on; $('#pres').setAttribute('aria-expanded', on); $('#pres').classList.toggle('on', on); if (!on) return; if (A.in && !T.loaded) load();
  el.innerHTML = `<button class="btn go wide" data-pv="now">Present this view</button><p class="mut">Full screen with a laser pointer.<span class="kb"> The space bar turns the laser off and on.</span></p><h3>Tours</h3>${T.list.map(t => `<div class="tr"><button data-pv="play" data-id="${t.id}" aria-label="Present ${esc(t.n)}" ${t.s.length ? '' : 'disabled'}>${ICON.play}</button><button data-pv="edit" data-id="${t.id}"><b>${esc(t.n)}</b><small>${stopsOf(t.s.length)}${t.full ? '. Not on your account' : ''}</small></button></div>`).join('') || '<p class="mut">Save a set of views with notes, then click through them.</p>'}<button class="btn wide" data-pv="new">New tour</button><h3>Export</h3><div class="acts two"><button class="btn" data-pv="pic">Picture</button><button class="btn" data-pv="film">Video</button></div><button class="btn wide" data-pv="mine" style="margin-top:6px">My exports</button><button class="sw2 ${marked() ? 'on' : ''}" data-pv="mark" role="switch" aria-checked="${marked()}"><span>Show atlasterminalapp.com</span><i></i></button>`;
}
export function menuClick(b) {
  const k = b.dataset.pv, t = T.list.find(x => x.id === b.dataset.id); if (k === 'mark') { if (!A.in || !A.plus) return menu(false), plusPage('Plus takes our name off presentations and videos.'); setMark(!marked()); return menu(true); } menu(false);
  if (k === 'now') presentNow(); else if (k === 'play') present(t); else if (k === 'edit') edit(t.id); else if (k === 'new') fresh(); else if (k === 'mine') studio().then(m => m.myExports()); else if (k === 'pic') studio().then(m => m.openPicture()); else if (k === 'film') film().then(m => m.filmBox(T.list.filter(x => x.s.length)));
}
export const tours = () => T.list, forFilm = t => t.s.map(seen);

// ---- the builder: a bar that stays up while you move around the site
export function edit(to) { T.at = to; T.sel = -1; T.state = ''; document.body.classList.toggle('building', !!to); if (to) bar(); else { const el = $('#tour'); if (el) el.remove(); const b = T.list.findIndex(t => !t.s.length); if (b >= 0) { T.list.splice(b, 1); store(); } } }
function bar() {
  const t = cur(); if (!t || (stage() && stage().kind !== 'live' && !document.body.classList.contains('menus'))) return; let el = $('#tour'); if (!el) { el = document.createElement('section'); el.id = 'tour'; el.setAttribute('aria-label', 'Tour builder'); document.body.append(el); el.addEventListener('click', click); el.addEventListener('input', input); }
  const s = t.s[T.sel], keep = el.contains(document.activeElement) && document.activeElement.dataset.f, x = el.querySelector('.chain')?.scrollLeft || 0, state = !A.in ? (t.s.length ? `<a href="${esc(signIn())}">Sign in to keep this</a>` : '') : T.state === 'full' ? `<button class="lk" data-b="plus">Your account is full</button>` : T.state;
  if (keep) { el.querySelector('.st').innerHTML = state; const c = el.querySelectorAll('.chain button')[T.sel]; if (c) c.querySelector('span').textContent = s.t || 'Untitled'; return; }
  el.innerHTML = `${s ? `<div class="sed"><div><input data-f="t" maxlength="90" placeholder="Title" value="${esc(s.t)}" aria-label="Title of this stop"><textarea data-f="n" maxlength="400" rows="2" placeholder="What you want people to notice" aria-label="Note">${esc(s.n)}</textarea></div><div class="row"><label class="f">Seconds <input data-f="s" type="number" min="2" max="60" value="${s.s}"></label><button class="btn" data-b="left" ${T.sel ? '' : 'disabled'}>Earlier</button><button class="btn" data-b="right" ${T.sel < t.s.length - 1 ? '' : 'disabled'}>Later</button><button class="btn" data-b="take">Use this view</button><button class="btn" data-b="cut">Remove</button></div></div>` : ''}
<div class="top1"><input data-f="name" maxlength="60" value="${esc(t.n)}" aria-label="Name of this tour"><span class="st" aria-live="polite">${state}</span><button class="lk" data-b="del">Delete</button><button class="close" data-b="done" aria-label="Close the builder">×</button></div>
<div class="chain">${t.s.map((q, i) => `<button data-k="${i}" class="${i === T.sel ? 'on' : ''}"><b>${i + 1}</b><span>${esc(q.t || 'Untitled')}</span></button>`).join('')}<button class="btn go" data-b="add">${t.s.length ? 'Add this view' : 'Add this view as stop 1'}</button>${t.s.length ? `<button class="btn" data-b="play">Present</button>` : ''}</div>${t.s.length ? '' : '<p class="mut">Move around the site like normal. Each time you like what you see, add it.</p>'}`; const c = el.querySelector('.chain'); c.scrollLeft = x;
}
function input(e) { const t = cur(), f = e.target.dataset.f, s = t?.s[T.sel]; if (!t || !f) return; const v = e.target.value; if (f === 'name') t.n = v || 'Untitled tour'; else if (s) { if (f === 's') s.s = Math.max(2, Math.min(60, Math.round(+v) || 8)); else s[f] = v; } save(t); }
async function click(e) {
  const b = e.target.closest('button'), t = cur(); if (!b || !t) return; const i = b.dataset.k, k = b.dataset.b, put = n => { T.sel = n; document.activeElement?.blur?.(); }; if (i != null) { const same = T.sel === +i; put(same ? -1 : +i); bar(); if (!same) { const s = t.s[+i]; await apply(s); G.flyTo(s.c[0], s.c[1], s.x?.r > .55 ? s.x.r * G.homeAlt() : s.c[2], 1200); } return; }
  if (k === 'add') { if (t.s.length >= 40) return modal('<h2>That is a long tour</h2><p>40 stops is the limit.</p><div class="acts"><button class="btn go" data-mx>OK</button></div>'); t.s.push(snap()); put(t.s.length - 1); save(t); bar(); const c = $('#tour .chain'); c.scrollLeft = c.scrollWidth; }
  else if (k === 'left' || k === 'right') { const d = k === 'left' ? -1 : 1, j = T.sel; [t.s[j], t.s[j + d]] = [t.s[j + d], t.s[j]]; put(j + d); save(t); } else if (k === 'take') { const o = t.s[T.sel], q = snap(); t.s[T.sel] = { ...q, t: o.t || q.t, n: o.n, s: o.s }; put(T.sel); save(t); }
  else if (k === 'cut') { t.s.splice(T.sel, 1); put(-1); if (!t.s.length && t.mine) { tourDel(t.id).catch(() => { }); t.mine = false; } save(t); } else if (k === 'play') present(t, Math.max(0, T.sel)); else if (k === 'done') edit(null); else if (k === 'plus') plusPage(`Free accounts keep ${FREE.tours} tours.`);
  else if (k === 'del') modal(`<h2>Delete ${esc(t.n)}?</h2><p>This can't be undone.</p><div class="acts"><button class="btn" data-y>Delete</button><button class="btn go" data-mx>Keep it</button></div>`, q => { if (!('y' in q.dataset)) return; clearTimeout(T.timer[t.id]); T.list = T.list.filter(o => o !== t); store(); if (A.in) tourDel(t.id).catch(() => { }); shut(); edit(null); });
}
export function startTours() {
  const g = $('#gear'), b = document.createElement('button'); b.className = 'top gear'; b.id = 'pres'; b.innerHTML = PRES; b.setAttribute('aria-label', 'Present and export'); b.title = 'Present and export'; b.setAttribute('aria-expanded', 'false'); g.before(b); const p = document.createElement('div'); p.id = 'pop'; p.hidden = true; $('header').append(p);
  let was = A.in; onAccount(() => { if (A.in && A.known && !T.loaded) load(); if (was && !A.in) { T.list = []; T.loaded = false; store(); edit(null); } was = A.in; });
}
