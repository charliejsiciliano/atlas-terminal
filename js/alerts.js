// Portfolio alerts: news from countries the holdings depend on. Shown on the site only. Part of Plus.
import { $, esc, DB } from './data.js';
import { A, onAccount } from './account.js';
import { gate } from './plus.js';
import { exposed, onFolio } from './folio.js';
import { ago, live } from './live.js';
import { headline, yours } from './brief.js';
import { KIND } from './events.js';
import { G, S } from './app.js';
import { myRundown } from './rundown.js';
const KEY = 'atlas-alerts', N = { list: [], at: 0, bad: false, min: 2, seen: [], busy: null }; try { const o = JSON.parse(localStorage.getItem(KEY)); N.min = [1, 2, 5, 10].includes(o?.min) ? o.min : 2; N.seen = Array.isArray(o?.seen) ? o.seen : []; } catch { }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ min: N.min, seen: N.seen.slice(-200) })); } catch { } }, pc = v => v >= 10 ? Math.round(v) + '%' : v.toFixed(1) + '%';
export const alerts = () => N.list, unread = () => A.in && A.plus ? N.list.filter(s => !N.seen.includes(s.key)).length : 0;
export const seen = () => { for (const s of N.list) if (!N.seen.includes(s.key)) N.seen.push(s.key); store(); badge(); };
export function badge() { const b = document.querySelector('[data-go="portfolio"]'), n = unread(); if (!b) return; b.classList.toggle('ping', n > 0); b.setAttribute('aria-label', n ? `Portfolio, ${n} new alert${n > 1 ? 's' : ''}` : 'Portfolio'); }
export function refresh() { return N.busy ||= (async () => { try { if (!A.in || !A.plus || !live) { N.list = []; return; } const E = await exposed(); N.list = E ? await yours(E, 12, N.min) : []; N.at = Date.now(); N.bad = false; } catch { N.bad = true; } finally { N.busy = null; badge(); } })(); }
export async function alertsTab(b) {
  if (!A.in || !A.plus) { b.innerHTML = '<p>Get told when something happens in a country your holdings depend on.</p><button class="btn go" data-al="plus">Turn on alerts</button>'; b.onclick = e => { if (e.target.closest('[data-al]')) gate('Alerts come with Plus.'); }; return; }
  const E = await exposed(); if (!E) { b.innerHTML = '<p>Add what you own first. Alerts watch the countries it depends on.</p><button class="btn go" data-ft="hold">Add holdings</button>'; return; }
  const draw = () => { if (!b.isConnected) return; const L = N.list, was = new Set(N.seen);
    b.innerHTML = `${L.length ? '<button class="btn go wide" data-al="play">Play my rundown</button>' : ''}${L.map((s, i) => `<button class="al" data-al="${i}" style="--c:${KIND[s.cat][1]}"><i></i><span><b>${esc(headline(s))}${was.has(s.key) ? '' : '<em>New</em>'}</b><small>${esc(s.place)}, ${pc(s.v)} of ${s.book ? esc(s.book) : 'your portfolio'}</small><span>${esc(s.text)}</span></span></button>`).join('') || `<p>${N.bad ? 'The news feed did not load. Try again in a minute.' : N.at ? `Nothing new in the last three days in countries that make up ${N.min}% or more of your portfolio.` : live ? 'Loading' : 'Alerts run on the published site.'}</p>`}<label class="f alm">Watch countries at <select data-alm aria-label="Smallest share to watch">${[1, 2, 5, 10].map(v => `<option value="${v}" ${v === N.min ? 'selected' : ''}>${v}%</option>`).join('')}</select> or more</label><p class="mut fn">Looks at news from the last three days each time you open the site. US politics is left out. Not investment advice.</p><div class="srcs">Wikipedia (CC BY-SA), USGS</div>`; seen();
    b.querySelector('[data-alm]').onchange = async e => { N.min = +e.target.value; store(); await refresh(); draw(); }; };
  b.onclick = e => { const x = e.target.closest('[data-al]')?.dataset.al; if (x == null) return; if (x === 'play') return myRundown(); const s = N.list[x]; if (s) { G.flyTo(s.lon, Math.max(-60, Math.min(66, s.lat)), s.rough ? 1.1 : .7, 1200); b.querySelectorAll('.al').forEach((q, i) => q.classList.toggle('on', i === +x)); } };
  if (N.at && Date.now() - N.at < 6e5) return draw(); if (!N.at) draw(); await refresh(); draw();
}
export function startAlerts() { let t = 0; const soon = (ms = 1500) => { clearTimeout(t); t = setTimeout(refresh, ms); }; onFolio(() => { N.at = 0; soon(); }); onAccount(() => { if (A.in && A.plus && !N.at) soon(4000); else badge(); }); setInterval(() => { if (document.visibilityState === 'visible' && A.in && A.plus) refresh(); }, 12e5); }
