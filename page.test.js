// Plays the built index.html in headless Chrome. Run: node page.test.js   (build first; needs playwright or playwright-core)
// Nothing goes over the network: the live address and GoatCounter are both answered from here.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const LIVE = 'https://martinfinkenflugel.github.io/AntPixelGame/';
const FAST = { walk: 20000, gap: 0, chomp: 1 };   // ants that finish at once
const sleep = ms => new Promise(r => setTimeout(r, ms));
let browser, passed = 0;

// Opens the game with a save. `counts` collects what the page sends to GoatCounter, which takes `limit` per second.
async function open(opts) {
  const o = Object.assign({ url: LIVE, save: {}, queue: [], human: false, limit: 4 }, opts), counts = { taken: [], refused: 0, limit: o.limit };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(o => {
    if (o.human) Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    localStorage.setItem('antpixels.v1', JSON.stringify(Object.assign({ done: {}, mute: true }, o.save)));
    localStorage.setItem('antpixels.stats', JSON.stringify({ counted: true, queue: o.queue }));
  }, o);
  let second = 0, n = 0;
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname.endsWith('.goatcounter.com')) {
      const now = Math.floor(Date.now() / 1000); if (now !== second) { second = now; n = 0; }
      if (++n > counts.limit) { counts.refused++; return r.fulfill({ status: 429, body: 'rate limited' }); }   // as the real one: no CORS header
      counts.taken.push(u.searchParams.get('p'));
      return r.fulfill({ status: 200, contentType: 'image/gif', headers: { 'access-control-allow-origin': '*' }, body: '' });
    }
    return u.href === o.url ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.fulfill({ status: 404 });
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(o.url);
  await page.evaluate(() => {
    window.pause = ms => new Promise(r => setTimeout(r, ms));
    window.play = async i => { __ant.tap(i); while (__ant.animating) await pause(5); };
    window.solve = async () => { while (__ant.A.status(__ant.state) === 'play') await play(__ant.A.hint(__ant.state)); };
    window.shown = id => !document.getElementById(id).classList.contains('hidden');
    window.saved = () => JSON.parse(localStorage.getItem('antpixels.v1'));
    window.extra = () => ({ slots: __ant.view.slots.length, on: document.getElementById('bExtra').classList.contains('on'), saved: saved().extra });
  });
  return { page, counts, close: async () => { await ctx.close(); assert.deepStrictEqual(errors, []); } };
}
async function test(name, opts, fn) {
  try { const g = await open(opts); await fn(g.page, g.counts); await g.close(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e.stack || e)); process.exitCode = 1; }
}

const tests = [
  ['a win shows the popup and saves the tick', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => { await solve(); await pause(600); return { win: shown('ovWin'), done: Object.keys(saved().done), id: LEVELS[0].id }; });
    assert.deepStrictEqual(r, { win: true, done: [r.id], id: r.id });
  }],
  ['getting stuck shows the popup', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      const A = __ant.A, rnd = AntEngine.rng(1);
      __ant.loadLevel(LEVELS.length - 1);
      while (A.status(__ant.state) === 'play') { const m = AntEngine.legalMoves(__ant.state); await play(m[Math.floor(rnd() * m.length)]); }
      await pause(700); return { status: A.status(__ant.state), stuck: shown('ovStuck') };
    });
    assert.deepStrictEqual(r, { status: 'stuck', stuck: true });
  }],
  ['turning Extra slot off with 5 tiles waiting shows the stuck popup, and Undo gets you out', { save: { dbg: FAST, extra: true } }, async p => {
    const r = await p.evaluate(async () => {
      const A = __ant.A, rnd = AntEngine.rng(5);
      const five = () => {   // a level and taps that leave 5 tiles waiting
        for (let li = 0; li < LEVELS.length; li++) for (let t = 0; t < 40; t++) {
          let s = A.newGame(LEVELS[li], 6); const taps = [];
          while (A.status(s) === 'play') {
            if (s.slots.filter(Boolean).length === 5) return { li, taps };
            const m = AntEngine.legalMoves(s); taps.push(m[Math.floor(rnd() * m.length)]); s = A.tap(s, taps[taps.length - 1]).state;
          }
        }
      };
      const f = five(); __ant.loadLevel(f.li); for (const i of f.taps) await play(i);
      document.getElementById('bExtra').click(); await pause(700);
      const off = { stuck: shown('ovStuck'), extra: extra() };
      document.getElementById('sUndo').click(); await pause(700);
      return { off, undone: { stuck: shown('ovStuck'), extra: extra(), status: A.status(__ant.state) } };
    });
    assert.deepStrictEqual(r.off, { stuck: true, extra: { slots: 5, on: false, saved: false } });
    assert.deepStrictEqual(r.undone, { stuck: false, extra: { slots: 6, on: true, saved: true }, status: 'play' });
  }],
  ['Undo past an Extra slot press keeps the button and the slots together', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      const press = id => { document.getElementById(id).click(); return extra(); };
      await play(0); return [press('bExtra'), press('bUndo'), press('bExtra')];
    });
    const on = { slots: 6, on: true, saved: true }, off = { slots: 5, on: false, saved: false };
    assert.deepStrictEqual(r, [on, off, on]);
  }],
  ['leaving right after a win ticks the solved level only, without a popup', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      const first = LEVELS[0].id; await solve(); __ant.loadLevel(50); await pause(700);
      const other = { win: shown('ovWin'), done: Object.keys(saved().done) };
      __ant.loadLevel(1); await solve(); document.getElementById('bUndo').click(); await pause(700);
      return { first, second: LEVELS[1].id, other, undone: { win: shown('ovWin'), done: Object.keys(saved().done), status: __ant.A.status(__ant.state) } };
    });
    assert.deepStrictEqual(r.other, { win: false, done: [r.first] });
    assert.deepStrictEqual(r.undone, { win: false, done: [r.first, r.second], status: 'play' });
  }],
  ['counts made offline all arrive, within the speed GoatCounter allows', { human: true, queue: Array.from({ length: 12 }, (_, i) => 'offline-' + i) }, async (p, counts) => {
    for (let t = 0; t < 100 && await p.evaluate(() => JSON.parse(localStorage.getItem('antpixels.stats')).queue.length); t++) await sleep(100);
    assert.deepStrictEqual(counts.taken.filter(x => x !== '/'), Array.from({ length: 12 }, (_, i) => 'offline-' + i));
    assert.strictEqual(counts.refused, 0);
  }],
  ['a refused count waits in the queue for the next try', { human: true, queue: ['kept'], limit: 0 }, async (p, counts) => {
    const queue = () => p.evaluate(async () => { await pause(300); return JSON.parse(localStorage.getItem('antpixels.stats')).queue; });
    assert.deepStrictEqual(await queue(), ['kept']);
    counts.limit = 4; await p.evaluate(() => window.dispatchEvent(new Event('online')));
    assert.deepStrictEqual(await queue(), []);
    assert.deepStrictEqual(counts.taken, ['kept']);
  }],
  ['a copy on another site sends no counts', { human: true, url: 'https://someone-else.github.io/AntPixelGame/', save: { dbg: FAST } }, async (p, counts) => {
    await p.evaluate(async () => { await solve(); await pause(700); });
    assert.deepStrictEqual([counts.taken.length, counts.refused], [0, 0]);
  }],
  ['the live site counts a win once', { human: true, save: { dbg: FAST } }, async (p, counts) => {
    await p.evaluate(async () => { await solve(); await pause(3500); });
    assert.strictEqual(counts.taken.filter(x => x === 'solved').length, 1);
    assert.strictEqual(counts.taken.filter(x => x === '/').length, 1);
  }]
];

(async () => {
  browser = await pw.chromium.launch().catch(() => pw.chromium.launch({ channel: 'chrome' }));   // no bundled browser: use the installed Chrome
  for (const t of tests) await test(...t);
  await browser.close();
  console.log('\n' + passed + ' tests passed' + (process.exitCode ? ', some FAILED' : ''));
})().catch(e => { console.error(e); process.exit(1); });
