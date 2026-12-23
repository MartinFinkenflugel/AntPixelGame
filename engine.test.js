// Run: node engine.test.js
'use strict';
var assert = require('assert');
var E = require('./engine.js');

var passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e.stack || e)); process.exitCode = 1; }
}
// plays on one board: tap() returns the events, or null when the tap is not allowed
function start(level, opts) {
  var s = E.createState(level, null, opts);
  return {
    status: function () { return E.status(s); },
    view: function () { return E.view(s); },
    tap: function (i) {
      if (E.legalMoves(s).indexOf(i) < 0) return null;
      var r = E.applyMove(s, i); s = r.state; return r.events;
    },
    slots: function (n) { var ns = E.setSlotCount(s, n); s = ns || s; return !!ns; }   // false: a tile would drop out
  };
}
var PAL = { r: '#e53935', b: '#1e88e5', g: '#43a047', y: '#fdd835' };

test('1x1 board: one tap wins', function () {
  var g = start({ grid: ['r'], palette: PAL, stacks: [['r1']] });
  assert.strictEqual(g.status(), 'playing');
  var ev = g.tap(0);
  assert.deepStrictEqual(ev.map(function (e) { return e.type; }), ['place', 'eat', 'leave']);
  assert.strictEqual(g.status(), 'won');
});

test('rule 7: ants must match blocks', function () {
  assert.throws(function () { E.createState({ grid: ['rr'], palette: PAL }, [['r1']]); }, /2 blocks but 1 ants/);
  assert.throws(function () { E.createState({ grid: ['r'], palette: PAL }, [['r21']]); }, /1\.\.20/);
});

test('reach rule: centre block hidden until ring is eaten', function () {
  var lvl = { grid: ['bbb', 'brb', 'bbb'], palette: PAL };
  var s = E.createState(lvl, [['r1'], ['b8']]);
  assert.strictEqual(E.isReachable(s, 1, 1), false);
  assert.strictEqual(E.isReachable(s, 0, 0), true);
  var a = E.applyMove(s, 0);              // red waits in slot
  assert.strictEqual(a.state.remaining, 9);
  assert.strictEqual(a.state.slots[0].left, 1);
  var b = E.applyMove(a.state, 1);        // blue eats ring, red resumes
  var types = b.events.map(function (e) { return e.type; });
  assert.strictEqual(types.filter(function (t) { return t === 'eat'; }).length, 9);
  assert.strictEqual(E.status(b.state), 'won');
  // red (arrived first) eats only after blue exposed the centre
  var last = b.events.filter(function (e) { return e.type === 'eat'; }).pop();
  assert.deepStrictEqual([last.color, last.r, last.c], ['r', 1, 1]);
});

test('engine is pure: applyMove does not mutate input', function () {
  var s = E.createState({ grid: ['rb'], palette: PAL }, [['r1', 'b1']]);
  var before = JSON.stringify(E.view(s));
  E.applyMove(s, 0);
  assert.strictEqual(JSON.stringify(E.view(s)), before);
});

test('partial eating: tile eats only its count, bottom row first', function () {
  var s = E.createState({ grid: ['rrr', 'rrr'], palette: PAL }, [['r2', 'r4']]);
  var a = E.applyMove(s, 0);
  assert.strictEqual(a.state.remaining, 4);
  var eats = a.events.filter(function (e) { return e.type === 'eat'; });
  assert.deepStrictEqual(eats.map(function (e) { return [e.r, e.c]; }), [[1, 0], [1, 1]]);
  assert.strictEqual(a.state.slots[0], null);  // left its slot
});

test('stuck: one slot clogged by a waiting tile', function () {
  var lvl = { grid: ['bbb', 'brb', 'bbb'], palette: PAL };
  var s = E.createState(lvl, [['r1', 'b8']], { slots: 1 });
  var a = E.applyMove(s, 0).state;
  assert.strictEqual(E.status(a), 'stuck');
  assert.strictEqual(E.solve(s).solvable, false);
  assert.strictEqual(E.solve(E.createState(lvl, [['r1', 'b8']], { slots: 2 })).solvable, true);
});

test('an extra slot gets a stuck game going again', function () {
  var g = start({ grid: ['bbb', 'brb', 'bbb'], palette: PAL, stacks: [['r1', 'b8']] }, { slots: 1 });
  g.tap(0);
  assert.strictEqual(g.status(), 'stuck');
  assert.strictEqual(g.tap(0), null);          // no free slot
  assert.ok(g.slots(2));
  assert.strictEqual(g.status(), 'playing');
  assert.strictEqual(g.tap(5), null);          // no such stack
  assert.ok(g.slots(1) && g.slots(2));         // one waiting tile fits in one slot
  g.tap(0);
  assert.strictEqual(g.status(), 'won');
});

test('a slot cannot go while its tile has nowhere else to wait', function () {
  var g = start({ grid: ['bbbbb', 'brbyb', 'bbbbb'], palette: PAL, stacks: [['r1'], ['y1'], ['b13']] }, { slots: 2 });
  g.tap(0); g.tap(1);                        // red and yellow both wait
  assert.strictEqual(g.status(), 'stuck');
  assert.strictEqual(g.slots(1), false);
  assert.strictEqual(g.view().slots.length, 2);
});

test('waiting tile resumes later and multiple colours chain', function () {
  // y hidden behind r which is hidden behind b
  var lvl = { grid: ['bbbbb', 'brrrb', 'bryrb', 'brrrb', 'bbbbb'], palette: PAL };
  var s = E.createState(lvl, [['y1', 'r8'], ['b16']]);
  var a = E.applyMove(s, 0).state;      // y waits
  var b = E.applyMove(a, 0).state;      // r waits
  assert.strictEqual(b.remaining, 25);
  var c = E.applyMove(b, 1);            // b eats ring -> r eats -> y eats
  assert.strictEqual(E.status(c.state), 'won');
});

test('hint skips tiles that would only wait in a slot', function () {
  // red is walled in by blue: tapping red first is winnable but useless
  var s = E.createState({ grid: ['bbb', 'brb', 'bbb', 'ggg'], palette: { b: '#00f', r: '#f00', g: '#0f0' },
    stacks: [['r1'], ['b8'], ['g3']] });
  assert.notStrictEqual(E.hint(s), 0);
  // the outline is at the bottom of the second stack: go straight for it
  s = E.createState({ grid: ['kkkk', 'kryk', 'kkkk'], palette: { k: '#000', r: '#f00', y: '#ff0' },
    stacks: [['r1'], ['y1', 'k10']] });
  assert.strictEqual(E.hint(s), 1);
  assert.strictEqual(E.hint(E.applyMove(s, 1).state), 1);
});

test('solver finds a line and hint is its first move', function () {
  // 3 slots; three waiting tiles before blue would clog them
  var lvl = { grid: ['bbbb', 'brgb', 'bbbb'], palette: PAL };
  var stacks = [['r1', 'g1'], ['b10']];
  var s = E.createState(lvl, stacks, { slots: 1 });
  var res = E.solve(s);
  assert.strictEqual(res.solvable, true);
  assert.deepStrictEqual(res.moves, [1, 0, 0]);
  assert.strictEqual(E.hint(s), 1);
  // replay the solution
  var st = s; res.moves.forEach(function (m) { st = E.applyMove(st, m).state; });
  assert.strictEqual(E.status(st), 'won');
  // hint on a doomed state is -1
  var doomed = E.applyMove(s, 0).state;
  assert.strictEqual(E.hint(doomed), -1);
});

test('view() snapshot shape', function () {
  var v = E.view(E.createState({ grid: ['r.', 'bb'], palette: PAL }, [['r1', 'b2']]));
  assert.deepStrictEqual(v.cells, [['r', null], ['b', 'b']]);
  assert.deepStrictEqual(v.stacks[0].map(function (t) { return t.color + t.count; }), ['r1', 'b2']);
  assert.strictEqual(v.slots.length, 5);
  assert.strictEqual(v.status, 'playing');
});

var HEART = {
  id: 'heart', name: 'Heart',
  grid: [
    '.rr..rr.',
    'rwrrrrrr',
    'rwrrrrrr',
    'rrrrrrrr',
    '.rrrrrr.',
    '..rrrr..',
    '...rr...',
    '........'],
  palette: { r: '#e53935', w: '#ffffff' }
};
var MUSHROOM = {
  id: 'mushroom',
  grid: [
    '....rrrrrr....',
    '..rrwwrrrrrr..',
    '.rrwwwwrrwwrr.',
    '.rrrwwrrwwwwr.',
    'rrrrrrrrrwwrrr',
    'rwwrrrrrrrrwwr',
    'rwwwrrrrrrwwwr',
    'rrwrrrrrrrrwrr',
    '.rrrkkkkkkrrr.',
    '...kwwwwwwk...',
    '...kwkwwkwk...',
    '...kwkwwkwk...',
    '...kwwwwwwk...',
    '....kkkkkk....'],
  palette: { r: '#d32f2f', w: '#fafafa', k: '#3e2723' }
};

test('generator: heart, tiles 1..20, sums match, solvable, deterministic', function () {
  var a = E.generateTiles(HEART, { seed: 42 });
  var b = E.generateTiles(HEART, { seed: 42 });
  assert.ok(a.ok, a.reason);
  assert.deepStrictEqual(a.stacks, b.stacks);
  assert.ok(a.stacks.length >= 3 || a.taps < 3);
  var sums = {};
  a.stacks.forEach(function (st) { st.forEach(function (t) {
    var n = +t.slice(1); assert.ok(n >= 1 && n <= 20); sums[t[0]] = (sums[t[0]] || 0) + n;
  }); });
  assert.deepStrictEqual(sums, { r: 38, w: 2 });
  assert.ok(a.taps <= 25 && a.estSeconds <= 180);
  var st = E.createState(HEART, a.stacks);
  a.solution.forEach(function (m) { st = E.applyMove(st, m).state; });
  assert.strictEqual(E.status(st), 'won');
});

test('generator: 14x14 mushroom within budget and fast', function () {
  var t0 = Date.now();
  var lvl = E.buildLevel(MUSHROOM, { seed: 7 });
  var ms = Date.now() - t0;
  console.log('     mushroom: ' + lvl.meta.blocks + ' blocks, ' + lvl.meta.taps + ' taps, stacks ' +
    lvl.stacks.length + ', difficulty ' + lvl.meta.difficulty + ', est ' + lvl.meta.estSeconds + 's, built in ' + ms + 'ms');
  var g = start(lvl);
  lvl.meta.solution.forEach(function (m) { assert.ok(g.tap(m)); });
  assert.strictEqual(g.status(), 'won');
});

test('generator: rejects boards over budget', function () {
  var big = { grid: [], palette: { r: '#f00' } };
  for (var i = 0; i < 30; i++) big.grid.push('rrrrrrrrrrrrrrrrrrrr');
  var res = E.generateTiles(big);
  assert.strictEqual(res.ok, false);
  assert.throws(function () { E.buildLevel(big); });
});

test('tile cap is 10% of blocks for big pictures, 20 for small', function () {
  var row = new Array(31).join('r'), big = { grid: new Array(31).join(row + '\n').trim(), palette: { r: '#f00' } };
  assert.strictEqual(E.parseLevel(big).maxAnts, 90);
  assert.strictEqual(E.parseLevel({ grid: ['rr', 'rr'], palette: { r: '#f00' } }).maxAnts, 20);
  assert.ok(E.createState(big, [['r90'], ['r90'], ['r90'], ['r90'], ['r90'], ['r90'], ['r90'], ['r90'], ['r90'], ['r90']]));
});

test('lowest tile sends its ants first', function () {
  var g = start({ grid: ['bbbbb', 'brrrb', 'bbbbb'], palette: PAL, stacks: [['r2'], ['r1'], ['b12']] });
  g.tap(0); g.tap(1);                       // both red tiles wait: the red blocks are walled in
  var reds = g.tap(2).filter(function (e) { return e.type === 'eat' && e.color === 'r'; });
  assert.strictEqual(reds.length, 3);
  assert.strictEqual(reds[0].slot, 1);      // the 1 eats before the 2 that was placed earlier
  assert.strictEqual(g.status(), 'won');
});

test('walled-in empty pocket is not open space', function () {
  // the yellow block sits above a pocket enclosed by red, like the gap between a balloon's ropes
  var lv = { grid: ['rrrrr', 'rryrr', 'rr.rr', 'rrrrr'], palette: { r: '#f00', y: '#ff0' } };
  var g = start(Object.assign({ stacks: [['y1'], ['r18']] }, lv));
  assert.strictEqual(g.tap(0).filter(function (e) { return e.type === 'eat'; }).length, 0);
  assert.strictEqual(g.view().cells[2][2], null);
  var ev = g.tap(1).filter(function (e) { return e.type === 'eat'; });
  assert.strictEqual(ev.length, 19);         // red opens the way, then the yellow ant eats
  assert.strictEqual(g.status(), 'won');
});

test('opener in sight: a big tile that can eat now must be visible', function () {
  var lv = { grid: ['bbbbb', 'brrrb', 'bbbbb'], palette: PAL };
  var shown = function (stacks) { return E.openerShown(E.createState(lv, stacks)); };
  assert.strictEqual(shown([['r1', 'b12'], ['r2']]), true);           // second tile is visible too
  assert.strictEqual(shown([['r1', 'r1', 'b12'], ['r1']]), false);    // third tile is not
  assert.strictEqual(shown([['b1', 'r1', 'b11'], ['r2']]), false);    // a b1 hardly opens anything
  var blind = [['r1', 'r1', 'b12'], ['r1']], fixes = E.showOpener(E.createState(lv, blind), blind);
  assert.strictEqual(fixes.length, 3);
  fixes.forEach(function (f) { assert.ok(shown(f.stacks)); });
});

// How different two colours look (CIEDE2000): 0 = the same, about 10 = a shade of the same colour, 100 = black and white.
function difference(hex1, hex2) {
  var rad = Math.PI / 180, lab = function (hex) {
    var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    var f = function (x, y, z, white) { var t = (x * c[0] + y * c[1] + z * c[2]) / white; return t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116; };
    var X = f(0.4124564, 0.3575761, 0.1804375, 0.95047), Y = f(0.2126729, 0.7151522, 0.072175, 1), Z = f(0.0193339, 0.119192, 0.9503041, 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  };
  var p = lab(hex1), q = lab(hex2), pow7 = function (c) { return Math.sqrt(Math.pow(c, 7) / (Math.pow(c, 7) + Math.pow(25, 7))); };
  var g = 1.5 - 0.5 * pow7((Math.hypot(p[1], p[2]) + Math.hypot(q[1], q[2])) / 2);
  var c1 = Math.hypot(p[1] * g, p[2]), c2 = Math.hypot(q[1] * g, q[2]), grey = !c1 || !c2;
  var h1 = (Math.atan2(p[2], p[1] * g) / rad + 360) % 360, h2 = (Math.atan2(q[2], q[1] * g) / rad + 360) % 360;
  var dh = grey ? 0 : ((h2 - h1 + 540) % 360) - 180, h = grey ? (c1 ? h1 : h2) : (h1 + dh / 2 + 360) % 360, l = (p[0] + q[0]) / 2, c = (c1 + c2) / 2;
  var cos = function (a) { return Math.cos(a * rad); };
  var t = 1 - 0.17 * cos(h - 30) + 0.24 * cos(2 * h) + 0.32 * cos(3 * h + 6) - 0.2 * cos(4 * h - 63);
  var dL = (q[0] - p[0]) / (1 + 0.015 * Math.pow(l - 50, 2) / Math.sqrt(20 + Math.pow(l - 50, 2)));
  var dC = (c2 - c1) / (1 + 0.045 * c), dH = 2 * Math.sqrt(c1 * c2) * Math.sin(dh / 2 * rad) / (1 + 0.015 * c * t);
  var turn = -2 * pow7(c) * Math.sin(60 * rad * Math.exp(-Math.pow((h - 275) / 25, 2)));
  return Math.sqrt(dL * dL + dC * dC + dH * dH + turn * dC * dH);
}

test('the colours of one picture are easy to tell apart', function () {
  assert.strictEqual(difference('#123456', '#123456'), 0);
  assert.strictEqual(Math.round(difference('#000000', '#ffffff')), 100);
  var alike = [];
  require('./levels.js').LEVELS.forEach(function (lv) {
    var used = Object.keys(lv.palette).filter(function (k) { return lv.rows.some(function (r) { return r.indexOf(k) >= 0; }); });
    used.forEach(function (a, i) {
      used.slice(i + 1).forEach(function (b) {
        var d = difference(lv.palette[a], lv.palette[b]);
        if (d < 12) alike.push(lv.id + ': ' + a + ' ' + lv.palette[a] + ' and ' + b + ' ' + lv.palette[b] + ' differ by ' + d.toFixed(1) + ', at least 12 is needed');
      });
    });
  });
  assert.deepStrictEqual(alike, []);
});

test('no level starts blind', function () {
  require('./levels.js').LEVELS.forEach(function (lv, i) {
    var l = Object.assign({}, lv, { grid: lv.rows });
    if (!l.stacks) l = E.buildLevel(l, { seed: 1 + i * 7919 });       // pack 1, as in src/bake.js
    assert.ok(E.openerShown(E.createState(l)), lv.id + ' starts blind');
  });
});

console.log('\n' + passed + ' tests passed' + (process.exitCode ? ', some FAILED' : ''));
