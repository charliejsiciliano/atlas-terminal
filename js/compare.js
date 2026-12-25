// Full-screen comparison: ranked table, bars, scatter, lines.
import { $, esc, DB, fmt, val, series, pts, save, csv } from './data.js';
import { PAL, line, bars, scatter } from './charts.js';
import { S, openCountry } from './app.js';
import { sync, shareButton } from './route.js';
import { gate } from './plus.js';
import { fold, also, score, near } from './names.js';
const C = { tab: 'line', a: 'gdppc', b: 'lifeexp', cols: ['gdp', 'gdppc', 'growth', 'debt'], sort: 0, dir: -1, reg: '', idx: false, col: new Map() };
const TABS = [['line', 'Over time'], ['bar', 'Side by side'], ['dot', 'Stat vs stat'], ['table', 'All countries']];
const num = () => DB.ind.filter(i => i.unit !== 'cat' && i.id !== 'rating');
const opts = v => ['economy', 'people', 'politics', 'nature', 'resources'].map(c => `<optgroup label="${c[0].toUpperCase() + c.slice(1)}">${num().filter(i => i.cat === c).map(i => `<option value="${i.id}" ${i.id === v ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</optgroup>`).join('');
// a country keeps its color for as long as it stays in the comparison
const color = iso => { for (const k of [...C.col.keys()]) if (!S.cmp.includes(k)) C.col.delete(k); if (!C.col.has(iso)) { const u = [...C.col.values()]; C.col.set(iso, PAL.find(c => !u.includes(c)) || PAL[0]); } return C.col.get(iso); };
export const compareNow = () => ({ tab: C.tab, a: C.a, b: C.b, idx: !!C.idx }), compareSet = x => { if (TABS.some(t => t[0] === x.tab)) C.tab = x.tab; if (DB.indBy[x.a]) C.a = x.a; if (DB.indBy[x.b]) C.b = x.b; C.idx = !!x.idx; };
export function openCompare(iso) { if (iso && !S.cmp.includes(iso)) S.cmp = [iso, ...S.cmp].slice(0, S.cmp.length >= 8 ? 8 : S.cmp.length >= 4 && !C.touched ? 4 : 8); $('#sheet').hidden = false; draw(); }
function draw() {
  const el = $('#sheet'), t = C.tab, needPick = t !== 'table'; S.cmp.forEach(color); sync();
  el.innerHTML = `<div class="hd"><h2>Compare countries</h2><div class="tabs">${TABS.map(([k, n]) => `<button data-ct="${k}" class="${k === t ? 'on' : ''}">${n}</button>`).join('')}</div>${shareButton}<button class="close" data-x aria-label="Close comparison">×</button></div>
  <div class="bar">${t === 'dot' ? `<label class="f">Across <select id="sx">${opts(C.b)}</select></label><label class="f">Up <select id="sy">${opts(C.a)}</select></label>` : t === 'table' ? `<label class="f">Region <select id="sr"><option value="">Whole world</option>${[...new Set(DB.countries.map(c => c.region).filter(r => r && r !== 'Antarctic' && r !== 'Antarctica'))].sort().map(r => `<option ${r === C.reg ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label><button class="btn" id="tcsv">Save table</button>` : `<select id="sy" aria-label="Statistic">${opts(C.a)}</select>${t === 'line' ? `<label class="f"><input type="checkbox" id="ix" ${C.idx ? 'checked' : ''}> Start everyone at 100</label>` : ''}`}
  ${needPick ? `<div class="pick">${S.cmp.map(i => `<span><i style="background:${color(i)}"></i>${esc(DB.by[i].n)}<button data-del="${i}" aria-label="Remove ${esc(DB.by[i].n)}">×</button></span>`).join('')}${S.cmp.length < 8 ? '<div class="addc"><input id="addc" placeholder="Add a country" autocomplete="off" aria-label="Add a country"><div hidden></div></div>' : '<small class="mut">8 is the limit</small>'}</div>` : ''}</div><div class="body"></div>`;
  const b = el.querySelector('.body'); if (t === 'table') table(b); else { const d = document.createElement('div'); if (t !== 'bar') d.className = 'tall'; b.append(d); const c = document.createElement('div'); d.append(c); d.style.cssText = 'max-width:1240px;margin:0 auto'; const nm = i => DB.indBy[i]?.name || ''; b.insertAdjacentHTML('afterbegin', `<h3 class="cnm">${esc(t === 'dot' ? `${nm(C.a)} and ${nm(C.b)}` : nm(C.a))}</h3>`); ({ line: lines, bar, dot })[t](c, b); }
}
async function lines(el) {
  const m = DB.indBy[C.a], s = await series(C.a); let R = S.cmp.map(i => ({ name: DB.by[i].n, color: color(i), pts: pts(s[i]) })).filter(r => r.pts.length); if (!R.length) { el.innerHTML = '<p class="none">No data for these countries</p>'; return; }
  if (R.every(r => r.pts.length < 2)) { C.note = 1; return bar(el, null, ''); }
  if (C.idx) { const y = Math.max(...R.map(r => r.pts[0][0])); R = R.map(r => { const b = r.pts.find(p => p[0] >= y)?.[1]; return { ...r, pts: b > 0 ? r.pts.filter(p => p[0] >= y).map(p => [p[0], p[1] / b * 100]) : [] }; }).filter(r => r.pts.length); }
  line(el, R, { src: m.src, unit: m.unit, name: m.name + (C.idx ? ' (first year = 100)' : ''), yfmt: C.idx ? v => Math.round(v).toLocaleString() : null }); el.insertAdjacentHTML('beforeend', `<p class="mut">Source: ${esc(m.src)}</p>`);
}
function bar(el, _, note) {
  const m = DB.indBy[C.a], R = S.cmp.map(i => ({ name: DB.by[i].n, v: val(C.a, i), color: color(i), note: DB.latest[C.a][i] ? `${DB.latest[C.a][i][1]} data, #${DB.ranks[C.a].r[i]} of ${DB.ranks[C.a].n}` : '' })), miss = R.filter(r => r.v == null).map(r => r.name), ok = R.filter(r => r.v != null).sort((a, b) => b.v - a.v);
  if (!ok.length) { el.innerHTML = '<p class="none">No data for these countries</p>'; return; } bars(el, ok, { src: m.src, unit: m.unit, name: m.name }); el.insertAdjacentHTML('beforeend', `<p class="mut" style="margin-top:10px">Source: ${esc(m.src)}${miss.length ? `. No data for ${esc(miss.join(', '))}` : ''}</p>`);
}
function dot(el) {
  const x = DB.indBy[C.b], y = DB.indBy[C.a], P = DB.countries.map(c => ({ id: c.id, name: c.n, x: val(C.b, c.id), y: val(C.a, c.id), size: val('pop', c.id), color: S.cmp.includes(c.id) ? color(c.id) : null })).filter(p => p.x != null && p.y != null); if (P.length < 3) { el.innerHTML = '<p class="none">Not enough data for this pair</p>'; return; }
  const log = k => { const v = P.map(p => p[k]).sort((a, b) => a - b); return v[0] > 0 && v.at(-1) / v[Math.floor(v.length / 2)] > 12; }, lx = log('x'), ly = log('y'); const f = (v, l) => l ? Math.log(v) : v, n = P.length, mx = P.reduce((s, p) => s + f(p.x, lx), 0) / n, my = P.reduce((s, p) => s + f(p.y, ly), 0) / n; let sxy = 0, sx = 0, sy = 0; for (const p of P) { const a = f(p.x, lx) - mx, b = f(p.y, ly) - my; sxy += a * b; sx += a * a; sy += b * b; } const r = sxy / Math.sqrt(sx * sy);
  scatter(el, P, { src: [...new Set([x.src, y.src])].join(', '), ux: x.unit, uy: y.unit, lx: x.name, ly: y.name, logx: lx, logy: ly, name: `${y.name} vs ${x.name}`, onpick: id => { if (S.cmp.includes(id)) S.cmp = S.cmp.filter(i => i !== id); else if (S.cmp.length < 8) S.cmp.push(id); draw(); } });
  el.insertAdjacentHTML('beforeend', `<p class="mut">Correlation ${r.toFixed(2)}. Bubble size is population.</p>`);
}
function rows() { const k = C.cols[C.sort]; return DB.countries.filter(c => (!C.reg || c.region === C.reg) && C.cols.some(i => val(i, c.id) != null)).sort((a, b) => { if (C.sort === -1) return a.n.localeCompare(b.n) * -C.dir; const x = val(k, a.id), y = val(k, b.id); return x == null ? 1 : y == null ? -1 : (x - y) * C.dir; }); }
function table(b) {
  const R = rows(); b.innerHTML = `<table class="rank"><thead><tr><th></th><th><button data-s="-1" class="${C.sort === -1 ? 'on' : ''}">Country</button></th>${C.cols.map((c, i) => `<th class="c${i}"><select data-col="${i}" aria-label="Column ${i + 1}">${opts(c)}</select><br><button data-s="${i}" class="${C.sort === i ? 'on' : ''}">${C.sort === i ? (C.dir < 0 ? 'Highest first ↓' : 'Lowest first ↑') : 'Sort by this'}</button></th>`).join('')}</tr></thead><tbody>${R.map((c, n) => `<tr data-iso="${c.id}" class="${S.cmp.includes(c.id) ? 'pk' : ''}"><td class="n">${n + 1}</td><td style="font:500 15px Barlow;text-align:left">${esc(c.n)}</td>${C.cols.map((k, i) => { const v = val(k, c.id); return `<td class="c${i}">${v == null ? '<span class="mut">No data</span>' : esc(fmt(v, DB.indBy[k].unit, 1))}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
}
document.addEventListener('click', async e => {
  const s = $('#sheet'); if (s.hidden || !s.contains(e.target)) return; const t = e.target.closest('button,tr[data-iso]'); if (!t) return; const d = t.dataset;
  if ('x' in d) { s.hidden = true; s.innerHTML = ''; sync(); } else if (d.ct) { C.tab = d.ct; draw(); } else if (d.del) { C.touched = 1; S.cmp = S.cmp.filter(i => i !== d.del); draw(); } else if (d.add) { C.touched = 1; S.cmp.push(d.add); draw(); $('#addc')?.focus(); }
  else if (d.s) { const n = +d.s; if (C.sort === n) C.dir *= -1; else { C.sort = n; C.dir = -1; } table(s.querySelector('.body')); } else if (d.iso) { s.hidden = true; openCountry(d.iso); } else if (t.id === 'tcsv') await gate('Spreadsheets come with Plus.') && save('Atlas Terminal countries.csv', csv([['Country', ...C.cols.map(c => DB.indBy[c].name)], ...rows().map(c => [c.n, ...C.cols.map(k => val(k, c.id))])]));
});
$('#sheet').addEventListener('change', e => { const v = e.target.value, id = e.target.id; if (id === 'sx') C.b = v; else if (id === 'sy') C.a = v; else if (id === 'sr') C.reg = v; else if (id === 'ix') C.idx = e.target.checked; else if (e.target.dataset.col) { C.cols[e.target.dataset.col] = v; } else return; draw(); });
$('#sheet').addEventListener('input', e => { if (e.target.id !== 'addc') return; const q = fold(e.target.value), d = e.target.nextElementSibling, by = f => DB.countries.filter(c => !S.cmp.includes(c.id)).map(c => [f(q, c.n, also('c', c.id)), c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 7).map(x => x[1]); let r = q ? by(score) : []; if (q && !r.length) r = by(near); d.hidden = !r.length; d.innerHTML = r.map(c => `<button data-add="${c.id}">${esc(c.n)}</button>`).join(''); });
$('#sheet').addEventListener('keydown', e => { if (e.target.id === 'addc' && e.key === 'Enter') e.target.nextElementSibling.querySelector('button')?.click(); });
