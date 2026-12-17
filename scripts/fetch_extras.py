import asyncio, aiohttp, json, time
from pathlib import Path
ROOT=Path(__file__).parent; CACHE=ROOT/".cache"; API="https://pokeapi.co/api/v2"; H= {"User-Agent":"PokeArenaBuild/1.0"}
sem=asyncio.Semaphore(24)
async def fetch(s,url,key):
    p=CACHE/(key+".json")
    if p.exists():
        try: return json.loads(p.read_text(encoding="utf-8"))
        except: pass
    async with sem:
        for a in range(4):
            try:
                async with s.get(url,headers=H,timeout=aiohttp.ClientTimeout(total=40)) as r:
                    if r.status==404: return None
                    r.raise_for_status(); d=await r.json(content_type=None)
                    p.write_text(json.dumps(d,ensure_ascii=False),encoding="utf-8"); return d
            except Exception as e:
                if a==3: print("FAIL",url,e); return None
                await asyncio.sleep(1+a)
async def main():
    t=time.time()
    async with aiohttp.ClientSession() as s:
        moves=await fetch(s,f"{API}/move?limit=2000","list-move"); abil=await fetch(s,f"{API}/ability?limit=2000","list-ability")
        await asyncio.gather(*[fetch(s,m["url"],"move-"+m["name"]) for m in moves["results"]])
        await asyncio.gather(*[fetch(s,m["url"],"ability-"+m["name"]) for m in abil["results"]])
        print("moves",len(moves["results"]),"abilities",len(abil["results"]),f"{time.time()-t:.1f}s")
asyncio.run(main())
