# Ant Pixel Game

An ad-free "ants eat the picture" colour-sort puzzle. One self-contained HTML file, touch-first, 124 hand-made pixel-art levels (20 starters plus 104 bigger, harder ones), every one solver-verified at build time.

- **Play:** open `index.html` in a browser.
- **Offline / Home Screen:** open the GitHub Pages site once while online, then use Share > Add to Home Screen (iPad/iPhone) or Install app (Android Chrome). It then starts and plays without internet. When online it always loads the newest version. On iPad, open it from the Home Screen icon once while online too: iOS keeps that copy (and its progress) separate from Safari.
- **Keep your progress:** solved puzzles are saved in the browser only. the download button in the puzzle list gives a code that brings them to another device or browser. Use it for Safari too, which can clear the save of a site you did not visit for 7 days; the Home Screen copy is safe from that.
- **iPad:** plays in portrait and landscape. In landscape the slots, tiles and buttons sit beside the picture.
- **Plan:** [docs/game-plan.md](docs/game-plan.md)
- **Add your own level:** [turn a picture into a level](#turn-your-own-pictures-into-levels-ubuntu) or [let an AI draw one](#or-let-an-ai-draw-a-level), then [share it](#share-your-level) with a pull request. Everyone is welcome!
- **Making new levels (guide for AI):** [docs/level-generation-guide.md](docs/level-generation-guide.md)

## Layout

| Path | What |
|---|---|
| `index.html` | Built game (do not hand-edit) |
| `engine.js` | Rules, solver and level generator |
| `levels.js` | The 124 pixel-art levels (pack 2 carries pre-baked, hardness-ranked stacks) |
| `tools/hardgen.js`, `tools/greedy.js` | Finds the hardest pack-2 layout for a picture, by random-play failure rate and whether greedy / lookahead players win |
| `tools/photo2level.py` | Turns a photo, an image or a zip of pixel art into levels ([how to](docs/level-generation-guide.md#shortcut-start-from-a-photo-or-image)); tests in `tools/photo2level.test.py` |
| `tools/art/` | Python sources for the pack-2 pictures (drawn at 1x, usually scaled 2x) |
| `engine.test.js` | Engine tests (`node engine.test.js`) |
| `page.test.js` | Plays the built page in headless Chrome (`node page.test.js`, needs Playwright) |
| `.github/workflows/check.yml` | Runs all tests on every pull request, and `python3 src/build.py --check`: is `index.html` exactly what the sources build? |
| `sw.js`, `manifest.webmanifest`, `*.png` | Offline cache (network first, cached copy when offline), Home Screen manifest and icons |
| `tools/make-icons.js` | Draws the app icons |
| `share.png`, `tools/make-share.js` | The picture chat apps show for a link to the game, and the tool that makes it from the built page |
| `src/shell.html` | UI, rendering, audio, storage |
| `tools/show-opener.js` | Checks that no level starts blind; `--write` swaps tiles so a big opening tile is in sight |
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
| `unfinished`, `unfinished-<level>`, `theme-unfinished-<theme>` | the player made a move and goes to another level without ever having solved this one; once per level per app open | which puzzles players give up on |
| `failed`, `failed-<level>`, `theme-failed-<theme>` | the player gets stuck; at most once per attempt | failure rate per puzzle |
| `undo`, `undo-<level>`, `theme-undo-<theme>` | the player undoes; at most once per attempt | how often players need undo |
| `restart` / `replay` (+ `-<level>`, `theme-…-<theme>`) | every restart; `replay` when replaying after a win | how often players restart |
| `session-under-2m`, `session-2-5m`, `session-5-15m`, `session-over-15m` | once per session, in the range of its playing time | how long people play |

An attempt starts when a level is loaded or restarted.

A puzzle that is open when the game closes is not unfinished yet: it counts when the player comes back and picks another one, and never if they do not come back.

A session ends after a break of 30 minutes, so closing the game for a moment does not split it. Its time is the time between touches: a pause counts for 2 minutes at most, and time with the game closed or in the background does not count. The count goes out at the first sign of the player after the break, so it shows up on that day in GoatCounter, and the last session of someone who never returns is missing.

Themes come from the `THEMES` map in `src/shell.html` (dutch, food, animals, horses, pirates, nature, winter, things); a level's own `theme` field in `levels.js` overrides it. The level picker groups by the same themes, or by difficulty band (the `BANDS` list in `src/shell.html`).

Only the live site (`Stats.host` in `src/shell.html`) sends counts: a copy hosted elsewhere, a local file, localhost or an automated browser sends nothing. Counts made offline wait in a small queue and go out when the game is next online, at most two per second because GoatCounter refuses more than four. The About panel shows the public totals (GoatCounter caches them for up to 4 hours); the full history is in the GoatCounter dashboard. The GoatCounter setting "Allow adding visitor counts on your website" must be on for the totals to show.

## Build

```
python3 src/build.py
```
Needs Python 3 and Node.

The About panel shows when the version you are playing went live. The browser gets that time from the server, so there is nothing to stamp or commit for it.

## Turn your own pictures into levels (Ubuntu)

Works on Ubuntu 24.04 or newer. On 22.04 the packaged Node is too old: leave `nodejs` out of the first command and run `sudo snap install node --classic` instead.

**1. Install, once.** Open a terminal and run:

```
sudo apt update
sudo apt install git nodejs python3-pil
git clone https://github.com/MartinFinkenflugel/AntPixelGame.git
cd AntPixelGame
```

Next time, start with `cd AntPixelGame` and `git pull`.

**2. Draw the picture.** This takes a second and changes nothing in the game:

```
python3 tools/photo2level.py ~/Pictures/mug.jpg --id mug --name "Red mug" --no-stacks
xdg-open photo-levels/mug.png
```

Not happy with it? See the [table of fixes](docs/level-generation-guide.md#shortcut-start-from-a-photo-or-image), or run `python3 tools/photo2level.py --help`.

For a zip of pixel art, leave out `--id` and `--name`; `all.png` shows every picture:

```
python3 tools/photo2level.py ~/Downloads/sprites.zip --no-stacks
xdg-open photo-levels/all.png
```

**3. Add it to the game and play it.** Use a new branch, never `main`. The first tool command makes the puzzle, which takes a few seconds per picture:

```
git switch -c add-mug
python3 tools/photo2level.py ~/Pictures/mug.jpg --id mug --name "Red mug" --insert
node engine.test.js && python3 src/build.py
xdg-open index.html
```

For a zip, pick the good ones with `--only fox,owl` (the names shown in `all.png`), then correct their names in `levels.js` and build again.

**4. Keep it or undo it.** To undo everything: `git restore levels.js index.html`. To keep it, open a pull request as described below.

## Or let an AI draw a level

No picture? An AI coding assistant that can work in this repository, such as Claude Code, can draw a level from just an idea, like "three winter animals". It draws the pixel art, makes the puzzle and checks that it can be won.

1. Open your copy of the repository in the assistant.
2. Paste the [ready-made prompt](docs/level-generation-guide.md#copy-paste-prompt-template) and fill in your subject. It points the AI to the [level guide](docs/level-generation-guide.md), which has all the rules.
3. Play the level yourself before you share it. Check that the picture is easy to recognise and does not copy an existing character or artwork.

## Share your level

Made a level you like? **Please open a pull request, everyone is welcome to add levels!** Accepted levels go into the game for all players.

1. [Fork this repository](https://github.com/MartinFinkenflugel/AntPixelGame/fork) on GitHub.
2. Make your level [from a picture](#turn-your-own-pictures-into-levels-ubuntu), [with an AI](#or-let-an-ai-draw-a-level), or by hand with the [level guide](docs/level-generation-guide.md).
3. Commit the level and send it to your fork (replace `YOUR-NAME` with your GitHub name):

   ```
   git add levels.js index.html
   git commit -m "Add red mug level"
   git remote add fork https://github.com/YOUR-NAME/AntPixelGame.git
   git push -u fork add-mug
   ```

4. Open the pull request with the link that `git push` prints, and add a screenshot of the level.

What makes a level fit:

- It is kid-friendly and easy to recognise on a phone.
- It is your own picture, one an AI drew for you, or one with a licence that allows sharing and adapting. Say in the pull request which it is and where it comes from, so artists get credit.
- It has no brands, logos, or game or cartoon characters, and no recognisable people.
- `node engine.test.js` and `python3 src/build.py` both finish without errors. GitHub repeats this on your pull request and also checks that `index.html` is exactly what the sources build, so never edit that file by hand.

Do not add the original photo to the commit. By opening a pull request you agree that your level is shared under this project's [license](#license).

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
