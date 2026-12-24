// Makes a real page for every country, map and company, so each link works, has its own preview, and can be found by search engines.
// Usage: node scripts/pages.mjs <site folder>. Runs after the release is stamped. cards.py then draws the preview pictures.
import { readFileSync as rd, writeFileSync as wr, mkdirSync, mkdtempSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { pathToFileURL } from 'node:url';
const out = process.argv[2], conf = JSON.parse(rd('site.json')), URL0 = (process.env.SITE_URL || conf.url).replace(/\/?$/, '/'), BASE = new URL(URL0).pathname, V = process.env.V || 'dev';
const json = p => JSON.parse(rd(p.split('?')[0]));
globalThis.fetch = async p => ({ ok: true, json: async () => json(p) }); // the site's own code does the reading, ranking and formatting
const T = mkdtempSync(join(tmpdir(), 'atlas-')); for (const f of ['data', 'colors']) wr(join(T, f + '.mjs'), rd(`js/${f}.js`, 'utf8').replace(/from '\.\/([a-z]+)\.js'/g, "from './$1.mjs'"));
const { DB, boot, fmt, val, slug, big, esc } = await import(pathToFileURL(join(T, 'data.mjs'))), { bins, colorOf, CAT, catKey } = await import(pathToFileURL(join(T, 'colors.mjs')));
await boot();

const app = rd('js/app.js', 'utf8'), layers = [...app.matchAll(/\{ id: '(\w+)', cat: '(\w+)', name: '((?:\\'|[^'])*)', desc: '((?:\\'|[^'])*)'(?:, (surf): 1)?(?:, (view): 1)? \}/g)].map(m => ({ id: m[1], cat: m[2], name: m[3].replace(/\\'/g, "'"), desc: m[4].replace(/\\'/g, "'"), surf: !!m[5], view: !!m[6] })).filter(l => !l.view);
if (layers.length < 12) throw new Error('Map layers not found in app.js');
let shell = rd(join(out, 'index.html'), 'utf8').replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<base href="${BASE}">\n<meta name="pages" content="1">`);
if (conf.cloudflare_analytics_token) shell = shell.replace('</body>', `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token: conf.cloudflare_analytics_token })}'></script>\n</body>`);
const cards = [], urls = [URL0];
function page(path, { title, desc, img, body = '', list = true }) {
  const url = URL0 + path, pic = URL0 + `share/${img}.jpg`; const tags = `<title>${esc(title)}</title>\n<link rel="canonical" href="${url}">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="Atlas Terminal">\n<meta property="og:title" content="${esc(title.replace(' | Atlas Terminal', ''))}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:url" content="${url}">\n<meta property="og:image" content="${pic}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">`;
  let h = shell.replace(/<title>.*?<\/title>/, () => tags).replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${esc(desc)}">`); if (body) h = h.replace('<canvas id="gl">', () => `<noscript><main>${body}</main></noscript>\n<canvas id="gl">`);
  const f = join(out, path, 'index.html'); mkdirSync(dirname(f), { recursive: true }); wr(f, h); if (list && path) urls.push(url);
}
const cut = (s, n) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)).replace(/[,.;]$/, '') + '…';

// home
const HOME = 'Spin the globe, stack maps of money, people, power and nature, and compare any countries.';
page('', { title: 'Atlas Terminal', desc: HOME, img: 'home' }); cards.push({ f: 'home', k: 'home', t: 'Atlas Terminal', s: 'Money, people, power and nature on one globe' });
wr(join(out, '404.html'), rd(join(out, 'index.html'), 'utf8').replace(/<link rel="canonical".*?>\n/, ''));

// countries
const seen = new Set();
for (const c of DB.countries) {
  const s = slug(c.n); if (seen.has(s)) throw new Error('Two countries share the address ' + s); seen.add(s);
  const st = (id, n) => { const v = val(id, c.id); return v == null ? null : [n || DB.indBy[id].name, fmt(v, DB.indBy[id].unit, 1), DB.ranks[id]?.r[c.id] ? '#' + DB.ranks[id].r[c.id] : '']; };
  const F = [st('gdp'), st('pop'), st('gdppc'), st('inflation'), st('area')].filter(Boolean).slice(0, 3), all = DB.ind.filter(i => i.unit !== 'cat').map(i => st(i.id)).filter(Boolean);
  const desc = F.length ? `${F.map(f => `${f[0]} ${f[1]}${f[2] ? ` (${f[2]})` : ''}`).join(', ')}. ${all.length > 20 ? `${all.length} statistics, trade partners and neighbors` : 'See it'} on an interactive globe.` : `See ${c.n} on an interactive globe.`;
  page(`country/${s}/`, { title: `${c.n} | Atlas Terminal`, desc, img: 'country-' + s, list: all.length > 5, body: `<h1>${esc(c.n)}</h1><p>${esc([c.sub || c.region, c.cap && 'Capital: ' + c.cap].filter(Boolean).join('. '))}</p><table>${all.map(f => `<tr><th>${esc(f[0])}</th><td>${esc(f[1])}</td><td>${f[2]}</td></tr>`).join('')}</table>` });
  cards.push({ f: 'country-' + s, k: 'country', t: c.n, s: c.cap && c.cap !== c.n ? 'Capital: ' + c.cap : c.sub || c.region || '', facts: F, iso: c.id, at: c.lab, ext: c.ext });
}

// maps
const colors = m => { const b = bins(m), o = {}; for (const c of DB.countries) { if (c.id === 'ATA') continue; const v = val(m.id, c.id); o[c.k] = v == null ? '#1d232b' : colorOf(m, v, b); } return o; };
for (const m of DB.ind) {
  const cat = CAT[m.id], top = cat ? [] : DB.countries.filter(c => val(m.id, c.id) != null).sort((a, b) => val(m.id, b.id) - val(m.id, a.id)).slice(0, 5).map(c => [c.n, fmt(val(m.id, c.id), m.unit, 1)]);
  const count = {}; if (cat) for (const c of DB.countries) { const v = val(m.id, c.id); if (v != null) { const k = catKey(m.id, v); count[k] = (count[k] || 0) + 1; } } const keys = cat ? cat.map(([n, col], i) => [n, col, count[i] || 0]).filter(x => x[2]).sort((a, b) => b[2] - a[2]).slice(0, 5) : [];
  page(`map/${m.id}/`, { title: `${m.name} by country, on a map | Atlas Terminal`, desc: cut(`${m.desc} ${top.length ? `Highest: ${top.slice(0, 3).map(t => `${t[0]} (${t[1]})`).join(', ')}.` : ''}`, 200), img: 'map-' + m.id, body: `<h1>${esc(m.name)} by country</h1><p>${esc(m.desc)}</p><table>${top.map(t => `<tr><th>${esc(t[0])}</th><td>${esc(t[1])}</td></tr>`).join('')}</table>` });
  cards.push({ f: 'map-' + m.id, k: 'map', t: m.name, s: '', top, keys, fill: colors(m) });
}
for (const g of DB.groups) {
  const gdp = g.m.reduce((s, i) => s + (val('gdp', i) || 0), 0), pop = g.m.reduce((s, i) => s + (val('pop', i) || 0), 0), names = g.m.map(i => DB.by[i]?.n).filter(Boolean);
  page(`map/${g.id}/`, { title: `${g.name} members on a map | Atlas Terminal`, desc: cut(`${g.desc} ${names.length} members, including ${names.slice(0, 4).join(', ')}.`, 200), img: 'map-' + g.id, body: `<h1>${esc(g.name)}</h1><p>${esc(g.desc)}</p><p>${esc(names.join(', '))}</p>` });
  cards.push({ f: 'map-' + g.id, k: 'group', t: g.name, s: '', facts: [['Members', String(names.length), ''], ['Combined GDP', fmt(gdp, 'usd', 1), ''], ['People', fmt(pop, 'int', 1), '']], isos: g.m, color: g.color });
}
for (const l of layers) { page(`map/${l.id}/`, { title: `${l.name} on a map | Atlas Terminal`, desc: l.desc, img: 'map-' + l.id, body: `<h1>${esc(l.name)}</h1><p>${esc(l.desc)}</p>` }); cards.push({ f: 'map-' + l.id, k: 'layer', id: l.id, t: l.name, s: l.desc, surf: l.surf }); }

// companies
const usd = m => (m < 0 ? '-$' : '$') + big(Math.abs(m) * 1e6, 1);
for (const r of json('data/x/companies.json')) {
  const t = r[0].toLowerCase(), p = `data/co/${r[0]}.json`; if (!existsSync(p)) continue; const d = json(p), n = d.n.replace(/ \((The|Class A)\)$/, '');
  const F = [r[5] != null && ['Revenue', usd(r[5]), ''], r[6] != null && [r[6] < 0 ? 'Loss' : 'Profit', usd(Math.abs(r[6])), ''], d.emp && ['Employees', d.emp >= 1e4 ? big(d.emp, 0) : d.emp.toLocaleString('en-US'), '']].filter(Boolean);
  page(`stock/${t}/`, { title: `${n} (${d.t}) | Atlas Terminal`, desc: cut(`${F.map(f => `${f[0]} ${f[1]}`).join(', ')}. ${n}'s offices, plants, sales by country, suppliers and customers on a globe.`, 200), img: 'stock-' + t, body: `<h1>${esc(n)} (${esc(d.t)})</h1><p>${esc(d.about || '')}</p><p>${esc(d.sub)}. ${esc(d.hq)}</p>` });
  cards.push({ f: 'stock-' + t, k: 'stock', t: n, s: `${d.t}. ${d.sub}`, facts: F, at: d.ll, dots: [...(d.wd || []).map(x => [x[2], x[3], '#b79bff']), ...(d.places || []).map(x => [x[3], x[4], '#4da3ff']), ...(d.fac || []).map(x => [x[2], x[3], '#f08a3c'])].slice(0, 120) });
}
wr(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
wr(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${URL0}sitemap.xml\n`);
wr(process.argv[3] || 'cards.json', JSON.stringify(cards));

// what a phone keeps so the site opens without a connection
const q = '?v=' + V, core = ['404.html', `v/${V}/css/app.css`, ...readdirSync('js').map(f => `v/${V}/js/${f}`), ...['data/countries.json', 'data/indicators.json', 'data/latest.json', 'data/x/groups.json', 'geo/countries.json', 'data/x/companies.json', 'data/x/partners.json', 'data/x/links.json', 'data/x/cities.json'].filter(existsSync).map(f => f + q), 'tex/ids.bin', 'tex/day2k.jpg', 'tex/night4k.jpg', 'tex/glow.jpg', ...readdirSync('fonts').map(f => 'fonts/' + f)];
wr(join(out, 'sw.js'), rd('sw.js', 'utf8').replace("V = 'dev', CORE = []", () => `V = ${JSON.stringify(V)}, CORE = ${JSON.stringify(core)}`));
console.log(`${urls.length} pages, ${cards.length} preview pictures to draw`);
