// Connections: every country's main trade partners and S&P 500 company links, drawn all at once.
import { $, esc, load, DB } from './data.js';
import { arc } from './globe.js';
import { S, G } from './app.js';
import { say } from './sound.js';
const COL = { trade: [.16, .52, 1], co: [1, .55, .1] }, W = { trade: null, co: null, hot: 0 };
export const web = { on: false, trade: true, co: true, time: false, year: 0 };
const spot = i => { const c = DB.by[i]; return c && (c.capll || c.lab); }, far = (a, b) => a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > .6;
async function build() {
  if (W.trade) return; const T = new Map(), add = (a, b) => { const p = spot(a), q = spot(b); if (far(p, q)) T.set(a + b, { a, b, s: arc(p, q, .24, 30) }); };
  for (const c of DB.countries) { for (const [p] of c.xp || []) add(c.id, p); for (const [p] of c.mp || []) add(p, c.id); } W.trade = [...T.values()];
  W.co = []; for (const [t, lo, la, home, isos, pts] of await load('data/x/web.json')) { for (const i of isos) { const q = spot(i); if (far([lo, la], q)) W.co.push({ t, a: home, b: i, s: arc([lo, la], q, .3, 30) }); } for (const [x, y, iso] of pts) if (far([lo, la], [x, y])) W.co.push({ t, a: home, b: iso, s: arc([x, y], [lo, la], .22, 30) }); }
}
const showing = () => web.on && !S.mode && !document.body.classList.contains('open');
export function syncWeb() { // hidden while a panel is open, back when it closes
  const v = showing(); for (const k of ['trade', 'co']) { const l = G.lines.get('web' + k); if (l) l.show = v && web[k] && (!web.time || today()); } const h = G.lines.get('webhist'); if (h) h.show = v && web.time && !today(); const tb = $('#tbar'); if (tb) { tb.hidden = !(v && web.time); if (tb.hidden) pause(); } if (!v) hotOff(); G.lights = S.mode ? .38 : v ? .42 : 1; G.dirty = true;
}
function hotOff() { W.hot = 0; G.removeLines('wh1'); G.removeLines('wh2'); }
export function webBox() { // the block at the top of Settings
  const row = (k, n, d, c) => `<button class="wk ${web[k] ? 'on' : ''}" data-wk="${k}" role="switch" aria-checked="${web[k]}" style="--c:${c}"><i></i><span>${n}<small>${d}</small></span></button>`;
  return `<div class="wbox ${web.on ? 'on' : ''}"><button class="sw2 ${web.on ? 'on' : ''}" data-web role="switch" aria-checked="${web.on}"><span><b>Show connections</b><small>Trade and company lines all over the globe</small></span><i></i></button>${web.on ? `<div class="wks">${row('trade', 'Trade between countries', 'Each country\'s top 5 buyers and sellers. Light moves from seller to buyer.', '#40a8ff')}${row('co', 'S&P 500 companies', 'Headquarters to their 3 main foreign countries by legal entities, plus named suppliers and customers.', '#ffa833')}</div><p>${matchMedia('(hover:hover)').matches ? 'Point at a country to light up only its lines.' : 'Tap a country to open it. The lines come back when you close it.'}</p>` : ''}<button class="tgo" data-time><b>${web.time ? 'Back to today' : 'Travel through time'}</b><small>${web.time ? 'Leave the 1850 to today view' : 'Watch trade links spread from 1850 to today'}</small></button></div>`;
}
export async function toggleWeb() {
  web.on = !web.on; say(web.on ? 'web' : 'off'); $('#hint').style.opacity = 0;
  if (!web.on) { endTime(); for (const k of ['webtrade', 'webco']) G.removeLines(k); return syncWeb(); }
  try { await build(); } catch { web.on = false; W.trade = null; syncWeb(); return; } if (!web.on) return;
  const thin = () => innerWidth > 760 ? 1 : .6, near = () => Math.max(.12, Math.min(1, (G.alt - .15) / .9)), dim = c => () => [...c, (W.hot ? .09 : innerWidth > 760 ? .5 : .34) * near()]; G.addLines('webtrade', W.trade.map(x => x.s), { raw: 1, color: dim(COL.trade), width: thin, flow: 1, phase: 1, z: 6 }); G.addLines('webco', W.co.map(x => x.s), { raw: 1, color: dim(COL.co), width: thin, flow: 1, phase: 1, z: 7 }); syncWeb();
  if (G.alt < 9) G.flyTo(G.lon, 20, G.homeAlt() * 1.16, 1500); setTimeout(() => { if (web.on && S.view.autospin && !G.drag) G.spin = true; }, 1600);
}
export function webKey(k) { web[k] = !web[k]; say(web[k] ? 'on' : 'off'); if (W.hot) hotOff(); syncWeb(); }
export function webHover(iso) { // light up one country's lines; returns its tooltip
  if (!showing() || !W.trade) return null; if (web.time) return histHover(iso); if (iso !== W.hot) { hotOff(); if (iso) { const m = x => x.a === iso || x.b === iso, t = web.trade ? W.trade.filter(m) : [], c = web.co ? W.co.filter(m) : []; W.hot = iso; W.n = [t.length, new Set(c.map(x => x.t)).size]; if (t.length) G.addLines('wh1', t.map(x => x.s), { raw: 1, color: [...COL.trade, 1], width: 1.7, flow: 1, phase: 1, z: 8 }); if (c.length) G.addLines('wh2', c.map(x => x.s), { raw: 1, color: [...COL.co, .8], width: 1.3, flow: 1, phase: 1, z: 9 }); } G.dirty = true; }
  if (!iso) return null; const c = DB.by[iso], p = (c.xp || []).slice(0, 3).map(x => DB.by[x[0]]?.n).filter(Boolean); return `<b>${esc(c.n)}</b>${web.trade ? `<div>Main trade links <em>${W.n[0]}</em></div>` : ''}${web.co && W.n[1] ? `<div>S&P 500 companies linked <em>${W.n[1]}</em></div>` : ''}${web.trade && p.length ? `<small>Sells most to ${esc(p.join(', '))}</small>` : ''}`;
}

// ---------------------------------------------------------------- travel through time
let H = null, playing = 0, lastT = 0, shownYear = -1; const END = () => H.to + 6; // the last stretch of the slider is today
const inSpan = (r, y) => { for (let k = 2; k < r.length; k += 2) if (r[k] <= y && y <= r[k + 1]) return true; return false; };
async function history() { if (H) return; const h = await load('data/x/history.json'); h.lines = h.lines.map(r => ({ r, s: arc(spot(r[0]), spot(r[1]), .24, 30) })).filter(x => x.s.length); h.count = Array.from({ length: h.to - h.from + 1 }, (_, i) => h.lines.filter(x => inSpan(x.r, h.from + i)).length); H = h; }
const today = () => web.year > H.to;
const skip = y => y >= H.skip[0] && y < H.skip[1] + 1;
export async function startTime() {
  if (web.time) { endTime(); return syncWeb(); } if (!web.on) await toggleWeb(); try { await history(); } catch { return; } web.time = true; web.year = H.from; shownYear = -1; hotOff();
  const segs = [], spans = []; for (const x of H.lines) for (let k = 2; k < x.r.length; k += 2) { segs.push(x.s); spans.push([x.r[k], x.r[k + 1]]); }
  G.addLines('webhist', segs, { raw: 1, spans, year: () => Math.min(web.year, H.to + .9), color: () => [...COL.trade, (W.hot ? .1 : innerWidth > 760 ? .85 : .7) * Math.max(.25, Math.min(1, (G.alt - .15) / .9))], width: () => innerWidth > 760 ? 1.5 : 1.1, flow: 1, phase: 1, z: 6 });
  let b = $('#tbar'); if (!b) { b = document.createElement('div'); b.id = 'tbar'; $('#dockwrap').prepend(b); b.innerHTML = `<button data-tplay aria-label="Play or pause"></button><div><p><b></b><span></span></p><input type="range" min="${H.from}" max="${END()}" step="1" aria-label="Year"><p class="tk"></p></div><button data-tend aria-label="Leave the time view">×</button>`; b.querySelector('input').oninput = e => { pause(); let y = +e.target.value; if (skip(y)) y = y < (H.skip[0] + H.skip[1]) / 2 ? H.skip[0] - 1 : H.skip[1] + 1; web.year = y; tell(); }; const f = y => `<i style="left:${(y - H.from) / (END() - H.from) * 100}%">${y > H.to ? 'Today' : y}</i>`; b.querySelector('.tk').innerHTML = [1850, 1900, 1950, 2000].map(f).join('') + `<i style="left:100%">Today</i>`; }
  G.flyTo(-18, 34, G.homeAlt() * 1.16, 1300); syncWeb(); tell(); setTimeout(() => web.time && play(), 1200);
}
export function endTime() { if (!web.time) return; pause(); web.time = false; hotOff(); G.removeLines('webhist'); const b = $('#tbar'); if (b) b.hidden = true; }
const icon = () => { const b = $('[data-tplay]'); if (b) b.innerHTML = playing ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>' : '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>'; };
function pause() { if (playing) cancelAnimationFrame(playing); playing = 0; icon(); }
function play() { if (web.year >= END()) web.year = H.from; lastT = 0; const step = t => { if (!web.time) return; if (lastT) { const y = web.year, dt = Math.min(80, t - lastT) / 1000; web.year += dt * (y < 1890 ? 4.5 : y > H.to ? 6 : 6.5); if (skip(web.year)) web.year = H.skip[1] + 1; if (Math.floor(web.year / 10) > Math.floor(y / 10) && y < H.to) say('tick'); if (y <= H.to && today()) say('web'); } lastT = t; if (web.year >= END()) { web.year = END(); tell(); return pause(); } tell(); playing = requestAnimationFrame(step); }; hotOff(); playing = requestAnimationFrame(step); icon(); }
export function playPause() { playing ? pause() : play(); }
const NOTE = [[1850, 'Steamships and the first telegraph cables are just starting'], [1869, 'The Suez Canal opens'], [1880, 'Railways and steam pull prices together'], [1900, 'The first age of globalization'], [1914, 'World War I cuts trade'], [1920, 'Trade recovers slowly'], [1930, 'The Great Depression and tariffs shrink trade'], [1946, 'Records from 1939 to 1945 are too thin to show'], [1951, 'Postwar rebuilding'], [1957, 'The European Economic Community begins'], [1966, 'Container ships spread around the world'], [1974, 'Oil prices jump'], [1979, 'China opens to trade'], [1990, 'The Cold War ends'], [1995, 'The World Trade Organization begins'], [2002, 'China has joined the World Trade Organization'], [2009, 'The financial crisis hits trade, then it bounces back']];
function tell() { // year, count and a line of history
  const y = Math.floor(web.year), t = today(); G.dirty = true; if (y === shownYear) return; shownYear = y; const b = $('#tbar'); if (!b) return; b.querySelector('b').textContent = t ? 'Today' : y; const n = t ? 0 : H.count[y - H.from];
  b.querySelector('span').innerHTML = t ? 'Every country\'s main partners, plus S&P 500 links' : `<em>${n.toLocaleString()}</em> ${n === 1 ? 'link' : 'links'} worth ${H.min}+ a year. ${NOTE.filter(x => x[0] <= y).at(-1)[1]}`; const r = b.querySelector('input'); r.value = Math.min(web.year, END()); r.style.setProperty('--f', (r.value - H.from) / (END() - H.from) * 100 + '%');
  for (const k of ['trade', 'co']) { const l = G.lines.get('web' + k); if (l) l.show = showing() && t && web[k]; } const h = G.lines.get('webhist'); if (h) h.show = showing() && !t;
}
function histHover(iso) {
  if (playing) return null; if (today()) { web.time = false; const h = webHover(iso); web.time = true; return h; } const y = Math.floor(web.year); if (iso !== W.hot) { hotOff(); if (iso) { const L = H.lines.filter(x => (x.r[0] === iso || x.r[1] === iso) && inSpan(x.r, y)); W.hot = iso; W.hn = L.map(x => x.r[0] === iso ? x.r[1] : x.r[0]); if (L.length) G.addLines('wh1', L.map(x => x.s), { raw: 1, color: [.4, .72, 1, 1], width: 2.2, flow: 1, phase: 1, z: 8 }); } G.dirty = true; }
  if (!iso) return null; const p = W.hn.slice(0, 5).map(i => DB.by[i]?.n).filter(Boolean); return `<b>${esc(DB.by[iso].n)}, ${y}</b><div>Big trade links <em>${W.hn.length}</em></div>${p.length ? `<small>With ${esc(p.join(', '))}${W.hn.length > 5 ? ' and more' : ''}</small>` : ''}`;
}
