// How maps share the globe: one map colors the land, and every other one gets its own kind of mark in a color that stands apart.
import { CAT, RAMP } from './colors.js';
const SURF = { terrain: ['#3a6842', '#74864e', '#aa9860', '#a4784e', '#8a624e', '#fafafa'], greenery: ['#968468', '#807c48', '#6c983e', '#389636', '#187a30'], climate: ['#149a55', '#d64830', '#ecaa46', '#a6d65c', '#f0e04a', '#3f7fd0', '#a6b0b8', '#e2e8ee'] };
export const CLIMATE = [['Tropical', '#149a55'], ['Desert', '#d64830'], ['Semi-dry', '#ecaa46'], ['Mild', '#a6d65c'], ['Dry summer', '#f0e04a'], ['Cold winter', '#3f7fd0'], ['Tundra', '#a6b0b8'], ['Ice', '#e2e8ee']];
const FIRST = { // each one's color on plain Earth, then what it may turn into over a map it would blend with
  rivers: ['#4c9eff', '#ffffff', '#2fe0c0'], plates: ['#ff7a42', '#ffd23f', '#ff6fb5', '#ffffff'], lanes: ['#8cebe0', '#ffffff', '#ffd23f', '#b69cff', '#ff8a3d'], cables: ['#bf9eff', '#ff6fb5', '#ffffff'],
  airports: ['#ffedb2', '#57b6ff', '#ff6fb5'], ports: ['#59d9d1', '#ffd23f', '#ff8a3d'], conflicts: ['#ff5a4a', '#ffffff', '#ffd23f'], chokepoints: ['#ffab3d', '#ffffff', '#57b6ff'],
};
const PLAIN = ['plants', 'oceans']; // these carry their own key or no color at all
const POOL = ['#ff8a3d', '#ffffff', '#ffd23f', '#ff6fb5', '#2fe0c0', '#b69cff', '#8dff7a', '#57b6ff', '#ff5a4a'];
const lab = new Map(), oklab = h => { if (lab.has(h)) return lab.get(h); const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }), l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b), o = [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; lab.set(h, o); return o; };
export const apart = (a, b) => { const p = oklab(a), q = oklab(b); return Math.hypot((p[0] - q[0]) * .8, (p[1] - q[1]) * 1.6, (p[2] - q[2]) * 1.6); }; // hue counts for more than brightness
const least = (c, L) => L.reduce((m, x) => Math.min(m, apart(c, x)), 9);
// act: what is on, in order. kind(id): data, surf, group or over. Returns what colors the land, and a color for everything else.
export function plan(act, kind, meta, groupFill) {
  const surf = act.find(a => kind(a.id) === 'surf'), data = act.filter(a => kind(a.id) === 'data'), groups = act.filter(a => kind(a.id) === 'group'), land = surf || data[0] || null, color = {};
  let under = surf ? SURF[surf.id] : land ? CAT[land.id]?.map(c => c[1]) || (meta(land.id).scale === 'd' ? RAMP.div : land.id === 'rain' ? RAMP.rain : RAMP[meta(land.id).cat]) : []; const used = [];
  if (!land && groups.length) { Object.assign(color, groupFill()); under = Object.values(color); } // alone, alliances color the land themselves
  for (const a of act) {
    if (a === land || color[a.id] || PLAIN.includes(a.id) || (kind(a.id) === 'data' && CAT[a.id])) continue; const list = FIRST[a.id] || [...(land || !meta(a.id).color ? [] : [meta(a.id).color]), ...POOL];
    const how = c => Math.min(least(c, under), least(c, used) * .72); let c = FIRST[a.id] && how(list[0]) > .17 ? list[0] : null; if (!c) c = list.map((p, i) => [Math.min(how(p), .3) - i * .006, p]).sort((x, y) => y[0] - x[0])[0][1];
    used.push(c); color[a.id] = c;
  }
  return { land: land?.id || null, surf: surf?.id || null, color, marks: data.filter(a => a !== land), groups, filled: !!land };
}
