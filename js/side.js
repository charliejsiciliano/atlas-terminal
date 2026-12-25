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
// On phones the panel sits at the bottom. Pull it down to close: from its top part any time, or from the list once that is scrolled to the start.
export function startSwipe(close) {
  const p = document.getElementById('panel'); let d = null; const put = (y, ease) => { p.style.transition = ease ? 'transform .22s cubic-bezier(.3,.7,.3,1)' : 'none'; p.style.transform = `translateY(${y}px)`; }, clear = () => { p.style.transition = p.style.transform = ''; };
  const move = e => {
    if (!d) return; if (e.touches.length > 1) return end(e); const t = e.touches[0], x = t.clientX - d.x, y = t.clientY - d.y; if (!d.on) { if (Math.abs(x) > Math.abs(y) || y < 0) { if (Math.hypot(x, y) > 6) drop(); return; } if (y > 0 && e.cancelable) e.preventDefault(); if (y < 6) return; if (!e.cancelable) return drop(); d.on = true; d.y += 6; }
    if (e.cancelable) e.preventDefault(); const at = Math.max(0, t.clientY - d.y), dt = e.timeStamp - d.t; if (dt > 0) d.v = d.v * .4 + (at - d.at) / dt * .6; d.at = at; d.t = e.timeStamp; put(at);
  };
  const drop = () => { if (!d) return; for (const [k, f] of [['touchmove', move], ['touchend', end], ['touchcancel', end]]) d.el.removeEventListener(k, f); d = null; };
  const end = e => { if (!d) return; const { on, at, v } = d, still = e.timeStamp - d.t > 120; drop(); if (!on) return; if (e.type === 'touchend' && (at > p.offsetHeight * .3 || (at > 24 && v > .45 && !still))) { put(p.offsetHeight + 20, true); setTimeout(() => { close(); clear(); }, 210); } else { put(0, true); setTimeout(() => d?.on || clear(), 230); } };
  p.addEventListener('touchstart', e => { // the listeners sit on what was touched, so a refresh of the list mid-swipe can't lose them
    drop(); if (innerWidth > 760 || e.touches.length > 1 || e.target.closest('input,select,textarea')) return; const list = e.target.closest('.pb'); if (list && list.scrollTop > 0) return; const t = e.touches[0]; d = { el: e.target, x: t.clientX, y: t.clientY, at: 0, v: 0, t: e.timeStamp, on: false };
    d.el.addEventListener('touchmove', move, { passive: false }); d.el.addEventListener('touchend', end); d.el.addEventListener('touchcancel', end);
  }, { passive: true });
}
