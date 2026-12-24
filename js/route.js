// Addresses: every country, map and company has its own page, and the address follows what is on screen.
import { $, DB, slug } from './data.js';
import { S, go, meta, setMaps, openCountry, closePanel } from './app.js';
import { openCompare } from './compare.js';
import { openCompany, companyName, companyTab } from './stocks.js';
import { check } from './account.js';
import { plusPage, thanks } from './plus.js';
import { rundown } from './rundown.js';
const base = new URL('.', document.baseURI), pages = !!document.querySelector('meta[name="pages"]'); // share pages exist only on the published site
let busy = 0, timer = 0, last = null, live = false;
const plusFirst = () => check(true).then(() => plusPage());
const maps = () => S.act.map(a => a.id + (a.year ? '@' + a.year : '')), sheet = () => !$('#sheet').hidden;
function where() { // what is open: its own page, the exact state, and the tab title
  const m = maps(), one = m.length === 1 && !m[0].includes('@');
  if (sheet()) return { key: 'compare', hash: ['compare', ...S.cmp].join('+').toLowerCase(), name: 'Compare countries' };
  if (S.mode === 'stocks') { const t = S.co?.toLowerCase(); return t ? { key: 'stock-' + t, path: `stock/${t}/`, hash: 'stock-' + t, exact: true, name: companyName(S.co) } : { key: 'stocks', hash: 'stocks', name: 'US companies' }; }
  if (S.mode === 'portfolio') return { key: 'portfolio', hash: 'portfolio', name: 'Portfolio' };
  if (S.mode === 'events') return { key: 'events', hash: 'events', name: 'Events' };
  if (S.sel) return { key: S.sel, path: `country/${slug(DB.by[S.sel].n)}/`, hash: [S.sel.toLowerCase(), ...m].join('+'), exact: !m.length, name: DB.by[S.sel].n };
  if (m.length) return { key: '', path: `map/${S.act[0].id}/`, hash: m.join('+'), exact: one, name: meta(S.act[0].id).name + ' map' };
  return { key: '', hash: '', name: '' };
}
const address = (w, page = pages) => base.pathname + (page && w.path ? w.path + (w.exact ? '' : '#' + w.hash) : w.hash ? '#' + w.hash : '');
export const link = () => new URL(address(where()), base).href;
export function sync() { clearTimeout(timer); if (live) timer = setTimeout(put, 200); } // waits a moment, so opening one thing over another is a single step back
function put() {
  if (S.stage) return; if (busy) return sync(); const w = where(), to = address(w); document.title = w.name ? w.name + ' | Atlas Terminal' : 'Atlas Terminal';
  const moved = last !== null && last !== w.key; last = w.key; if (to === location.pathname + location.hash) return;
  try { window.history[moved ? 'pushState' : 'replaceState'](null, '', to); } catch { }
}
function read() {
  let h = ''; try { h = decodeURIComponent(location.hash.slice(1)).toLowerCase(); } catch { } if (h === 'portfolio-retry') return 'portfolio'; if (h) return h;
  const [k, id] = location.pathname.slice(base.pathname.length).split('/'); if (!id) return ''; if (k === 'stock') return 'stock-' + id.toLowerCase(); if (k === 'country') return DB.countries.find(c => slug(c.n) === id)?.id.toLowerCase() || ''; return k === 'map' ? id : '';
}
export const here = () => { const w = where(); return { key: w.key, hash: w.hash || '', name: w.name || '' }; };
export const showAt = (h, tab) => route(h, tab);
export async function route(to, tab) {
  busy++; try {
    let h = typeof to === 'string' ? to.toLowerCase() : read(); if (h.startsWith('plus')) { h === 'plus-thanks' ? thanks() : plusFirst(); h = ''; } else if (h === 'rundown') { h = ''; setTimeout(rundown, 900); } if (h !== 'compare' && !h.startsWith('compare+')) { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }
    if (['events', 'stocks', 'portfolio', 'about'].includes(h)) { if (S.mode !== h || S.co || h === 'portfolio') await go(h, true); }
    else if (h.startsWith('stock-')) { if (S.co?.toLowerCase() !== h.slice(6) || (tab && tab !== companyTab())) await openCompany(h.slice(6).toUpperCase(), tab); }
    else {
      const w = h.split('+').filter(Boolean), isos = w.map(x => DB.by[x.toUpperCase()]?.id || DB.countries.find(c => slug(c.n) === x)?.id).filter(Boolean);
      if (w[0] === 'compare') { closePanel(); if (isos.length) S.cmp = [...new Set(isos)].slice(0, 8); openCompare(); }
      else { if (isos[0]) { if (S.sel !== isos[0] || S.st || S.mode) openCountry(isos[0]); } else if (S.sel || S.mode) closePanel(); await setMaps(w.map(x => x.split('@')).filter(([id]) => meta(id) && !meta(id).view).map(([id, y]) => ({ id, year: +y || null }))); }
    }
  } catch (e) { console.warn(e); } finally { busy--; live = true; sync(); }
}
export function startRoutes() { addEventListener('popstate', route); if (location.hash || location.pathname !== base.pathname) route(); else { live = true; last = ''; }
  if (pages && 'serviceWorker' in navigator && location.protocol !== 'http:' || /[?&]sw\b/.test(location.search)) setTimeout(() => navigator.serviceWorker.register(new URL('sw.js', base)).catch(() => { }), 6000); // after the globe has its files
}

const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3.500M8 7l4-4 4 4M7 11H5.500v9.500h13V11H17"/></svg>', TICK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
export const shareButton = `<button class="share" data-share aria-label="Share a link to this">${ARROW}</button>`;
export async function share(b) { // the phone's own share sheet, or a copied link on a computer
  const url = link(), title = where().name || 'Atlas Terminal'; if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title, url }); } catch { } return; }
  try { await navigator.clipboard.writeText(url); } catch { const i = document.createElement('input'); i.value = url; document.body.append(i); i.select(); document.execCommand('copy'); i.remove(); }
  const svg = b.querySelector('svg'), sm = b.querySelector('small'); if (svg) { b.innerHTML = TICK; b.setAttribute('aria-label', 'Link copied'); setTimeout(() => { b.innerHTML = ARROW; b.setAttribute('aria-label', 'Share a link to this'); }, 1500); } else if (sm) { sm.textContent = 'Link copied'; setTimeout(() => sm.textContent = '', 1500); }
}
