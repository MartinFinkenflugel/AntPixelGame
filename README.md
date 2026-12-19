# Ant Pixel Game

An ad-free "ants eat the picture" colour-sort puzzle. One self-contained HTML file, touch-first, 20 hand-made pixel-art levels, every one solver-verified at build time.

- **Play:** open `index.html` in a browser.
- **Plan:** [docs/game-plan.md](docs/game-plan.md)

## Layout

| Path | What |
|---|---|
| `index.html` | Built game (do not hand-edit) |
| `engine.js` | Rules, solver and level generator |
| `levels.js` | The 20 pixel-art levels |
| `engine.test.js` | Engine tests (`node engine.test.js`) |
| `src/shell.html` | UI, rendering, audio, storage |
| `src/bake.js`, `src/build.py` | Build: bakes verified stacks and inlines everything into `index.html` |

## Build

```
python3 src/build.py
```
Needs Python 3 and Node.
