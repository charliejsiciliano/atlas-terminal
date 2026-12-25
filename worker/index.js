// Accounts: Google sign-in and one saved portfolio per person. Everything else on the site is plain files and never reaches this code.
// Kept in the database: the ID number Google gives this site for a person, the first name they go by, their holdings, tours and export setups, a fingerprint of each open session, and once Plus is for sale, a Stripe subscription number. No emails, cards or passwords. Also a few settings each person picked, and a daily count of presses on the Plus buttons that is not tied to anyone.
const DAY = 864e5, STAY = 90 * DAY, COOKIE = '__Host-atlas', ASK = '__Secure-atlas-ask';
const send = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const go = (to, cookies = []) => { const h = new Headers({ location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); for (const c of cookies) h.append('set-cookie', c); return new Response(null, { status: 303, headers: h }); };
const b64 = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const random = () => b64(crypto.getRandomValues(new Uint8Array(32))), hash = async s => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const cookie = (r, n) => (r.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(n + '='))?.slice(n.length + 1) || '';
const session = v => `${COOKIE}=${v}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${v ? STAY / 1000 : 0}`, hint = on => `atlas-in=${on ? 1 : 0}; Path=/; Secure; SameSite=Lax; Max-Age=${on ? STAY / 1000 : 0}`, asking = v => `${ASK}=${v}; Path=/api; Secure; HttpOnly; SameSite=None; Max-Age=${v ? 600 : 0}`;
const TABLES = ['CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, sub TEXT NOT NULL UNIQUE, data TEXT, rev INTEGER NOT NULL DEFAULT 0, saved INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, name TEXT, plus INTEGER NOT NULL DEFAULT 0, cust TEXT, plan TEXT, ending INTEGER NOT NULL DEFAULT 0, prefs TEXT)', 'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user INTEGER NOT NULL, ends INTEGER NOT NULL)', 'CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user, ends)', 'CREATE INDEX IF NOT EXISTS sessions_ends ON sessions (ends)',
  'CREATE TABLE IF NOT EXISTS tours (user INTEGER NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, saved INTEGER NOT NULL, PRIMARY KEY (user, id)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS looks (user INTEGER NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, saved INTEGER NOT NULL, PRIMARY KEY (user, id)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, k)) WITHOUT ROWID'];
const LATER = ['name TEXT', 'plus INTEGER NOT NULL DEFAULT 0', 'cust TEXT', 'plan TEXT', 'ending INTEGER NOT NULL DEFAULT 0', 'prefs TEXT']; // columns added after the first accounts were made
async function migrate(env) { await env.DB.batch(TABLES.map(q => env.DB.prepare(q))); for (const c of LATER) await env.DB.prepare('ALTER TABLE users ADD COLUMN ' + c).run().catch(() => { }); }
const old = e => /no such (column|table)|has no column/.test(e), sure = async (env, f) => { try { return await f(); } catch (e) { if (!old(e)) throw e; await migrate(env); return f(); } };
// Plus: PLUS is 'open' (free for anyone signed in), 'paid', or 'test' (open for everyone, but a page opened with #plus-test sees the paid version, for trying Stripe's test cards).
// Switching to 'paid' also needs the Stripe settings below. PLUS_SINCE is the day that happened: accounts made before it keep Plus free for 30 more days.
const FREE = { books: 1, tours: 3, looks: 0 }, PLUS = { books: 10, tours: 50, looks: 40 }, paid = env => env.PLUS === 'paid', gift = (u, env) => { const t = Date.parse(env.PLUS_SINCE || ''); return paid(env) && u.made < t ? t + 30 * DAY : 0; }, has = (u, env) => !paid(env) || u.plus > Date.now() || gift(u, env) > Date.now(), most = (u, env) => has(u, env) ? PLUS : FREE;

export async function person(token, env, nonce) { // checks Google's signature and that the answer was meant for this site and this sign-in
  const [h, p, s] = String(token).split('.'); if (!s) return null; const dec = x => JSON.parse(new TextDecoder().decode(un64(x))), head = dec(h), c = dec(p), now = Date.now() / 1000;
  if (head.alg !== 'RS256' || c.aud !== env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || !(c.exp > now - 60) || !(c.iat < now + 300) || !nonce || c.nonce !== nonce || !/^\d{5,40}$/.test(c.sub)) return null;
  const key = (await (await fetch(env.GOOGLE_KEYS || 'https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600 } })).json()).keys.find(k => k.kid === head.kid); if (!key) return null;
  const k = await crypto.subtle.importKey('jwk', { kty: key.kty, n: key.n, e: key.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']); return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, un64(s), new TextEncoder().encode(h + '.' + p)) ? { sub: c.sub, name: label(c.given_name || c.name) } : null;
}
export const label = s => typeof s === 'string' && [...s.normalize('NFC').replace(/[\p{C}<>&"`]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 24).join('').trim() || null; // a short plain name
const local = s => typeof s === 'string' && s.length < 300 && /^\/(?![\/\\])[\w\-./#+@%]*$/.test(s) ? s : '/#portfolio'; // only pages on this site
function book(o, seen = new Set()) { // only tickers and amounts are ever stored
  if (!o || !Array.isArray(o.h) || o.h.length > 120) return null; const h = [];
  for (const x of o.h) { if (typeof x?.t !== 'string' || !/^[A-Z][A-Z0-9.]{0,9}$/.test(x.t) || seen.has(x.t)) return null; const v = x.v == null ? null : +x.v; if (v !== null && !(v > 0 && v < 1e13)) return null; seen.add(x.t); h.push({ t: x.t, v }); } return { n: label(o.n) || 'Portfolio', h, unit: o.unit === '%' ? '%' : '$' };
}
export function clean(o) { // every portfolio a person has, or the single one older pages send
  const L = Array.isArray(o?.b) ? o.b : [o]; if (!L.length || L.length > PLUS.books) return null; const b = L.map(x => book(x)); return b.every(Boolean) ? { b } : null;
}
const words = (s, n) => typeof s === 'string' ? [...s.normalize('NFC').replace(/[^\P{C}\n]/gu, '').trim()].slice(0, n).join('') : '';
const VIEW = /^[\w\-+@.~]{0,400}$/, num = (v, a, b) => typeof v === 'number' && v >= a && v <= b, camera = c => Array.isArray(c) && num(c[0], -180, 180) && num(c[1], -90, 90) && num(c[2], .01, 20) ? c.slice(0, 3).map(v => +v.toFixed(4)) : null;
const extras = (x, most = 14) => { const e = {}; for (const [k, v] of Object.entries(x && typeof x === 'object' ? x : {}).slice(0, most)) if (/^\w{1,12}$/.test(k) && (typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && /^[\w\- ]{0,40}$/.test(v)))) e[k] = v; return e; };
export function look(o) { // one export setup: which chart or globe view, and how it was styled. Never the picture itself, so each is about 1 KB
  const c = camera(o?.c); if (!c || typeof o.h !== 'string' || !VIEW.test(o.h) || !['c', 'p'].includes(o.k)) return null; const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const st = { ...extras(o.o, 30), title: words(o.o?.title, 140), sub: words(o.o?.sub, 200) }; if (hex(o.o?.bgc)) st.bgc = o.o.bgc; const col = Object.entries(o.o?.colors && typeof o.o.colors === 'object' ? o.o.colors : {}).slice(0, 12).filter(([k, v]) => k.length <= 60 && hex(v)); if (col.length) st.colors = Object.fromEntries(col);
  return { n: words(o.n, 80) || 'Untitled', k: o.k, h: o.h, c, x: extras(o.x), o: st, ...(o.k === 'c' ? { q: words(o.q, 160) } : {}), ...(Array.isArray(o.z) && o.z.length === 4 && o.z.every(v => num(v, 0, 1e5)) ? { z: o.z.map(v => +v.toFixed(4)) } : {}) };
}
export function tour(o) { // a name and up to 40 stops: an address on this site, a camera position, a title and a note
  if (!o || !Array.isArray(o.s) || o.s.length > 40) return null; const s = [];
  for (const x of o.s) { const c = camera(x?.c); if (!c || typeof x.h !== 'string' || !VIEW.test(x.h)) return null; const e = extras(x.x); s.push({ h: x.h, c, t: words(x.t, 90), n: words(x.n, 400), s: num(x.s, 2, 60) ? Math.round(x.s) : 8, ...(Object.keys(e).length ? { x: e } : {}) }); }
  return { n: words(o.n, 60) || 'Untitled tour', s };
}
const owner = (u, env) => !!env.OWNER && String(u.id) === env.OWNER, CLICKS = ['open', 'gate', 'sign', 'buy'];
export function prefs(o) { // the few settings that follow someone between devices
  if (!o || typeof o !== 'object') return null; const p = {}, w = k => { if (typeof o[k] === 'string' && /^[a-z]{1,12}$/.test(o[k])) p[k] = o[k]; }; if (['r', 't'].includes(o.look)) p.look = o.look; for (const k of ['vol', 'hv']) if (num(o[k], 0, 100)) p[k] = Math.round(o[k]); w('pack'); w('hum'); if (num(o.side, 0, .5)) p.side = +o.side.toFixed(3); if (o.mark === 0 || o.mark === 1) p.mark = o.mark; return p;
}
async function who(r, env, again) { const t = cookie(r, COOKIE); if (!/^[\w-]{43}$/.test(t)) return null; const k = await hash(t); let u; try { u = await env.DB.prepare('SELECT u.id, u.name, u.data, u.rev, u.plus, u.cust, u.plan, u.ending, u.made, u.prefs, s.ends FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.ends > ?').bind(k, Date.now()).first(); } catch (e) { if (again || !old(e)) throw e; await migrate(env); return who(r, env, true); } return u && { ...u, key: k, token: t }; }

async function body(r, max) { const s = await r.text(); if (s.length > max) return { error: send({ error: 'Too big' }, 413) }; try { return { v: JSON.parse(s) }; } catch { return { error: send({ error: 'Not readable' }, 400) }; } }
// ---- selling Plus. Settings: STRIPE_KEY and STRIPE_HOOK as secrets, STRIPE_MONTH and STRIPE_YEAR as price numbers, STRIPE_MANAGED 'yes' when Stripe handles the sales tax
const shop = env => !!(paid(env) && env.STRIPE_KEY && env.STRIPE_HOOK && env.STRIPE_MONTH && env.STRIPE_YEAR);
async function stripe(env, path, form, method = form ? 'POST' : 'GET') {
  const r = await fetch((env.STRIPE_URL || 'https://api.stripe.com') + '/v1/' + path, { method, headers: { authorization: 'Bearer ' + env.STRIPE_KEY, 'stripe-version': '2025-03-31.basil', ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(Object.entries(form).map(([k, v]) => [k, String(v)])) : undefined }), o = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('Stripe ' + r.status + ' ' + (o.error?.code || o.error?.type || '')); e.code = r.status; throw e; } return o;
}
async function settle(env, id) { // reads the subscription as it is right now, so the order messages arrive in does not matter
  const s = await stripe(env, 'subscriptions/' + id), user = +s.metadata?.user, end = Math.max(0, ...(s.items?.data || []).map(i => i.current_period_end || 0), s.current_period_end || 0) * 1000, good = ['active', 'trialing', 'past_due'].includes(s.status), until = good && end ? end + 3 * DAY : 0, ending = s.cancel_at_period_end || s.cancel_at ? 1 : 0; if (!user) return {};
  await env.DB.prepare('UPDATE users SET plus = ?1, ending = ?2, cust = ?3, plan = ?4 WHERE id = ?5 AND (?1 > 0 OR plan IS NULL OR plan = ?4)').bind(until, ending, typeof s.customer === 'string' ? s.customer : s.customer?.id || null, id, user).run(); return { until, ending: !!ending }; // an old subscription ending never switches off a newer one
}
async function hook(r, env) { // Stripe telling us something changed. Only messages it signed count
  if (!env.STRIPE_HOOK || +r.headers.get('content-length') > 3e5) return send({ error: 'Off' }, 404); const text = await r.text(), h = (r.headers.get('stripe-signature') || '').split(',').map(x => x.split('=')), t = h.find(x => x[0] === 't')?.[1]; if (!(Math.abs(Date.now() / 1000 - t) < 300)) return send({ error: 'Old' }, 400);
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.STRIPE_HOOK), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']), m = new TextEncoder().encode(t + '.' + text); let ok = false;
  for (const [n, v] of h) if (n === 'v1' && /^[0-9a-f]{64}$/.test(v)) ok ||= await crypto.subtle.verify('HMAC', k, Uint8Array.from(v.match(/../g), x => parseInt(x, 16)), m); if (!ok) return send({ error: 'Not signed' }, 400);
  const e = JSON.parse(text), o = e.data?.object, id = e.type.startsWith('customer.subscription.') ? o?.id : e.type.startsWith('checkout.session.') ? o?.subscription : null; if (typeof id === 'string') await settle(env, id); return send({ ok: true });
}
const bye = () => { const x = send({ ok: true }); for (const c of [session(''), hint(false)]) x.headers.append('set-cookie', c); return x; };
async function api(r, env) {
  const url = new URL(r.url); if (env.PLUS === 'test') env = Object.create(env, { PLUS: { value: url.searchParams.has('try') ? 'paid' : 'open' } }); const path = url.pathname.slice(5), on = !!env.GOOGLE_CLIENT_ID && !!env.DB, home = '/#portfolio'; if (!on) return path === 'me' ? send({ on: false }) : send({ error: 'Accounts are off' }, 404);
  if (r.method === 'GET' && path === 'me') { let u = await who(r, env); const sell = shop(env); if (u?.plan && u.plus && u.plus < Date.now() && sell) { await settle(env, u.plan).catch(() => { }); u = await who(r, env); } // a renewal whose message never came
    if (!u) return send({ on, in: false, sell }, 200, { 'set-cookie': hint(false) }); let h = {}; if (u.ends - Date.now() < STAY / 2) { await env.DB.prepare('UPDATE sessions SET ends = ? WHERE hash = ?').bind(Date.now() + STAY, u.key).run(); h = { 'set-cookie': session(u.token) }; } return send({ on, in: true, name: u.name, plus: has(u, env), sell, until: paid(env) && u.plus > Date.now() ? u.plus : 0, ending: !!u.ending, gift: gift(u, env), own: owner(u, env), prefs: u.prefs ? JSON.parse(u.prefs) : null, rev: u.rev, data: u.data ? JSON.parse(u.data) : null }, 200, h); }
  if (r.method === 'GET' && path === 'login') { const state = random(), nonce = random(); return go('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/api/back', response_type: 'id_token', response_mode: 'form_post', scope: 'openid profile', prompt: 'select_account', state, nonce }), [asking([state, nonce, b64(new TextEncoder().encode(local(url.searchParams.get('to'))))].join('.'))]); }
  if (r.method === 'POST' && path === 'back') { // Google sends the browser here after a sign-in
    if (+r.headers.get('content-length') > 2e4) return go(home); const f = await r.formData().catch(() => null), [state, nonce, dest] = cookie(r, ASK).split('.'), back = () => { try { return local(new TextDecoder().decode(un64(dest))); } catch { return home; } }; if (!f || !state || f.get('state') !== state) return go(home + '-retry', [asking('')]); if (f.get('error')) return go(back(), [asking('')]);
    const me = await person(f.get('id_token'), env, nonce).catch(() => null); if (!me) return go(home + '-retry', [asking('')]);
    const now = Date.now(), t = random(), D = env.DB; const enter = () => D.prepare('INSERT INTO users (sub, made, name) VALUES (?, ?, ?) ON CONFLICT (sub) DO UPDATE SET name = COALESCE(name, excluded.name) RETURNING id').bind(me.sub, now, me.name).first(), u = await enter().catch(async e => { if (!old(e)) throw e; await migrate(env); return enter(); });
    await D.batch([D.prepare('INSERT INTO sessions (hash, user, ends) VALUES (?, ?, ?)').bind(await hash(t), u.id, now + STAY), D.prepare('DELETE FROM sessions WHERE ends < ?').bind(now), D.prepare('DELETE FROM sessions WHERE user = ?1 AND hash NOT IN (SELECT hash FROM sessions WHERE user = ?1 ORDER BY ends DESC LIMIT 12)').bind(u.id)]); return go(back(), [session(t), hint(true), asking('')]);
  }
  if (r.method === 'POST' && path === 'stripe') return hook(r, env);
  if (r.method === 'GET' && path === 'tours') { const u = await who(r, env); if (!u) return send({ error: 'Signed out' }, 401); const { results } = await env.DB.prepare('SELECT id, data, saved FROM tours WHERE user = ? ORDER BY saved DESC').bind(u.id).all(); return send({ max: most(u, env).tours, tours: results.map(t => ({ id: t.id, at: t.saved, ...JSON.parse(t.data) })) }); }
  if (r.method === 'GET' && path === 'looks') { const u = await who(r, env); if (!u) return send({ error: 'Signed out' }, 401); const { results } = await sure(env, () => env.DB.prepare('SELECT id, data, saved FROM looks WHERE user = ? ORDER BY saved DESC').bind(u.id).all()); return send({ max: PLUS.looks, looks: results.map(t => ({ id: t.id, at: t.saved, ...JSON.parse(t.data) })) }); }
  if (r.method === 'GET' && path === 'mine') { // how much someone has saved, and for the owner how Plus is doing
    const u = await who(r, env); if (!u) return send({ error: 'Signed out' }, 401); return send(await sure(env, async () => { const m = most(u, env), c = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM tours WHERE user = ?1) AS tours, (SELECT COUNT(*) FROM looks WHERE user = ?1) AS looks').bind(u.id).first(), o = { ...c, max: { tours: m.tours, looks: m.looks } }; if (!owner(u, env)) return o;
      const d = n => new Date(Date.now() - n * DAY).toISOString().slice(0, 10), { results } = await env.DB.prepare('SELECT k, SUM(n) AS month, SUM(CASE WHEN day > ? THEN n ELSE 0 END) AS week FROM counts WHERE day > ? GROUP BY k').bind(d(7), d(30)).all(), p = await env.DB.prepare('SELECT COUNT(*) AS accounts, SUM(CASE WHEN plan IS NOT NULL AND plus > ? THEN 1 ELSE 0 END) AS paying FROM users').bind(Date.now()).first(); return { ...o, clicks: Object.fromEntries(results.map(x => [x.k, [x.week, x.month]])), ...p }; })); }
  if (r.method === 'GET' || r.method === 'HEAD') return send({ error: 'Not found' }, 404); if (r.headers.get('origin') !== url.origin) return send({ error: 'Wrong origin' }, 403); // changes only come from the site itself
  if (r.method === 'POST' && path === 'count') { // one more press of a Plus button today. No cookie, address or account is looked at. Each count stops at 5,000 a day
    const o = await body(r, 100), k = o.v?.k; if (!CLICKS.includes(k)) return send({ error: 'Not counted' }, 400); await sure(env, () => env.DB.prepare('INSERT INTO counts (day, k, n) VALUES (?, ?, 1) ON CONFLICT (day, k) DO UPDATE SET n = n + 1 WHERE n < 5000').bind(new Date().toISOString().slice(0, 10), k).run()); return send({ ok: true }); }
  const u = await who(r, env); if (r.method === 'POST' && path === 'logout') { if (u) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(u.key).run(); return bye(); } if (!u) return send({ error: 'Signed out' }, 401);
  if (r.method === 'DELETE' && path === 'account') { if (u.plan && u.plus > Date.now()) await stripe(env, 'subscriptions/' + u.plan, null, 'DELETE').catch(e => { if (e.code !== 404) throw e; }); await sure(env, () => env.DB.batch([env.DB.prepare('DELETE FROM looks WHERE user = ?').bind(u.id), env.DB.prepare('DELETE FROM tours WHERE user = ?').bind(u.id), env.DB.prepare('DELETE FROM sessions WHERE user = ?').bind(u.id), env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id)])); return bye(); }
  if (r.method === 'PUT' && path === 'name') { const o = await r.json().catch(() => null), n = label(o?.name); if (!n) return send({ error: 'Not a name' }, 400); await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(n, u.id).run(); return send({ name: n }); }
  if (r.method === 'PUT' && path === 'prefs') { const o = await body(r, 1000), p = prefs(o.v); if (o.error || !p) return o.error || send({ error: 'Not settings' }, 400); await env.DB.prepare('UPDATE users SET prefs = ? WHERE id = ?').bind(JSON.stringify(p), u.id).run(); return send({ ok: true }); }
  if (r.method === 'PUT' && path === 'portfolio') {
    const o = await body(r, 60000); if (o.error) return o.error; let d = clean(o.v); if (!d || !Number.isInteger(o.v.rev)) return send({ error: 'Not a portfolio' }, 400);
    const kept = u.data ? JSON.parse(u.data) : null, have = kept?.b?.length || 1; if (!o.v.b && have > 1) d = { b: [{ ...d.b[0], n: kept.b[0].n }, ...kept.b.slice(1)] }; // a page from before several portfolios only knows the first
    if (d.b.length > Math.max(have, most(u, env).books)) return send({ error: 'plus' }, 402);
    const now = Date.now(), w = await env.DB.prepare('UPDATE users SET data = ?, rev = rev + 1, saved = ? WHERE id = ? AND rev = ? AND saved < ? RETURNING rev').bind(JSON.stringify(d), now, u.id, o.v.rev, now - 700).first(); if (w) return send({ rev: w.rev });
    const c = await env.DB.prepare('SELECT data, rev FROM users WHERE id = ?').bind(u.id).first(); return c && c.rev === o.v.rev ? send({ error: 'Too fast' }, 429) : send({ rev: c?.rev || 0, data: c?.data ? JSON.parse(c.data) : null }, 409); // changed on another device
  }
  const tid = path.match(/^tours\/([a-z0-9]{8,24})$/)?.[1];
  if (tid && r.method === 'PUT') {
    const o = await body(r, 60000); if (o.error) return o.error; const d = tour(o.v); if (!d) return send({ error: 'Not a tour' }, 400); const max = most(u, env).tours, now = Date.now();
    const w = await env.DB.prepare('INSERT INTO tours (user, id, data, saved) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM tours WHERE user = ?1 AND id = ?2) OR (SELECT COUNT(*) FROM tours WHERE user = ?1) < ?5 ON CONFLICT (user, id) DO UPDATE SET data = excluded.data, saved = excluded.saved RETURNING id').bind(u.id, tid, JSON.stringify(d), now, max).first(); return w ? send({ at: now }) : send({ error: 'full', max }, 402);
  }
  if (tid && r.method === 'DELETE') { await env.DB.prepare('DELETE FROM tours WHERE user = ? AND id = ?').bind(u.id, tid).run(); return send({ ok: true }); }
  const lid = path.match(/^looks\/([a-z0-9]{8,24})$/)?.[1]; // export setups. Saving needs Plus; opening and deleting old ones never does
  if (lid && r.method === 'PUT') {
    if (!has(u, env)) return send({ error: 'plus' }, 402); const o = await body(r, 9000); if (o.error) return o.error; const d = look(o.v); if (!d) return send({ error: 'Not a setup' }, 400); const now = Date.now(), text = JSON.stringify(d); if (text.length > 6000) return send({ error: 'Too big' }, 413);
    const w = await sure(env, () => env.DB.prepare('INSERT INTO looks (user, id, data, saved) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM looks WHERE user = ?1 AND id = ?2) OR (SELECT COUNT(*) FROM looks WHERE user = ?1) < ?5 ON CONFLICT (user, id) DO UPDATE SET data = excluded.data, saved = excluded.saved RETURNING id').bind(u.id, lid, text, now, PLUS.looks).first()); return w ? send({ at: now }) : send({ error: 'full', max: PLUS.looks }, 409);
  }
  if (lid && r.method === 'DELETE') { await sure(env, () => env.DB.prepare('DELETE FROM looks WHERE user = ? AND id = ?').bind(u.id, lid).run()); return send({ ok: true }); }
  if (r.method === 'POST' && path === 'checkout') { // Stripe's own page takes the card. This site never sees it
    if (!shop(env)) return send({ error: 'Plus is not for sale yet' }, 404); if (u.plus > Date.now() && !u.ending) return send({ error: 'Already on Plus' }, 409); const o = await body(r, 500), price = o.v?.every === 'year' ? env.STRIPE_YEAR : env.STRIPE_MONTH;
    const s = await stripe(env, 'checkout/sessions', { mode: 'subscription', 'line_items[0][price]': price, 'line_items[0][quantity]': 1, client_reference_id: u.id, 'subscription_data[metadata][user]': u.id, success_url: url.origin + '/?paid={CHECKOUT_SESSION_ID}#plus-thanks', cancel_url: url.origin + '/#plus', ...(env.STRIPE_MANAGED === 'yes' ? { 'managed_payments[enabled]': true } : u.cust ? { customer: u.cust } : {}) }); return send({ url: s.url });
  }
  if (r.method === 'POST' && path === 'paid') { // back from paying: asks Stripe directly, in case its own message is late or lost
    const o = await body(r, 500), id = o.v?.id; if (!shop(env) || typeof id !== 'string' || !/^cs_\w{10,250}$/.test(id)) return send({ error: 'Not a payment' }, 400); const s = await stripe(env, 'checkout/sessions/' + id), n = s.subscription?.id || s.subscription;
    if (String(s.client_reference_id) !== String(u.id) || s.status !== 'complete' || typeof n !== 'string') return send({ error: 'Not a payment' }, 400); return send(await settle(env, n));
  }
  if (r.method === 'POST' && path === 'plan') { // stop or restart the renewal. Plus stays until the paid time runs out
    if (!u.plan) return send({ error: 'No subscription' }, 404); const o = await body(r, 500); await stripe(env, 'subscriptions/' + u.plan, { cancel_at_period_end: o.v?.stop !== false }); return send(await settle(env, u.plan));
  }
  return send({ error: 'Not found' }, 404);
}
export default { async fetch(r, env) { if (!new URL(r.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(r); try { return await api(r, env); } catch (e) { console.error(e?.stack || e); return send({ error: 'Something broke' }, 500); } } };
