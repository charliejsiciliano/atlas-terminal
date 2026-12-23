#!/usr/bin/env python3
"""Refresh Atlas Terminal's yearly statistics.

Pulls every World Bank and Our World in Data series listed in data/indicators.json,
rewrites data/wdi/<id>.json and data/latest.json, and leaves a series untouched if a
download fails or comes back with far fewer countries than before.
Needs only the Python standard library.  Run:  python scripts/update_data.py
"""
import collections, csv, datetime, html, io, json, math, pathlib, re, sys, time, urllib.parse, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_companies import CN

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'data'
UA = {'User-Agent': 'atlas-terminal data updater'}
OWID = {'energy': 'https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv',
        'co2': 'https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv'}
_owid = {}


def get(url, tries=4):
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return r.read()
        except Exception as e:  # network hiccup: wait and try again
            if n == tries - 1:
                raise
            print('  retry', url.split('?')[0], e); time.sleep(4 * (n + 1))


def parse_world_bank(pages):
    out = collections.defaultdict(dict)
    for rows in pages:
        for r in rows or []:
            if r.get('value') is not None and r.get('countryiso3code'):
                out[r['countryiso3code']][int(r['date'])] = float(r['value'])
    return out


def world_bank(code):
    pages, page, last = [], 1, 1
    while page <= last:
        meta, rows = json.loads(get(f'https://api.worldbank.org/v2/country/all/indicator/{code}?format=json&per_page=20000&page={page}'))
        last = meta['pages']; pages.append(rows); page += 1
    return parse_world_bank(pages)


def owid(spec):
    name, col = spec.split(':')
    if name not in _owid:
        _owid[name] = list(csv.DictReader(io.StringIO(get(OWID[name]).decode('utf-8'))))
    out = collections.defaultdict(dict)
    for r in _owid[name]:
        iso = {'OWID_KOS': 'XKX'}.get(r['iso_code'], r['iso_code'])
        if r.get(col) and int(r['year']) >= 1960:
            out[iso][int(r['year'])] = float(r[col])
    return out


def imf(code):
    """IMF World Economic Outlook, through DBnomics because imf.org refuses automated readers."""
    out, off, y = collections.defaultdict(dict), 0, datetime.date.today().year
    while True:
        q = urllib.parse.quote(json.dumps({'weo-subject': [code]}))
        s = json.loads(get(f'https://api.db.nomics.world/v22/series/IMF/WEO:latest?dimensions={q}&observations=1&limit=500&offset={off}'))['series']
        for d in s['docs']:
            iso = {'UVK': 'XKX', 'WBG': 'PSE'}.get(d['dimensions']['weo-country'], d['dimensions']['weo-country'])
            if 'pcent_gdp' not in str(d['dimensions'].get('unit', 'pcent_gdp')): continue
            for p, v in zip(d['period'], d['value']):
                if isinstance(v, (int, float)) and int(p[:4]) <= y: out[iso][int(p[:4])] = float(v)
        off += len(s['docs'])
        if off >= s['num_found'] or not s['docs']: return out


# ---- tables that live on Wikipedia
def wiki_tables(title):
    t = json.loads(get('https://en.wikipedia.org/w/api.php?action=parse&prop=text&format=json&formatversion=2&redirects=1&page=' + title))['parse']['text']
    t = re.sub(r'(?is)<(style|sup|script)\b.*?</\1>', '', t); out = []
    for tb in re.findall(r'(?is)<table[^>]*wikitable.*?</table>', t):
        rows = []
        for r in re.findall(r'(?is)<tr.*?</tr>', tb):
            rows.append([re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', c))).strip() for c in re.findall(r'(?is)<t[hd][^>]*>(.*?)</t[hd]>', r)])
        out.append(rows)
    return out


UNION = {'eurozone': 'AUT BEL HRV CYP EST FIN FRA DEU GRC IRL ITA LVA LTU LUX MLT NLD PRT SVK SVN ESP BGR', 'central african states': 'CMR CAF TCD COG GNQ GAB', 'eastern caribbean': 'ATG DMA GRD KNA LCA VCT', 'west african states': 'BEN BFA CIV GNB MLI NER SEN TGO'}
CN.update({'dr congo': 'COD', 'cape verde': 'CPV', 'cabo verde': 'CPV', "côte d'ivoire": 'CIV', 'republic of the congo': 'COG', 'the gambia': 'GMB', 'swaziland': 'SWZ'})
def isos(n):
    n = n.lower().strip(' *'); n = re.sub(r'\s*\(.*?\)', '', n)
    for k, v in UNION.items():
        if k in n: return v.split()
    return [CN[n]] if n in CN else []


def wiki_values(m, old):
    """Read a Wikipedia table into {iso: value}, and refuse it if it looks broken."""
    if m['id'] == 'policyrate': page, find = 'List_of_sovereign_states_by_central_bank_interest_rates', lambda c: float(re.search(r'-?\d+(?:\.\d+)?', c)[0])
    else: page, find = 'List_of_countries_by_credit_rating', lambda c: RT.index(c.replace('−', '-').replace('–', '-').split()[0])
    best = {}
    for rows in wiki_tables(page):
        got = {}
        for r in rows:
            for i in range(min(2, len(r) - 1)):
                who = isos(r[i])
                if not who: continue
                try: v = find(r[i + 1])
                except (TypeError, ValueError, IndexError): break
                for w in who: got.setdefault(w, v)
                break
        if m['id'] == 'rating' and len(got) >= 100: best = got; break  # the first long table is S&P
        if len(got) > len(best): best = got
    same = [i for i in best if i in old and abs(best[i] - old[i][0]) <= (6 if m['id'] == 'policyrate' else 3)]
    if len(best) < len(old) * .85 or len(same) < len(old) * .75: raise ValueError(f'table changed shape: {len(best)} rows, {len(same)} close to last time')
    return best
RT = ['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'BB-', 'B+', 'B', 'B-', 'CCC+', 'CCC', 'CCC-', 'CC', 'C', 'SD', 'D']


WARS = {'Russia and Ukraine': 'russo-ukrainian', 'Insurgencies in the Sahel': 'sahel', 'Civil war in Sudan': 'sudanese', 'Yemen and the Red Sea': 'yemeni', 'Israel, Gaza and Iran-linked wars': 'israeli', 'Civil war in Myanmar': 'myanmar', 'Somalia and al-Shabaab': 'somali', 'Conflicts in Ethiopia': 'ethiopian', 'Cartel violence in Mexico': 'mexican', 'Afghanistan and Pakistan': 'afghan', 'Eastern DR Congo': 'congolese', 'Civil conflicts in Nigeria': 'nigeria', 'Gang war in Ecuador': 'ecuador', 'Gang violence in Haiti': 'haiti', 'Insurgencies in Pakistan': 'insurgencies in pakistan', 'Armed groups in Colombia': 'colombian', 'Instability in Syria': 'syrian', 'Conflicts in Cameroon': 'cameroon', 'Central African Republic': 'central african republic', 'Unrest in Venezuela': 'venezuela'}
def conflicts():
    p = ROOT / 'x' / 'conflicts.json'; d = json.loads(p.read_text(encoding='utf-8')); y = str(datetime.date.today().year); n = 0; found = []
    for rows in wiki_tables('List_of_ongoing_armed_conflicts'):
        if not rows: continue
        col = next((len(rows[0]) - i for i, h in enumerate(rows[0]) if re.search(r'\b' + y + r'\b', h)), None)
        if not col: continue
        for r in rows[1:]:
            if len(r) < 5: continue
            num = re.search(r'\d[\d,]*', r[-col] if col <= len(r) else ''); name = r[1].lower()
            if num: found.append((name, int(num[0].replace(',', ''))))
    for w in d['war']:
        hit = next((v for k, v in found if WARS[w[0]] in k), None)
        if hit and (hit >= w[3] * .5 or datetime.date.today().month < 4): w[3] = hit; n += 1
    if n < 12: raise ValueError(f'only {n} conflicts matched')
    d['asof'] = datetime.date.today().strftime('%-d %B %Y'); d['year'] = y; write(p, d); print('conflicts updated', n)


def sig(v, n=5):
    if v == 0: return 0
    if abs(v) >= 10 ** n: v = float(f'%.{n}g' % v)
    else: v = round(v, max(0, n - 1 - math.floor(math.log10(abs(v)))))
    return int(v) if v == int(v) else v


def pack(data, ids):
    out = {}
    for iso, ys in data.items():
        if iso in ids and ys:
            a, b = min(ys), max(ys)
            out[iso] = [a] + [sig(ys[y]) if y in ys else None for y in range(a, b + 1)]
    return out


def write(path, obj):
    path.write_text(json.dumps(obj, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')


def main():
    ind = json.loads((ROOT / 'indicators.json').read_text(encoding='utf-8'))
    latest = json.loads((ROOT / 'latest.json').read_text(encoding='utf-8'))
    ids = {c['id'] for c in json.loads((ROOT / 'countries.json').read_text(encoding='utf-8'))}
    done, failed = 0, []
    for m in ind:
        wiki = m['id'] in ('policyrate', 'rating')
        if m['src'] not in ('World Bank', 'Our World in Data', 'IMF') and not wiki and m['id'] != 'debt':
            continue
        f = ROOT / 'wdi' / f"{m['id']}.json"; old = json.loads(f.read_text(encoding='utf-8'))['d']
        try:
            if wiki:
                yr = datetime.date.today().year; new = pack({k: {yr: v} for k, v in wiki_values(m, latest[m['id']]).items()}, ids)
            elif m['id'] == 'debt':
                new = pack(imf('GGXWDG_NGDP'), ids); m.update(src='IMF', code='GGXWDG_NGDP', stale=3)
            else:
                new = pack(world_bank(m['code']) if m['src'] == 'World Bank' else owid(m['code']), ids)
        except Exception as e:
            failed.append(f"{m['id']}: {e}"); continue
        if 'TWN' in old and 'TWN' not in new:  # the World Bank does not cover Taiwan
            new['TWN'] = old['TWN']
        if len(new) < len(old) * .85:
            failed.append(f"{m['id']}: only {len(new)} countries, had {len(old)}"); continue
        end = lambda a: a[0] + len(a) - 2
        m['y0'], m['y1'] = min(a[0] for a in new.values()), max(map(end, new.values()))
        latest[m['id']] = {i: [a[-1], end(a)] for i, a in new.items() if end(a) >= m['y1'] - m['stale']}
        write(f, {'id': m['id'], 'd': new}); done += 1
        print(f"{m['id']:14} {len(new):4} countries, {m['y0']} to {m['y1']}")
    try: conflicts()
    except Exception as e: failed.append(f'conflicts: {e}')
    write(ROOT / 'indicators.json', ind); write(ROOT / 'latest.json', latest)
    write(ROOT / 'updated.json', {'date': datetime.date.today().isoformat(), 'series': done, 'failed': failed})
    print(f'{done} series refreshed, {len(failed)} left as they were'); [print('  ', x) for x in failed]
    return 1 if done == 0 else 0


if __name__ == '__main__':
    sys.exit(main())
