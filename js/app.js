import { Globe, arc, path, xyz, wrap } from './globe.js';
import { $, esc, load, DB, boot, decode, allLines, innerLines, outline, hit, fmt, val, series, pts, at, REGIME, RT, big } from './data.js';
import { PAL, line, showTip, hideTip } from './charts.js';
import { openCompare } from './compare.js';
import { openAbout } from './about.js';
import { openEvents } from './events.js';
import { web, syncWeb, webBox, toggleWeb, webKey, webHover, startTime, endTime, playPause } from './web.js';
import { say, whoosh, volume, setVolume, PACKS, packOn, setPack, HUMS, humOn, setHum, humVolume, setHumVolume } from './sound.js';
import { openStocks, openCompany, searchCompanies } from './stocks.js';

export const RAMP = {
  economy: ['#123a73', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#bddafb'], people: ['#3b2a78', '#4f3aa0', '#6a4fc6', '#8469de', '#a18cec', '#bfb0f5', '#d6cdf9'],
  politics: ['#5f1c1a', '#8a2825', '#b43833', '#da5450', '#ea7d78', '#f3a9a5', '#f8c8c5'], nature: ['#0d4227', '#12603a', '#1a804a', '#2f9f60', '#62ba84', '#97d3ac', '#bfe6cc'],
  resources: ['#59300a', '#7c450c', '#a55e0f', '#c87a1a', '#e29b42', '#efbf80', '#f6d6ab'], rain: ['#4a3f2a', '#4d5a52', '#3c6f7e', '#2f86ad', '#4aa3d4', '#86c4e8', '#b9e0f4'], div: ['#c93f40', '#e0817d', '#a58482', '#6f7a86', '#6fa3da', '#338ced', '#a8d0fb'],
};
const CAT = {
  rating: [['AAA to AA-', '#2e8bea'], ['A range', '#59b7b0'], ['BBB range', '#9bbf5a'], ['BB range', '#e0b040'], ['B range', '#e3803a'], ['CCC or default', '#cf4444']], regime: [['Closed autocracy', '#a63237'], ['Electoral autocracy', '#e08a52'], ['Electoral democracy', '#79b4e8'], ['Liberal democracy', '#2370cd']],
  govtype: [['Presidential republic', '#338ced'], ['Parliamentary republic', '#00a888'], ['Semi-presidential republic', '#6f7fe0'], ['Constitutional monarchy', '#d28e05'], ['Ruling monarchy', '#e76624'], ['One-party communist', '#d03f46'], ['One-party state', '#8d2f35'], ['Theocracy', '#e24d8b'], ['Transitional or military', '#8b7763'], ['Territory', '#5f6b78']],
  religion: [['Christianity', '#338ced'], ['Islam', '#0f9d58'], ['Hinduism', '#e76624'], ['Buddhism', '#d9a514'], ['Judaism', '#9887ef'], ['Folk or traditional', '#e24d8b'], ['No religion', '#7c8794']],
  language: [['English', '#338ced'], ['Spanish', '#e76624'], ['French', '#9887ef'], ['Arabic', '#0f9d58'], ['Portuguese', '#d28e05'], ['Russian', '#d03f46'], ['Chinese', '#e24d8b'], ['Other', '#5f6b78']],
};
const catKey = (id, v) => id === 'rating' ? (v <= 3 ? 0 : v <= 6 ? 1 : v <= 9 ? 2 : v <= 12 ? 3 : v <= 15 ? 4 : 5) : id === 'regime' ? v : Math.max(-1, CAT[id].findIndex(c => c[0] === v)) < 0 ? CAT[id].length - 1 : CAT[id].findIndex(c => c[0] === v);
const CATS = [['economy', 'Economy'], ['people', 'People'], ['politics', 'Politics'], ['nature', 'Nature'], ['resources', 'Resources'], ['view', 'View']];
const OV = [ // things drawn on top of the globe
  { id: 'borders', cat: 'view', name: 'Country borders', desc: 'Glowing outlines around every country.', view: 1 }, { id: 'states', cat: 'view', name: 'States and provinces', desc: 'Appear as you zoom in.', view: 1 }, { id: 'labels', cat: 'view', name: 'Country and city names', desc: 'Appear as you zoom in.', view: 1 },
  { id: 'daynight', cat: 'view', name: 'Real day and night', desc: 'Sunlight and shadow match the real sun right now.', view: 1 }, { id: 'disputed', cat: 'view', name: 'Disputed borders', desc: 'Dashed lines where countries disagree on the border.', view: 1 }, { id: 'autospin', cat: 'view', name: 'Slow spin when idle', desc: 'The globe turns on its own until you touch it.', view: 1 },
  { id: 'terrain', cat: 'nature', name: 'Terrain', desc: 'Mountains, plains and lowlands, shaded by height.', surf: 1 }, { id: 'greenery', cat: 'nature', name: 'Greenery', desc: 'How green the land looks from space, worked out from NASA satellite color.', surf: 1 }, { id: 'climate', cat: 'nature', name: 'Climate zones', desc: 'Köppen climate types, from rainforest to ice cap.', surf: 1 },
  { id: 'rivers', cat: 'nature', name: 'Rivers', desc: 'Major rivers.' }, { id: 'oceans', cat: 'nature', name: 'Oceans and seas', desc: 'Names of the world\'s waters.' }, { id: 'plates', cat: 'nature', name: 'Tectonic plates', desc: 'Where Earth\'s plates meet. Most big earthquakes happen along these lines.' },
  { id: 'conflicts', cat: 'politics', name: 'Active conflicts', desc: 'Every armed conflict with 100 or more deaths this year. Bigger circle, more people killed.' },
  { id: 'lanes', cat: 'resources', name: 'Shipping lanes', desc: 'Main routes cargo ships take.' }, { id: 'chokepoints', cat: 'resources', name: 'Oil chokepoints', desc: 'Narrow passages that oil tankers have to use, with the latest millions of barrels a day.' }, { id: 'ports', cat: 'resources', name: 'Ports', desc: 'Major seaports.' }, { id: 'airports', cat: 'resources', name: 'Major airports', desc: 'About 1,200 large airports.' },
  { id: 'plants', cat: 'resources', name: 'Power plants', desc: 'Plants of 200 megawatts and up, colored by fuel. Data runs to about 2021.' }, { id: 'cables', cat: 'resources', name: 'Internet cables', desc: '24 major undersea cables. Routes are simplified.' },
];
const FUELC = ['#8b939c', '#e76624', '#c2443f', '#e24d8b', '#338ced', '#35c2ae', '#f2c230', '#9887ef'];
const EDGE = ['#ffd75e', '#ff7ab8', '#8dffb8', '#ffffff', '#ff9d5c'];
export const S = { act: [], view: { borders: 1, states: 1, labels: 1, daynight: 1, disputed: 0, autospin: 1 }, sel: null, st: null, mode: null, keep: {}, cmp: ['USA', 'CHN', 'DEU', 'IND'], hits: [] };
export let G; let states = null, cities = null, stLoading = false, hover = null, X = {};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), rgba = (h, a = 1) => [...rgb(h).map(v => v / 255), a];
const accent = () => S.term ? [1, .62, .18] : [.55, .79, 1];
const nm = iso => DB.by[iso]?.n || iso;

// ------------------------------------------------ active maps
export const meta = id => DB.indBy[id] || OV.find(o => o.id === id) || DB.groups.find(g => g.id === id);
const kind = id => DB.indBy[id] ? 'data' : DB.groups.some(g => g.id === id) ? 'group' : OV.find(o => o.id === id)?.surf ? 'surf' : 'over';
export async function toggle(id, on) {
  const o = OV.find(o => o.id === id); if (o?.view) { S.view[id] = on ?? !S.view[id] ? 1 : 0; applyView(); drawTray(); return; }
  const i = S.act.findIndex(a => a.id === id), want = on ?? i < 0; if (want === (i >= 0)) { if (want && kind(id) === 'data') front(id); return; }
  if (!want) S.act.splice(i, 1); else { if (kind(id) === 'surf') S.act = S.act.filter(a => kind(a.id) !== 'surf'); S.act.push({ id, year: null }); }
  $('#hint').style.opacity = 0; drawTray(); drawLegend(); await refresh();
}
function front(id) { const a = S.act.find(x => x.id === id); S.act = [a, ...S.act.filter(x => x !== a)]; drawLegend(); refresh(); drawTray(); }
const dataActs = () => S.act.filter(a => kind(a.id) === 'data');
async function refresh() {
  const su = S.act.find(a => kind(a.id) === 'surf')?.id; if (su !== S.surf) { S.surf = su; if (su) { await G.loadTex('surf', `tex/${su}.jpg`).catch(() => { }); if (S.surf === su) G.surfMix = 1; } else G.surfMix = 0; }
  await Promise.all(dataActs().filter(a => a.year).map(async a => a.s = await series(a.id)));
  for (const id of ['rivers', 'plates', 'lanes', 'cables', 'plants', 'airports', 'ports', 'conflicts', 'chokepoints', 'oceans']) if (S.act.some(a => a.id === id) && !X[id]) X[id] = await load(`data/x/${id}.json`);
  const has = id => S.act.some(a => a.id === id);
  const L = (id, f) => { if (has(id)) { if (!G.lines.has(id)) f(); } else G.removeLines(id); };
  L('rivers', () => G.addLines('rivers', X.rivers.flatMap(r => r.slice(2)), { r: 1.0004, color: [.30, .62, 1, .9], width: 1.2 }));
  L('plates', () => G.addLines('plates', X.plates.flatMap(r => r.slice(1)), { r: 1.0005, color: [1, .48, .26, .9], width: 1.7 }));
  L('lanes', () => G.addLines('lanes', X.lanes.filter(r => r[0] !== 'Minor').flatMap(r => r.slice(1)), { r: 1.0004, color: [.55, .92, .88, .55], width: 1.1 }));
  L('cables', () => G.addLines('cables', X.cables.map(c => path(c.slice(2))), { raw: 1, color: [.75, .62, 1, .95], width: 1.6, flow: 2 }));
  const P = (id, f) => { if (has(id)) { if (!G.points.has(id)) G.addPoints(id, f()); } else G.removePoints(id); };
  P('plants', () => X.plants.d.slice().sort((a, b) => b[4] - a[4]).map(p => [p[1], p[2], rgba(FUELC[p[3]], .82), 3 + Math.sqrt(p[4] / 1000) * 2.6]));
  P('airports', () => X.airports.map(p => [p[1], p[2], [1, .93, .7, .95], 4.2])); P('ports', () => X.ports.map(p => [p[1], p[2], [.35, .85, .82, .95], 4.4]));
  G.pulse = has('conflicts') || S.mode === 'events'; applyFill();
}
function applyView() {
  const v = S.view; G.borders = v.borders; const b = G.lines.get('world'); if (b) b.show = !!v.borders; for (const k of ['states', 'states2']) { const s = G.lines.get(k); if (s) s.show = !!v.states; } G.dayNight = v.daynight;
  if (v.disputed && !G.lines.has('disputed')) load('data/x/disputed.json').then(d => { G.addLines('disputed', d.flatMap(r => r.slice(1)), { r: 1.0006, color: [1, .82, .4, 1], width: 2, dash: 1, z: 3 }); G.lines.get('disputed').show = !!S.view.disputed; }); else if (G.lines.has('disputed')) G.lines.get('disputed').show = !!v.disputed; if (v.autospin && !S.sel) G.spin = true; if (!v.autospin) G.spin = false; G.dirty = true;
}
// value of a map for a country, at the chosen year
const mv = (a, iso) => a.year && a.s ? at(a.s[iso], a.year) : val(a.id, iso);
export function bins(a) {
  const m = DB.indBy[a.id]; if (CAT[a.id]) return null; const v = DB.countries.map(c => val(a.id, c.id)).filter(x => x != null).sort((p, q) => p - q); // the latest year sets the scale for every year, so colors can be compared as time moves
  if (!v.length) return { cut: [], ramp: RAMP.economy, v };
  if (m.scale === 'd') { const ab = v.map(Math.abs).sort((p, q) => p - q), q = f => ab[Math.floor(f * (ab.length - 1))], s = nice(q(.88)), t = nice(q(.55)), u = nice(q(.18)) || s / 10; return { cut: [-s, -t, -u, u, t, s], ramp: RAMP.div, v }; }
  const nz = v.filter(x => x > 0), src = nz.length >= 12 && v[0] >= 0 ? nz : v; const cut = [1, 2, 3, 4, 5, 6].map(k => nice(src[Math.floor(k / 7 * (src.length - 1))])); return { cut: [...new Set(cut)], ramp: a.id === 'rain' ? RAMP.rain : RAMP[m.cat], v };
}
function nice(x) { if (!x) return 0; const p = 10 ** (Math.floor(Math.log10(Math.abs(x))) - 1); return Math.round(x / p) * p; }
export function colorOf(a, v, b) { if (CAT[a.id]) return CAT[a.id][catKey(a.id, v)][1]; let i = b.cut.findIndex(c => v < c); if (i < 0) i = b.cut.length; const n = b.ramp.length; return b.ramp[b.cut.length >= n - 1 ? i : Math.round(i / b.cut.length * (n - 1))]; }
// colors for alliances that are on: each keeps its own unless it looks too much like one already showing
const SPARE = ['#338ced', '#f2c230', '#ff7ab8', '#35c2ae', '#e76624', '#9887ef', '#8dd35f', '#ffffff'];
function groupColors() { const out = {}, used = new Set(), data = dataActs().length; for (const a of S.act) if (kind(a.id) === 'group') { const want = data ? null : meta(a.id).color, far = x => [...used].every(u => Math.hypot(...rgb(u).map((v, i) => v - rgb(x)[i])) > (data ? 60 : 125)), c = want && far(want) ? want : (data ? [...EDGE, ...SPARE] : SPARE).find(far) || SPARE.find(x => !used.has(x)) || SPARE[0]; used.add(c); out[a.id] = c; } return out; }
const groupColor = id => groupColors()[id];
// outlines over a data map: a country in several groups gets one line inside the other, a color for each
let edgeKey = '';
function drawEdges(of) {
  const key = JSON.stringify(of); if (key === edgeKey) return; edgeKey = key; for (const id of [...G.lines.keys()]) if (id.startsWith('g:')) G.removeLines(id);
  const L = new Map(); for (const i in of) if (DB.shapes[i]) of[i].forEach((c, n) => { const k = `${of[i].length - 1 - n}|${c}`; if (!L.has(k)) L.set(k, []); L.get(k).push(...outline(DB.shapes[i])); });
  for (const [k, segs] of L) { const [n, c] = k.split('|'); G.addLines('g:' + k, segs, { r: 1.0007, color: rgba(c), width: g => (1.2 + 1.85 * n) * Math.min(1, .62 + .3 / g.alt), z: 4 - n * .01 }); }
}
export function applyFill() {
  G.lut.fill(0); const set = (iso, c, al) => { const k = DB.by[iso]?.k; if (k) G.lut.set([...rgb(c), al], k * 4); }; let on = 0, edges = {};
  if (S.mode === 'stocks') { for (const [iso, c] of S.stock || []) set(iso, c, 200); on = S.stock ? 1 : 0; }
  else if (S.mode === 'events') on = 0;
  else {
    const gs = S.act.filter(a => kind(a.id) === 'group'), f = dataActs()[0], of = {}; for (const g of gs) for (const i of meta(g.id).m) (of[i] ||= []).push(groupColor(g.id));
    if (f) { f.b = bins(f); on = 1; edges = of; for (const c of DB.countries) { if (c.id === 'ATA') continue; const v = mv(f, c.id); set(c.id, v == null ? '#1d232b' : colorOf(f, v, f.b), v == null ? 215 : S.surf ? 150 : 243); } }
    else if (gs.length) { on = .3; for (const i in of) of[i].slice(0, 8).forEach((c, n) => G.lut.set([...rgb(c), 185], (n * 256 + DB.by[i].k) * 4)); }
  }
  drawEdges(edges);
  G.fillOn = on; G.setLut(); syncWeb();
}

// ------------------------------------------------ dock, tray, legend
let cat = null;
function drawDock() {
  const n = c => c === 'view' ? 0 : S.act.filter(a => { const m = meta(a.id); return (m.cat || 'politics') === c; }).length;
  $('#dock').innerHTML = CATS.map(([k, t]) => `<button data-c="${k}" class="${cat === k ? 'on' : ''}" aria-expanded="${cat === k}">${t}${n(k) ? `<b>${n(k)}</b>` : ''}</button>`).join('') + '<button class="hide" data-hide="1">Hide</button>';
}
function drawTray() {
  drawDock(); const t = $('#tray'), top = t.scrollTop; t.hidden = !cat; if (!cat) return; const on = id => S.act.some(a => a.id === id) || S.view[id];
  const chip = m => `<div class="chip ${on(m.id) ? 'on' : ''}"><button data-t="${m.id}" aria-pressed="${!!on(m.id)}">${esc(m.name)}</button><button class="i" data-i="${m.id}" aria-label="What is ${esc(m.name)}?">i</button></div>`;
  const sec = (h, a) => a.length ? `${h ? `<h3>${h}</h3>` : ''}<div class="chips">${a.map(chip).join('')}</div>` : '';
  t.innerHTML = cat === 'view' ? sec('', OV.filter(o => o.cat === cat)) : sec(cat === 'nature' ? 'Land and water' : 'Places and routes', OV.filter(o => o.cat === cat)) + (cat === 'politics' ? sec('Alliances and groups', DB.groups) : '') + sec('Color countries by', DB.ind.filter(i => i.cat === cat)); t.scrollTop = top;
}
export const ICON = on => `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="${on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5l11 7-11 7z'}"/></svg>`;
function showYear(a) { // move the slider and recolor without rebuilding the card
  const m = meta(a.id), el = document.querySelector(`#legend [data-y="${a.id}"]`), y = a.year || m.y1; if (el) { el.value = y; el.style.setProperty('--f', (y - el.min) / (el.max - el.min) * 100 + '%'); el.nextElementSibling.textContent = a.year || 'Latest'; const s = el.closest('.leg').querySelector('.sel'); if (s && S.sel) s.textContent = `${nm(S.sel)}: ${fmt(mv(a, S.sel), m.unit)}`; } applyFill(); G.dirty = true;
}
function stopYears() { if (!S.play) return; clearTimeout(S.play.t); const id = S.play.id; S.play = null; const b = document.querySelector(`#legend [data-yp="${id}"]`); if (b) b.innerHTML = ICON(false); }
async function playYears(id) {
  if (S.play?.id === id) return stopYears(); stopYears(); const a = S.act.find(x => x.id === id), m = meta(id); if (!a) return; const P = S.play = { id, t: 0 }; const b = document.querySelector(`#legend [data-yp="${id}"]`); if (b) b.innerHTML = ICON(true);
  try { a.s = await series(id); } catch { return stopYears(); } if (S.play !== P) return; const lo = Math.max(m.y0, m.y1 - 45), ms = Math.max(170, Math.min(520, 9000 / (m.y1 - lo))); if (!a.year) a.year = lo; showYear(a);
  const step = () => { if (S.play !== P) return; if (S.mode || !S.act.includes(a)) return stopYears(); const y = a.year + 1; a.year = y >= m.y1 ? null : y; showYear(a); if (!(y % 10)) say('tick'); if (!a.year) return stopYears(); P.t = setTimeout(step, ms); }; P.t = setTimeout(step, ms * 1.6);
}
function drawLegend() {
  const el = $('#legend'), ds = dataActs(); if (S.mode) { el.innerHTML = ''; return; }
  const gc = groupColors(); el.innerHTML = [...ds, ...S.act.filter(a => kind(a.id) !== 'data')].map(a => {
    const m = meta(a.id), k = kind(a.id), hd = `<div class="hd">${k === 'group' ? `<i style="background:${gc[a.id]}"></i>` : ''}<span>${esc(m.name)}</span><button class="x" data-rm="${a.id}" aria-label="Remove ${esc(m.name)}">×</button></div>`; let b = '';
    if (k === 'data') {
      const first = ds[0] === a, j = ds.indexOf(a);
      if (first && CAT[a.id]) { const used = new Set(DB.countries.map(c => mv(a, c.id)).filter(v => v != null).map(v => catKey(a.id, v))); b = `<div class="keys one">${CAT[a.id].map((c, i) => used.has(i) ? `<span><i style="background:${c[1]}"></i>${c[0]}</span>` : '').join('')}</div>`; }
      else if (first) { const q = a.b = bins(a), n = q.cut.length + 1; b = `<div class="ramp">${Array.from({ length: n }, (_, i) => `<i style="background:${q.ramp[n >= 7 ? i : Math.round(i / (n - 1) * 6)]}" title="${i ? fmt(q.cut[i - 1], m.unit, 1) : 'Lowest'} to ${i < n - 1 ? fmt(q.cut[i], m.unit, 1) : 'highest'}"></i>`).join('')}</div><div class="ends"><span>${fmt(q.v[0], m.unit, 1)}</span><span>${m.scale === 'd' ? '0' : fmt(q.cut[Math.floor(q.cut.length / 2)], m.unit, 1)}</span><span>${fmt(q.v.at(-1), m.unit, 1)}</span></div>`; }
      else b = CAT[a.id] ? `` : `<div class="keys one"><span><i style="border-radius:50%;background:${PAL[j]}"></i>Bigger is higher</span></div>`;
      if (S.sel) { const v = mv(a, S.sel); b += `<p class="sel">${esc(nm(S.sel))}: ${fmt(v, m.unit)}</p>`; }
      if (!first) b += `<button class="sw" data-fr="${a.id}">Color by this</button>`;
      if (m.y1 - m.y0 > 4) { const lo = Math.max(m.y0, m.y1 - 45); b += `<div class="yr"><button data-yp="${a.id}" aria-label="Play ${esc(m.name)} through the years">${ICON(S.play?.id === a.id)}</button><input type="range" style="--f:${((a.year || m.y1) - lo) / (m.y1 - lo) * 100}%" data-y="${a.id}" min="${lo}" max="${m.y1}" value="${a.year || m.y1}" aria-label="Year for ${esc(m.name)}"><span>${a.year || 'Latest'}</span></div>`; }
    } else if (k === 'group') { const sh = (id) => { let t = 0, s = 0; for (const c of DB.countries) { const v = val(id, c.id) || 0; t += v; if (m.m.includes(c.id)) s += v; } return Math.round(s / t * 100); }; b = `<p>${m.m.length} members, ${sh('gdp')}% of world GDP</p>`; }
    else if (a.id === 'plants') b = `<div class="keys">${['Coal', 'Gas', 'Oil', 'Nuclear', 'Hydro', 'Wind', 'Solar', 'Other'].map((f, i) => `<span><i style="border-radius:50%;background:${FUELC[i]}"></i>${f}</span>`).join('')}</div>`;
    else if (a.id === 'climate') b = `<div class="keys">${[['Tropical', '#388ad6'], ['Desert', '#d64830'], ['Semi-dry', '#ecaa46'], ['Mild', '#6eba54'], ['Dry summer', '#dcd642'], ['Cold winter', '#34a0b0'], ['Tundra', '#a6b0b8'], ['Ice', '#e2e8ee']].map(c => `<span><i style="background:${c[1]}"></i>${c[0]}</span>`).join('')}</div>`;
    else if (a.id === 'terrain') b = '<div class="ramp"><i style="background:#3a6842"></i><i style="background:#74864e"></i><i style="background:#aa9860"></i><i style="background:#a4784e"></i><i style="background:#8a624e"></i><i style="background:#fafafa"></i></div><div class="ends"><span>Low</span><span>High</span></div>';
    else if (a.id === 'greenery') b = '<div class="ramp"><i style="background:#968468"></i><i style="background:#807c48"></i><i style="background:#6c983e"></i><i style="background:#389636"></i><i style="background:#187a30"></i></div><div class="ends"><span>Bare</span><span>Dense</span></div>';
    else b = a.id === 'conflicts' ? '<p>Bigger is deadlier</p>' : a.id === 'chokepoints' ? '<p>Million barrels a day</p>' : '';
    return `<div class="leg">${hd}${b}</div>`;
  }).join('');
}

// ------------------------------------------------ labels and markers
const box = []; const free = (x, y, w, h) => { for (const b of box) if (x < b[2] && x + w > b[0] && y < b[3] && y + h > b[1]) return false; box.push([x, y, x + w, y + h]); return true; };
function text(c, t, x, y, o = {}) { c.font = o.font || '500 13px Barlow'; const w = o.w || c.measureText(t).width, h = o.h || 15; const ax = o.left ? x : x - w / 2; if (ax < -40 || ax > G.w || y < 62 || y > G.h) return false; if (!o.force && !free(ax - 3, y - h / 2 - 1, w + 6, h + 2)) return false; if (o.force) box.push([ax - 3, y - h / 2, ax + w + 3, y + h / 2]); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = o.halo || 'rgba(3,7,12,.78)'; c.lineJoin = 'round'; c.strokeText(t, ax, y); c.fillStyle = o.color || '#dfe7ee'; c.fillText(t, ax, y); return w; }
const dotc = (c, x, y, r, f, s) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.stroke(); } };
function paint(c, g) {
  box.length = 0; S.hits = []; const ppd = g.ppd, has = id => S.act.some(a => a.id === id), P = (lon, lat) => { const q = xyz(lon, lat); return g.seen(q) ? g.project(q) : null; };
  if (S.mode) { S.pins?.(c, g, P, text, dotc); }
  else {
    const ds = dataActs().slice(1).filter(a => !CAT[a.id]); ds.forEach((a, j) => { const mx = a.mx ||= Math.max(...Object.values(DB.latest[a.id]).map(v => Math.abs(v[0]))), col = PAL[(j + 1) % 8], k = Math.min(1.5, .8 + ppd / 60); for (const t of DB.countries) { const v = mv(a, t.id); if (!v) continue; const p = P(...t.lab); if (!p) continue; const r = Math.max(1.5, Math.sqrt(Math.abs(v) / mx) * 24 * k), x = p[0] + (j - (ds.length - 1) / 2) * 16 * k; c.globalAlpha = .72; c.lineWidth = 1.5; dotc(c, x, p[1], r, v > 0 ? col : null, v > 0 ? 'rgba(5,8,12,.8)' : col); c.globalAlpha = 1; S.hits.push({ x, y: p[1], r, h: `<b>${esc(t.n)}</b><div>${esc(meta(a.id).name)} <em>${fmt(v, meta(a.id).unit)}</em></div>`, go: () => openCountry(t.id) }); } });
    if (has('conflicts') && X.conflicts) for (const w of X.conflicts.war) { const p = P(w[1], w[2]); if (!p) continue; const r = 4 + Math.sqrt(w[3] / 53367) * 24 * Math.min(1.5, .75 + ppd / 40), ph = (g.time * .5 + w[1] * .01) % 1; c.lineWidth = 1.5; c.globalAlpha = (1 - ph) * .8; dotc(c, p[0], p[1], r + ph * 13, null, '#ff6a5c'); c.globalAlpha = .5; dotc(c, p[0], p[1], r, '#e23b30'); c.globalAlpha = 1; dotc(c, p[0], p[1], 2.6, '#ffd9d4'); if (ppd > 13) text(c, w[0], p[0], p[1] + r + 11, { font: '600 13px Barlow', color: '#ffd9d4' }); S.hits.push({ x: p[0], y: p[1], r: r + 4, h: `<b>${esc(w[0])}</b><div>Killed in ${X.conflicts.year || 2026} <em>${w[3].toLocaleString()}</em></div><small>${esc(w[5])}. ${w[4] ? `Fighting dates back to ${w[4]}.` : ''} Counts through ${X.conflicts.asof}, via Wikipedia.</small>` }); }
    if (has('chokepoints') && X.chokepoints) for (const w of X.chokepoints) { const p = P(w[1], w[2]); if (!p) continue; c.lineWidth = 3; const q = w[4] || w[3], r = 5 + Math.sqrt(q) * 2.6; c.globalAlpha = .3; dotc(c, p[0], p[1], r, '#ffab3d'); c.globalAlpha = 1; c.lineWidth = 2; dotc(c, p[0], p[1], r, null, '#ffab3d'); if (ppd > 9) text(c, `${w[0]}, ${q}M`, p[0], p[1] + r + 11, { font: '600 13px Barlow', color: '#ffdca8' }); S.hits.push({ x: p[0], y: p[1], r: r + 4, h: `<b>${esc(w[0])}</b><div>Early 2025 <em>${w[3]}M barrels a day</em></div>${w[4] ? `<div>Spring 2026 <em>${w[4]}M barrels a day</em></div>` : ''}<small>US Energy Information Administration</small>` }); }
    if (has('cables') && ppd > 12) for (const w of X.cables || []) { const m = w[2 + Math.floor((w.length - 2) / 2)], p = P(...m); if (p) text(c, w[0], p[0], p[1] - 9, { font: '500 12px Barlow', color: '#d9ccff' }); }
  }
  if (has('oceans') && X.oceans) for (const o of X.oceans) { if (o[3] > (ppd < 11 ? 0 : ppd < 20 ? 1 : ppd < 45 ? 3 : 9)) continue; const p = P(o[1], o[2]); if (p) text(c, o[0], p[0], p[1], { font: `italic ${o[3] ? 15 : 19}px Newsreader`, color: '#a9d2f5', h: 20, halo: 'rgba(4,14,30,.5)' }); }
  if (S.sel && !S.mode) { const t = DB.by[S.sel], p = P(...t.lab); if (p && !S.st) text(c, t.n, p[0], p[1], { font: '600 16px Barlow', color: '#fff', force: 1 }); }
  if (!S.view.labels) return;
  const inb = p => p && p[0] > -60 && p[0] < g.w + 60 && p[1] > -10 && p[1] < g.h + 10;
  if (ppd > 26 && cities) { const lim = Math.min(10, Math.log2(ppd / 26) * 2.6); let n = 0; for (const t of cities) { if (t[6] > lim + (t[5] === 2 ? 4 : 0)) { if (t[6] > lim + 4) break; continue; } const p = P(t[1], t[2]); if (!inb(p)) continue; const big = t[4] > 3e6 || t[5] === 2; const f = `${big ? 600 : 500} ${big ? 14 : 13}px Barlow`; if (text(c, t[0], p[0] + 8, p[1], { left: 1, font: f, color: t[5] === 2 ? '#fff' : '#cfdae4' })) { c.lineWidth = 1.5; dotc(c, p[0], p[1], t[5] === 2 ? 3.4 : 2.4, '#fff', 'rgba(0,0,0,.7)'); S.hits.push({ x: p[0] + 4, y: p[1], r: 9, city: t, quiet: 1 }); if (++n > 90) break; } } }
  if (ppd > 34 && states && S.view.states && g.alt < 1.3) for (const s of states.feats) { const q = s.p, e = Math.sqrt(q.a) / 111 * ppd; if (e < 46 || !q.n) continue; const p = P(q.lo, q.la); if (!inb(p)) continue; c.font = '500 13px Barlow'; if (c.measureText(q.n).width < e * 1.25) text(c, q.n, p[0], p[1], { font: '500 13px "Barlow Semi Condensed"', color: s === S.st ? '#fff' : 'rgba(178,203,226,.9)' }); }
  if (ppd > 10.5) for (const t of DB.countries) { if (t.id === S.sel) continue; const e = t.ext * ppd; if (e < 34 || (t.lr > 4 && e < 70)) continue; const p = P(...t.lab); if (!inb(p)) continue; const z = Math.max(12.5, Math.min(17, 11 + e / 90)); c.font = `600 ${z}px Barlow`; if (c.measureText(t.n).width < e * 1.15) text(c, t.n, p[0], p[1], { font: c.font, color: '#eef4f9' }); }
}
async function onMove() {
  if (G.alt < 1.5 && !cities) { cities = []; cities = (await load('data/x/cities.json')).sort((a, b) => a[6] - b[6] || b[4] - a[4]); G.dirty = true; }
  if (G.alt < 1.15 && !stLoading) { stLoading = true; states = decode(await load('geo/states.json'), 's'); const ar = {}; for (const f of states.feats) { const o = ar[f.p.iso] ||= [0, 0]; o[0] += f.p.a || 0; o[1]++; } const tiny = i => ar[i][1] > 25 && ar[i][0] / ar[i][1] < 1300; // countries cut into very small pieces wait until you are close
    const col = (far, span) => g => { const a = Math.max(0, Math.min(1, (far - g.alt) / span)); return g.fillOn >= 1 && !S.mode ? [.02, .05, .1, .45 * a] : [...accent(), .42 * a]; }; G.addLines('states', innerLines(states, i => !tiny(i)), { r: 1.0003, width: .9, z: 1, color: col(1.2, .5) }); G.addLines('states2', innerLines(states, tiny), { r: 1.0003, width: .8, z: 1, color: col(.13, .05) }); G.lines.get('states2').show = !!S.view.states; G.lines.get('states').show = !!S.view.states; }
}

// ------------------------------------------------ picking
function pick(x, y) { const ll = G.unproject(x, y); if (!ll) return null; let f = hit(DB.topo.feats, ...ll); if (!f) { let bd = 13; for (const t of DB.countries) { if (t.ext > 3) continue; const q = xyz(...t.lab); if (!G.seen(q)) continue; const p = G.project(q), d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; f = DB.shapes[t.id]; } } } return { ll, f }; }
const hot = (x, y, q) => { let b = null, bd = 1e9; for (const h of S.hits) { if (!!h.quiet !== !!q) continue; const d = Math.hypot(h.x - x, h.y - y); if (d < h.r + 3 && d < bd) { bd = d; b = h; } } return b; };
function near(x, y) { // closest plant, airport or port
  let b = null, bd = 9; const scan = (a, f) => { for (const p of a) { const q = xyz(p[1], p[2]); if (q[0] * G.D[0] + q[1] * G.D[1] + q[2] * G.D[2] < 1 / G.dist) continue; const s = G.project(q), d = Math.hypot(s[0] - x, s[1] - y); if (d < bd) { bd = d; b = f(p); } } };
  if (S.mode) { if (S.tips) scan(S.tips, p => p[0]); return b; } if (G.points.has('plants')) scan(X.plants.d, p => `<b>${esc(p[0])}</b><div>${X.plants.fuel[p[3]]} <em>${p[4].toLocaleString()} MW</em></div><small>${esc(nm(p[5]))}</small>`); if (G.points.has('airports')) scan(X.airports, p => `<b>${esc(p[0])}</b><small>${esc([p[3], p[4], nm(p[5])].filter(Boolean).join(', '))}</small>`); if (G.points.has('ports')) scan(X.ports, p => `<b>Port of ${esc(p[0])}</b>`); return b;
}
let ht = 0;
function onHover(x, y, e) {
  if (e.pointerType === 'touch') return; const t = performance.now(); if (t - ht < 32) return; ht = t; const h = hot(x, y), n = h ? h.h : near(x, y); const p = pick(x, y), k = p?.f ? DB.by[p.f.p.iso]?.k || 0 : 0, wt = webHover(k ? p.f.p.iso : 0); if (n || wt) showTip(n || wt, e.clientX, e.clientY); else hideTip();
   G.ov.style.cursor = h || k ? 'pointer' : ''; if (k !== G.hover) { G.hover = k; G.dirty = true; }
}
function onClick(x, y, e) {
  $('#hint').style.opacity = 0; if (cat) { cat = null; drawTray(); } const h = hot(x, y); if (h) { if (h.go) h.go(); else showTip(h.h, e.clientX, e.clientY); return; } const n = near(x, y); if (n) { showTip(n, e.clientX, e.clientY); return; } hideTip(); if (S.mode) return;
  const ci = hot(x, y, 1); if (ci?.city) return openCity(ci.city); const p = pick(x, y); if (!p?.f) return closePanel(); const iso = p.f.p.iso;
  if (states?.feats && G.alt < 1.1 && S.view.states && (iso === S.sel || G.alt < .45)) { const s = hit(states.feats, ...p.ll); if (s) return openState(s); } openCountry(iso);
}

// ------------------------------------------------ side panel
export function panel(html) { $('#hint').style.opacity = 0; const p = $('#panel'); p.innerHTML = html; hideTip(); if (!document.body.classList.contains('open')) say('open'); document.body.classList.add('open'); syncWeb(); offset(); p.querySelector('.pb')?.scrollTo(0, 0); }
function offset() { const o = document.body.classList.contains('open'), m = innerWidth <= 760; G.setOffset(o && !m ? -200 : 0, o && m ? innerHeight * .25 : 0); }
export function closePanel(keep) { if (document.body.classList.contains('open')) say('close'); document.body.classList.remove('open'); if (S.mode) { S.mode = S.pins = S.stock = S.tips = S.co = null; $('#panel').onclick = null; clearTimeout(S.timer); for (const k of [...G.lines.keys()]) if (k.startsWith('co')) G.removeLines(k); for (const k of [...G.points.keys()]) if (k.startsWith('co')) G.removePoints(k); if (location.hash) history.replaceState(null, '', location.pathname + location.search); G.pulse = S.act.some(a => a.id === 'conflicts'); applyFill(); } S.sel = S.st = null; G.sel = 0; G.removeLines('sel'); G.removeLines('trx'); G.removeLines('trm'); offset(); syncWeb(); drawLegend(); mark(); G.lastTouch = performance.now(); }
const mark = () => document.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === S.mode));
const head = (t, s) => `<div class="ph"><h2>${esc(t)}</h2><button class="close" data-close aria-label="Close">×</button><p>${s}</p></div>`;
export { head, mark };
function outlineSel(f) { G.addLines('sel', outline(f), { r: 1.0008, color: S.term ? [1, .8, .45, 1] : [1, 1, 1, 1], width: 1.15, z: 5 }); }
export function openCountry(iso, tab = 'rank', fly = true) {
  const c = DB.by[iso]; if (!c) return; if (S.mode) closePanel(); S.sel = iso; S.st = null; S.tab = tab; G.sel = c.k; if (DB.shapes[iso]) outlineSel(DB.shapes[iso]); G.removeLines('trx'); G.removeLines('trm');
  if (fly) { const e = Math.max(c.ext, 1.2), v = innerWidth <= 760 ? .4 : .62; G.flyTo(c.lab[0], Math.max(-70, Math.min(74, c.lab[1])), Math.max(.13, Math.min(2.3, 3.732 * Math.PI / 180 * e / (2 * v)))); }
  drawCountry(); drawLegend();
}
function drawCountry() {
  const c = DB.by[S.sel], t = S.tab; const tabs = [['rank', 'Data'], ['trade', 'Trade'], ['near', 'Neighbors'], ['info', 'Profile']];
  panel(head(c.n, esc([c.sub || c.region, c.cap && 'Capital: ' + c.cap].filter(Boolean).join('. '))) + `<div class="acts"><button class="btn go" data-cmp="${c.id}">Compare</button></div><div class="tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${t === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="pb"></div>`);
  const b = $('#panel .pb'); ({ rank: tabRank, trade: tabTrade, near: tabNear, info: tabInfo })[t](b, c);
}
const HEAD = ['gdp', 'gdppc', 'growth', 'inflation', 'policyrate', 'debt', 'unemployment', 'pop', 'lifeexp', 'milspend'];
const rowH = (id, iso) => { const m = DB.indBy[id], l = DB.latest[id]?.[iso]; if (!l) return ''; const R = DB.ranks[id], r = R?.r[iso]; return `<div><button class="row" data-ex="${id}"><span class="nm">${esc(m.name)}</span><span class="v">${esc(fmt(l[0], m.unit, 1))}</span><span class="rk">${r ? `<b>#${r}</b> of ${R.n}` : ''}</span>${r ? `<span class="bar"><i style="width:${Math.max(1.5, 100 - (r - 1) / Math.max(1, R.n - 1) * 100)}%"></i></span>` : ''}</button></div>`; };
function tabRank(b, c) {
  const h = HEAD.map(i => rowH(i, c.id)).join(''); b.innerHTML = (h ? `${h}` : '<p>No data published.</p>') + CATS.slice(0, 5).map(([k, n]) => { const r = DB.ind.filter(i => i.cat === k && !HEAD.includes(i.id) && i.unit !== 'cat').map(i => rowH(i.id, c.id)).join(''); return r ? `<details><summary>${n}</summary>${r}</details>` : ''; }).join('');
}
async function expand(btn) {
  const w = btn.parentNode, o = w.querySelector('.more'); if (o) return o.remove(); document.querySelectorAll('#panel .more').forEach(x => x.remove()); const id = btn.dataset.ex, m = DB.indBy[id], l = DB.latest[id][S.sel];
  const d = document.createElement('div'); d.className = 'more'; const src = S.sel === 'TWN' && ['gdp', 'gdppc', 'gdpppp', 'growth', 'inflation', 'unemployment', 'exports', 'imports', 'pop', 'density', 'lifeexp', 'milgdp'].includes(id) ? 'CIA World Factbook' : m.src; d.innerHTML = `<p class="mut">${esc(m.desc)} ${id === 'temp' ? '' : `Latest: ${l[1]}.`} Source: ${esc(src)}.</p><div class="ch"></div><div class="acts"><button class="btn" data-map="${id}">Color the globe by this</button></div>`; w.append(d);
  const s = pts((await series(id))[S.sel]); const el = d.querySelector('.ch'); if (s.length > 1 && m.unit !== 'rating') line(el, [{ name: nm(S.sel), color: S.term ? '#e2962f' : PAL[0], pts: s }], { unit: m.unit, name: `${nm(S.sel)}, ${m.name}`, area: s.every(p => p[1] >= 0) }); else el.remove();
}
function tabTrade(b, c) {
  const L = (k, col) => (c[k] || []).map(([i, p]) => `<button class="pt" data-c="${i}" style="--c:${col}"><span>${esc(nm(i))}</span><i style="width:${p / Math.max(...c[k].map(x => x[1])) * 100}%"></i><b>${p}%</b></button>`).join('');
  const x = val('exports', c.id), m = val('imports', c.id); b.innerHTML = c.xp || c.mp ? `<h3>Sells to${x ? `<em>${fmt(x, 'usd')} a year</em>` : ''}</h3>${L('xp', PAL[0]) || '<p class="mut">No data</p>'}${c.xg ? `<p class="mut" style="margin-top:8px">${esc(cap(c.xg))}</p>` : ''}<h3>Buys from${m ? `<em>${fmt(m, 'usd')} a year</em>` : ''}</h3>${L('mp', PAL[1]) || '<p class="mut">No data</p>'}${c.mg ? `<p class="mut" style="margin-top:8px">${esc(cap(c.mg))}</p>` : ''}<div class="srcs">CIA World Factbook${c.ty ? `, ${c.ty}` : ''}. Totals: World Bank</div>` : '<p>No data published.</p>';
  const A = c.capll || c.lab, to = i => DB.by[i].capll || DB.by[i].lab; if (c.xp) G.addLines('trx', c.xp.map(p => arc(A, to(p[0]), .13)), { raw: 1, color: rgba(PAL[0]), width: 2.2, flow: 1.4, z: 6 }); if (c.mp) G.addLines('trm', c.mp.map(p => arc(to(p[0]), A, .22)), { raw: 1, color: rgba(PAL[1]), width: 2.2, flow: 1.4, z: 6 });
  if (c.xp || c.mp) { const v = xyz(...A).map(x => x * 1.6), all = [...(c.xp || []), ...(c.mp || [])]; for (const p of all) xyz(...to(p[0])).forEach((x, i) => v[i] += x * 4 / all.length); const L = Math.hypot(...v); G.flyTo(Math.atan2(v[0], v[2]) * 57.2958, Math.max(-45, Math.min(50, Math.asin(v[1] / L) * 57.2958)), G.homeAlt(), 1300); }
}
function tabNear(b, c) {
  const n = c.bord.filter(i => DB.by[i]); b.innerHTML = n.length ? `<table><thead><tr><th>Country</th><th>People</th><th>GDP per person</th></tr></thead><tbody>${[c.id, ...n].map(i => `<tr><td>${i === c.id ? `<b>${esc(nm(i))}</b>` : `<button data-c="${i}" style="color:#a9c9ea">${esc(nm(i))}</button>`}</td><td>${val('pop', i) ? fmt(val('pop', i), 'int') : ''}</td><td>${val('gdppc', i) ? fmt(val('gdppc', i), 'usd') : ''}</td></tr>`).join('')}</tbody></table><div class="acts" style="padding:14px 0"><button class="btn" data-cmpall="${[c.id, ...n].slice(0, 8).join()}">Compare all</button></div>` : '<p>No land borders.</p>';
}
const cap = t => t && t[0].toUpperCase() + t.slice(1);
function tabInfo(b, c) {
  const g = DB.groups.filter(g => g.m.includes(c.id)).map(g => g.name).join(', '), cat = id => { const v = val(id, c.id); return v == null ? null : fmt(v, DB.indBy[id].unit); };
  const r = [['Government', c.govtext && c.govtext[0].toUpperCase() + c.govtext.slice(1)], ['Regime type', cat('regime')], ['Credit rating', cat('rating') && cat('rating') + ' from S&P'], ['Currency', c.cur], ['Main language', c.language], ['Largest religion', c.religion && c.religion + (c.relp ? `, ${c.relp}%` : '')], ['Area', c.area && Math.round(c.area).toLocaleString() + ' km²'], ['Member of', g], ['Industries', cap(c.ind)], ['Resources', cap(c.res)]].filter(x => x[1]);
  b.innerHTML = `<dl>${r.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><div class="srcs">CIA World Factbook, V-Dem, S&P via Wikipedia</div>`;
}
function openState(f) {
  const s = f.p, c = DB.by[s.iso]; S.sel = s.iso; S.st = f; G.sel = 0; outlineSel(f); const e = Math.max(1, Math.sqrt(s.a) / 111 * 1.5); G.flyTo(s.lo, s.la, Math.max(.075, Math.min(1, .0326 * e * 1.55)));
  const np = states.feats.filter(x => x.p.iso === s.iso && x.p.p).sort((a, b) => b.p.p - a.p.p), rk = np.findIndex(x => x === f) + 1, tot = val('pop', s.iso);
  const r = [['Population', s.p && s.p.toLocaleString() + (rk && np.length > 4 && np.length >= states.feats.filter(x => x.p.iso === s.iso).length * .85 ? ` (#${rk} in ${c.n})` : '')], ['Share of country', s.p && tot > s.p && fmt(s.p / tot * 100, 'pct') + ' of the population'], ['GDP', s.g && '$' + big(s.g * 1e6, 2) + ' in 2025'], ['GDP per person', s.g && s.p && '$' + Math.round(s.g * 1e6 / s.p).toLocaleString()], ['Area', s.a.toLocaleString() + ' km²'], ['Density', s.p && Math.round(s.p / s.a).toLocaleString() + ' people per km²'], ['Capital', s.k], ['Biggest cities', s.c && s.c.map(x => x[0]).join(', ')], ['Power plants', s.pw && `${s.pw[0].toLocaleString()} plants, ${s.pw[1].toLocaleString()} MW`], ['Major airports', s.ap]].filter(x => x[1]);
  panel(head(s.n, `${esc(s.t || 'Region')} in ${esc(c.n)}`) + `<div class="acts"><button class="btn go" data-c="${s.iso}">${esc(c.n)}</button></div><div class="pb"><dl>${r.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><div class="srcs">Census and Wikidata estimates, Natural Earth, WRI power plants (to 2021)${s.g ? ', US Bureau of Economic Analysis via Wikipedia' : ''}</div></div>`); drawLegend();
}
function openCity(t) {
  const c = DB.by[t[3]], st = states?.feats[t[7]]?.p; S.sel = t[3]; S.st = null; G.sel = 0; G.removeLines('sel'); G.flyTo(t[1], t[2], Math.min(G.alt, .28));
  const P = xyz(t[1], t[2]), sun = P[0] * G.sun[0] + P[1] * G.sun[1] + P[2] * G.sun[2], solar = new Date(Date.now() + t[1] * 240000); const d = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 6371;
  load('data/x/airports.json').then(A => { let b = null, bd = 1e9; for (const a of A) { const k = d(P, xyz(a[1], a[2])); if (k < bd) { bd = k; b = a; } } const r = [['Metro population', t[4] ? 'About ' + fmt(t[4], 'int') : null], ['Status', ['', 'State or regional capital', 'National capital'][t[5]]], ['State or region', st?.n], ['Right now', sun > .1 ? 'Daytime' : sun > -.1 ? 'Around sunrise or sunset' : 'Night'], ['Sun time', solar.toISOString().slice(11, 16) + ' by the sun, not the clock'], ['Nearest big airport', b && `${b[0]}${b[3] ? ` (${b[3]})` : ''}, ${Math.round(bd)} km`], ['Coordinates', `${Math.abs(t[2]).toFixed(2)}°${t[2] < 0 ? 'S' : 'N'}, ${Math.abs(t[1]).toFixed(2)}°${t[1] < 0 ? 'W' : 'E'}`]].filter(x => x[1]);
    panel(head(t[0], `City in ${esc(c?.n || '')}`) + `<div class="acts"><button class="btn go" data-c="${t[3]}">${esc(c?.n || '')}</button></div><div class="pb"><dl>${r.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><div class="srcs">Natural Earth (rounded metro estimates), OurAirports</div></div>`); }); drawLegend();
}

// ------------------------------------------------ search
let hl = [], hs = 0;
async function find(q) {
  q = q.trim().toLowerCase(); const el = $('#hits'); if (!q) { el.hidden = true; return; } if (!cities?.length) { cities = (await load('data/x/cities.json')).sort((a, b) => a[6] - b[6] || b[4] - a[4]); }
  const sc = n => { n = n.toLowerCase(); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(' ' + q) ? 2 : n.includes(q) ? 3 : 9; }, A = [];
  for (const c of DB.countries) { const s = c.id.toLowerCase() === q || ({ us: 'USA', uk: 'GBR', uae: 'ARE', america: 'USA', britain: 'GBR' })[q] === c.id ? 0 : sc(c.n); if (s < 9) A.push([s, c.n, 'Country', () => openCountry(c.id), 0]); }
  for (const m of [...DB.ind, ...OV.filter(o => !o.view), ...DB.groups]) { const s = sc(m.name); if (s < 9) A.push([s + .3, m.name, 'Map', () => { if (S.mode) closePanel(); toggle(m.id, true); }, 0]); }
  for (const c of await searchCompanies(q)) A.push([c[0] + .2, c[1], c[2], () => openCompany(c[2]), 0]);
  let n = 0; for (const t of cities) { const s = sc(t[0]); if (s < 3) { A.push([s + .5, t[0], nm(t[3]), () => openCity(t), n]); if (++n > 40) break; } }
  hl = A.sort((a, b) => a[0] - b[0] || a[4] - b[4]).slice(0, 8); hs = 0; el.hidden = false; el.innerHTML = hl.length ? hl.map((h, i) => `<button data-h="${i}" class="${i ? '' : 'on'}"><span>${esc(h[1])}</span><small>${esc(h[2])}</small></button>`).join('') : '<button disabled>No results</button>';
}
const finding = on => { if (on === document.body.classList.contains('finding')) return; document.body.classList.toggle('finding', on); $('#sb').setAttribute('aria-expanded', on); if (on) $('#q').focus(); else { $('#q').value = ''; $('#q').blur(); $('#hits').hidden = true; } }; // phones: the search icon opens the box over the tabs
const goHit = i => { const h = hl[i]; if (!h) return; $('#hits').hidden = true; $('#q').value = ''; $('#q').blur(); finding(false); h[3](); };

// ------------------------------------------------ wiring
export function go(k) { if (k === 'compare') return openCompare(S.sel); if (k === S.mode && !(k === 'stocks' && S.co)) return closePanel(); closePanel(); cat = null; drawTray(); if (k !== 'about') S.mode = k; ({ events: openEvents, stocks: openStocks, about: openAbout })[k](); applyFill(); drawLegend(); mark(); }
const sndState = () => volume() || humVolume() ? 'On' : 'Off';
function soundBox() { // one row in Settings that opens to two volume bars, each with its choices
  const part = (id, n, v, list, on, d) => `<div class="sp ${v ? '' : 'dim'}"><div class="vol"><label for="${id}">${n}</label><input id="${id}" type="range" min="0" max="100" step="5" value="${v}" style="--f:${v}%" aria-label="${n} volume"><span>${v ? v + '%' : 'Off'}</span></div><div class="seg four" role="group" aria-label="${n} sound">${list.map(p => `<button data-${d}="${p[0]}" class="${on === p[0] ? 'on' : ''}" aria-pressed="${on === p[0]}">${p[1]}</button>`).join('')}</div></div>`;
  return `<button class="fold" data-snd aria-expanded="${!!S.snd}"><span>Sound</span><small>${sndState()}</small><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>${S.snd ? `<div class="snds">${part('vol', 'Buttons', volume(), PACKS, packOn(), 'pack')}${part('hvol', 'Hum', humVolume(), HUMS, humOn(), 'hum')}</div>` : ''}`;
}
function settings(open) {
  const el = $('#set'); el.hidden = !open; $('#gear').setAttribute('aria-expanded', open); $('#gear').classList.toggle('on', open); if (!open) return; const tg = (id, n) => `<button class="sw2 ${S.view[id] ? 'on' : ''}" data-vw="${id}" role="switch" aria-checked="${!!S.view[id]}"><span>${n}</span><i></i></button>`;
  el.innerHTML = `${webBox()}<h3>Globe look</h3><div class="seg"><button data-look="r" class="${S.term ? '' : 'on'}">Realistic</button><button data-look="t" class="${S.term ? 'on' : ''}">Terminal</button></div>${soundBox()}${tg('daynight', 'Real day and night')}${tg('autospin', 'Slow spin when idle')}<button class="ab" data-go="about">About</button>`;
}
function wire() {
  document.addEventListener('click', e => {
    const t = e.target.closest('button,[data-close]'); if (!e.target.closest('#find,#sb')) { $('#hits').hidden = true; finding(false); } if (!e.target.closest('#set,#gear')) settings(false); if (!t) return; const d = t.dataset; if (!('web' in d) && !d.wk && !d.pack && !d.hum && !('close' in d)) say(d.t || d.vw || d.lay || 'stores' in d ? (t.closest('.on') ? 'off' : 'on') : 'tick');
    if (d.go) { settings(false); go(d.go); } else if ('close' in d) closePanel(); else if (d.hide) { cat = null; drawTray(); $('#dock').hidden = true; $('#show').hidden = false; $('#legend').hidden = true; $('#hint').hidden = true; } else if (t.id === 'show') { $('#dock').hidden = false; $('#show').hidden = true; $('#legend').hidden = false; }
    else if (t.id === 'sb') finding(true); else if (t.id === 'fx') finding(false); else if (t.id === 'gear') { S.snd = false; settings($('#set').hidden); } else if (d.look) { look(d.look === 't'); settings(true); } else if (d.vw) { toggle(d.vw); settings(true); } else if ('snd' in d) { S.snd = !S.snd; settings(true); } else if (d.pack) { setPack(d.pack); settings(true); } else if (d.hum) { setHum(d.hum); settings(true); } else if ('web' in d || (d.wk && !web.on)) { if (d.wk) { web.trade = d.wk === 'trade'; web.co = !web.trade; } else if (!web.on && !web.trade && !web.co) web.trade = web.co = true; if (!web.on) { closePanel(); $('#sheet').hidden = true; cat = null; drawTray(); } toggleWeb().then(() => $('#set').hidden || settings(true)); settings(!web.on || innerWidth > 760); } else if ('time' in d) { closePanel(); $('#sheet').hidden = true; cat = null; drawTray(); settings(false); startTime(); } else if ('tplay' in d) playPause(); else if ('tend' in d) { endTime(); syncWeb(); } else if (d.wk) { webKey(d.wk); if (!web.trade && !web.co) toggleWeb(); settings(true); } else if (d.co) openCompany(d.co); else if (d.h) goHit(+d.h); else if (d.t) toggle(d.t); else if (d.i) { const r = t.getBoundingClientRect(), m = meta(d.i); showTip(`<b>${esc(m.name)}</b>${esc(m.desc)}${m.src ? `<br><small>Source: ${esc(m.src)}</small>` : ''}`, r.right, r.top + 10); setTimeout(() => document.addEventListener('pointerdown', hideTip, { once: true }), 50); }
    else if (d.yp) playYears(d.yp); else if (d.rm) toggle(d.rm, false); else if (d.fr) front(d.fr); else if (d.tab) { S.tab = d.tab; G.removeLines('trx'); G.removeLines('trm'); drawCountry(); } else if (d.ex) expand(t); else if (d.map) toggle(d.map, true).then(() => front(d.map)); else if (d.cmp) { openCompare(d.cmp); } else if (d.cmpall) { S.cmp = d.cmpall.split(','); openCompare(); } 
    else if (t.parentNode.id === 'dock' && d.c) { cat = cat === d.c ? null : d.c; $('#hint').style.opacity = 0; drawTray(); if (cat) $('#tray').scrollTop = 0; } else if (d.c && DB.by[d.c] && t.closest('#panel')) openCountry(d.c);
  });
  $('#legend').addEventListener('input', async e => { const id = e.target.dataset.y; if (!id) return; stopYears(); const a = S.act.find(x => x.id === id), m = meta(id); a.year = +e.target.value === m.y1 ? null : +e.target.value; if (a.year) a.s = await series(id); showYear(a); });
  $('#set').addEventListener('input', e => { const h = e.target.id === 'hvol'; if (!h && e.target.id !== 'vol') return; const v = +e.target.value; e.target.style.setProperty('--f', v + '%'); e.target.nextElementSibling.textContent = v ? v + '%' : 'Off'; e.target.closest('.sp').classList.toggle('dim', !v); (h ? setHumVolume : setVolume)(v); $('.fold small').textContent = sndState(); });
  $('#set').addEventListener('change', e => { if (e.target.id === 'vol') setVolume(+e.target.value, true); });
  $('#legend').addEventListener('change', e => e.target.dataset.y && drawLegend());
  let fp = null; $('#q').addEventListener('input', e => { fp = find(e.target.value); }); $('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = e.target; Promise.resolve(fp).then(() => find(b.value)).then(() => goHit(hs)); } else if (e.key === 'Escape') { $('#hits').hidden = true; e.target.blur(); finding(false); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hs = (hs + (e.key === 'ArrowDown' ? 1 : -1) + hl.length) % (hl.length || 1); document.querySelectorAll('#hits button').forEach((b, i) => b.classList.toggle('on', i === hs)); } });
  addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); finding(true); $('#q').focus(); } if (e.key === 'Escape' && !/INPUT/.test(document.activeElement.tagName)) { if (!$('#sheet').hidden) $('#sheet').hidden = true; else if (cat) { cat = null; drawTray(); } else closePanel(); } });
  addEventListener('resize', offset);
  setInterval(() => { G.setSun(); if (S.view.autospin && !G.spin && !S.sel && !S.mode && !cat && $('#sheet').hidden && G.alt > 1.8 && performance.now() - G.lastTouch > 45000) G.spin = true; }, 15000);
  const hash = () => { const h = location.hash.slice(1); if (['events', 'stocks', 'compare', 'about'].includes(h)) go(h); else if (h.startsWith('stock-')) openCompany(h.slice(6).toUpperCase()); else if (DB.by[h.toUpperCase()]) openCountry(h.toUpperCase()); }; addEventListener('hashchange', hash); if (location.hash) hash();
}
function look(term) { S.term = term; document.body.classList.toggle('terminal', term); G.theme = term ? 1 : 0; try { localStorage.setItem('atlas-look', term ? 't' : 'r'); } catch { } if (S.sel) { const f = S.st || DB.shapes[S.sel]; if (f && G.lines.has('sel')) outlineSel(f); } G.dirty = true; }

async function start() {
  const pr = p => document.querySelector('#boot i').style.setProperty('--p', p + '%');
  try { G = new Globe($('#gl'), $('#ov')); } catch (e) { $('#bt').textContent = e.message === 'webgl2' ? 'This browser has 3D graphics (WebGL 2) turned off. Try an up to date Chrome, Edge, Safari or Firefox.' : 'The globe could not start. Reload the page.'; console.error(e); return; }
  G.lon = -(new Date().getTimezoneOffset() / 4) + 14; G.lat = 24; G.alt = G.homeAlt(); if (S.view.autospin === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) { G.spin = false; S.view.autospin = 0; }
  try {
    const first = [boot(), G.loadTex('day', 'tex/day2k.jpg'), G.loadTex('night', 'tex/night4k.jpg', { gray: 1 }), G.loadIds('tex/ids.bin'), G.loadTex('glow', 'tex/glow.jpg', { gray: 1 })]; let n = 0; first.forEach(p => p.then(() => pr(++n / first.length * 100))); await Promise.all(first);
  } catch (e) { console.error(e); $('#bt').textContent = 'The map data did not load. Check your connection and reload.'; return; }
  G.addLines('world', allLines(DB.topo), { r: 1.0002, width: g => g.fillOn >= 1 || g.surfMix ? .9 : Math.min(1.25, .55 + .7 / (g.alt + .35)), z: 2, color: g => (g.fillOn >= 1 || g.surfMix) && !S.mode ? (g.theme ? [0, 0, 0, .85] : [.015, .04, .085, .8]) : [...accent(), g.theme ? .85 : Math.min(.9, .34 + .5 / (g.alt + .5))] });
  const fly = G.flyTo.bind(G); G.flyTo = (a, b, c, ms = 1300) => { if (Math.hypot(wrap(a - G.lon), b - G.lat) > 9 || Math.abs(Math.log((c || G.alt) / G.alt)) > .6) whoosh(ms); fly(a, b, c, ms); }; G.painters.push(paint); G.on = { hover: onHover, click: onClick, move: onMove, leave: () => { hideTip(); webHover(0); if (G.hover) { G.hover = 0; G.dirty = true; } } };
  try { if (localStorage.getItem('atlas-look') === 't') look(true); } catch { } drawTray(); applyView(); wire(); document.body.classList.add('ready'); Promise.all(['500 13px Barlow', '600 13px Barlow', '500 13px "Barlow Semi Condensed"', 'italic 16px Newsreader'].map(f => document.fonts.load(f))).then(() => G.dirty = true, () => { });
  const big = innerWidth > 760 || devicePixelRatio > 2; await G.loadTex('day', big ? 'tex/day8k.jpg' : 'tex/day4k.jpg').then(ok => ok === false && G.loadTex('day', 'tex/day4k.jpg')).catch(() => { }); if (big) G.loadTex('night', 'tex/night8k.jpg', { gray: 1 }).catch(() => { });
}
window.atlas = { S, get G() { return G; }, toggle, openCountry, go, DB }; start();
