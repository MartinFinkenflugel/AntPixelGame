// usage: node bake.js <gameDir> -> prints JS defining window.LEVELS with solver-verified stacks
// Pack 1 levels (no stacks) get stacks from the generator and are sorted easiest first.
// Levels that already carry stacks (pack 2, made by tools/hardgen.js) keep them, are
// re-verified with the solver, and follow pack 1 in the order they are listed.
const path = require('path'), dir = path.resolve(process.argv[2]);
const E = require(path.join(dir, 'engine.js')), { LEVELS } = require(path.join(dir, 'levels.js'));
const t0 = Date.now(), gen = [], fixed = [], fails = [];
const pub = (lv, stacks, meta) => ({ id: lv.id, name: lv.name, theme: lv.theme, palette: lv.palette, rows: lv.rows, stacks, meta });
LEVELS.forEach((lv, i) => {
  const src = Object.assign({}, lv, { grid: lv.rows });
  try {
    if (lv.stacks) {
      if (!lv.hard || typeof lv.hard.score !== 'number') throw new Error('no hard.score, so the level picker would list it as Easy');
      const st = E.createState(src, lv.stacks, { slots: 5 });
      const res = E.solve(st, { maxNodes: 200000 });
      if (!res.solvable) throw new Error('pre-baked stacks are not solvable with 5 slots');
      const p = E.parseLevel(src), taps = lv.stacks.reduce((a, s) => a + s.length, 0);
      fixed.push(pub(lv, lv.stacks, { difficulty: lv.hard.score, taps, blocks: p.blocks,
        estSeconds: Math.round(taps * 3 + p.blocks * 0.2), maxAnts: p.maxAnts }));
    } else {
      const b = E.buildLevel(src, { seed: 1 + i * 7919 });
      gen.push(pub(lv, b.stacks, { difficulty: b.meta.difficulty, taps: b.meta.taps, blocks: b.meta.blocks, estSeconds: b.meta.estSeconds }));
    }
  } catch (e) { fails.push(lv.id + ': ' + e.message); }
});
gen.sort((a, b) => a.meta.difficulty - b.meta.difficulty || a.meta.blocks - b.meta.blocks);
const out = gen.concat(fixed);
console.error('baked', out.length, 'levels in', Date.now() - t0, 'ms', fails.length ? 'FAILED: ' + fails.join('; ') : '');
out.forEach(l => console.error(' ', l.id, JSON.stringify(l.meta)));
process.stdout.write('window.LEVELS = ' + JSON.stringify(out) + ';\n');
