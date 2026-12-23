import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        for name in ('webkit','chromium'):
            b = await getattr(p, name).launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] if name=='chromium' else []); pg = await b.new_page(viewport={'width':1100,'height':760}); pg.on('pageerror', lambda e: print(name,'ERR',str(e)[:300])); pg.on('console', lambda m: print('CON',m.text[:200]) if m.type=='error' else None)
            await pg.goto('http://localhost:8778/'); await pg.wait_for_function("document.body.classList.contains('ready')", timeout=60000); await pg.wait_for_timeout(2500)
            print(name, await pg.evaluate("navigator.userAgent"))
            await pg.evaluate("""async()=>{const m=await import('/js/sound.js');const c=m.clipsReady();window.__p=[];if(c)for(const k in c)c[k].a.forEach(x=>{x.addEventListener('playing',()=>__p.push(k+' playing '+x.duration.toFixed(2)));x.addEventListener('ended',()=>__p.push(k+' ended'));x.addEventListener('error',()=>__p.push(k+' error '+x.error?.message))});return !!c}""")
            for n, s in (('gear','#gear'),('test','[data-snd]'),('connections','[data-web]'),('co off','[data-wk=co]'),('stocks','[data-go=stocks]'),('company','.cr'),('close','[data-close]')):
                await pg.evaluate("__p.length=0"); await pg.click(s); await pg.wait_for_timeout(2300); print(name, n, await pg.evaluate("__p"), (await pg.evaluate("document.querySelector('.tsnd span')?.textContent")) if n=='test' else '')
            await b.close()
asyncio.run(main())
