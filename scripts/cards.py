"""Draws the picture people see when a link is shared: python scripts/cards.py cards.json <folder>"""
import json, math, os, sys, zlib
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
cards, out = json.load(open(sys.argv[1])), sys.argv[2]; only = set(sys.argv[3:]); os.makedirs(out, exist_ok=True)
W, H, SS = 1200, 630, 2
F = {w: f'fonts/barlow-latin-{w}-normal.woff2' for w in (400, 500, 600)}; C6 = 'fonts/barlow-semi-condensed-latin-600-normal.woff2'
_f = {}
def font(p, s): return _f.setdefault((p, s), ImageFont.truetype(p, s))
day = cv2.imread('tex/day4k.jpg'); ids = np.frombuffer(zlib.decompress(open('tex/ids.bin', 'rb').read()), np.uint8).reshape(4096, 8192)
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)); bgr = lambda h: rgb(h)[::-1]
topo = json.load(open('geo/countries.json')); (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
ARCS = [np.cumsum(np.array(a, float), 0) * (sx, sy) + (tx, ty) for a in topo['arcs']]
def ring(r): return np.concatenate([(ARCS[i] if i >= 0 else ARCS[~i][::-1]) for i in r])
SHAPE = {g['properties']['iso']: [[ring(r) for r in p] for p in (([g['arcs']] if g['type'] == 'Polygon' else g['arcs']) if g.get('arcs') else [])] for g in topo['objects']['c']['geometries']}

class View:
    """A globe of radius R at (cx, cy), looking at lon, lat. zoom > 1 shows a part of it."""
    def __init__(s, lon, lat, zoom=1.0, R=292, cx=858, cy=315):
        s.lo, s.la, s.z, s.R, s.cx, s.cy, s.r = math.radians(lon), math.radians(lat), zoom, R * SS, cx * SS, cy * SS, R * zoom * SS
        n = 2 * s.R + 8; o = s.R + 4; y, x = np.mgrid[0:n, 0:n].astype(np.float32); s.x0, s.y0 = int(s.cx - o), int(s.cy - o); s.X = (x - o) / s.r; s.Y = (o - y) / s.r
        s.rho = np.sqrt(s.X ** 2 + s.Y ** 2) * zoom; q = np.sqrt(np.clip(1 - s.X ** 2 - s.Y ** 2, 0, 1)); s.q = q
        a = q * math.cos(s.la) - s.Y * math.sin(s.la); z = q * math.sin(s.la) + s.Y * math.cos(s.la)
        s.LON = np.arctan2(s.X, a) + s.lo; s.LAT = np.arcsin(np.clip(z, -1, 1))
    def look(s, img, near=False):
        h, w = img.shape[:2]; u = ((s.LON / (2 * math.pi) + .5) % 1) * w - .5; v = (.5 - s.LAT / math.pi) * h - .5
        return cv2.remap(img, u.astype(np.float32), v.astype(np.float32), cv2.INTER_NEAREST if near else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    def to(s, P):
        P = np.radians(np.asarray(P, float).reshape(-1, 2)); l = P[:, 0] - s.lo; cb = np.cos(P[:, 1]); x = cb * np.sin(l); y = np.sin(P[:, 1]) * math.cos(s.la) - cb * math.sin(s.la) * np.cos(l); c = np.sin(P[:, 1]) * math.sin(s.la) + cb * math.cos(s.la) * np.cos(l)
        return np.stack([s.R + 4 + x * s.r, s.R + 4 - y * s.r], 1), c
def fine(p, step=2.):  # long straight edges need points along them to bend with the globe
    d = np.abs(np.diff(p, axis=0)).max(1); n = np.maximum(1, np.ceil(d / step)).astype(int)
    return p if n.max() == 1 else np.concatenate([p[i] + (p[i + 1] - p[i]) * (np.arange(k) / k)[:, None] for i, k in enumerate(n)] + [p[-1:]])
def lines(img, V, segs, col, w):
    for g in segs:
        g = np.asarray(g, float).reshape(-1, 2); jump = np.where(np.abs(np.diff(g[:, 0])) > 180)[0] + 1
        for part in np.split(g, jump):
            if len(part) < 2: continue
            p, c = V.to(fine(part)); ok = c > .01; k = np.where(np.diff(ok.astype(int)))[0] + 1
            for a, b in zip(np.split(p, k), np.split(ok, k)):
                if b[0] and len(a) > 1: cv2.polylines(img, [np.round(a * 16).astype(np.int32)], False, col, w, cv2.LINE_AA, 4)
def shape(V, iso):
    mask = np.zeros(V.rho.shape, np.uint8)
    for poly in SHAPE.get(iso, []):
        rs = []
        for r in poly:
            p, c = V.to(fine(r)); back = c < 0
            if back.all(): continue
            if back.any(): d = p[back] - (V.R + 4); p[back] = d / np.maximum(1e-6, np.hypot(*d.T))[:, None] * V.r + V.R + 4
            rs.append(np.round(p * 16).astype(np.int32))
        if rs: cv2.fillPoly(mask, rs, 255, cv2.LINE_AA, 4)
    return mask
def dots(img, V, P, r, line=(10, 7, 4)):
    if not P: return
    p, c = V.to([x[:2] for x in P])
    for (x, y), k, q in zip(p, c, P):
        if k > .05: rr = q[3] if len(q) > 3 else r; cv2.circle(img, (int(x * 16), int(y * 16)), int((rr + 1.5) * SS * 16), line, -1, cv2.LINE_AA, 4); cv2.circle(img, (int(x * 16), int(y * 16)), int(rr * SS * 16), bgr(q[2]), -1, cv2.LINE_AA, 4)

rng = np.random.default_rng(4); SKY = np.zeros((H, W, 3), np.uint8); SKY[:] = (10, 6, 4)
for x, y, b in zip(rng.integers(0, W, 260), rng.integers(0, H, 260), rng.integers(40, 150, 260)): SKY[y, x] = (b, b, int(b * .92))
def finish(V, g):
    """Light the globe, put it on the sky with its glow, and shrink to size."""
    edge = np.clip((1 - V.rho) * V.R / SS + .5, 0, 1); lim = (.42 + .58 * np.power(np.clip(1 - V.rho ** 2, 0, 1), .42))[..., None]; g = g.astype(np.float32) * lim + np.float32((120, 74, 26)) * (np.power(np.clip(V.rho, 0, 1), 7) * .55)[..., None]
    n = V.rho.shape[0] // SS; g = cv2.resize(np.clip(g, 0, 255), (n, n), interpolation=cv2.INTER_AREA); e = cv2.resize(edge.astype(np.float32), (n, n), interpolation=cv2.INTER_AREA)[..., None]
    im = SKY.astype(np.float32); cx, cy, R = V.cx / SS, V.cy / SS, V.R / SS; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); d = np.hypot(xx - cx, yy - cy) - R; im += np.float32((255, 160, 80)) * (np.exp(-np.clip(d, 0, None) / 17) * .42)[..., None]
    x0, y0 = V.x0 // SS, V.y0 // SS; ys, xs = max(0, y0), max(0, x0); ye, xe = min(H, y0 + n), min(W, x0 + n); a, b = slice(ys - y0, ye - y0), slice(xs - x0, xe - x0); im[ys:ye, xs:xe] = im[ys:ye, xs:xe] * (1 - e[a, b]) + g[a, b] * e[a, b]
    return np.clip(im, 0, 255).astype(np.uint8)
def base(V, dim=1.0): g = V.look(day); return cv2.convertScaleAbs(g, alpha=1.25 * dim, beta=6 * dim)
def lut(V, col, over=None, keep=.0):
    t = np.zeros((256, 3), np.uint8); on = np.zeros(256, np.uint8)
    for k, h in col.items(): t[int(k)] = bgr(h); on[int(k)] = 1
    i = V.look(ids, True); m = on[i][..., None]; g = np.where(m, cv2.addWeighted(t[i], 1 - keep, over, keep, 0) if keep else t[i], over); e = (cv2.morphologyEx(i, cv2.MORPH_GRADIENT, np.ones((2, 2), np.uint8)) > 0)[..., None]; return np.where(e, np.uint8((22, 12, 6)), g).astype(np.uint8)

def wrap(d, t, f, w):
    L = []
    for x in t.split():
        if L and d.textlength(L[-1] + ' ' + x, f) <= w: L[-1] += ' ' + x
        else: L.append(x)
    return L
def words(im, c):
    p = Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)); d = ImageDraw.Draw(p); x, w = 64, 455; ink, mut, acc = '#ffffff', '#a3b0bd', '#8cc4ff'
    for s in (84, 74, 64, 56, 48, 42): 
        f = font(F[600], s); L = wrap(d, c['t'], f, w)
        if len(L) <= 2 and all(d.textlength(l, f) <= w for l in L): break
    L = L[:3]; sub = wrap(d, c.get('s') or '', font(F[500], 27), w)[:4]; rows = c.get('top') or c.get('facts') or c.get('keys') or []; big = c['k'] in ('country', 'stock', 'group'); rh = 74 if big else 47
    h = len(L) * s * 1.04 + (len(sub) * 35 + 10 if sub else 0) + (34 + len(rows) * rh if rows else 0); y = max(56, (H - 56 - h) / 2)
    for l in L: d.text((x - 2, y), l, ink, f); y += s * 1.04
    if sub:
        y += 12
        for l in sub: d.text((x, y), l, mut, font(F[500], 27)); y += 35
    y += 30
    for r in rows:
        if c.get('keys'): d.ellipse((x, y + 11, x + 18, y + 29), r[1]); d.text((x + 32, y), r[0], ink, font(F[500], 29)); y += rh; continue
        if big: d.text((x, y), r[1], ink, font(C6, 46)); q = d.textlength(r[1], font(C6, 46)); d.text((x + q + 14, y + 17), r[0] + (f'  {r[2]}' if r[2] else ''), mut, font(F[500], 27))
        else:
            v = d.textlength(r[1], font(C6, 32)); n = r[0]; fn = font(F[500], 30)
            while d.textlength(n, fn) > w - v - 24: n = n[:-2].rstrip() + '…' if not n.endswith('…') else n[:-2].rstrip() + '…'
            d.text((x, y), n, ink, fn); d.text((x + w - v, y - 1), r[1], acc, font(C6, 32))
        y += rh
    if c['k'] != 'home': d.text((x, H - 58), 'Atlas Terminal', mut, font(F[600], 25))
    return cv2.cvtColor(np.asarray(p), cv2.COLOR_RGB2BGR)

X = lambda n: json.load(open(f'data/x/{n}.json')); FUEL = ['#8b939c', '#e76624', '#c2443f', '#e24d8b', '#338ced', '#35c2ae', '#f2c230', '#9887ef']; ISO = {c['id']: i + 1 for i, c in enumerate(json.load(open('data/countries.json')))}
WORLD = View(15, 18)
def draw(c):
    k = c['k']
    if k == 'home': V = View(-40, 24, R=300); g = base(V); lines(g, V, ARCS, (150, 110, 70), 1)
    elif k == 'country':
        e = max(c.get('ext') or 3, .6); V = View(c['at'][0], max(-72, min(72, c['at'][1])), min(11, max(1, 74 / max(e, 1.5)))); g = base(V, .8); lines(g, V, ARCS, (170, 130, 90), 2); m = shape(V, c['iso']); a = (m.astype(np.float32) / 255 * .62)[..., None]; g = (g * (1 - a) + np.float32((250, 160, 64)) * a).astype(np.uint8)
        ed = cv2.morphologyEx(m, cv2.MORPH_GRADIENT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))); g = np.where((ed > 60)[..., None], np.uint8((255, 246, 235)), g)
        if e < 1 and m.sum() < 255 * 900: p, _ = V.to([c['at']]); cv2.circle(g, tuple(int(q * 16) for q in p[0]), 26 * SS * 16, (255, 255, 255), 5, cv2.LINE_AA, 4)
    elif k == 'map': V = WORLD; g = lut(V, c['fill'], cv2.convertScaleAbs(base(V), alpha=.45))
    elif k == 'group':
        P = [x for i in c['isos'] for x in [next((q['lab'] for q in CO if q['id'] == i), None)] if x]; v = np.mean([[math.cos(math.radians(b)) * math.cos(math.radians(a)), math.cos(math.radians(b)) * math.sin(math.radians(a)), math.sin(math.radians(b))] for a, b in P], 0); V = View(math.degrees(math.atan2(v[1], v[0])), max(-35, min(45, math.degrees(math.asin(v[2] / np.linalg.norm(v)))))) if np.linalg.norm(v) > .35 else WORLD
        g = lut(V, {ISO[i]: c.get('color') or '#338ced' for i in c['isos'] if i in ISO}, base(V, .7), .22)
    elif k == 'stock':
        V = View(c['at'][0] + (14 if -130 < c['at'][0] < -105 else 0), max(-60, min(60, c['at'][1])), 1.7) if c.get('at') else WORLD; g = base(V, .7); lines(g, V, ARCS, (190, 140, 95), 2); dots(g, V, c['dots'], 5)
        if c.get('at'): p, _ = V.to([c['at'][:2]]); p = tuple(int(q * 16) for q in p[0]); cv2.circle(g, p, 9 * SS * 16, (255, 255, 255), -1, cv2.LINE_AA, 4); cv2.circle(g, p, 16 * SS * 16, (255, 255, 255), 5, cv2.LINE_AA, 4)
    else:
        i = c['id']; V = {'chokepoints': View(60, 18, 1.15), 'plates': View(150, 5), 'oceans': View(-35, 10), 'cables': View(-40, 28), 'conflicts': View(35, 25, 1.25)}.get(i, WORLD); g = base(V, .75)
        if c['surf']: g = cv2.convertScaleAbs(V.look(cv2.imread(f'tex/{i}.jpg')), alpha=1.1)
        d = X(i) if not c['surf'] else None; lines(g, V, ARCS, (150, 112, 76), 1)
        if i == 'rivers': lines(g, V, [s for r in d for s in r[2:]], (255, 168, 84), 3)
        elif i == 'plates': lines(g, V, [s for r in d for s in r[1:]], (66, 122, 255), 5)
        elif i == 'lanes': lines(g, V, [s for r in d for s in r[1:]], (224, 235, 140), 2)
        elif i == 'cables': lines(g, V, [np.array(r[2:], float).ravel() for r in d], (255, 158, 191), 5)
        elif i == 'plants': dots(g, V, [[p[1], p[2], FUEL[p[3]], 1.4 + math.sqrt(p[4] / 1000) * 1.3] for p in sorted(d['d'], key=lambda p: -p[4])], 2, (0, 0, 0))
        elif i in ('airports', 'ports'): dots(g, V, [[p[1], p[2], '#ffedb2' if i == 'airports' else '#59d9d1'] for p in d], 2.6)
        elif i == 'conflicts': dots(g, V, [[p[1], p[2], '#ef5a4d', min(20, 5 + math.sqrt(p[3]) / 14)] for v in d.values() if isinstance(v, list) for p in v if isinstance(p, list) and len(p) > 3 and isinstance(p[3], (int, float))], 6)
        elif i == 'chokepoints': dots(g, V, [[p[1], p[2], '#ffb648', 11] for p in d], 11)
    return words(finish(V, g), c)
if out.rstrip('/').endswith('icons'):  # python scripts/cards.py cards.json icons
    for name, size, R in (('512', 512, 236), ('192', 192, 236), ('touch', 180, 232), ('mask', 512, 190)):
        W, H = 600, 600; SKY = np.zeros((H, W, 3), np.uint8); SKY[:] = (24, 12, 5); V = View(-52, 22, R=R * 600 // 512, cx=300, cy=300); g = cv2.convertScaleAbs(base(V), alpha=1.12, beta=8); lines(g, V, [a for a in ARCS if len(a) > 8], (255, 196, 140), 2 if size > 200 else 3)
        cv2.imwrite(f'{out}/{name}.png', cv2.resize(finish(V, g), (size, size), interpolation=cv2.INTER_AREA))
    sys.exit()
CO = json.load(open('data/countries.json'))
def one(c):
    try: cv2.imwrite(os.path.join(out, c['f'] + '.jpg'), draw(c), [cv2.IMWRITE_JPEG_QUALITY, 86]); return 0
    except Exception as e: print(c['f'], repr(e)); return 1
if __name__ == '__main__':
    from multiprocessing import get_context
    cv2.setNumThreads(1); todo = [c for c in cards if not only or c['f'] in only]
    with get_context('fork').Pool() as p: bad = sum(p.imap_unordered(one, todo, 8))
    print('drawn', len(todo) - bad, 'failed', bad); sys.exit(bad > 20)
