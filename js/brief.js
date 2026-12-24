// What happened today, ranked. Feeds the rundown and the portfolio alerts. Nothing is written by hand: it reads Wikipedia's current events and the USGS each time.
import { DB, hit } from './data.js';
import { live, named, quakes, reads, world } from './live.js';
let memo = null, at = 0;
export const gather = () => { if (!memo || Date.now() - at > 12e5) { at = Date.now(); memo = build().catch(e => { memo = null; throw e; }); } return memo; };
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, dozens: 30, hundreds: 200 };
const killed = t => { const m = t.match(/([\d,]+|\w+)(?: other)? (?:[a-z]+ ){0,3}(?:are|were|is|have been|has been)? ?(?:killed|dead|die\b|died)/i) || t.match(/kill(?:s|ed|ing) (?:at least |more than |around |about )?([\d,]+|\w+)/i) || t.match(/death toll[^.]*? (?:to|at) (?:at least )?([\d,]+)/i); const v = m && (NUM[m[1].toLowerCase()] ?? parseInt(m[1].replace(/,/g, ''))); return v > 0 && v < 1e6 ? v : 0; };
const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0;
export const brief = (t, n = 210) => { t = t.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const s = t.match(/^.{60,}?[.;](?= [A-Z])/)?.[0]; if (s && s.length <= n) return s; const c = t.slice(0, n), k = Math.max(c.lastIndexOf(', '), c.lastIndexOf('; ')); return (k > n * .55 ? c.slice(0, k) : c.replace(/\s\S*$/, '')) + '…'; };
const land = e => { const f = hit(DB.topo.feats, e.lon, e.lat); if (f) return f.p.iso; const said = named(e.title + ' ' + (e.topics || []).map(t => t.n).join(' '), DB.countries)[0]; if (said) return said.id; let b = null, bd = 8; const k = Math.cos(e.lat / 57.3); for (const c of DB.topo.feats) { if (c.p.iso === 'ATA') continue; for (const p of c.polys) { const [x0, y0, x1, y1] = p.b; if (e.lon < x0 - 8 || e.lon > x1 + 8 || e.lat < y0 - 8 || e.lat > y1 + 8) continue; for (let i = 0; i < p.rs[0].length; i += 2) { const d = Math.hypot((p.rs[0][i][0] - e.lon) * k, p.rs[0][i][1] - e.lat); if (d < bd) { bd = d; b = c.p.iso; } } } } return b; }; // a spot at sea goes to the country the story is about, or the nearest one
async function build() {
  if (!live) throw new Error('preview'); const [w, q] = await Promise.allSettled([world(3, DB.countries), quakes()]); if (w.status === 'rejected') throw w.reason;
  const L = w.value.filter(e => e.lon != null), big = (q.value || []).filter(e => parseFloat(e.title.match(/[\d.]+/)?.[0]) >= 6.5 && Date.now() - e.t < 1.8e8); const views = await reads([...new Set(L.flatMap(e => [...(e.topics || []).map(t => t.a), ...e.links]))]).catch(() => ({}));
  const last = n => views[n]?.at(-1) || 0, jump = n => { const v = views[n]; return v?.length > 4 ? Math.max(0, v.at(-1) - mid(v.slice(0, -2))) : 0; }, now = Math.max(...L.map(e => e.t)), M = new Map();
  for (const e of L) { const T = e.topics || [], k = T.find(t => t.d === 1) || T.filter(t => t.d === 0).at(-1) || { a: e.title, n: '' }, g = M.get(k.a) || { name: k.n, d: k.d ?? 0, items: [] }; g.items.push(e); M.set(k.a, g); } // one story per topic: neither the whole region nor one battle
  const out = [...M.values()].map(g => {
    const tops = g.items.flatMap(e => (e.topics || []).filter(t => t.d >= g.d).map(t => t.a)), read = Math.max(0, ...tops.map(last)), rise = Math.max(0, ...g.items.flatMap(e => [...tops, ...e.links]).map(jump)), dead = Math.max(0, ...g.items.map(e => killed(e.title)));
    const lead = g.items.filter(e => e.t === Math.max(...g.items.map(x => x.t))).sort((a, b) => (a.rough ? 1 : 0) - (b.rough ? 1 : 0) || killed(b.title) - killed(a.title))[0];
    return { ...pack(lead), name: g.name, n: g.items.length, places: g.items.map(e => [e.lon, e.lat]), score: Math.log10(1 + read) + Math.log10(1 + rise) + 1.1 * Math.log10(1 + dead) + .35 * Math.min(6, g.items.length) + (lead.t === now ? .5 : 0) };
  });
  for (const e of big) out.push({ ...pack(e), name: `Magnitude ${e.title.match(/[\d.]+/)?.[0]} earthquake`, text: e.title, n: 1, places: [[e.lon, e.lat]], score: 4 + (e.title.match(/[\d.]+/)?.[0] - 6.5) * 2.4 });
  return { list: out.sort((a, b) => b.score - a.score), all: L };
}
const pack = e => { const iso = land(e), c = DB.by[iso]?.n; return { cat: e.cat, t: e.t, lon: e.lon, lat: e.lat, rough: e.rough, iso, place: c || '', text: brief(e.title), url: e.url, src: e.src || 'Wikipedia', links: e.links, key: e.title.slice(0, 80) }; };
export const headline = s => s.name || `${{ conflict: 'Conflict', disaster: 'Disaster', economy: 'Business', politics: 'Politics' }[s.cat]}${s.place ? ' in ' + s.place : ''}`;
export async function top(n = 5) { // the biggest stories, with no more than two of one kind until the others run out
  const { list } = await gather(), out = [], left = [], k = {}, seen = new Set(); for (const s of list) { if (out.length === n) break; if ((k[s.cat] || 0) >= 2 || seen.has(s.name && s.iso + s.cat)) { left.push(s); continue; } k[s.cat] = (k[s.cat] || 0) + 1; seen.add(s.iso + s.cat); out.push(s); }
  while (out.length < n && left.length) out.push(left.shift()); return out.sort((a, b) => b.score - a.score);
}
export async function yours(E, n = 5, min = .5) { // the same stories, weighed by how much of the portfolio sits in each country
  const { list } = await gather(); return list.map(s => ({ ...s, v: E[s.iso]?.v || 0, book: E[s.iso]?.n || '' })).filter(s => s.v >= min && (s.iso !== 'USA' || s.cat !== 'politics')).map(s => ({ ...s, rank: s.score * Math.pow(s.v, .45) })).sort((a, b) => b.rank - a.rank).slice(0, n);
}
