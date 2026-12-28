// Atlas Plus: what it includes, who has it, and the box that explains it. Limits are checked again on the server.
import { $, esc } from './data.js';
import { A, buy, check, clicked, onAccount, paid, renew, signIn } from './account.js';
export const PRICE = { month: 5, year: 40 }, FREE = { books: 1, tours: 3 }, PLUS = { books: 10, tours: 50, looks: 40 };
const ROWS = [['Globe, maps and events', true, true], ['Daily rundown', 'World', 'Yours too'], ['Portfolios', FREE.books, PLUS.books], ['Saved tours', FREE.tours, PLUS.tours], ['Exports and video', false, true], ['Present any company', false, true], ['Portfolio alerts', false, true], ['No watermark', false, true]]; // the comparison in the Plus box
const TICK = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Included"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg>', cell = v => v === true ? TICK : v === false ? '<i aria-label="Not included"></i>' : v;
// ---- Plus marks around the site, for everyone who doesn't have it. css/app.css shows them while the page has the class "free"
const flag = () => document.body.classList.toggle('free', !!document.querySelector('meta[name="pages"]') && !(A.in && A.plus) && (A.known ? A.sell : !A.in)); onAccount(flag); flag();
export const pitch = (t, d, why = '') => `<button class="up" data-do="plus" data-why="${esc(why)}"><span><b>${t}</b><small>${d}</small></span><em>Get Plus</em></button>`;
const told = new Set(); export const note = k => { if (told.has(k) || A.own || !document.body.classList.contains('free')) return; told.add(k); clicked(k); }; // counts that someone pressed, never who
let every = 'year', back = null; const receipt = new URLSearchParams(location.search).get('paid'); // read before the address is tidied

// ---- one box for every question the site asks
export function modal(html, click, cls = '') {
  let el = $('#modal'); if (!el) { el = document.createElement('div'); el.id = 'modal'; document.body.append(el); el.addEventListener('pointerdown', e => { if (e.target === el) shut(); }); }
  if (el.hidden || !el.firstChild) back = document.activeElement; el.hidden = false; el.innerHTML = `<div class="mbox ${cls}" role="dialog" aria-modal="true"><button class="close" data-mx aria-label="Close">×</button>${html}</div>`;
  el.onclick = e => { const b = e.target.closest('button,a'); if (!b) return; if ('mx' in b.dataset) return shut(); click?.(b, e); }; (el.querySelector('input,.btn.go') || el.querySelector('button')).focus({ preventScroll: true }); return el;
}
export const shut = () => { const el = $('#modal'); if (!el || el.hidden) return; el.hidden = true; el.innerHTML = ''; back?.focus?.({ preventScroll: true }); if (/^#plus/.test(location.hash)) history.replaceState(null, '', location.pathname); };
addEventListener('keydown', e => { const el = $('#modal'); if (e.key === 'Escape' && el && !el.hidden) { e.stopImmediatePropagation(); shut(); } }, true);

const later = p => p.catch(e => { modal('<h2>There is a newer version</h2><p>Refresh to keep going. Saved portfolios and tours are not affected.</p><div class="acts"><button class="btn go" data-r>Refresh</button></div>', b => { if ('r' in b.dataset) location.reload(); }); throw e; });
export const studio = () => later(import('./studio.js')), film = () => later(import('./film.js'));
export async function plusPage(why = '') {
  if (!A.known) await check(true); // signed out, nothing has asked the server yet
  const day = t => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), sale = A.sell, mine = A.in && A.plus && !(sale && A.gift && !A.until);
  const foot = mine ? (A.until > 4e12 ? '<p><b>You have Plus for good.</b></p>' : sale && A.until ? `<p>${A.ending ? `You have Plus until ${day(A.until - 3 * 864e5)}. It will not renew.` : `You have Plus. It renews on ${day(A.until - 3 * 864e5)}.`}</p><div class="acts"><button class="btn" data-p="${A.ending ? 'on' : 'off'}">${A.ending ? 'Keep it going' : 'Stop renewing'}</button></div>` : '<p><b>You have Plus.</b> It is free while Atlas Terminal is new. We will tell you here before that changes.</p>')
    : sale ? `${A.gift ? `<p><b>You have Plus free until ${day(A.gift)}</b>, for being here early.</p>` : ''}<div class="seg" role="group" aria-label="Pay every">${[['year', `Yearly, $${PRICE.year}`], ['month', `Monthly, $${PRICE.month}`]].map(([k, n]) => `<button data-p="${k}" class="${every === k ? 'on' : ''}" aria-pressed="${every === k}">${n}</button>`).join('')}</div>${A.in ? '<button class="btn go wide" data-p="buy">Get Plus</button>' : `<a class="btn go wide" href="${esc(signIn())}">Sign in to get Plus</a>`}<p class="mut fin">Renews until you stop it. Tax may be added. No refunds. <a href="terms/#plus">Terms</a></p>`
      : A.on ? `<p><b>Free while Atlas Terminal is new.</b> All it takes is a free account.</p><div class="acts"><a class="btn go" href="${esc(signIn())}">Continue with Google</a></div><p class="mut">New here? The same button makes your account. We keep your first name, holdings and tours, not your email. <a href="privacy/">Privacy</a></p>` : '<p>Accounts did not load. Check your connection and try again.</p>';
  modal(`<h2>Atlas Plus</h2>${why ? `<p class="why">${esc(why)}</p>` : ''}<table class="vs"><thead><tr><th></th><th>Free</th><th>Plus${sale && !mine ? `<small>${every === 'year' ? `$${PRICE.year}/year` : `$${PRICE.month}/month`}</small><s>${every === 'year' ? `$${(PRICE.year / 12).toFixed(2)} a month` : '&nbsp;'}</s>` : ''}</th></tr></thead><tbody>${ROWS.map(([t, f, p]) => `<tr><td>${t}</td><td>${cell(f)}</td><td>${cell(p)}</td></tr>`).join('')}</tbody></table>${foot}<p class="say" hidden></p>`, async b => {
    if (b.matches('a.btn.go')) note('sign'); const p = b.dataset.p, say = t => { const s = $('#modal .say'); if (s) { s.hidden = false; s.textContent = t; } }; if (p === 'year' || p === 'month') { every = p; plusPage(why); } else if (p) { b.disabled = true; try { if (p === 'buy') { note('buy'); location.href = await buy(every); } else { await renew(p === 'on'); plusPage(); } } catch { b.disabled = false; say('That did not go through. Try again in a minute.'); } }
  });
}
export async function thanks() { // back from paying. Stripe tells the server, which can take a few seconds
  modal('<h2>Thank you</h2><p>Turning on Plus.</p>'); if (receipt) await paid(receipt).catch(() => { }); for (let i = 0; i < 8 && !A.until; i++) { await check(true); if (!A.until) await new Promise(r => setTimeout(r, 1500)); } if (A.until) plusPage(); else modal('<h2>Thank you</h2><p>Your payment went through. Plus turns on within a few minutes. If it does not, write to <a href="mailto:hello@atlasterminalapp.com">hello@atlasterminalapp.com</a>.</p>');
}
export async function gate(why) { if (!A.known) await check(true); if (A.in && A.plus) return true; note('gate'); plusPage(why); return false; }
// The site's name on presentations and videos. Plus can turn it off
export const markOn = () => { try { return localStorage.getItem('atlas-mark') !== 'off'; } catch { return true; } }, marked = () => !A.in || !A.plus || markOn();
export const setMark = on => { try { localStorage.setItem('atlas-mark', on ? 'on' : 'off'); } catch { } dispatchEvent(new Event('atlas-pref')); };

// ---- Google refuses to sign anyone in inside the browser of TikTok, Instagram and the like, so those visitors are pointed to their real one first
const ua = navigator.userAgent, APPS = [['TikTok', /TikTok|musical_ly|Bytedance|trill/i], ['Threads', /Barcelona \d/], ['Instagram', /Instagram/i], ['Facebook', /FBAN|FBAV|FB_IAB/i], ['Snapchat', /Snapchat/i], ['LinkedIn', /LinkedInApp/i], ['X', /Twitter/i]];
export const inApp = () => navigator.standalone ? '' : APPS.find(a => a[1].test(ua))?.[0] || (/; wv\)/.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua)) ? 'this app' : '');
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href*="api/login"]'), app = a && inApp(); if (!app) return; e.preventDefault(); e.stopPropagation(); const droid = /Android/.test(ua), url = new URL(a.closest('.mbox') && a.closest('.mbox').querySelector('.vs') ? '#plus' : '', document.baseURI).href;
  const to = droid ? 'Chrome' : 'Safari', bare = url.replace(/^https?:\/\//, ''), meta = ['Instagram', 'Facebook', 'Threads'].includes(app); // Android opens Chrome from any app. iPhones open Safari from most, but Meta's apps block it, so there the steps are shown instead
  const open = droid ? `intent://${bare.split('#')[0]}#Intent;scheme=https;package=com.android.chrome;end` : meta ? '' : 'x-safari-https://' + bare;
  modal(`<h2>Open in ${to} first</h2><p>Google sign-in doesn't work inside ${app}.</p>${open ? `<a class="btn go wide" data-out-app href="${esc(open)}">Open in ${to}</a>` : ''}<p class="how"${open ? ' hidden' : ''}>${open ? "Didn't open? " : ''}Tap the <b>•••</b> or share button in ${app}, then <b>Open in browser</b>.</p><button class="btn ${open ? '' : 'go '}wide" data-lk>Copy link</button>`, async b => { if ('outApp' in b.dataset) return void setTimeout(() => { const p = document.querySelector('.mbox .how'); if (p && !document.hidden) p.hidden = false; }, 1800); if (!('lk' in b.dataset)) return; let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch { const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { } t.remove(); } b.textContent = ok ? 'Copied' : url; });
}, true);
