// Accounts: optional. Signing in with Google keeps the portfolio in step across devices. The server side is worker/index.js.
const at = p => new URL('api/' + p, document.baseURI).href, call = (p, method = 'GET', body) => fetch(at(p), { method, credentials: 'same-origin', cache: 'no-store', keepalive: method === 'PUT', ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
export const A = { on: false, in: /(^|; )atlas-in=1/.test(document.cookie), name: null, clash: null, late: false, ask: false, retry: location.hash.includes('portfolio-retry') }, signIn = () => at('login') + '?to=' + encodeURIComponent(location.pathname + location.hash.replace('-retry', ''));
const heard = []; export const onAccount = f => heard.push(f); const tell = () => heard.forEach(f => f());
let P = null, timer = 0, sending = false, again = false, seen = 0; // P: how the portfolio is read, replaced and redrawn
export const link = p => { P = p; };
const same = (a, b) => a && b && JSON.stringify(a.h) === JSON.stringify(b.h) && a.unit === b.unit;
const take = s => { P.put(s.data || { h: [], unit: '$' }, s.rev); A.clash = null; };
function settle(s) { // the account's copy against this device's copy
  const m = P.get(), theirs = s.data?.h?.length, mine = m.h.length; A.clash = null;
  if (m.rev === s.rev) { if (m.dirty) push(); } else if (m.rev != null && !m.dirty || !mine || same(m, s.data)) take(s); else if (!theirs && (m.rev == null || !s.rev)) { P.mark(s.rev, true); push(); } else A.clash = s;
}
export async function check(force) { // is someone signed in, and has the portfolio changed elsewhere
  if (!force && Date.now() - seen < 15000) return; seen = Date.now(); let s; try { const r = await call('me'); if (!r.ok || !/json/.test(r.headers.get('content-type'))) return; s = await r.json(); } catch { return; }
  A.on = !!s.on; A.in = !!s.in; A.name = s.name || null; keepName(); if (!s.in) { if (P.get().rev != null) P.mark(null, false); A.clash = null; } else { A.retry = false; if (!sending) settle(s); } P.draw(); tell();
}
const keepName = () => { try { A.in && A.name ? localStorage.setItem('atlas-name', A.name) : localStorage.removeItem('atlas-name'); } catch { } }; try { if (A.in) A.name = localStorage.getItem('atlas-name'); } catch { } // shown at once, then checked
export async function rename(n) { const r = await call('name', 'PUT', { name: n }), s = await r.json(); if (!r.ok) throw 0; A.name = s.name; keepName(); tell(); }
export function saveSoon() { if (!A.in || A.clash) return; clearTimeout(timer); timer = setTimeout(push, 1200); }
async function push() {
  clearTimeout(timer); if (sending) { again = true; return; } const m = P.get(); if (!A.in || A.clash || m.rev == null) return; sending = true; const was = JSON.stringify([m.h, m.unit]);
  try {
    const r = await call('portfolio', 'PUT', { h: m.h, unit: m.unit, rev: m.rev }), s = await r.json().catch(() => ({})); A.late = false;
    if (r.ok) { const n = P.get(); P.mark(s.rev, JSON.stringify([n.h, n.unit]) !== was); if (P.get().dirty) again = true; }
    else if (r.status === 409) { sending = false; if (same(P.get(), s.data)) P.mark(s.rev, false); else A.clash = s; }
    else if (r.status === 401) { A.in = false; tell(); P.mark(null, false); } else if (r.status === 429) again = true; else A.late = true;
  } catch { A.late = true; }
  sending = false; if (again) { again = false; timer = setTimeout(push, 1200); } P.draw();
}
export const pick = theirs => { const s = A.clash; if (!s) return; if (theirs) take(s); else { A.clash = null; P.mark(s.rev, true); push(); } P.draw(); };
export async function leave(erase) { // sign out, or delete the account. Either way this browser's copy goes too, in case it is shared
  clearTimeout(timer); if (!erase && P.get().dirty) await push(); if (!erase && P.get().dirty && !A.clash) { A.late = true; P.draw(); return; }
  try { const r = await call(erase ? 'account' : 'logout', erase ? 'DELETE' : 'POST'); if (!r.ok && r.status !== 401) throw 0; } catch { A.late = true; P.draw(); return; } A.in = A.ask = A.late = false; A.clash = null; P.put({ h: [], unit: '$' }, null); A.name = null; keepName(); P.draw(); tell();
}
addEventListener('online', () => A.in && push()); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (P?.get().dirty) push(); } else if (P?.open()) check(); });
