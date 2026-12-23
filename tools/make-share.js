// Makes share.png, the picture that chat apps show for a link to the game: the real page in the middle of a puzzle.
// usage: NODE_PATH=$(npm root -g) node tools/make-share.js   (build first; needs playwright)
'use strict';
const { chromium } = require('playwright'), path = require('path'), root = path.join(__dirname, '..');
const LEVEL = 'strawberry', TAPS = 11, BUSY = 4, WALK_MS = 1800;   // the picture is taken after TAPS winning taps, WALK_MS after the last BUSY of them
(async () => {
  const b = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
  const p = await b.newPage({ viewport: { width: 600, height: 315 }, deviceScaleFactor: 2 });
  await p.clock.install({ time: 0 });
  await p.addInitScript(() => { let n = 1; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647; });   // the same picture every time
  await p.goto('file://' + (process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'index.html')));
  await p.clock.pauseAt(60000);   // from here on the ants move only with runFor
  await p.addStyleTag({ content: `header, footer { display:none !important; }
    .share { position:fixed; text-align:center; line-height:1; font-weight:900; }` });
  await p.evaluate(id => {
    __ant.loadLevel(LEVELS.findIndex(l => l.id === id));
    const L = __ant.L(), text = (s, top, size) => {   // centred over the slots and tiles
      const t = document.createElement('div'); t.className = 'share'; t.textContent = s; document.body.append(t);
      Object.assign(t.style, { top: top + 'px', fontSize: size + 'px', left: L.kx + 'px', width: L.colW * L.nk + 'px' });
    };
    text('Ant Pixels', 18, 44); text('Help the ants eat the picture!', 271, 17);
  }, LEVEL);
  for (let i = 0; i < TAPS; i++) {
    await p.evaluate(() => __ant.tap(__ant.A.hint(__ant.state)));
    await p.clock.runFor(i < TAPS - BUSY ? 20000 : i < TAPS - 1 ? 300 : WALK_MS);
  }
  await p.screenshot({ path: path.join(root, 'share.png') });
  await b.close();
  console.log('wrote share.png');
})();
