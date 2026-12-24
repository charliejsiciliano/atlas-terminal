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
import collections, csv, gzip, io, json, math, re, statistics as st, sys
import build_companies as B
from build_companies import ROOT, X, SUB, NAME, CN, get, dump, log
B.ISO2.update(json.loads((ROOT / 'scripts/iso2.json').read_text())); ISO2 = B.ISO2; ISOS = [i for i in NAME if i != 'ATA']; TEST = '--test' in sys.argv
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
            W.setdefault((tag, rest_of(dims, '')), v)
            for ax in ('StatementGeographicalAxis', 'SubsegmentsAxis', 'StatementBusinessSegmentsAxis'):
                if ax in dims: G[tag, ax, rest_of(dims, ax)].setdefault(lab(dims[ax]), v)
            if not dims: T[tag] = v
        big = max(T.values(), default=0)
        for (tag, ax, rest), m in list(G.items()):  # "Brazil, Latin America segment": add the slices up when the plain total is missing
            if ax == 'StatementGeographicalAxis' and len(rest) == 1:
                for n, v in m.items(): Z = G[tag, ax, (rest[0][0], '+')]; Z[n] = Z.get(n, 0) + v
        for (tag, ax, rest), m in list(G.items()):
            if rest and rest[0][1] == '+': m = {**m, **G.get((tag, ax, ()), {})}
            pc = tag == 'ConcentrationRiskPercentage'; tot = 1 if pc else T.get(tag) or big; geo = ax == 'StatementGeographicalAxis'; whole = not rest or pc or rest[0][1] == '+'
            if not whole: tot = W.get((tag, rest), 0) or max([W.get((tg, rest), 0) for tg in T] or [0])
            m = {n: v for n, v in m.items() if v > 0 and label(n)[0] in 'crf' and (geo or not BUSINESS.search(n))}; s = sum(m.values()); K = {label(n)[0] for n in m}; two = len(m) == 2 and K == {'c', 'f'} and any(label(n)[1] == ['USA'] for n in m)
            if s > 1.1 * tot and len(m) > 4 and any(re.match(r'(?i)total ', n) for n in m): m = {n: v for n, v in m.items() if not re.match(r'(?i)total ', n)}; s = sum(m.values())
            if m and (not tot and s > .7 * big or two and s > 1.005 * tot): tot = s
            if not tot or not pc and tot < .7 * big: continue
            if not m or s < .3 * tot and not (geo and len(m) == 1 and K == {'f'}): continue
            if not geo and s < .85 * tot: continue
            if (z := pick(list(m.items()), tot))[0] and not (s < .985 * tot and K >= {'c', 'f'} and len(m) == 2): o.append((z, 'facts'))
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
                if w < -.03: bad = True
                if w > .003 and set(r[1]) - set(use): reg.append(('r', [i for i in r[1] if i not in use], w))
            if bad or any(i not in took and i not in base for i in use): continue
            z = [('c', [i], v) for i, v in use.items()] + reg + [r for r in q if r[0] in 'fu']; t = sum(r[2] for r in z)
            if .95 < t < 1.05: out.append((([(k, i, v / t) for k, i, v in z], 1.0), 'merged'))
    return o + out
def best(o): o = [(score(p) * min(1, c), p, w) for (p, c), w in merge(o) if p]; return max(o, key=lambda z: z[0])[1:] if o else (None, None)


# ------------------------------------------------------------- weights for spreading "Europe" or "international" over countries
TT = {i: 1.0 for i in ISOS}; EXPO = .8; SUBW = 6.0
def weight(i, subs, n): return GDP.get(i, 1e8) ** EXPO * TT[i] * OFF.get(i, 1) * (1 + SUBW * min(1, 8 * subs.get(i, 0) / n if n else 0) * (.15 if i in HAVEN else 1))
def spread(isos, subs, home='USA', skip=()):
    n = sum(v for i, v in subs.items() if i != home) or 0; w = {i: weight(i, subs, n) * (3 if i == home else 1) for i in (isos or ISOS) if i not in skip}
    return norm(w)
def sales(p, subs, home='USA'):
    """Splits a table into what was reported by country, and what had to be spread."""
    rep, est = {}, {}; named = {i[0] for k, i, _ in p if k == 'c'}; t = sum(v for *_, v in p); q = collections.Counter()
    for k, i, v in p:
        v /= t; q[k] += v
        if k == 'c': add(rep, {i[0]: v})
        elif k == 'r': left = [x for x in i if x not in named]; add(est, spread(left or i, subs, home), v)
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
def near(lo, la):  # which country a point is in, close enough for counting sites
    v = min(ISOS, key=lambda i: ((LAB[i][0] - lo) * math.cos(math.radians(la))) ** 2 + (LAB[i][1] - la) ** 2 - (GDP.get(i, 0) / 1e13) * 400 * (1 if i != 'USA' or lo < -66 else 0)); return v

DOMESTIC = re.compile(r'(?i)utilit|homebuild|managed health|health care facilit|regional bank|water|rail |multi-family|single-family|self-storage|retail reit|office reit|health care reit|hotel|casualty|consumer finance|environmental|gas storage|oil & gas (storage|refin|explor)|food retail|automotive retail|other specialty|construction materials|wireless|integrated telecom|cable')
if __name__ == '__main__' and TEST:
    n = 0; miss = []
    for t, d in CO.items():
        o, a = tables(t, d); p, w = best(o)
        if p: n += 1
        else: miss.append(t)
        if p and w != 'table': print(t, [(k, len(i) if len(i) > 3 else i, round(v, 3)) for k, i, v in p])
    print(n, 'with a split'); by = collections.defaultdict(list); [by[CO[t]['sector']].append(t) for t in miss]; [print(k, len(v), ' '.join(v)) for k, v in by.items()]
