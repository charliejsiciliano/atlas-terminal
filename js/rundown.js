// The daily rundown: the day's five biggest stories, about a minute, with the globe flying between them. Free. Your own version is part of Plus.
import { $, esc, DB } from './data.js';
import { G, S, closePanel, glow, setMaps } from './app.js';
import { live } from './live.js';
import { A } from './account.js';
import { gate, modal } from './plus.js';
import { headline, top, yours } from './brief.js';
import { exposed } from './folio.js';
import { KIND } from './events.js';
import { play, stage, step, stop } from './stage.js';
const pc = v => v >= 10 ? Math.round(v) + '%' : v.toFixed(1) + '%', today = () => new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
let kept = null; // the maps that were on before it started
const pins = L => (c, g, P, text, dot) => { S.hits = []; const at = stage()?.at ?? 0; L.forEach((s, i) => { const col = KIND[s.cat][1], me = i === at, ph = (g.time * .5) % 1; for (const q of me ? s.places : [[s.lon, s.lat]]) { const p = P(q[0], q[1]); if (!p) continue; c.lineWidth = 2; if (me) { c.globalAlpha = 1 - ph; dot(c, p[0], p[1], 9 + ph * 22, null, col); } c.globalAlpha = me ? .7 : .3; dot(c, p[0], p[1], me ? 9 : 5, col); c.globalAlpha = 1; if (me) dot(c, p[0], p[1], 3, '#fff'); } }); };
export function stops(L, mine, tall = innerWidth < innerHeight) {
  return L.map((s, i) => { const e = DB.by[s.iso]?.ext || 10, near = s.rough ? Math.max(.75, Math.min(1.9, e / 24)) : Math.max(.55, Math.min(1.5, e / 30)); return { c: [s.lon, s.lat + near * (G.fix ? tall ? -2.5 : -4 : tall ? -9 : -5), near], s: 11, fly: 2100, t: headline(s), n: s.text, over: `<i style="background:${KIND[s.cat][1]}"></i>${mine ? `${esc(s.place)}, ${pc(s.v)} of ${s.book ? esc(s.book) : 'your portfolio'}` : esc([KIND[s.cat][0], s.name ? s.place : ''].filter(Boolean).join(', '))}`, plain: mine ? `${s.place}, ${pc(s.v)} of ${s.book || 'your portfolio'}` : [KIND[s.cat][0], s.name ? s.place : ''].filter(Boolean).join(', '), col: KIND[s.cat][1], src: `${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.src)}</a>. ` : ''}${s.src === 'USGS' ? '' : 'Text from Wikipedia, CC BY-SA'}`, credit: `${s.src && s.src !== 'Wikipedia' ? s.src + '. ' : ''}${s.src === 'USGS' ? '' : 'Text from Wikipedia, CC BY-SA'}`, go: () => glow(s.iso) }; });
}
export function dress(L) { closePanel(); kept = kept || S.act.map(a => ({ id: a.id, year: a.year })); if (S.act.length) setMaps([]); S.mode = 'events'; S.pins = pins(L); G.pulse = true; } // a clean globe with only the stories on it
export function undress() { S.mode = 'events'; closePanel(); if (kept?.length) setMaps(kept); kept = null; G.flyTo(G.lon, Math.max(-20, Math.min(30, G.lat)), G.homeAlt(), 1400); }
async function run(get, mine) {
  const b = $('#today'); b?.classList.add('busy'); let L; try { L = await get(); } catch { modal(`<h2>The news did not load</h2><p>${live ? 'It comes straight from Wikipedia. Check your connection and try again in a minute.' : 'It runs on the published site.'}</p><div class="acts"><button class="btn go" data-mx>OK</button></div>`); return; } finally { b?.classList.remove('busy'); }
  if (!L.length) return modal(`<h2>Nothing to report</h2><p>${mine ? 'No big stories in the last three days from the countries your holdings depend on.' : 'No stories yet today.'}</p><div class="acts"><button class="btn go" data-mx>OK</button></div>`); if (stage() && !['live', 'tour'].includes(stage().kind)) return; dress(L); let over = false;
  play({ kind: 'rundown', auto: true, title: `${mine ? 'Your rundown' : 'Today'}<span>${today()}</span>`, stops: stops(L, mine), L, mine, end: undress, press: k => { if (k === 'again') { stop(true); run(get, mine); } else if (k === 'mine') { stop(); myRundown(); } else if (k === 'film') { stop(); import('./film.js').then(m => m.filmRundown(L, mine)); } },
    done: () => { if (over) return stop(); over = true; const T = stage(), cap = $('#stage .cap'); T.auto = false; cap.classList.remove('in'); G.flyTo(G.lon, 18, G.homeAlt(), 1800); cap.innerHTML = `<h2>${mine ? 'That is your portfolio today' : 'That is the world today'}</h2><div class="acts">${mine ? '' : '<button class="btn go" data-s="mine">See yours</button>'}<button class="btn" data-s="again">Play again</button><button class="btn" data-s="film">Save video</button><button class="btn" data-s="out">Done</button></div>`; requestAnimationFrame(() => cap.classList.add('in')); } });
}
export const rundown = () => run(() => top(5));
export async function myRundown() {
  if (!await gate('Your own rundown comes with Plus. It only covers places your holdings depend on.')) return; const E = await exposed().catch(() => null); if (!E) return modal('<h2>Add what you own first</h2><p>Your rundown follows the countries your holdings depend on.</p><div class="acts"><button class="btn go" data-go="portfolio" data-mx>Open Portfolio</button></div>'); return run(() => yours(E, 5), true);
}
export function startToday() { const b = document.createElement('button'); b.id = 'today'; b.dataset.do = 'today'; b.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M7 4.500l13 7.500-13 7.500z"/></svg><span>Today in 60 seconds</span>'; b.setAttribute('aria-label', "Play today's rundown"); document.body.append(b); }
