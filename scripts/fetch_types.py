import requests, json, time
from pathlib import Path
C=Path("pokearena/scripts/.cache"); s=requests.Session(); s.headers.update({"User-Agent":"PokeArenaBuild/1.0"})
for t in ["normal","fire","water","electric","grass","ice","fighting","poison","ground","flying","psychic","bug","rock","ghost","dragon","dark","steel","fairy"]:
    p=C/f"type-{t}.json"
    if not p.exists():
        r=s.get(f"https://pokeapi.co/api/v2/type/{t}",timeout=30); r.raise_for_status(); p.write_text(json.dumps(r.json()),encoding="utf-8")
print("types ok")
