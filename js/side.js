// How wide the side panel is. Drag its left edge, or press the small arrow for half the screen and back.
const MIN = 400, root = document.documentElement, body = document.body; let part = 0; // the share of the window it takes, 0 for the usual width
try { part = Math.min(.5, +localStorage.getItem('atlas-side') || 0); } catch { }
const most = () => innerWidth < 920 ? MIN : Math.floor(innerWidth / 2), clamp = w => Math.max(MIN, Math.min(most(), Math.round(w)));
export const side = () => innerWidth <= 760 ? 0 : clamp(part * innerWidth);
function fit() { // the top bar and corner buttons go by the room left beside the panel
  const w = side() || MIN, free = innerWidth - w; root.style.setProperty('--pw', w + 'px'); for (const [c, n] of [['r9', 900], ['r8', 840], ['r7', 700], ['r6', 610]]) body.classList.toggle(c, free <= n);
  const g = document.getElementById('grip'), wide = w > (MIN + most()) / 2; if (!g) return; g.hidden = most() === MIN; g.classList.toggle('wide', wide); g.title = wide ? 'Make this narrower' : 'Open to half the screen'; g.setAttribute('aria-label', g.title); g.setAttribute('aria-expanded', wide);
}
export const share = () => part, widen = p => { part = Math.max(0, Math.min(.5, +p || 0)); try { localStorage.setItem('atlas-side', part); } catch { } fit(); };
export function startSide(moved) {
  const g = document.getElementById('grip'), keep = () => { try { localStorage.setItem('atlas-side', part); } catch { } dispatchEvent(new Event('atlas-pref')); }, set = w => { w = clamp(w); part = w <= MIN ? 0 : w >= most() ? .5 : w / innerWidth; fit(); moved(); }; let d = null, slid = false;
  g.onpointerdown = e => { if (e.button) return; slid = false; d = { x: e.clientX, w: side() }; g.setPointerCapture(e.pointerId); };
  g.onpointermove = e => { if (!d) return; const x = d.x - e.clientX; if (!slid && Math.abs(x) < 5) return; slid = true; body.classList.add('sizing'); set(d.w + x); };
  g.onpointerup = g.onpointercancel = () => { if (d && slid) keep(); d = null; body.classList.remove('sizing'); };
  g.onclick = e => { if (slid && e.detail) { slid = false; return; } set(g.classList.contains('wide') ? MIN : most()); keep(); };
  g.onkeydown = e => { const k = { ArrowLeft: 40, ArrowRight: -40 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); set(side() + k); keep(); } };
  addEventListener('resize', fit); fit();
}
