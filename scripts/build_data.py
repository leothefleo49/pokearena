"""Build compact, app-ready Pokémon datasets from cached PokeAPI responses.

Usage: python scripts/build_data.py   (run fetch_raw.py + fetch_extras.py first)
Outputs: public/data/core.json, public/data/details.json
"""
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
OUT = ROOT.parent / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)

TYPES = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison",
    "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark",
    "steel", "fairy",
]

VERSION_LABELS = {
    "red": "Red", "blue": "Blue", "yellow": "Yellow",
    "gold": "Gold", "silver": "Silver", "crystal": "Crystal",
    "ruby": "Ruby", "sapphire": "Sapphire", "emerald": "Emerald",
    "firered": "FireRed", "leafgreen": "LeafGreen",
    "diamond": "Diamond", "pearl": "Pearl", "platinum": "Platinum",
    "heartgold": "HeartGold", "soulsilver": "SoulSilver",
    "black": "Black", "white": "White", "black-2": "Black 2", "white-2": "White 2",
    "x": "X", "y": "Y", "omega-ruby": "Omega Ruby", "alpha-sapphire": "Alpha Sapphire",
    "sun": "Sun", "moon": "Moon", "ultra-sun": "Ultra Sun", "ultra-moon": "Ultra Moon",
    "lets-go-pikachu": "Let's Go, Pikachu!", "lets-go-eevee": "Let's Go, Eevee!",
    "sword": "Sword", "shield": "Shield",
    "the-isle-of-armor-sword": "The Isle of Armor", "the-isle-of-armor-shield": "The Isle of Armor",
    "the-crown-tundra-sword": "The Crown Tundra", "the-crown-tundra-shield": "The Crown Tundra",
    "brilliant-diamond": "Brilliant Diamond", "shining-pearl": "Shining Pearl",
    "legends-arceus": "Legends: Arceus",
    "scarlet": "Scarlet", "violet": "Violet",
    "the-teal-mask-scarlet": "The Teal Mask", "the-teal-mask-violet": "The Teal Mask",
    "the-indigo-disk-scarlet": "The Indigo Disk", "the-indigo-disk-violet": "The Indigo Disk",
    "legends-za": "Legends: Z-A", "mega-dimension": "Mega Dimension",
    "champions": "Pokémon Champions",
    "colosseum": "Colosseum", "xd": "XD: Gale of Darkness",
    "red-japan": "Red (JP)", "green-japan": "Green (JP)", "blue-japan": "Blue (JP)",
}

# Which flavor text version belongs to which canonical game (for "as told in" labels)
CANONICAL_GAMES = [
    {"id": 1, "key": "red-blue", "name": "Pokémon Red / Blue", "short": "Red / Blue", "abbr": "R/B", "gen": 1, "year": 1996, "region": "Kanto", "color": "#e3350d",
     "vgs": ["red-blue", "red-green-japan", "blue-japan"]},
    {"id": 2, "key": "yellow", "name": "Pokémon Yellow", "short": "Yellow", "abbr": "Y", "gen": 1, "year": 1998, "region": "Kanto", "color": "#f5c518",
     "vgs": ["yellow"]},
    {"id": 3, "key": "gold-silver", "name": "Pokémon Gold / Silver", "short": "Gold / Silver", "abbr": "G/S", "gen": 2, "year": 1999, "region": "Johto", "color": "#d4a017",
     "vgs": ["gold-silver"]},
    {"id": 4, "key": "crystal", "name": "Pokémon Crystal", "short": "Crystal", "abbr": "C", "gen": 2, "year": 2000, "region": "Johto", "color": "#4aa3df",
     "vgs": ["crystal"]},
    {"id": 5, "key": "ruby-sapphire", "name": "Pokémon Ruby / Sapphire", "short": "Ruby / Sapphire", "abbr": "R/S", "gen": 3, "year": 2002, "region": "Hoenn", "color": "#b3132b",
     "vgs": ["ruby-sapphire"]},
    {"id": 6, "key": "emerald", "name": "Pokémon Emerald", "short": "Emerald", "abbr": "E", "gen": 3, "year": 2004, "region": "Hoenn", "color": "#1f9d6b",
     "vgs": ["emerald"]},
    {"id": 7, "key": "firered-leafgreen", "name": "Pokémon FireRed / LeafGreen", "short": "FireRed / LeafGreen", "abbr": "FR/LG", "gen": 3, "year": 2004, "region": "Kanto", "color": "#e05a1e",
     "vgs": ["firered-leafgreen"]},
    {"id": 8, "key": "diamond-pearl", "name": "Pokémon Diamond / Pearl", "short": "Diamond / Pearl", "abbr": "D/P", "gen": 4, "year": 2006, "region": "Sinnoh", "color": "#3c78c8",
     "vgs": ["diamond-pearl"]},
    {"id": 9, "key": "platinum", "name": "Pokémon Platinum", "short": "Platinum", "abbr": "Pt", "gen": 4, "year": 2008, "region": "Sinnoh", "color": "#8b7fa8",
     "vgs": ["platinum"]},
    {"id": 10, "key": "heartgold-soulsilver", "name": "Pokémon HeartGold / SoulSilver", "short": "HeartGold / SoulSilver", "abbr": "HG/SS", "gen": 4, "year": 2009, "region": "Johto", "color": "#c9962b",
     "vgs": ["heartgold-soulsilver"]},
    {"id": 11, "key": "black-white", "name": "Pokémon Black / White", "short": "Black / White", "abbr": "B/W", "gen": 5, "year": 2010, "region": "Unova", "color": "#4a4a58",
     "vgs": ["black-white"]},
    {"id": 12, "key": "black-2-white-2", "name": "Pokémon Black 2 / White 2", "short": "Black 2 / White 2", "abbr": "B2/W2", "gen": 5, "year": 2012, "region": "Unova", "color": "#3d7ea6",
     "vgs": ["black-2-white-2"]},
    {"id": 13, "key": "x-y", "name": "Pokémon X / Y", "short": "X / Y", "abbr": "X/Y", "gen": 6, "year": 2013, "region": "Kalos", "color": "#2c6fbb",
     "vgs": ["x-y"]},
    {"id": 14, "key": "omega-ruby-alpha-sapphire", "name": "Pokémon Omega Ruby / Alpha Sapphire", "short": "Omega Ruby / Alpha Sapphire", "abbr": "OR/AS", "gen": 6, "year": 2014, "region": "Hoenn", "color": "#b3132b",
     "vgs": ["omega-ruby-alpha-sapphire"]},
    {"id": 15, "key": "sun-moon", "name": "Pokémon Sun / Moon", "short": "Sun / Moon", "abbr": "S/M", "gen": 7, "year": 2016, "region": "Alola", "color": "#f08a24",
     "vgs": ["sun-moon"]},
    {"id": 16, "key": "ultra-sun-ultra-moon", "name": "Pokémon Ultra Sun / Ultra Moon", "short": "Ultra Sun / Ultra Moon", "abbr": "US/UM", "gen": 7, "year": 2017, "region": "Alola", "color": "#6b4fbe",
     "vgs": ["ultra-sun-ultra-moon"]},
    {"id": 17, "key": "lets-go", "name": "Let's Go, Pikachu! / Let's Go, Eevee!", "short": "Let's Go", "abbr": "LGPE", "gen": 7, "year": 2018, "region": "Kanto", "color": "#e6a817",
     "vgs": ["lets-go-pikachu-lets-go-eevee"]},
    {"id": 18, "key": "sword-shield", "name": "Pokémon Sword / Shield + Expansion Pass", "short": "Sword / Shield", "abbr": "Sw/Sh", "gen": 8, "year": 2019, "region": "Galar", "color": "#1c8ac9",
     "vgs": ["sword-shield", "the-isle-of-armor", "the-crown-tundra"]},
    {"id": 19, "key": "bdsp", "name": "Pokémon Brilliant Diamond / Shining Pearl", "short": "BD / SP", "abbr": "BDSP", "gen": 8, "year": 2021, "region": "Sinnoh", "color": "#d05a8a",
     "vgs": ["brilliant-diamond-shining-pearl"]},
    {"id": 20, "key": "legends-arceus", "name": "Pokémon Legends: Arceus", "short": "Legends: Arceus", "abbr": "PLA", "gen": 8, "year": 2022, "region": "Hisui", "color": "#7f6ac9",
     "vgs": ["legends-arceus"]},
    {"id": 21, "key": "scarlet-violet", "name": "Pokémon Scarlet / Violet + DLC", "short": "Scarlet / Violet", "abbr": "S/V", "gen": 9, "year": 2022, "region": "Paldea", "color": "#d2382e",
     "vgs": ["scarlet-violet", "the-teal-mask", "the-indigo-disk"]},
    {"id": 22, "key": "legends-za", "name": "Pokémon Legends: Z-A + Mega Dimension", "short": "Legends: Z-A", "abbr": "Z-A", "gen": 9, "year": 2025, "region": "Kalos / Lumiose", "color": "#27a57d",
     "vgs": ["legends-za", "mega-dimension"]},
    {"id": 23, "key": "champions", "name": "Pokémon Champions", "short": "Champions", "abbr": "Champs", "gen": 9, "year": 2026, "region": "Battle Sim", "color": "#e0b33a",
     "vgs": ["champions"]},
]

STAT_KEYS = ["hp", "attack", "defense", "special-attack", "special-defense", "speed"]
STAT_LABELS = {
    "hp": "HP", "attack": "Attack", "defense": "Defense", "special-attack": "Sp. Atk",
    "special-defense": "Sp. Def", "speed": "Speed", "special": "Special",
}

# Slug -> nicer display overrides for common awkward names
NAME_OVERRIDES = {
    "mr-mime": "Mr. Mime", "mime-jr": "Mime Jr.", "farfetchd": "Farfetch'd", "sirfetchd": "Sirfetch'd",
    "type-null": "Type: Null", "jangmo-o": "Jangmo-o", "hakamo-o": "Hakamo-o", "kommo-o": "Kommo-o",
    "ho-oh": "Ho-Oh", "porygon-z": "Porygon-Z", "nidoran-f": "Nidoran♀", "nidoran-m": "Nidoran♂",
    "flabebe": "Flabébé", "wo-chien": "Wo-Chien", "chien-pao": "Chien-Pao", "ting-lu": "Ting-Lu",
    "chi-yu": "Chi-Yu", "u-turn": "U-turn", "will-o-wisp": "Will-O-Wisp", "trick-or-treat": "Trick-or-Treat",
    "freeze-dry": "Freeze-Dry", "self-destruct": "Self-Destruct", "soft-boiled": "Soft-Boiled",
    "mud-slap": "Mud-Slap", "lock-on": "Lock-On", "double-edge": "Double-Edge",
    "power-up-punch": "Power-Up Punch", "baby-doll-eyes": "Baby-Doll Eyes", "wake-up-slap": "Wake-Up Slap",
    "king-s-shield": "King's Shield", "queenly-majesty": "Queenly Majesty",
    "10-000-000-volt-thunderbolt": "10,000,000 Volt Thunderbolt",
    "clangorous-soulblaze": "Clangorous Soulblaze", "menacing-moonraze-maelstrom": "Menacing Moonraze Maelstrom",
    "splintered-stormshards": "Splintered Stormshards", "searing-sunraze-smash": "Searing Sunraze Smash",
    "lets-snuggle-forever": "Let's Snuggle Forever", "light-that-burns-the-sky": "Light That Burns the Sky",
    "genesis-supernova": "Genesis Supernova", "sinister-arrow-raid": "Sinister Arrow Raid",
    "malicious-moonsault": "Malicious Moonsault", "oceanic-operetta": "Oceanic Operetta",
    "guardian-of-alola": "Guardian of Alola", "pulverizing-pancake": "Pulverizing Pancake",
    "extreme-evoboost": "Extreme Evoboost", "catastropika": "Catastropika", "stoked-sunsraze-smash": "Stoked Sunraze Smash",
    "soul-stealing-7-star-strike": "Soul-Stealing 7-Star Strike", "double-iron-bash": "Double Iron Bash",
    "buzzy-buzz": "Buzzy Buzz", "sizzly-slide": "Sizzly Slide", "glitzy-glow": "Glitzy Glow", "baddy-bad": "Baddy Bad",
    "sappy-seed": "Sappy Seed", "freezy-frost": "Freezy Frost", "sparkly-swirl": "Sparkly Swirl",
    "veevee-volley": "Veevee Volley", "pika-papow": "Pika Papow", "zippy-zap": "Zippy Zap",
    "splishy-splash": "Splishy Splash", "floaty-fall": "Floaty Fall", "pika-pika": "Pika Pika",
    "floating-fall": "Floaty Fall",
    "as-one-glastrier": "As One (Glastrier)", "as-one-spectrier": "As One (Spectrier)",
    "schooling": "Schooling", "power-construct": "Power Construct", "battle-bond": "Battle Bond",
    "comatose": "Comatose", "disguise": "Disguise", "ice-face": "Ice Face", "gulp-missile": "Gulp Missile",
    "no-guard": "No Guard", "own-tempo": "Own Tempo", "zero-to-hero": "Zero to Hero",
    "commander": "Commander", "orichalcum-pulse": "Orichalcum Pulse", "hadron-engine": "Hadron Engine",
    "sword-of-ruin": "Sword of Ruin", "tablets-of-ruin": "Tablets of Ruin", "vessel-of-ruin": "Vessel of Ruin",
    "beads-of-ruin": "Beads of Ruin", "supreme-overlord": "Supreme Overlord", "tidy-up": "Tidy Up",
    "electro-drift": "Electro Drift", "collision-course": "Collision Course", "population-bomb": "Population Bomb",
    "ruination": "Ruination", "salt-cure": "Salt Cure", "shed-tail": "Shed Tail", "silk-trap": "Silk Trap",
    "revival-blessing": "Revival Blessing", "last-respects": "Last Respects", "rage-fist": "Rage Fist",
    "make-it-rain": "Make It Rain", "flower-trick": "Flower Trick", "aqua-step": "Aqua Step",
    "torch-song": "Torch Song", "armor-cannon": "Armor Cannon", "bitter-blade": "Bitter Blade",
    "glaive-rush": "Glaive Rush", "gigaton-hammer": "Gigaton Hammer", "kowtow-cleave": "Kowtow Cleave",
    "lumina-crash": "Lumina Crash", "triple-dive": "Triple Dive", "doodle": "Doodle",
    "fickle-beam": "Fickle Beam", "electro-shot": "Electro Shot", "psychic-noise": "Psychic Noise",
    "upper-hand": "Upper Hand", "malignant-chain": "Malignant Chain", "burning-bulwark": "Burning Bulwark",
    "thunderclap": "Thunderclap", "mighty-cleave": "Mighty Cleave", "tachyon-cutter": "Tachyon Cutter",
    "hard-press": "Hard Press", "dragon-cheer": "Dragon Cheer", "alluring-voice": "Alluring Voice",
    "temper-flare": "Temper Flare", "supercell-slam": "Supercell Slam", "mortal-spin": "Mortal Spin",
    "matcha-gotcha": "Matcha Gotcha", "syrup-bomb": "Syrup Bomb", "ivy-cudgel": "Ivy Cudgel",
    "electro-web": "Electro Web", "mystical-fire": "Mystical Fire", "parabolic-charge": "Parabolic Charge",
    "multi-attack": "Multi-Attack", "land-s-wrath": "Land's Wrath", "light-of-ruin": "Light of Ruin",
    "nature-s-madness": "Nature's Madness", "clangorous-soul": "Clangorous Soul", "decorate": "Decorate",
    "spirit-break": "Spirit Break", "strange-steam": "Strange Steam", "dragon-energy": "Dragon Energy",
    "fiery-wrath": "Fiery Wrath", "freezing-glare": "Freezing Glare", "thunderous-kick": "Thunderous Kick",
    "astral-barrage": "Astral Barrage", "wicked-blow": "Wicked Blow", "surging-strikes": "Surging Strikes",
    "stone-axe": "Stone Axe", "headlong-rush": "Headlong Rush", "wave-crash": "Wave Crash",
    "chloroblast": "Chloroblast", "esper-wing": "Esper Wing", "dire-claw": "Dire Claw",
    "psyshield-bash": "Psyshield Bash", "mountain-gale": "Mountain Gale", "victory-dance": "Victory Dance",
    "infernal-parade": "Infernal Parade", "ceaseless-edge": "Ceaseless Edge", "bleakwind-storm": "Bleakwind Storm",
    "sandsear-storm": "Sandsear Storm", "wildbolt-storm": "Wildbolt Storm", "springtide-storm": "Springtide Storm",
    "shelter": "Shelter", "take-heart": "Take Heart", "lunar-blessing": "Lunar Blessing",
    "barb-barrage": "Barb Barrage", "bitter-malice": "Bitter Malice", "triple-axel": "Triple Axel",
    "expanding-force": "Expanding Force", "steel-beam": "Steel Beam", "meteor-beam": "Meteor Beam",
    "scorching-sands": "Scorching Sands", "flip-turn": "Flip Turn", "rising-voltage": "Rising Voltage",
    "grassy-glide": "Grassy Glide", "coaching": "Coaching", "dual-wingbeat": "Dual Wingbeat",
    "skitter-smack": "Skitter Smack", "lash-out": "Lash Out", "poltergeist": "Poltergeist",
    "corrosive-gas": "Corrosive Gas", "burning-jealousy": "Burning Jealousy", "misty-explosion": "Misty Explosion",
    "tera-blast": "Tera Blast", "ice-spinner": "Ice Spinner", "trailblaze": "Trailblaze",
    "pounce": "Pounce", "chilling-water": "Chilling Water", "twin-beam": "Twin Beam",
    "spicy-extract": "Spicy Extract", "aqua-cutter": "Aqua Cutter", "population-bomb": "Population Bomb",
    "double-shock": "Double Shock", "collision-course": "Collision Course",
}


def pretty_slug(slug: str) -> str:
    if slug in NAME_OVERRIDES:
        return NAME_OVERRIDES[slug]
    # capitalize each hyphen part, keep parentheses tidy
    parts = slug.split("-")
    out = []
    for p in parts:
        if not p:
            continue
        if p in ("of", "the", "to", "and", "in", "on", "a", "an"):
            out.append(p)
        else:
            out.append(p[:1].upper() + p[1:])
    res = " ".join(out)
    res = res[:1].upper() + res[1:]
    return res


def clean_text(t: str) -> str:
    if not t:
        return ""
    t = t.replace("\u0000", "")
    t = t.replace("\u00ad", "").replace("\u200b", "").replace("\ufeff", "")
    t = t.replace("\x0c", " ").replace("\r", " ").replace("\n", " ")
    t = re.sub(r"POKéMON", "Pokémon", t)
    t = re.sub(r"POKé", "Poké", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def load(name):
    return json.loads((CACHE / f"{name}.json").read_text(encoding="utf-8"))


def gen_num(url_or_name: str) -> int:
    s = url_or_name.rstrip("/")
    if s.startswith("http"):
        s = s.split("/")[-2] if s.split("/")[-1].isdigit() else s.split("/")[-1]
    m = re.search(r"(\d+)$", s)
    if "generation-" in s:
        roman = s.split("generation-")[-1]
        return {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9}.get(roman, 0)
    if m and "generation" in url_or_name:
        return int(m.group(1))
    return int(m.group(1)) if m else 0


def id_from_url(url: str) -> int:
    return int(url.rstrip("/").split("/")[-1])


def main():
    t0 = time.time()
    index = load("index")
    art_ok = set(load("art-ok"))
    cry_ok = load("cry-ok")
    cry_latest = set(cry_ok["latest"])
    cry_legacy = set(cry_ok["legacy"])
    EXCLUDE = {10264, 10266, 10268, 10270}  # Koraidon/Miraidon ride modes: no sprites or official names

    # --- games / version groups ---
    vg_to_game = {}
    for g in CANONICAL_GAMES:
        for vg in g["vgs"]:
            vg_to_game[vg] = g["id"]
    vg_docs = {}
    for vg in {vg for g in CANONICAL_GAMES for vg in g["vgs"]}:
        vg_docs[vg] = load(f"vg-{vg}")
    version_to_order = {}
    order = 0
    for g in CANONICAL_GAMES:
        for vg in g["vgs"]:
            d = vg_docs.get(vg)
            if not d:
                print("WARN missing vg", vg)
                continue
            for v in d["versions"]:
                if v["name"] not in version_to_order:
                    version_to_order[v["name"]] = order
                    order += 1

    # --- pokedexes ---
    pokedex_list = load("list-pokedex")
    dex_meta = {}
    species_vgs = {}
    species_dex = {}
    for item in pokedex_list["results"]:
        d = load(f"pokedex-{item['name']}")
        if not d:
            continue
        en = next((n["name"] for n in d.get("names", []) if n["language"]["name"] == "en"), pretty_slug(d["name"]))
        vgs = [v["name"] for v in d.get("version_groups", [])]
        if d["name"] != "national" and not vgs:
            continue
        dex_meta[d["name"]] = {"name": en, "region": (d.get("region") or {}).get("name"), "vgs": vgs, "count": len(d["pokemon_entries"])}
        if d["name"] == "national":
            continue
        for e in d["pokemon_entries"]:
            sid = id_from_url(e["pokemon_species"]["url"])
            species_dex.setdefault(sid, {})[d["name"]] = e["entry_number"]
            for vg in vgs:
                species_vgs.setdefault(sid, set()).add(vg)

    # Remove noisy split sub-dexes from per-species dexNumbers? Keep all but note in meta.
    # --- type chart ---
    type_chart = {}
    type_meta = {}
    for t in TYPES:
        d = load(f"type-{t}")
        if not d:
            print("WARN missing type", t)
            continue
        rel = d["damage_relations"]
        type_chart[t] = {x: 1 for x in TYPES}
        for x in rel["double_damage_to"]:
            if x["name"] in type_chart[t]:
                type_chart[t][x["name"]] = 2
        for x in rel["half_damage_to"]:
            if x["name"] in type_chart[t]:
                type_chart[t][x["name"]] = 0.5
        for x in rel["no_damage_to"]:
            if x["name"] in type_chart[t]:
                type_chart[t][x["name"]] = 0
        type_meta[t] = {"name": pretty_slug(t), "gen": gen_num(d["generation"]["name"])}

    # --- moves / abilities ---
    move_names = {}
    move_docs = load("list-move")["results"]
    for m in move_docs:
        mid = id_from_url(m["url"])
        move_names[mid] = pretty_slug(m["name"])
    abilities_detail = {}
    for a in load("list-ability")["results"]:
        slug = a["name"]
        ad = load(f"ability-{slug}")
        if not ad:
            continue
        en_name = next((n["name"] for n in ad.get("names", []) if n["language"]["name"] == "en"), pretty_slug(slug))
        eff = next((e.get("short_effect", "") for e in ad.get("effect_entries", []) if e["language"]["name"] == "en"), "")
        if not eff:
            eff = next((f.get("text", "") for f in ad.get("flavor_text_entries", []) if f["language"]["name"] == "en"), "")
        abilities_detail[slug] = {"name": en_name, "desc": clean_text(eff), "gen": gen_num(ad["generation"]["name"])}
    # override ability display names in ability details with our slug pretty names where override exists
    for slug, ov in NAME_OVERRIDES.items():
        pass

    # --- species & pokemon raw ---
    species_raw = {}
    for pos, sp in enumerate(index["species"], 1):
        d = load(f"species-{pos}")
        if d:
            species_raw[d["id"]] = d
    pokemon_raw = {}
    for pos, p in enumerate(index["pokemon"], 1):
        d = load(f"pokemon-{pos}")
        if d:
            pokemon_raw[d["id"]] = d

    species_names = {}
    species_display = {}
    for sid, d in species_raw.items():
        names = {n["language"]["name"]: n["name"] for n in d.get("names", [])}
        species_names[sid] = names
        species_display[sid] = names.get("en") or pretty_slug(d["name"])

    # form display names
    form_display = {}
    missing_form_names = []
    for pid, p in pokemon_raw.items():
        if pid in EXCLUDE:
            continue
        if p["is_default"]:
            continue
        fd = load(f"form-{p['name']}")
        nm = ""
        if fd:
            nm = next((n["name"] for n in fd.get("names", []) if n["language"]["name"] == "en"), "")
            if not nm:
                nm = next((n["name"] for n in fd.get("form_names", []) if n["language"]["name"] == "en"), "")
        if not nm:
            missing_form_names.append(p["name"])
            base = species_display.get(id_from_url(p["species"]["url"]), pretty_slug(p["species"]["name"]))
            nm = f"{pretty_slug(p['name'])}"
        form_display[pid] = nm
    if missing_form_names:
        print("missing form names:", len(missing_form_names), missing_form_names[:20])

    # default pokemon per species
    default_pid = {}
    for pid, p in pokemon_raw.items():
        if pid in EXCLUDE:
            continue
        if p["is_default"]:
            default_pid[id_from_url(p["species"]["url"])] = pid

    def parse_stats(p):
        d = {s["stat"]["name"]: s["base_stat"] for s in p["stats"]}
        arr = [d.get(k, 0) for k in STAT_KEYS]
        return arr

    def parse_types(p):
        return [t["type"]["name"] for t in sorted(p["types"], key=lambda x: x["slot"])]

    def parse_abs(p):
        out = []
        for a in sorted(p["abilities"], key=lambda x: x["slot"]):
            if a["ability"] is None:
                continue
            slug = a["ability"]["name"]
            out.append([abilities_detail.get(slug, {}).get("name", pretty_slug(slug)), 1 if a["is_hidden"] else 0, slug])
        return out

    def parse_moves(p):
        buckets = {"l": set(), "m": set(), "e": set(), "t": set(), "o": set()}
        for mv in p.get("moves", []):
            mid = id_from_url(mv["move"]["url"])
            for det in mv["version_group_details"]:
                method = det["move_learn_method"]["name"]
                if method == "level-up":
                    buckets["l"].add(mid)
                elif method == "machine":
                    buckets["m"].add(mid)
                elif method == "egg":
                    buckets["e"].add(mid)
                elif method == "tutor":
                    buckets["t"].add(mid)
                else:
                    buckets["o"].add(mid)
        return [sorted(buckets[k]) for k in ("l", "m", "e", "t", "o")]

    # moves per species (from default pokemon)
    species_moves = {}
    for sid, pid in default_pid.items():
        if sid <= 1025 and pid in pokemon_raw:
            species_moves[str(sid)] = parse_moves(pokemon_raw[pid])

    # canonical games for species
    species_games = {}
    for sid, vgs in species_vgs.items():
        gids = sorted({vg_to_game[v] for v in vgs if v in vg_to_game})
        species_games[sid] = gids

    # --- species derived data ---
    species_core = {}
    for sid, d in species_raw.items():
        sp_gen = gen_num(d["generation"]["name"])
        # flavors
        flavors = []
        seen_versions = set()
        entries = [f for f in d.get("flavor_text_entries", []) if f["language"]["name"] == "en"]
        entries.sort(key=lambda f: version_to_order.get(f["version"]["name"], 999))
        seen_texts = set()
        for f in entries:
            v = f["version"]["name"]
            label = VERSION_LABELS.get(v, pretty_slug(v))
            txt = clean_text(f["flavor_text"])
            if not txt:
                continue
            # keep one per version label+text; collapse identical texts from same label only
            key = (label, txt)
            if key in seen_texts:
                continue
            seen_texts.add(key)
            flavors.append([label, txt])
        names_arr = []
        for lang in ["en", "ja", "ja-roma", "fr", "de", "es", "it", "ko", "zh-hans", "zh-hant"]:
            if lang in species_names[sid]:
                names_arr.append([lang, species_names[sid][lang]])
        genus = next((g["genus"] for g in d.get("genera", []) if g["language"]["name"] == "en"), "")
        evo_chain_id = id_from_url(d["evolution_chain"]["url"]) if d.get("evolution_chain") else None
        varieties = [id_from_url(v["pokemon"]["url"]) for v in d.get("varieties", []) if id_from_url(v["pokemon"]["url"]) not in EXCLUDE]
        species_core[sid] = {
            "flavor": flavors,
            "names": names_arr,
            "dexNumbers": species_dex.get(sid, {}),
            "genus": genus,
            "formsSwitchable": bool(d.get("forms_switchable")),
            "genderDifferences": bool(d.get("has_gender_differences")),
            "varieties": varieties,
            "evoChain": evo_chain_id,
            "babies": bool(d.get("is_baby")),
        }

    # --- pokemon core ---
    pokemon_core = []
    species_forms = {}
    for pid, p in pokemon_raw.items():
        if pid in EXCLUDE:
            continue
        sid = id_from_url(p["species"]["url"])
        if sid not in species_core:
            continue
        sp = species_core[sid]
        is_default = bool(p["is_default"])
        display = species_display[sid] if is_default else form_display.get(pid, pretty_slug(p["name"]))
        stats = parse_stats(p)
        types = parse_types(p)
        abilities = parse_abs(p)
        form_kind = 0
        if not is_default:
            dp = pokemon_raw.get(default_pid.get(sid, -1))
            differs = False
            if dp:
                differs = (parse_stats(dp) != stats) or (parse_types(dp) != types) or (parse_abs(dp) != abilities)
            name_l = p["name"].lower()
            battle_words = ("mega", "gmax", "primal", "eternamax", "origin", "therian", "black", "white", "resolute",
                            "pirouette", "blade", "zen", "crowned", "hero", "ash", "school", "meteor", "dusk", "dawn",
                            "ultra", "complete", "rapid", "single", "wellspring", "hearthflame", "cornerstone", "terastal",
                            "stellar", "alola", "galar", "hisui", "paldea", "female", "male", "bloodmoon", "indeedee",
                            "oinkologne", "basculegion", "tauros", "darmanitan", "tornadus", "thundurus", "landorus",
                            "keldeo", "meloetta", "hoopa", "oricorio", "lycanroc", "wishiwashi", "minior", "mimikyu",
                            "necrozma", "toxtricity", "eiscue", "indeedee", "zacian", "zamazenta", "urshifu", "calyrex",
                            "enamorus", "squawkabilly", "maushold", "dudunsparce", "gimmighoul", "tatsugiri", "ogerpon",
                            "terapagos", "pecharunt", "greninja", "zygarde", "diancie", "zygarde", "floette")
            form_kind = 1 if (differs or any(w in name_l for w in battle_words)) else 2
        entry = {
            "id": pid, "name": p["name"], "display": display, "speciesId": sid, "isDefault": is_default,
            "formKind": form_kind, "gen": gen_num(species_raw[sid]["generation"]["name"]),
            "types": types, "stats": stats, "bst": sum(stats),
            "height": p.get("height", 0), "weight": p.get("weight", 0),
            "abilities": abilities, "baseExp": p.get("base_experience") or 0,
            "color": (species_raw[sid].get("color") or {}).get("name", "unknown"),
            "shape": (species_raw[sid].get("shape") or {}).get("name", "unknown"),
            "eggGroups": [e["name"] for e in species_raw[sid].get("egg_groups", [])],
            "habitat": (species_raw[sid].get("habitat") or {}).get("name") or "unknown",
            "growthRate": (species_raw[sid].get("growth_rate") or {}).get("name", "medium"),
            "captureRate": species_raw[sid].get("capture_rate") or 0,
            "baseHappiness": species_raw[sid].get("base_happiness") or 0,
            "hatchCounter": species_raw[sid].get("hatch_counter") or 0,
            "genderRate": species_raw[sid].get("gender_rate", -1),
            "genus": species_core[sid]["genus"],
            "isBaby": bool(species_raw[sid].get("is_baby")),
            "isLegendary": bool(species_raw[sid].get("is_legendary")),
            "isMythical": bool(species_raw[sid].get("is_mythical")),
            "evolvesFrom": id_from_url(species_raw[sid]["evolves_from_species"]["url"]) if species_raw[sid].get("evolves_from_species") else None,
            "evoChain": species_core[sid]["evoChain"],
            "games": species_games.get(sid, []),
            "art": 1 if pid in art_ok else 0,
            "cry": 1 if pid in cry_latest else 0,
            "cryLegacy": 1 if pid in cry_legacy else 0,
            "order": p.get("order", 0),
        }
        pokemon_core.append(entry)
        species_forms.setdefault(sid, []).append(pid)
    pokemon_core.sort(key=lambda x: (x["id"] >= 10000, x["id"] if x["id"] < 10000 else x["order"], x["id"]))
    # simpler stable order: by id, but put alternate forms immediately after their default? We'll sort by (speciesId, not default, id)
    pokemon_core.sort(key=lambda x: (x["speciesId"], 0 if x["isDefault"] else 1, x["id"]))
    form_kind_counts = {0: 0, 1: 0, 2: 0}
    for p in pokemon_core:
        form_kind_counts[p["formKind"]] += 1

    # --- past data per pokemon id ---
    past_all = {}
    for pid, p in pokemon_raw.items():
        if pid in EXCLUDE:
            continue
        past = {}
        pts = []
        for x in p.get("past_types") or []:
            g = gen_num(x["generation"]["name"])
            ty = [t["type"]["name"] for t in sorted(x["types"], key=lambda y: y["slot"])]
            pts.append([g, ty])
        if pts:
            past["types"] = sorted(pts, key=lambda y: y[0])
        pst = []
        for x in p.get("past_stats") or []:
            g = gen_num(x["generation"]["name"])
            sm = {}
            for s in x["stats"]:
                nm = s["stat"]["name"]
                sm[STAT_LABELS.get(nm, pretty_slug(nm))] = s["base_stat"]
            if sm:
                pst.append([g, sm])
        if pst:
            past["stats"] = sorted(pst, key=lambda y: y[0])
        pab = []
        for x in p.get("past_abilities") or []:
            g = gen_num(x["generation"]["name"])
            al = []
            for a in sorted(x.get("abilities", []), key=lambda y: y["slot"]):
                if a.get("ability") is None:
                    continue
                slug = a["ability"]["name"]
                al.append([abilities_detail.get(slug, {}).get("name", pretty_slug(slug)), 1 if a.get("is_hidden") else 0, slug])
            if al:
                pab.append([g, al])
        if pab:
            past["abilities"] = sorted(pab, key=lambda y: y[0])
        if past:
            past_all[str(pid)] = past

    # --- evolution chains ---
    def via_from(det):
        v = {}
        v["trigger"] = det.get("trigger", {}).get("name", "level-up")
        for k in ("min_level", "min_happiness", "min_beauty", "min_affection", "time_of_day", "gender", "relative_physical_stats"):
            if det.get(k) not in (None, False, "", 0) or (k == "relative_physical_stats" and det.get(k) == 0):
                val = det[k]
                if k == "gender":
                    val = {1: "female", 2: "male"}.get(val, val)
                v[k] = val if k != "relative_physical_stats" else {1: "Attack > Defense", -1: "Attack < Defense", 0: "Attack = Defense"}.get(val, val)
        for k in ("item", "held_item", "known_move", "known_move_type", "location", "trade_species"):
            if det.get(k):
                v[k] = pretty_slug(det[k]["name"])
        if det.get("needs_overworld_rain"):
            v["rain"] = 1
        if det.get("turn_upside_down"):
            v["upsideDown"] = 1
        return v

    def walk_chain(node):
        sid = id_from_url(node["species"]["url"])
        out = {"s": sid, "e": []}
        for ch in node.get("evolves_to", []):
            child = walk_chain(ch)
            child["v"] = via_from(ch.get("evolution_details", [{}])[0]) if ch.get("evolution_details") else {"trigger": "level-up"}
            out["e"].append(child)
        return out

    evo_chains = {}
    chain_urls = {}
    for sid, d in species_raw.items():
        if d.get("evolution_chain"):
            chain_urls[sid] = id_from_url(d["evolution_chain"]["url"])
    for cid in sorted(set(chain_urls.values())):
        cd = load(f"chain-{cid}")
        if cd:
            evo_chains[str(cid)] = walk_chain(cd["chain"])

    # --- compact details ---
    details = {
        "species": {str(k): v for k, v in species_core.items()},
        "evolutionChains": evo_chains,
        "past": past_all,
        "abilities": abilities_detail,
        "moves": {},
        "pokedexes": dex_meta,
    }
    # full move info
    for m in move_docs:
        mid = id_from_url(m["url"])
        md = load(f"move-{m['name']}")
        if not md:
            continue
        eff = ""
        for e in md.get("effect_entries", []):
            if e["language"]["name"] == "en":
                eff = clean_text(e.get("short_effect") or "")
                break
        flavor = ""
        for f in md.get("flavor_text_entries", []):
            if f["language"]["name"] == "en" and f.get("language", {}).get("name") == "en":
                flavor = clean_text(f.get("flavor_text") or f.get("text") or "")
                break
        details["moves"][str(mid)] = {
            "name": move_names.get(mid, md["name"]),
            "type": md.get("type", {}).get("name"),
            "class": md.get("damage_class", {}).get("name"),
            "power": md.get("power"),
            "accuracy": md.get("accuracy"),
            "pp": md.get("pp"),
            "priority": md.get("priority", 0),
            "gen": gen_num(md.get("generation", {}).get("name", "generation-i")),
            "desc": eff or flavor,
        }

    # --- core output ---
    starter_ids = [1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 500,
                   650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912, 25, 133]
    pseudo_ids = [149, 248, 373, 376, 445, 635, 706, 784, 887, 998, 1018]
    core = {
        "meta": {
            "generated": time.strftime("%Y-%m-%d"),
            "source": "PokeAPI (pokeapi.co) — fan-made, non-commercial project. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc.",
            "pokemonCount": len(pokemon_core),
            "speciesCount": len(species_core),
            "formKindCounts": {str(k): v for k, v in form_kind_counts.items()},
            "starters": starter_ids,
            "pseudoLegendaries": pseudo_ids,
            "statKeys": STAT_KEYS,
        },
        "games": [{k: v for k, v in g.items() if k != "vgs"} for g in CANONICAL_GAMES],
        "types": TYPES,
        "typeChart": type_chart,
        "typeMeta": type_meta,
        "moveNames": {str(k): v for k, v in sorted(move_names.items())},
        "pokemon": pokemon_core,
        "speciesMoves": species_moves,
        "formsBySpecies": {str(k): v for k, v in species_forms.items()},
    }
    core_path = OUT / "core.json"
    details_path = OUT / "details.json"
    core_path.write_text(json.dumps(core, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    details_path.write_text(json.dumps(details, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("core.json", round(core_path.stat().st_size / 1024 / 1024, 2), "MB")
    print("details.json", round(details_path.stat().st_size / 1024 / 1024, 2), "MB")
    print("pokemon", len(pokemon_core), "formKinds", form_kind_counts, "species", len(species_core), "chains", len(evo_chains))
    # diagnostics
    print("no games:", sum(1 for p in pokemon_core if p["isDefault"] and not p["games"]))
    print("games counts:", {g["abbr"]: sum(1 for p in pokemon_core if p["isDefault"] and g["id"] in p["games"]) for g in CANONICAL_GAMES})
    print("flavor entries total:", sum(len(v["flavor"]) for v in species_core.values()))
    print("moves missing detail:", sum(1 for mid in move_names if str(mid) not in details["moves"]))
    print("species without flavor:", [sid for sid, v in species_core.items() if not v["flavor"]][:20])
    print("done", round(time.time() - t0, 1), "s")


if __name__ == "__main__":
    main()
