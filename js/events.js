// Live world events: conflicts, economy, disasters and politics, pinned to the globe.
import { $, esc, DB } from './data.js';
import { PAL, line } from './charts.js';
import { S, G, panel, head, applyFill } from './app.js';
import { say } from './sound.js';
import { live, tv, quakes, nature, world, stories, storyOf, ago } from './live.js';
export const KIND = { conflict: ['Conflicts', '#ef5a4d'], economy: ['Economy', '#3f9bf5'], disaster: ['Disasters', '#e8a01c'], politics: ['Politics', '#a894f5'] };
const E = { list: [], cat: 'all', days: 3, at: 0, err: [], top: [], story: null };
async function fetchAll() {
  const old = new Set(E.list.map(e => e.title));
  const r = await Promise.allSettled([world(7, DB.countries), quakes(), nature()]); E.err = r.map((x, i) => x.status === 'rejected' ? ['Wikipedia', 'USGS', 'NASA'][i] : null).filter(Boolean); E.list = r.flatMap(x => x.value || []).sort((a, b) => b.t - a.t || (b.size - a.size)); E.at = Date.now(); if (old.size && E.list.some(e => !old.has(e.title) && e.src !== 'NASA EONET')) say('news'); E.top = stories(E.list);
}
const news = e => !!e.day, recent = e => !e.day || e.t > Date.now() - (E.days + .5) * 864e5, pick = () => E.cat === 'all' ? E.list.filter(e => recent(e) && (news(e) || (e.kind === 'Earthquake' ? e.size >= 8.4 : e.kind !== 'Wildfire'))).sort((a, b) => news(b) - news(a) || b.t - a.t) : E.list.filter(e => recent(e) && e.cat === E.cat).sort((a, b) => news(b) - news(a) || b.t - a.t); // news first, and only big quakes in All
function pins(c, g, P, text, dot) {
  S.hits = []; if (E.cat === 'story') return story.pins(c, g, P, text, dot); const box = {};
  for (const e of pick()) { if (e.lon == null) continue; const k = e.lon.toFixed(1) + ',' + e.lat.toFixed(1); (box[k] ||= []).push(e); }
  for (const k in box) { const a = box[k], e = a[0], p = P(e.lon, e.lat); if (!p) continue; const col = KIND[e.cat][1], r = Math.min(17, (e.size || 6) * .8 + Math.sqrt(a.length - 1) * 3.4), hot = S.evt === e; const ph = (g.time * .45 + Math.abs(e.lon) * .03) % 1; c.lineWidth = 1.5; if (Date.now() - e.t < 1.3e8) { c.globalAlpha = (1 - ph) * .75; dot(c, p[0], p[1], r + ph * 12, null, col); } c.globalAlpha = .55; dot(c, p[0], p[1], r, col); c.globalAlpha = 1; dot(c, p[0], p[1], 2.6, '#fff', hot ? '#fff' : null); if (a.length > 1 && r > 7) text(c, String(a.length), p[0], p[1], { font: '600 12px Barlow', force: 1 }); S.hits.push({ x: p[0], y: p[1], r: r + 3, h: a.slice(0, 3).map(x => `<b>${esc(x.title.length > 130 ? x.title.slice(0, 128) + '…' : x.title)}</b>`).join('<br>') + `<br><small>${a.length > 3 ? a.length - 3 + ' more here. ' : ''}${e.rough ? 'Placed by country.' : ''} Click to read.</small>`, go: () => show(a) }); }
}
function show(a) { S.evt = a[0]; const el = [...document.querySelectorAll('#panel div[data-ev]')].find(x => E.list[x.dataset.ev] === a[0]); if (el) { document.querySelectorAll('#panel .ev.on').forEach(x => x.classList.remove('on')); el.classList.add('on'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } fly(a[0]); }
function fly(e) { if (e.lon != null) G.flyTo(e.lon, Math.max(-70, Math.min(74, e.lat)), e.rough ? 1.1 : Math.min(G.alt, .75), 1200); }
function draw() {
  const n = c => E.list.filter(e => e.cat === c).length, L = pick(), tabs = [['all', 'All'], ...Object.entries(KIND).map(([k, v]) => [k, v[0]])]; const top = $('#panel .pb')?.scrollTop || 0;
  panel(head('Events', live ? (E.at ? `Live. Updated ${new Date(E.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Loading the latest') : 'Live feeds run on the published site') + `<div class="tabs">${tabs.map(([k, t]) => `<button data-ec="${k}" class="${E.cat === k ? 'on' : ''}">${t}</button>`).join('')}</div><div class="pb"></div>`);
  const b = $('#panel .pb'); const T = E.top[0], st = T ? `<button class="story" data-st="${esc(T.a)}"><b>${esc(T.n)}</b><span>${T.items.length} updates this week</span></button>` : '';
  if (E.cat === 'story') return story.open(b);
  let h = ''; if (E.cat === 'all') h += st;
  if (E.at) h += L.length ? L.slice(0, 140).map(e => `<div class="ev ${S.evt === e ? 'on' : ''}" data-ev="${E.list.indexOf(e)}" style="--c:${KIND[e.cat][1]}"><i></i><button data-ev="${E.list.indexOf(e)}">${esc(e.title)}</button><small>${esc([e.kind, e.day ? new Date(e.t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : ago(e.t)].filter(Boolean).join(', '))}${e.url ? `. <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.src)}</a>` : ''}</small></div>`).join('') : E.err.length ? '' : '<p class="none">Nothing recent</p>';
  else h += live ? '<p class="none">Loading</p>' : '<p class="none">This preview cannot reach outside feeds. Open the published site to see live events.</p>';
  if (E.err.length) h += `<p class="mut">${E.err.join(', ').replace(/, ([^,]+)$/, ' and $1')} did not load. Retrying in 5 minutes.</p>`;
  if (E.cat === 'economy') h += '<h3>Market news</h3><div id="mk"></div>';
  h += `${E.at ? `<div class="acts" style="padding:14px 0 0"><button class="btn" data-em>${E.days < 7 ? 'Last 7 days' : 'Latest only'}</button></div>` : ''}<div class="srcs">Wikipedia (CC BY-SA), USGS, NASA EONET${E.cat === 'economy' ? ', TradingView' : ''}</div>`; b.innerHTML = h; b.scrollTop = top;
  if (E.cat === 'economy') tv($('#mk'), 'timeline', { feedMode: 'market', market: 'stock', displayMode: 'compact' }, 420);
}
async function tick(first) { if (S.mode !== 'events') return; if (live) { await fetchAll(); if (S.mode !== 'events') return; if (E.cat !== 'story' && (first || !document.querySelector('#panel:hover'))) draw(); G.dirty = true; clearTimeout(S.timer); S.timer = setTimeout(tick, 3e5); } }
export function openEvents() {
  S.pins = pins; G.pulse = true; S.evt = null; if (E.cat === 'story') E.cat = 'all'; draw(); if (G.alt < 2) G.flyTo(G.lon, Math.max(-20, Math.min(30, G.lat)), G.homeAlt()); if (Date.now() - E.at > 2e5) tick(true); else { clearTimeout(S.timer); S.timer = setTimeout(tick, 3e5); }
  $('#panel').onclick = e => { if (S.mode !== 'events' || e.target.closest('a')) return; const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.ec) { E.cat = d.ec; S.evt = null; draw(); $('#panel .pb').scrollTop = 0; G.dirty = true; } else if (d.ev) show([E.list[d.ev]]); else if (d.st) { E.cat = 'story'; E.story = E.top.find(x => x.a === d.st); S.evt = null; draw(); } else if ('em' in d) { E.days = E.days < 7 ? 7 : 3; draw(); G.dirty = true; } };
}
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const story = { // the biggest story, put together from the live feed each time
  pins(c, g, P, text, dot) { const box = {}; for (const e of story.items || []) if (e.lon != null) (box[e.lon.toFixed(1) + ',' + e.lat.toFixed(1)] ||= []).push(e); for (const a of Object.values(box)) { const e = a[0], p = P(e.lon, e.lat); if (!p) continue; const col = KIND[e.cat][1], r = Math.min(18, 5 + Math.sqrt(a.length) * 2.6), ph = (g.time * .45 + Math.abs(e.lon) * .03) % 1; c.lineWidth = 1.5; c.globalAlpha = 1 - ph; dot(c, p[0], p[1], r + ph * 13, null, col); c.globalAlpha = .6; dot(c, p[0], p[1], r, col); c.globalAlpha = 1; dot(c, p[0], p[1], 2.6, '#fff'); S.hits.push({ x: p[0], y: p[1], r: r + 3, h: `<b>${esc(e.title.length > 150 ? e.title.slice(0, 148) + '…' : e.title)}</b><small>${day(e.t)}${a.length > 1 ? `, and ${a.length - 1} more here` : ''}${e.rough ? '. Placed by country' : ''}</small>` }); } },
  async open(b) {
    const T = E.story, back = '<div class="acts" style="padding:0 0 12px"><button class="btn" data-ec="all">All events</button></div>'; story.items = T.items; $('#panel h2').textContent = T.n; $('#panel .ph p').textContent = `${T.items.length} updates this week`; b.innerHTML = back + '<p class="none">Loading</p>';
    const at = T.items.filter(e => e.lon != null); if (at.length) { const m = [0, 1].map(k => at.map(e => [e.lon, e.lat][k]).sort((x, y) => x - y)[at.length >> 1]); G.flyTo(m[0], Math.max(-55, Math.min(60, m[1])), .8, 1500); }
    let d; try { d = await storyOf(T.a, DB.countries); } catch { d = null; } if (S.mode !== 'events' || E.cat !== 'story' || E.story !== T) return; if (!d) { b.innerHTML = back + '<p>Wikipedia did not load. Try again in a minute.</p>'; return; }
    if (d.items.length) story.items = d.items; G.dirty = true; const v = d.views, last = v.at(-1)?.[1], usual = v.map(x => x[1]).sort((x, y) => x - y)[v.length >> 1], by = {}; for (const e of d.items.slice(0, 40)) (by[e.t] ||= []).push(e);
    b.innerHTML = `${back}${d.text ? `<p>${esc(d.text)}</p>` : ''}<div class="big3">${last ? `<div><b>${last.toLocaleString()}</b><span>Wikipedia readers on ${day(v.at(-1)[0])}${usual ? `, ${last > usual * 1.15 ? `${(last / usual).toFixed(1)} times its usual day` : last < usual * .85 ? 'fewer than usual' : 'about a usual day'}` : ''}</span></div>` : ''}</div>${v.length > 6 ? '<h3>Readers per day</h3><div id="e1"></div>' : ''}<h3>Timeline</h3><ul class="tl">${Object.entries(by).sort((x, y) => y[0] - x[0]).map(([t, a]) => `<li><b>${day(+t)}</b><span>${a.map(e => `${esc(e.title)}${e.url ? ` <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.src)}</a>` : ''}`).join('<br><br>')}</span></li>`).join('')}</ul>${E.top.length > 1 ? `<h3>Other big stories</h3>${E.top.filter(x => x !== T).slice(0, 5).map(x => `<button class="site" data-st="${esc(x.a)}"><i style="background:${KIND[x.cat][1]}"></i><span>${esc(x.n)}</span><small>${x.items.length} ${x.items.length === 1 ? 'update' : 'updates'} this week</small></button>`).join('')}` : ''}<div class="srcs">${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">Full article</a>` : ''}<span>Wikipedia (CC BY-SA)</span></div>`;
    if ($('#e1')) line($('#e1'), [{ name: 'Readers', color: PAL[0], pts: v }], { yfmt: x => x >= 1000 ? (x / 1000).toFixed(x < 9950 && x % 1000 ? 1 : 0) + 'K' : String(Math.round(x)), xfmt: day, zero: true, name: `Wikipedia readers, ${T.n}` });
  },
};
