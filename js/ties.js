// The lines a country's page shows: who it sells to, who it buys from, and the large US-listed companies tied to it.
import { esc, load, DB } from './data.js';
import { arc } from './globe.js';
import { PAL } from './charts.js';
import { S, G } from './app.js';
const rgba = (h, a = 1) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).concat(a);
const KINDS = { xp: ['Sells to', PAL[0]], mp: ['Buys from', PAL[1]], co: ['Companies', PAL[6]] }, off = {}, T = { iso: null, n: 0, list: [], segs: [], dots: [] };
const spot = i => { const c = DB.by[i]; return c && (c.capll || c.lab); }, far = (a, b) => a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > .6;
const wipe = () => { for (const k of ['xp', 'mp', 'co']) G.removeLines('tie' + k); G.removePoints('ties'); };
export function clearTies() { T.iso = null; wipe(); }
export function tieBox(c) { // one button per kind of line, to turn it on or off
  const n = { xp: c.xp?.length, mp: c.mp?.length, co: T.iso === c.id ? T.n : 0 }; return `<div class="lays two three">${Object.entries(KINDS).filter(([k]) => k === 'co' || n[k]).map(([k, [name, col]]) => `<button class="lay ${off[k] ? '' : 'on'}" data-tie="${k}" aria-pressed="${!off[k]}" ${k === 'co' && !n.co ? 'hidden' : ''}><i style="background:${col}"></i><span>${name}</span><b>${n[k] || ''}</b></button>`).join('')}</div>`;
}
export const tieStage = () => T.iso && T.iso === S.sel && !S.mode ? Object.entries(KINDS).filter(([k]) => !off[k] && (k === 'co' ? T.n : DB.by[T.iso][k]?.length)).map(([, x]) => x) : []; // what the colors mean, for the stage
export function tieKey(k, b) { off[k] = !off[k]; b.classList.toggle('on', !off[k]); b.setAttribute('aria-pressed', !off[k]); draw(); }
function draw() {
  wipe(); const c = DB.by[T.iso]; if (!c) return; const A = spot(c.id), dots = [], end = (p, k, s) => dots.push([p[0], p[1], rgba(KINDS[k][1], 1), s]);
  for (const [k, lift] of [['xp', .13], ['mp', .22]]) if (!off[k] && c[k]) { const L = c[k].filter(p => far(A, spot(p[0]))); if (!L.length) continue; G.addLines('tie' + k, L.map(p => k === 'xp' ? arc(A, spot(p[0]), lift) : arc(spot(p[0]), A, lift)), { raw: 1, color: rgba(KINDS[k][1]), width: 2.2, flow: 1.4, z: 6 }); L.forEach(p => end(spot(p[0]), k, 5)); }
  if (!off.co && T.segs.length) { const n = T.segs.length; G.addLines('tieco', T.segs, { raw: 1, color: rgba(KINDS.co[1], n > 45 ? Math.max(.2, .8 - n / 400) : .85), width: n > 45 ? 1 : 1.5, flow: 1.4, phase: 1, z: 5 }); T.dots.forEach(p => end(p, 'co', 3.2)); }
  if (dots.length) G.addPoints('ties', dots); G.dirty = true;
}
export async function ties(c) { // T.list: [ticker, name, is it based here], biggest first
  if (T.iso === c.id) return; Object.assign(T, { iso: c.id, n: 0, list: [], segs: [], dots: [] }); draw(); let W, N; try { [W, N] = await Promise.all([load('data/x/web.json'), load('data/x/companies.json')]); } catch { return; } if (T.iso !== c.id) return;
  const me = spot(c.id), seen = new Set(), hit = new Map(), add = (from, to, dot, lift) => { if (!far(from, to)) return; const k = [...from, ...to].map(v => Math.round(v * 2)).join(); if (seen.has(k)) return; seen.add(k); T.segs.push(arc(from, to, lift, 30)); const d = 'd' + dot.map(v => Math.round(v * 2)).join(); if (!seen.has(d)) { seen.add(d); T.dots.push(dot); } };
  for (const [t, lo, la, home, isos, pts] of W) {
    const H = [lo, la]; if (home === c.id) { hit.set(t, true); for (const i of isos) if (spot(i)) add(H, spot(i), spot(i), .3); for (const [x, y] of pts) add([x, y], H, [x, y], .22); }
    else { if (isos.includes(c.id)) { hit.set(t, false); add(H, me, H, .3); } for (const [x, y, i] of pts) if (i === c.id) { hit.set(t, false); add([x, y], H, H, .22); } }
  }
  for (const n of N) if (n[4]?.[2] === c.id) hit.set(n[0], true); T.list = N.filter(n => hit.has(n[0])).sort((a, b) => (b[5] || 0) - (a[5] || 0)).map(n => [n[0], n[1], hit.get(n[0])]); T.n = T.list.length; draw();
  const b = document.querySelector('#panel [data-tie=co]'); if (b && T.n) { b.hidden = false; b.querySelector('b').textContent = T.n; } const l = document.querySelector('#panel .tco'); if (l) l.innerHTML = tieList(c);
}
export function tieList(c) { // the companies behind the lines, on the Trade tab
  if (T.iso !== c.id || !T.n) return ''; const row = ([t, n]) => `<button class="site" data-co="${t}"><i style="background:${KINDS.co[1]}"></i><span>${esc(n)}</span></button>`, A = T.list.filter(x => x[2]), B = T.list.filter(x => !x[2]), box = (h, L) => L.length ? `<details><summary>${h} (${L.length})</summary>${L.slice(0, 60).map(row).join('')}${L.length > 60 ? `<p class="mut" style="margin-top:8px">The 60 biggest by sales. Search finds the rest.</p>` : ''}</details>` : '';
  return `<h3>Large US-listed companies</h3>${box('Based here', A)}${box('Tied to it from abroad', B)}<p class="mut" style="margin-top:8px">Tied means it is one of the company's main foreign countries, or home to a key supplier or customer. Sources are on each company's page.</p>`;
}
