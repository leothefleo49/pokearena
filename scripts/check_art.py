import asyncio, aiohttp, json
from pathlib import Path
C=Path("pokearena/scripts/.cache"); idx=json.loads((C/"index.json").read_text(encoding="utf-8"))
sem=asyncio.Semaphore(40)
async def head(s,id):
    u=f"https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{id}.png"
    async with sem:
        try:
            async with s.head(u,timeout=aiohttp.ClientTimeout(total=20)) as r: return (id, r.status)
        except Exception as e: return (id, str(e)[:30])
async def main():
    ids=[p["id"] for p in idx["pokemon"]]
    async with aiohttp.ClientSession() as s:
        res=await asyncio.gather(*[head(s,i) for i in ids])
    ok=[i for i,st in res if st==200]; bad=[(i,st) for i,st in res if st!=200]
    print("art ok",len(ok),"bad",len(bad),bad[:60])
    (C/"art-ok.json").write_text(json.dumps(ok),encoding="utf-8")
asyncio.run(main())
