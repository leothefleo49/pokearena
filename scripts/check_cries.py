import asyncio, aiohttp, json
from pathlib import Path
C=Path("pokearena/scripts/.cache"); idx=json.loads((C/"index.json").read_text(encoding="utf-8"))
sem=asyncio.Semaphore(40)
async def head(s,i,typ):
    u=f"https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/{typ}/{i}.ogg"
    async with sem:
        try:
            async with s.head(u,timeout=aiohttp.ClientTimeout(total=20)) as r: return (i,r.status)
        except Exception as e: return (i,0)
async def main():
    ids=[p["id"] for p in idx["pokemon"]]
    async with aiohttp.ClientSession() as s:
        latest=await asyncio.gather(*[head(s,i,"latest") for i in ids])
        legacy=await asyncio.gather(*[head(s,i,"legacy") for i in ids])
    ok=[i for i,st in latest if st==200]; bad=[(i,st) for i,st in latest if st!=200]
    print("cry latest ok",len(ok),"bad",len(bad),bad[:30], "legacy ok", sum(1 for i,st in legacy if st==200))
    (C/"cry-ok.json").write_text(json.dumps({"latest":[i for i,st in latest if st==200],"legacy":[i for i,st in legacy if st==200]}),encoding="utf-8")
asyncio.run(main())
