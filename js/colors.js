// Colors for the maps: which shade each value gets.
import { DB, val } from './data.js';
export const RAMP = {
  economy: ['#123a73', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#bddafb'], people: ['#3b2a78', '#4f3aa0', '#6a4fc6', '#8469de', '#a18cec', '#bfb0f5', '#d6cdf9'],
  politics: ['#5f1c1a', '#8a2825', '#b43833', '#da5450', '#ea7d78', '#f3a9a5', '#f8c8c5'], nature: ['#0d4227', '#12603a', '#1a804a', '#2f9f60', '#62ba84', '#97d3ac', '#bfe6cc'],
  resources: ['#59300a', '#7c450c', '#a55e0f', '#c87a1a', '#e29b42', '#efbf80', '#f6d6ab'], rain: ['#4a3f2a', '#4d5a52', '#3c6f7e', '#2f86ad', '#4aa3d4', '#86c4e8', '#b9e0f4'], div: ['#c93f40', '#e0817d', '#a58482', '#6f7a86', '#6fa3da', '#338ced', '#a8d0fb'],
};
export const LOOK = { ramp: null }; // a different color for the picture being exported
export const CAT = {
  rating: [['AAA to AA-', '#2e8bea'], ['A range', '#59b7b0'], ['BBB range', '#9bbf5a'], ['BB range', '#e0b040'], ['B range', '#e3803a'], ['CCC or default', '#cf4444']], regime: [['Closed autocracy', '#a63237'], ['Electoral autocracy', '#e08a52'], ['Electoral democracy', '#79b4e8'], ['Liberal democracy', '#2370cd']],
  govtype: [['Presidential republic', '#338ced'], ['Parliamentary republic', '#00a888'], ['Semi-presidential republic', '#6f7fe0'], ['Constitutional monarchy', '#d28e05'], ['Ruling monarchy', '#e76624'], ['One-party communist', '#d03f46'], ['One-party state', '#8d2f35'], ['Theocracy', '#e24d8b'], ['Transitional or military', '#8b7763'], ['Territory', '#5f6b78']],
  religion: [['Christianity', '#338ced'], ['Islam', '#0f9d58'], ['Hinduism', '#e76624'], ['Buddhism', '#d9a514'], ['Judaism', '#9887ef'], ['Folk or traditional', '#e24d8b'], ['No religion', '#7c8794']],
  language: [['English', '#338ced'], ['Spanish', '#e76624'], ['French', '#9887ef'], ['Arabic', '#0f9d58'], ['Portuguese', '#d28e05'], ['Russian', '#d03f46'], ['Chinese', '#e24d8b'], ['Other', '#5f6b78']],
};
export const catKey = (id, v) => id === 'rating' ? (v <= 3 ? 0 : v <= 6 ? 1 : v <= 9 ? 2 : v <= 12 ? 3 : v <= 15 ? 4 : 5) : id === 'regime' ? v : Math.max(-1, CAT[id].findIndex(c => c[0] === v)) < 0 ? CAT[id].length - 1 : CAT[id].findIndex(c => c[0] === v);
export function bins(a) {
  const m = DB.indBy[a.id]; if (CAT[a.id]) return null; const v = DB.countries.map(c => val(a.id, c.id)).filter(x => x != null).sort((p, q) => p - q); // the latest year sets the scale for every year, so colors can be compared as time moves
  if (!v.length) return { cut: [], ramp: RAMP.economy, v };
  if (m.scale === 'd') { const ab = v.map(Math.abs).sort((p, q) => p - q), q = f => ab[Math.floor(f * (ab.length - 1))], s = nice(q(.88)), t = nice(q(.55)), u = nice(q(.18)) || s / 10; return { cut: [-s, -t, -u, u, t, s], ramp: RAMP.div, v }; }
  const nz = v.filter(x => x > 0), src = nz.length >= 12 && v[0] >= 0 ? nz : v; const cut = [1, 2, 3, 4, 5, 6].map(k => nice(src[Math.floor(k / 7 * (src.length - 1))])); return { cut: [...new Set(cut)], ramp: LOOK.ramp || (a.id === 'rain' ? RAMP.rain : RAMP[m.cat]), v };
}
function nice(x) { if (!x) return 0; const p = 10 ** (Math.floor(Math.log10(Math.abs(x))) - 1); return Math.round(x / p) * p; }
export function colorOf(a, v, b) { if (CAT[a.id]) return CAT[a.id][catKey(a.id, v)][1]; let i = b.cut.findIndex(c => v < c); if (i < 0) i = b.cut.length; const n = b.ramp.length; return b.ramp[b.cut.length >= n - 1 ? i : Math.round(i / b.cut.length * (n - 1))]; }
