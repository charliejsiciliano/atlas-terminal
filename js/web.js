// Connections: every country's main trade partners and S&P 500 company links, drawn all at once.
import { $, esc, load, DB } from './data.js';
import { arc } from './globe.js';
import { S, G } from './app.js';
import { say } from './sound.js';
const COL = { trade: [.16, .52, 1], co: [1, .55, .1] }, W = { trade: null, co: null, hot: 0 };
export const web = { on: false, trade: true, co: true };
const spot = i => { const c = DB.by[i]; return c && (c.capll || c.lab); }, far = (a, b) => a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > .6;
async function build() {
  if (W.trade) return; const T = new Map(), add = (a, b) => { const p = spot(a), q = spot(b); if (far(p, q)) T.set(a + b, { a, b, s: arc(p, q, .24, 30) }); };
  for (const c of DB.countries) { for (const [p] of c.xp || []) add(c.id, p); for (const [p] of c.mp || []) add(p, c.id); } W.trade = [...T.values()];
  W.co = []; for (const [t, lo, la, home, isos, pts] of await load('data/x/web.json')) { for (const i of isos) { const q = spot(i); if (far([lo, la], q)) W.co.push({ t, a: home, b: i, s: arc([lo, la], q, .3, 30) }); } for (const [x, y, iso] of pts) if (far([lo, la], [x, y])) W.co.push({ t, a: home, b: iso, s: arc([x, y], [lo, la], .22, 30) }); }
}
const showing = () => web.on && !S.mode && !document.body.classList.contains('open');
export function syncWeb() { // hidden while a panel is open, back when it closes
  const v = showing(); for (const k of ['trade', 'co']) { const l = G.lines.get('web' + k); if (l) l.show = v && web[k]; } if (!v) hotOff(); G.lights = S.mode ? .38 : v ? .42 : 1; G.dirty = true;
}
function hotOff() { W.hot = 0; G.removeLines('wh1'); G.removeLines('wh2'); }
export function drawWeb() {
  const el = $('#web'); el.classList.toggle('on', web.on); el.innerHTML = web.on ? `<button data-wk="trade" class="${web.trade ? 'on' : ''}" aria-pressed="${web.trade}" style="--c:#40a8ff"><i></i><span>Trade<span class="lg"> between countries</span></span></button><button data-wk="co" class="${web.co ? 'on' : ''}" aria-pressed="${web.co}" style="--c:#ffa833"><i></i><span>S&P 500<span class="lg"> companies</span></span></button><button class="i" data-winfo aria-label="What are these lines?">i</button><button class="wx" data-web aria-label="Turn connections off">×</button>` : '<button data-web>Show connections</button>';
}
export async function toggleWeb() {
  web.on = !web.on; drawWeb(); say(web.on ? 'web' : 'off'); $('#hint').style.opacity = 0;
  if (!web.on) { for (const k of ['webtrade', 'webco']) G.removeLines(k); return syncWeb(); }
  try { await build(); } catch { web.on = false; W.trade = null; drawWeb(); syncWeb(); return; } if (!web.on) return;
  const thin = () => innerWidth > 760 ? 1 : .6, dim = c => () => [...c, W.hot ? .09 : innerWidth > 760 ? .5 : .34]; G.addLines('webtrade', W.trade.map(x => x.s), { raw: 1, color: dim(COL.trade), width: thin, flow: 1, phase: 1, z: 6 }); G.addLines('webco', W.co.map(x => x.s), { raw: 1, color: dim(COL.co), width: thin, flow: 1, phase: 1, z: 7 }); syncWeb();
  if (G.alt < 9) G.flyTo(G.lon, 20, G.homeAlt() * 1.16, 1500); setTimeout(() => { if (web.on && S.view.autospin && !G.drag) G.spin = true; }, 1600);
}
export function webKey(k) { web[k] = !web[k]; say(web[k] ? 'on' : 'off'); if (W.hot) hotOff(); drawWeb(); syncWeb(); }
export function webHover(iso) { // light up one country's lines; returns its tooltip
  if (!showing() || !W.trade) return null; if (iso !== W.hot) { hotOff(); if (iso) { const m = x => x.a === iso || x.b === iso, t = web.trade ? W.trade.filter(m) : [], c = web.co ? W.co.filter(m) : []; W.hot = iso; W.n = [t.length, new Set(c.map(x => x.t)).size]; if (t.length) G.addLines('wh1', t.map(x => x.s), { raw: 1, color: [...COL.trade, 1], width: 1.7, flow: 1, phase: 1, z: 8 }); if (c.length) G.addLines('wh2', c.map(x => x.s), { raw: 1, color: [...COL.co, .8], width: 1.3, flow: 1, phase: 1, z: 9 }); } G.dirty = true; }
  if (!iso) return null; const c = DB.by[iso], p = (c.xp || []).slice(0, 3).map(x => DB.by[x[0]]?.n).filter(Boolean); return `<b>${esc(c.n)}</b>${web.trade ? `<div>Main trade links <em>${W.n[0]}</em></div>` : ''}${web.co && W.n[1] ? `<div>S&P 500 companies linked <em>${W.n[1]}</em></div>` : ''}${web.trade && p.length ? `<small>Sells most to ${esc(p.join(', '))}</small>` : ''}`;
}
export const WEBINFO = '<b>What the lines show</b><div>Blue: each country\'s top 5 buyers and sellers. Light moves from seller to buyer.</div><div>Orange: S&P 500 companies, from headquarters to the 3 foreign countries where they have the most legal entities, plus the suppliers and customers they name.</div><small>Point at a country to light up its lines.</small>';
