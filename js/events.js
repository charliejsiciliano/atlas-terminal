// Live world events: conflicts, economy, disasters and politics, pinned to the globe.
import { $, esc, load, DB } from './data.js';
import { xyz } from './globe.js';
import { PAL, line, columns } from './charts.js';
import { S, G, panel, head, applyFill } from './app.js';
import { say } from './sound.js';
import { live, tv, quakes, nature, world, ago } from './live.js';
export const KIND = { conflict: ['Conflicts', '#ef5a4d'], economy: ['Economy', '#3f9bf5'], disaster: ['Disasters', '#e8a01c'], politics: ['Politics', '#a894f5'] };
const E = { list: [], cat: 'all', days: 3, at: 0, err: [] };
async function fetchAll() {
  const old = new Set(E.list.map(e => e.title));
  const r = await Promise.allSettled([world(E.days, DB.countries), quakes(), nature()]); E.err = r.map((x, i) => x.status === 'rejected' ? ['Wikipedia', 'USGS', 'NASA'][i] : null).filter(Boolean); E.list = r.flatMap(x => x.value || []).sort((a, b) => b.t - a.t || (b.size - a.size)); E.at = Date.now(); if (old.size && E.list.some(e => !old.has(e.title) && e.src !== 'NASA EONET' && E.keep === E.days)) say('news'); E.keep = E.days;
}
const news = e => !!e.day, pick = () => E.cat === 'all' ? E.list.filter(e => news(e) || (e.kind === 'Earthquake' ? e.size >= 8.4 : e.kind !== 'Wildfire')).sort((a, b) => news(b) - news(a) || b.t - a.t) : E.list.filter(e => e.cat === E.cat).sort((a, b) => news(b) - news(a) || b.t - a.t); // news first, and only big quakes in All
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
  const b = $('#panel .pb'); const st = `<button class="story" data-ec="story"><b>In depth: Strait of Hormuz crisis</b><span>Oil flows, prices and a timeline</span></button>`;
  if (E.cat === 'story') return story.open(b);
  let h = ''; if (E.cat === 'all') h += st;
  if (E.at) h += L.length ? L.slice(0, 140).map(e => `<div class="ev ${S.evt === e ? 'on' : ''}" data-ev="${E.list.indexOf(e)}" style="--c:${KIND[e.cat][1]}"><i></i><button data-ev="${E.list.indexOf(e)}">${esc(e.title)}</button><small>${esc([e.kind, e.day ? new Date(e.t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : ago(e.t)].filter(Boolean).join(', '))}${e.url ? `. <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.src)}</a>` : ''}</small></div>`).join('') : E.err.length ? '' : '<p class="none">Nothing in this group in the last few days.</p>';
  else h += live ? '<p class="none">Getting the latest events.</p>' : '<p class="none">This preview cannot reach outside feeds. Open the published site to see live events.</p>';
  if (E.err.length) h += `<p class="mut">Could not reach ${E.err.join(', ').replace(/, ([^,]+)$/, ' and $1')} just now. It will try again in 5 minutes.</p>`;
  if (E.cat === 'economy') h += '<h3>Market news</h3><div id="mk"></div>';
  h += `${E.at ? `<div class="acts" style="padding:14px 0 0"><button class="btn" data-em>${E.days < 7 ? 'Show the last 7 days' : 'Show just the latest'}</button></div>` : ''}<div class="srcs">News from Wikipedia's Current Events portal (CC BY-SA), with its cited sources. Earthquakes: USGS. Storms, fires and volcanoes: NASA EONET.${E.cat === 'economy' ? ' Market news: TradingView.' : ''}</div>`; b.innerHTML = h; b.scrollTop = top;
  if (E.cat === 'economy') tv($('#mk'), 'timeline', { feedMode: 'market', market: 'stock', displayMode: 'compact' }, 420);
}
async function tick(first) { if (S.mode !== 'events') return; if (live) { await fetchAll(); if (S.mode !== 'events') return; if (E.cat !== 'story' && (first || !document.querySelector('#panel:hover'))) draw(); G.dirty = true; clearTimeout(S.timer); S.timer = setTimeout(tick, 3e5); } }
export function openEvents() {
  S.pins = pins; G.pulse = true; S.evt = null; if (E.cat === 'story') E.cat = 'all'; draw(); if (G.alt < 2) G.flyTo(G.lon, Math.max(-20, Math.min(30, G.lat)), G.homeAlt()); if (Date.now() - E.at > 2e5) tick(true); else { clearTimeout(S.timer); S.timer = setTimeout(tick, 3e5); }
  $('#panel').onclick = e => { if (S.mode !== 'events' || e.target.closest('a')) return; const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.ec) { E.cat = d.ec; S.evt = null; draw(); $('#panel .pb').scrollTop = 0; G.dirty = true; } else if (d.ev) show([E.list[d.ev]]); else if ('em' in d) { E.days = E.days < 7 ? 7 : 3; b.textContent = 'Loading'; tick(true); } };
}
const day = s => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const story = { // one event explained in full
  pins(c, g, P, text, dot) { const d = story.d; if (!d) return; const cp = P(56.35, 26.6); if (cp) text(c, 'Strait of Hormuz', cp[0], cp[1] - 22, { font: 'italic 18px Newsreader', color: '#a9d2f5', h: 20 }); for (const w of d.pins) { const p = P(w[1], w[2]); if (!p) continue; const ph = (g.time * .5 + w[1]) % 1; c.lineWidth = 1.5; c.globalAlpha = 1 - ph; dot(c, p[0], p[1], 6 + ph * 14, null, '#ff6a5c'); c.globalAlpha = 1; dot(c, p[0], p[1], 6, '#e23b30', '#fff'); if (g.ppd > 90) text(c, w[0], p[0] + 11, p[1], { left: 1, font: '600 13px Barlow', color: '#ffd9d4' }); S.hits.push({ x: p[0], y: p[1], r: 10, h: `<b>${esc(w[0])}</b><small>Position is approximate</small>` }); } },
  async open(b) {
    const d = story.d = await load('data/demo/hormuz.json'); G.flyTo(56.2, 26, .24, 1800); $('#panel h2').textContent = d.title; $('#panel .ph p').textContent = `Written ${d.asof}`;
    b.innerHTML = `<div class="acts" style="padding:0 0 12px"><button class="btn" data-ec="all">Back to all events</button></div><p>${esc(d.lead)}</p><div class="big3">${d.why.map(w => `<div><b>${esc(w[0])}</b><span>${esc(w[1])}</span></div>`).join('')}</div><h3>Oil price swung $12 in December</h3><div id="e1"></div><p class="mut">Brent crude, dollars per barrel at each day's close.</p><h3>Oil moving through the strait collapsed</h3><div id="e2"></div><p class="mut">Million barrels a day, by quarter.</p><h3>How it unfolded in 2026</h3><ul class="tl">${d.line.map(l => `<li><b>${esc(l[0])}</b><span>${esc(l[1])}</span></li>`).join('')}</ul><div class="srcs">Sources: ${d.src.map(s => `<a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a>`).join('')}</div>`;
    const t = d.brent.map(x => Date.parse(x[0])); line($('#e1'), [{ name: 'Brent crude', color: PAL[1], pts: d.brent.map((x, i) => [t[i], x[1]]) }], { yfmt: v => '$' + v.toFixed(v % 1 ? 2 : 0), xfmt: day, name: 'Brent crude, December 2026' }); columns($('#e2'), d.flow.x, d.flow.y, { yfmt: v => v.toFixed(1), color: '#4d6580', hot: 5, hotColor: PAL[1] });
  },
};
