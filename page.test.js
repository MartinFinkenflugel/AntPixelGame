// Plays the built index.html in headless Chrome. Run: node page.test.js   (build first; needs playwright or playwright-core)
// Only the tests with a word in their name: node page.test.js Undo
// Nothing goes over the network: the live address and GoatCounter are both answered from here.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), http = require('http');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const LIVE = 'https://martinfinkenflugel.github.io/AntPixelGame/';
const FAST = { walk: 20000, gap: 0, chomp: 1 };   // ants that finish at once
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let browser, passed = 0;

// Opens the game with a save. `counts` collects what the page sends to GoatCounter, which takes `limit` per second.
async function open(opts) {
  const o = Object.assign({ url: LIVE, save: {}, queue: [], stats: {}, human: false, limit: 4 }, opts), counts = { taken: [], refused: 0, limit: o.limit };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block', userAgent: o.agent });
  await ctx.addInitScript(o => {
    if (window !== top) return;
    window.refused = []; addEventListener('securitypolicyviolation', e => refused.push(e.effectiveDirective + ' ' + e.blockedURI));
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
    window.go = id => __ant.loadLevel(LEVELS.findIndex(l => l.id === id));
    window.randomTaps = (id, slots, stop) => {   // taps that lead to a position where stop(state) is true, worked out without playing them
      const A = __ant.A, rnd = AntEngine.rng(1), lv = LEVELS.find(l => l.id === id);
      for (;;) for (let s = A.newGame(lv, slots), taps = []; ;) {
        if (stop(s)) return taps;
        const m = AntEngine.legalMoves(s); if (!m.length) break;
        taps.push(m[Math.floor(rnd() * m.length)]); s = A.tap(s, taps[taps.length - 1]).state;
      }
    };
    window.shown = id => !document.getElementById(id).classList.contains('hidden');
    window.saved = () => JSON.parse(localStorage.getItem('antpixels.v1'));
    window.extra = () => ({ slots: __ant.view.slots.length, on: document.getElementById('bExtra').classList.contains('on'), saved: saved().extra });
    window.board = () => JSON.stringify([__ant.view, __ant.state.moves]);
    window.press = id => document.getElementById(id).click();
    window.canUndo = () => !document.getElementById('bUndo').disabled;
  };
  await page.goto(o.url); await page.evaluate(helpers);
  page.again = async () => { await page.reload(); await page.evaluate(helpers); };
  return { page, counts, close: async () => {
    const refused = o.refuses ? [] : await page.evaluate(() => window.refused);
    await ctx.close(); assert.deepStrictEqual([errors, refused], [[], []]);   // no errors, and the page's own security policy never got in its way
  } };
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
  ['Extra slot gives a slot at once while ants walk, and they walk on', { save: {} }, async p => {
    const r = await p.evaluate(async () => {
      go('watermelon'); __ant.tap(__ant.A.hint(__ant.state)); await pause(400);
      const ants = __ant.ants.slice(), look = () => JSON.stringify([ants.every(a => __ant.ants.includes(a)), __ant.slots.filter(Boolean)]), before = look(); press('bExtra');
      const on = { extra: extra(), screen: __ant.slots.length, ants: ants.length, same: look() === before, animating: __ant.animating };
      __ant.tap(__ant.A.hint(__ant.state)); press('bExtra');   // off again: the ants finish at once
      const off = { extra: extra(), screen: __ant.slots.length, ants: __ant.ants.length, animating: __ant.animating, moves: __ant.state.moves };
      press('bUndo'); press('bUndo'); press('bUndo'); return { on, off, undone: [extra().slots, __ant.state.moves] };
    });
    assert.deepStrictEqual(r, {
      on: { extra: { slots: 6, on: true, saved: true }, screen: 6, ants: 30, same: true, animating: true },
      off: { extra: { slots: 5, on: false, saved: false }, screen: 5, ants: 0, animating: false, moves: 2 }, undone: [5, 1] });
  }],
  ['a puzzle with Extra slot pressed in the middle of the ants, again and again, ends as usual', { save: { dbg: { walk: 3000, gap: 1, chomp: 10 } } }, async p => {
    const r = await p.evaluate(async () => {
      const A = __ant.A; let on = 0; go('cupcake');
      while (A.status(__ant.state) === 'play') {
        __ant.tap(A.hint(__ant.state)); if (A.status(__ant.state) !== 'play') break;
        if (!extra().on && __ant.animating) { press('bExtra'); on++; __ant.tap(A.hint(__ant.state)); }
        while (__ant.animating) await pause(5);
        if (extra().on && A.status(__ant.state) === 'play') press('bExtra');
      }
      while (__ant.animating) await pause(5);
      const left = __ant.view.cells.filter(Boolean).length; await pause(500); return { often: on > 3, left, win: shown('ovWin') };
    });
    assert.deepStrictEqual(r, { often: true, left: 0, win: true });
  }],
  ['the stuck popup offers the extra slot, unless it is in use already', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      const lose = async slots => {
        const taps = randomTaps('stroopwafel', slots, s => __ant.A.status(s) === 'stuck'); go('stroopwafel');
        for (const i of taps) await play(i);
        await pause(600); return [shown('ovStuck'), document.getElementById('sExtra').offsetWidth > 0];
      };
      const five = await lose(5); press('sExtra'); const pressed = [shown('ovStuck'), extra(), __ant.A.status(__ant.state)];
      return { five, pressed, six: await lose(6) };
    });
    assert.deepStrictEqual(r, { five: [true, true], pressed: [false, { slots: 6, on: true, saved: true }, 'play'], six: [true, false] });
  }],
  ['a slow hint does not hold up the game', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      const busy = () => document.getElementById('bHint').classList.contains('busy'), glow = () => __ant.hint;
      go('pizza');
      const t0 = performance.now(); const want = __ant.A.hint(__ant.state), alone = performance.now() - t0;
      let gap = 0, last = performance.now(); const timer = setInterval(() => { const t = performance.now(); gap = Math.max(gap, t - last); last = t; }, 5);
      await pause(50); gap = 0; press('bHint'); const began = busy(); while (busy()) await pause(5); await pause(20); clearInterval(timer);
      const got = glow();
      press('bHint'); __ant.tap(0); const dropped = !busy(); await pause(alone * 2);   // an answer for the old position never shows
      return { began, right: got === want, dropped, late: glow(), smooth: gap < alone / 3, gap, alone };
    });
    assert.deepStrictEqual([r.began, r.right, r.dropped, r.late, r.smooth], [true, true, true, -1, true], JSON.stringify(r));
  }],
  ['Hint in a lost position shows how many undos lead back, also without workers', { save: { dbg: FAST } }, async p => {
    const lost = async noWorker => {
      if (noWorker) window.Worker = function () { throw new Error('no workers here'); };
      const lostAt = s => __ant.A.status(s) === 'play' && AntEngine.solve(s).solvable === false; let n = 0;
      const taps = randomTaps('teapot', 5, s => { n = s.moves && lostAt(s) ? n + 1 : 0; return n === 2; });   // two taps past the last chance
      go('teapot'); for (const i of taps) await play(i);
      const bUndo = document.getElementById('bUndo'), bHint = document.getElementById('bHint');
      press('bHint'); const began = bHint.classList.contains('busy'); while (bHint.classList.contains('busy')) await pause(5);
      const undos = +bUndo.dataset.back; for (let i = 0; i < undos; i++) press('bUndo');
      return { began, undos, winnable: __ant.A.hint(__ant.state) >= 0, badge: bUndo.dataset.back || '' };
    };
    for (const noWorker of [false, true]) assert.deepStrictEqual(await p.evaluate(lost, noWorker), { began: true, undos: 2, winnable: true, badge: '' }, 'noWorker ' + noWorker);
  }],
  ['a damaged save costs only the damaged part', { save: { dbg: FAST } }, async p => {
    const start = async (game, stats) => {
      await p.evaluate(([g, s]) => { localStorage.setItem('antpixels.v1', g); localStorage.setItem('antpixels.stats', s); Storage.prototype.setItem = () => {}; }, [game, stats]);
      await p.again();
      return p.evaluate(() => { __ant.tap(0); return [__ant.state.moves, Object.keys(saved().done), __ant.view.slots.length]; });
    };
    const bad = [null, 7, 'x', [], {}, true];
    for (const all of ['', '{"done":{"app', 'null', '7', '"text"', '[]']) assert.deepStrictEqual(await start(all, all), [1, [], 5], all);
    for (const b of bad) {
      const game = { done: { apple: true }, mute: b, fast: b, last: b, group: b, game: b, dbg: b };
      assert.deepStrictEqual(await start(JSON.stringify(game), JSON.stringify({ counted: b, queue: b, session: b, open: b })), [1, ['apple'], 5], JSON.stringify(b));
      assert.deepStrictEqual(await start(JSON.stringify({ done: b, last: -1e9, game: { id: 'apple', stacks: b, run: b }, dbg: { walk: b } }), JSON.stringify({ queue: [b], session: { ms: b, last: b } })), [1, [], 5], JSON.stringify(b));
    }
  }],
  ['only the left mouse button plays a tile, and a finger does too', { save: { dbg: FAST } }, async p => {
    const at = await p.evaluate(() => { const L = __ant.L(), r = document.getElementById('cv').getBoundingClientRect(); return [r.left + L.kx + L.colW / 2, r.top + L.ky + L.tile / 2]; });
    const moves = () => p.evaluate(() => __ant.state.moves), out = [];
    for (const button of ['right', 'middle', 'left']) { await p.mouse.click(...at, { button }); out.push(await moves()); }
    await p.touchscreen.tap(...at); out.push(await moves());
    assert.deepStrictEqual(out, [0, 0, 1, 2]);
  }],
  ['a shared link has a title, a description and a picture', {}, async p => {
    const m = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[property], meta[name]')].map(e => [e.getAttribute('property') || e.name, e.content])));
    assert.ok(m['og:title'] && m['og:description'] && m.description && m['og:image:alt']);
    assert.deepStrictEqual([m['og:url'], m['twitter:card']], [LIVE, 'summary_large_image']);
    assert.ok(m['og:image'].startsWith(LIVE));   // a full address: apps do not accept a relative one
    const png = fs.readFileSync(path.join(__dirname, m['og:image'].slice(LIVE.length)));
    assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [+m['og:image:width'], +m['og:image:height']]);
    assert.ok(png.length < 300e3);   // some apps skip bigger pictures
  }],
  ['the offline copy clears its own old caches, leaves those of other sites, and works offline', {}, async () => {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
    const server = http.createServer((q, r) => {
      const f = path.join(__dirname, q.url === '/' ? 'index.html' : path.basename(q.url));
      if (!types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end();
      r.writeHead(200, { 'content-type': types[path.extname(f)], 'last-modified': 'Thu, 01 Oct 2026 12:34:56 GMT' }).end(fs.readFileSync(f));
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const ctx = await browser.newContext(), page = await ctx.newPage(), url = 'http://127.0.0.1:' + server.address().port + '/';
    try {
      await page.goto(url + 'manifest.webmanifest');   // same address, but the game has not started yet
      await page.evaluate(async () => { for (const n of ['antpixels-v0', 'another-site-v1']) await caches.open(n); });
      await page.goto(url);
      await page.waitForFunction(() => navigator.serviceWorker.controller);
      assert.deepStrictEqual(await page.evaluate(() => caches.keys()), ['another-site-v1', 'antpixels-v1']);
      server.closeAllConnections(); await new Promise(r => server.close(r));
      await page.reload(); assert.strictEqual(await page.evaluate(() => __ant.state.moves), 0);
      assert.strictEqual(await page.evaluate(() => { document.getElementById('lInfo').click(); return document.getElementById('iVersion').textContent; }), 'Version: 2026-10-01 12:34 UTC');
    } finally { await ctx.close(); server.close(); }
  }],
  ['the hint arrow comes to rest, and then nothing is drawn any more', { save: { dbg: FAST } }, async p => {
    const r = await p.evaluate(async () => {
      let frames = 0; const real = window.requestAnimationFrame;
      window.requestAnimationFrame = f => real(t => { frames++; f(t); });
      const count = async ms => { frames = 0; await pause(ms); return frames; };
      press('bHint'); while (document.getElementById('bHint').classList.contains('busy')) await pause(5);
      const moving = await count(1000); await pause(4500);
      return { moving, resting: await count(500), shown: __ant.hint >= 0 };
    });
    assert.ok(r.moving > 5, 'the arrow moves at first'); assert.deepStrictEqual([r.resting, r.shown], [0, true]);
  }],
  ['every puzzle name fits on small phones', {}, async p => {
    for (const font of ['', 'DejaVu Sans']) for (const width of [320, 360, 375, 390, 401, 412]) {   // the own font, and a wide one
      await p.setViewportSize({ width, height: 700 });
      const cut = await p.evaluate(font => {
        document.body.style.fontFamily = font; const out = [], el = document.getElementById('lvlName');
        for (const l of LEVELS) { go(l.id); if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight + 1) out.push(l.name); }
        return out;
      }, font);
      assert.deepStrictEqual(cut, [], 'cut off at ' + width + ' ' + font);
    }
  }],
  ['a progress code brings solved puzzles to another device', { save: { done: { apple: true, bunny: true, gone: true } } }, async p => {
    const code = await p.evaluate(async () => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('not allowed'));   // then the code is shown to copy by hand
      press('bLevels'); press('lKeep'); press('kCopy'); await pause(50); return document.getElementById('kCode').value;
    });
    assert.deepStrictEqual([code.split(':')[0], code.split(':')[1].split(',').sort()], ['AntPixels1', ['apple', 'bunny']]);
    const other = await open({ save: { done: { apple: true, pizza: true } } });
    const load = text => other.page.evaluate(async text => {
      document.getElementById('kCode').value = text; press('kLoad'); await pause(50);
      return [Object.keys(saved().done).sort().join(), document.getElementById('toast').textContent];
    }, text);
    await other.page.evaluate(() => { press('bLevels'); press('lKeep'); });
    for (const junk of ['', 'hello', 'AntPixels1', '{"done":{"cat":true}}', '<img src=x onerror=alert(1)>']) assert.strictEqual((await load(junk))[0], 'apple,pizza', junk);
    const [done, said] = await load('  ' + code + ',__proto__,constructor,nonsense\n');
    assert.strictEqual(done, 'apple,bunny,pizza'); assert.match(said, /\b1\b/);
    await other.close();
  }],
  ['Safari players with progress hear once that Safari can clear it, others do not', { save: { done: { apple: true } }, agent: SAFARI }, async p => {
    const warns = page => page.evaluate(() => { press('bLevels'); return document.getElementById('lWarn').offsetHeight > 0; });
    assert.strictEqual(await warns(p), true);
    assert.deepStrictEqual(await p.evaluate(() => { press('lWarn'); return [shown('ovKeep'), document.getElementById('kWarn').hidden]; }), [true, false]);
    await p.again(); assert.strictEqual(await warns(p), false);
    for (const o of [{ agent: SAFARI }, { save: { done: { apple: true } } }]) { const g = await open(o); assert.strictEqual(await warns(g.page), false); await g.close(); }
  }],
  ['the page only talks to itself and the counter', { refuses: true }, async p => {
    const r = await p.evaluate(async () => {
      const add = (tag, o) => document.body.appendChild(Object.assign(document.createElement(tag), o));
      await fetch('https://blocked.invalid/a').catch(() => {});
      add('script', { src: 'https://blocked.invalid/b.js' }); add('img', { src: 'https://blocked.invalid/c.png' }); add('iframe', { src: 'https://blocked.invalid/d' });
      add('form', { action: 'https://blocked.invalid/e', method: 'post' }).submit();
      await pause(300); return refused.map(x => x.split(' ')[0]).sort();
    });
    assert.deepStrictEqual(r, ['connect-src', 'form-action', 'frame-src', 'img-src', 'script-src-elem']);
  }],
  ['the About panel makes up no version when the site does not say when it was updated', {}, async p => {   // the offline test checks a real time
    assert.strictEqual(await p.evaluate(() => { press('bLevels'); press('lInfo'); return document.getElementById('iVersion').textContent; }), 'Version: unknown');
  }],
  ['the live site counts a win once', { human: true, save: { dbg: FAST } }, async (p, counts) => {
    await p.evaluate(async () => { await solve(); await pause(3500); });
    assert.strictEqual(counts.taken.filter(x => x === 'solved').length, 1);
    assert.strictEqual(counts.taken.filter(x => x === '/').length, 1);
  }]
];

(async () => {
  browser = await pw.chromium.launch().catch(() => pw.chromium.launch({ channel: 'chrome' }));   // no bundled browser: use the installed Chrome
  const todo = tests.filter(t => t[0].includes(process.argv[2] || '')), worker = async () => { while (todo.length) await test(...todo.shift()); };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close();
  console.log('\n' + passed + ' tests passed' + (process.exitCode ? ', some FAILED' : ''));
})().catch(e => { console.error(e); process.exit(1); });
