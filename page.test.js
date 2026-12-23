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
  const o = Object.assign({ url: LIVE, save: {}, queue: [], stats: {}, human: false, limit: 4 }, opts), counts = { taken: [], refused: 0, limit: o.limit };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(o => {
    if (o.human) Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    if (sessionStorage.getItem('seeded')) return;   // a reload keeps what the game saved
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('antpixels.v1', JSON.stringify(Object.assign({ done: {}, mute: true }, o.save)));
    localStorage.setItem('antpixels.stats', JSON.stringify(Object.assign({ counted: true, queue: o.queue }, o.stats)));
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
  const helpers = () => {
    window.pause = ms => new Promise(r => setTimeout(r, ms));
    window.play = async i => { __ant.tap(i); while (__ant.animating) await pause(5); };
    window.solve = async () => { while (__ant.A.status(__ant.state) === 'play') await play(__ant.A.hint(__ant.state)); };
    window.shown = id => !document.getElementById(id).classList.contains('hidden');
    window.saved = () => JSON.parse(localStorage.getItem('antpixels.v1'));
    window.extra = () => ({ slots: __ant.view.slots.length, on: document.getElementById('bExtra').classList.contains('on'), saved: saved().extra });
    window.board = () => JSON.stringify([__ant.view, __ant.state.moves]);
    window.press = id => document.getElementById(id).click();
    window.canUndo = () => !document.getElementById('bUndo').disabled;
  };
  await page.goto(o.url); await page.evaluate(helpers);
  page.again = async () => { await page.reload(); await page.evaluate(helpers); };
  return { page, counts, close: async () => { await ctx.close(); assert.deepStrictEqual(errors, []); } };
}
async function test(name, opts, fn) {
  const t0 = Date.now();
  try { const g = await open(opts); await fn(g.page, g.counts); await g.close(); passed++; console.log('ok   ' + name + ' (' + (Date.now() - t0) + ' ms)'); }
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
      __ant.loadLevel(LEVELS.findIndex(l => l.id === 'stroopwafel'));   // small, and random taps often fail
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
      const after = id => { press(id); return extra(); };
      await play(0); return [after('bExtra'), after('bUndo'), after('bExtra')];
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
  ['a half-finished puzzle is still there after a reload, with Undo', { save: { dbg: FAST } }, async p => {
    const before = await p.evaluate(async () => {
      __ant.loadLevel(LEVELS.length - 1); const start = board();
      await play(0); await play(1); press('bExtra'); const three = board(); await play(2); return { start, three, now: board() };
    });
    await p.again();
    const after = await p.evaluate(() => {
      const r = { now: board(), extra: extra() }; press('bUndo'); r.three = board();
      while (canUndo()) press('bUndo'); r.start = board(); return r;
    });
    assert.deepStrictEqual(after.extra, { slots: 6, on: true, saved: true }); delete after.extra;
    assert.deepStrictEqual(after, before);
    await p.again();
    assert.strictEqual(await p.evaluate(() => canUndo()), false);   // undone to the start: nothing left to pick up
  }],
  ['closing the game while the last ants walk still counts as a win', { save: {} }, async p => {
    await p.evaluate(async () => {   // every tap at once, as soon as a slot is free; ants at normal speed
      while (__ant.A.status(__ant.state) === 'play') { __ant.tap(__ant.A.hint(__ant.state)); await pause(20); }
    });
    assert.deepStrictEqual(await p.evaluate(() => [__ant.animating, Object.keys(saved().done).length]), [true, 0]);
    await p.again(); await sleep(600);
    assert.deepStrictEqual(await p.evaluate(() => [shown('ovWin'), Object.keys(saved().done).length, saved().game]), [true, 1, null]);
    await p.again();
    assert.deepStrictEqual(await p.evaluate(() => [__ant.state.moves, canUndo()]), [0, false]);
  }],
  ['a saved game that no longer fits its puzzle is dropped', { save: { dbg: FAST } }, async p => {
    for (const change of [{ stacks: '[]' }, { run: '5099999' }, { run: 'nonsense' }, { run: null }, { id: 'gone' }]) {
      await p.evaluate(async c => { __ant.loadLevel(0); await play(0); const s = saved(); Object.assign(s.game, c); localStorage.setItem('antpixels.v1', JSON.stringify(s)); }, change);
      await p.again();
      assert.deepStrictEqual(await p.evaluate(() => [__ant.state.moves, canUndo(), saved().game]), [0, false, null], JSON.stringify(change));
    }
  }],
  ['Undo takes back a restart', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      __ant.loadLevel(LEVELS.length - 1); const start = board(); press('bRestart'); const nothingToUndo = !canUndo();
      await play(0); await play(1); const before = board();
      press('bRestart'); press('bRestart'); const restarted = board() === start; press('bUndo');
      return { nothingToUndo, restarted, back: board() === before, saved: saved().game.run };
    });
    assert.deepStrictEqual(r, { nothingToUndo: true, restarted: true, back: true, saved: '501' });
  }],
  ['Restart during the last ants can be undone, and Play again after a win starts clean', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      const A = __ant.A, id = LEVELS[0].id;
      for (;;) { __ant.tap(A.hint(__ant.state)); if (A.status(__ant.state) === 'won') break; while (__ant.animating) await pause(5); }
      press('bRestart'); const lost = !saved().done[id]; press('bUndo'); await pause(500);
      const undone = [shown('ovWin'), !!saved().done[id]]; press('wReplay');
      return { lost, undone, replay: [__ant.state.moves, canUndo(), shown('ovWin')] };
    });
    assert.deepStrictEqual(r, { lost: true, undone: [true, true], replay: [0, false, false] });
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
  ['a session is counted after a break, in the range of its playing time', { human: true, save: { dbg: FAST } }, async (p, counts) => {
    const MIN = 60e3, sessions = () => counts.taken.filter(x => x.startsWith('session'));
    const back = async (ms, away) => {   // open the game again, `away` ms after a session of `ms`
      await p.evaluate(([ms, away]) => {
        const s = JSON.parse(localStorage.getItem('antpixels.stats')); s.session = { ms, last: Date.now() - away }; localStorage.setItem('antpixels.stats', JSON.stringify(s));
        Date.now = () => 0;   // hiding this page may not touch the session again
        Storage.prototype.setItem = () => {};
      }, [ms, away]);
      await p.again(); await sleep(700);
      return p.evaluate(() => JSON.parse(localStorage.getItem('antpixels.stats')).session.ms);
    };
    assert.deepStrictEqual(sessions(), []);   // the first session is still going on
    assert.strictEqual(await back(4 * MIN, 29 * MIN), 4 * MIN);   // a short break: the same session, and the break is not play
    assert.deepStrictEqual(sessions(), []);
    for (const m of [0, 1.9, 2, 4.9, 5, 14.9, 15, 300]) assert.strictEqual(await back(m * MIN, 31 * MIN), 0);
    assert.deepStrictEqual(sessions(), ['under-2m', 'under-2m', '2-5m', '2-5m', '5-15m', '5-15m', 'over-15m', 'over-15m'].map(x => 'session-' + x));
  }],
  ['playing time adds up between touches, without long pauses and time in the background', { human: true }, async p => {
    const r = await p.evaluate(() => {
      const real = Date.now(), MIN = 60e3, out = []; let t = JSON.parse(localStorage.getItem('antpixels.stats')).session.last, hidden = false;
      Date.now = () => t; Object.defineProperty(document, 'hidden', { get: () => hidden });
      const after = (min, what) => {
        t += min * MIN;
        if (what === 'touch') document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        else { hidden = what === 'hide'; document.dispatchEvent(new Event('visibilitychange')); }
        out.push(JSON.parse(localStorage.getItem('antpixels.stats')).session.ms / MIN);
      };
      after(1, 'touch'); after(1.5, 'touch'); after(10, 'touch'); after(0.5, 'hide'); after(20, 'show'); after(1, 'touch'); after(40, 'touch');
      return out;
    });
    assert.deepStrictEqual(r, [1, 2.5, 4.5, 5, 5, 6, 0]);
  }],
  ['leaving a puzzle after a move counts it as unfinished, once, also after a restart or a reload', { human: true, save: { dbg: FAST } }, async (p, counts) => {
    const go = id => p.evaluate(async id => { __ant.loadLevel(LEVELS.findIndex(l => l.id === id)); }, id), tap = () => p.evaluate(() => play(__ant.A.hint(__ant.state)));
    const got = async () => {
      while (await p.evaluate(() => JSON.parse(localStorage.getItem('antpixels.stats')).queue.length)) await sleep(100);
      return counts.taken.filter(x => x.includes('unfinished'));
    };
    const one = id => ['unfinished', 'unfinished-' + id, 'theme-unfinished-animals'];
    await go('ladybug'); await go('turtle'); await go('ladybug');   // only looked at
    assert.deepStrictEqual(await got(), []);
    await tap(); await p.evaluate(() => press('bRestart')); await p.again();   // still the same puzzle
    assert.deepStrictEqual(await got(), []);
    await go('turtle'); await go('ladybug'); await tap(); await go('turtle');
    assert.deepStrictEqual(await got(), one('ladybug'));
    await p.evaluate(async () => { await solve(); press('wReplay'); }); await tap(); await go('ladybug');   // solved before
    assert.deepStrictEqual(await got(), one('ladybug'));
  }],
  ['the live site counts a win once', { human: true, save: { dbg: FAST } }, async (p, counts) => {
    await p.evaluate(async () => { await solve(); await pause(3500); });
    assert.strictEqual(counts.taken.filter(x => x === 'solved').length, 1);
    assert.strictEqual(counts.taken.filter(x => x === '/').length, 1);
  }]
];

(async () => {
  browser = await pw.chromium.launch().catch(() => pw.chromium.launch({ channel: 'chrome' }));   // no bundled browser: use the installed Chrome
  const todo = tests.slice(), worker = async () => { while (todo.length) await test(...todo.shift()); };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close();
  console.log('\n' + passed + ' tests passed' + (process.exitCode ? ', some FAILED' : ''));
})().catch(e => { console.error(e); process.exit(1); });
