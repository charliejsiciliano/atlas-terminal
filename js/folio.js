// Portfolio: where a set of stocks and ETFs is exposed, by country. Holdings stay in this browser.
import { $, esc, load, DB } from './data.js';
import { S, G, panel, head, closePanel, applyFill, mark } from './app.js';
import { openCompany } from './stocks.js';
import { sync } from './route.js';
import { fold } from './names.js';
import { A, count, link, check, saveSoon, pick, leave, signIn } from './account.js';
import { pitch, FREE, PLUS, gate, modal, shut } from './plus.js';
import { alerts, alertsTab, seen, unread } from './alerts.js';
const KEY = 'atlas-folio', F = { books: [], at: 0, view: 'all', tab: 'exp', iso: null, all: false, rev: null, dirty: false }; // rev: the account's copy this one matches, if signed in
for (const k of ['h', 'unit', 'n']) Object.defineProperty(F, k, { get: () => F.books[F.at][k], set: v => { F.books[F.at][k] = v; } }); // F.h is the holdings of the portfolio being shown
const tidy = b => ({ n: String(b?.n || 'Portfolio').slice(0, 24), h: (Array.isArray(b?.h) ? b.h : []).filter(x => x && typeof x.t === 'string').slice(0, 120).map(x => ({ t: x.t, v: +x.v > 0 ? +x.v : null })), unit: b?.unit === '%' ? '%' : '$' });
try { const o = JSON.parse(localStorage.getItem(KEY)); F.books = (o?.b || [o]).slice(0, 10).map(tidy); F.at = F.books[o?.at] ? o.at : 0; F.rev = Number.isInteger(o?.rev) ? o.rev : null; F.dirty = !!o?.d; } catch { } if (!F.books.length) F.books = [tidy()];
const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ b: F.books, at: F.at, ...(F.rev != null ? { rev: F.rev, d: F.dirty } : {}) })); } catch { } }, keep = () => { if (F.rev != null) F.dirty = true; store(); saveSoon(); heardFolio.forEach(f => f()); };
const heardFolio = []; export const onFolio = f => heardFolio.push(f);
link({ get: () => ({ d: { b: F.books }, rev: F.rev, dirty: F.dirty }), mark: (rev, d) => { F.rev = rev; F.dirty = d; store(); }, open: () => S.mode === 'portfolio', put: (d, rev) => { F.books = d.b.map(tidy); F.at = F.books[F.at] ? F.at : 0; F.rev = rev; setTimeout(() => heardFolio.forEach(f => f())); F.dirty = false; store(); F.fresh = true; }, draw: () => { if (S.mode !== 'portfolio' || !D) return; if (F.fresh || A.clash) { F.fresh = false; if (!F.iso) draw(A.clash || !F.h.length ? 'hold' : F.tab); } else { const el = $('#fsave'); if (el) el.innerHTML = saved(); } } });
const HEAT = ['#3a1c14', '#6b2813', '#a03a10', '#d15512', '#f0801f', '#ffb140', '#ffe08a'], CUT = [.1, .5, 1, 3, 8, 25], nm = i => DB.by[i]?.n || i;
const pc = v => !(v > 0) ? '0%' : v >= 99.95 ? '100%' : v >= 10 ? Math.round(v) + '%' : v >= .1 ? v.toFixed(1) + '%' : '<0.1%';
const VIEWS = [['all', 'All'], ['sales', 'Sales'], ['ops', 'Operations'], ['fuel', 'Oil and gas']];

// ------------------------------------------------ data
let D = null, boot = null;
const ready = () => boot ||= Promise.all([load('data/x/exposure.json'), load('data/x/exposure2.json').catch(() => ({ c: {}, same: {} })), load('data/x/companies.json')]).then(([a, b, c]) => { D = { ...a, more: b.c, same: b.same, co: Object.fromEntries(c.map(r => [r[0], r])) }; D.memo = {}; D.list = [...c.map(r => [r[0], r[1], 'Stock']), ...Object.entries(a.f).map(([t, f]) => [t, f[0], 'ETF']), ...Object.entries(b.c).map(([t, m]) => [t, m[0], 'Stock'])]; }).catch(e => { boot = null; throw e; });
const un = a => { const o = {}; let s = 0; for (let i = 0; i < a.length; i += 2) { o[D.iso[a[i]]] = a[i + 1]; s += a[i + 1]; } return [o, s]; };
const pair = (a, b) => { const [x, p] = un(a), [y, q] = un(b), t = p + q || 1; for (const k in x) x[k] /= t; for (const k in y) y[k] /= t; return [x, y]; };
function info(t) { // one shape for a company, an ETF and any other stock: reported and estimated parts of sales, operations and fuel
  if (D.memo[t]) return D.memo[t]; const c = D.c[t], f = D.f[t], m = D.more[t]; if (!c && !f && !m) return null; const v = c ? c.slice(1) : f ? f.slice(2) : m.slice(2);
  return D.memo[t] = { t, name: c ? D.co[t]?.[1] || t : (f || m)[0], fund: f && !c, kind: c ? c[0] : m ? m[1] : 'f', w: v[0] / 100, sales: pair(v[1], v[2]), ops: pair(v[3], v[4]), fuel: pair([], v[5]), end: f?.[1], mix: f?.[8], top: f && !c ? Object.fromEntries(Array.from({ length: f[9].length / 2 }, (_, i) => [f[9][i * 2], f[9][i * 2 + 1] / 100])) : { [t]: 100 }, sect: f && !c ? f[10] : { [c ? D.co[t]?.[2] : m[8]]: 100 }, src: c?.[7], say: c?.[8] };
}
const find = q => { const k = q.trim().toUpperCase().replace('-', '.'); return D.same[k] || (info(k) ? k : null); };
const parts = (x, view) => view === 'all' ? [[x.sales, (1 - x.w) * 2 / 3], [x.ops, (1 - x.w) / 3], [x.fuel, x.w]] : [[x[view], 1]];
function weights() { const L = F.h.map(h => ({ ...h, x: info(h.t) })).filter(h => h.x), any = L.some(h => h.v), s = L.reduce((a, h) => a + (any ? h.v || 0 : 1), 0) || 1; return L.map(h => ({ ...h, p: (any ? h.v || 0 : 1) / s })); }
function work(view = F.view) {
  const L = weights(), C = {}, top = {}, sect = {}; let rep = 0;
  for (const h of L) { for (const [[r, e], w] of parts(h.x, view)) { for (const i in r) { const v = r[i] * w * h.p * 100; (C[i] ||= [0, 0])[0] += v; rep += v; } for (const i in e) (C[i] ||= [0, 0])[1] += e[i] * w * h.p * 100; } for (const k in h.x.top) top[k] = (top[k] || 0) + h.x.top[k] * h.p; for (const k in h.x.sect) sect[k] = (sect[k] || 0) + h.x.sect[k] * h.p; }
  return { L, C, rep, rows: Object.entries(C).map(([i, [r, e]]) => ({ i, r, e, v: r + e })).sort((a, b) => b.v - a.v), top: Object.entries(top).sort((a, b) => b[1] - a[1])[0], sect: Object.entries(sect).filter(x => x[0] !== 'Other').sort((a, b) => b[1] - a[1])[0] };
}

// ------------------------------------------------ the map
const heat = v => HEAT[CUT.filter(c => v >= c).length];
function paint(R) {
  S.stock = R.rows.filter(r => r.v >= .03).map(r => [r.i, heat(r.v)]); const best = R.rows.filter(r => r.v >= .5 && DB.by[r.i]).slice(0, 14);
  S.pins = (c, g, P, text) => { S.hits = []; for (const r of best) { const p = P(...DB.by[r.i].lab); if (p) text(c, `${nm(r.i)} ${pc(r.v)}`, p[0], p[1], { font: '600 14px Barlow', color: '#fff', halo: 'rgba(3,7,12,.9)' }); } };
  S.tipc = i => { const r = R.C[i]; return `<b>${esc(nm(i))}</b><small>${r ? pc(r[0] + r[1]) + ' of your exposure' : 'No exposure found'}</small>`; }; S.pick = i => { if (R.C[i]) detail(i); }; applyFill(); G.dirty = true;
}
const blank = () => { S.stock = []; S.pins = S.tipc = S.pick = null; applyFill(); G.dirty = true; };

// ------------------------------------------------ the panel
export async function openFolio(tab) {
  if (S.mode !== 'portfolio') { closePanel(); S.mode = 'portfolio'; } mark(); $('#legend').innerHTML = ''; F.iso = null; sync();
  if (!D) panel(head('Portfolio', '', false) + '<div class="pb"><p class="mut">Loading</p></div>');
  try { await ready(); } catch { if (S.mode === 'portfolio') panel(head('Portfolio', 'Its data did not load', false) + '<div class="pb"><p>Check your connection, then open it again.</p></div>'); return; }
  if (S.mode !== 'portfolio') return; draw(tab || (F.h.length && !A.retry ? 'exp' : 'hold')); G.flyTo(-48, 24, G.homeAlt(), 1300); check(true);
}
export async function addToFolio(t) { try { await ready(); } catch { return openFolio(); } if (find(t) && !F.h.some(h => h.t === t)) { F.h.push({ t, v: null }); keep(); } openFolio('hold'); }
function draw(tab) {
  F.tab = tab; F.iso = null; const n = F.h.length;
  const many = F.books.length > 1, new_ = unread();
  panel(head('Portfolio', '', false) + `${many ? `<div class="bk"><select id="fbk" aria-label="Which portfolio">${F.books.map((b, i) => `<option value="${i}" ${i === F.at ? 'selected' : ''}>${esc(b.n)}</option>`).join('')}</select><button class="btn" data-fbn>New</button></div>` : ''}<div class="tabs"><button data-ft="exp" class="${tab === 'exp' ? 'on' : ''}">Exposure</button><button data-ft="hold" class="${tab === 'hold' ? 'on' : ''}">Holdings${n ? ` <small>${n}</small>` : ''}</button><button data-ft="bell" class="${tab === 'bell' ? 'on' : ''}">Alerts${new_ ? ` <small class="new">${new_}</small>` : ''}</button></div><div class="pb"></div>`);
  $('#panel').onclick = click; $('#fbk')?.addEventListener('change', e => { F.at = +e.target.value; store(); heardFolio.forEach(f => f()); draw(F.tab === 'bell' ? 'bell' : F.h.length ? F.tab : 'hold'); });
  if (tab === 'bell') { if (F.h.length) paint(work()); else blank(); alertsTab($('#panel .pb')); } else (tab === 'exp' ? exposure : holdings)($('#panel .pb'));
}
const bar = (r, mx) => `<i class="fb"><u style="width:${r.r / mx * 100}%"></u><u class="es" style="width:${r.e / mx * 100}%"></u></i>`;
function exposure(b) {
  if (!F.h.length) { blank(); b.innerHTML = '<p>Add what you own and the map lights up where it depends on.</p><button class="btn go" data-ft="hold">Add holdings</button>'; return; }
  const R = work(), a = R.rows[0], us = a?.i === 'USA', ab = R.rows.find(r => r.i !== 'USA'), mx = a?.v || 1, L = F.all ? R.rows.filter(r => r.v >= .05) : R.rows.slice(0, 10), out = 100 - (R.C.USA ? R.C.USA[0] + R.C.USA[1] : 0), thin = R.L.filter(h => h.p > 0 && /[np]/.test(h.x.kind)); paint(R);
  const T = R.top && (info(R.top[0])?.name || R.top[0].replace('~', ''));
  b.innerHTML = `<div class="fh"><span>Most exposed to</span><b>${esc(nm(a.i))}</b><strong>${pc(a.v)}</strong>${us && ab ? `<p>Then ${esc(nm(ab.i))} at ${pc(ab.v)}. ${pc(out)} in total sits outside the US.</p>` : ''}</div>
<div class="seg four fv" role="group" aria-label="What to count">${VIEWS.map(([k, n]) => `<button data-fv="${k}" class="${F.view === k ? 'on' : ''}" aria-pressed="${F.view === k}">${n}</button>`).join('')}</div>
<p class="mut fk"><i></i>Reported<i class="es"></i>Estimated</p>
${L.map(r => `<button class="gs" data-fi="${r.i}"><span>${esc(nm(r.i))}</span><b>${pc(r.v)}</b>${bar(r, mx)}</button>`).join('')}
${R.rows.length > 10 ? `<button class="lk fm" data-fall>${F.all ? 'Show fewer' : 'Show all'}</button>` : ''}
${pitch('Know when this changes', 'Alerts and a daily rundown for the countries you depend on', 'Plus watches the countries your holdings depend on.')}
<div class="hk"><div class="ramp">${HEAT.map(c => `<i style="background:${c}"></i>`).join('')}</div><div class="ends"><span>Under 0.1%</span><span>1%</span><span>Over 25%</span></div></div>
<div class="fq ${R.rep < 40 ? 'lo' : ''}"><b>${Math.round(R.rep)}% reported, ${100 - Math.round(R.rep)}% estimated</b><p>${F.view === 'fuel' ? 'Companies do not publish where their fuel comes from, so this view is all estimate.' : `Companies choose how to split sales by place. Some name countries, some only regions, some nothing.${thin.length ? ` Thinnest here: ${esc(thin.sort((x, y) => y.p - x.p).slice(0, 3).map(h => h.x.name).join(', '))}.` : ''}`}</p><details><summary>Data for each holding</summary>${R.L.map(h => `<div class="fd"><b>${esc(h.t)}</b><span>${say(h.x)}</span></div>`).join('')}</details></div>
<dl class="fz">${R.top ? `<dt>Biggest stock</dt><dd>${esc(T)}, ${pc(R.top[1])}${R.L.some(h => h.x.fund) ? ' counting your ETFs' : ''}</dd>` : ''}${R.sect ? `<dt>Biggest industry</dt><dd>${esc(R.sect[0])}, ${pc(R.sect[1])}</dd>` : ''}</dl>
<details><summary>How it works</summary><p>Each holding is split into three parts. Sales count twice as much as operations, and oil and gas counts for 4% to 40% depending on how much fuel the industry uses.</p><p><b>Sales</b> come from annual reports. A region is spread over its countries by size and by where the company has units.</p><p><b>Operations</b> are buildings and equipment by country, or offices, plants and legal units where that is missing.</p><p><b>Oil and gas</b> follows the fuel. Each country burns its own first, then imports from the exporters that supply it. Half of oil follows world output, since oil sells at one world price.</p><p><b>ETFs</b> run every holding in the fund's latest SEC list through the same steps.</p><p>Checked against FactSet, sector totals for sales outside North America land within about 2 points on average, and S&P 500 funds come out near the 40% foreign sales MSCI gives for US stocks. For a company that reports nothing, expect a miss of about ${D.miss} points.</p></details>
<p class="mut fn">A map of exposure, not investment advice.</p>`;
}
function say(x) {
  if (x.fund) { const m = x.mix || {}, good = (m.sp || 0) + (m.sec || 0); return `Holdings on ${new Date(x.end + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. ${m.bond > 50 ? 'Bonds, placed in the country that owes them' : `${Math.min(100, good)}% matched to company reports${m.country > 4 ? `, ${m.country}% placed by home country` : ''}${m.silent > 4 ? `, ${m.silent}% small or silent companies counted as mostly US` : ''}`}`; }
  return { c: 'Names most of its sales by country', r: 'Gives some countries, the rest by region', p: 'Gives a US number and little else abroad', n: 'No sales by place, so all of it is estimated' }[x.kind] + (x.src ? `. <a href="${esc(x.src)}" target="_blank" rel="noopener">Source</a>` : '');
}
function detail(i) {
  F.iso = i; const R = work(), r = R.C[i] || [0, 0], hs = R.L.map(h => ({ h, v: parts(h.x, F.view).reduce((s, [[a, b], w]) => s + ((a[i] || 0) + (b[i] || 0)) * w, 0) })).map(o => ({ ...o, t: o.v * o.h.p * 100 })).filter(o => o.t >= .005).sort((a, b) => b.t - a.t), mx = hs[0]?.t || 1;
  const cut = VIEWS.slice(1).map(([k, n]) => [n, R.L.reduce((s, h) => { const [, w] = parts(h.x, 'all')[{ sales: 0, ops: 1, fuel: 2 }[k]], [a, b] = h.x[k]; return s + ((a[i] || 0) + (b[i] || 0)) * w * h.p * 100; }, 0)]);
  panel(head(nm(i), `${pc(r[0] + r[1])} of your portfolio`, false) + `<div class="acts"><button class="btn" data-ft="exp">Back</button><button class="btn go" data-c="${i}">${esc(nm(i))} data</button></div><div class="pb">${F.view === 'all' ? `<h3>Why</h3><dl class="fz">${cut.map(([n, v]) => `<dt>${n}</dt><dd>${v >= .005 ? pc(v) : 'None'}</dd>`).join('')}</dl>` : ''}<h3>From</h3>${hs.slice(0, 25).map(o => `<div class="gs"><span>${esc(o.h.x.name)}</span><b>${pc(o.t)}</b><i class="fb"><u style="width:${o.t / mx * 100}%"></u></i><small>${pc(o.v * 100)} of ${esc(o.h.t)} is tied to ${esc(nm(i))}</small></div>`).join('')}</div>`);
  $('#panel').onclick = click; const l = DB.by[i]?.lab; if (l) G.flyTo(l[0], l[1], Math.max(1.1, Math.min(G.alt, 1.8)), 1100);
}
function holdings(b) {
  const L = weights();
  b.innerHTML = `<div class="fa"><input id="fq" type="search" placeholder="Add a stock or ETF" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Add a stock or ETF"><div id="fl">${F.miss?.length ? `<p class="mut">Skipped, not covered yet: ${esc(F.miss.join(', '))}</p>` : ''}</div></div>${F.h.length ? `<div class="seg" role="group" aria-label="Amounts in">${[['$', 'Dollars'], ['%', 'Percent']].map(([k, n]) => `<button data-fu="${k}" class="${F.unit === k ? 'on' : ''}" aria-pressed="${F.unit === k}">${n}</button>`).join('')}</div>${L.map(h => `<div class="fr"><div><b>${esc(h.t)}</b><small>${esc(h.x.name)}</small></div><label>${F.unit === '$' ? '$' : ''}<input data-fa="${esc(h.t)}" inputmode="decimal" value="${h.v ?? ''}" placeholder="0" aria-label="Amount of ${esc(h.t)}">${F.unit === '%' ? '%' : ''}</label><em>${pc(h.p * 100)}</em><button data-fx="${esc(h.t)}" aria-label="Remove ${esc(h.t)}">×</button></div>`).join('')}<div class="acts fb2"><button class="btn go" data-ft="exp">See exposure</button><button class="btn" data-fclr>Clear</button></div><p class="mut">Leave every amount empty to count them equally.</p>` : `<p class="mut">Try one</p><div class="acts fb2">${['SPY', 'QQQ', 'AAPL', 'NVDA', 'XOM'].filter(t => info(t)).map(t => `<button class="btn" data-fadd="${t}">${t}</button>`).join('')}</div><p class="mut">Or paste a list, such as AAPL 5000, NVDA 3000, VOO 10000.</p>`}<div class="fm2 bks">${F.books.length > 1 ? '<button class="lk" data-fbr>Rename this portfolio</button><button class="lk" data-fbd>Delete it</button>' : '<button class="lk" data-fbn>Add another portfolio</button>'}</div><div id="fsave">${saved()}</div>`;
  F.miss = null; const q = $('#fq'); q.oninput = () => suggest(q.value); q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (!paste(q.value)) { const f = $('#fl button'); if (f) add(f.dataset.fadd); } } else if (e.key === 'Escape') { q.value = ''; suggest(''); } }; q.onpaste = () => setTimeout(() => { if (/[\s,;\t]/.test(q.value.trim()) && /\d/.test(q.value)) paste(q.value); });
  for (const i of b.querySelectorAll('[data-fa]')) { i.oninput = () => { const h = F.h.find(h => h.t === i.dataset.fa), v = parseFloat(i.value.replace(/[^\d.]/g, '')); h.v = v > 0 ? v : null; keep(); const W = Object.fromEntries(weights().map(h => [h.t, h.p])); b.querySelectorAll('.fr').forEach(r => { r.querySelector('em').textContent = pc((W[r.querySelector('input').dataset.fa] || 0) * 100); }); paint(work()); }; i.onkeydown = e => { if (e.key === 'Enter') draw('exp'); }; }
  if (F.h.length) paint(work()); else blank(); if (matchMedia('(pointer:fine)').matches) q.focus({ preventScroll: true });
}
function saved() { // where the portfolio is kept
  const n = k => `${k} holding${k === 1 ? '' : 's'}`;
  if (A.clash) return `<div class="fq lo"><b>Which portfolio do you want?</b><p>This device and your account hold different ones.</p><div class="acts fb2"><button class="btn go" data-fk="1">Account, ${n(count(A.clash.data))}</button><button class="btn" data-fk="0">This device, ${n(count({ b: F.books }))}</button></div></div>`;
  if (A.ask) return `<div class="fq lo"><b>Delete your account?</b><p>Your saved holdings and tours are erased everywhere. This can't be undone.</p><div class="acts fb2"><button class="btn" data-fdel="2">Delete</button><button class="btn go" data-fdel="0">Keep it</button></div></div>`;
  if (A.in) return `<p class="mut fn">${A.late ? "Couldn't reach your account. This device has your latest changes and will try again." : 'Saved to your account.'}</p><div class="fm2"><button class="lk" data-fout>Sign out</button><button class="lk" data-fdel="1">Delete account</button><a href="privacy/">Privacy</a></div>`;
  return A.on ? `<div class="fq"><b>Use it on every device</b><p>${A.retry ? "That sign-in didn't finish. Try it once more." : 'Right now this is saved in this browser only.'}</p><div class="acts fb2"><a class="btn go" href="${esc(signIn())}">Sign in with Google</a></div><p class="fp">New here? The same button makes your account. We keep your first name, holdings and tours, not your email. <a href="privacy/">Privacy</a></p></div>` : '<p class="mut fn">Saved in this browser only.</p>';
}
function suggest(v) {
  const el = $('#fl'), q = fold(v.trim()); if (!q) { el.innerHTML = ''; return; } const o = [];
  for (const [t, n, k] of D.list) { const a = t.toLowerCase(), f = fold(n), s = a === q ? 0 : a.startsWith(q) ? 1 : f.startsWith(q) ? 1.5 : f.includes(' ' + q) ? 2 : q.length > 3 && f.includes(q) ? 3 : 9; if (s < 9) o.push([s + (t in D.more ? 1 : 0), t, n, k]); }
  const L = o.sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).slice(0, 7); el.innerHTML = L.map(x => `<button data-fadd="${esc(x[1])}"><b>${esc(x[1])}</b><span>${esc(x[2])}</span><small>${x[3]}</small></button>`).join('') || `<p class="mut">${/^[\w.\-]{1,6}$/.test(v.trim()) ? 'Not covered yet. It has the biggest US-listed stocks and popular ETFs.' : 'Press Enter to add the list.'}</p>`;
}
function paste(s) { // "AAPL 5000, NVDA 3000" or lines copied from a sheet
  const all = [...s.toUpperCase().matchAll(/([A-Z][A-Z.\-]{0,6})\s*[:=\t ]?\s*\$?\s*([\d,]*\.?\d+)?\s*(%)?/g)].map(m => [find(m[1]), parseFloat((m[2] || '').replace(/,(?=\d{3}\b)/g, '')), m[3], m[1]]), got = all.filter(x => x[0]); if (got.length < 1 || (got.length === 1 && !(got[0][1] > 0))) return false;
  F.miss = [...new Set(all.filter(x => !x[0] && x[1] > 0).map(x => x[3]))].slice(0, 8);
  for (const [t, v, u] of got) { const h = F.h.find(h => h.t === t); if (h) { if (v > 0) h.v = v; } else F.h.push({ t, v: v > 0 ? v : null }); if (u) F.unit = '%'; } F.h = F.h.slice(0, 120); keep(); draw('hold'); return true;
}
function add(t) { if (!F.h.some(h => h.t === t)) F.h.push({ t, v: null }); keep(); draw('hold'); }
function click(e) {
  const b = e.target.closest('button'); if (!b || S.mode !== 'portfolio') return; const x = b.dataset;
  if ('fbn' in x || 'fbr' in x) return naming('fbr' in x); if ('fbd' in x) return modal(`<h2>Delete ${esc(F.n)}?</h2><p>Its ${F.h.length} holding${F.h.length === 1 ? '' : 's'} will be removed. This can't be undone.</p><div class="acts"><button class="btn" data-y>Delete</button><button class="btn go" data-mx>Keep it</button></div>`, b => { if (!('y' in b.dataset)) return; F.books.splice(F.at, 1); F.at = 0; keep(); shut(); draw('hold'); });
  if (x.ft) { draw(x.ft); if (x.ft === 'exp' && b.textContent === 'Back') G.flyTo(-48, 24, G.homeAlt(), 1000); } else if (x.fv) { F.view = x.fv; keepTop(() => draw('exp')); } else if ('fall' in x) { F.all = !F.all; keepTop(() => draw('exp')); } else if (x.fi) detail(x.fi); else if (x.fadd) add(x.fadd); else if (x.fx) { F.h = F.h.filter(h => h.t !== x.fx); keep(); draw('hold'); } else if (x.fu) { F.unit = x.fu; keep(); draw('hold'); } else if (x.fk) pick(x.fk === '1'); else if ('fout' in x) leave(); else if (x.fdel) { if (x.fdel === '2') leave(true); else { A.ask = x.fdel === '1'; $('#fsave').innerHTML = saved(); } } else if ('fclr' in x) { F.h = []; keep(); draw('hold'); }
}
async function naming(old) { // a new portfolio, or a new name for this one
  if (!old && F.books.length >= FREE.books && !await gate('Several portfolios come with Plus.')) return; if (!old && F.books.length >= PLUS.books) return modal(`<h2>That's the limit</h2><p>An account can hold ${PLUS.books} portfolios. Delete one to add another.</p><div class="acts"><button class="btn go" data-mx>OK</button></div>`);
  const el = modal(`<h2>${old ? 'Rename portfolio' : 'New portfolio'}</h2><form class="nm"><input maxlength="24" value="${old ? esc(F.n) : ''}" placeholder="Retirement" aria-label="Name" autocomplete="off"><button class="btn go">Save</button></form>`), i = el.querySelector('input'); i.select();
  el.querySelector('form').onsubmit = e => { e.preventDefault(); const n = i.value.trim().slice(0, 24); if (!n) return; if (old) F.n = n; else { F.books.push({ n, h: [], unit: '$' }); F.at = F.books.length - 1; } keep(); shut(); draw(old ? F.tab : 'hold'); };
}
const keepTop = f => { const t = $('#panel .pb').scrollTop; f(); $('#panel .pb').scrollTop = t; };
export const folio = F; const owned = {}; let ownedFor = '';
export async function exposed() { // share of the money tied to each country, over every portfolio's biggest number, for alerts and the personal rundown
  if (!F.books.some(b => b.h.length)) return null; await ready(); const key = JSON.stringify(F.books); if (key === ownedFor) return owned; ownedFor = key; for (const k in owned) delete owned[k]; const was = F.at;
  F.books.forEach((b, i) => { if (!b.h.length) return; F.at = i; for (const r of work('all').rows) if (r.v > (owned[r.i]?.v || 0)) owned[r.i] = { v: r.v, n: F.books.length > 1 ? b.n : '' }; }); F.at = was; return owned;
}
