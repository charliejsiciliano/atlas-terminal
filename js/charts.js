// Small SVG charts: line, bars, columns, scatter. Each has hover, PNG and CSV.
import { esc, fmt, save, csv } from './data.js';
export const PAL = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const INK = '#e8edf2', MUT = '#93a0ae', GRID = 'rgba(160,185,210,.13)', FONT = 'Barlow, sans-serif';
export function ticks(a, b, n = 5) { if (a === b) { a -= 1; b += 1; } const s = (b - a) / n, m = 10 ** Math.floor(Math.log10(s)), k = [1, 2, 2.5, 5, 10].find(x => x * m >= s) * m, o = []; for (let v = Math.ceil(a / k - 1e-9) * k; v <= b + k * 1e-6; v += k) o.push(Math.abs(v) < k * 1e-9 ? 0 : v); return o; }
const logTicks = (a, b) => { const o = []; for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++) o.push(10 ** e); return o.filter(v => v >= a * .8 && v <= b * 1.25); };
let tip;
const showTip = (html, x, y) => { tip ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'tip' })); tip.innerHTML = html; tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x + 14 + w > innerWidth ? x - w - 12 : x + 14)) + 'px'; tip.style.top = Math.max(6, Math.min(innerHeight - h - 6, y - h / 2)) + 'px'; };
export const hideTip = () => { if (tip) tip.hidden = true; }; export { showTip };

function mount(el, draw, name, rows) {
  el.classList.add('chart'); el.innerHTML = '<div class="plot"></div>' + (name ? '<div class="dl"><button data-x="png">Save image</button><button data-x="csv">Save data</button></div>' : '');
  const box = el.firstChild, go = () => { if (box.clientWidth > 40) draw(box, box.clientWidth, box.clientHeight || 200); };
  el._ro?.disconnect(); const ro = el._ro = new ResizeObserver(go); ro.observe(box); go();
  if (name) el.querySelector('.dl').onclick = async e => {
    const k = e.target.dataset?.x; if (!k) return; const b = e.target, t = b.textContent; b.textContent = 'Saving';
    const ok = k === 'csv' ? await save(name + '.csv', csv(rows())) : await png(box.querySelector('svg'), name); b.textContent = ok ? 'Saved' : 'Not saved'; setTimeout(() => b.textContent = t, 1500);
  };
}
async function png(svg, name) {
  const s = svg.cloneNode(true), w = svg.clientWidth, h = svg.clientHeight; s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', w); s.setAttribute('height', h + 46);
  const wrap = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h + 46}"><rect width="100%" height="100%" fill="#0c1015"/><text x="14" y="26" fill="${INK}" font-family="Arial" font-size="15" font-weight="600">${esc(name)}</text><g transform="translate(0,38)">${s.innerHTML}</g><text x="${w - 8}" y="26" text-anchor="end" fill="${MUT}" font-family="Arial" font-size="11">Atlas Terminal</text></svg>`;
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(wrap); await im.decode(); const c = document.createElement('canvas'); c.width = w * 2; c.height = (h + 46) * 2; const x = c.getContext('2d'); x.scale(2, 2); x.drawImage(im, 0, 0); return save(name + '.png', await new Promise(r => c.toBlob(r, 'image/png')));
}
const T = (x, y, t, o = '') => `<text x="${x}" y="${y}" fill="${MUT}" font-family="${FONT}" font-size="12" ${o}>${esc(t)}</text>`;

// series: [{name,color,pts:[[x,y]]}]
export function line(el, S, { unit, name, zero = false, area = false, xfmt = String, labels = true, yfmt } = {}) {
  S = S.filter(s => s.pts.length); if (!S.length) { el.innerHTML = '<p class="none">No history for this one yet.</p>'; return; }
  const f = yfmt || (v => fmt(v, unit, true)), xs = [...new Set(S.flatMap(s => s.pts.map(p => p[0])))].sort((a, b) => a - b);
  mount(el, (box, W, H) => {
    let lo = Math.min(...S.flatMap(s => s.pts.map(p => p[1]))), hi = Math.max(...S.flatMap(s => s.pts.map(p => p[1]))); if (zero || (lo > 0 && lo < hi * .45)) lo = Math.min(0, lo); if (hi === lo) hi = lo + (Math.abs(lo) || 1) * .1;
    const tk = ticks(lo, hi, H < 170 ? 3 : 5); lo = Math.min(lo, tk[0]); hi = Math.max(hi, tk.at(-1));
    const L = 14 + Math.max(...tk.map(t => f(t).length)) * 6.3, end = labels && S.length > 1 && S.length <= 8 ? Math.min(W * .3, 24 + Math.max(...S.map(s => s.name.length)) * 7) : 20, B = 24, X = x => L + (xs.length < 2 ? .5 : (x - xs[0]) / (xs.at(-1) - xs[0])) * (W - L - end), Y = y => 10 + (hi - y) / (hi - lo) * (H - 10 - B);
    let g = tk.map(t => `<line x1="${L}" x2="${W - end}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t === 0 ? 'rgba(160,185,210,.4)' : GRID}"/>` + T(L - 7, Y(t) + 4, f(t), 'text-anchor="end"')).join('');
    const n = Math.max(2, Math.floor((W - L - end) / 74)), xt = xs[0] > 3000 ? xs.filter((_, i) => i % Math.ceil(xs.length / n) === 0) : ticks(xs[0], xs.at(-1), n).filter(v => Number.isInteger(v) && v >= xs[0]); g += xt.map(x => T(X(x), H - 6, xfmt(x), 'text-anchor="middle"')).join('');
    const ends = S.map((s, i) => ({ i, y: Y(s.pts.at(-1)[1]) })).sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14); const over = ends.at(-1).y - (H - B); if (over > 0) for (let i = ends.length - 1, m = H - B; i >= 0; i--) { ends[i].y = Math.min(ends[i].y, m); m = ends[i].y - 14; }
    S.forEach((s, i) => { const d = s.pts.map((p, j) => (j && !(xs[0] < 3000 && p[0] - s.pts[j - 1][0] > 6) ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(''); if (area) g += `<path d="${d}L${X(s.pts.at(-1)[0])} ${Y(lo)}L${X(s.pts[0][0])} ${Y(lo)}Z" fill="${s.color}" opacity=".13"/>`; g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`; const q = s.pts.at(-1); if (end <= 20) g += `<circle cx="${X(q[0])}" cy="${Y(q[1])}" r="3.5" fill="${s.color}"/>`; });
    if (end > 20) ends.forEach(e => { const s = S[e.i]; g += `<circle cx="${W - end + 11}" cy="${e.y}" r="4" fill="${s.color}"/><text x="${W - end + 19}" y="${e.y + 4}" fill="${INK}" font-family="${FONT}" font-size="12.5">${esc(s.name.length > 20 ? s.name.slice(0, 19) + '…' : s.name)}</text>`; });
    box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(name || 'Line chart')}">${g}<g class="hv"></g></svg>`;
    const svg = box.firstChild, hv = svg.querySelector('.hv');
    svg.onpointermove = e => { const r = svg.getBoundingClientRect(), mx = e.clientX - r.left; let x = xs[0]; for (const v of xs) if (Math.abs(X(v) - mx) < Math.abs(X(x) - mx)) x = v; const row = S.map(s => [s, s.pts.find(p => p[0] === x)]).filter(p => p[1]).sort((a, b) => b[1][1] - a[1][1]); hv.innerHTML = `<line x1="${X(x)}" x2="${X(x)}" y1="8" y2="${H - B}" stroke="rgba(200,220,240,.35)"/>` + row.map(([s, p]) => `<circle cx="${X(x)}" cy="${Y(p[1])}" r="4.5" fill="${s.color}" stroke="#0c1015" stroke-width="2"/>`).join(''); showTip(`<b>${esc(xfmt(x))}</b>` + row.map(([s, p]) => `<div><i style="background:${s.color}"></i>${S.length > 1 ? esc(s.name) + ' ' : ''}<em>${esc(yfmt ? yfmt(p[1]) : fmt(p[1], unit))}</em></div>`).join(''), e.clientX, e.clientY); };
    svg.onpointerleave = () => { hv.innerHTML = ''; hideTip(); };
  }, name, () => [['Year', ...S.map(s => s.name)], ...xs.map(x => [xfmt(x), ...S.map(s => s.pts.find(p => p[0] === x)?.[1])])]);
}
// rows: [{name,v,color,note}] horizontal
export function bars(el, rows, { unit, name, onpick } = {}) {
  const lo = Math.min(0, ...rows.map(r => r.v)), hi = Math.max(0, ...rows.map(r => r.v)) || 1;
  el.style.setProperty('--rows', rows.length);
  mount(el, (box, W) => {
    const rh = 38, H = rows.length * rh + 8, L = Math.min(W * .32, 14 + Math.max(...rows.map(r => r.name.length)) * 7.4), Rr = 92, X = v => L + (v - lo) / (hi - lo) * (W - L - Rr); box.style.height = H + 'px';
    box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(name)}"><line x1="${X(0)}" x2="${X(0)}" y1="0" y2="${H - 4}" stroke="rgba(160,185,210,.4)"/>${rows.map((r, i) => { const y = i * rh + 8, a = X(Math.min(0, r.v)), w = Math.max(2, Math.abs(X(r.v) - X(0))); return `<g data-i="${i}"><rect x="0" y="${y - 6}" width="${W}" height="${rh}" fill="transparent"/><text x="${L - 10}" y="${y + 16}" text-anchor="end" fill="${INK}" font-family="${FONT}" font-size="14">${esc(r.name)}</text><rect x="${a}" y="${y}" width="${w}" height="22" rx="4" fill="${r.color}"/><rect x="${r.v < 0 ? a + w - Math.min(4, w) : a}" y="${y}" width="${Math.min(4, w)}" height="22" fill="${r.color}"/><text x="${(r.v < 0 ? X(0) : a + w) + 8}" y="${y + 16}" fill="${INK}" font-family="${FONT}" font-size="14" font-weight="600">${esc(fmt(r.v, unit, true))}</text></g>`; }).join('')}</svg>`;
    box.firstChild.onpointermove = e => { const g = e.target.closest('g[data-i]'); if (!g) return; const r = rows[g.dataset.i]; showTip(`<b>${esc(r.name)}</b><div><em>${esc(fmt(r.v, unit))}</em></div>${r.note ? `<small>${esc(r.note)}</small>` : ''}`, e.clientX, e.clientY); }; box.firstChild.onpointerleave = hideTip;
  }, name, () => [['Country', name], ...rows.map(r => [r.name, r.v])]);
}
export function columns(el, xs, ys, { yfmt = String, color = PAL[0], hot = -1, hotColor = PAL[1] } = {}) {
  mount(el, (box, W, H) => {
    const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys) || 1, pad = lo < 0 ? 20 : 0, st = (W - 20) / xs.length, bw = Math.min(46, st - 8), X = i => 10 + (i + .5) * st, Y = v => H - 24 - pad - (v - lo) / (hi - lo) * (H - 46 - pad), z = Y(0);
    const all = st > 50, mx = ys.indexOf(Math.max(...ys)), mn = ys.indexOf(Math.min(...ys)), lab = i => all || i === ys.length - 1 || (i === mx && i !== ys.length - 2) || (lo < 0 && i === mn && i !== ys.length - 2);
    box.innerHTML = `<svg width="${W}" height="${H}" role="img"><line x1="10" x2="${W - 10}" y1="${z}" y2="${z}" stroke="rgba(160,185,210,.35)"/>${xs.map((x, i) => { const v = ys[i], y = Math.min(z, Y(v)), h = Math.max(1, Math.abs(Y(v) - z)), c = i === hot ? hotColor : color, q = Math.min(5, h); return `<g data-i="${i}"><rect x="${X(i) - st / 2}" y="0" width="${st}" height="${H}" fill="transparent"/><rect x="${X(i) - bw / 2}" y="${y}" width="${bw}" height="${h}" rx="${Math.min(4, h / 2)}" fill="${c}"/><rect x="${X(i) - bw / 2}" y="${v < 0 ? z : z - q}" width="${bw}" height="${q}" fill="${c}"/>${lab(i) ? `<text x="${X(i)}" y="${v < 0 ? y + h + 14 : y - 6}" text-anchor="middle" fill="${INK}" font-family="${FONT}" font-size="13" font-weight="600">${esc(yfmt(v))}</text>` : ''}${st > 34 || (xs.length - 1 - i) % 2 === 0 ? T(X(i), H - 5, x, 'text-anchor="middle"') : ''}</g>`; }).join('')}</svg>`;
    box.firstChild.onpointermove = e => { const g = e.target.closest('g[data-i]'); if (g) showTip(`<b>${esc(String(xs[g.dataset.i]))}</b><div><em>${esc(yfmt(ys[g.dataset.i]))}</em></div>`, e.clientX, e.clientY); }; box.firstChild.onpointerleave = hideTip;
  });
}
// pts: [{id,name,x,y,size,color}]
export function scatter(el, P, { ux, uy, lx, ly, logx, logy, name, onpick }) {
  mount(el, (box, W, H) => {
    const ax = (k, log) => { const v = P.map(p => p[k]); let a = Math.min(...v), b = Math.max(...v); if (log) return [a * .8, b * 1.25, logTicks(a, b)]; const pad = (b - a) * .04 || 1, tk = ticks(a, b, 5); return [a - pad, b + pad, tk]; };
    const [x0, x1, tx] = ax('x', logx), [y0, y1, ty] = ax('y', logy), L = 16 + Math.max(...ty.map(t => fmt(t, uy, true).length)) * 6.3, B = 42, l = Math.log;
    const X = v => L + (logx ? (l(v) - l(x0)) / (l(x1) - l(x0)) : (v - x0) / (x1 - x0)) * (W - L - 12), Y = v => 22 + (1 - (logy ? (l(v) - l(y0)) / (l(y1) - l(y0)) : (v - y0) / (y1 - y0))) * (H - 22 - B), ms = Math.max(...P.map(p => p.size || 0)) || 1, r = p => 3.5 + Math.sqrt((p.size || 0) / ms) * 26;
    P.sort((a, b) => (!!a.color - !!b.color) || (b.size || 0) - (a.size || 0));
    let g = ty.map(t => `<line x1="${L}" x2="${W - 12}" y1="${Y(t)}" y2="${Y(t)}" stroke="${GRID}"/>` + T(L - 7, Y(t) + 4, fmt(t, uy, true), 'text-anchor="end"')).join('') + tx.map(t => `<line y1="22" y2="${H - B}" x1="${X(t)}" x2="${X(t)}" stroke="${GRID}"/>` + T(X(t), H - B + 17, fmt(t, ux, true), 'text-anchor="middle"')).join('') + T(L, 12, ly + (logy ? ' (log scale)' : '')) + T(W - 12, H - 6, lx + (logx ? ' (log scale)' : ''), 'text-anchor="end"');
    g += P.map((p, i) => `<circle data-i="${i}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${r(p).toFixed(1)}" fill="${p.color || '#7f93a8'}" fill-opacity="${p.color ? .85 : .34}" stroke="#0c1015" stroke-width="1.5"/>`).join('');
    g += P.filter(p => p.color).map(p => `<text x="${X(p.x)}" y="${Y(p.y) - r(p) - 5}" text-anchor="middle" fill="${INK}" stroke="#0c1015" stroke-width="3" paint-order="stroke" font-family="${FONT}" font-size="13" font-weight="600">${esc(p.name)}</text>`).join('');
    box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(name)}">${g}</svg>`; const s = box.firstChild;
    s.onpointermove = e => { const R = s.getBoundingClientRect(), mx = e.clientX - R.left, my = e.clientY - R.top; let b = null, bd = 26; for (const p of P) { const d = Math.hypot(X(p.x) - mx, Y(p.y) - my) - r(p) * .6; if (d < bd) { bd = d; b = p; } } s._p = b; if (b) showTip(`<b>${esc(b.name)}</b><div>${esc(lx)} <em>${esc(fmt(b.x, ux))}</em></div><div>${esc(ly)} <em>${esc(fmt(b.y, uy))}</em></div>`, e.clientX, e.clientY); else hideTip(); }; s.onpointerleave = hideTip; s.onclick = () => s._p && onpick?.(s._p.id);
  }, name, () => [['Country', lx, ly], ...P.map(p => [p.name, p.x, p.y])]);
}
