import asyncio, aiohttp, json, os, time
from pathlib import Path

ROOT = Path(__file__).parent
CACHE = ROOT / ".cache"
CACHE.mkdir(exist_ok=True)
API = "https://pokeapi.co/api/v2"
HEADERS = {"User-Agent": "PokeArenaBuild/1.0 (fan project data builder)"}
sem = asyncio.Semaphore(24)

async def fetch(session, url, cache_key=None, retries=4):
    if cache_key:
        p = CACHE / (cache_key + ".json")
        if p.exists():
            try:
                return json.loads(p.read_text(encoding="utf-8"))
            except Exception:
                pass
    async with sem:
        for attempt in range(retries):
            try:
                async with session.get(url, headers=HEADERS, timeout=aiohttp.ClientTimeout(total=45)) as r:
                    if r.status == 404:
                        return None
                    r.raise_for_status()
                    data = await r.json(content_type=None)
                    if cache_key:
                        (CACHE / (cache_key + ".json")).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
                    return data
            except Exception as e:
                if attempt == retries - 1:
                    print("FAILED", url, type(e).__name__, str(e)[:120])
                    return None
                await asyncio.sleep(1.2 * (attempt + 1))

async def main():
    t0=time.time()
    async with aiohttp.ClientSession() as s:
        pokemon_list = await fetch(s, f"{API}/pokemon?limit=2000", "list-pokemon")
        species_list = await fetch(s, f"{API}/pokemon-species?limit=2000", "list-species")
        print("pokemon", len(pokemon_list["results"]), "species", len(species_list["results"]))
        # fetch all pokemon + species
        tasks=[]
        for i, item in enumerate(pokemon_list["results"], 1):
            tasks.append(fetch(s, item["url"], f"pokemon-{i}"))
        p_data = await asyncio.gather(*tasks)
        tasks=[]
        for i, item in enumerate(species_list["results"], 1):
            tasks.append(fetch(s, item["url"], f"species-{i}"))
        s_data = await asyncio.gather(*tasks)
        print("fetched pokemon/species", len([x for x in p_data if x]), len([x for x in s_data if x]), f"{time.time()-t0:.1f}s")
        # save index
        (CACHE / "index.json").write_text(json.dumps({
            "pokemon": [{"id": p["id"], "name": p["name"], "default": p["is_default"], "species": p["species"]["name"]} for p in p_data if p],
            "species": [{"id": sp["id"], "name": sp["name"], "gen": sp["generation"]["name"]} for sp in s_data if sp]
        }, ensure_ascii=False), encoding="utf-8")
        # forms for non-default
        forms = [p["name"] for p in p_data if p and not p["is_default"]]
        res = await asyncio.gather(*[fetch(s, f"{API}/pokemon-form/{n}", f"form-{n}") for n in forms])
        print("forms", len(forms), len([x for x in res if x]), f"{time.time()-t0:.1f}s")
        # version groups
        vg_list = await fetch(s, f"{API}/version-group?limit=100", "list-version-group")
        await asyncio.gather(*[fetch(s, v["url"], f"vg-{v['name']}") for v in vg_list["results"]])
        pd_list = await fetch(s, f"{API}/pokedex?limit=100", "list-pokedex")
        await asyncio.gather(*[fetch(s, d["url"], f"pokedex-{d['name']}") for d in pd_list["results"]])
        print("vgs/dexes done", f"{time.time()-t0:.1f}s")
        # evolution chains
        chain_urls = sorted({sp["evolution_chain"]["url"] for sp in s_data if sp and sp.get("evolution_chain")})
        chain_ids = [u.rstrip("/").split("/")[-1] for u in chain_urls]
        res = await asyncio.gather(*[fetch(s, u, f"chain-{cid}") for u, cid in zip(chain_urls, chain_ids)])
        print("chains", len(chain_urls), len([x for x in res if x]), f"{time.time()-t0:.1f}s")
        # moves list
        await fetch(s, f"{API}/move?limit=2000", "list-move")
        # moves detail? optional. Fetch all move details to get type/damage class/desc maybe too much; just list first
        print("DONE", f"{time.time()-t0:.1f}s")

asyncio.run(main())
