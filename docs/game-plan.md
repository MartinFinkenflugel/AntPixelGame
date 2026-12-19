# Ant Pixel Game: v1 Plan

An honest, ad-free take on the "ants eat the picture" colour-sort puzzle. No ads, no coins, no boosters to buy, no accounts, no cookies, no personal data. Only anonymous counts (players, puzzles solved) go to GoatCounter.

## Decisions (from Q&A)

| Area | Decision |
|---|---|
| Platform | Android phone browser first (Chrome), portrait, touch-first; iPad later |
| Session length | Every level solvable in under 3 minutes |
| Delivery | One self-contained HTML file (no external assets), plus a shareable page |
| Players | Me + kids |
| Mechanic | Faithful to the genre, can fail |
| Reach rule | A block is edible if any side touches open space (outside or already-eaten cells) |
| Tile queue | 3–4 stacks; tap any top tile; next tile below is peekable |
| Slots | 5 holding slots (6 with Extra-slot toggle) |
| On stuck | Gentle "ants are stuck" overlay with one-tap Undo / Restart |
| Helpers | Undo (unlimited), Restart, Hint, Extra slot: all free, always |
| Levels | ~20 built-in, hand-made pixel art, all unlocked, checkmark on completion |
| Subjects | Food & fruit, animals, everyday objects, Dutch things |
| Solvability | Every level verified by a solver at build time |
| Look | Chunky shaded cubes, cute ants |
| Sound | Synthesised chomp SFX (Web Audio), mute toggle, no music |
| Text | Icons only, near-zero text |

## Core rules (precise)

1. Board = pixel-art grid of coloured blocks.
2. Tiles sit in 3–4 stacks. Each tile has a colour and shows a number from **1 to 20**: that's how many ants it releases.
3. Tapping a top tile moves it into a free slot; its ants march out and each carries away one **reachable** block of that colour.
4. A tile leaves its slot once all its ants have found a block. If no reachable block of that colour exists, it waits in the slot and resumes when one becomes reachable.
5. Eating blocks exposes inner blocks, so the order matters.
6. **Win:** board empty. **Stuck:** all slots full and no slotted tile can make progress → gentle fail overlay.
7. The number of blocks of each colour equals the ants supplied for that colour, so there is never a leftover block or ant.

## Architecture

- **Single `index.html`**: vanilla JS + Canvas 2D, no frameworks. Its only network calls are anonymous GoatCounter counts (see README, Stats).
- **Modules (in-file):** `levels` (pixel data as compact strings + palette), `engine` (pure game state + rules, deterministic, undo stack), `solver` (DFS/BFS with memo over engine state), `render` (canvas cubes + ant sprites + animations), `audio` (Web Audio synth chomps), `ui` (level picker, slots, helper buttons), `storage` (localStorage progress + settings, wrapped in try/catch).
- **Engine is pure**, so the same code powers play, undo, hints and the solver.
- **Hint** = run the solver from the current state and highlight the first move of a winning line.

## Level pipeline

1. Draw 20 small→medium pixel images (about 8×8 to 16×16, 3–6 colours) as text grids.
2. A generator splits each colour's block count into tiles of 1–20 ants and distributes them across the stacks. Mixing big and small tiles is the main difficulty lever: a big tile can clog a slot, while small tiles are flexible.
3. The solver verifies solvability with 5 slots; it reshuffles until solvable and records a difficulty score (branching / dead-end ratio).
4. **3-minute budget:** cap each level at about 25 tile taps, and keep the ant march fast (≈ 1–2 min of animation at most for the largest boards, with a speed-up option). The build fails any level whose solution length or estimated play time exceeds the budget.
5. Sort levels by difficulty; the first few are kid-easy.

## Kid-friendliness

- Big tap targets, no reading required, no timers.
- Stuck is never punishing: undo is one tap.
- Extra-slot toggle works as easy mode.

## Milestones

1. **Engine + solver** in isolation, with tests on tiny hand-made boards.
2. **Playable prototype**: flat squares, 3 levels, slots, stacks, win/stuck.
3. **Feel pass**: cube rendering, ant march + chomp animations, sound, haptics.
4. **Helpers**: undo, restart, hint, extra slot.
5. **Content**: 20 levels authored, solver-verified, difficulty-sorted.
6. **Polish + delivery**: level picker with checkmarks, settings, offline test on the Android phone, publish.
7. **Later:** iPad layout + iOS offline testing.

## Assumptions to confirm / risks

- **Offline on Android:** Chrome can install the published page to the home screen. Whether it caches for offline use depends on the hosting allowing a service worker, so this gets tested on the device. Fallback: download the .html file and open it in Chrome, which works fully offline on Android.
- **iPad (later):** iOS opens local HTML files awkwardly, so offline there depends on the hosted page.
- Solver cost on 20×20 boards. Mitigation: state memoisation and keeping v1 boards moderate.

## Out of v1 (possible later)

Photo → level converter, in-game pixel editor, extra mechanics (ice, keys, hidden tiles), endless generated mode.
