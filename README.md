# Ant Pixel Game

An ad-free "ants eat the picture" colour-sort puzzle. One self-contained HTML file, touch-first, 70 hand-made pixel-art levels (20 starters plus 50 bigger, harder ones), every one solver-verified at build time.

- **Play:** open `index.html` in a browser.
- **Offline / Home Screen:** open the GitHub Pages site once while online, then use Share > Add to Home Screen (iPad/iPhone) or Install app (Android Chrome). It then starts and plays without internet. When online it always loads the newest version.
- **Plan:** [docs/game-plan.md](docs/game-plan.md)

## Layout

| Path | What |
|---|---|
| `index.html` | Built game (do not hand-edit) |
| `engine.js` | Rules, solver and level generator |
| `levels.js` | The 70 pixel-art levels (pack 2 carries pre-baked, hardness-ranked stacks) |
| `tools/hardgen.js`, `tools/greedy.js` | Picks pack-2 layouts by random-play failure rate and whether greedy / lookahead players win |
| `tools/art/` | Python sources for the pack-2 pictures (drawn at 1x, scaled 2x) |
| `engine.test.js` | Engine tests (`node engine.test.js`) |
| `sw.js`, `manifest.webmanifest`, `*.png` | Offline cache (network first, cached copy when offline), Home Screen manifest and icons |
| `tools/make-icons.js` | Draws the app icons |
| `src/shell.html` | UI, rendering, audio, storage |
| `src/bake.js`, `src/build.py` | Build: bakes verified stacks and inlines everything into `index.html` |

## Build

```
python3 src/build.py
```
Needs Python 3 and Node.
