// Live pieces that load straight from public feeds in the visitor's browser. No keys.
import { esc } from './data.js';
export const live = !/claude|anthropic|frame\.localhost/.test(location.hostname); // previews block outside feeds
export function tv(el, kind, cfg, h) { // official TradingView embeds
  if (!live) { el.innerHTML = '<p class="none">Live prices show on the published site.</p>'; return; }
  el.innerHTML = '<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div></div>'; el.style.minHeight = h + 'px';
  const s = document.createElement('script'); s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${kind}.js`; s.async = true; s.textContent = JSON.stringify({ width: '100%', height: h, locale: 'en', colorTheme: 'dark', isTransparent: true, ...cfg }); s.onerror = () => { el.style.minHeight = ''; el.innerHTML = '<p class="none">The live price feed did not load. An ad blocker may be stopping it.</p>'; }; el.firstChild.append(s);
}
const j = async (u, ms = 12000) => { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(r.status); return r.json(); };

export async function quakes() {
  const d = await j('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson');
  return d.features.filter(f => f.properties.mag >= 5 || Date.now() - f.properties.time < 864e5).map(f => ({ cat: 'disaster', kind: 'Earthquake', t: f.properties.time, title: `Magnitude ${f.properties.mag.toFixed(1)} earthquake, ${f.properties.place || 'at sea'}`, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], size: Math.max(3, (f.properties.mag - 3.8) * 5), url: f.properties.url, src: 'USGS' }));
}
export async function nature() {
  const d = await j('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=14&limit=120', 20000); const K = { wildfires: 'Wildfire', severeStorms: 'Storm', volcanoes: 'Volcano', floods: 'Flood', landslides: 'Landslide', drought: 'Drought', dustHaze: 'Dust', snow: 'Snow', tempExtremes: 'Extreme heat or cold' };
  return d.events.filter(e => K[e.categories[0]?.id]).map(e => { const g = e.geometry.at(-1); let c = g.coordinates; while (Array.isArray(c[0])) c = c[0]; return { cat: 'disaster', kind: K[e.categories[0].id], t: Date.parse(g.date), title: e.title, lon: c[0], lat: c[1], size: 6, url: e.sources?.[0]?.url || e.link, src: 'NASA EONET' }; });
}
const CAT = [[/armed conflict|attack/i, 'conflict'], [/disaster|accident/i, 'disaster'], [/business|econom/i, 'economy'], [/politic|election|international relation/i, 'politics']];
const api = p => 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&' + p;
async function day(d, countries) {
  const page = `Portal:Current_events/${d.getUTCFullYear()}_${d.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })}_${d.getUTCDate()}`; const r = await j(api('action=parse&prop=text&page=' + encodeURIComponent(page))); if (!r.parse) return [];
  const doc = new DOMParser().parseFromString(r.parse.text, 'text/html'), out = []; let cat = null;
  const walk = (ul, topic) => { for (const li of ul.children) { if (li.tagName !== 'LI') continue; const sub = li.querySelector(':scope > ul'); if (sub) { const c = li.cloneNode(true); c.querySelectorAll('ul').forEach(x => x.remove()); walk(sub, c.textContent.trim() || topic); continue; }
    const ex = li.querySelector('a.external'), links = [...li.querySelectorAll('a[href^="/wiki/"]')].map(a => decodeURIComponent(a.getAttribute('href').slice(6)).split('#')[0].replace(/_/g, ' ')).filter(t => !t.includes(':')); const c = li.cloneNode(true); c.querySelectorAll('a.external,sup,style').forEach(x => x.remove()); const text = c.textContent.replace(/\s+/g, ' ').replace(/\(\s*\)/g, '').trim(); if (text.length < 25) continue;
    out.push({ cat: cat || 'other', kind: topic, t: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12), title: text, links, url: ex?.href || null, src: ex ? ex.textContent.replace(/[()]/g, '') : 'Wikipedia', size: 6, day: 1 }); } };
  for (const el of doc.querySelector('.current-events-content')?.children || []) { if (el.tagName === 'UL') { if (cat) walk(el, ''); } else { const t = el.textContent.trim(); if (t && t.length < 60) cat = CAT.find(c => c[0].test(t))?.[1] || 'other'; } }
  return out;
}
export async function world(days, countries) {
  const now = Date.now(), got = await Promise.allSettled(Array.from({ length: days }, (_, i) => day(new Date(now - i * 864e5)))); if (got.every(g => g.status === 'rejected')) throw new Error('Wikipedia'); const all = got.flatMap(g => g.value || []); const seen = new Set(), L = all.filter(e => e.cat !== 'other' && !seen.has(e.title) && seen.add(e.title));
  const want = [...new Set(L.flatMap(e => e.links))], pos = {}; // where each linked article is on the map
  await Promise.all(Array.from({ length: Math.ceil(want.length / 50) }, (_, i) => j(api('action=query&redirects=1&prop=coordinates&colimit=max&coprop=type|dim&titles=' + encodeURIComponent(want.slice(i * 50, i * 50 + 50).join('|')))).then(r => { const back = {}; for (const x of [...(r.query.normalized || []), ...(r.query.redirects || [])]) (back[x.to] ||= []).push(x.from); for (const p of r.query.pages || []) { const c = p.coordinates?.[0]; if (!c) continue; const v = [c.lon, c.lat, c.type === 'country' ? 3 : /adm1st|landmark?area|waterbody/.test(c.type || '') ? 2 : 1]; const put = (n, d = 0) => { pos[n] = v; if (d < 3) (back[n] || []).forEach(m => put(m, d + 1)); }; put(p.title); } }).catch(() => { })));
  for (const e of L) { const c = e.links.map(l => pos[l]).filter(Boolean).sort((a, b) => a[2] - b[2])[0]; if (c) { e.lon = c[0]; e.lat = c[1]; e.rough = c[2] === 3; } else { const m = countries.find(k => k.n.length > 3 && e.title.includes(k.n)); if (m) { [e.lon, e.lat] = m.lab; e.rough = true; } } }
  return L;
}
export const ago = t => { const m = (Date.now() - t) / 6e4; return m < 60 ? Math.max(1, Math.round(m)) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + (m < 2160 ? ' day ago' : ' days ago'); };
