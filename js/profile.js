// The corner: your name when signed in, or a way to sign in.
import { $, esc } from './data.js';
import { go, S } from './app.js';
import { A, check, leave, onAccount, rename, signIn } from './account.js';
const HEAD = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.200" r="3.700"/><path d="M4.800 20c.8-3.900 3.700-6 7.200-6s6.400 2.100 7.200 6"/></svg>';
let open = false, view = '';
const name = () => A.name || 'My account', initial = () => esc([...name()][0].toUpperCase());
function chip() { const b = $('#mec'); if (!b) return; b.innerHTML = A.in ? `<i>${initial()}</i><span>${esc(name())}</span>` : `<i class="no">${HEAD}</i><span>Sign in</span>`; b.setAttribute('aria-label', A.in ? `Account: ${name()}` : 'Sign in or sign up'); b.setAttribute('aria-expanded', open); }
function card() {
  const el = $('#mep'); el.hidden = !open; if (!open) return; const say = A.late ? '<p class="mut">That did not go through. Check your connection.</p>' : '';
  el.innerHTML = !A.in ? `<h3>Sign in or sign up</h3><p>Save your portfolio and open it on any device. New here? The same button makes your account.</p><a class="btn go" href="${esc(signIn())}">Continue with Google</a><p class="mut">Everything else works without an account. <a href="privacy/">Privacy</a></p>`
    : view === 'name' ? `<h3>Your name here</h3><form><input id="men" maxlength="24" value="${esc(A.name || '')}" aria-label="Your name" autocomplete="off"><button class="btn go">Save</button></form>${say}`
    : view === 'del' ? `<h3>Delete your account?</h3><p>Your saved holdings are erased everywhere. This can't be undone.</p><div class="acts"><button class="btn" data-me="erase">Delete</button><button class="btn go" data-me="menu">Keep it</button></div>${say}`
    : `<h3><i>${initial()}</i><span>${esc(name())}</span></h3><button data-me="folio">${A.clash ? 'Choose which holdings to keep' : 'Portfolio'}</button><button class="gp" data-do="plus" data-me="plus">Get Plus</button><button data-me="name">Change name</button><button data-me="out">Sign out</button><button data-me="del">Delete account</button>${say}<p class="mut"><a href="privacy/">Privacy</a></p>`;
  if (view === 'name') { $('#men').focus(); $('#men').select(); el.querySelector('form').onsubmit = async e => { e.preventDefault(); const v = $('#men').value.trim(); if (!v) return; try { await rename(v); A.late = false; view = ''; } catch { A.late = true; } card(); }; }
}
const show = (on, v = '') => { open = on; view = v; chip(); card(); };
export function startProfile() {
  if (!document.querySelector('meta[name="pages"]')) return; const el = document.createElement('div'); el.id = 'me'; el.innerHTML = '<button id="mec" aria-haspopup="true"></button><div id="mep" hidden></div>'; document.body.append(el);
  onAccount(() => { chip(); if (open && view !== 'name') card(); }); chip(); if (A.in) check(true);
  el.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'mec') return show(!open); const m = b.dataset.me; if (!m) return; if (m === 'plus') show(false); else if (m === 'folio') { show(false); if (S.mode !== 'portfolio') go('portfolio'); } else if (m === 'out') { await leave(); show(A.late); } else if (m === 'erase') { await leave(true); show(A.late, 'del'); } else show(true, m === 'menu' ? '' : m); });
  document.addEventListener('pointerdown', e => { if (open && !e.target.closest('#me')) show(false); }); addEventListener('keydown', e => { if (e.key === 'Escape' && open) { show(false); $('#mec').focus(); e.stopImmediatePropagation(); } }, true);
}
