# Level generation guide for AI

A guide for AI assistants (such as Claude) that add new levels to Ant Pixel Game. You draw one pixel-art picture as text; the repo's tools build the tile stacks, prove the level can be won and measure how hard it is.

**For now, make only hard levels (pack 2).** Do not make small starter levels.

## How the puzzle works

1. The board is a grid of coloured blocks: the picture.
2. Tiles sit in 3 or 4 stacks. Each tile has a colour and an ant count. Only the top tile of each stack can be tapped; the one below is visible.
3. A tapped tile goes into one of 5 slots (6 with the extra-slot toggle). Each ant eats one reachable block of its colour.
4. A block is reachable when one of its 4 sides touches the board edge or an empty cell connected to the outside. An enclosed empty pocket does not count as open until a block next to it is eaten.
5. A tile leaves its slot when all its ants have eaten. If none of its colour is reachable, it waits and blocks the slot.
6. Win: the board is empty. Stuck: all slots are full and nothing can eat, or no tiles are left.
7. Per colour, the total ants across all tiles equals the number of blocks of that colour. No leftovers.

The key design insight: **difficulty comes from buried colours.** A colour that is only reachable after other colours are eaten forces the player to plan, because tapping it too early parks it in a slot. Flat pictures where every colour touches the outside are trivially easy, whatever the tiles look like.

## Level data format

Every level is one object in the `LEVELS` array in `levels.js`. The engine documents the format at the top of `engine.js`.

```js
{
  id: "teapot", name: "Teapot", emoji: "🫖", pack: 2,
  theme: "things",                       // group in the Theme view of the level picker
  palette: { b: "#3a8de0", l: "#9fd4ff", w: "#ffffff", d: "#1d4f99" },
  rows: [
    "......dddd......",
    ".....bbbbbb.....",
    "..."                                // one string per row
  ],
  stacks: [["b12","l4"], ["d9"], ...],   // made by the tools, never by hand
  hard: { score: 296, randomFail: 96, greedyWins: false, lookaheadWins: false },   // made by the tools: score is the hardness H
  maxAnts: 30                            // optional: biggest tile allowed
}
```

| Field | Rule |
| --- | --- |
| `id` | Unique, lowercase, no spaces. Used in stats event names, so never rename an existing one. |
| `name` | Short display name, 1 to 3 words. |
| `emoji` | Optional label for the source file. The game shows a small version of the picture instead. |
| `palette` | One lowercase letter per colour mapped to a hex colour. Never use `.` as a key. |
| `rows` | All rows the same length. `.` is empty; every other character must be in `palette`. |
| `pack` | `2` for the big, hard levels (all new levels). |
| `stacks` | 3 or 4 stacks, each listed top first. A tile is colour letter + ant count, such as `r5`. |
| `hard` | How hard the layout is, measured by the tools. `score` is H (see below) and decides the level's difficulty group. |
| `maxAnts` | Defaults to 10% of the picture's blocks, but at least 20. |
| `theme` | One of dutch, food, animals, horses, pirates, nature, winter, things (the `THEMES` map in `src/shell.html`). It decides the level's group in the level picker's Theme view; without one the level lands in Other. |

Never hand-edit `index.html`. It is built from `src/shell.html`, `engine.js` and `levels.js` by `python3 src/build.py`, which also re-verifies every level with the solver and fails the build if one is unsolvable.

## Pixel-art design rules

A good level is a picture a child recognises at a glance, built so some colours are buried under others.

**Subject**

- Everyday, kid-friendly subjects: food and fruit, animals, nature, winter, everyday objects, Dutch things.
- Original pictures only. No brand logos, game or cartoon characters, or copies of existing pixel art.
- Check the existing ids in `levels.js` and avoid duplicates.

**Size and colours**

| | Grid size | Blocks | Colours |
| --- | --- | --- | --- |
| Pack 2 (hard) | up to about 44 wide | 350 to 1080 | 4 to 7 |

Keep the grid portrait-friendly: wider than about 44 columns gets cramped on a phone.

**Draw at 1x, scale 2x.** Pack 2 pictures are drawn small in Python (`tools/art/*.py`) and doubled with `up(rows, 2)` from `tools/art/helpers.py`. Each art pixel becomes a 2×2 block, which gives more blocks without more drawing. The helpers also mirror half a picture (`sym`, `symeven`), add an outline (`outline`), and draw shapes from a function (`grid(w, h, f)` with `dist` and `ang`).

**Build in depth (the main difficulty lever)**

- Nest colours: an outline around a body, around a highlight, around a small detail such as an eye. Inner colours can only be eaten once the outer ones go.
- Reuse a colour in two separated places, one exposed and one buried, so a tile of that colour can only eat part of its count early.
- Avoid one huge flat colour that touches the outside everywhere; it lets the player dump tiles freely.
- Small details (eyes, seeds, buttons) of a rare colour work well as late-game blockers.

**Colour choice**

- Pick clearly different hues; two near-identical greens confuse kids and colour-blind players.
- Any two colours in one picture must differ by at least 12 in CIEDE2000, a measure of how different colours look (0 is the same, 100 is black and white). `node engine.test.js` checks this and names the pairs that are too close. `tools/photo2level.py` merges such colours by itself.
- Use dark outlines (`#222222`, `#3a2a12`) and one highlight colour for a shaded, chunky look.
- Empty pockets inside the picture (a cup handle, a gap between ropes) are fine; ants reach them only after a neighbouring block is eaten.

## Solvability, solver and difficulty

Never write `stacks` by hand. Let `engine.js` generate them and the solver prove a win exists with 5 slots; a hand-made layout is almost always unsolvable or trivial.

| Function (Node: `const E = require('./engine.js')`) | What it does |
| --- | --- |
| `E.parseLevel(level)` | Validates the grid and palette; returns block counts per colour. |
| `E.generateTiles(level, opts)` | Splits colours into tiles, deals them into stacks, keeps only solvable layouts. Returns `stacks`, `solution`, `difficulty.score`, `estSeconds`. |
| `E.createState(level, stacks, {slots: 5})` | Throws if ants per colour do not match blocks (rule 7). |
| `E.solve(state, {maxNodes: 200000})` | `solvable: true`, `false`, or `null` (gave up). Only `true` is acceptable. |
| `E.randomPlayouts(state)` | Share of random-tap games that win, 0 to 1. |

**How hardness is measured.** `tools/hardgen.js` tries several seeds at targets 40, 65, 85 and 100, then scores each layout:

```
H = random-play fail % + 100 if the 1-step greedy player loses + 100 if the 2-step lookahead player loses
```

H runs from 0 to 300. The greedy players live in `tools/greedy.js`: they tap whatever eats the most blocks now, so a layout that beats them needs real planning. Pack 2 is listed in rising H (about 38 to 300); a new level slots in where its H fits.

**Generator settings used for pack 2:** `maxTaps: 40`, `budgetSec: 420`, `animSecPerBlock: 0.2`, `thinkSecPerTap: 3`. A level must stay playable in a few minutes; the generator rejects layouts whose estimated time is over budget.

**No blind starts.** One of the visible tiles (the top two of each stack) must be a big tile that can eat straight away, such as a high black number for a black outline: at least half as big as the biggest tile that can eat at the start. `hardgen.js` takes care of it, `E.openerShown(state)` checks it, and the test suite fails if a level starts blind. For levels already in `levels.js`, `node tools/show-opener.js --write` repairs them and keeps H about the same.

**What we learned:** with 5 slots, most flat pictures score 0 (random tapping wins). Only pictures with nested, buried colours reach high H. If a new picture tops out below about 100, redraw it with more depth rather than fiddling with tiles.

## Step-by-step workflow

Steps 4 to 6 are mechanical and must be run, not reasoned about.

1. Pick a subject and check its `id` is not already in `levels.js`.
2. Plan the layers: write down which colour is outermost, which is buried, and which small details sit deepest.
3. Draw the picture at 1x in a new `tools/art/batchN.py` with the helpers, then scale it with `up(rows, 2)`. Print the rows and look at them as text; fix stray pixels and asymmetry.
4. Run the hardness pipeline on just the new level: dump it to JSON (`[{id, name, emoji, palette, rows}]`) and run `node tools/hardgen.js new.json out.json`. `out.json` then holds the hardest solvable layout it found, with `stacks` and `hard` in the format of `levels.js`.
5. Paste the level, with its `stacks`, `hard` and `pack: 2`, into `levels.js` at the position that matches its H (`hard.score`). The build fails without `hard`, because the level picker uses it for the difficulty group.
6. Build and test: `node engine.test.js`, then `python3 src/build.py`. The build must finish with no FAILED line.
7. Open `index.html` in a browser, play the level once with the hint button, and take a screenshot to check it looks right.
8. Commit on a new branch and open a pull request for Martin to review. Never push to main, and never merge without Martin asking.

## Shortcut: start from a photo or image

`tools/photo2level.py` does steps 3 to 5 from a picture file (needs Python 3 with Pillow, and Node):

```
python3 tools/photo2level.py mug.jpg --id mug --name "Red mug" --no-stacks   # draw only, fast
python3 tools/photo2level.py mug.jpg --id mug --name "Red mug" --insert      # stacks + levels.js
```

It cuts out the background, reduces the colours, adds a dark outline, picks the biggest size within 44 columns and 1080 blocks, prints the grid and which colours are buried, then keeps the hardest layout from `tools/hardgen.js`. **Always look at the preview** in `photo-levels/<id>.png` (git-ignored) before using `--insert`, then continue with steps 6 to 8.

**Zip files of pixel art** work too; every image inside becomes a level, with its id and name taken from the file name:

```
python3 tools/photo2level.py sprites.zip --theme animals --no-stacks                 # draw all, then look at photo-levels/all.png
python3 tools/photo2level.py sprites.zip --theme animals --only fox,owl --insert     # add the good ones
```

Images up to 64 pixels, also when saved enlarged, count as pixel art: they keep their exact pixels at the biggest scale that fits (1x to 3x), and get an outline only if they have no dark one. Fix the names in `levels.js` afterwards. Sprite sheets (many sprites in one image) are not split. Check the pack's licence and credit the artist in the README's Third-party art section.

| If the preview shows | Try |
| --- | --- |
| Holes in the subject | `--tolerance 10` (default 18) |
| Bits of background left | `--tolerance 25`, `--bg "#rrggbb"`, or `--crop x,y,w,h` |
| The subject fills the whole photo | `--bg none`, usually with `--crop` |
| Muddy or missing colours | `--colors 7`, `--vivid 1.6` |
| Too fussy | `--colors 5`, or `--scale 2` for chunky 2x2 blocks |

What works: one subject with clear colours on a plain, contrasting background, or a PNG with a transparent background. What does not: close-ups, busy scenes and subjects in one colour family (a tabby cat's face turns to mud). Photos keep more detail at 1x, so that is the default here, unlike hand-drawn art.

The rules above still apply: use your own photos or free-licensed ones, no brands or characters. The repo is public, so do not commit the photo itself.

## Checklist before opening the pull request

- [ ] All rows are the same length; only palette letters and `.` are used.
- [ ] Unique `id`, short `name`, fitting `emoji`, `theme` is a known theme.
- [ ] Picture is original and recognisable at phone size.
- [ ] At least two colours are fully buried at the start.
- [ ] `stacks` came from the generator; `E.solve` returns `solvable: true` with 5 slots.
- [ ] A big tile that can eat straight away is visible at the start (`E.openerShown` is true).
- [ ] H is recorded and the level sits in the right place in pack 2.
- [ ] `node engine.test.js` passes and `python3 src/build.py` reports no failures.
- [ ] Rebuilt `index.html` is committed together with `levels.js` and the art script.

## Copy-paste prompt template

Paste this into a new AI session that has the repo checked out. Replace the bracketed parts.

```text
You are adding new levels to Ant Pixel Game (repo: MartinFinkenflugel/AntPixelGame).
Read docs/level-generation-guide.md first, then the top comment of engine.js.

Task: add [3] new pack-2 levels about [winter animals].

Rules:
- Original kid-friendly pixel art only, no brands or existing characters.
- Draw at 1x in tools/art/batchN.py using tools/art/helpers.py, scale with up(rows, 2).
- Target 400 to 900 blocks, 4 to 7 clearly different colours, at most 44 columns wide.
- Nest colours so at least two are buried at the start.
- Never write stacks by hand: run tools/hardgen.js and keep the hardest solvable layout.
- Insert each level into levels.js by its hardness H.
- Run node engine.test.js and python3 src/build.py; both must pass.
- Work on a new branch and open a pull request for Martin. Do not push to main or merge.

Report back: each level's id, size, block count, colours, H, and a screenshot.
```
