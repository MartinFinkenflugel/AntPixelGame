# Ant Pixel Game

An ad-free "ants eat the picture" colour-sort puzzle. One self-contained HTML file, touch-first, 124 hand-made pixel-art levels (20 starters plus 104 bigger, harder ones), every one solver-verified at build time.

- **Play:** open `index.html` in a browser.
- **Offline / Home Screen:** open the GitHub Pages site once while online, then use Share > Add to Home Screen (iPad/iPhone) or Install app (Android Chrome). It then starts and plays without internet. When online it always loads the newest version. On iPad, open it from the Home Screen icon once while online too: iOS keeps that copy (and its progress) separate from Safari.
- **iPad:** plays in portrait and landscape. In landscape the slots, tiles and buttons sit beside the picture.
- **Plan:** [docs/game-plan.md](docs/game-plan.md)
- **Making new levels (guide for AI):** [docs/level-generation-guide.md](docs/level-generation-guide.md)

## Layout

| Path | What |
|---|---|
| `index.html` | Built game (do not hand-edit) |
| `engine.js` | Rules, solver and level generator |
| `levels.js` | The 124 pixel-art levels (pack 2 carries pre-baked, hardness-ranked stacks) |
| `tools/hardgen.js`, `tools/greedy.js` | Picks pack-2 layouts by random-play failure rate and whether greedy / lookahead players win |
| `tools/photo2level.py` | Turns a photo, an image or a zip of pixel art into levels ([how to](docs/level-generation-guide.md#shortcut-start-from-a-photo-or-image)); tests in `tools/photo2level.test.py` |
| `tools/art/` | Python sources for the pack-2 pictures (drawn at 1x, usually scaled 2x) |
| `engine.test.js` | Engine tests (`node engine.test.js`) |
| `sw.js`, `manifest.webmanifest`, `*.png` | Offline cache (network first, cached copy when offline), Home Screen manifest and icons |
| `tools/make-icons.js` | Draws the app icons |
| `src/shell.html` | UI, rendering, audio, storage |
| `src/bake.js`, `src/build.py` | Build: bakes verified stacks and inlines everything into `index.html` |

## Stats

The game counts players and solved puzzles with [GoatCounter](https://www.goatcounter.com), a privacy-friendly counter: no cookies, no personal data, no third-party script. The site code is `Stats.code` in `src/shell.html` (`antpixelgame`). It sends:

| Count | When | Used for |
|---|---|---|
| `new-player` event | once per device, ever (an anonymous flag in localStorage) | players total |
| `/` visit | every time the game opens | daily activity over time |
| `solved` and `solved-<level>` events | every win | puzzles solved total, and which levels get solved |
| `played-<level>` and `theme-played-<theme>` events | first move in a level, once per level per app open | which puzzles and themes are popular |
| `theme-solved-<theme>` event | every win | solves per theme |
| `failed`, `failed-<level>`, `theme-failed-<theme>` | the player gets stuck; at most once per attempt | failure rate per puzzle |
| `undo`, `undo-<level>`, `theme-undo-<theme>` | the player undoes; at most once per attempt | how often players need undo |
| `restart` / `replay` (+ `-<level>`, `theme-…-<theme>`) | every restart; `replay` when replaying after a win | how often players restart |

An attempt starts when a level is loaded or restarted.

Themes come from the `THEMES` map in `src/shell.html` (dutch, food, animals, horses, pirates, nature, winter, things); a level's own `theme` field in `levels.js` overrides it. The level picker groups by the same themes, or by difficulty band (the `BANDS` list in `src/shell.html`).

Nothing is sent from a local file, localhost or an automated browser. Counts made offline wait in a small queue and go out when the game is next online. The About panel shows the public totals (GoatCounter caches them for up to 4 hours); the full history is in the GoatCounter dashboard. The GoatCounter setting "Allow adding visitor counts on your website" must be on for the totals to show.

## Build

```
python3 src/build.py
```
Needs Python 3 and Node.

The build stamps a version into the About panel, such as `2026-01-31 14:05 UTC · 1a2b3c4`: the build time and the last commit that changed `src/`, `engine.js` or `levels.js`. A `+` after the commit means the build also held source changes that were not committed yet. For a clean version, commit the sources first, then build and commit `index.html`.

## License

Ant Pixel Game is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (Creative Commons Attribution-NonCommercial 4.0 International). See [LICENSE](LICENSE) for the full text.

You may copy, share and adapt the game, its code and its pixel art, as long as you:

- **give credit**, link to the license, and say if you changed anything, and
- **do not use it for commercial purposes.**

Suggested credit line:

> Based on [Ant Pixel Game](https://github.com/MartinFinkenflugel/AntPixelGame) by MartinFinkenflugel, licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).

## Third-party art

The 34 pirate levels (art in `tools/art/batch8.py`) are adapted from the [Pirate 36 piece pack, 24x24 pixels](https://opengameart.org/content/pirate-36-piece-pack-24x24pixels) by **woodsmoke** on OpenGameArt, released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain). Colours were reduced and outlines added. Thank you, woodsmoke!

## Disclaimer

This is an independent, non-commercial hobby project. It is not affiliated with, endorsed by or sponsored by any other game, company or brand. The pixel-art pictures are original drawings, except the pirate levels (see [Third-party art](#third-party-art)). Any resemblance to real people, brands, trademarks or copyrighted works is coincidental and unintentional. If you believe something here infringes your rights, please open an issue and it will be looked at and removed if appropriate.

The game is provided "as is", without warranty of any kind, express or implied. In no event shall the author be liable for any claim, damages or other liability arising from the use of the game.
