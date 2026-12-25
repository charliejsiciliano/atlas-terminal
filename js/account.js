// Accounts: optional. Signing in with Google keeps the portfolio in step across devices. The server side is worker/index.js.
const trying = (() => { try { if (location.hash === '#plus-test') sessionStorage.setItem('atlas-try', 1); return sessionStorage.getItem('atlas-try'); } catch { return null; } })(); // this tab is testing the checkout
const at = p => new URL('api/' + p + (trying ? '?try=1' : ''), document.baseURI).href, call = (p, method = 'GET', body) => fetch(at(p), { method, credentials: 'same-origin', cache: 'no-store', keepalive: method === 'PUT' && JSON.stringify(body).length < 6e4, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
export const A = { on: false, known: false, in: /(^|; )atlas-in=1/.test(document.cookie), name: null, plus: false, sell: false, own: false, prefs: null, until: 0, gift: 0, ending: false, clash: null, late: false, ask: false, retry: location.hash.includes('portfolio-retry') }, signIn = () => new URL('api/login', document.baseURI).href + '?to=' + encodeURIComponent(location.pathname + location.hash.replace(/-retry|#plus.*/, ''));
const heard = []; export const onAccount = f => heard.push(f); const tell = () => heard.forEach(f => f());
let P = null, timer = 0, sending = false, again = false, seen = 0; // P: how the portfolio is read, replaced and redrawn
export const link = p => { P = p; };
const NONE = { b: [{ n: 'Portfolio', h: [], unit: '$' }] }, full = d => !d ? NONE : d.b ? d : { b: [{ n: 'Portfolio', h: d.h, unit: d.unit }] }; // accounts made before several portfolios hold just one
export const count = d => full(d).b.reduce((n, x) => n + x.h.length, 0); const same = (a, b) => JSON.stringify(full(a)) === JSON.stringify(full(b));
const take = s => { P.put(full(s.data), s.rev); A.clash = null; };
function settle(s) { // the account's copy against this device's copy
  const m = P.get(), theirs = count(s.data), mine = count(m.d); A.clash = null;
  if (m.rev === s.rev) { if (m.dirty) push(); } else if (m.rev != null && !m.dirty || !mine || same(m.d, s.data)) take(s); else if (!theirs && (m.rev == null || !s.rev)) { P.mark(s.rev, true); push(); } else A.clash = s;
}
export async function check(force) { // is someone signed in, and has the portfolio changed elsewhere
  if (!force && Date.now() - seen < 15000) return; seen = Date.now(); let s; try { const r = await call('me'); if (!r.ok || !/json/.test(r.headers.get('content-type'))) return; s = await r.json(); } catch { return; }
  A.known = true; A.on = !!s.on; A.in = !!s.in; A.plus = !!s.plus; A.sell = !!s.sell; A.own = !!s.own; A.prefs = s.prefs || null; A.until = s.until || 0; A.gift = s.gift > Date.now() ? s.gift : 0; A.ending = !!s.ending; A.name = s.name || null; keepName(); if (!s.in) { if (P.get().rev != null) P.mark(null, false); A.clash = null; } else { A.retry = false; if (!sending) settle(s); } P.draw(); tell();
}
const keepName = () => { try { A.in && A.name ? localStorage.setItem('atlas-name', A.name) : localStorage.removeItem('atlas-name'); } catch { } }; try { if (A.in) A.name = localStorage.getItem('atlas-name'); } catch { } // shown at once, then checked
export async function rename(n) { const r = await call('name', 'PUT', { name: n }), s = await r.json(); if (!r.ok) throw 0; A.name = s.name; keepName(); tell(); }
const want = async (p, m, b) => { const r = await call(p, m, b), o = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(o.error || r.status); e.status = r.status; throw e; } return o; };
export const buy = async every => (await want('checkout', 'POST', { every })).url, paid = id => want('paid', 'POST', { id }), renew = async on => { const o = await want('plan', 'POST', { stop: !on }); A.until = o.until; A.ending = o.ending; tell(); };
export const toursGet = () => want('tours'), tourPut = (id, t) => want('tours/' + id, 'PUT', t), tourDel = id => want('tours/' + id, 'DELETE', {}), looksGet = () => want('looks'), lookPut = (id, o) => want('looks/' + id, 'PUT', o), lookDel = id => want('looks/' + id, 'DELETE', {});
export const MAIL = 'mailto:hello@atlasterminalapp.com?subject=Atlas%20Terminal%20feedback', prefsPut = p => want('prefs', 'PUT', p), mine = () => want('mine'), clicked = k => call('count', 'POST', { k }).catch(() => { });
export async function everything() { const [me, t, l] = await Promise.all([want('me'), toursGet(), looksGet()]); return { name: me.name, plus: me.plus, portfolios: me.data?.b || [], tours: t.tours, exports: l.looks, settings: me.prefs || {} }; } // all we hold on someone, for them to keep
export function saveSoon() { if (!A.in || A.clash) return; clearTimeout(timer); timer = setTimeout(push, 1200); }
async function push() {
  clearTimeout(timer); if (sending) { again = true; return; } const m = P.get(); if (!A.in || A.clash || m.rev == null) return; sending = true; const was = JSON.stringify(m.d);
  try {
    const r = await call('portfolio', 'PUT', { ...m.d, rev: m.rev }), s = await r.json().catch(() => ({})); A.late = false;
    if (r.ok) { const n = P.get(); P.mark(s.rev, JSON.stringify(n.d) !== was); if (P.get().dirty) again = true; }
    else if (r.status === 409) { sending = false; if (same(P.get().d, s.data)) P.mark(s.rev, false); else A.clash = s; }
    else if (r.status === 401) { A.in = false; tell(); P.mark(null, false); } else if (r.status === 429) again = true; else A.late = true;
  } catch { A.late = true; }
  sending = false; if (again) { again = false; timer = setTimeout(push, 1200); } P.draw();
}
export const pick = theirs => { const s = A.clash; if (!s) return; if (theirs) take(s); else { A.clash = null; P.mark(s.rev, true); push(); } P.draw(); };
export async function leave(erase) { // sign out, or delete the account. Either way this browser's copy goes too, in case it is shared
  clearTimeout(timer); if (!erase && P.get().dirty) await push(); if (!erase && P.get().dirty && !A.clash) { A.late = true; P.draw(); return; }
  try { const r = await call(erase ? 'account' : 'logout', erase ? 'DELETE' : 'POST'); if (!r.ok && r.status !== 401) throw 0; } catch { A.late = true; P.draw(); return; } A.in = A.ask = A.late = A.plus = A.own = false; A.prefs = null; A.until = 0; A.clash = null; P.put(NONE, null); A.name = null; keepName(); P.draw(); tell();
}
addEventListener('online', () => A.in && push()); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (P?.get().dirty) push(); } else if (P?.open()) check(); });
