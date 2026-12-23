#!/usr/bin/env python3
"""Build data/co/<TICKER>.json for every S&P 500 company.

Runs on GitHub Actions. Sources, all free and keyless:
  Follow the Money  company list, headquarters, yearly financials
  SEC EDGAR         newest 10-K: revenue and assets by country (XBRL), places named under
                    Properties, countries of subsidiaries (Exhibit 21), other companies it names
  EPA TRI           US factories, refineries and power plants with their parent company
  Wikidata          sites owned or run by the company, anywhere in the world
  OpenStreetMap     store locations for chains (--stores)
Anything that fails is skipped and logged, and the previous file is kept.
"""
import argparse, bisect, collections, concurrent.futures as cf, csv, datetime, gzip, html, io, json, math, os, pathlib, re, sys, threading, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT, X, CACHE = ROOT / 'data/co', ROOT / 'data/x', ROOT / 'cache/co'
FTM = 'https://raw.githubusercontent.com/charliejsiciliano/follow-the-money/main/data/'
SEC_UA = (os.environ.get('SEC_USER_AGENT') or '').strip()  # the SEC wants a real name and email; kept as a repository secret
UA = 'AtlasTerminal/1.0 (https://github.com/charliejsiciliano/atlas-terminal)'
LOG = []
def log(*a):
    s = ' '.join(map(str, a)); LOG.append(s); print(s, flush=True)

_lock, _next = threading.Lock(), [0.0]
def get(url, sec=False, tries=4, timeout=60, headers=None):
    for n in range(tries):
        if sec:  # the SEC allows 10 requests a second; stay near 6
            with _lock:
                w = max(0, _next[0] - time.time()); _next[0] = max(time.time(), _next[0]) + .16
            time.sleep(w)
        try:
            q = urllib.request.Request(url, headers={'User-Agent': SEC_UA if sec else UA, 'Accept-Encoding': 'gzip', **(headers or {})})
            with urllib.request.urlopen(q, timeout=timeout) as r:
                b = r.read(); return gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
        except urllib.error.HTTPError as e:
            if e.code in (400, 404) or n == tries - 1: raise
            time.sleep([5, 20, 60][min(n, 2)] if e.code in (403, 429, 503, 504) else 3)
        except Exception:
            if n == tries - 1: raise
            time.sleep(3 * (n + 1))
js = lambda b: json.loads(b.decode('utf-8'))
def dump(p, o): p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(o, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')

# ------------------------------------------------------------- places
C = json.loads((ROOT / 'data/countries.json').read_text(encoding='utf-8'))
NAME = {c['id']: c['n'] for c in C}
CN = {c['n'].lower(): c['id'] for c in C}
CN.update({'u.s.': 'USA', 'us': 'USA', 'u.s.a.': 'USA', 'usa': 'USA', 'united states of america': 'USA', 'u.k.': 'GBR', 'uk': 'GBR', 'england': 'GBR', 'scotland': 'GBR', 'wales': 'GBR', 'northern ireland': 'GBR', 'england and wales': 'GBR', 'england & wales': 'GBR', 'great britain': 'GBR', 'korea': 'KOR', 'republic of korea': 'KOR', 'south korea': 'KOR', 'korea, republic of': 'KOR', "people's republic of china": 'CHN', 'prc': 'CHN', 'mainland china': 'CHN', 'china (prc)': 'CHN', 'hong kong': 'HKG', 'hong kong sar': 'HKG', 'macau': 'MAC', 'macao': 'MAC', 'the netherlands': 'NLD', 'holland': 'NLD', 'czech republic': 'CZE', 'czechia': 'CZE', 'turkey': 'TUR', 'türkiye': 'TUR', 'turkiye': 'TUR', 'russian federation': 'RUS', 'russia': 'RUS', 'viet nam': 'VNM', 'vietnam': 'VNM', 'taiwan': 'TWN', 'republic of china': 'TWN', 'taiwan, r.o.c.': 'TWN', 'uae': 'ARE', 'u.a.e.': 'ARE', 'dubai': 'ARE', 'abu dhabi': 'ARE', 'republic of ireland': 'IRL', 'ivory coast': 'CIV', "cote d'ivoire": 'CIV', 'curacao': 'CUW', 'curaçao': 'CUW', 'slovak republic': 'SVK', 'brasil': 'BRA', 'deutschland': 'DEU', 'bahamas': 'BHS', 'the bahamas': 'BHS', 'democratic republic of the congo': 'COD', 'democratic republic of congo': 'COD', 'bosnia': 'BIH', 'st. lucia': 'LCA', 'st. kitts': 'KNA', 'ontario': 'CAN', 'quebec': 'CAN', 'québec': 'CAN', 'alberta': 'CAN', 'british columbia': 'CAN', 'manitoba': 'CAN', 'nova scotia': 'CAN', 'new brunswick': 'CAN', 'saskatchewan': 'CAN', 'new south wales': 'AUS', 'victoria': 'AUS', 'queensland': 'AUS', 'western australia': 'AUS', 'labuan': 'MYS', 'bermuda': 'BMU', 'jersey, channel islands': 'JEY', 'channel islands': 'JEY', 'puerto rico': 'PRI', 'cayman': 'CYM'})
ST = dict(zip('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(), 'Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,District of Columbia,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming'.split(',')))
STN = {v.lower(): k for k, v in ST.items()}
ISO2 = {}
def norm(s):
    import unicodedata
    return re.sub(r'[^a-z0-9 ]', '', unicodedata.normalize('NFKD', s.lower().replace('saint ', 'st ').replace('st. ', 'st ').replace('mount ', 'mt ')).encode('ascii', 'ignore').decode()).strip()
US, WORLD = {}, collections.defaultdict(dict)
def gazetteer():
    g = json.loads(gzip.decompress((ROOT / 'scripts/places.json.gz').read_bytes()))
    for n, st, lo, la, p in g['us']:
        k = (norm(n), st)
        if k not in US or US[k][2] < p: US[k] = (lo, la, p, n)
    for n, iso, lo, la, p in g['world']:
        k = norm(n)
        if iso not in WORLD[k] or WORLD[k][iso][2] < p: WORLD[k][iso] = (lo, la, p, n)

def place_us(city, st): return US.get((norm(city), st))
MOVED = {'XOM': 'Spring, Texas', 'MRK': 'Rahway, New Jersey', 'LIN': 'Woking, United Kingdom'}  # where the company list is out of date
HQ = {'Tysons Corner, Virginia': [-77.231, 38.919, 'USA'], 'Upper Macungie Township, Pennsylvania': [-75.62, 40.57, 'USA'], 'Washington County, Oregon': [-122.829, 45.509, 'USA'], 'Miami-Dade County, Florida': [-80.31, 25.78, 'USA'], 'Worsley, United Kingdom': [-2.38, 53.5, 'GBR'], 'Mayfield Village, Ohio': [-81.44, 41.55, 'USA']}
def locate(txt):  # "Dublin, Ireland" or "Bentonville, Arkansas" -> [lon, lat, iso]
    if txt in HQ: return HQ[txt]
    p = [x.strip() for x in re.split(r'[,;]', txt) if x.strip()]
    for i in range(len(p) - 1):
        s = p[i + 1].lower()
        if s in STN and (r := place_us(p[i], STN[s])): return [r[0], r[1], 'USA']
        if s in CN and (r := WORLD.get(norm(p[i]), {}).get(CN[s])): return [r[0], r[1], CN[s]]
    r = WORLD.get(norm(p[0]), {}) if p else {}
    if r: iso = max(r, key=lambda k: r[k][2]); return [r[iso][0], r[iso][1], iso]
    c = {'new york city': (-74.0, 40.71, 'USA'), 'washington': (-77.04, 38.9, 'USA')}.get(p[0].lower()) if p else None
    return list(c) if c else None

# ------------------------------------------------------------- SEC filing
def text_of(b):
    s = b.decode('utf-8', 'replace'); s = re.sub(r'(?is)<(script|style|ix:header).*?</\1>', ' ', s)
    s = re.sub(r'(?i)</(p|div|tr|li|h\d|table)>|<br[^>]*>', '\n', s); s = re.sub(r'(?i)</t[dh]>', ' | ', s); s = html.unescape(re.sub(r'<[^>]+>', '', s))
    return re.sub(r'\n\s*\n+', '\n', re.sub(r'[ \t\xa0\u200b]+', ' ', s))
def section(t, start, end):
    best = ''
    for m in re.finditer(start, t):
        e = re.search(end, t[m.end():]); s = t[m.end(): m.end() + (e.start() if e else 30000)]
        if len(s) > len(best): best = s
    return best
STP = '|'.join(sorted(map(re.escape, list(ST.values()) + list(ST)), key=len, reverse=True))
CTP = '|'.join(sorted((re.escape(k) for k in CN if len(k) > 3 or k in ('uk', 'uae')), key=len, reverse=True))
CITY = r"((?:[A-Z][\w'’\-\.]+|St\.)(?: (?:[A-Z][\w'’\-\.]+|of|de|la|del|am|and|City)){0,3})"
RX_US = re.compile(CITY + r',\s*(' + STP + r')\b'); RX_W = re.compile(CITY + r',\s*(?:[A-Z]\w+,\s*)?(' + CTP + r')\b', re.I)
def places(t):
    out = {}
    def add(name, r, iso, st=''): out.setdefault((name, st or iso), [r[3], st or NAME.get(iso, iso), iso, round(r[0], 3), round(r[1], 3)])
    for m in RX_US.finditer(t):
        st = STN.get(m[2].lower()) or m[2]; w = m[1].split()
        if (m[1].lower() in STN and m[1] not in ('New York', 'Washington')) or re.search(r'\bNew\s*$', t[:m.start()][-6:]): continue  # "Maryland, New York, Arizona" is a list of states
        for i in range(len(w)):  # "Our campus in Fort Worth" style lead-ins: try shorter tails
            if i and w[i - 1] in ('New', 'North', 'South', 'West', 'East', 'San', 'Los', 'Las', 'Fort', 'El', 'St.'): continue
            if r := place_us(' '.join(w[i:]), st): add(norm(r[3]), r, 'USA', ST.get(st, st)); break
    for m in RX_W.finditer(t):
        iso = CN.get(m[2].lower()); w = m[1].split()
        if not iso or iso == 'USA': continue
        for i in range(len(w)):
            if r := WORLD.get(norm(' '.join(w[i:])), {}).get(iso): add(norm(r[3]), r, iso); break
    return list(out.values())
def cell_places(t):  # tables that put the city and the country or state in separate cells
    out = {}
    for ln in t.split('\n'):
        c = [x.strip(' .*†‡()0123456789') for x in ln.split('|')]; c = [x for x in c if x]
        for i in range(len(c) - 1):
            a, b = c[i], c[i + 1].lower()
            if not re.match(r"^[A-Z][\w'’\-\. ]{2,28}$", a): continue
            if b in STN and (r := place_us(a, STN[b])): out[(r[3], ST[STN[b]])] = [r[3], ST[STN[b]], 'USA', round(r[0], 3), round(r[1], 3)]
            elif b in CN and CN[b] != 'USA' and (r := WORLD.get(norm(a), {}).get(CN[b])): out[(r[3], CN[b])] = [r[3], NAME[CN[b]], CN[b], round(r[0], 3), round(r[1], 3)]
    return list(out.values())

REV = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueNet', 'RevenuesNetOfInterestExpense', 'NoninterestIncome', 'SalesRevenueGoodsNet', 'PremiumsEarnedNet', 'RevenuesExcludingInterestAndDividends', 'OperatingLeasesIncomeStatementLeaseRevenue']
AST = ['PropertyPlantAndEquipmentNet', 'NoncurrentAssets', 'LongLivedAssets', 'PropertyPlantAndEquipmentAndFinanceLeaseRightOfUseAssetAfterAccumulatedDepreciationAndAmortization', 'AssetsNoncurrent']
REG = {'EuropeMember': 'Europe', 'AsiaPacificMember': 'Asia Pacific', 'AsiaMember': 'Asia', 'AmericasMember': 'Americas', 'NorthAmericaMember': 'North America', 'LatinAmericaMember': 'Latin America', 'SouthAmericaMember': 'South America', 'EMEAMember': 'Europe, Middle East and Africa', 'NonUsMember': 'Outside the US', 'MiddleEastMember': 'Middle East', 'AfricaMember': 'Africa', 'EuropeanUnionMember': 'European Union'}
def member(m, labels):
    pre, _, loc = m.partition(':')
    if pre == 'country': iso = ISO2.get(loc); return (NAME.get(iso, loc), [iso] if iso else [])
    if loc in REG: return REG[loc], []
    lab = labels.get(loc) or re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', re.sub(r'Member$', '', loc)); lab = re.sub(r'\s*\[Member\]', '', lab).strip()
    lab = re.sub(r'^(Total|Net sales|Revenue)s?\s+', '', lab); k = lab.lower().strip('. '); iso = CN.get(k) or CN.get(re.sub(r'\s*\(.*?\)', '', k)) or CN.get(re.sub(r'^the ', '', k))
    if iso: return NAME[iso], [iso]
    if re.search(r'china.*(hong kong|taiwan)|greater china', k): return lab, ['CHN', 'HKG'] + (['TWN'] if re.search('taiwan|greater', k) else [])
    return lab, []
def geo(xml, lab_xml, fye):
    labels = {}
    if lab_xml:
        for m in re.finditer(rb'<(?:link:)?label [^>]*xlink:label="([^"]+)"[^>]*>([^<]+)<', lab_xml): 
            k = re.sub(r'^lab_|_[0-9A-Fa-f]{8,}.*$|_label.*$', '', m[1].decode()); k = k.split('_', 1)[-1]; labels.setdefault(k, html.unescape(m[2].decode('utf-8', 'replace')))
    root = ET.fromstring(xml); ns = '{http://www.xbrl.org/2003/instance}'; di = '{http://xbrl.org/2006/xbrldi}'; ctx = {}
    for c in root.iter(ns + 'context'):
        dims = {d.get('dimension').split(':')[-1]: (d.text or '').strip() for d in c.iter(di + 'explicitMember')}
        if len(list(c.iter(di + 'typedMember'))): continue
        s, e, i = c.find('.//' + ns + 'startDate'), c.find('.//' + ns + 'endDate'), c.find('.//' + ns + 'instant')
        ctx[c.get('id')] = (dims, s.text[:10] if s is not None else None, (e if e is not None else i).text[:10])
    day = lambda s: datetime.date.fromisoformat(s)
    rows = {'rev': collections.defaultdict(lambda: collections.defaultdict(dict)), 'ast': collections.defaultdict(lambda: collections.defaultdict(dict))}
    for el in root:
        tag = el.tag.split('}')[-1]; kind = 'rev' if tag in REV else 'ast' if tag in AST else None
        if not kind or el.get('contextRef') not in ctx or not (el.text or '').strip(): continue
        dims, s, e = ctx[el.get('contextRef')]
        extra = {k: v for k, v in dims.items() if k not in ('StatementGeographicalAxis', 'ConsolidationItemsAxis') and not (k == 'StatementBusinessSegmentsAxis' and False)}
        if extra or (dims.get('ConsolidationItemsAxis') and 'OperatingSegments' not in dims['ConsolidationItemsAxis']): continue
        if kind == 'rev' and (not s or not 340 <= (day(e) - day(s)).days <= 380): continue
        if kind == 'ast' and s: continue
        try: v = float(el.text)
        except ValueError: continue
        rows[kind][tag][dims.get('StatementGeographicalAxis', '')][e] = v
    out = {}
    for kind, order in (('rev', REV), ('ast', AST)):
        best = None
        for tag in rows[kind]:
            d = rows[kind][tag]; ends = sorted({e for m, y in d.items() if m for e in y}, reverse=True)
            if not ends: continue
            y = ends[0]; ms = [(m, v) for m, v in ((m, x.get(y)) for m, x in d.items() if m) if v is not None]
            if len(ms) < 2: continue
            tot = d.get('', {}).get(y); sc = (y, len(ms), -order.index(tag))
            if best is None or sc > best[0]: best = (sc, y, tot, d, ms, ends)
        if not best: continue
        _, y, tot, d, ms, ends = best
        items = []
        for m, v in ms: n, iso = member(m, labels); items.append([n, iso, v, d[m].get(ends[1]) if len(ends) > 1 else None])
        items.sort(key=lambda r: -r[2]); s = sum(r[2] for r in items)
        if not tot: tot = s if s else None
        if tot and items and items[0][2] <= tot * 1.02:
            out[kind] = {'end': y, 'total': tot, 'rows': [[a, b, c, p] for a, b, c, p in items if c > 0][:24]}
    return out

# ---- pull raw sentences out of the filing once, sort them later (so the rules can be tuned offline)
NOUN = r'(?:employees|associates|people|team members|colleagues|teammates|persons|crew members|workers|individuals|headcount)'
def emp_lines(t):
    out = []
    for m in re.finditer(r'[^.\n|]*(?:\.\d[^.\n|]*)*\b(?:employees|associates|team members|colleagues|teammates|workforce|headcount|persons employed|employed)\b[^.\n]*(?:\.\d[^.\n]*)*', t):
        x = m[0].strip()
        if re.search(r'\d{1,3},\d{3}|\d(?:\.\d+)? million|\|\s*\d{3}\b', x) and len(x) < 900: out.append(x[:420])
        if len(out) >= 24: break
    return out
def cand_lines(t, me, aliases):
    lines, off, p = t.split('\n'), [], 0
    for ln in lines: off.append(p); p += len(ln) + 1
    out, seen = [], set()
    for m in ALIAS_RX.finditer(t):
        k = aliases[m[0]]
        if k == me: continue
        a = max(t.rfind('. ', 0, m.start()), t.rfind('\n', 0, m.start()), m.start() - 520); b = min(x for x in (t.find('. ', m.end()), t.find('\n', m.end()), m.end() + 420, len(t)) if x > 0); q = t[a + 1:b + 1].strip()
        if len(q) < 35 or (k, q) in seen or q.count('|') > 3: continue
        seen.add((k, q)); i = bisect.bisect_right(off, m.start()) - 1; lead = head = ''
        for j in range(i - 1, max(-1, i - 60), -1):
            z = lines[j].strip(' |')
            if not z: continue
            if not lead and z.endswith(':'): lead = z[-220:]
            if not head and len(z) < 90 and not re.search(r'[.:;,|]$|^\W|^\d+$|Table of Contents|\|', z): head = z
            if head and (lead or i - j > 25): break
        out.append([k, m[0], q[:900], lead, head])
        if len(out) >= 260: break
    return out

# ---- sort them
NOTALL = re.compile(r'(?i)capital employed|union|bargain|represented by|hired|hiring|strike|retiree|pension|\bshares?\b|\bstock\b|\bPSUs?\b|\bRSUs?\b|patients|clients|laid off|reduc|severance|separat|volunteer|participa|eligible|recognized|donat|worksite|licensed|or more (?:eligible )?employees|between \d|segment\b|organization$|research and development organization|former|\badd(?:ed|s|ing)? approximately|acquired|filled|contractors? and|award|trained|deployed|buying|in Israel|dedicated to|clinicians only|merger|additional|franchis|third-party')
def employees(lines, rev):
    best = []
    for x in lines:
        for m in re.finditer(r'(?<![$\d,.])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)? million|(?<=\| )\d{3}\b)', x):
            tail, pre = x[m.end():m.end() + 120], x[max(0, m.start() - 90):m.start()]
            if re.match(r'\s*(?:shares|square|hours|customers|patients|stores|locations|miles|tons|sales agenc)', tail) or pre.rstrip().endswith('$'): continue
            if NOTALL.search(pre + m[0] + tail[:70]): continue
            if not (re.match(r'(?i)[^.|]{0,75}?\b' + NOUN, tail) or re.search(r'(?i)(?:employees|workforce|headcount|associates|(?<!capital )employed|team)[^.]{0,60}$', pre)): continue
            n = int(float(m[1].split()[0]) * 1e6) if 'million' in m[1] else int(m[1].replace(',', ''))
            if not 100 <= n <= 2600000 or (rev and n * 9000 > rev * 1e6): continue
            w = 3 * bool(re.search(r'(?i)\b(?:has|had|have|employ(?:s|ed)?|consisted of|comprised(?: of)?|totall?ed|total of|workforce of|team of|were|was)\s*(?:a total of|over|more than|approximately|about|nearly|around|roughly|some|in excess of|\W)*\s*$', pre))
            w += 2 * bool(re.search(r'(?i)worldwide|globally|around the world|in total|\btotal\b|countries|global (?:workforce|team|employee)', pre + tail)) + 2 * bool(re.search(r'(?i)as of|at (?:year|fiscal|december|january|june|september)|end of|year-?end', x))
            w -= 2 * bool(re.search(r'(?i)\bof (?:whom|which|these|those|our)\b[^.]{0,40}$', pre)) + 2 * bool(re.match(r'(?i)[^.,]{0,60}\b(?:in|based in|within|outside) (?:the )?(?:U\b|United States|North America|Europe|Asia|China|India|Mexico)', tail))
            best.append((w, n))
            if 'respectively' in x: break  # this year comes first
    if not best or max(best)[0] < 2: return None
    top = max(w for w, _ in best); return max(n for w, n in best if w >= max(top - 2, 2))

BAD = re.compile(r'(?i)compet(?!en)|rival|peer group|\bindex\b|litigation|lawsuit|plaintiff|defendant|\bsued\b|complaint|settle|infring|formerly|prior to joining|served as|\bdirector\b|board of|vice president|chief \w+ officer|spin-?off|acqui[rs]|merger|auditor|pension|trustee|credit agreement|underwrit|notes due|trademark|impairment|equity[- ]method|preferred stock|common stock|investments? in|stake in|market share|court|antitrust|biosimilar|divest|sale of (?:our|the|its) |joint filing|benchmark|cyber|outage|breach of|appeal|jury|paragraph iv|generic version|ownership interest|\bswaps?\b|counterpart|\bratings?\b|entity list|sanction|\bliens?\b|bankrupt|indebtedness|no longer|ceased|stopped|laws and regulations|export control')
BADH = re.compile(r'(?i)compet|legal|litigation|investments?$|director|executive officers|pension|exhibit|peer|signature|performance graph|\bdebt\b|acquisition|divestiture|patent|contingenc|cyber|governance|biograph')
CUE = [('cus', r'(?:customers?|clients?)\b(?:,|\s)[^.;]{0,90}?\b(?:include[sd]?|including|such as|are|were|range|namely|like)\b|(?:largest|principal|significant|major|key|primary|single|top \w+) (?:[\w\-]+ ){0,2}(?:customers?|clients?|tenants?)\b|(?:sales|sold|sell|sells|selling|shipments?|supplies|supply|deliver\w*) to\b|revenues? (?:is |was |are |were )?(?:derived )?from|(?:through|to|by) (?:[\w\-]+ ){0,5}(?:retailers?|distributors?|wholesalers?|resellers?|dealers|merchants)\b|(?:retailers?|distributors?|wholesalers?|resellers?|mass merchants|OEMs?),? (?:including|such as|like)|\btenants?\b|lease[sd]? to\b|orders? from\b|contracts? to (?:supply|provide|build)'),
       ('sup', r'\bsuppliers?\b(?! of\b)|\bvendors?\b(?! of\b)|hosted (?:on|by)|rel(?:y|ies|ied|iance) (?:up)?on|depend\w* (?:up)?on|(?:purchase|buy|bought|obtain|source|procure|receive|license)[sd]?\b[^.;]{0,70}\bfrom\b|(?:supplied|manufactured|produced|made|assembled|provided|hosted|operated|serviced|fabricated) by\b|foundr(?:y|ies)|contract manufacturers?|subcontractors?|supply agreements? with|outsourc\w+|third[- ]party (?:manufacturers?|providers?|logistics)|cloud (?:service )?providers?|web services|collaborat\w+ (?:agreements? )?with|partner(?:s|ed|ship|ships)?\b[^.;]{0,25}with|co-?develop\w*|joint venture with|alliances? with|vehicle manufacturers')]
AFTER = [('cus', r'(?i)^[^.;]{0,130}(?:accounted for|represented|comprised|contributed)[^.;]{0,90}(?:sales|revenue)|^[^.;]{0,40}(?:is|was|are|were) (?:our|the company.s|its) (?:largest|only|primary|principal|major) customers?'), ('sup', r'(?i)^[^.;]{0,60}(?:supplies|provides|manufactures|makes|produces) (?:us|our|the company)|^[^.;]{0,40}(?:is|was|are|were) (?:our|the company.s|its) (?:sole|largest|primary|principal|main|exclusive) (?:supplier|provider|manufacturer|vendor|distributor)')]
def named(cands):
    hits, pct, ev = collections.defaultdict(collections.Counter), {}, {}
    for k, nm, q, lead, head in cands:
        bullet = bool(re.match(r'\W*[•●▪◦–—\-·]|^[a-z]', q)); i = q.find(nm)
        if BAD.search(q) or BADH.search(head) or (bullet and re.search(r'(?i)compet|risk|director', lead)): hits[k]['bad'] += 1; continue
        pre, post, kind, at = q[:i], q[i + len(nm):], None, -1
        for kd, rx in CUE:
            for m in re.finditer('(?i)' + rx, pre):
                if m.end() > at and i - m.end() < 240: at, kind = m.end(), kd
        if bullet and not kind and lead:
            for kd, rx in CUE:
                if re.search('(?i)' + rx, lead): kind = kd; break
        for kd, rx in AFTER:
            if re.search(rx, post): kind = kd
        if re.search(r'(?i)(?:significant|largest|major|principal|primary|key) customers[^.;]{0,60}(?:includ|such as|were|are)', pre): kind = 'cus'
        if re.search(r'(?i)web services|\baws\b|google (?:cloud|maps|play|drive)|azure|app store|apple store|apple tv', nm + post[:22]) and not re.search(r'(?i)(?:our|largest|significant) customers (?:include|are|were)|to serve|tenant', q): kind = 'sup' if kind or re.search(r'(?i)host|cloud|platform', q) else None
        if not kind: continue
        p = re.match(r'\s*\((?:approximately )?(\d{1,2}(?:\.\d+)?)\s?%\)', post) if kind == 'cus' and re.search(r'(?i)revenue|sales', q) else None
        p = p or re.match(r'(?i)[^.%;]{0,70}?(\d{1,2}(?:\.\d+)?)\s?%', post) if kind == 'cus' and re.search(r'(?i)(?:sales|revenue)', q) and re.search(r'(?i)accounted|represent|approximately|% of', q) and not re.search(r'(?i)receivable|segment|collectively|combined|together|aggregate|or more|more than|at least|over \d|excess', q) else None
        if p and 3 <= float(p[1]) < 95: pct[k] = max(pct.get(k, 0), float(p[1]))
        hits[k][kind] += 1; ev.setdefault((k, kind), q)
    out = []
    for k, h in hits.items():
        s, c = h['sup'], h['cus']
        if s + c and h['bad'] <= 4 * (s + c): kd = 'cus' if c >= s else 'sup'; out.append([k, kd, s + c, pct.get(k) if kd == 'cus' else None, ev[(k, kd)][:300]])
    return sorted(out, key=lambda r: (-(r[3] or 0), -r[2]))[:26]

SUB = collections.defaultdict(list); [SUB[c.get('sub', '')].append(c['id']) for c in C]; [SUB[c.get('region', '')].append(c['id']) for c in C]
MEAST = [i for i in SUB['Western Asia'] if i not in ('CYP', 'GEO', 'ARM', 'AZE')] + ['EGY']; LATAM = SUB['South America'] + SUB['Central America'] + SUB['Caribbean'] + ['MEX']; APAC = [i for i in SUB['Asia'] if i not in SUB['Western Asia']] + SUB['Oceania']
AREA = [(r'emea\b', SUB['Europe'] + MEAST + SUB['Africa']), (r'western europe', SUB['Western Europe'] + SUB['Northern Europe'] + SUB['Southern Europe'] + ['DEU', 'AUT', 'CHE']), (r'(?<!western )(?<!central )(?<!eastern )europe', SUB['Europe']), (r'(?:central|eastern)(?: and eastern)? europe|commonwealth of independent', SUB['Central Europe'] + SUB['Eastern Europe'] + SUB['Southeast Europe'] + SUB['Central Asia'] + ['RUS']), (r'middle east|\bemea', MEAST), (r'africa(?!n )', SUB['Africa']), (r'asia[\s\-/]*(?:and )?pacific|apac|\bapj\b|pacific rim', APAC), (r'\basia\b(?![\s\-/]*(?:and )?pacific)', [i for i in SUB['Asia'] if i not in SUB['Western Asia']]), (r'latin america|\blatam', LATAM), (r'south america', SUB['South America']), (r'north america', ['USA', 'CAN']), (r'(?<!north )(?<!south )(?<!latin )(?<!central )americas\b', ['USA', 'CAN'] + LATAM), (r'oceania|australasia|australia', SUB['Oceania']), (r'caribbean', SUB['Caribbean'])]
def tidy(g):
    """Keep one set of rows that add up to the total, turn regions into countries, and use $ millions."""
    rows, tot = [r for r in g['rows'] if r[2] > 0], g['total']; U = 20000; best = {0: (0, ())}
    for i, r in enumerate(rows):
        v = round(r[2] / tot * U)
        for q, (n, ix) in list(best.items()):
            z = q + v; w = n + 1 + .4 * bool(r[1]) - .6 * bool(re.search(r'(?i)outside|international|non-|foreign', r[0]))
            if z <= U * 1.006 and (z not in best or best[z][0] < w): best[z] = (w, ix + (i,))
    ok = [(w, ix) for z, (w, ix) in best.items() if abs(z - U) <= U * .006 and len(ix) > 1]
    if not ok: return None
    keep = [rows[i] for i in max(ok)[1]]; single = {i for r in keep if len(r[1]) == 1 for i in r[1]}; out = []
    for n, iso, v, p in keep:
        n = re.sub(r'\b(And|Of|The|Other)\b(?<!^And)(?<!^Of)(?<!^The)(?<!^Other)', lambda m: m[0].lower(), n); n = n[:1].upper() + n[1:]
        if not iso:
            k, x = re.split(r'(?i)\s*\(?(?:excluding|except|ex-|other than)', n + ' ', maxsplit=1)[0].lower(), re.split(r'(?i)excluding|except|ex-|other than', n + ' ', maxsplit=1); drop = {CN[c] for c in CN if len(x) > 1 and len(c) > 3 and c in x[1].lower()}
            combo = [CN.get(q.strip(' .()"').lower(), {'us&can': 'USA'}.get(q.strip().lower())) for q in re.split(r'(?i)\s*(?:,|/|&|\band\b)\s*', re.sub(r'(?i)\bsar\b|\bmainland\b|\(.*', '', n.replace('\xa0', ' '))) if q.strip(' .')]
            iso = combo if combo and all(combo) else sorted({i for rx, L in AREA if re.search(rx, k) for i in L if i in NAME and i != 'ATA'} - single - drop) if not re.search(r'(?i)^(?:non-|outside)', n) else []
        out.append([n, iso, round(v / 1e6, 1), round(p / 1e6, 1) if p else None])
    return {'end': g['end'], 'total': round(tot / 1e6, 1), 'rows': sorted(out, key=lambda r: -r[2])}

def sec_company(e, d, aliases):
    f = [(k, v) for k, v in d['filings'].items()]; acc, meta = f[-1]; cik = meta[5]; base = f'https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace("-", "")}/'
    cp = CACHE / f'{e["t"]}.json.gz'; old = json.loads(gzip.decompress(cp.read_bytes())) if cp.exists() else {}
    if old.get('acc') == acc and old.get('v') == V and not ARGS.force: return old['r']
    names = [x['name'] for x in js(get(base + 'index.json', True))['directory']['item']]
    r = {'filed': meta[1], 'end': meta[0], 'url': base + meta[2]}
    t = text_of(get(base + meta[2], True, timeout=120))
    pr = section(t, r'(?i)\n\W*item\s*2\W+\s*(?:description of )?propert(?:y|ies)', r'(?i)\n\W*item\s*3\W')
    if len(pr) < 400: pr = section(t, r'(?i)\n\W*(?:our )?propert(?:y|ies)\W*\n', r'(?i)\n\W*(?:item\s*3|legal proceedings)')
    pl = {(x[0], x[1]): x for x in places(pr[:60000]) + cell_places(pr[:60000])}; r['places'] = list(pl.values())[:140]
    r['empc'] = emp_lines(t); r['cand'] = cand_lines(t, e['t'], aliases); r['prop'] = pr[:9000]
    inst = [n for n in names if n.endswith('_htm.xml')] or [n for n in names if re.match(r'[\w\-]+-\d{8}\.xml$', n)]
    if inst:
        lab = [n for n in names if n.endswith('_lab.xml')]
        try: r['geo'] = geo(get(base + inst[0], True, timeout=120), get(base + lab[0], True) if lab else None, meta[0])
        except Exception as x: log(' geo', e['t'], type(x).__name__, x)
    ex = [n for n in names if re.search(r'(?i)(ex[\-_]?h?i?b?i?t?[\-_]?21|ex21|x21|subsidiar)', n) and n.lower().endswith(('.htm', '.html', '.txt'))]
    ex = [n for n in ex if not re.search(r'(?i)ex[\-_]?(?:10|31|32)', n)]
    if ex:
        c = collections.Counter()
        for ln in text_of(get(base + ex[0], True)).split('\n'):
            cells = [x.strip(' .*†()0123456789%').lower() for x in ln.split('|')]; hit = None
            for x in reversed([x for x in cells if x]):
                if x in STN or x.upper() in ST: hit = 'USA'
                elif x in CN: hit = CN[x]
                else:
                    y = x.split(',')[-1].strip(); hit = 'USA' if y in STN else CN.get(y)
                if hit: break
            if hit: c[hit] += 1
        r['subs'] = dict(c.most_common())
    cp.parent.mkdir(parents=True, exist_ok=True); cp.write_bytes(gzip.compress(json.dumps({'acc': acc, 'v': V, 'r': r}, ensure_ascii=False).encode(), mtime=0)); return r

# ------------------------------------------------------------- EPA factories
SUFFIX = r'\b(incorporated|inc|corporation|corp|company|companies|co|ltd|limited|llc|lp|plc|holdings?|group|the|sa|nv|international|intl|enterprises|usa|us|of america|class a|class b)\b'
def key(s): return re.sub(r'\s+', ' ', re.sub(SUFFIX, ' ', norm(s.replace('&', ' and ').replace('.com', '')))).strip()
def tri(comp):
    now = datetime.date.today().year; raw = None
    for y in range(now - 1, now - 5, -1):
        for u in (f'https://data.epa.gov/efservice/downloads/tri/mv_tri_basic_download/{y}_US/csv',):
            try: raw = get(u, tries=2, timeout=400); break
            except Exception as x: log(' tri', y, x)
        if raw and len(raw) > 5e6: break
    if not raw: return {}, None
    k2t = {}
    for t, d in comp.items():
        for n in {d['name'], d['sec'].get('secName', ''), *EXTRA_PARENT.get(t, [])}:
            if len(key(n)) > 2: k2t.setdefault(key(n), t)
    rd = csv.DictReader(io.StringIO(raw.decode('utf-8', 'replace'))); cols = {re.sub(r'^\d+\.\s*', '', c).upper(): c for c in rd.fieldnames}
    col = lambda *n: next((cols[x] for x in n if x in cols), None); cp, cs, cf_, ct, cst, la, lo, ind, tid = col('STANDARD PARENT CO NAME', 'PARENT CO NAME'), col('PARENT CO NAME'), col('FACILITY NAME'), col('CITY'), col('ST'), col('LATITUDE'), col('LONGITUDE'), col('INDUSTRY SECTOR'), col('TRIFD', 'TRIFID')
    out, seen, un = collections.defaultdict(list), set(), collections.Counter()
    for r in rd:
        if r[tid] in seen: continue
        seen.add(r[tid]); t = k2t.get(key(r[cp] or '')) or k2t.get(key(r[cs] or ''))
        if not t: un[r[cp]] += 1; continue
        try: out[t].append([r[cf_].title(), f"{r[ct].title()}, {r[cst]}", round(float(r[lo]), 3), round(float(r[la]), 3), r[ind]])
        except ValueError: pass
    log('TRI', y, 'facilities', len(seen), 'matched', sum(map(len, out.values())), 'companies', len(out)); log(' top unmatched parents', un.most_common(120))
    return out, y
EXTRA_PARENT = {'CRH': ['CRH Americas'], 'HAL': ['Halliburton Energy Services'], 'WMB': ['The Williams Cos', 'Williams Cos'], 'BALL': ['Ball'], 'GEV': ['GE Vernova'], 'GE': ['General Electric', 'GE Aerospace', 'General Electric Co (GE Co)'], 'RTX': ['Raytheon Technologies', 'RTX'], 'BRK.B': ['Berkshire Hathaway'], 'PM': ['Philip Morris International'], 'JNJ': ['Johnson & Johnson'], 'GOOGL': ['Alphabet'], 'MMM': ['3M'], 'LIN': ['Linde', 'Praxair', 'Linde Inc'], 'SW': ['Smurfit Westrock', 'WestRock'], 'LYB': ['LyondellBasell Industries', 'LyondellBasell'], 'DD': ['DuPont de Nemours', 'DuPont'], 'CTVA': ['Corteva'], 'JCI': ['Johnson Controls'], 'TT': ['Trane Technologies'], 'ETN': ['Eaton'], 'HWM': ['Howmet Aerospace', 'Howmet'], 'FCX': ['Freeport-McMoRan'], 'SO': ['Southern Company', 'Southern Co'], 'XEL': ['Xcel Energy'], 'AEP': ['American Electric Power'], 'BG': ['Bunge'], 'ADM': ['Archer Daniels Midland'], 'KHC': ['Kraft Heinz Foods', 'Kraft Heinz'], 'MDLZ': ['Mondelez'], 'AMCR': ['Amcor', 'Berry Global'], 'MPC': ['Marathon Petroleum'], 'PSX': ['Phillips 66'], 'VLO': ['Valero Energy', 'Valero'], 'XOM': ['Exxon Mobil', 'ExxonMobil'], 'CVX': ['Chevron'], 'STLD': ['Steel Dynamics'], 'NUE': ['Nucor'], 'IP': ['International Paper'], 'HON': ['Honeywell International', 'Honeywell'], 'SOLV': ['Solventum'], 'SOLS': ['Solstice Advanced Materials'], 'Q': ['Qnity Electronics'], 'APTV': ['Aptiv'], 'PCAR': ['Paccar'], 'DE': ['Deere', 'John Deere'], 'BDX': ['Becton Dickinson', 'Becton Dickinson & Co']}

# ------------------------------------------------------------- Wikidata
def sparql(q):
    return js(get('https://query.wikidata.org/sparql?format=json&query=' + urllib.parse.quote(q), tries=4, timeout=90, headers={'Accept': 'application/sparql-results+json'}))['results']['bindings']
def qids(comp, wiki):
    out, ts = {}, [(t, wiki[t]) for t in comp if wiki.get(t)]
    for i in range(0, len(ts), 50):
        part = ts[i:i + 50]; u = 'https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json&formatversion=2&titles=' + urllib.parse.quote('|'.join(w.replace('_', ' ') for _, w in part))
        r = js(get(u))['query']; fw = {}
        for k in ('normalized', 'redirects'):
            for x in r.get(k, []): fw[x['from']] = x['to']
        pg = {p['title']: p.get('pageprops', {}).get('wikibase_item') for p in r['pages']}
        for t, w in part:
            n = w.replace('_', ' ')
            for _ in range(3): n = fw.get(n, n)
            if pg.get(n): out[t] = pg[n]
        time.sleep(.5)
    return out
SKIP = re.compile(r'(?i)ship|vessel|aircraft|locomotive|satellite|former|defunct|demolished|human|film|software|website|video game|railway line|train|event|accident|disaster|street|bridge|tunnel|station(?! power)|railway|stadium|arena|route|satellite|rocket|yacht|river|village|television|radio|newspaper|television')
def wikidata(q):
    rows, out, seen = [], [], set(); qs = list(q.items())
    for i in range(0, len(qs), 20):
        vals = ' '.join('wd:' + v for _, v in qs[i:i + 20])
        try: rows += sparql(f'''SELECT ?co ?x ?xLabel ?c ?tLabel WHERE {{ VALUES ?co {{ {vals} }} {{ ?x wdt:P127 ?co }} UNION {{ ?x wdt:P137 ?co }} . ?x wdt:P625 ?c . OPTIONAL {{ ?x wdt:P31 ?t }} FILTER NOT EXISTS {{ ?x wdt:P576 ?end }} FILTER NOT EXISTS {{ ?x wdt:P3999 ?cl }} SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }} LIMIT 9000''')
        except Exception as x: log(' wikidata batch', i, x)
        time.sleep(1.2)
    back = {v: k for k, v in q.items()}; o = collections.defaultdict(list)
    for r in rows:
        t = back.get(r['co']['value'].split('/')[-1]); n = r['xLabel']['value']; ty = r.get('tLabel', {}).get('value', '')
        if not t or re.match(r'Q\d+$', n) or (t, n) in seen or SKIP.search(ty): continue
        m = re.match(r'Point\(([-\d.]+) ([-\d.]+)\)', r['c']['value'])
        if m: seen.add((t, n)); o[t].append([n, ty[:1].upper() + ty[1:], round(float(m[1]), 3), round(float(m[2]), 3)])
    log('Wikidata sites', sum(map(len, o.values())), 'companies', len(o)); return o

# ------------------------------------------------------------- stores
CHAINS = {'WMT': ['Q483551'], 'COST': ['Q715583'], 'TGT': ['Q1046951'], 'HD': ['Q864407'], 'LOW': ['Q1373493'], 'MCD': ['Q38076'], 'SBUX': ['Q37158'], 'CMG': ['Q465751'], 'YUM': ['Q752941', 'Q524757', 'Q191615'], 'DPZ': ['Q839466'], 'DRI': ['Q3045312', 'Q3259485', 'n:LongHorn Steakhouse'], 'KR': ['Q153417'], 'CVS': ['Q2078880'], 'DG': ['Q145168'], 'DLTR': ['Q5289230'], 'BBY': ['Q533415'], 'TJX': ['Q10860683', 'Q15903261', 'Q5887941'], 'ROST': ['Q3442791'], 'ULTA': ['Q7880076'], 'AZO': ['Q4826087'], 'ORLY': ['Q7071951'], 'GPC': ['Q6970842'], 'TSCO': ['Q15109925'], 'WSM': ['Q2581220', 'Q3400126'], 'AAPL': ['Q421253'], 'TSLA': ['Q17089620'], 'JPM': ['Q524629'], 'BAC': ['Q487907'], 'WFC': ['Q744149'], 'C': ['Q857063'], 'PNC': ['Q38928'], 'USB': ['Q739084'], 'TFC': ['Q795486'], 'MAR': ['Q3918608', 'Q1053170', 'n:Residence Inn', 'n:Fairfield Inn & Suites', 'n:Sheraton', 'n:Westin'], 'HLT': ['Q598884', 'n:Hampton by Hilton', 'n:Hampton Inn', 'n:Hampton Inn & Suites', 'n:Hilton Garden Inn', 'n:DoubleTree by Hilton', 'n:Homewood Suites by Hilton', 'n:Embassy Suites by Hilton'], 'FDX': ['Q459477'], 'UPS': ['n:The UPS Store'], 'SHW': ['Q48881'], 'CVX': ['Q319642'], 'XOM': ['Q4781944', 'Q3088656'], 'PSX': ['Q1656230'], 'MPC': [], 'NKE': ['Q483915'], 'LULU': ['Q6702957'], 'T': ['Q298594'], 'VZ': ['Q919641'], 'TMUS': ['Q3511885'], 'CASY': ['Q2940968'], 'EXR': ['n:Extra Space Storage'], 'PSA': ['Q1156045']}
def stores(names):
    st = json.loads((X / 'stores.json').read_text()) if (X / 'stores.json').exists() and not ARGS.stores else {}
    for t, q in CHAINS.items():
        if not q or t not in names: continue
        try:
            d = js(get('https://overpass-api.de/api/interpreter?data=' + urllib.parse.quote('[out:json][timeout:240];(' + ''.join((f'nwr["brand"="{x[2:]}"]' if x[:2] == 'n:' else f'nwr["brand:wikidata"="{x}"]') + '["shop"!="vacant"];' for x in q) + ');out center qt 60000;'), tries=3, timeout=300)); own = {'CVS': 'pharmacy', 'TSLA': 'charging_station', 'CVX': 'fuel', 'XOM': 'fuel', 'PSX': 'fuel', 'CASY': 'fuel'}.get(t)
            d['elements'] = [e for e in d['elements'] if e.get('tags', {}).get('amenity') not in {'fuel', 'atm', 'pharmacy', 'charging_station', 'car_wash', 'parking', 'post_box', 'vending_machine', 'food_court'} - {own}]  # a store's own gas pumps and counters are not extra stores
            p = {(round(e.get('lon', e.get('center', {}).get('lon', 0)), 2), round(e.get('lat', e.get('center', {}).get('lat', 0)), 2)) for e in d['elements']}; b = collections.Counter(e.get('tags', {}).get('brand') for e in d['elements']).most_common(6)
            if len(d['elements']) < 5: log(' stores', t, 'only', len(d['elements'])); continue
            L = sorted(p); dump(OUT / f'{t}.stores.json', {'n': len(d['elements']), 'brands': [x[0] for x in b if x[0]], 'date': datetime.date.today().isoformat(), 'p': [v for a in L for v in a]}); st[t] = [len(d['elements']), [x[0] for x in b if x[0] and x[0].isascii()]]; log(' stores', t, len(d['elements']), b)
        except Exception as x: log(' stores', t, x)
        time.sleep(8)
    dump(X / 'stores.json', st)

# ------------------------------------------------------------- all together
V, ALIAS_RX, ARGS = 5, None, None
def main():
    global ALIAS_RX, ARGS
    a = argparse.ArgumentParser(); a.add_argument('--tickers'); a.add_argument('--force', action='store_true'); a.add_argument('--stores', action='store_true'); a.add_argument('--skip', default='', help='any of sec,tri,wd'); ARGS = a.parse_args()
    gazetteer(); [ISO2.update({k: v}) for k, v in json.loads((ROOT / 'scripts/iso2.json').read_text()).items()]
    sp = js(get(FTM + 'sp500.json')); comp, wiki = {}, {x['t']: x.get('wiki') for x in sp}
    with cf.ThreadPoolExecutor(8) as ex:
        def one_co(x):
            try: return js(get(FTM + f'companies/{x["t"].replace(".", "-")}.json'))
            except urllib.error.HTTPError: return None  # second share class of a company already listed
        for x, d in zip(sp, ex.map(one_co, sp)):
            if d: comp[x['t']] = d
    sp = [x for x in sp if x['t'] in comp]
    log('companies', len(comp)); ali = json.loads((ROOT / 'scripts/aliases.json').read_text(encoding='utf-8')); aliases = {}
    for k, v in ali['names'].items():
        for n in v: aliases[n] = k
    ALIAS_RX = re.compile(r'(?<![\w\-])(?:' + '|'.join(sorted(map(re.escape, aliases), key=len, reverse=True)) + r')(?![\w])')
    todo = [x for x in sp if not ARGS.tickers or x['t'] in ARGS.tickers.split(',')]; res = {}
    if not SEC_UA: log('SEC_USER_AGENT is not set, so annual reports were skipped')
    elif 'sec' not in ARGS.skip:
        refused = []
        def one(x):
            if len(refused) > 8: return x['t'], None  # the SEC said no; do not keep knocking
            try: return x['t'], sec_company(x, comp[x['t']], aliases)
            except Exception as e:
                if getattr(e, 'code', 0) == 403: refused.append(x['t'])
                log(' SEC', x['t'], type(e).__name__, e); return x['t'], None
        with cf.ThreadPoolExecutor(6) as ex:
            for n, (t, r) in enumerate(ex.map(one, todo)):
                res[t] = r
                if n % 50 == 49: log(' ', n + 1, 'filings read')
    for x in sp:  # sort the saved sentences with the current rules, also for companies not read this time
        t, cp = x['t'], CACHE / f"{x['t']}.json.gz"
        if not res.get(t) and cp.exists(): res[t] = json.loads(gzip.decompress(cp.read_bytes()))['r']
        if r := res.get(t):
            ys = comp[t]['years']; r = res[t] = dict(r); rev = (ys[sorted(ys)[-1]] or {}).get('rev') if ys else None
            r['emp'] = employees(r.get('empc', []), rev); r['named'] = named(r.get('cand', [])); g = {k: q for k, v in (r.get('geo') or {}).items() if k == 'rev' and v.get('total') and (q := tidy(v))}; r['geo'] = g or None
    fac, fy = tri(comp) if 'tri' not in ARGS.skip else ({}, None)
    wd = {}
    if 'wd' not in ARGS.skip:
        try: wd = wikidata(qids(comp, wiki))
        except Exception as e: log('Wikidata failed', e)
    if ARGS.stores: stores({x['t'] for x in sp})
    st = json.loads((X / 'stores.json').read_text()) if (X / 'stores.json').exists() else {}
    idx = []
    for x in sp:
        t, d, p = x['t'], comp[x['t']], OUT / f'{x["t"]}.json'; old = json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
        ys = d['years']; r = res.get(t); L = ys[sorted(ys)[-1]] if ys else {}
        o = {'t': t, 'n': d['name'], 'cik': d['cik'], 'sector': d['sector'], 'sub': d['sub'], 'hq': MOVED.get(t, d['hq']), 'll': locate(MOVED.get(t, d['hq'])), 'founded': d.get('founded'), 'added': d.get('added'), 'ex': ((d.get('sec') or {}).get('exchanges') or [''])[0], 'about': (d.get('profile') or {}).get('summary', ''), 'wiki': (d.get('profile') or {}).get('url'),
             'read': bool(r) or old.get('read'), 'fin': {y: [v.get(k) for k in ('rev', 'ni', 'gp', 'rd', 'fcf', 'ta', 'tl')] for y, v in ys.items() if int(y) >= 2009}}
        for k in ('filed', 'end', 'url', 'places', 'emp', 'geo', 'subs', 'named'): o[k] = (r or {}).get(k) if r else old.get(k)
        if o.get('named') and r: o['named'] = [n[:4] for n in o['named']]
        o['fac'] = fac.get(t, []) if fy else old.get('fac', []); o['facy'] = fy or old.get('facy'); o['wd'] = wd.get(t, []) if wd else old.get('wd', []); o['stores'] = st.get(t)
        for k in [k for k, v in o.items() if v in (None, [], {}, '', False)]: o.pop(k)
        dump(p, o); g = (o.get('geo') or {}).get('rev')
        idx.append([t, d['name'], d['sector'], d['sub'], o.get('ll', [None, None, None])[:3], L.get('rev'), L.get('ni'), len(o.get('places', [])) + len(o.get('fac', [])) + len(o.get('wd', [])), 1 if g else 0, len(o.get('named', []))])
    dump(X / 'companies.json', idx); dump(X / 'partners.json', {k: v for k, v in ali['where'].items()})
    links, live = collections.defaultdict(dict), {i[0] for i in idx}  # who names whom, seen from the other side
    for i in idx:
        for n in json.loads((OUT / f'{i[0]}.json').read_text(encoding='utf-8')).get('named', []):
            if n[0] in live: links[n[0]][(i[0], 'cus' if n[1] == 'sup' else 'sup')] = 1
    dump(X / 'links.json', {k: [list(x) for x in v] for k, v in sorted(links.items())})
    pos = {i[0]: i[4] for i in idx}; webl = []  # lines for the connections view
    def country(w): w = w.split(',')[-1].strip().lower(); return 'USA' if w in STN or w == 'washington, d.c.' else CN.get(w)
    for i in idx:
        d = json.loads((OUT / f'{i[0]}.json').read_text(encoding='utf-8')); home = i[4][2] if i[4][0] is not None else None
        if not home: continue
        top = [k for k, _ in sorted((d.get('subs') or {}).items(), key=lambda x: -x[1]) if k != home and k in NAME][:3]; pts = []
        for q in d.get('named') or []:
            ll = pos.get(q[0]) or ([ali['where'][q[0]][3], ali['where'][q[0]][4], country(ali['where'][q[0]][2])] if q[0] in ali['where'] else None)
            if ll and ll[0] is not None: pts.append([ll[0], ll[1], ll[2]])
        if top or pts: webl.append([i[0], i[4][0], i[4][1], home, top, pts])
    dump(X / 'web.json', webl)
    n = len(idx); log(f'{n} companies. HQ placed {sum(1 for i in idx if i[4][0] is not None)}, with sites {sum(1 for i in idx if i[7])}, revenue by place {sum(i[8] for i in idx)}, named partners {sum(1 for i in idx if i[9])}')
    ev = [[t, *n] for t, r in res.items() if r for n in r.get('named', [])]
    (ROOT / 'cache').mkdir(exist_ok=True); (ROOT / 'cache/named.tsv').write_text('\n'.join('\t'.join(map(str, e)).replace('\n', ' ') for e in ev), encoding='utf-8'); (ROOT / 'cache/log.txt').write_text('\n'.join(LOG), encoding='utf-8')
if __name__ == '__main__': main()
