// Settings that follow you: the globe look, sounds, panel width and the site name switch. Kept in this browser, and on the account when signed in. The newest change wins.
import { A, onAccount, prefsPut } from './account.js';
import { tune, tuned } from './sound.js';
import { look, offset, S } from './app.js';
import { share, widen } from './side.js';
import { markOn, setMark } from './plus.js';
let timer = 0, busy = false, last = null; const now = () => ({ look: S.term ? 't' : 'r', ...tuned(), side: +share().toFixed(3), mark: markOn() ? 1 : 0 });
const push = async () => { timer = 0; if (!A.in) return; const p = now(), t = JSON.stringify(p); if (t === last) return; try { await prefsPut(p); last = t; } catch { } };
export function startPrefs() {
  addEventListener('atlas-pref', () => { if (busy) return; clearTimeout(timer); timer = setTimeout(push, 1500); });
  onAccount(() => { if (!A.in || !A.known || timer) return; const p = A.prefs; if (!p) return void (timer = setTimeout(push, 1500)); const t = JSON.stringify(p); if (t === last) return; last = t; const m = now(); busy = true; try { if (p.look && p.look !== m.look) look(p.look === 't'); tune(p); if (p.side != null && p.side !== m.side) { widen(p.side); offset(); } if (p.mark != null && p.mark !== m.mark) setMark(!!p.mark); } finally { busy = false; } });
}
