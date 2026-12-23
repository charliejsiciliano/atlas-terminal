import asyncio, json, sys, traceback
sys.path.insert(0, 'scripts')
import update_data as U
try: U.conflicts(); [print(w) for w in json.load(open('data/x/conflicts.json'))['war']]
except Exception: traceback.print_exc()
from playwright.async_api import async_playwright
async def snd(p, name):
    try:
        b = await getattr(p, name).launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] if name == 'chromium' else []); pg = await b.new_page(viewport={'width': 1100, 'height': 700}); pg.on('pageerror', lambda e: print(name, 'ERR', str(e)[:300]))
        await pg.goto('http://localhost:8778/'); await pg.wait_for_function("document.body.classList.contains('ready')||document.querySelector('#bt').textContent.length>25", timeout=60000); await pg.wait_for_timeout(2000)
        if not await pg.evaluate("document.body.classList.contains('ready')"): print(name, 'no webgl; testing sound module alone'); await pg.evaluate("import('/js/sound.js').then(m=>{addEventListener('click',()=>m.say('open'))})"); 
        async def peak(n, sel):
            await pg.click(sel); r = await pg.evaluate('''async()=>{const m=await import('/js/sound.js');window.pb=window.pb||m.probe();if(!pb)return 'no context';let k=0;const t=performance.now();while(performance.now()-t<700){k=Math.max(k,pb.peak());await new Promise(r=>setTimeout(r,8))}return [pb.state(),+k.toFixed(3)]}'''); print(name, n, r)
        await peak('gear', '#gear'); await peak('gear2', '#gear')
        if await pg.evaluate("document.body.classList.contains('ready')"):
            await peak('stocks', '[data-go=stocks]'); await pg.click('#gear'); await peak('connections from settings', '[data-sw=web]'); print(name, await pg.evaluate("[document.body.classList.contains('open'), document.querySelector('#set').hidden, document.querySelector('[data-sw=web]').className, atlas.G.lines.get('webtrade')?.show]")); await pg.screenshot(path=f'.check/out/set_{name}.png')
        await b.close()
    except Exception as e: print(name, 'FAILED', str(e)[:400])
async def main():
    async with async_playwright() as p:
        for n in ('chromium', 'webkit', 'firefox'): await snd(p, n)
asyncio.run(main())
