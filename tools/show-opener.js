// usage: node tools/show-opener.js [--write]
// Finds levels in levels.js that start blind (E.openerShown is false) and swaps one tile so that a big tile that
// can eat straight away is visible. If that makes the level easier or harder, it goes on swapping random pairs of
// tiles, always solvable and with the opener in sight, until the hardness H is back within CLOSE of what it was
// (300 must stay 300: that is the picker's Extreme group).
// --write updates `stacks` and `hard` in levels.js. Repeatable: the random swaps are seeded per level.
const path = require('path'), fs = require('fs'), os = require('os'), W = require('worker_threads');
const file = path.join(__dirname, '..', 'levels.js');
const E = require('../engine.js'), { LEVELS } = require(file), { greedy } = require('./greedy.js');
const CLOSE = 5, TRIES = 400, STARTS = 4;

function measure(st) {
  const randomFail = Math.round(100 * (1 - E.randomPlayouts(st, { playouts: 200 })));
  const greedyWins = greedy(st, 1), lookaheadWins = greedy(st, 2);
  return { score: randomFail + (greedyWins ? 0 : 100) + (lookaheadWins ? 0 : 100), randomFail, greedyWins, lookaheadWins };
}
function repair(lv, seed) {   // null = fine as it is
  const lvl = E.parseLevel(Object.assign({}, lv, { grid: lv.rows })), start = E.createState(lvl, lv.stacks);
  if (E.openerShown(start)) return null;
  const rate = stacks => {
    const st = E.createState(lvl, stacks);
    if (!E.openerShown(st) || !E.solve(st, { maxNodes: 20000 }).solvable) return null;
    const hard = measure(st);
    return { stacks, hard, off: Math.abs(hard.score - lv.hard.score) };
  };
  const first = E.showOpener(start, lv.stacks).map(o => Object.assign({ count: o.count }, rate(o.stacks))).filter(o => o.hard);
  first.sort((a, b) => a.off - b.off || b.count - a.count);
  if (!first.length) return { id: lv.id };
  const close = lv.hard.score === 300 ? 0 : CLOSE;
  const r = E.rng(seed), pick = n => Math.floor(r() * n);
  let best = first[0], tries = 0;
  for (let k = 0; k < STARTS && k < first.length && best.off > close; k++) {   // stuck? start over from the next swap
    let cur = first[k];
    for (let t = 0; t < TRIES && cur.off > close; t++, tries++) {
      const s = cur.stacks.map(x => x.slice()), a = pick(s.length), b = pick(s.length), i = pick(s[a].length), j = pick(s[b].length);
      if (s[a][i] === s[b][j]) continue;
      [s[a][i], s[b][j]] = [s[b][j], s[a][i]];
      const next = rate(s);
      if (next && next.off <= cur.off) cur = next;
    }
    if (cur.off < best.off) best = cur;
  }
  return { id: lv.id, was: lv.hard.score, stacks: best.stacks, hard: best.hard, tries };
}

if (!W.isMainThread) {
  W.parentPort.on('message', i => W.parentPort.postMessage({ i, res: repair(LEVELS[i], i + 1) }));
} else {
  const todo = LEVELS.map((lv, i) => i).filter(i => LEVELS[i].stacks), done = [];   // pack 1 gets stacks at build time
  let left = todo.length;
  const finish = () => {
    let src = fs.readFileSync(file, 'utf8'), n = 0;
    done.filter(Boolean).forEach(d => {
      n++;
      if (!d.stacks) { console.log(d.id.padEnd(14), 'NO SOLVABLE SWAP'); process.exitCode = 1; return; }
      console.log(d.id.padEnd(14), 'H', d.was, '->', d.hard.score, ' extra tries', d.tries);
      const at = src.indexOf('id: "' + d.id + '"'), from = src.indexOf('    stacks: ', at), to = src.indexOf('\n  },', from), h = d.hard;
      src = src.slice(0, from) + '    stacks: [' + d.stacks.map(s => '[' + s.map(t => '"' + t + '"').join(', ') + ']').join(', ') + '],\n' +
        `    hard: { score: ${h.score}, randomFail: ${h.randomFail}, greedyWins: ${h.greedyWins}, lookaheadWins: ${h.lookaheadWins} },` + src.slice(to);
    });
    console.log(n, 'levels started blind');
    if (process.argv.includes('--write')) fs.writeFileSync(file, src);
  };
  for (let k = 0; k < os.cpus().length; k++) {
    const w = new W.Worker(__filename), next = () => todo.length ? w.postMessage(todo.shift()) : w.terminate();
    w.on('message', m => { done[m.i] = m.res; next(); if (!--left) finish(); });
    w.on('error', e => { throw e; });
    next();
  }
}
