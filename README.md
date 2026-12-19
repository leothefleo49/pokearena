# PokéArena

**Every Pokémon. Every clue. One arena.**

An encyclopedia-grade Pokémon Pokédex wrapped around a full game night: Who's That Pokémon? (Original artwork, pure-black or type-colored silhouettes, and mixed rounds), the **Secret Pokémon: Wheel of Clues** game from the PM7 video, auto-generated Trivia Blitz, Dexle (Pokémon Wordle), Stat Showdown, Type Trainer, Poké Sprint, a full Study Lab, and real-time **online rooms** with game-library matching and Smart Split groups.

Built as a static Vite + React + TypeScript app, so it deploys to Vercel with **zero backend, zero environment variables and one click**.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fleothefleo49%2Fpokearena&project-name=pokearena&repository-name=pokearena)

> Fan-made, non-commercial project. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc. Data and sprites via [PokéAPI](https://pokeapi.co).

![PokéArena home](docs/screenshots/home.png)

## What's inside

### The encyclopedia
- **1,025 species and 1,347 forms** — every base species plus 322 alternate forms (regional variants, Mega Evolutions, Gigantamax, Primal, Therian, cosmetic forms and the new Legends: Z-A / Mega Dimension forms).
- **Stats & details on every entry:** base stats and BST, level-50 competitive ranges, abilities (standard + hidden with descriptions), height, weight, gender ratio, capture rate, base happiness, hatch cycles, base EXP, growth rate, egg groups, habitat, color, body shape, genus, localized names, National and regional Pokédex numbers.
- **16,802 English Pokédex entries** — version-by-version flavor text with a game switcher and a full archive.
- **Historical changes:** past types (e.g. Clefairy was Normal before Gen VI), past base stats (including Gen I's unified Special stat and Zacian's pre-nerf Attack) and past abilities.
- **Moves:** full learnsets grouped into level-up, TM/HM/TR, egg, tutor and other — 900+ moves with type, damage class, power, accuracy, PP and description.
- **Games & availability:** 23 canonical games from Red/Blue (1996) through Legends: Z-A + Mega Dimension and Pokémon Champions, derived from every regional Pokédex including DLC.
- **Evolution families** with full branching conditions (items, friendship, time of day, moves, locations, trades), **transparent artwork** in official / HOME 3D / pixel styles with shiny variants, plus latest and legacy **cries**.
- Shareable URL filters (generation, type, game, forms, special groups), sorting, favorites, Ctrl/⌘+K command search across all 1,347 forms, and `#/dex/:id` deep links.

![Pokédex](docs/screenshots/pokedex.png)

### Games & trivia

| Game | What it is | Solo / local | Online |
| --- | --- | --- | --- |
| **Who's That Pokémon?** | Clean transparent Pokémon cut-outs — no baked-in backgrounds ever. One image-mode control: **Original** (normal full-color artwork), **Silhouette** (pure black **or** Type colors — primary type color, with both type colors blended for dual types), or **Mixed rounds** (random Original / Silhouette each round). Quick presets (Classic, Silhouette, Party pass & play, Relaxed) plus a Customize rules panel for six hint types, optional timer, 5–20 rounds and pool filters. Typeahead suggestions only fill the box — answers always wait for **Enter** or **Catch it**. Online, everyone answers at once and **all guesses + the answer reveal together** once everyone is done. | Solo + local pass & play | Yes |
| **Who's That? Silhouette** | The same game opening directly in Silhouette mode (pure black or type colors — change it any time in setup). | Solo + local pass & play | Yes (mixed/silhouette option) |
| **Secret Pokémon: Wheel of Clues** | Inspired by the video: one secret Pokémon, a wheel of 27 clue categories, each spin adds a clue. Color, egg group, type count, primary type, stats, weight, height, generation, shape, level-up & TM moves, a 5-word Pokédex excerpt, random letter, cry and more. Catch the secret before your rivals; **round winners ban one clue category from the wheel**. **Memory mode** is ON by default (only the newest clue stays on screen); turn it OFF — in setup, in-game, or live as online host — to show **ALL previous clues** in a clear numbered “All previous clues” history with no cap. Every mode — local solo, local party, and online Wheel (including **online solo**) — supports it. Online, **each round shows one new clue and every player gets one hidden guess** — nobody can re-guess the same clue, and nobody sees anyone else’s guess until every player has locked in (or the guess timer runs out), then all guesses reveal together. If nobody is right the secret stays hidden and the host clicks **Next clue** for another clue about the same Pokémon; a correct guess scores +1 and the host clicks **Next round** for a fresh secret. | Solo clue hunt + local party (2–32) | Yes (solo or with friends) |
| **Trivia Blitz** | Multiple-choice questions generated live from the data: Types, Type Matchups, Stats, Evolution, Pokédex Lore, Games & History, Moves & Abilities, Cries and Silhouettes. 3 difficulty tiers, optional timer, 5–20 questions, full pool filters. | Solo + pass & play | Yes |
| **Dexle** | Pokémon Wordle. A shared **Daily** puzzle (5–10 letters, changing daily, with a copyable G/Y/- result grid) plus **Free Play** at 4–12 letters, six guesses, gradual hints, optional timer, full keyboard. Handles Nidoran♀/♂ and Porygon2 properly. | Yes | — |
| **Higher or Lower: Stat Showdown** | Two Pokémon, one hidden stat. 10 stats (HP, Attack, Defense, Sp. Atk, Sp. Def, Speed, Height, Weight, Base EXP, BST) or Random Mix. | Solo + pass & play | — |
| **Type Trainer** | Drill attack multipliers and weaknesses under **Gen I**, **Gen II–V** or modern rules — including Gen I's Ghost-vs-Psychic bug, mutual Bug/Poison weakness and neutral Ice→Fire. | Solo + pass & play | — |
| **Poké Sprint** | 30–120 second typing sprint. Name as many unique Pokémon in scope as you can, with optional typeahead (suggestions fill the box; press Enter or Catch to submit). Quick styles: Quick 60, Blitz 30, Party relay, Marathon 120. | Solo + party relay | — |

**Presets first, full customization underneath.** Who's That Pokémon?, Wheel of Clues, Trivia Blitz, Poké Sprint and every online game open with a few clear prebuilt play styles that apply complete, visible rule sets at once. A **Customize rules / Custom rules** panel unlocks every knob: pool filters (generations, types, games, base/battle/every form, special groups), timers, hint categories, clue categories, round counts and more. The right-hand **Rules right now** card always states exactly what will happen in plain language, and game configs are saved between visits. Local pass-&-play supports **up to 32 players** in every party game (Wheel, Who's That?, Trivia, Sprint, Stat Showdown, Type Trainer).

**Typing is explicit, never automatic.** Typeahead suggestions only fill the input box — nothing submits while you type. Clicking or highlighting a suggestion fills it in; press **Enter** or click the game's answer button (Catch it / Lock in guess) to submit. Exact names no longer auto-submit after a pause, and highlighting matches no longer splits names into gapped fragments.

![Wheel of Clues](docs/screenshots/wheel-of-clues.png)

### Online rooms
Create a private 6-character room, share the code or invite link, and everyone ticks the games they own from the 23-game library.

- **Clear joining flow:** pick a trainer name/avatar, then either **Create a room & get code** or enter the full 6-character code and click **Join room**. Invite links pre-fill the code, show a live `x/6` counter and keep the Join button disabled until all six characters are in. While waiting alone, the lobby shows a prominent invite callout with a copy-link button.
- **Quick presets or Custom rules:** every online game has ready-made play styles (Wheel: Classic / Timed clues / Marathon; Who’s That?: Classic / Original only / Silhouette blitz / Chill; Trivia: Casual / Challenger / Master / Relaxed). Custom rules exposes scope mode, form pool, generations, timers, clue categories, difficulty and more. A sticky **Start game** dock keeps blockers (“waiting for another player”, “enable a category”) and the start button visible, and every player sees the same live **Game plan** panel with a plain-language “What happens in the game” list.
- **Image mode is always editable — including in Quick presets.** Who’s That players and hosts can change Original / Silhouette / Mixed rounds and Pure black / Type colors right in the lobby without opening Custom rules; the rules summary updates live.
- **Compatibility check** instantly shows the games *everyone* has in common.
- **No common games?** The room recommends **Gameless mode** — play with all Pokémon, no ownership needed.
- **4+ players?** The host can turn on **Smart Split**: players are partitioned into balanced groups that each share games. Every group then plays its **own simultaneous live session** (Wheel of Clues, Who's That Pokémon? or Trivia Blitz) scoped to its shared games.
- **Host controls** (live-updating for everyone): game selection, quick presets vs Custom rules, scope mode (Common games / Gameless / Host-picked games), Smart Split, form pool, generation filter, timers, clue categories, difficulty and spelling suggestions.
- **Wheel of Clues online — solo or with friends:** a host alone can press **Start Wheel of Clues solo** immediately (Who’s That? and Trivia still wait for a second player); friends who join mid-game wait safely for the next lobby. **Each round shows one clue and gives every player exactly one hidden guess for that clue** — no re-guessing the same clue. **Nobody sees anyone else’s guess until every player has locked in** (or the guess timer runs out / host forces reveal), then all guesses for that clue reveal together. If nobody is right, nobody is eliminated and the secret stays hidden: the host clicks **Next clue** to add another clue for the same Pokémon (categories recycle if needed, so clues never run out). A correct guess scores +1 and reveals the secret (both players score if both are right); the host clicks **Next round** for a fresh secret. First to the target score wins, and nothing auto-advances.
- **Memory mode for Wheel of Clues (ON by default):** when ON, only the newest clue stays on screen during a clue, so players have to remember earlier clues. Turn it OFF in setup or in-game (local) — or as online host before or during a clue — to show **every previous clue** in a clearly numbered “All previous clues” list with no limit. The host’s live switch syncs to every player instantly, and the choice is kept for the next clue and round.
- **Guess timer per clue:** the Wheel timer is now a per-clue guess timer rather than an auto-spin timer. When it runs out, the guesses that are in reveal together and missing players count as “No guess”; the host still decides when to spin **Next clue**.
- **Nothing auto-advances or vanishes:** after a reveal, the screen stays exactly where it is until the host clicks **Next round** (Wheel / Who's That) or **Next question** (Trivia). There are no hidden next-round countdowns. The host can also reveal Who's That guesses early, and a host strip lets them advance split groups individually.
- **Simultaneous Who's That rounds:** every player gets one hidden guess per round. Nobody sees anyone else's guess (or the answer) until **everyone has locked in or the timer expires** — then all guesses and the answer reveal together. Every player who guessed correctly earns a point.
- **Custom timers in seconds or minutes:** Wheel guess timer (per clue), Who's That round timer and Trivia question timer are free-form duration fields — type any number and pick `seconds` or `minutes` (up to 60 minutes, decimals welcome). `0` turns the timer off. Default Who's That round timer is now a roomy 60 seconds, and long timers count down as `m:ss`.
- **Live lobby chat**, copy code / invite link, host-authoritative state, countdowns synced across devices, manual host **Next clue** (Wheel after a miss), **Next round** (Wheel / Who's That), **Next question** (Trivia) and **Reveal guesses now** (Who's That and Wheel).
- **Browse while you wait:** the room lives above the router, so the host and players can click other app tabs (or switch browser tabs) in the lobby without dropping the room. A live room chip stays in the top bar and the sidebar shows the room code. Lobby members are never auto-kicked for being inactive.
- **Locked once the game starts:** starting a game pulls everyone into the live session automatically, even if they were browsing another tab, and Focus Shield locks every other tab and route for the whole room until the host returns to the lobby.
- **Game key:** tap the **Game key** button beside any game picker to see every abbreviation (R/B, Sw/Sh, S/V, Z-A, Champs, …) with its full title, year, region and generation — designed for touchscreens where hover tooltips don't exist.
- Players who join mid-game wait safely and are folded into the next lobby.

Online play needs no backend: rooms use encrypted **MQTT over WebSockets** through public relays (EMQX with automatic HiveMQ fallback). The host's tab is authoritative and keeps the room alive; if it closes, clients detect it and can leave or rejoin. Swap `BROKERS` in `src/online/transport.ts` to use your own broker. Don't share personal information in room chat — room codes are random but public relays are not private servers.

![Online Who's That](docs/screenshots/online-whos-that.png)

### Focus Shield (anti-cheat)
When any game, trivia run, Dexle, or online session starts, PokéArena raises a cross-tab **Focus Shield**:

- The game takes over the entire tab in a dedicated focus shell (no sidebar, no data links, no command search).
- A short-lived lock with a 1-second heartbeat is shared through `localStorage`, the `storage` event and a `BroadcastChannel`.
- Clicking the Pokédex, Study Lab, fun facts, or opening **a new tab** (or switching to a tab that was already open on the Pokédex) shows a locked shield screen instead. It unlocks automatically when the session ends or its tab closes (≈5–6 seconds).
- Online sessions send **no answers to clients** while a round/question is live (Trivia questions are stripped of the correct index and explanation until reveal; Wheel secrets stay on the host).
- It is a fair-play speed bump, not a security boundary: clearing site data or using another browser/device can bypass it. Play nice.

### Study Lab
- **Interactive Type Chart** for Gen I, Gen II–V and Gen VI+ with attack/defence views, row/column highlighting and historical rule notes. The whole chart now **fits the screen by default** (no nested vertical scroll trap — the page scrolls normally when the mouse wheel or your finger is over the chart), with **− / + zoom up to 250%** and a one-click **Reset fit** button. Horizontal overflow uses fully custom themed scrollbars with no native arrow buttons or white corner.
- **Flashcards** with three directions (Art→Name, Name→Art, Name→Types), shuffle, "drill unmastered only", keyboard shortcuts and mastery tracking.
- **Team Builder & Coverage Analyzer**: up to six Pokémon, shared-weakness pressure map, offensive STAB coverage, stat totals, sample team, JSON export.
- **Compare**: side-by-side stats, abilities, size, game appearances, shiny artwork and swap.
- **Fun Facts**: 19 data-computed facts plus 8 superlative leaderboards.
- **Moves & Abilities Library**: searchable 900+ moves and 375 abilities.

### Interface & polish
- **Crisp icons, zero emojis:** all 18 type icons, 18 trainer avatars, 16 achievement icons and UI controls use Lucide icons. Legacy emoji avatars in saved profiles migrate to the icon set automatically.
- **True fullscreen:** the **Fullscreen** button in the top bar, mobile bar and game HUD uses the browser Fullscreen API to hide browser chrome completely (and switches to "Exit fullscreen" while active).
- **Always-visible sliders:** overflowing tab bars (Study Lab, Pokémon detail tabs, move-method tabs) get a custom slider, arrow controls and edge fades that work on touchscreens as well as narrow desktop windows. Scrollbars are restyled app-wide and the scrollbar corner is transparent/tinted so no white square appears where two sliders meet.
- **Readable silhouettes:** pure-black silhouettes sit inside a soft white radial halo so they stay clearly visible on dark backgrounds (slightly subtler for type-colored silhouettes).
- **Touch-friendly controls:** responsive layouts, fit-to-screen type chart with manual zoom and Reset fit, large tap targets, no hover-only information.

| Game abbreviations key | Overflowing tab sliders |
| --- | --- |
| ![Game abbreviations key](docs/screenshots/game-key.png) | ![Tabs with arrows, edge fades and a custom slider](docs/screenshots/tabs-slider.png) |

### Trainer profile, progress & settings
- XP, levels, 16 achievements, favorites, recent activity, trainer-card PNG download (rendered locally on canvas), JSON backup export/import, and progress reset.
- **8 themes** (Midnight Arena, Aurora, Ember League, Royal Crown, Synthwave, Deep Ocean, Daylight, Game Boy), custom primary/secondary accent colors, background effects, reduce motion, confetti, sound effects, volume, Pokémon cries, typeahead default, preferred artwork style and timer defaults. Image mode and silhouette tint live in each game setup (one control, no duplicate global toggle).
- Everything is stored locally in the browser — no accounts, no tracking, no server.

## Tech stack
- **React 18 + TypeScript + Vite 5**
- Custom CSS design system with theme variables (no UI kit)
- `lucide-react` icons, `canvas-confetti`, `mqtt` (browser WebSocket client)
- Fonts: Sora + Inter via Google Fonts (graceful fallbacks)
- Data generated from PokéAPI by Python scripts committed in `scripts/`

## Run locally

Requires Node 20+ or Bun.

```bash
bun install
bun run dev        # http://localhost:5173
bun run build      # type-check + production build -> dist/
bun run preview    # preview the production build
```

npm works too: `npm install && npm run dev`.

## Deploy to Vercel

1. Push this repository to GitHub (already at [leothefleo49/pokearena](https://github.com/leothefleo49/pokearena)).
2. Click **[Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fleothefleo49%2Fpokearena&project-name=pokearena&repository-name=pokearena)**, or in Vercel choose **Add New → Project** and import the repo.
3. Keep the auto-detected settings: Framework **Vite**, Build Command `bun run build` (or `npm run build`), Output Directory `dist`. No environment variables are required.
4. Deploy. `vercel.json` adds the SPA rewrite for deep links and cache headers for `/assets` and `/data`.

If Vercel's framework preset is set to "Other", switch it to **Vite** so the SPA rewrite behaves as expected. All routes (`/dex/25`, `/play/wheel`, `/online`, …) are served through `index.html`.

## Rebuilding the data

Generated data lives in `public/data/core.json` (≈1.3 MB) and `public/data/details.json` (≈2.8 MB). To refresh from PokéAPI:

```bash
python scripts/fetch_raw.py      # Pokémon, species, forms, version groups, Pokédexes, evolution chains, moves list
python scripts/fetch_extras.py   # Every move and ability detail
python scripts/fetch_types.py    # Type matchup chart
python scripts/check_art.py      # Official-artwork availability
python scripts/check_cries.py    # Latest/legacy cry availability
python scripts/build_data.py     # Builds public/data/core.json + details.json
```

Responses are cached in `scripts/.cache` (ignored by git). The build script compacts tuples and merges forms/tables; `public/data/*` is committed so Vercel needs no Python step.

**Data notes**
- Game availability comes from regional Pokédex membership (`pokedex.version_groups`), including DLC/expansion dexes. Transfer-only species that aren't in a regional dex are not counted as available.
- Four Koraidon/Miraidon ride modes with no official names or sprites are excluded, leaving 1,347 forms.
- Sprites and cries are streamed from the PokeAPI archives on GitHub (`PokeAPI/sprites`, `PokeAPI/cries`); the app falls back across official artwork → HOME → pixel sprite and caches mask fallbacks.
- Type chart history: Gen I has 15 types (no Dark/Steel/Fairy) with Ghost→Psychic 0×, Bug→Poison 2×, Poison→Bug 2×, Ice→Fire 1×; Gen II–V adds Dark/Steel, keeps Steel's Ghost/Dark resistances, fixes those four matchups; Gen VI+ adds Fairy and removes Steel's Ghost/Dark resistances.

## Project structure

```
pokearena/
├─ public/
│  ├─ data/core.json            # Pokémon core, movesets, games, type chart, move names
│  ├─ data/details.json         # Flavor texts, names, evolution chains, history, moves, abilities
│  ├─ favicon.svg, manifest.webmanifest
├─ scripts/                     # Reproducible PokéAPI → compact JSON pipeline
├─ src/
│  ├─ components/               # Layout, GameShell/FocusShield, PokemonImage, Typeahead, PoolSelector…
│  ├─ data/                     # Types, DataProvider, pool filtering
│  ├─ games/                    # WhosThat, WheelGame, TriviaGame, WordleGame (Dexle), HigherLower, TypeTrainer, SprintGame
│  ├─ lib/                      # Type chart eras, trivia generator, wheel clues, facts, audio/confetti, helpers
│  ├─ online/                   # MQTT transport, host-authoritative engine, lobby, live game views
│  ├─ pages/                    # Home, Dex, Detail, Games, Study, Profile, Settings
│  ├─ store/                    # Persisted settings/profile/stats/achievements + Focus Shield lock
│  └─ styles/                   # index.css (foundation/themes), pages.css, games.css
└─ vercel.json                  # Vite preset, SPA fallback + cache headers
```

## Keyboard shortcuts & tips
- **Ctrl/⌘ + K** — command palette: search every Pokémon or jump to any page.
- **Fullscreen** — use the Fullscreen button in the top bar, mobile bar or in-game HUD; press Esc to leave browser fullscreen.
- **Who's That / Wheel / Sprint** — `↑`/`↓` highlight a suggestion and `Enter`/`Tab` fills the box with it; press `Enter` again (or click Catch it) to submit. Typing an exact name never submits on its own.
- **Dexle** — physical keyboard letters/digits, `Enter` submits, `Backspace` deletes; on-screen keyboard includes digits so `PORYGON2` is typeable. `♀`/`♂` count as `F`/`M`.
- **Flashcards** — `Space` flips, `→` marks Got it, `←` marks Again.

## License
Code is MIT licensed (see [LICENSE](LICENSE)). Pokémon names, characters, images and related marks are trademarks of Nintendo, Creatures Inc. and GAME FREAK inc. This is an unofficial fan project and is not affiliated with or endorsed by them.
