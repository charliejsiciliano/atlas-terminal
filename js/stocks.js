// Stocks: every S&P 500 company, its sites, sales by place, business partners and numbers.
import { side } from './side.js';
import { $, esc, load, DB, big } from './data.js';
import { arc, xyz } from './globe.js';
import { PAL, line, columns } from './charts.js';
import { S, G, panel, head, closePanel, applyFill, mark } from './app.js';
import { tv, news } from './live.js';
import { sync } from './route.js';
import { also, score, near } from './names.js';
import { gate } from './plus.js';
import { play } from './stage.js';
const FTM = 'https://charliejsiciliano.github.io/follow-the-money/';
const C = { q: '', sec: '', sort: 'rev', city: null, tab: 'over', off: {}, hot: null };
const K = { hq: ['Headquarters', '#ffffff'], sup: ['Suppliers and partners', '#d355c4'], cus: ['Customers', '#c99700'], fac: ['US factories and plants', '#e5533a'], places: ['Offices and other sites', '#338ced'], land: ['Countries it works in', '#12a886'], stores: ['Stores and branches', '#b79bff'] };
const NET = { over: ['sup', 'cus', 'fac', 'places', 'land'], where: ['fac', 'places', 'land'], sales: ['land'], who: ['sup', 'cus'] }; NET.money = NET.over; // which links each tab draws
const usd = m => (m < 0 ? '-$' : '$') + big(Math.abs(m) * 1e6, 1), rgba = (h, a) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).concat(a), nm = i => DB.by[i]?.n || i, pct = v => v < 1 ? v.toFixed(1) + '%' : Math.round(v) + '%';
let boot = null; const ready = () => boot ||= Promise.all([load('data/x/companies.json'), load('data/x/partners.json'), load('data/x/links.json').catch(() => ({}))]).then(([a, p, l]) => { C.list = a.map(r => ({ t: r[0], n: r[1], sec: r[2], sub: r[3], ll: r[4], rev: r[5], ni: r[6] })); C.by = Object.fromEntries(C.list.map(c => [c.t, c])); C.P = p; C.L = l; });
export async function searchCompanies(q, by = score) { await ready(); if (q.length < 1) return []; const o = []; for (const c of C.list) { const t = c.t.toLowerCase(), s = t === q ? 0 : Math.min(by(q, c.n.replace(/ \((The|Eli|Class A)\)|,? Inc\.$/g, ''), also('k', c.t)), by === score && t.startsWith(q) && q.length > 1 ? 1.4 : 9); if (s < (by === near ? 9 : 3)) o.push([s, c.n, c.t]); } return o.sort((a, b) => a[0] - b[0]).slice(0, 30); }
export const companyName = t => C.by?.[t]?.n || t;
const enter = async () => { if (S.mode !== 'stocks') { closePanel(); S.mode = 'stocks'; } await ready(); mark(); $('#legend').innerHTML = ''; return S.mode === 'stocks'; };
const clear = () => { for (const k of [...G.lines.keys()]) if (k.startsWith('co')) G.removeLines(k); for (const k of [...G.points.keys()]) if (k.startsWith('co')) G.removePoints(k); S.stock = S.tips = S.pins = C.hot = C.dots = null; };

// ---------------------------------------------------------------- the list
const rows = () => { const q = C.q.toLowerCase(); return C.list.filter(c => (!C.sec || c.sec === C.sec) && (!C.city || c.ll[0] + ',' + c.ll[1] === C.city) && (!q || c.n.toLowerCase().includes(q) || c.t.toLowerCase().startsWith(q) || c.sub.toLowerCase().includes(q))).sort((a, b) => C.sort === 'n' ? a.n.localeCompare(b.n) : (b[C.sort] ?? -1e9) - (a[C.sort] ?? -1e9)); };
export async function openStocks() {
  if (!await enter()) return; S.co = null; clear(); applyFill(); sync(); const secs = [...new Set(C.list.map(c => c.sec))].sort();
  panel(head('US companies', '') + `<div class="cof"><input id="cq" type="search" placeholder="Name, ticker or industry" aria-label="Filter companies" autocomplete="off" value="${esc(C.q)}"><select id="cs" aria-label="Sector"><option value="">All sectors</option>${secs.map(s => `<option ${s === C.sec ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select><select id="co" aria-label="Sort by"><option value="rev">Most revenue</option><option value="ni">Most profit</option><option value="n">A to Z</option></select></div><div class="pb" id="cl"></div>`);
  $('#co').value = C.sort; $('#cq').oninput = e => { C.q = e.target.value; list(); }; $('#cs').onchange = e => { C.sec = e.target.value; list(); }; $('#co').onchange = e => { C.sort = e.target.value; list(); };
  $('#panel').onclick = e => { if ('nocity' in (e.target.closest('button')?.dataset || {})) { C.city = null; list(); } }; S.pins = dots; list(); G.flyTo(-60, 34, Math.max(1.5, G.homeAlt() * .8), 1500);
}
function list() {
  const L = rows(), f = C.sort === 'ni' ? 'ni' : 'rev'; C.shown = {}; for (const c of L) if (c.ll[0] != null) (C.shown[c.ll[0] + ',' + c.ll[1]] ||= []).push(c); G.dirty = true;
  $('#cl').innerHTML = (C.city ? `<p>${L.length} ${L.length === 1 ? 'company' : 'companies'} based here. <button class="lk" data-nocity>Show all</button></p>` : '') + (L.map(c => `<button class="cr" data-co="${c.t}"><b>${esc(c.n)}</b><span>${c[f] != null ? usd(c[f]) : ''}</span><small>${c.t}, ${esc(c.sub)}</small></button>`).join('') || '<p class="none">No results</p>') + ``;
}
function dots(c, g, P, text, dot) { // headquarters, one circle per city
  S.hits = []; for (const [k, a] of Object.entries(C.shown || {}).sort((x, y) => y[1].length - x[1].length)) { const p = P(...a[0].ll); if (!p) continue; const r = 3.4 + Math.sqrt(a.length - 1) * 2.1; c.globalAlpha = a.length > 1 ? .55 : .95; c.lineWidth = 1.2; dot(c, p[0], p[1], r, '#4da3ff', 'rgba(3,8,14,.8)'); c.globalAlpha = 1; if (a.length > 5) text(c, String(a.length), p[0], p[1], { font: '600 12px Barlow', force: 1 }); else if (g.ppd > 34) text(c, a[0].n, p[0] + r + 4, p[1], { left: 1, font: '600 13px Barlow' });
    S.hits.push({ x: p[0], y: p[1], r: r + 1, h: a.length === 1 ? `<b>${esc(a[0].n)}</b><small>${a[0].t}, ${esc(a[0].sub)}</small>` : `<b>${a.length} companies based here</b><small>${esc(a.slice(0, 6).map(x => x.n).join(', '))}${a.length > 6 ? ' and more' : ''}</small>`, go: () => { if (a.length === 1) openCompany(a[0].t); else { C.city = k; list(); $('#cl').scrollTop = 0; G.flyTo(...a[0].ll, Math.min(G.alt, .9), 1000); } } }); }
}

// ---------------------------------------------------------------- one company
export async function openCompany(t, tab = 'over') {
  if (!await enter()) return; const c = C.by[t]; if (!c) return openStocks(); S.co = t; let d; try { d = await load(`data/co/${t}.json`); } catch { d = null; } if (S.co !== t || S.mode !== 'stocks') return;
  if (!d) { panel(head(c.n, 'Its data did not load') + '<div class="pb"><p>Check your connection, then open it again.</p></div>'); return; }
  C.d = d; C.c = c; C.off = {}; d.k ||= {}; sync(); C.st = null; C.net = network(); draw(tab);
}
const ftm = d => `<a class="ftm" href="${FTM}#${esc(d.t)}" target="_blank" rel="noopener"><svg viewBox="0 0 32 32" width="38" height="38" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#0b1b2e" stroke="#8cc4ff" stroke-width="2"/><path d="M7 12c7 0 9 9 18 9M7 21c6 0 9-7 18-9" fill="none" stroke="#8cc4ff" stroke-width="2" stroke-linecap="round"/></svg><span><b>Follow the Money</b></span><svg class="ar" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16L17 7M9 7h8v8"/></svg></a>`;
const TABS = () => [['over', 'Overview'], ['where', 'Where'], ['sales', 'Sales'], ['who', 'Partners'], ['money', 'Money']];
function draw(tab) {
  const { d, c } = C; C.tab = tab; clear();
  panel(head(d.n, `${esc(d.t)}. ${esc(d.sub)}`) + `<div class="acts"><button class="btn" data-all>All stocks</button><button class="btn" data-pf="${esc(d.t)}">+ Portfolio</button><button class="btn" data-pc>Present</button></div>${ftm(d)}<div class="tabs t5">${TABS().map(([k, n]) => `<button data-ct="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="pb"></div>`);
  ({ over, where, sales, who, money })[tab]($('#panel .pb'), d, c); applyFill(); G.dirty = true;
  $('#panel').onclick = e => { const b = e.target.closest('button'); if (!b || S.mode !== 'stocks') return; const x = b.dataset; if ('all' in x) openStocks(); else if ('pc' in x) presentCompany(); else if (x.ct) draw(x.ct); else if (x.at) { const [lo, la, h] = x.at.split('|'); C.hot = [+lo, +la, h]; G.flyTo(+lo, +la, Math.min(G.alt, .5), 1200); } else if (x.lay) { C.off[x.lay] = !C.off[x.lay]; b.classList.toggle('on', !C.off[x.lay]); b.setAttribute('aria-pressed', !C.off[x.lay]); layers(); } else if ('stores' in x) stores(b); };
}
const frame = (pts, min = .3, ends = false) => { // turn and zoom so the places are in view
  const V = pts.filter(p => p && p[0] != null).map(p => xyz(p[0], p[1])); if (!V.length) return; const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], un = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }; let m;
  if (ends && V.length < 60) { let w = 2, pr = [V[0], V[0]]; for (const a of V) for (const b of V) { const k = dt(a, b); if (k < w) { w = k; pr = [a, b]; } } m = un(pr[0].map((q, i) => q + pr[1][i])); } else m = un(V.reduce((s, v) => s.map((q, i) => q + v[i]), [0, 0, 0]));
  const a = V.map(v => Math.acos(Math.max(-1, Math.min(1, dt(v, m))))).sort((x, y) => x - y)[Math.floor((V.length - 1) * (ends ? 1 : .94))]; G.flyTo(Math.atan2(m[0], m[2]) * 57.2958, Math.max(-40, Math.min(55, Math.asin(m[1]) * 57.2958)), Math.max(min, Math.min(G.homeAlt(), a > .95 ? 9 : Math.sin(a) * 3)), 1500);
};
const site = () => { const d = C.d; return { hq: d.ll ? [[`<b>${esc(d.n)} headquarters</b><small>${esc(d.hq)}</small>`, d.ll[0], d.ll[1]]] : [], places: (d.places || []).map(p => [`<b>${esc(p[0])}</b><small>${esc(p[1])}. Named in its annual report</small>`, p[3], p[4]]), fac: (d.fac || []).map(p => [`<b>${esc(p[0])}</b><small>${esc(p[1])}. ${esc(p[4])}</small>`, p[2], p[3]]), wd: (d.wd || []).map(p => [`<b>${esc(p[0])}</b><small>${esc(p[1] || 'Site')}</small>`, p[2], p[3]]) }; };
function partners() { // everyone it names, and everyone that names it
  const d = C.d, seen = {}, put = (k, kind, by, p) => { if (k === d.t) return; const n = k[0] === '~' ? C.P[k] && { n: C.P[k][0], w: C.P[k][1], ll: [C.P[k][3], C.P[k][4]] } : C.by[k] && { n: C.by[k].n, w: C.by[k].sub, ll: C.by[k].ll, t: k }; if (!n) return; const o = seen[kind + k] ||= { ...n, kind, by: [], p: null }; if (!o.by.includes(by)) o.by.push(by); if (p) o.p = p; };
  for (const [k, kind, , p] of d.named || []) put(k, kind, 'me', p); for (const [k, kind] of C.L[d.t] || []) put(k, kind, 'them'); return Object.values(seen);
}
function lands() { // countries it reports sales in or has legal units in, apart from home
  const d = C.d, o = {}, home = C.c.ll?.[2]; for (const r of d.geo?.rev?.rows || []) if (r[1].length === 1) (o[r[1][0]] ||= {}).v = r[2]; for (const [i, n] of Object.entries(d.subs || {})) (o[i] ||= {}).n = n;
  const tot = d.geo?.rev?.total; return Object.entries(o).filter(([i]) => i !== home && DB.by[i]?.lab).map(([i, x]) => ({ i, ll: DB.by[i].lab, big: tot && x.v / tot > .08, h: `<b>${esc(nm(i))}</b><small>${[x.v && `${usd(x.v)} in sales`, x.n && `${x.n} legal ${x.n === 1 ? 'unit' : 'units'}`].filter(Boolean).join(', ')}</small>` }));
}
function network() { const s = site(), p = partners(); return { sup: p.filter(x => x.kind === 'sup'), cus: p.filter(x => x.kind === 'cus'), land: lands(), fac: s.fac, places: [...s.places, ...s.wd] }; }
const keys = () => (NET[C.tab] || []).filter(k => C.net[k].length), shown = k => NET[C.tab].includes(k) && (!C.off[k] || NET[C.tab].length < 3);
function layers() { // every link from headquarters, plus a dot at the far end
  const N = C.net, H = C.d.ll; S.tips = []; C.dots = []; for (const k of ['places', 'fac']) if (shown(k)) for (const p of N[k]) { S.tips.push(p); C.dots.push([p[1], p[2], K[k][1]]); }
  for (const id of [...G.lines.keys()]) if (id.startsWith('co')) G.removeLines(id);
  const run = (id, pts, k, o) => { if (!H) return; const seen = new Set(), a = pts.filter(q => { if (q[0] == null || Math.hypot(q[0] - H[0], q[1] - H[1]) < .4) return false; const c = Math.round(q[0] / o.g) + ',' + Math.round(q[1] / o.g); return !seen.has(c) && seen.add(c); }); if (!a.length) return; const many = a.length > 45; G.addLines(id, a.map(q => o.inn ? arc(q, H, o.lift) : arc(H, q, o.lift)), { raw: 1, color: rgba(K[k][1], many ? Math.max(.3, .75 - a.length / 400) : o.al || .9), width: many ? 1 : o.w, flow: 1.4, z: o.z }); };
  if (shown('land')) { run('coland', N.land.filter(x => !x.big).map(x => x.ll), 'land', { g: .1, lift: .24, w: 1.1, al: .6, z: 5 }); run('colandb', N.land.filter(x => x.big).map(x => x.ll), 'land', { g: .1, lift: .24, w: 2.4, z: 5.2 }); }
  for (const k of ['places', 'fac']) if (shown(k)) run('co' + k, N[k].map(p => [p[1], p[2]]), k, { g: 1.2, lift: .09, w: 1.4, z: 5.5 });
  if (shown('sup')) run('cosup', N.sup.map(x => x.ll), 'sup', { g: .01, lift: .16, w: 2.1, inn: 1, z: 6 }); if (shown('cus')) run('cocus', N.cus.map(x => x.ll), 'cus', { g: .01, lift: .16, w: 2.1, z: 6 });
  G.removePoints('costores'); if (C.st && !C.off.stores) { const p = C.st.p, a = []; for (let i = 0; i < p.length; i += 2) a.push([p[i], p[i + 1], rgba(K.stores[1], .7), a.length > 8000 ? 2.6 : 3.4]); G.addPoints('costores', a); } G.dirty = true;
}
const ends = (c, g, P, text, dot) => { // partners and countries, on top of the lines
  const N = C.net, d = C.d; if (shown('land')) for (const x of N.land) { const p = P(...x.ll); if (!p) continue; c.lineWidth = 1.4; dot(c, p[0], p[1], x.big ? 4.5 : 3, K.land[1], '#04070b'); S.hits.push({ x: p[0], y: p[1], r: 6, h: x.h }); if (x.big && g.ppd < 12) beside(c, g, text, nm(x.i), p); }
  const L = [...(shown('sup') ? N.sup : []), ...(shown('cus') ? N.cus : [])].filter(x => x.ll[0] != null); for (const x of L) { const p = P(...x.ll); if (!p) continue; c.lineWidth = 1.5; dot(c, p[0], p[1], 5, K[x.kind][1], '#05080c'); const h = { x: p[0], y: p[1], r: 8, h: `<b>${esc(x.n)}</b><small>${x.kind === 'sup' ? 'Supplies' : 'Buys from'} ${esc(d.n)}. ${esc(x.w)}</small>` }; if (x.t) h.go = () => openCompany(x.t, C.tab); S.hits.push(h); }
  for (const x of L) { const p = P(...x.ll); if (p) beside(c, g, text, x.n, p); }
};
const SHORT = { sup: 'Suppliers', cus: 'Customers', fac: 'US factories', places: 'Offices, sites', land: 'Countries' }, legend = () => { const L = keys(); return L.length ? `<div class="lays two">${L.map(k => `<button class="lay ${C.off[k] ? '' : 'on'}" data-lay="${k}" aria-pressed="${!C.off[k]}"><i style="background:${K[k][1]}"></i><span>${SHORT[k]}</span><b>${C.net[k].length}</b></button>`).join('')}</div>` : ''; };
const beside = (c, g, text, t, p) => { c.font = '500 13px Barlow'; const w = c.measureText(t).width; text(c, t, p[0] + 11 + w > g.w - (innerWidth > 760 && !G.fix && !S.stage ? side() : 0) ? p[0] - 9 - w : p[0] + 9, p[1], { left: 1, font: c.font }); }; // a label flips sides at the edge
const around = (min, all) => { // headquarters stays in clear view, turned toward where the links go
  const N = C.net, H = C.d.ll, near = keys().filter(k => k !== 'land'), Q = (all || !near.length ? keys() : near).flatMap(k => N[k].map(x => x.ll || [x[1], x[2]])).filter(q => q[0] != null); if (!H) return frame(Q, min, true); if (!Q.length) return G.flyTo(H[0], H[1], 1.05, 1600);
  const h = xyz(H[0], H[1]), V = Q.map(q => xyz(q[0], q[1])), dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], un = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, m = un(V.reduce((s, v) => s.map((q, i) => q + v[i]), [...h])), w = Math.acos(Math.min(1, Math.max(-1, dt(h, m)))), k = w > .02 ? Math.min(1, .65 / w) : 0, c = un(h.map((q, i) => q * Math.sin((1 - k) * w) + m[i] * Math.sin(k * w))), at = k ? c : h;
  const a = [h, ...V].map(v => Math.acos(Math.max(-1, Math.min(1, dt(v, at))))).sort((x, y) => x - y), r = Math.max(k * w * 1.15, a[Math.floor((a.length - 1) * .85)]); G.flyTo(Math.atan2(at[0], at[2]) * 57.2958, Math.max(-40, Math.min(50, Math.asin(at[1]) * 57.2958)), Math.max(min, Math.min(G.homeAlt(), r > .95 ? 9 : Math.sin(r) * 3)), 1500);
};
const hq = extra => (c, g, P, text, dot) => { S.hits = []; const d = C.d; if (C.dots) { const r = Math.max(3, Math.min(5.5, 2.4 + g.ppd / 30)); c.lineWidth = 1.5; for (const q of C.dots) { const p = P(q[0], q[1]); if (p) dot(c, p[0], p[1], r, q[2], '#04070b'); } } const hp = d.ll && P(d.ll[0], d.ll[1]); if (hp) { c.font = '600 15px Barlow'; const w = c.measureText(d.n).width, L = hp[0] + 20 + w > g.w - (innerWidth > 760 && !G.fix && !S.stage ? side() : 0); text(c, d.n, L ? hp[0] - 16 - w : hp[0] + 16, hp[1], { left: 1, font: c.font, color: '#fff', force: 1 }); } extra?.(c, g, P, text, dot); if (d.ll) { const p = hp; if (p) { c.lineWidth = 2.5; dot(c, p[0], p[1], 7, '#fff', '#05080c'); c.lineWidth = 1.5; dot(c, p[0], p[1], 11, null, 'rgba(255,255,255,.65)'); S.hits.push({ x: p[0], y: p[1], r: 11, h: `<b>${esc(d.n)} headquarters</b><small>${esc(d.hq)}</small>` }); } } if (C.hot) { const p = P(C.hot[0], C.hot[1]); if (p) { const ph = (g.time * .8) % 1; c.lineWidth = 2; c.globalAlpha = 1 - ph; dot(c, p[0], p[1], 7 + ph * 16, null, '#fff'); c.globalAlpha = 1; if (C.hot[2]) text(c, C.hot[2], p[0], p[1] - 18, { font: '600 14px Barlow', color: '#fff' }); } } };
const last = d => { const y = Object.keys(d.fin || {}).sort(); return [y.at(-1), d.fin?.[y.at(-1)] || []]; };

const SHORTS = /\b(?:Inc|Corp|Co|Cos|Ltd|LLC|L\.P|N\.V|S\.A|plc|U\.S|U\.K|St|No|Jr|Sr|Dr|Mr|Mrs|Bros|vs|Intl|D\.C|N\.A|[A-Z])\.$/;
function lead(s) { // the first sentence of a description
  s = (s || '').replace(/[<\s]+$/, '').trim(); if (s.length < 30 || s[0] === '|') return ''; for (const m of s.matchAll(/[.!?]\s+(?=[A-Z"“(])/g)) { const h = s.slice(0, m.index + 1); if (h.length >= 45 && !SHORTS.test(h)) return h; } return s;
}
function over(b, d) {
  const [y, L] = last(d), ex = { Nasdaq: 'NASDAQ', NYSE: 'NYSE', CBOE: 'CBOE' }[d.ex], sym = (ex ? ex + ':' : '') + d.t; layers(); S.pins = hq(ends); around(.9, true);
  const fact = [['Headquarters', d.hq], ['Founded', d.founded], ['Sector', d.sector], ['Listed on', d.ex]].filter(x => x[1]);
  b.innerHTML = `${legend()}<div id="tvp" class="tv"></div><div class="big3">${L[0] != null && !(L[1] > L[0] * 3) ? `<div><b>${usd(L[0])}</b><span>revenue in ${y}</span></div>` : ''}${L[1] != null ? `<div><b>${usd(L[1])}</b><span>${L[1] < 0 ? 'loss' : 'profit'}${L[0] > 0 && L[1] > 0 && L[1] < L[0] ? `, ${Math.max(1, Math.round(L[1] / L[0] * 100))}% of revenue` : ''}</span></div>` : ''}${d.emp ? `<div><b>${d.emp.toLocaleString()}</b><span>employees</span></div>` : ''}</div>${lead(d.about) ? `<p>${esc(lead(d.about))}</p>` : ''}<dl>${fact.map(([k, v]) => `<dt>${k}</dt><dd>${esc(String(v))}</dd>`).join('')}</dl><h3>News</h3><div id="tvn" class="tv"></div><div class="srcs">${d.about && d.wiki ? `<a href="${esc(d.wiki)}" target="_blank" rel="noopener">Description from Wikipedia</a>` : ''}${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">Annual report, filed ${esc(d.filed)}</a>` : ''}<span>Prices and news: TradingView</span></div>`;
  tv($('#tvp'), 'mini-symbol-overview', { symbol: sym, dateRange: '12M', chartOnly: false, noTimeScale: false }, 210); news($('#tvn'), { symbol: sym }, ex ? `https://www.tradingview.com/symbols/${ex}-${d.t}/news/` : 'https://www.tradingview.com/markets/stocks-usa/news/');
}
const more = (h, a, n = 8) => a.length ? `<h3>${h}</h3>${a.slice(0, n).join('')}${a.length > n ? `<details><summary>${a.length - n} more</summary>${a.slice(n).join('')}</details>` : ''}` : '';
const at = (lo, la, n, sm, col) => `<button class="site" data-at="${lo}|${la}|${esc(n)}"><i style="background:${col}"></i><span>${esc(n)}</span><small>${esc(sm)}</small></button>`;
function where(b, d) {
  const s = site(), sub = Object.entries(d.subs || {}).filter(x => DB.by[x[0]]).sort((a, z) => z[1] - a[1]); if (sub.length) S.stock = sub.map(x => [x[0], x[1] > 20 ? '#2a5f99' : x[1] > 4 ? '#22496f' : '#1b3650']); layers(); S.pins = hq(ends); around(.7);
  const lay = keys().map(k => `<button class="lay ${C.off[k] ? '' : 'on'}" data-lay="${k}" aria-pressed="${!C.off[k]}"><i style="background:${K[k][1]}"></i><span>${K[k][0]}</span><b>${C.net[k].length}</b></button>`).join('') + (d.stores ? `<button class="lay" data-stores><i style="background:${K.stores[1]}"></i><span>${K.stores[0]}</span><b>${d.stores[0].toLocaleString()}</b></button>` : '');
  b.innerHTML = `${lay ? `<div class="lays">${lay}</div>` : `<p>Only the headquarters is on file.</p>`}${sub.length ? `<h3>Legal entities in ${sub.length} ${sub.length === 1 ? 'country' : 'countries'}</h3><p class="mut">${esc(sub.slice(0, 5).map(x => `${nm(x[0])} (${x[1]})`).join(', '))}</p>` : ''}${more('In its annual report', (d.places || []).map(p => at(p[3], p[4], p[0], p[1], K.places[1])))}${more('US factories and plants', (d.fac || []).map(p => at(p[2], p[3], p[0], `${p[1]}. ${p[4]}`, K.fac[1])))}<div class="srcs">${d.places || sub.length ? `<a href="${esc(d.url || '')}" target="_blank" rel="noopener">Annual report, filed ${esc(d.filed || '')}</a>` : ''}${d.fac ? `<span>EPA Toxics Release Inventory ${d.facy || ''}</span>` : ''}${d.wd ? '<span>Wikidata</span>' : ''}${d.stores ? `<span>Stores: OpenStreetMap contributors, approximate</span>` : ''}</div>`;
}
async function stores(b) { if (C.st) { C.off.stores = !C.off.stores; b.classList.toggle('on', !C.off.stores); return layers(); } b.classList.add('on'); C.st = await load(`data/co/${C.d.t}.stores.json`); layers(); }
function sales(b, d) {
  const g = d.geo?.rev, sub = d.subs || {}; layers(); S.pins = hq(ends); if (!d.read) { unread(b, d); return; } if (!g) { b.innerHTML = `<p>No sales by country in its annual report.</p>`; if (d.ll) G.flyTo(d.ll[0], d.ll[1], G.homeAlt(), 1200); return; }
  const oth = r => /^(all )?other|rest of|unallocated/i.test(r[0]) && !r[1].length, R = [...g.rows].sort((x, y) => oth(x) - oth(y) || y[2] - x[2]), tot = g.total || R.reduce((s, r) => s + r[2], 0), mx = Math.max(...R.map(r => r[2])), ramp = v => v > .66 ? '#5aaeff' : v > .33 ? '#338ced' : v > .12 ? '#2262b0' : v > .04 ? '#1c477c' : '#183452'; S.stock = [...R].sort((x, y) => y[1].length - x[1].length || x[2] - y[2]).flatMap(r => r[1].map(i => [i, ramp(r[2] / mx)])); G.flyTo(d.ll ? d.ll[0] * .5 : 0, 25, G.homeAlt(), 1300);
  b.innerHTML = `<p class="mut">${usd(tot)} in the year to ${esc(new Date(g.end).toLocaleDateString('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' }))}</p>${R.map(r => { const ch = r[3] ? (r[2] / r[3] - 1) * 100 : null; return `<div class="gs"><span>${esc(r[0])}</span><b>${usd(r[2])}</b><em>${pct(r[2] / tot * 100)}</em><i><u style="width:${Math.max(.6, r[2] / mx * 100)}%"></u></i>${ch != null && Math.abs(ch) < 900 ? `<small>${ch >= 0 ? 'Up' : 'Down'} ${Math.abs(ch).toFixed(Math.abs(ch) < 10 ? 1 : 0)}% from the year before</small>` : ''}</div>`; }).join('')}<div class="srcs"><a href="${esc(d.url || '')}" target="_blank" rel="noopener">Annual report</a></div>`;
}
const unread = (b, d) => { b.innerHTML = `<p>Not available yet.</p>`; if (d.ll) G.flyTo(d.ll[0], d.ll[1], 1.6, 1200); };
function who(b, d) {
  const A = C.net.sup, B = C.net.cus, all = [...A, ...B], cs = [K.sup[1], K.cus[1]]; layers(); S.pins = hq(ends); around(.8);
  const li = x => `<button class="site" ${x.t ? `data-co="${x.t}"` : `data-at="${x.ll[0]}|${x.ll[1]}|${esc(x.n)}"`}><i style="background:${x.kind === 'sup' ? cs[0] : cs[1]}"></i><span>${esc(x.n)}${x.p ? `, ${x.p}% of ${x.kind === 'cus' ? 'sales' : 'purchases'}` : ''}</span><small>${esc(x.w)}</small></button>`;
  b.innerHTML = `${!d.read && !all.length ? '<p>Not available yet.</p>' : all.length ? '' : '<p>None named in annual reports.</p>'}${more('Suppliers and partners', A.map(li), 14)}${more('Customers', B.map(li), 14)}<div class="srcs">${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">Annual report, filed ${esc(d.filed)}</a>` : ''}<span>Sorted automatically, may contain errors</span></div>`;
}
const books = d => { // the numbers behind the charts, in billions or millions
  const ys = Object.keys(d.fin || {}).sort().slice(-12), f = (i, k = 1e3) => ys.filter(y => d.fin[y][i] != null).map(y => [+y, d.fin[y][i] / k]), big1 = Math.max(...f(0).map(p => p[1]), 0) >= 2, k = big1 ? 1e3 : 1, u = v => (v < 0 ? '-$' : '$') + (v => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(Math.abs(v) < 10 && v % 1 ? 1 : 0)))(Math.abs(v)) + (big1 ? 'B' : 'M'); return { ys, f, k, u };
};
function money(b, d) {
  const { ys, f, k, u } = books(d); layers(); S.pins = hq(ends);
  const T = ys.slice(-5).reverse(), row = (n, i) => T.some(y => d.fin[y][i] != null) ? `<tr><td>${n}</td>${T.map(y => `<td>${d.fin[y][i] == null ? '' : usd(d.fin[y][i])}</td>`).join('')}</tr>` : '';
  b.innerHTML = `<h3>Revenue and profit</h3><div id="s1"></div>${f(4).length > 2 ? '<h3>Free cash flow</h3><div id="s2"></div>' : ''}<h3>Profit per $100 sold</h3><div id="s3"></div><h3>Last five years</h3><div class="scr"><table><thead><tr><th></th>${T.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>${row('Revenue', 0)}${row('Gross profit', 2)}${row('R&D', 3)}${row('Profit', 1)}${row('Free cash flow', 4)}${row('Assets', 5)}${row('Debts and dues', 6)}</tbody></table></div><div class="acts" style="padding:14px 0 0"><a class="btn go" href="${FTM}#${esc(d.t)}" target="_blank" rel="noopener">Full breakdown</a></div><div class="srcs"><span>SEC filings via Follow the Money, fiscal years</span></div>`;
  line($('#s1'), [{ name: 'Revenue', color: PAL[0], pts: f(0, k) }, { name: 'Profit', color: PAL[2], pts: f(1, k) }], { yfmt: u, name: `${d.n} revenue and profit` }); if ($('#s2')) { const p = f(4, k); columns($('#s2'), p.map(x => x[0]), p.map(x => x[1]), { yfmt: u, color: PAL[0] }); } line($('#s3'), [{ name: 'Profit', color: PAL[2], pts: ys.filter(y => d.fin[y][0] > 0 && d.fin[y][1] != null).map(y => [+y, d.fin[y][1] / d.fin[y][0] * 100]) }], { yfmt: v => (v < 0 ? '-$' : '$') + Math.abs(v).toFixed(Math.abs(v) < 10 && v % 1 ? 1 : 0), name: `${d.n} profit per $100 sold` });
}

export const companyTab = () => C.tab || 'over';

// ---------------------------------------------------------------- presenting one
const split = d => { const g = d.geo?.rev, tot = g && (g.total || g.rows.reduce((s, r) => s + r[2], 0)); return tot ? [...g.rows].sort((x, y) => y[2] - x[2]).map(r => [r[0], r[2] / tot, r[1]]) : []; };
export function coStage() { // what the colors on the globe mean right now, for the stage
  if (S.mode !== 'stocks' || !S.co || !C.net) return []; if (C.tab === 'sales' && S.stock?.length) { const col = Object.fromEntries(S.stock); return split(C.d).filter(r => r[2].some(i => col[i])).slice(0, 5).map(r => [r[0], col[r[2].find(i => col[i])], pct(r[1] * 100)]).concat(C.net.land.length ? [['Works in', K.land[1]]] : []); }
  return (NET[C.tab] || []).filter(k => C.net[k].length && shown(k)).map(k => [SHORT[k], K[k][1]]);
}
async function presentCompany() { // a ready-made tour, built from what the company's page already has
  if (!await gate('Presenting a company in one click comes with Plus.')) return; const d = C.d, t = d.t, tab = C.tab, n = d.n.replace(/ \((The|Eli|Class [A-C])\)$/, '').replace(/,? (Inc|Corp|plc|N\.V)\.?$/, ''), { f, k, u } = books(d), N = C.net, rev = f(0, k), fcf = f(4, k), on = x => async () => { G.spin = false; if (S.co !== t) await openCompany(t, x); else draw(x); }, turn = go => async () => { await go(); const me = S.stage, i = me?.at; setTimeout(() => { if (me && S.stage === me && me.at === i) G.spin = true; }, 2600); }, card = fn => b => { b.innerHTML = '<div class="tall"><div></div></div>'; fn(b.querySelector('.tall>div')); };
  const who = [N.sup.length && 'suppliers', N.cus.length && 'customers'].filter(Boolean).join(' and '); C.off = {};
  play({ kind: 'tour', name: n, end: () => openCompany(t, tab), stops: [{ t: who ? `${n} ${who}` : `${n} headquarters`, go: on(who ? 'who' : 'over') }, split(d).some(r => r[2].length) && { t: `Where ${n} sells`, go: turn(on('sales')) },
    rev.length > 2 && { t: `${n} revenue and profit`, chart: card(el => line(el, [{ name: 'Revenue', color: PAL[0], pts: rev }, { name: 'Profit', color: PAL[2], pts: f(1, k) }], { yfmt: u })) }, fcf.length > 2 && { t: `${n} free cash flow`, chart: card(el => columns(el, fcf.map(x => x[0]), fcf.map(x => x[1]), { yfmt: u, color: PAL[0] })) }].filter(Boolean).map(s => ({ s: 8, ...s })) });
}
