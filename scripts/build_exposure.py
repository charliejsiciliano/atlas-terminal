#!/usr/bin/env python3
"""Where a company or an ETF is exposed, country by country -> data/x/exposure.json

  exposure = sales x (2/3 of what energy leaves) + operations x (1/3 of it) + energy x its weight

  Sales        what each company reports by country. A region or an "international" line is spread over its countries
               with weights learned from the companies that do name countries. A company that gives no split gets an
               estimate from its industry, its foreign units and its foreign sites. Those two are marked as estimates.
  Operations   factories, buildings and equipment by country where reported, otherwise legal units, sites and headquarters.
  Energy       where the oil and gas behind it comes from: the country's own wells first, imports from the exporters that
               supply the rest. Half of oil follows world output, because oil sells at one world price.
  ETFs         every holding in the fund's latest SEC list goes through the same steps.
Run with --test to print the checks.
"""
import collections, csv, datetime, gzip, io, json, math, re, statistics as st, sys
import build_companies as B
from build_companies import ROOT, X, SUB, NAME, CN, get, dump, log
B.ISO2.update(json.loads((ROOT / 'scripts/iso2.json').read_text())); ISO2 = {k: v if v in NAME else {'REU': 'FRA', 'GLP': 'FRA', 'MTQ': 'FRA', 'GUF': 'FRA', 'MYT': 'FRA', 'BES': 'NLD'}.get(v) for k, v in B.ISO2.items()}; ISO2 = {k: v for k, v in ISO2.items() if v}; ISOS = [i for i in NAME if i != 'ATA']; TEST = '--test' in sys.argv
rd = lambda p: json.loads(gzip.decompress(p.read_bytes()))
def norm(v, to=1.0): s = sum(v.values()); return {k: x / s * to for k, x in v.items()} if s else {}
def add(a, b, w=1.0):
    for k, x in b.items(): a[k] = a.get(k, 0) + x * w
    return a

# ------------------------------------------------------------- countries
LATEST = json.loads((ROOT / 'data/latest.json').read_text()); GDP = {i: LATEST['gdp'][i][0] for i in ISOS if LATEST['gdp'].get(i) and LATEST['gdp'][i][0]}; GDP.setdefault('TWN', 8.8e11)
LAB = {c['id']: c['lab'] for c in B.C}; OFF = {'RUS': .12, 'IRN': 0, 'PRK': 0, 'CUB': 0, 'SYR': 0, 'BLR': .1, 'VEN': .1, 'AFG': .05, 'MMR': .2, 'SDN': .1, 'YEM': .1}  # sanctions and war: western companies have largely left
HAVEN = {'CYM', 'BMU', 'VGB', 'JEY', 'GGY', 'IMN', 'LUX', 'MLT', 'CUW', 'BRB', 'MUS', 'GIB', 'LIE', 'MCO', 'BHS', 'PAN'}
def km(a, b):
    (o, p), (q, r) = LAB[a], LAB[b]; o, p, q, r = map(math.radians, (o, p, q, r)); return 6371 * math.acos(max(-1, min(1, math.sin(p) * math.sin(r) + math.cos(p) * math.cos(r) * math.cos(o - q))))

# ------------------------------------------------------------- what a row in a sales table means
US_CA = re.compile(r'(?i)^(u\.?\s?s\.?|united states)( of america)?\s*(,|and|&)\s*(puerto rico|canada)|^us&can|\(?ucan\)?|^north america(n)?\b(?!.*(excl|other than|outside))|^americas? segment north'); USX = re.compile(r'(?i)^(u\.?\s?s\.?a?\.?|united states( of america)?|domestic|us)\b(?!.*(excl|outside|except))'); FOR = re.compile(r'(?i)outside|international|^int.?l|non.?-?\s?u\.?\s?s|foreign|rest of|all other|^others?\b|other (countr|region|geo|market)|emerging|developed|developing|remaining|worldwide|high.growth')
NONE = re.compile(r'(?i)corporate|eliminat|unallocated|reconcil|intersegment|hedg|geographical area|adjust'); SPECIAL = {'international operated markets': 'AUS CAN FRA DEU ITA POL ESP GBR'.split(), 'international developmental licensed markets': [], 'apmea': None, 'lacc': None, 'jpac': None}
def label(n):
    """(kind, countries): c one country, r region, f somewhere abroad, x not a place"""
    n = re.sub(r'\s*\[?Member\]?$', '', n.replace('\xa0', ' ')); n = re.sub(r'(?i)\s+(operations?|operating|segments?|revenues?|region|net sales)(\s+segments?)?(\s+member)?$', '', re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', n)).strip(' .,'); k = n.lower().strip()
    if len(n) == 2 and n.isupper() and n in ISO2: return 'c', [ISO2[n]]
    k = re.sub(r'^(aflac|tjx|gm|cruise|nike|wynn) ', '', k)
    if re.search(r'las vegas|encore boston|new york|california|texas', k): return 'c', ['USA']
    if re.fullmatch(r'palace|macau|macao', k): return 'c', ['MAC']
    if k == 'atlantic': return 'r', SUB['Europe']
    if k == 'pacific': return 'r', B.APAC
    if NONE.search(k) and not re.search('foreign|international', k): return 'x', []
    if k in ('chinese', 'swiss', 'japanese', 'canadian', 'mexican'): return 'c', [{'chinese': 'CHN', 'swiss': 'CHE', 'japanese': 'JPN', 'canadian': 'CAN', 'mexican': 'MEX'}[k]]
    if re.search(r'(?i)developmental licens', k): return 'f', []
    if k.startswith('international operated markets'): return 'r', SPECIAL['international operated markets']
    q = re.sub(r'^the ', '', re.sub(r'\s*\(.*?\)', '', k)).strip(' .'); iso = CN.get(k) or CN.get(q)
    if iso: return 'c', [iso]
    if m := re.match(r'(.+?),? (republic of|islamic republic of|province of.*)$', q):
        if CN.get(m[1]): return 'c', [CN[m[1]]]
    if re.search(r'greater china|china.*(hong kong|taiwan)', k): return 'r', ['CHN', 'HKG'] + (['TWN'] if re.search('taiwan|greater', k) else [])
    if re.search(r'^(mainland )?china\b', k) and 'exclud' not in k: return 'c', ['CHN']
    if US_CA.search(k): return 'r', ['USA', 'CAN']
    if USX.search(k): return 'c', ['USA']
    a, *x = re.split(r'(?i)excluding|except|\bex-|other than|excl\.?', k, maxsplit=1); drop = {CN[c] for c in CN if x and len(c) > 2 and c in x[0]} | ({'USA'} if x and re.search(r'u\.?s|united states', x[0]) else set())
    if re.search(r'western hemisphere|^(the )?americas?$|americas\b|^other america', a): r = SUB['North America'] + B.LATAM; return 'r', sorted(set(r) - drop - ({'USA'} if 'other' in a else set()))
    if re.search(r'travel retail', k): return 'f', []
    if re.match(r'(?i)^(non-|outside|rest of the world|rest of world|other north)', a) and not re.search('asia|europe|america', a): return 'f', []
    parts = [CN.get(p.strip(' .()"')) or ('USA' if p.strip(' .').lower() in ('us', 'u.s', 'united states') else None) for p in re.split(r'\s*(?:,|/|&|\band\b)\s*', re.sub(r'\bsar\b|\bmainland\b|\(.*', '', a)) if p.strip(' .')]
    if parts and all(parts): return ('c' if len(set(parts)) == 1 else 'r'), sorted(set(parts) - drop)
    a = {'jpac': 'asia pacific', 'apmea': 'asia pacific, middle east and africa', 'apma': 'asia pacific, middle east and africa', 'apec': 'asia pacific', 'lacc': 'latin america', 'apjc': 'asia pacific', 'apj': 'asia pacific', 'apac': 'asia pacific', 'emeai': 'emea', 'ea, au & pmi gtr': 'asia', 'ssea, cis & mea': 'asia, middle east and africa', 'row': 'rest of world', 'imea': 'middle east and africa', 'latam': 'latin america'}.get(a.strip(), a)
    r = sorted({i for rx, L in B.AREA if re.search(rx, a) for i in L if i in NAME and i != 'ATA'} - drop)
    if r: return 'r', r
    if FOR.search(k): return 'f', []
    return '?', []

def pick(rows, tot):
    """The most detailed set of rows that adds up to the total. rows: [label, value]. Returns [(kind, countries, share)] and how much of the total it covers."""
    L = []; seen = set()
    for n, v in rows:
        k, i = label(n)
        if v <= 0 or v > tot * 1.02 or k in 'x?' or (k, tuple(i), round(v)) in seen: continue
        seen.add((k, tuple(i), round(v))); L.append((k, i, v / tot, n))
    best = None; L = sorted(L, key=lambda r: -r[2])[:26]; one = [r for r in L if r[0] == 'c']; U = 2000; T = {0: (0, ())}
    for j, (k, i, v, n) in enumerate(L):
        q = round(v * U)
        for z, (w, ix) in list(T.items()):
            if z + q > U * 1.015: continue
            I = set(i)
            if I and any(I & set(L[m][1]) and (k == 'c') == (L[m][0] == 'c') for m in ix) and k == 'c': continue
            if k == 'c' and i == ['USA'] and any('USA' in L[m][1] and L[m][2] >= v for m in ix if L[m][0] == 'r'): continue  # that region is a total with the US inside it
            nw = w + {'c': 3, 'r': 1.6, 'f': .5}[k] * (.2 + v)
            if z + q not in T or T[z + q][0] < nw: T[z + q] = (nw, ix + (j,))
    full = [(w, z, ix) for z, (w, ix) in T.items() if z >= U * .985 and len(ix) > 1 or z >= U * .97 and any(L[m][0] == 'c' for m in ix) and len(ix) > 1]
    if full: _, z, ix = max(full); return [L[m][:3] for m in ix], z / U
    if one:  # the named countries, and the rest of the total left open
        s, o = 0, []
        for r in one:
            if s + r[2] <= 1.01 and all(r[1] != q[1] for q in o): o.append(r[:3]); s += r[2]
        us = any(r[1] == ['USA'] for r in o)
        if (us or s > .5) and s > .2: return o + ([('f' if us else 'u', [], 1 - s)] if s < .99 else []), 1.0
    if len(L) == 1 and L[0][0] == 'f' and L[0][2] < .6: return [L[0][:3], ('c', ['USA'], 1 - L[0][2])], 1.0
    reg = [r for r in L if r[0] == 'r' and 'USA' in r[1]]
    if reg and reg[0][2] < .995: return [reg[0][:3], ('f', [], 1 - reg[0][2])], 1.0
    return None, 0

# ------------------------------------------------------------- sales tables from four places, best one wins
def score(p): return sum({'c': 1, 'r': .6, 'f': .35, 'u': 0}[k] * v for k, _, v in p) if p else 0
CO = {d['t']: d for q in sorted((ROOT / 'data/co').glob('*.json')) if '.stores' not in q.name for d in [json.loads(q.read_text())]}
REVN = {r[0]: r[5] or 0 for r in json.loads((X / 'companies.json').read_text())}
def tables(t, d):
    o = []; g = (d.get('geo') or {}).get('rev')
    if g: o.append((pick([(r[0] if not r[1] or len(r[1]) > 1 else NAME[r[1][0]], r[2]) for r in g['rows']], g['total']), 'table'))
    q = ROOT / f'cache/co/{t}.json.gz'; raw = (rd(q)['r'].get('geo') or {}) if q.exists() else {}
    if raw.get('rev') and raw['rev'].get('total'): o.append((pick([(r[0] if len(r[1]) != 1 else NAME[r[1][0]], r[2]) for r in raw['rev']['rows']], raw['rev']['total']), 'table'))
    q = ROOT / f'cache/facts/{t}.json.gz'
    if q.exists():
        f = rd(q); lab = lambda m: ISO2.get(m.split(':')[-1], None) and NAME[ISO2[m.split(':')[-1]]] if m.startswith('country:') else f['labels'].get(m.split(':')[-1]) or B.REG.get(m.split(':')[-1]) or m.split(':')[-1]; G = collections.defaultdict(dict); T = {}
        SKIP = ('ConsolidationItemsAxis', 'ConcentrationRiskByTypeAxis', 'ConcentrationRiskByBenchmarkAxis'); rest_of = lambda dims, ax: tuple(sorted((k, m) for k, m in dims.items() if k != ax and k not in SKIP)); W = {}
        for tag, dims, v in f['rows']:
            if 'Operating' not in dims.get('ConsolidationItemsAxis', 'Operating'): continue
            if tag.startswith('Conc'):  # percentages: only shares of the whole company's sales, by country or region
                bm, ty, pl = dims.get('ConcentrationRiskByBenchmarkAxis', ''), dims.get('ConcentrationRiskByTypeAxis', 'Geographic'), lab(dims['StatementGeographicalAxis']).lower()
                if 'Geographic' not in ty or not re.search(r'(?i)revenue|sales|premium', bm) or re.search(r'(?i)segment', bm) or v > 1 or pl in B.STN or re.sub(r' \[member\]', '', pl) in B.STN or len(dims) > 3: continue
                o_ = G[tag, 'StatementGeographicalAxis', ()]; n_ = lab(dims['StatementGeographicalAxis']); o_[n_] = (o_[n_] + v) / 2 if n_ in o_ else v; continue
            W.setdefault((tag, rest_of(dims, '')), v)
            for ax in ('StatementGeographicalAxis', 'SubsegmentsAxis', 'StatementBusinessSegmentsAxis'):
                if ax in dims: G[tag, ax, rest_of(dims, ax)].setdefault(lab(dims[ax]), v)
            if not dims: T[tag] = max(v, T.get(tag, 0))
        big = max(max(T.values(), default=0), REVN.get(t, 0) * .9e6)
        for (tag, ax, rest), m in list(G.items()):  # "Brazil, Latin America segment": add the slices up when the plain total is missing
            if ax == 'StatementGeographicalAxis' and len(rest) == 1:
                for n, v in m.items(): Z = G[tag, ax, (rest[0][0], '+')]; Z[n] = Z.get(n, 0) + v
        for (tag, ax, rest), m in list(G.items()):
            if rest and rest[0][1] == '+': m = {**m, **G.get((tag, ax, ()), {})}
            pc = tag == 'ConcentrationRiskPercentage'; tot = 1 if pc else T.get(tag) or big; geo = ax == 'StatementGeographicalAxis'; whole = not rest or pc or rest[0][1] == '+'
            if not whole: tot = W.get((tag, rest), 0) or max([W.get((tg, rest), 0) for tg in T] or [0])
            m = {n: v for n, v in m.items() if v > 0 and label(n)[0] in 'crf' and (geo or not BUSINESS.search(n) and len(n) > 2 and not re.match(r'(?i)(all |corporate and |corporate / )?others?( segments?| operations)?$', n))}; s = sum(m.values()); K = {label(n)[0] for n in m}; two = len(m) == 2 and K == {'c', 'f'} and any(label(n)[1] == ['USA'] for n in m)
            if s > 1.1 * tot and len(m) > 4 and any(re.match(r'(?i)total ', n) for n in m): m = {n: v for n, v in m.items() if not re.match(r'(?i)total ', n)}; s = sum(m.values())
            if m and (not tot and s > .7 * big or two and s > 1.005 * tot): tot = s
            if not tot or not pc and tot < .7 * big: continue
            if m and tot and not geo and .03 * tot < s < .5 * tot and not rest and 'USA' not in {i for n in m for i in label(n)[1]} and abs(sum(v for v in G[tag, ax, rest].values() if v > 0) / tot - 1) < .08:  # "Canada" and "International" units next to named US ones
                o.append((([(*label(n), v / tot) for n, v in m.items()] + [('c', ['USA'], 1 - s / tot)], .95), 'facts')); continue
            if not m or s < .3 * tot and not (geo and len(m) == 1 and K == {'f'}): continue
            if not geo and s < .85 * tot: continue
            if (z := pick(list(m.items()), tot) if len(m) > 1 else (pick(list(m.items()), tot)[0], .5))[0] and not (s < .985 * tot and K >= {'c', 'f'} and len(m) == 2): o.append((z, 'facts'))
            if s < .985 * tot and len(m) > 1 and any('USA' in label(n)[1] for n in m) and (s > .85 * tot or K == {'c', 'f'} and geo) and (z := pick(list(m.items()), s))[0] and abs(z[1] - 1) < .02: o.append(((z[0], .97), 'facts'))
    return o, raw.get('ast')
BUSINESS = re.compile(r'(?i)insur|p&c|commercial|personal|global|franchis|services|bank|store|supply|refin|generation|wealth|advis')
def merge(o):
    """Named countries from one table and regions from another: put the countries inside their regions."""
    A = [p for (p, c), _ in o if p]; out = []
    for p in A:
        one = [r for r in p if r[0] == 'c']; left = sum(r[2] for r in p if r[0] in 'fu')
        if not one or left < .08: continue
        for q in A:
            if q is p or sum(r[0] == 'r' for r in q) < 2: continue
            base = {r[1][0] for r in q if r[0] == 'c'}; use = {r[1][0]: r[2] for r in q if r[0] == 'c'}; reg = []; bad = False; took = set()
            for r in one: use.setdefault(r[1][0], r[2])
            for r in sorted((r for r in q if r[0] == 'r'), key=lambda r: len(r[1])):
                ins = [i for i in use if i in r[1] and i not in base and i not in took]; w = r[2] - sum(use[i] for i in ins); took |= set(ins)
                if w < -.03 or w > .25 * use.get('USA', 1) and set(r[1]) - set(use) == {'CAN'}: bad = True
                if w > .003 and set(r[1]) - set(use): reg.append(('r', [i for i in r[1] if i not in use], w))
            if bad or any(i not in took and i not in base for i in use): continue
            z = [('c', [i], v) for i, v in use.items()] + reg + [r for r in q if r[0] in 'fu']; t = sum(r[2] for r in z)
            if .95 < t < 1.05: out.append((([(k, i, v / t) for k, i, v in z], 1.0), 'merged'))
    return o + out
def best(o): o = [(score(p) * min(1, c), p, w) for (p, c), w in merge(o) if p]; return max(o, key=lambda z: z[0])[1:] if o else (None, None)


# ------------------------------------------------------------- weights for spreading "Europe" or "international" over countries
TT = {i: 1.0 for i in ISOS}; EXPO = .7; SUBW = 0
def weight(i, subs, n): return GDP.get(i, 1e8) ** EXPO * TT[i] * OFF.get(i, 1) * (1 + SUBW * min(1, 8 * subs.get(i, 0) / n if n else 0) * (.15 if i in HAVEN else 1))
def spread(isos, subs, home='USA', skip=()):
    many = len(isos or ISOS) > 3; w = norm({i: weight(i, {}, 0) * ((20 if many else 8) if i == home == 'USA' else 5 if i == home else 1) for i in (isos or ISOS) if i not in skip})
    if isos is None and (ft := {i: v for i, v in subs.items() if i in w}): w = add(norm(w, 1 - FL), norm(ft), FL)  # for "international", lean on where the company has units
    return w
def sales(p, subs, home='USA'):
    """Splits a table into what was reported by country, and what had to be spread."""
    rep, est = {}, {}; named = {i[0] for k, i, _ in p if k == 'c'}; t = sum(v for *_, v in p); q = collections.Counter()
    for k, i, v in p:
        v /= t; q[k] += v
        if k == 'c': add(rep, {i[0]: v})
        elif k == 'r':
            left = [x for x in i if x not in named]
            if left == ['CAN'] and 'USA' in named and v > .1: add(est, {'USA': v - .07 * v, 'CAN': .07 * v}); continue  # "North America" next to a US line: nearly all of it is still the US
            add(est, spread(left or i, subs, home), v)
        elif k == 'f': add(est, spread(None, subs, home, named | {home}), v)
        else: add(est, spread(None, subs, home), v)
    return rep, est, q
def learn(P):
    """How much bigger or smaller a country is in company sales than its economy alone suggests, from companies that name it."""
    r = collections.defaultdict(list)
    for p, subs in P:
        one = {i[0]: v for k, i, v in p if k == 'c' and i[0] != 'USA' and v > .002}
        if len(one) < 2: continue
        n = sum(v for i, v in subs.items() if i != 'USA'); lw = {i: math.log(v) - math.log(weight(i, subs, n) / TT[i]) for i, v in one.items()}; m = st.mean(lw.values()); [r[i].append((x - m)) for i, x in lw.items()]
    for i, x in r.items(): TT[i] = math.exp(max(-1.2, min(1.2, st.median(x) * len(x) / (len(x) + 6))))
def tv(a, b): return sum(abs(a.get(i, 0) - b.get(i, 0)) for i in set(a) | set(b)) / 2

# ------------------------------------------------------------- what a company with no split probably looks like
def feats(d, ast):
    s = {i: v for i, v in (d.get('subs') or {}).items()}; n = sum(s.values()); fs = sum(v for i, v in s.items() if i != 'USA' and i not in HAVEN) / n if n > 4 else None
    si = collections.Counter([p[2] for p in d.get('places') or []] + ['USA'] * len(d.get('fac') or []) + [w[4] if len(w) > 4 else near(w[2], w[3]) for w in d.get('wd') or []]); m = sum(si.values()); return fs, (1 - si['USA'] / m if m > 3 else None), (1 - ast.get('USA', 0) if ast else None), si
_pts = None
def near(lo, la):  # the country of the closest town, close enough for counting sites
    global _pts
    import numpy as np
    if _pts is None:
        g = json.loads(gzip.decompress((ROOT / 'scripts/places.json.gz').read_bytes())); r = [('USA', x[2], x[3]) for x in g['us']] + [(x[1], x[2], x[3]) for x in g['world']]; _pts = ([x[0] for x in r], np.array([x[1:] for x in r], float))
    return _pts[0][int(np.argmin(((_pts[1][:, 0] - lo) * math.cos(math.radians(la))) ** 2 + (_pts[1][:, 1] - la) ** 2))]
FEET = {}
def feet(d):
    """Where a company has legal units and sites abroad: a hint for sales it reports only as "international"."""
    t = d['t']
    if t not in FEET:
        a = {i: math.sqrt(n) * (.1 if i in HAVEN else 1) for i, n in (d.get('subs') or {}).items() if i in NAME and i != 'USA'}; b = {i: math.sqrt(n) for i, n in collections.Counter(p[2] for p in d.get('places') or []).items() if i in NAME and i != 'USA'}
        v = norm(add(add({}, norm(a)), norm(b), .6)) if a or b else {}; FEET[t] = norm({i: x * GDP.get(i, 1e8) ** FG * OFF.get(i, 1) for i, x in v.items()}) if len(v) > 3 else {}
    return FEET[t]
FG, FL = .5, .7


# sites and legal units say little about how much; they are only used where nothing better is reported
def table_vec(rows, tot, home='USA', ft={}):
    p, c = pick(rows, tot)
    if not p: return None, None
    r, e, _ = sales(p, ft, home); return r, e
def operations(d, ast, home='USA'):
    if ast and ast.get('total'):
        r, e = table_vec([(x[0] if len(x[1]) != 1 else NAME[x[1][0]], x[2]) for x in ast['rows']], ast['total'], home, feet(d))
        if r is not None and sum(r.values()) > .3: return r, e, 'assets'
    v = {}; subs = {i: math.sqrt(n) * (.1 if i in HAVEN else 1) for i, n in (d.get('subs') or {}).items() if i in NAME}; si = {i: math.sqrt(n) for i, n in feats(d, None)[3].items() if i in NAME}; hq = (d.get('ll') or [0, 0, home])[2]
    for x, w in ((subs, .5), (si, .5)):
        if x: add(v, norm(x), w)
    v = norm(v) if v else {hq: 1.0}; f = OPS_A + OPS_B * (1 - v.get(home, 0)); out = {i: x for i, x in v.items() if i != home}; out = norm(out, min(f, .9)) if out else {}; out[home] = out.get(home, 0) + 1 - sum(out.values()); return {}, out, 'units'
OPS_A, OPS_B = 0, .5

# ------------------------------------------------------------- oil and gas
def energy_tables():
    p = ROOT / 'cache/energy.json'
    try:
        E = collections.defaultdict(dict)
        for r in csv.DictReader(io.StringIO(get('https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv', timeout=180).decode())):
            i = {'OWID_KOS': 'XKX'}.get(r['iso_code'], r['iso_code'])
            if i in NAME and int(r['year']) >= 2018:
                for k in ('oil_production', 'gas_production', 'oil_consumption', 'gas_consumption'):
                    if r[k]: E[i][k] = round(float(r[k]), 2)
        if len(E) > 60: dump(p, E)
    except Exception as x: log('energy table kept from last time:', type(x).__name__, x)
    return json.loads(p.read_text())
EN = energy_tables(); WEST = set(SUB['Northern Europe'] + SUB['Western Europe'] + SUB['Southern Europe'] + ['USA', 'CAN', 'GBR', 'DEU', 'JPN', 'KOR', 'TWN', 'AUS', 'NZL', 'POL', 'CZE', 'FIN', 'EST', 'LVA', 'LTU', 'ROU', 'BGR'])
def source(i, f):
    """Where the oil or gas burned in country i comes from."""
    p, c = EN.get(i, {}).get(f + '_production', 0), EN.get(i, {}).get(f + '_consumption', 0); own = 1 if p and not c else min(1, p / c) if c else 0; out = {i: own} if own else {}
    if own < 1:
        w = {}
        for j, x in EN.items():
            net = x.get(f + '_production', 0) - x.get(f + '_consumption', 0)
            if net <= 0 or j == i or i in WEST and j in ('RUS', 'IRN', 'VEN'): continue
            w[j] = net / (1 + km(i, j) / (2500 if f == 'gas' else 7000))
        add(out, norm(w), 1 - own)
    return out
WORLD_OIL = norm({i: x.get('oil_production', 0) for i, x in EN.items()}); FUEL = {}
def fuel(i):
    if i not in FUEL:
        o, g = EN.get(i, {}).get('oil_consumption', 1), EN.get(i, {}).get('gas_consumption', .6); oil = norm(add(add({}, source(i, 'oil'), .5), WORLD_OIL, .5)); FUEL[i] = add({k: v * o / (o + g) for k, v in oil.items()}, source(i, 'gas'), g / (o + g))
    return FUEL[i]
EWT = [(.40, r'Exploration & Production|Integrated Oil|Oil & Gas (Equip|Refin|Storage)'), (.25, r'Airlines|Cruise|Commodity Chem|Fertilizer|Industrial Gases|Gas Util|Independent Power|Construction Materials|Steel|Shipping|Marine'), (.18, r'Electric Util|Multi-Util|Air Freight|Cargo Ground|Rail|Specialty Chem|Containers|Packaging Products|Copper|Gold|Passenger Ground|Environmental'), (.10, r'Automobile|Machinery|Aerospace|Building Products|Packaged Foods|Soft Drinks|Agricultural|Distill|Tobacco|Household|Personal Care|Restaurants|Distribut|Homebuild|Hotels|Casinos|Industrial Congl|Electrical|Construction &|Semiconductor|Food|Merchandise|Water|Data Center|Electronic|Automotive|Apparel|Footwear|Trading Comp|Heavy')]
def eweight(sub): return next((w for w, rx in EWT if re.search(rx, sub or '')), .04)
def energy(S, O, sub):
    if re.search(EWT[0][1], sub or ''): # a producer earns where it pumps, and its price is set by world output
        return norm(add(add({}, O, .6), WORLD_OIL, .4))
    out = {}
    for v, w in ((S, .5), (O, .5)):
        for i, x in v.items():
            if x > .002: add(out, fuel(i), x * w)
    return norm(out)

DOMESTIC = re.compile(r'(?i)utilit|diversified banks|homebuild|managed health|health care facilit|regional bank|water|rail |multi-family|single-family|self-storage|retail reit|office reit|health care reit|hotel|casualty|consumer finance|environmental|gas storage|oil & gas (storage|refin|explor)|food retail|automotive retail|other specialty|construction materials|wireless|integrated telecom|cable')

# ------------------------------------------------------------- names, so a fund's holdings can be matched to companies
def key(s):
    s = re.sub(r'/[A-Za-z ]{2,4}/?$|\(.*?\)|/The$', '', s).lower().replace('&', ' and ').replace("'", '').replace('.com', ' '); s = re.sub(r'[^a-z0-9 ]', ' ', re.sub(r'\b([a-z])\.(?=[a-z]\b)', r'\1', s))
    s = re.sub(r'\b(the|inc|incorporated|corp|corporation|company|companies|co|cos|com|ltd|limited|plc|llc|lp|sa|ag|nv|se|ab|asa|spa|oyj|class [a-c]|cl [a-c]|ordinary shares|reit|holdings?|group|trust|bancorp|international|intl|new|and|de|del|common stock|adr|sponsored|registered|n v|s a|a s|as|kk|bhd|tbk|pt|publ|rights?|n)\b', ' ', s); return re.sub(r'\s+', '', s)
ALSO = {'AOS': 'smith a o', 'BF.B': 'brown forman', 'BNY': 'bank of new york mellon', 'DD': 'dupont nemours', 'EL': 'estee lauder', 'GEHC': 'ge healthcare technologies', 'HIG': 'hartford insurance', 'HRL': 'hormel foods', 'JBHT': 'hunt j b transport services', 'LYB': 'lyondellbasell industries', 'MGM': 'mgm resorts', 'MRSH': 'marsh and mclennan', 'NCLH': 'norwegian cruise line', 'RCL': 'royal caribbean cruises', 'SKYD': 'warner bros discovery', 'SLB': 'slb', 'SMCI': 'super micro computer', 'SN': 'sharkninja', 'TTWO': 'take two interactive software', 'WAB': 'westinghouse air brake technologies', 'VYLR': 'conagra brands', 'LHX': 'l3harris technologies', 'CTSH': 'cognizant technology solutions', 'XOM': 'exxonmobil', 'GOOGL': 'alphabet', 'FOXA': 'fox', 'NWSA': 'news', 'BRK.B': 'berkshire hathaway', 'META': 'meta platforms'}

def main():
    M = rd(ROOT / 'cache/market.json.gz'); old = json.loads((X / 'exposure.json').read_text()) if (X / 'exposure.json').exists() else {}
    def mtab(m, kind='r'):
        G, T = collections.defaultdict(dict), {}
        for r in m['rows']:
            if r[0] != kind: continue
            g = (r[1], len(r) > 5)
            if r[2] and (not g[1] or label(r[2])[0] in 'cr' and not BUSINESS.search(r[2])): G[g][r[2]] = max(r[3], G[g].get(r[2], 0))
            elif not r[2]: T[r[1]] = max(r[3], T.get(r[1], 0))
        o = []
        for (tag, seg), g in G.items():
            tot, s_ = T.get(tag) or max(T.values(), default=0), sum(v for n, v in g.items() if label(n)[0] in 'crf')
            if tot and (s_ < .5 * tot or seg and s_ < .9 * tot): continue
            if not tot: tot = s_
            if tot > 0: o.append((pick(list(g.items()), tot), 'table'))
        return best(o)[0]
    # 1. sales tables
    P, AS = {}, {}
    for t, d in CO.items():
        o, a = tables(t, d); m = M.get(str(d.get('cik') or '').lstrip('0')); mp = mtab(m) if m else None
        if mp and not best(o)[0]: o.append(((mp, .98), 'market'))
        P[t], AS[t] = best(o)[0], a
    MP = {k: p for k, m in M.items() if (p := mtab(m))}
    learn([(p, {}) for p in list(MP.values()) if any('USA' in i for _, i, _ in p)] + [(p, {}) for k, p in P.items() if p])
    OWN = {t for t, p in P.items() if p}; notes = json.loads((ROOT / 'scripts/sales_notes.json').read_text()) if (ROOT / 'scripts/sales_notes.json').exists() else {}
    for t, n in notes.items():
        if t in CO and (not P[t] or n.get('better')): P[t] = [(k, i, v) for k, i, v in ((*label(a), v) for a, v in n['rows'].items())]
    # 2. companies that give no split: foreign share from industry, foreign units, foreign equipment
    import numpy as np
    known = {t: sales(p, feet(CO[t])) for t, p in P.items() if p}; f_of = {t: 1 - r.get('USA', 0) - e.get('USA', 0) for t, (r, e, q) in known.items()}; OPS = {t: operations(d, AS[t]) for t, d in CO.items()}
    def row(t):
        d = CO[t]; r, e, how = OPS[t]; fs = feats(d, None)[0]; dom = bool(DOMESTIC.search(d['sub'])); return [1, dom, fs if fs is not None else .25, fs is None, (1 - r.get('USA', 0) - e.get('USA', 0)) if how == 'assets' else .2, how != 'assets'] + [d['sector'] == x for x in SECT]
    SECT = sorted({d['sector'] for d in CO.values()}); T = sorted(f_of); Amat = np.array([row(t) for t in T], float); y = np.array([f_of[t] for t in T]); R = np.eye(Amat.shape[1]) * 1.5; R[0, 0] = .01
    fit = lambda a, b: np.linalg.solve(a.T @ a + R, a.T @ b); H = Amat @ np.linalg.solve(Amat.T @ Amat + R, Amat.T); pred = Amat @ fit(Amat, y); res = (y - pred) / (1 - np.diag(H)); loo = y - res; mae = float(np.mean(np.abs(np.clip(loo, 0, .95) - y))); beta = fit(Amat, y)
    # the SEC makes a company list foreign sales when they matter, so silence itself points to mostly domestic sales
    HUSH = .5
    S = {}
    for t, d in CO.items():
        if t in known: S[t] = known[t]; continue
        f = float(np.clip(np.array(row(t), float) @ beta, 0, .9)) * (.12 if DOMESTIC.search(d['sub']) else HUSH); S[t] = ({}, add({'USA': 1 - f}, spread(None, {}, skip={'USA'}), f), collections.Counter(n=1))
    # operations where no equipment by country is given: foreign part from legal units, sites and sales, fitted on the companies that do give it
    share = lambda v: 1 - sum(x.get('USA', 0) for x in v[:2]); un = {t: operations(d, None) for t, d in CO.items()}
    cols = lambda t: [1, share(S[t]), feats(CO[t], None)[0] if feats(CO[t], None)[0] is not None else share(S[t]) * .6]; TA = [t for t in CO if OPS[t][2] == 'assets' and t in known]; a_ = np.array([cols(t) for t in TA], float); b_ = np.array([share(OPS[t]) for t in TA]); c_, *_ = np.linalg.lstsq(a_, b_, rcond=None)
    if TEST: print('operations fit', np.round(c_, 2), 'miss', round(float(np.mean(np.abs(a_ @ c_ - b_))), 3))
    for t, d in CO.items():
        if OPS[t][2] == 'assets': continue
        f = float(np.clip(np.array(cols(t), float) @ c_, 0, .9)) if share(S[t]) > .06 else share(S[t]); f = min(f, share(S[t]) * 1.3 + .1); base = {i: v for i, v in un[t][1].items() if i != 'USA' and v > 0}; se = {i: v for i, v in add(dict(S[t][0]), S[t][1]).items() if i != 'USA'}
        base = norm(add(norm(base, .6), norm(se), .4)) if len(base) > 3 else norm(se); OPS[t] = ({}, add({'USA': 1 - f}, base, f), 'units')
    # 3. everything else that files with the SEC
    MS = {}
    for k, m in M.items():
        c = ISO2.get(m['c']) or ('USA' if m['form'][:2] == '10' else None); p = MP.get(k)
        if p: r, e, q = sales(p, {}, c or 'USA'); MS[k] = (r, e, q, c, m)
        elif c == 'USA': MS[k] = ({}, add({'USA': .97}, spread(None, {}, skip={'USA'}), .03), collections.Counter(n=1), c, m)
    home = collections.defaultdict(list)
    for k, (r, e, q, c, m) in MS.items():
        if c and c != 'USA' and not q['n']: home[c].append(r.get(c, 0) + e.get(c, 0))
    if TEST: print('home share of sales, foreign filers:', {c: (round(st.median(v), 2), len(v)) for c, v in home.items() if len(v) > 4})

    # 4. blend parts for each company
    def pack(v, floor=6):
        z = sorted(((IX[i], round(x * 1e4)) for i, x in v.items() if x > 0), key=lambda r: -r[1]); return [n for i, x in z if x >= floor for n in (i, x)]
    IX = {i: n for n, i in enumerate(ISOS)}; out = {'iso': ISOS, 'on': datetime.date.today().isoformat(), 'miss': round(mae * 100), 'c': {}, 'f': {}}; full = {}
    for t, d in CO.items():
        r, e, q = S[t]; o, oe, how = OPS[t]; T_ = add(dict(r), e); N = energy(norm(T_), norm(add(dict(o), oe)), d['sub']); w = eweight(d['sub']); z = sum(T_.values()); full[t] = (norm(r, sum(r.values()) / z), norm(e, sum(e.values()) / z), norm(o, sum(o.values())), oe, N, w)
        kind = 'n' if q['n'] else 'c' if q['c'] >= .8 else 'r' if q['c'] + q['r'] >= .5 else 'p'; out['c'][t] = [kind, round(w * 100), *map(pack, full[t][:5])] + ([notes[t]['src'], notes[t]['say']] if t in notes and not known.get(t) is None and (notes[t].get('better') or t not in OWN) else [])
    # 5. ETFs
    def blank(): return [{}, {}, {}, {}, {}]
    names = {key(d['n']): t for t, d in CO.items()} | {key(v): t for t, v in ALSO.items() if t in CO}; mk = {key(m['n']): k for k, m in M.items()}; cik = {str(d.get('cik') or '').lstrip('0'): t for t, d in CO.items()}
    for k, m in M.items():
        if k in cik: names.setdefault(key(m['n']), cik[k])
    FU = {o['t']: o for q_ in sorted((ROOT / 'cache/funds').glob('*.gz')) for o in [rd(q_)]}; isin = {}
    for t in ('SPY', 'VOO', 'IVV', 'VTI', 'QQQ'):
        for h in FU.get(t, {}).get('h', []):
            if key(h[0]) in names and h[1] not in ('N/A', ''): isin[h[1]] = names[key(h[0])]
    fname = {key(o['name'] or ''): t for t, o in FU.items()}; sic = collections.defaultdict(collections.Counter)
    for k, t in cik.items():
        if k in M: [sic[M[k]['sic'][:n]].update([(CO[t]['sector'], CO[t]['sub'])]) for n in (2, 3, 4)]
    def industry(code):
        for n in (4, 3, 2):
            if sic.get((code or '')[:n]): return sic[code[:n]].most_common(1)[0][0]
        return (None, None)
    RICH = set('JPN TWN KOR GBR FRA DEU CHE NLD SWE DNK ITA ESP NOR FIN BEL IRL ISR AUT CAN'.split()); HOME = dict(zip('JPN TWN KOR CHN HKG IND BRA MEX ZAF SAU ARE AUS CAN GBR FRA DEU CHE NLD SWE DNK ITA ESP NOR FIN BEL IRL ISR SGP NZL AUT PRT LUX'.split(), (.5, .15, .35, .87, .6, .77, .7, .6, .6, .75, .7, .6, .5, .25, .22, .22, .1, .15, .15, .1, .4, .35, .45, .15, .25, .05, .25, .4, .7, .4, .5, .1))); LOCAL = re.compile(r'(?i)bank|banco|financ|insur|assur|telec|telef|electric power|power|energia|energy of|gas|water|railway|real estate|propert|reit|land|supermarket|retail|hospital|life|capital|mobile|airport'); memo = {}
    def issuer(c, name):
        loc = bool(LOCAL.search(name)); k = (c, loc)
        if k not in memo:
            h = HOME.get(c, .75); h = max(h, .62 if c in HOME and h < .6 else .9) if loc else h; w = {i: weight(i, {}, 0) * ((3.6 if c in RICH else 1.3) if i == 'USA' else 1) / (1 + km(c, i) / 5000) for i in ISOS if i != c}; memo[k] = add({c: h}, norm(w), 1 - h)
        return memo[k]
    other = {}
    def sec(k):
        if k not in other:
            r, e, q, c, m = MS[k]; z = sum(r.values()) + sum(e.values()); r, e = norm(r, sum(r.values()) / z), norm(e, sum(e.values()) / z); a = mtab(m, 'a'); o, oe = ({}, {})
            if a: o, oe, _ = sales(a, {}, c or 'USA')
            else: oe = add(add({}, r, .5), e, .5); oe = add(oe, {c or 'USA': .5})
            sub = industry(m['sic'])[1]; other[k] = (r, e, o, oe, energy(add(dict(r), e), norm(add(dict(o), oe)), sub), eweight(sub))
        return other[k]
    TAX = {'KY': 'CHN', 'BM': 'HKG', 'VG': 'CHN', 'JE': 'GBR', 'GG': 'GBR', 'LU': 'LUX', 'CW': 'USA', 'MH': 'GRC', 'PA': 'USA', 'LR': 'USA', 'AN': 'USA', 'XX': None}
    def abroad(m): c = m['c'] or m['inc'] or ('CN' if 'XUNLEI' in m['n'].upper() else ''); return TAX[c] if c in TAX else ISO2.get(c)
    def country(h):
        c, i = h[3], h[1][:2]
        if c == 'HK' and i in ('KY', 'CN', 'BM'): c = 'CN'
        c = i if c in ('KY', 'BM', 'VG', 'JE', 'GG', 'XX', '', 'N/A') and i in ISO2 and i not in TAX else c; return TAX[c] if c in TAX else ISO2.get(c)
    CASH = re.compile(r'(?i)liquidity fund|cash funds|money market|treasury obligations|government & agency|state street (global advisors|institutional|navigator)|securities lending|collateral|repurchase|blackrock (funds iii|global$)')
    def fund(t, depth=0):
        o = FU[t]; A = blank(); W = collections.Counter(); top = collections.Counter(); sect = collections.Counter(); we = tot = 0
        for h in o['h'] + [['', '', '', k.split('|')[0], v, k.split('|')[1]] for k, v in o['rest'].items()]:
            pct, cat = h[4], h[5]
            if cat == 'STIV' and re.search(r'(?i)united states (treasury|of america)|treasury bill|u\.?s\.? treasury', h[0] or 'x'): cat = 'DBT'
            if pct <= 0 or cat in ('STIV', 'RA', 'DFE', 'DE', 'DCR', 'DIR', 'currency', 'FOREIGN CURRENCY') or CASH.search(h[0]): continue
            n = key(h[0]) if h[0] else ''; T_ = isin.get(h[1]) or (names.get(n) if n else None); sub_ = fname.get(n) or next((x for k, x in fname.items() if n and len(n) > 12 and (n in k or k in n)), None) if cat in ('ETF', 'EC', 'RF', 'EP', 'OTH') and re.search(r'(?i)\b(etf|index fund|ishares|vanguard)\b', h[0]) else None
            if sub_ and sub_ != t and depth < 2: v = fund(sub_, depth + 1); [add(A[j], v['v'][j], pct) for j in range(5)]; we += pct * v['w']; [top.update({k: x * pct}) for k, x in v['top'].items()]; [sect.update({k: x * pct}) for k, x in v['sect'].items()]; [W.update({k: x * pct}) for k, x in v['W'].items()]; tot += pct; continue
            c = country(h)
            if n and not T_ and n in mk and M[mk[n]]['form'][:2] in ('20', '40'): c = abroad(M[mk[n]]) or c
            if h[0] and re.search(r'(?i)real estate ii index', h[0]): continue
            if re.search(r'(?i)\bbond\b.*etf|aggregate bon', h[0]): cat = 'DBT'
            if cat[:3] in ('DBT', 'ABS', 'LON', 'SN', 'MBS') or cat == 'DBT':
                if not c: continue
                for j in (0, 2, 4): add(A[j], {c: pct})
                W['bond'] += pct; tot += pct; sect['Bonds'] += pct; continue
            if T_: v = full[T_]; W['sp'] += pct; top[T_] += pct; sect[CO[T_]['sector']] += pct
            elif n in ABROAD: v = ABROAD[n]; W['sec'] += pct; sect['Other'] += pct
            elif n and n in mk and mk[n] in MS and not (MS[mk[n]][2]['n'] and c and c != 'USA'): v = sec(mk[n]); W['sec' if not MS[mk[n]][2]['n'] else 'silent'] += pct; sect[industry(M[mk[n]]['sic'])[0] or 'Other'] += pct
            elif c == 'USA': v = USONLY; W['silent'] += pct; sect['Other'] += pct
            elif c: x = issuer(c, h[0]); k_ = ('iss', c, bool(LOCAL.search(h[0]))); other.setdefault(k_, ({}, x, {}, add(add({}, x, .5), {c: .5}), energy(x, {c: 1.0}, None), .08)); v = other[k_]; W['country'] += pct; sect['Other'] += pct
            else: continue
            for j in range(5): add(A[j], v[j], pct)
            we += pct * v[5]; tot += pct
            if n and not T_ and h[4] >= 1: top['~' + h[0][:40]] += pct
        if not tot: return None
        return {'v': [norm(a, sum(a.values()) / tot) for a in A], 'w': we / tot, 'top': {k: v / tot for k, v in top.items()}, 'sect': {k: v / tot for k, v in sect.items()}, 'W': {k: v / tot for k, v in W.items()}, 'tot': tot}
    ABROAD, seen = {}, set()
    for k, a in notes.items():
        if k[0] == '~': c_ = a['home']; r, e, _ = sales([(*label(x), y) for x, y in a['rows'].items()], {}, c_); ABROAD[key(k[1:])] = (r, e, {}, add(add(add({}, r, .5), e, .5), {c_: .5}), energy(add(dict(r), e), {c_: 1.0}, None), .1)
    USONLY = ({}, add({'USA': .97}, spread(None, {}, skip={'USA'}), .03), {}, {'USA': 1.0}, fuel('USA'), .08)
    for t in FU:
        v = fund(t)
        if not v: log('no usable holdings', t); continue
        nm = title(FU[t]['name'] or t); out['f'][t] = [nm, FU[t]['end'], round(v['w'] * 100), *map(pack, v['v']), {k: round(x * 100) for k, x in v['W'].items() if x >= .005}, [y for k, x in sorted(v['top'].items(), key=lambda z: -z[1])[:30] if x >= .002 for y in (k, round(x * 1e4))], {k: round(x * 100) for k, x in v['sect'].items() if x >= .005}]
    # 6. other stocks listed in the US, biggest first
    more, alias = {}, {'GOOG': 'GOOGL', 'BRK.A': 'BRK.B', 'FOX': 'FOXA', 'NWS': 'NWSA', 'BF.A': 'BF.B'}; nice = {key(h[0]): h[0] for f_ in ('VEU', 'VT', 'VTI', 'VXUS') for h in FU.get(f_, {}).get('h', []) if not h[0].isupper()}
    if (ROOT / 'cache/tickers.json.gz').exists():
        for tk, ck, nm in [['TSM', 1046179, 'Taiwan Semiconductor (TSMC)'], ['XNET', 1510593, 'Xunlei Limited']] + rd(ROOT / 'cache/tickers.json.gz'):
            tk = tk.replace('-', '.'); ck = str(ck)
            if tk in CO or tk in FU or len(more) >= 1400 and tk != 'XNET': continue
            if ck in cik: alias[tk] = cik[ck]; continue
            if ck not in M or ck in seen or not M[ck]['sic'] or M[ck]['sic'] == '6221' or len(tk) > 5: continue
            seen.add(ck); m = M[ck]; far = m['form'][:2] in ('20', '40')
            if ck in MS and not (MS[ck][2]['n'] and far): v = sec(ck); q = MS[ck][2]; kind = 'n' if q['n'] else 'c' if q['c'] >= .8 else 'r' if q['c'] + q['r'] >= .5 else 'p'
            elif far and (c := abroad(m)): x = issuer(c, m['n']); v = ({}, x, {}, add(add({}, x, .5), {c: .5}), energy(x, {c: 1.0}, industry(m['sic'])[1]), eweight(industry(m['sic'])[1])); kind = 'n'
            else: continue
            more[tk] = [nice.get(key(nm)) or tidy_name(nm), kind, round(v[5] * 100), *(pack(a, 25) for a in v[:5]), industry(m['sic'])[0] or 'Other']
        dump(X / 'exposure2.json', {'c': more, 'same': alias}); log('other stocks', len(more))
    if len(out['f']) < .8 * len(old.get('f', {})) or len(out['c']) < 400: sys.exit('Too little data, keeping the last exposure file')
    dump(X / 'exposure.json', out); log('exposure', len(out['c']), 'companies,', len(out['f']), 'funds, typical miss', out['miss'], 'points'); return locals()
def tidy_name(s): s = re.sub(r'\s*/[A-Z]{2,4}/?$', '', s); return re.sub(r'\b(Plc|Nv|Sa|Ag|Se|Adr|Llc|Lp|Usa|Us|Ii|Iii|Ab|Asa)\b', lambda m: m[0].upper(), s.title().replace("'S", "'s")) if s.isupper() else s
def title(s):
    s = re.sub(r'\((R|TM|SM)\)|[®™]', '', s, flags=re.I); s = ' '.join('Cap' if w == 'CAP' else w if not w.isupper() or len(w) < 4 or w in ('MSCI', 'FTSE', 'SPDR', 'EAFE', 'KBWB', 'CRSP', 'STOXX', 'NYSE', 'BRIC', 'REIT') or re.search(r'[\d&.]', w) else w.capitalize() for w in s.split()); return re.sub(r'\s*,? ?Series 1$|^Vanguard\s+(?=Vanguard)', '', s).strip()


if __name__ == '__main__': main()
