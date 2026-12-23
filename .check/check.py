import asyncio, json, sys, os
sys.path.insert(0, 'scripts')
try:
    import update_data as U
    t = U.wiki_tables('List_of_ongoing_armed_conflicts'); json.dump(t, open('.check/out/conf.json', 'w'), ensure_ascii=False); print('tables', [len(x) for x in t])
except Exception as e: print('TABLE', repr(e))
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: print('ERR', str(e)[:400])); pg.on('console', lambda m: print('CON', m.text[:200]) if m.type == 'error' else None)
        await pg.goto('http://localhost:8778/?hq'); await pg.wait_for_function("document.body.classList.contains('ready')", timeout=90000); await pg.wait_for_timeout(3000)
        async def shot(n): await pg.screenshot(path=f'.check/out/{n}.png')
        await pg.click('[data-go=events]'); await pg.wait_for_selector('.ev', timeout=40000); await pg.wait_for_timeout(1500); await shot('e1')
        print(json.dumps(await pg.evaluate('''async()=>{const m=await import('/js/live.js');const L=await m.world(7,atlas.DB.countries);return {n:L.length,top:m.stories(L).map(x=>[x.n,x.a,x.d,x.items.length,x.days.size,x.cat]),noplace:L.filter(e=>e.lon==null).length}}'''), ensure_ascii=False))
        await pg.click('[data-st]'); await pg.wait_for_selector('.tl li', timeout=60000); await pg.wait_for_timeout(5000); await shot('e2'); print(await pg.evaluate("document.querySelector('#panel .pb').innerText.slice(0,2500)"))
        await pg.evaluate("document.querySelector('#panel .pb').scrollTop=1e6"); await pg.wait_for_timeout(500); await shot('e3')
        for i in range(4):
            if await pg.locator('#panel .site[data-st]').count() <= i: break
            await pg.locator('#panel .site[data-st]').nth(i).click(); await pg.wait_for_selector('.tl', timeout=60000); await pg.wait_for_timeout(2500); print('STORY', await pg.evaluate("[document.querySelector('#panel h2').textContent, document.querySelector('#panel .pb p').textContent.slice(0,260), document.querySelectorAll('.tl li').length, !!document.querySelector('#e1 svg'), atlas.S.hits.length]"))
        await shot('e4'); await pg.click('[data-ec=all]'); await pg.wait_for_timeout(500)
        for k in ['conflict', 'economy', 'disaster', 'politics']: await pg.click(f'[data-ec={k}]'); await pg.wait_for_timeout(400); print(k, await pg.locator('div.ev').count())
        await pg.evaluate("location.hash='stock-nvda'"); await pg.wait_for_timeout(3000); await pg.click('[data-ct=who]'); await pg.wait_for_timeout(2500); await shot('n1')
        await b.close()
asyncio.run(main())
