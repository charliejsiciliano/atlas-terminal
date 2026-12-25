// The corner: your name when signed in, or a way to sign in. The card holds your plan, what you have saved, and the account itself.
import { $, esc } from './data.js';
import { go, S } from './app.js';
import { A, check, everything, leave, MAIL, mine, onAccount, rename, renew, signIn } from './account.js';
import { modal, studio } from './plus.js';
import { folio } from './folio.js';
import { menu } from './tours.js';
const HEAD = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.200" r="3.700"/><path d="M4.800 20c.8-3.900 3.700-6 7.200-6s6.400 2.100 7.200 6"/></svg>';
let open = false, view = '', M = null; // M: how much is saved, asked for when the card opens
const name = () => A.name || 'My account', initial = () => esc([...name()][0].toUpperCase()), day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), badge = () => A.in && A.plus && A.sell ? '<em>Plus</em>' : '';
const ends = () => A.until - 3 * 864e5, plan = () => A.until > 4e12 ? 'For good' : A.until ? `${A.ending ? 'Ends' : 'Renews'} ${day(ends())}` : A.gift ? `Free until ${day(A.gift)}` : 'Free for now';
const row = (k, t, v = '', x = '') => `<button data-me="${k}"${x}><span>${t}</span>${v !== '' ? `<small>${v}</small>` : ''}</button>`, held = () => folio.books.reduce((n, b) => n + b.h.length, 0);
function chip() { const b = $('#mec'); if (!b) return; b.innerHTML = A.in ? `<i>${initial()}</i><span>${esc(name())}</span>${badge()}` : `<i class="no">${HEAD}</i><span>Sign in</span>`; b.setAttribute('aria-label', A.in ? `Account: ${name()}` : 'Sign in or sign up'); b.setAttribute('aria-expanded', open); }
function card() {
  const el = $('#mep'); el.hidden = !open; if (!open) return; const say = A.late ? '<p class="mut">That did not go through. Check your connection.</p>' : '', of = k => M ? (M.max[k] ? `${M[k]} of ${M.max[k]}` : M[k] || '') : '', top = t => `<h3><button data-me="${view === 'plan' || view === 'acct' ? 'menu' : 'acct'}" aria-label="Back">‹</button><span>${t}</span></h3>`;
  el.innerHTML = !A.in ? `<h3>Sign in or sign up</h3><p>Save your portfolio and open it on any device. New here? The same button makes your account.</p><a class="btn go" href="${esc(signIn())}">Continue with Google</a><p class="mut">Everything else works without an account. <a href="privacy/">Privacy</a></p>`
    : view === 'name' ? `${top('Change name')}<form><input id="men" maxlength="24" value="${esc(A.name || '')}" aria-label="Your name" autocomplete="off"><button class="btn go">Save</button></form>${say}`
    : view === 'del' ? `${top('Delete account?')}<p>Everything you saved is erased${A.until && A.until < 4e12 ? ' and Plus ends now' : ''}. This can't be undone.</p><div class="acts"><button class="btn" data-me="erase">Delete</button><button class="btn go" data-me="acct">Keep it</button></div>${say}`
    : view === 'acct' ? `${top('Account')}${row('name', 'Change name')}${row('data', 'Download my data')}${row('del', 'Delete account')}<a href="privacy/">Privacy</a>${say}`
    : view === 'plan' ? `${top('Atlas Plus')}<p>${plan()}</p>${A.until && A.until < 4e12 ? `${row(A.ending ? 'on' : 'off', A.ending ? 'Keep it going' : 'Stop renewing')}<a href="https://app.link.com" target="_blank" rel="noopener">Card and receipts</a>` : ''}${say}`
    : `<h3><i>${initial()}</i><span>${esc(name())}</span>${badge()}</h3>${A.sell && A.plus ? row('plan', 'Plan', plan()) : '<button class="gp" data-do="plus" data-me="plus">Get Plus</button>'}${row('folio', 'Portfolio', A.clash ? 'Choose' : held() || '')}${row('tours', 'Tours', of('tours'))}${row('looks', 'My exports', of('looks'))}${A.own ? row('stats', 'Plus clicks', M?.clicks ? (M.clicks.open?.[0] || 0) + (M.clicks.gate?.[0] || 0) : '') : ''}${row('acct', 'Account', '›')}<a href="${MAIL}">Send feedback</a>${row('out', 'Sign out')}${say}`;
  if (view === 'name') { $('#men').focus(); $('#men').select(); el.querySelector('form').onsubmit = async e => { e.preventDefault(); const v = $('#men').value.trim(); if (!v) return; try { await rename(v); A.late = false; view = 'acct'; } catch { A.late = true; } card(); }; }
}
const show = (on, v = '') => { if (on && !open && A.in) mine().then(m => { M = m; if (open && !view) card(); }).catch(() => { }); if (!on || v !== view) A.late = false; open = on; view = v; chip(); card(); };
function stats() { // only the owner's account gets these numbers
  const c = M?.clicks || {}, r = (t, k) => `<tr><td>${t}</td><td>${c[k]?.[0] || 0}</td><td>${c[k]?.[1] || 0}</td></tr>`; modal(`<h2>Plus clicks</h2><table><thead><tr><th></th><th>7 days</th><th>30 days</th></tr></thead><tbody>${r('Pressed Get Plus', 'open')}${r('Tried a locked feature', 'gate')}${r('Went to sign in', 'sign')}${r('Went to pay', 'buy')}</tbody></table><p style="margin-top:14px">${M?.paying || 0} paying of ${M?.accounts || 0} account${M?.accounts === 1 ? '' : 's'}</p>`);
}
async function download(b) { b.disabled = true; try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(await everything(), null, 2)], { type: 'application/json' })); a.download = 'Atlas Terminal data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); A.late = false; } catch { A.late = true; } card(); }
export function startProfile() {
  if (!document.querySelector('meta[name="pages"]')) return; const el = document.createElement('div'); el.id = 'me'; el.innerHTML = '<button id="mec" aria-haspopup="true"></button><div id="mep" hidden></div>'; document.body.append(el);
  onAccount(() => { chip(); if (open && view !== 'name') card(); }); chip(); if (A.in) check(true);
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; if (b.id === 'mec') return show(!open); const m = b.dataset.me; if (!m) return;
    if (m === 'plus') show(false); else if (m === 'folio') { show(false); if (S.mode !== 'portfolio') go('portfolio'); } else if (m === 'tours') { show(false); setTimeout(() => menu(true)); } else if (m === 'looks') { show(false); studio().then(s => s.myExports()); } else if (m === 'stats') { show(false); stats(); } else if (m === 'data') download(b);
    else if (m === 'on' || m === 'off') { b.disabled = true; try { await renew(m === 'on'); A.late = false; } catch { A.late = true; } card(); } else if (m === 'out') { await leave(); if (A.late) card(); else show(false); } else if (m === 'erase') { await leave(true); if (A.late) card(); else show(false); } else show(true, m === 'menu' ? '' : m);
  });
  document.addEventListener('pointerdown', e => { if (open && !e.target.closest('#me')) show(false); }); addEventListener('keydown', e => { if (e.key === 'Escape' && open) { show(false); $('#mec').focus(); e.stopImmediatePropagation(); } }, true);
}
