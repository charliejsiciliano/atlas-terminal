// Accounts: Google sign-in and one saved portfolio per person. Everything else on the site is plain files and never reaches this code.
// Kept in the database: the ID number Google gives this site for a person, the first name they go by, their holdings, and a fingerprint of each open session. No emails or passwords.
const DAY = 864e5, STAY = 90 * DAY, COOKIE = '__Host-atlas', ASK = '__Secure-atlas-ask';
const send = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const go = (to, cookies = []) => { const h = new Headers({ location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); for (const c of cookies) h.append('set-cookie', c); return new Response(null, { status: 303, headers: h }); };
const b64 = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const random = () => b64(crypto.getRandomValues(new Uint8Array(32))), hash = async s => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const cookie = (r, n) => (r.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(n + '='))?.slice(n.length + 1) || '';
const session = v => `${COOKIE}=${v}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${v ? STAY / 1000 : 0}`, hint = on => `atlas-in=${on ? 1 : 0}; Path=/; Secure; SameSite=Lax; Max-Age=${on ? STAY / 1000 : 0}`, asking = v => `${ASK}=${v}; Path=/api; Secure; HttpOnly; SameSite=None; Max-Age=${v ? 600 : 0}`;
const TABLES = ['CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, sub TEXT NOT NULL UNIQUE, data TEXT, rev INTEGER NOT NULL DEFAULT 0, saved INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, name TEXT)', 'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user INTEGER NOT NULL, ends INTEGER NOT NULL)', 'CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user, ends)', 'CREATE INDEX IF NOT EXISTS sessions_ends ON sessions (ends)'];

export async function person(token, env, nonce) { // checks Google's signature and that the answer was meant for this site and this sign-in
  const [h, p, s] = String(token).split('.'); if (!s) return null; const dec = x => JSON.parse(new TextDecoder().decode(un64(x))), head = dec(h), c = dec(p), now = Date.now() / 1000;
  if (head.alg !== 'RS256' || c.aud !== env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || !(c.exp > now - 60) || !(c.iat < now + 300) || !nonce || c.nonce !== nonce || !/^\d{5,40}$/.test(c.sub)) return null;
  const key = (await (await fetch(env.GOOGLE_KEYS || 'https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600 } })).json()).keys.find(k => k.kid === head.kid); if (!key) return null;
  const k = await crypto.subtle.importKey('jwk', { kty: key.kty, n: key.n, e: key.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']); return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, un64(s), new TextEncoder().encode(h + '.' + p)) ? { sub: c.sub, name: label(c.given_name || c.name) } : null;
}
export const label = s => typeof s === 'string' && [...s.normalize('NFC').replace(/[\p{C}<>&"`]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 24).join('').trim() || null; // a short plain name
const local = s => typeof s === 'string' && s.length < 300 && /^\/(?![\/\\])[\w\-./#+@%]*$/.test(s) ? s : '/#portfolio'; // only pages on this site
export function clean(o) { // only tickers and amounts are ever stored
  if (!o || !Array.isArray(o.h) || o.h.length > 120) return null; const seen = new Set(), h = [];
  for (const x of o.h) { if (typeof x?.t !== 'string' || !/^[A-Z][A-Z0-9.]{0,9}$/.test(x.t) || seen.has(x.t)) return null; const v = x.v == null ? null : +x.v; if (v !== null && !(v > 0 && v < 1e13)) return null; seen.add(x.t); h.push({ t: x.t, v }); } return { h, unit: o.unit === '%' ? '%' : '$' };
}
const addName = env => env.DB.prepare('ALTER TABLE users ADD COLUMN name TEXT').run().catch(() => { });
async function who(r, env, again) { const t = cookie(r, COOKIE); if (!/^[\w-]{43}$/.test(t)) return null; const k = await hash(t); let u; try { u = await env.DB.prepare('SELECT u.id, u.name, u.data, u.rev, s.ends FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.ends > ?').bind(k, Date.now()).first(); } catch (e) { if (again || !/no such column/.test(e)) throw e; await addName(env); return who(r, env, true); } return u && { ...u, key: k, token: t }; }

const bye = () => { const x = send({ ok: true }); for (const c of [session(''), hint(false)]) x.headers.append('set-cookie', c); return x; };
async function api(r, env) {
  const url = new URL(r.url), path = url.pathname.slice(5), on = !!env.GOOGLE_CLIENT_ID && !!env.DB, home = '/#portfolio'; if (!on) return path === 'me' ? send({ on: false }) : send({ error: 'Accounts are off' }, 404);
  if (r.method === 'GET' && path === 'me') { const u = await who(r, env).catch(e => { if (/no such table/.test(e)) return null; throw e; }); if (!u) return send({ on, in: false }, 200, { 'set-cookie': hint(false) }); let h = {}; if (u.ends - Date.now() < STAY / 2) { await env.DB.prepare('UPDATE sessions SET ends = ? WHERE hash = ?').bind(Date.now() + STAY, u.key).run(); h = { 'set-cookie': session(u.token) }; } return send({ on, in: true, name: u.name, rev: u.rev, data: u.data ? JSON.parse(u.data) : null }, 200, h); }
  if (r.method === 'GET' && path === 'login') { const state = random(), nonce = random(); return go('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/api/back', response_type: 'id_token', response_mode: 'form_post', scope: 'openid profile', prompt: 'select_account', state, nonce }), [asking([state, nonce, b64(new TextEncoder().encode(local(url.searchParams.get('to'))))].join('.'))]); }
  if (r.method === 'POST' && path === 'back') { // Google sends the browser here after a sign-in
    if (+r.headers.get('content-length') > 2e4) return go(home); const f = await r.formData().catch(() => null), [state, nonce, dest] = cookie(r, ASK).split('.'), back = () => { try { return local(new TextDecoder().decode(un64(dest))); } catch { return home; } }; if (!f || !state || f.get('state') !== state) return go(home + '-retry', [asking('')]); if (f.get('error')) return go(back(), [asking('')]);
    const me = await person(f.get('id_token'), env, nonce).catch(() => null); if (!me) return go(home + '-retry', [asking('')]);
    const now = Date.now(), t = random(), D = env.DB; await D.batch(TABLES.map(q => D.prepare(q))); const enter = () => D.prepare('INSERT INTO users (sub, made, name) VALUES (?, ?, ?) ON CONFLICT (sub) DO UPDATE SET name = COALESCE(name, excluded.name) RETURNING id').bind(me.sub, now, me.name).first(), u = await enter().catch(async e => { if (!/no column|no such column/.test(e)) throw e; await addName(env); return enter(); });
    await D.batch([D.prepare('INSERT INTO sessions (hash, user, ends) VALUES (?, ?, ?)').bind(await hash(t), u.id, now + STAY), D.prepare('DELETE FROM sessions WHERE ends < ?').bind(now), D.prepare('DELETE FROM sessions WHERE user = ?1 AND hash NOT IN (SELECT hash FROM sessions WHERE user = ?1 ORDER BY ends DESC LIMIT 12)').bind(u.id)]); return go(back(), [session(t), hint(true), asking('')]);
  }
  if (r.method === 'GET' || r.method === 'HEAD') return send({ error: 'Not found' }, 404); if (r.headers.get('origin') !== url.origin) return send({ error: 'Wrong origin' }, 403); // changes only come from the site itself
  const u = await who(r, env); if (r.method === 'POST' && path === 'logout') { if (u) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(u.key).run(); return bye(); } if (!u) return send({ error: 'Signed out' }, 401);
  if (r.method === 'DELETE' && path === 'account') { await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user = ?').bind(u.id), env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id)]); return bye(); }
  if (r.method === 'PUT' && path === 'name') { const o = await r.json().catch(() => null), n = label(o?.name); if (!n) return send({ error: 'Not a name' }, 400); await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(n, u.id).run(); return send({ name: n }); }
  if (r.method === 'PUT' && path === 'portfolio') {
    const s = await r.text(); if (s.length > 12000) return send({ error: 'Too big' }, 413); let o; try { o = JSON.parse(s); } catch { return send({ error: 'Not readable' }, 400); } const d = clean(o); if (!d || !Number.isInteger(o.rev)) return send({ error: 'Not a portfolio' }, 400);
    const now = Date.now(), w = await env.DB.prepare('UPDATE users SET data = ?, rev = rev + 1, saved = ? WHERE id = ? AND rev = ? AND saved < ? RETURNING rev').bind(JSON.stringify(d), now, u.id, o.rev, now - 700).first(); if (w) return send({ rev: w.rev });
    const c = await env.DB.prepare('SELECT data, rev FROM users WHERE id = ?').bind(u.id).first(); return c && c.rev === o.rev ? send({ error: 'Too fast' }, 429) : send({ rev: c?.rev || 0, data: c?.data ? JSON.parse(c.data) : null }, 409); // changed on another device
  }
  return send({ error: 'Not found' }, 404);
}
export default { async fetch(r, env) { if (!new URL(r.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(r); try { return await api(r, env); } catch (e) { console.error(e?.stack || e); return send({ error: 'Something broke' }, 500); } } };
