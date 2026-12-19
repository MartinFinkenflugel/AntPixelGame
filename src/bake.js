// usage: node bake.js <gameDir> -> prints JS defining window.LEVELS with solver-verified stacks
const path = require('path'), dir = process.argv[2];
const E = require(path.join(dir, 'engine.js')), { LEVELS } = require(path.join(dir, 'levels.js'));
const t0 = Date.now(), out = [], fails = [];
LEVELS.forEach((lv, i) => {
  const src = Object.assign({}, lv, { grid: lv.rows });
  try {
    const b = E.buildLevel(src, { seed: 1 + i * 7919 });
    out.push({ id: lv.id, name: lv.name, emoji: lv.emoji, palette: lv.palette, rows: lv.rows, stacks: b.stacks, meta: { difficulty: b.meta.difficulty, taps: b.meta.taps, blocks: b.meta.blocks, estSeconds: b.meta.estSeconds } });
  } catch (e) { fails.push(lv.id + ': ' + e.message); }
});
out.sort((a, b) => a.meta.difficulty - b.meta.difficulty || a.meta.blocks - b.meta.blocks);
console.error('baked', out.length, 'levels in', Date.now() - t0, 'ms', fails.length ? 'FAILED: ' + fails.join('; ') : '');
out.forEach(l => console.error(' ', l.emoji, l.id, JSON.stringify(l.meta)));
process.stdout.write('window.LEVELS = ' + JSON.stringify(out) + ';\n');
