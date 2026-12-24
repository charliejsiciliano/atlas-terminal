// The parts drawn over the globe in pictures and videos: title, key, captions and credit.
import { G } from './app.js';
const F = 'Barlow, Arial, sans-serif';
export const lines = (c, t, w, max = 9) => { const o = []; let l = ''; for (const x of String(t || '').split(/\s+/)) { const n = l ? l + ' ' + x : x; if (l && c.measureText(n).width > w) { o.push(l); l = x; } else l = n; } if (l) o.push(l); if (o.length > max) { o.length = max; o[max - 1] = o[max - 1].replace(/\s?\S{0,3}$/, '…'); } return o; };
export function block(c, t, x, y, w, z, o = {}) { // returns the height used
  c.font = `${o.w || 500} ${z}px ${o.f || F}`; c.fillStyle = o.c || '#fff'; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; const L = lines(c, t, w, o.max), h = z * (o.h || 1.28); L.forEach((l, i) => { if (o.halo) { c.lineWidth = z * .16; c.lineJoin = 'round'; c.strokeStyle = o.halo; c.strokeText(l, x, y + z * .86 + i * h); } c.fillText(l, x, y + z * .86 + i * h); }); return L.length * h;
}
export function key(c, K, x, y, o = {}) { // the map key. Returns its height
  const k = o.k || 1, ink = o.ink || '#eef3f8', mut = o.mut || '#a5b2bf', W = 250 * k, f = o.f || F; let at = y;
  for (const m of K) {
    if (m.mark && !m.ramp && !m.keys) { c.fillStyle = m.mark; c.beginPath(); c.arc(x + 6 * k, at + 10 * k, 5.5 * k, 0, 7); c.fill(); } at += block(c, m.name, x + (m.mark && !m.ramp && !m.keys ? 18 * k : 0), at, W, 16 * k, { w: 600, c: ink, f, halo: o.halo }) + 5 * k;
    if (m.ramp) { const w = (W - (m.ramp.length - 1) * 2 * k) / m.ramp.length; m.ramp.forEach((q, i) => { c.fillStyle = q; c.fillRect(x + i * (w + 2 * k), at, w, 12 * k); }); at += 17 * k; c.font = `500 ${13 * k}px ${f}`; c.fillStyle = mut; c.textBaseline = 'alphabetic'; ['left', 'center', 'right'].forEach((a, i) => { c.textAlign = a; if (o.halo) { c.lineWidth = 2.4 * k; c.strokeStyle = o.halo; c.strokeText(m.ends[i], x + W * i / 2, at + 11 * k); } c.fillText(m.ends[i], x + W * i / 2, at + 11 * k); }); c.textAlign = 'left'; at += 19 * k; }
    if (m.keys) { for (const [q, n] of m.keys) { c.fillStyle = q; c.fillRect(x, at + 2 * k, 12 * k, 12 * k); block(c, n, x + 20 * k, at, W, 14 * k, { c: ink, max: 1, f, halo: o.halo }); at += 20 * k; } }
    if (m.say) at += block(c, m.say, x + (m.mark ? 18 * k : 0), at, W, 13 * k, { c: mut, f, halo: o.halo }) + 2 * k; at += 11 * k;
  } return at - y;
}
export function globe(c, w, h, bg = 'space') { // the globe as it is now. bg: 'space', a color, or null for clear
  const r = G.dpr; if (bg !== 'space') { c.clearRect(0, 0, w, h); if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); } c.save(); const [x, y, q] = G.rim2d; c.beginPath(); c.arc(x, y, q + .3, 0, 7); c.clip(); }
  c.drawImage(G.cv, 0, 0, G.cv.width / r, G.cv.height / r); c.drawImage(G.ov, 0, 0, G.ov.width / r, G.ov.height / r); if (bg !== 'space') c.restore();
}
export const FRAME = { tall: { w: 540, h: 960, dpr: 2 }, slide: { w: 1280, h: 720, dpr: 1.5 }, square: { w: 720, h: 720, dpr: 1.5 }, wide: { w: 1200, h: 675, dpr: 1.5 } }; // sizes as the page counts them, then how much sharper to save
