// Loading, geometry decoding, number formatting.
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const slug = n => n.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cache = new Map();
const REL = ''; // stamped when the site is published, so browsers never mix two releases
export const load = p => { if (!cache.has(p)) cache.set(p, fetch(p + REL).then(r => { if (!r.ok) throw new Error(p); return r.json(); }).catch(e => { cache.delete(p); throw e; })); return cache.get(p); };
export const DB = { countries: [], by: {}, ind: [], indBy: {}, latest: {}, ranks: {}, shapes: {}, groups: [] };

export async function boot() {
  const [c, i, l, g, t] = await Promise.all(['data/countries.json', 'data/indicators.json', 'data/latest.json', 'data/x/groups.json', 'geo/countries.json'].map(load));
  DB.countries = c; c.forEach((x, k) => { x.k = k + 1; DB.by[x.id] = x; }); DB.ind = i; i.forEach(x => DB.indBy[x.id] = x); DB.latest = l; DB.groups = g;
  for (const id of ['language', 'religion', 'govtype']) { DB.latest[id] = {}; c.forEach(x => { if (x[id]) DB.latest[id][x.id] = [x[id], 2025]; }); }
  for (const x of i) if (x.unit !== 'cat' && x.id !== 'rating') { const a = Object.entries(l[x.id] || {}).filter(e => DB.by[e[0]]).sort((p, q) => q[1][0] - p[1][0]); const r = {}; let n = 0, pv = null; a.forEach(([k, v], j) => { if (v[0] !== pv) { n = j + 1; pv = v[0]; } r[k] = n; }); DB.ranks[x.id] = { r, n: a.length }; }
  DB.topo = decode(t, 'c');
  for (const f of DB.topo.feats) DB.shapes[f.p.iso] = f;
}

// ---- TopoJSON decoding
export function decode(t, key) {
  const { scale: [sx, sy], translate: [tx, ty] } = t.transform;
  const arcs = t.arcs.map(a => { let x = 0, y = 0; return a.map(p => [(x += p[0]) * sx + tx, (y += p[1]) * sy + ty]); });
  const ring = r => { const o = []; r.forEach((i, n) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; o.push(...(n ? a.slice(1) : a)); }); return o; };
  const feats = t.objects[key].geometries.map(g => {
    const polys = (g.type === 'Polygon' ? [g.arcs] : g.arcs || []).map(p => { const rs = p.map(ring); let b = [999, 999, -999, -999]; for (const [x, y] of rs[0]) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; return { rs, b }; });
    return { p: g.properties, polys, arcs: g.arcs || [], type: g.type };
  });
  return { arcs, feats };
}
const cut = a => { // drop the artificial edges along the date line and the south pole
  const out = []; let cur = [];
  for (let i = 0; i < a.length; i++) { const p = a[i], q = a[i + 1]; cur.push(p); if (q && ((Math.abs(p[0]) > 179.98 && Math.abs(q[0]) > 179.98) || (p[1] < -89 && q[1] < -89) || Math.abs(p[0] - q[0]) > 60)) { if (cur.length > 1) out.push(cur); cur = []; } }
  if (cur.length > 1) out.push(cur); return out;
};
export const allLines = T => T.arcs.flatMap(cut);
export function innerLines(T, keep = () => true) {
  const use = new Map(), walk = (x, f) => Array.isArray(x) ? x.forEach(y => walk(y, f)) : f(x < 0 ? ~x : x);
  for (const f of T.feats) walk(f.arcs, i => { const s = use.get(i) || []; s.push(f.p.iso); use.set(i, s); });
  return [...use].filter(([, s]) => s.length > 1 && s[0] === s[1] && keep(s[0])).flatMap(([i]) => cut(T.arcs[i]));
}
export const outline = f => f.polys.flatMap(p => p.rs.flatMap(cut));
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
export function hit(feats, x, y) { for (const f of feats) for (const p of f.polys) { const b = p.b; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; if (inRing(p.rs[0], x, y) && !p.rs.slice(1).some(r => inRing(r, x, y))) return f; } return null; }

// ---- numbers
export const RT = ['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'BB-', 'B+', 'B', 'B-', 'CCC+', 'CCC', 'CCC-', 'CC', 'C', 'SD', 'D'];
export const REGIME = ['Closed autocracy', 'Electoral autocracy', 'Electoral democracy', 'Liberal democracy'];
const trim = (v, d) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export function big(v, d = 1) { const a = Math.abs(v), s = v < 0 ? '-' : ''; for (const [k, n] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e4, 'K']]) if (a >= k * .9995) { const x = a / (n === 'K' ? 1e3 : k); return s + trim(x, x >= 100 ? 0 : d) + n; } return s + trim(a, a < 10 ? 1 : 0); }
const dp = v => { const a = Math.abs(v); return a >= 100 ? 0 : a >= 1 ? 1 : a >= .1 ? 2 : 3; };
export function fmt(v, u, short) {
  if (v == null) return 'No data';
  switch (u) {
    case 'usd': return v < 0 ? '-$' + big(-v).slice(0) : '$' + (Math.abs(v) < 1e6 ? trim(v, 0) : big(v, 2));
    case 'pct': return trim(v, dp(v)) + '%';
    case 'pctgdp': return trim(v, dp(v)) + '%' + (short ? '' : ' of GDP');
    case 'int': return Math.abs(v) < 1e5 ? trim(v, 0) : big(v, 1);
    case 'sint': return (v > 0 ? '+' : '') + (Math.abs(v) < 1e5 ? trim(v, 0) : big(v, 1));
    case 'perkm': return trim(v, dp(v)) + (short ? '' : ' per km²');
    case 'years': return trim(v, 1) + (short ? '' : ' years');
    case 'per1k': return trim(v, 1) + (short ? '' : ' per 1,000');
    case 'per100k': return trim(v, 1) + (short ? '' : ' per 100,000');
    case 'score': return v.toFixed(2);
    case 'mm': return trim(v, 0) + ' mm';
    case 'degc': return trim(v, 1) + '°C' + (short ? '' : ` (${trim(v * 9 / 5 + 32, 0)}°F)`);
    case 'ugm3': return trim(v, 1) + (short ? '' : ' µg/m³');
    case 'twh': return (v >= 1e4 ? big(v) : trim(v, dp(v))) + ' TWh';
    case 'kwh': return trim(v, 0) + ' kWh';
    case 'mt': return v >= 1000 ? trim(v / 1000, 2) + 'B tons' : trim(v, dp(v)) + 'M tons';
    case 't': return trim(v, 1) + (short ? ' t' : ' tons');
    case 'rating': return RT[v]; case 'cat': return typeof v === 'number' ? REGIME[v] : v;
    default: return trim(v, dp(v));
  }
}
export const val = (id, iso) => DB.latest[id]?.[iso]?.[0] ?? null;
export async function series(id) { return (await load(`data/wdi/${id}.json`)).d; }
export const pts = a => a ? a.slice(1).map((v, i) => [a[0] + i, v]).filter(p => p[1] != null) : [];
export function at(a, y, slack = 3) { if (!a) return null; for (let k = 0; k <= slack; k++) { const v = a[y - k - a[0] + 1]; if (y - k >= a[0] && v != null) return v; } return null; }

// ---- saving files: works on a normal host, and inside a Claude preview
export async function save(name, blob) {
  if (window.claude?.use) { const d = await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 6000))]); if (d) { try { await d.save({ filename: name, data: blob }); return true; } catch { return false; } } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
export const csv = rows => new Blob([rows.map(r => r.map(c => { c = c ?? ''; return /[",\n]/.test(c) ? '"' + String(c).replace(/"/g, '""') + '"' : c; }).join(',')).join('\n')], { type: 'text/csv' });
