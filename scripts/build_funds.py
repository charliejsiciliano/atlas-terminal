#!/usr/bin/env python3
"""Raw material for the portfolio tool, from the SEC. Runs on GitHub Actions, where the SEC's required contact lives as a secret.

  facts   yearly sales with every label a company attaches to them, for companies whose plain sales-by-country table is missing
  funds   the latest full holdings list (Form N-PORT) of popular ETFs
Both are saved small under cache/, and scripts/build_exposure.py turns them into what the site reads.
"""
import collections, concurrent.futures as cf, datetime, gzip, html, json, re, sys
import xml.etree.ElementTree as ET
import build_companies as B
from build_companies import ROOT, get, js, log

def save(p, o): p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(gzip.compress(json.dumps(o, separators=(',', ':'), ensure_ascii=False).encode(), 9, mtime=0))

def facts(d):
    base = d['url'].rsplit('/', 1)[0] + '/'; p = ROOT / f'cache/facts/{d["t"]}.json.gz'
    if p.exists() and (o := json.loads(gzip.decompress(p.read_bytes()))).get('v') == 4 and o['url'] == d['url']: return 'kept'
    names = [x['name'] for x in js(get(base + 'index.json', True))['directory']['item']]
    inst = [n for n in names if n.endswith('_htm.xml')] or [n for n in names if re.match(r'[\w\-]+-\d{8}\.xml$', n)]; lab = [n for n in names if n.endswith('_lab.xml')]
    if not inst: return 'no data file'
    labels = {}
    if lab:
        for m in re.finditer(rb'<(?:link:)?label [^>]*xlink:label="([^"]+)"[^>]*>([^<]+)<', get(base + lab[0], True, timeout=120)):
            k = re.sub(r'^lab_|_[0-9A-Fa-f]{8,}.*$|_label.*$', '', m[1].decode()); labels.setdefault(k.split('_', 1)[-1], html.unescape(m[2].decode('utf-8', 'replace')))
    root = ET.fromstring(get(base + inst[0], True, timeout=180)); ns, di = '{http://www.xbrl.org/2003/instance}', '{http://xbrl.org/2006/xbrldi}'; ctx = {}; day = datetime.date.fromisoformat
    for c in root.iter(ns + 'context'):
        if len(list(c.iter(di + 'typedMember'))): continue
        s, e = c.find('.//' + ns + 'startDate'), c.find('.//' + ns + 'endDate')
        if s is None or not 340 <= (day(e.text[:10]) - day(s.text[:10])).days <= 380: continue
        ctx[c.get('id')] = ({x.get('dimension').split(':')[-1]: (x.text or '').strip() for x in c.iter(di + 'explicitMember')}, e.text[:10])
    rows, end = [], max((v[1] for v in ctx.values() if v[1] <= d['filed']), default='')
    for el in root:
        tag = el.tag.split('}')[-1]
        if el.get('contextRef') not in ctx: continue
        dims, e = ctx[el.get('contextRef')]
        if tag not in B.REV and not (re.search(r'(?i)percent', tag) and 'StatementGeographicalAxis' in dims and re.search(r'(?i)revenue|sales|premium|concentration', tag + ' '.join(dims.values()))): continue
        try: v = float((el.text or '').strip())
        except ValueError: continue
        if e == end and len(dims) <= 4: rows.append(['ConcentrationRiskPercentage' if tag not in B.REV else tag, dims, v])
    used = {m.split(':')[-1] for r in rows for m in r[1].values()}
    save(p, {'v': 4, 'url': d['url'], 'end': end, 'rows': rows, 'labels': {k: labels[k] for k in used if k in labels}}); return len(rows)

GEO_TAGS = {t: n for n, t in enumerate(B.REV + ['Revenue', 'RevenueFromContractsWithCustomers', 'RevenueFromSaleOfGoods', 'RevenueFromInterest', 'InterestAndDividendIncomeOperating'])}
AST_TAGS = set(B.AST) | {'NoncurrentAssetsOtherThanFinancialInstrumentsDeferredTaxAssetsPostemploymentBenefitAssetsAndRightsArisingUnderInsuranceContracts', 'PropertyPlantAndEquipment'}
def market(n=5):
    """Sales and long-lived assets by place for every company that files a yearly report, from the SEC's bulk quarterly tables."""
    import csv, io, zipfile
    csv.field_size_limit(10 ** 9); page = get('https://www.sec.gov/data-research/sec-markets-data/financial-statement-data-sets', True).decode('utf-8', 'replace'); urls = sorted(set(re.findall(r'/files/[^"]*?financial-statement-data-sets/(\d{4}q\d)\.zip', page)), reverse=True)[:n]; out = {}
    for q in urls:
        z = zipfile.ZipFile(io.BytesIO(get(f'https://www.sec.gov/files/dera/data/financial-statement-data-sets/{q}.zip', True, timeout=600))); rd = lambda f: csv.DictReader(io.TextIOWrapper(z.open(f), 'utf-8', 'replace'), delimiter='\t', quoting=csv.QUOTE_NONE)
        sub = {r['adsh']: r for r in rd('sub.txt') if r['form'].split('/')[0] in ('10-K', '20-F', '40-F', '10-KT')}; rows = collections.defaultdict(list)
        for r in rd('num.txt'):
            s = sub.get(r['adsh'])
            if not s or r['ddate'] != s['period'] or r.get('coreg'): continue
            k = 'r' if r['tag'] in GEO_TAGS and r['qtrs'] == '4' else 'a' if r['tag'] in AST_TAGS and r['qtrs'] == '0' else None
            if not k or not r['value']: continue
            g = dict(x.split('=', 1) for x in r['segments'].strip(';').split(';') if '=' in x)
            place = next((k for k in g if k.startswith('Geograph')), None) or (('Segments' if 'Segments' in g else None) if s['form'][:2] in ('20', '40') else None)
            if set(g) - {place, 'ConsolidationItems'} or 'Operating' not in g.get('ConsolidationItems', 'Operating'): continue
            rows[r['adsh']].append([k, r['tag'], g.get(place, ''), float(r['value']), r['uom']] + (['s'] if place == 'Segments' else []))
        for a, s in sub.items():
            if a in rows and (s['cik'] not in out or s['period'] > out[s['cik']]['end']): out[s['cik']] = {'n': s['name'], 'c': s['countryba'], 'inc': s['countryinc'], 'sic': s['sic'], 'form': s['form'], 'end': s['period'], 'rows': rows[a]}
        log('market', q, len(sub), 'yearly reports,', len(out), 'companies so far')
    save(ROOT / 'cache/market.json.gz', out)

ETF = '''SPY VOO IVV SPYM VTI ITOT SCHB SCHX VV RSP QQQ QQQM DIA IWM IWB IWV IWF IWD VUG VTV MGK MGC VB VO VBR VBK IJH IJR MDY SCHA SCHM SCHG SCHV SCHD VIG VYM DGRO NOBL HDV DVY SDY SPYD SPYG SPYV JEPI JEPQ DIVO COWZ QUAL MTUM USMV SPLV VLUE SPHQ MOAT AVUV AVUS DFAC DFUS CGDV CGGR ESGU
XLK XLF XLV XLE XLI XLY XLP XLU XLB XLRE XLC VGT VHT VFH VDE VIS VCR VDC VPU VAW VOX VNQ SCHH IYR FTEC SMH SOXX SOXQ IGV CIBR HACK SKYY XBI IBB IHI ITA XAR PPA KRE KBE XOP OIH AMLP XHB ITB XRT JETS TAN ICLN LIT URA PAVE BOTZ ROBO AIQ GRID ARKK ARKG ARKW ARKF FDN FINX GDX GDXJ COPX XME WOOD PHO MOO
VXUS IXUS VEU VEA IEFA EFA SCHF SPDW VWO IEMG EEM SCHE SPEM EMXC VT ACWI URTH VGK IEUR EZU FEZ VPL EWJ DXJ BBJP INDA EPI SMIN MCHI FXI KWEB ASHR CQQQ EWZ EWT EWY EWG EWU EWC EWA EWW EWH EWS EWL EWQ EWP EWI EWN EWD EIDO THD VNM TUR EZA KSA EPOL ARGT ILF AAXJ VSS SCZ AVDV AVEM IDV VYMI VIGI
BND AGG TLT IEF SHY VGSH VGIT BSV BIV LQD VCIT VCSH HYG JNK SGOV BIL MUB TIP SCHP BNDX EMB AOR AOA AOM IDEV IUSB IAGG VTEB VCLT GOVT SPTL VMBS SCHO USFR JAAA PFF MINT VYMI SPMO XMMO VFMO QYLD XYLD NOBL OEF VOT VOE VXF VONG VONE IUSG IUSV SCHY FNDX DGRW FDVV FTEC FHLC FNCL VTWO SOXL TQQQ MAGS NUKZ NLR VOOG VOOV SPYI DTCR SHLD FTXL PSI SOXS UPRO SSO BITQ BLOK FBND JMBS VWOB VTWG VTWV IWN IWO IWP IWS IWR SPMD SPSM SLYV RDVY FVD CALF OMFL IGM VONV IHF IGF NFRA DFAS DFAI DFAE DFAX AVLV AVDE CGXU TCAF JGRO FBCG'''.split()

def fund(t, where):
    if t not in where: return 'not found'
    key = where[t]; p = ROOT / f'cache/funds/{t}.json.gz'; feed = get(f'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={key}&type=NPORT-P&dateb=&owner=include&count=10&output=atom', True, timeout=90).decode('utf-8', 'replace')
    acc = re.findall(r'<accession-number>([\d\-]+)<', feed); href = re.findall(r'<filing-href>([^<]+)<', feed)
    if not acc: return 'no filing'
    if p.exists() and json.loads(gzip.decompress(p.read_bytes())).get('acc') == acc[0]: return 'kept'
    base = href[0].rsplit('/', 1)[0] + '/'; root = ET.fromstring(get(base + 'primary_doc.xml', True, timeout=300)); q = lambda e, k: next((x.text for x in e.iter() if x.tag.split('}')[-1] == k and x.text), None)
    H, rest = [], collections.Counter()
    for s in root.iter():
        if s.tag.split('}')[-1] != 'invstOrSec': continue
        g = {x.tag.split('}')[-1]: x for x in s}; tx = lambda k: (g[k].text or '').strip() if k in g else ''
        try: pct = float(tx('pctVal') or 0)
        except ValueError: continue
        isin = next((x.get('value') for x in s.iter() if x.tag.split('}')[-1] == 'isin'), '') or ''; tick = next((x.get('value') for x in s.iter() if x.tag.split('}')[-1] == 'ticker'), '') or ''
        cat = tx('assetCat') or next((x.get('desc', 'OTH') for x in s if x.tag.split('}')[-1] == 'assetConditional'), ''); c = tx('invCountry')
        if abs(pct) >= .012: H.append([tx('name') or tx('title'), isin or tx('cusip'), tick, c, round(pct, 4), cat])
        else: rest[c + '|' + cat] += pct
    H.sort(key=lambda h: -h[4]); save(p, {'t': t, 'acc': acc[0], 'name': q(root, 'seriesName') if (q(root, 'seriesName') or 'N/A') != 'N/A' else q(root, 'regName'), 'end': q(root, 'repPdDate'), 'net': q(root, 'netAssets'), 'h': H, 'rest': {k: round(v, 4) for k, v in rest.items()}}); return len(H)

def main():
    what = sys.argv[1:] or ['facts', 'funds', 'market']
    if not B.SEC_UA: sys.exit('SEC_USER_AGENT is not set')
    if 'facts' in what:
        L = [d for p in sorted((ROOT / 'data/co').glob('*.json')) if '.stores' not in p.name for d in [json.loads(p.read_text())] if not (d.get('geo') or {}).get('rev') and d.get('url')]
        with cf.ThreadPoolExecutor(4) as ex:
            f = {ex.submit(facts, d): d['t'] for d in L}
            for x in cf.as_completed(f):
                try: log('facts', f[x], x.result())
                except Exception as e: log('facts', f[x], 'failed', type(e).__name__, str(e)[:120])
    if 'market' in what:
        try: market()
        except Exception as e: log('market failed', type(e).__name__, str(e)[:300])
    if 'funds' in what:
        m = js(get('https://www.sec.gov/files/company_tickers_mf.json', True)); i = {k: n for n, k in enumerate(m['fields'])}; where = {r[i['symbol']]: r[i['seriesId']] for r in m['data']}
        tk = list(js(get('https://www.sec.gov/files/company_tickers.json', True)).values()); save(ROOT / 'cache/tickers.json.gz', [[r['ticker'], r['cik_str'], r['title']] for r in tk[:3500]])  # biggest first
        for r in tk: where.setdefault(r['ticker'], str(r['cik_str']).zfill(10))
        with cf.ThreadPoolExecutor(3) as ex:
            f = {ex.submit(fund, t, where): t for t in ETF}
            for x in cf.as_completed(f):
                try: log('fund', f[x], x.result())
                except Exception as e: log('fund', f[x], 'failed', type(e).__name__, str(e)[:120])
    (ROOT / 'cache/funds-log.txt').write_text('\n'.join(B.LOG))
if __name__ == '__main__': main()
