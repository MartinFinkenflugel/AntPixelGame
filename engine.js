/*
 * engine.js : Ant Pixel Game engine, solver and tile generator.
 * Vanilla JS, no dependencies, no DOM. Paste inside a <script> in index.html
 * (exposes window.AntEngine) or require() it in Node (module.exports).
 *
 * ============================================================================
 * LEVEL FORMAT
 * ----------------------------------------------------------------------------
 *   {
 *     id: 'apple', name: 'Apple',               // optional
 *     grid: ['..rr..', '.rrrr.', ...],          // rows (key 'rows' also accepted); '.' = empty
 *     palette: { r: '#e53935', g: '#43a047' },  // char -> hex
 *     stacks: [['r5','g3'], ['r12'], ...]        // optional (baked by the generator)
 *   }
 *   - grid may also be one string with newline-separated rows.
 *   - stacks: 3-4 stacks, each listed TOP FIRST (index 0 is the tappable tile,
 *     index 1 is the peekable tile below). A tile is 'r5' (colour char + ant
 *     count 1..maxAnts) or {color:'r', count:5}. maxAnts = level.maxAnts, or
 *     10% of the picture's blocks, but at least 20.
 *   - Rule 7: per colour, the ants in all tiles must equal the blocks on the
 *     grid. createState() throws if they do not.
 *
 * RULES (as implemented)
 * ----------------------------------------------------------------------------
 *   - A block is reachable if any of its 4 sides touches the board edge or an
 *     empty cell ('.' or already eaten) that is connected to the outside.
 *     An empty pocket walled in by blocks only opens up once a block around
 *     it has been eaten.
 *   - Tapping a stack moves its top tile into the first free slot (5 slots,
 *     6 with the extra-slot toggle). Its ants then eat reachable blocks of
 *     their colour, one block per ant.
 *   - Resolution: slots are served lowest number first (fewest ants still
 *     hungry; ties in arrival order); each tile eats as many
 *     blocks as it can, then the next tile eats; this repeats until nothing
 *     changes (eating one colour can expose blocks for a waiting tile).
 *     A tile whose ants have all eaten leaves its slot (slot becomes null;
 *     other tiles do NOT shift).
 *   - Which block an ant eats is fixed: the reachable block of that colour
 *     that comes first in "eat order" = (depth from open space in the
 *     original picture, then bottom row first, then left column first).
 *     So the game is fully deterministic.
 *   - won: board empty. stuck: not won and no legal move (all slots full, or
 *     no tiles left).
 *
 * PUBLIC API  (AntEngine.*)
 * ----------------------------------------------------------------------------
 *  Playing (what the UI needs):
 *   createGame(level, opts?) -> game          opts: {slots:5, stacks?}
 *     game.state                current immutable state
 *     game.view()               plain snapshot for rendering, see view()
 *     game.status()             'playing' | 'won' | 'stuck'
 *     game.canTap(stackIdx)     bool
 *     game.tap(stackIdx)        -> events[] (or null if illegal). See EVENTS.
 *     game.undo()               -> bool  (unlimited)
 *     game.canUndo()            -> bool
 *     game.restart()            back to start (keeps extra-slot setting)
 *     game.hint(opts?)          -> stack index of the first move of the winning
 *                                  line that eats soonest, or -1 if no win is possible from here
 *                                  (suggest Undo). opts: {maxNodes}
 *     game.setExtraSlot(on)     -> bool (false if turning off would drop a
 *                                  slotted tile)
 *     game.extraSlot            bool
 *
 *  Pure functions (engine state is never mutated):
 *   parseLevel(level)            -> parsed level (w,h,cells,colors,hex,counts,...)
 *   createState(level, stacks?, {slots}) -> state
 *   legalMoves(state)            -> [stackIdx,...]
 *   applyMove(state, stackIdx)   -> {state, events}
 *   status(state)                -> 'playing' | 'won' | 'stuck'
 *   isReachable(state, r, c)     -> bool
 *   setSlotCount(state, n)       -> new state, or null if not possible
 *   view(state)                  -> {
 *        w, h,
 *        cells: [[char|null]] (rows; char = palette key, null = empty),
 *        palette: {char: hex},
 *        stacks: [[{id,color,count}, ...] top first, remaining tiles only],
 *        slots:  [null | {id,color,count,left}],  // left = ants still hungry
 *        remaining, moves, status }
 *
 *  Solver:
 *   solve(state, {maxNodes=200000}) -> {solvable:true|false|null, moves:[stackIdx],
 *                                       nodes, deadEnds}   (null = gave up)
 *   hint(state, opts)            -> stackIdx or -1 (winning line that eats soonest)
 *   randomPlayouts(state, {playouts=200, seed=1}) -> win rate 0..1
 *
 *   openerShown(state)           -> bool: one of the visible tiles (top two of each stack)
 *                                   can eat right now and is a big one: at least half
 *                                   the biggest such tile anywhere in the stacks
 *   showOpener(state, stacks)    -> [{stacks, count, pos}]: the layouts one swap away that
 *                                   put a big opener in sight (solvability not checked)
 *
 *  Level pipeline:
 *   generateTiles(level, opts)   -> result (see below)
 *       opts: seed=1, stacks (3|4, default 3 if <=12 tiles else 4), slots=5,
 *             maxTaps=25, maxAttempts=300, candidates=6 (16 with target),
 *             target (0..100 desired difficulty score; default: easiest),
 *             playouts=200, maxNodes=100000,
 *             opener=false (true: swap a tile when no big opener is in sight),
 *             thinkSecPerTap=3, animSecPerBlock=0.35, budgetSec=180
 *       result: {ok, reason?, stacks:[['r5',...],...], solution:[stackIdx],
 *                taps, blocks, difficulty:{score 0..100, winRate, deadEndRatio},
 *                estSeconds, attempts, candidates}
 *   buildLevel(level, opts)      -> level copy with .stacks and .meta, throws if
 *                                   no solvable in-budget layout is found
 *   buildLevels(levels, opts)    -> levels sorted easiest first (opts.seed is
 *                                   offset per level)
 *   rng(seed)                    -> deterministic () => [0,1)
 *
 * EVENTS (returned by tap / applyMove, in order, for animation)
 * ----------------------------------------------------------------------------
 *   {type:'place', stack, slot, id, color, count}
 *   {type:'eat',   slot, id, color, r, c, ant}   // ant = 0..count-1
 *   {type:'leave', slot, id}
 *   then the UI checks game.status() for win / stuck.
 * ============================================================================
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AntEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EMPTY = 255;
  // An empty cell walled in by blocks (a pocket, like the space between a balloon's ropes)
  // is not open space: ants cannot walk there until a block next to it is eaten from outside.
  var HOLE = 254;
  var MAX_ANTS = 20;
  var DEFAULT_SLOTS = 5;

  // ---------------------------------------------------------------- utils --
  function rng(seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randInt(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  function shuffle(arr, r) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // --------------------------------------------------------------- levels --
  function parseLevel(level) {
    if (level && level._parsed) return level;
    var grid = level.grid || level.rows;
    if (typeof grid === 'string') grid = grid.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    var palette = level.palette || {};
    var h = grid.length, w = 0;
    grid.forEach(function (row) { if (row.length > w) w = row.length; });
    if (!h || !w) throw new Error('Level has an empty grid');

    var used = {};
    grid.forEach(function (row) {
      for (var c = 0; c < row.length; c++) {
        var ch = row[c];
        if (ch === '.' || ch === ' ') continue;
        if (!(ch in palette)) throw new Error('Colour "' + ch + '" is not in the palette');
        used[ch] = true;
      }
    });
    var colors = Object.keys(palette).filter(function (k) { return used[k]; });
    if (colors.length > 254) throw new Error('Too many colours');
    var cidx = {}; colors.forEach(function (ch, i) { cidx[ch] = i; });

    var cells = new Uint8Array(w * h).fill(EMPTY);
    var counts = colors.map(function () { return 0; });
    for (var r = 0; r < h; r++) {
      for (var c = 0; c < w; c++) {
        var ch = grid[r][c];
        if (ch === undefined || ch === '.' || ch === ' ') continue;
        cells[r * w + c] = cidx[ch];
        counts[cidx[ch]]++;
      }
    }

    // empty cells not connected to the board edge are pockets (HOLE), not open space
    var outside = [];
    for (var i = 0; i < w * h; i++) {
      if (cells[i] !== EMPTY) continue;
      var er = (i / w) | 0, ec = i % w;
      if (er === 0 || ec === 0 || er === h - 1 || ec === w - 1) outside.push(i);
      cells[i] = HOLE;
    }
    outside.forEach(function (i) { if (cells[i] === HOLE) openPocket(cells, w, h, i); });

    // depth = BFS distance from open space (edge or empty cell)
    var depth = new Int32Array(w * h).fill(-1), queue = [];
    for (i = 0; i < w * h; i++) {
      if (cells[i] === EMPTY) { depth[i] = 0; continue; }
      if (cells[i] === HOLE) continue;
      var rr = (i / w) | 0, cc = i % w;
      if (openSide(cells, w, h, rr, cc)) { depth[i] = 1; queue.push(i); }
    }
    for (var q = 0; q < queue.length; q++) {
      var j = queue[q], jr = (j / w) | 0, jc = j % w;
      var nb = [[jr - 1, jc], [jr + 1, jc], [jr, jc - 1], [jr, jc + 1]];
      for (var k = 0; k < 4; k++) {
        var nr = nb[k][0], nc = nb[k][1];
        if (nr < 0 || nc < 0 || nr >= h || nc >= w) continue;
        var n = nr * w + nc;
        if (depth[n] === -1) { depth[n] = depth[j] + 1; queue.push(n); }
      }
    }
    var order = [];
    for (i = 0; i < w * h; i++) if (cells[i] !== EMPTY && cells[i] !== HOLE) order.push(i);
    order.sort(function (a, b) {
      if (depth[a] !== depth[b]) return depth[a] - depth[b];
      var ra = (a / w) | 0, rb = (b / w) | 0;
      if (ra !== rb) return rb - ra;          // bottom row first
      return (a % w) - (b % w);               // then left first
    });
    var byColor = colors.map(function () { return []; });
    order.forEach(function (idx) { byColor[cells[idx]].push(idx); });
    // how buried each colour is (mean depth), used to make harder layouts
    var maxD = 1;
    order.forEach(function (idx) { if (depth[idx] > maxD) maxD = depth[idx]; });
    var colorDepth = byColor.map(function (list) {
      var sum = 0; list.forEach(function (idx) { sum += depth[idx]; });
      return sum / list.length / maxD;
    });

    return {
      _parsed: true,
      id: level.id, name: level.name,
      w: w, h: h, cells: cells, colors: colors,
      hex: colors.map(function (ch) { return palette[ch]; }),
      palette: palette, counts: counts, byColor: byColor, colorDepth: colorDepth,
      blocks: order.length, cidx: cidx, stacks: level.stacks,
      maxAnts: maxAntsFor(level, order.length)
    };
  }

  // Biggest tile: level.maxAnts if given, else 10% of the picture's blocks,
  // but never below MAX_ANTS (20), so small pictures keep the old cap.
  function maxAntsFor(level, blocks) {
    if (level.maxAnts) return level.maxAnts;
    return Math.max(MAX_ANTS, Math.round(blocks * 0.1));
  }

  // flood-fill: cell i becomes open space, and so does every pocket cell connected to it
  function openPocket(board, w, h, i) {
    var stack = [i];
    board[i] = EMPTY;
    while (stack.length) {
      var j = stack.pop(), r = (j / w) | 0, c = j % w;
      if (r > 0 && board[j - w] === HOLE) { board[j - w] = EMPTY; stack.push(j - w); }
      if (r < h - 1 && board[j + w] === HOLE) { board[j + w] = EMPTY; stack.push(j + w); }
      if (c > 0 && board[j - 1] === HOLE) { board[j - 1] = EMPTY; stack.push(j - 1); }
      if (c < w - 1 && board[j + 1] === HOLE) { board[j + 1] = EMPTY; stack.push(j + 1); }
    }
  }

  function openSide(board, w, h, r, c) {
    if (r === 0 || c === 0 || r === h - 1 || c === w - 1) return true;
    var i = r * w + c;
    return board[i - w] === EMPTY || board[i + w] === EMPTY ||
           board[i - 1] === EMPTY || board[i + 1] === EMPTY;
  }

  function parseTile(t, lv) {
    var ch, n;
    if (typeof t === 'string') { ch = t[0]; n = parseInt(t.slice(1), 10); }
    else { ch = t.color; n = t.count; }
    if (!(ch in lv.cidx)) throw new Error('Tile colour "' + ch + '" is not on the board');
    if (!(n >= 1 && n <= lv.maxAnts) || n !== Math.floor(n)) throw new Error('Tile count must be 1..' + lv.maxAnts + ', got ' + n);
    return { color: lv.cidx[ch], count: n };
  }

  // ---------------------------------------------------------------- state --
  function createState(level, stacks, opts) {
    opts = opts || {};
    var lv = parseLevel(level);
    stacks = stacks || lv.stacks || level.stacks;
    if (!stacks || !stacks.length) throw new Error('Level has no stacks; run generateTiles first');
    var tiles = [], stackIds = [], ants = lv.counts.map(function () { return 0; });
    stacks.forEach(function (st) {
      var ids = [];
      st.forEach(function (t) {
        var tile = parseTile(t, lv);
        tile.id = tiles.length;
        tiles.push(tile); ids.push(tile.id);
        ants[tile.color] += tile.count;
      });
      stackIds.push(ids);
    });
    ants.forEach(function (n, ci) {
      if (n !== lv.counts[ci]) throw new Error('Colour "' + lv.colors[ci] + '" has ' + lv.counts[ci] + ' blocks but ' + n + ' ants');
    });
    var slots = opts.slots || DEFAULT_SLOTS, sl = [];
    for (var i = 0; i < slots; i++) sl.push(null);
    return {
      lv: lv, tiles: tiles, stacks: stackIds,
      board: lv.cells.slice(), tops: stackIds.map(function () { return 0; }),
      slots: sl, seq: 0, moves: 0, remaining: lv.blocks
    };
  }

  function clone(s) {
    return {
      lv: s.lv, tiles: s.tiles, stacks: s.stacks,
      board: s.board.slice(), tops: s.tops.slice(),
      slots: s.slots.map(function (x) { return x && { tile: x.tile, left: x.left, seq: x.seq }; }),
      seq: s.seq, moves: s.moves, remaining: s.remaining
    };
  }

  function freeSlot(s) {
    for (var i = 0; i < s.slots.length; i++) if (!s.slots[i]) return i;
    return -1;
  }

  function legalMoves(s) {
    if (s.remaining === 0 || freeSlot(s) < 0) return [];
    var m = [];
    for (var i = 0; i < s.stacks.length; i++) if (s.tops[i] < s.stacks[i].length) m.push(i);
    return m;
  }

  function status(s) {
    if (s.remaining === 0) return 'won';
    return legalMoves(s).length ? 'playing' : 'stuck';
  }

  function findFood(s, color) {
    var list = s.lv.byColor[color], b = s.board, w = s.lv.w, h = s.lv.h;
    for (var k = 0; k < list.length; k++) {
      var i = list[k];
      if (b[i] === color && openSide(b, w, h, (i / w) | 0, i % w)) return i;
    }
    return -1;
  }

  // mutates s (a fresh clone); appends to events if given
  function resolve(s, events) {
    var w = s.lv.w, progress = true;
    while (progress) {
      progress = false;
      var order = [];
      for (var k = 0; k < s.slots.length; k++) if (s.slots[k]) order.push(k);
      // lowest number first (fewest hungry ants), so small tiles clear their slot first; ties by arrival
      order.sort(function (a, b) { return s.slots[a].left - s.slots[b].left || s.slots[a].seq - s.slots[b].seq; });
      for (var o = 0; o < order.length; o++) {
        var si = order[o], sl = s.slots[si], tile = s.tiles[sl.tile];
        while (sl.left > 0) {
          var i = findFood(s, tile.color);
          if (i < 0) break;
          openPocket(s.board, w, s.lv.h, i); sl.left--; s.remaining--; progress = true;
          if (events) events.push({ type: 'eat', slot: si, id: tile.id, color: s.lv.colors[tile.color],
            r: (i / w) | 0, c: i % w, ant: tile.count - sl.left - 1 });
        }
        if (sl.left === 0) {
          s.slots[si] = null;
          if (events) events.push({ type: 'leave', slot: si, id: tile.id });
        }
      }
    }
  }

  function applyMove(s, stackIdx, noEvents) {
    if (legalMoves(s).indexOf(stackIdx) < 0) throw new Error('Illegal move: stack ' + stackIdx);
    var ns = clone(s), events = noEvents ? null : [];
    var id = ns.stacks[stackIdx][ns.tops[stackIdx]++], tile = ns.tiles[id];
    var slot = freeSlot(ns);
    ns.slots[slot] = { tile: id, left: tile.count, seq: ns.seq++ };
    if (events) events.push({ type: 'place', stack: stackIdx, slot: slot, id: id,
      color: ns.lv.colors[tile.color], count: tile.count });
    resolve(ns, events);
    ns.moves++;
    return { state: ns, events: events || [] };
  }

  function isReachable(s, r, c) {
    var i = r * s.lv.w + c;
    return s.board[i] !== EMPTY && s.board[i] !== HOLE && openSide(s.board, s.lv.w, s.lv.h, r, c);
  }

  function setSlotCount(s, n) {
    var occupied = s.slots.filter(Boolean);
    if (occupied.length > n) return null;
    var ns = clone(s), sl = ns.slots.slice(0, n);
    while (sl.length < n) sl.push(null);
    // move tiles from dropped slots into free ones
    ns.slots.slice(n).forEach(function (x) { if (x) sl[sl.indexOf(null)] = x; });
    ns.slots = sl;
    return ns;
  }

  function tileView(s, id) {
    var t = s.tiles[id];
    return { id: id, color: s.lv.colors[t.color], count: t.count };
  }

  function view(s) {
    var lv = s.lv, cells = [];
    for (var r = 0; r < lv.h; r++) {
      var row = [];
      for (var c = 0; c < lv.w; c++) {
        var v = s.board[r * lv.w + c];
        row.push(v === EMPTY || v === HOLE ? null : lv.colors[v]);
      }
      cells.push(row);
    }
    var pal = {}; lv.colors.forEach(function (ch, i) { pal[ch] = lv.hex[i]; });
    return {
      w: lv.w, h: lv.h, cells: cells, palette: pal,
      stacks: s.stacks.map(function (ids, i) {
        return ids.slice(s.tops[i]).map(function (id) { return tileView(s, id); });
      }),
      slots: s.slots.map(function (x) {
        if (!x) return null;
        var v = tileView(s, x.tile); v.left = x.left; return v;
      }),
      remaining: s.remaining, moves: s.moves, status: status(s)
    };
  }

  // --------------------------------------------------------------- solver --
  function stateKey(s) {
    var parts = s.tops.join(',') + '|';
    var sl = [];
    for (var i = 0; i < s.slots.length; i++) {
      var x = s.slots[i];
      if (x) sl.push(x.seq + ':' + x.tile + ':' + x.left);
    }
    // seq values differ between paths; normalise to relative order
    sl.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
    parts += sl.map(function (p) { return p.slice(p.indexOf(':') + 1); }).join(',');
    parts += '|' + s.slots.length + '|';
    return parts + String.fromCharCode.apply(null, s.board);
  }

  function solve(s, opts) {
    opts = opts || {};
    var maxNodes = opts.maxNodes || 200000;
    var failed = new Set(), nodes = 0, deadEnds = 0, aborted = false, path = [];

    function children(st) {
      return legalMoves(st).map(function (m) {
        var ns = applyMove(st, m, true).state;
        var free = 0;
        for (var i = 0; i < ns.slots.length; i++) if (!ns.slots[i]) free++;
        return { m: m, s: ns, free: free, eaten: st.remaining - ns.remaining };
      }).sort(function (a, b) { return (b.free - a.free) || (b.eaten - a.eaten) || (a.m - b.m); });
    }

    function dfs(st) {
      if (st.remaining === 0) return true;
      if (++nodes > maxNodes) { aborted = true; return false; }
      var key = stateKey(st);
      if (failed.has(key)) return false;
      var ch = children(st);
      if (!ch.length) deadEnds++;
      for (var i = 0; i < ch.length; i++) {
        path.push(ch[i].m);
        if (dfs(ch[i].s)) return true;
        path.pop();
        if (aborted) return false;
      }
      failed.add(key);
      return false;
    }

    var ok = dfs(s);
    return { solvable: ok ? true : (aborted ? null : false), moves: ok ? path.slice() : [],
      nodes: nodes, deadEnds: deadEnds };
  }

  function hint(s, opts) {
    if (status(s) !== 'playing') return -1;
    var r = solve(s, opts);
    if (!r.solvable) return -1;
    // Any winning line would do, but the solver's may first park tiles that cannot eat yet. Suggest the
    // winning line with the fewest taps until ants eat something: search tap by tap through the lines that
    // eat nothing (never longer than the free slots), then prefer more free slots, then more blocks eaten.
    var level = [{ first: -1, s: s }];
    while (level.length) {
      var waiting = [], eating = [];
      level.forEach(function (n) {
        legalMoves(n.s).forEach(function (m) {
          var ns = applyMove(n.s, m, true).state;
          (ns.remaining < s.remaining ? eating : waiting).push({ first: n.first < 0 ? m : n.first, s: ns,
            free: ns.slots.filter(function (x) { return !x; }).length });
        });
      });
      eating.sort(function (a, b) { return (b.free - a.free) || (a.s.remaining - b.s.remaining); });
      for (var i = 0; i < eating.length; i++) if (solve(eating[i].s, opts).solvable) return eating[i].first;
      level = waiting;
    }
    return r.moves[0];
  }

  function randomPlayouts(s, opts) {
    opts = opts || {};
    var n = opts.playouts || 200, r = opts.rand || rng(opts.seed || 1), wins = 0;
    for (var p = 0; p < n; p++) {
      var st = s, m;
      while ((m = legalMoves(st)).length) st = applyMove(st, m[Math.floor(r() * m.length)], true).state;
      if (st.remaining === 0) wins++;
    }
    return wins / n;
  }

  // ------------------------------------------------------------- opening --
  var SHOWN = 2;   // tiles the player sees per stack: the top one and the one below it

  // Tiles whose colour can be eaten right now, biggest first: [{stack, pos, count}], pos 0 = top of the stack.
  function openers(s) {
    var open = s.lv.colors.map(function (_, ci) { return findFood(s, ci) >= 0; }), out = [];
    s.stacks.forEach(function (ids, i) {
      for (var p = s.tops[i]; p < ids.length; p++) {
        var t = s.tiles[ids[p]];
        if (open[t.color]) out.push({ stack: i, pos: p - s.tops[i], count: t.count });
      }
    });
    return out.sort(function (a, b) { return b.count - a.count; });
  }

  // Players should not start blind: a big tile that can eat straight away must be in sight.
  function openerShown(s) {
    var all = openers(s);
    return all.some(function (o) { return o.pos < SHOWN && o.count * 2 >= all[0].count; });
  }

  // Every layout that differs from `stacks` by swapping one big opener with a visible tile.
  function showOpener(s, stacks) {
    var all = openers(s), out = [];
    all.forEach(function (o) {
      if (o.pos < SHOWN || o.count * 2 < all[0].count) return;
      stacks.forEach(function (st, i) {
        for (var p = 0; p < Math.min(SHOWN, st.length); p++) {
          var copy = stacks.map(function (x) { return x.slice(); });
          copy[i][p] = stacks[o.stack][o.pos]; copy[o.stack][o.pos] = st[p];
          out.push({ stacks: copy, count: o.count, pos: p });
        }
      });
    });
    return out;
  }

  // ------------------------------------------------------------ generator --
  function splitCounts(counts, taps, r, maxAnts) {
    var MAX = maxAnts || MAX_ANTS;
    var ks = counts.map(function (n) { return Math.ceil(n / MAX); });
    var extra = taps - ks.reduce(function (a, b) { return a + b; }, 0);
    var guard = 1000;
    while (extra > 0 && guard--) {
      var ci = Math.floor(r() * counts.length);
      if (ks[ci] < counts[ci]) { ks[ci]++; extra--; }
    }
    var tiles = [];
    counts.forEach(function (n, ci) {
      var k = ks[ci], parts = [], left = n - k, i;
      for (i = 0; i < k; i++) parts.push(1);
      while (left > 0) {
        var open = [];
        for (i = 0; i < k; i++) if (parts[i] < MAX) open.push(i);
        var p = open[Math.floor(r() * open.length)];
        var add = 1 + Math.floor(r() * Math.min(left, MAX - parts[p]));
        parts[p] += add; left -= add;
      }
      parts.forEach(function (cnt) { tiles.push({ color: ci, count: cnt }); });
    });
    return tiles;
  }

  function generateTiles(level, opts) {
    opts = opts || {};
    var lv = parseLevel(level);
    var o = {
      seed: opts.seed == null ? 1 : opts.seed, slots: opts.slots || DEFAULT_SLOTS,
      maxTaps: opts.maxTaps || 25, maxAttempts: opts.maxAttempts || 300,
      candidates: opts.candidates || (opts.target == null ? 6 : 16), target: opts.target,
      playouts: opts.playouts || 200, maxNodes: opts.maxNodes || 100000,
      thinkSecPerTap: opts.thinkSecPerTap == null ? 3 : opts.thinkSecPerTap,
      animSecPerBlock: opts.animSecPerBlock == null ? 0.35 : opts.animSecPerBlock,
      budgetSec: opts.budgetSec || 180
    };
    var minTaps = lv.counts.reduce(function (a, n) { return a + Math.ceil(n / lv.maxAnts); }, 0);
    var fail = function (reason, attempts) { return { ok: false, reason: reason, attempts: attempts || 0 }; };
    if (minTaps > o.maxTaps) return fail('Needs at least ' + minTaps + ' tiles, over the ' + o.maxTaps + '-tap cap');
    var minEst = minTaps * o.thinkSecPerTap + lv.blocks * o.animSecPerBlock;
    if (minEst > o.budgetSec) return fail('Board too big for the time budget (' + Math.round(minEst) + 's)');

    var r = rng(o.seed), found = [], attempts = 0;
    var maxT = Math.min(o.maxTaps, lv.blocks);
    // highest tap count that still fits the time budget
    var budgetT = Math.floor((o.budgetSec - lv.blocks * o.animSecPerBlock) / (o.thinkSecPerTap || 1e-9));
    maxT = Math.max(minTaps, Math.min(maxT, budgetT));

    while (attempts < o.maxAttempts && found.length < o.candidates) {
      attempts++;
      var taps = randInt(r, minTaps, maxT);
      // hardness 0..1: how strongly buried colours are dealt to the tops of
      // the stacks (they wait in slots and clog them). 0 = pure shuffle.
      var hard = Math.pow(r(), 1.5);
      var tiles = shuffle(splitCounts(lv.counts, taps, r, lv.maxAnts), r).map(function (t) {
        t.key = hard * lv.colorDepth[t.color] * 2 + (1 - hard) * r() + (hard * t.count / lv.maxAnts);
        return t;
      }).sort(function (a, b) { return b.key - a.key; });
      var nStacks = Math.min(opts.stacks || (tiles.length <= 12 ? 3 : 4), tiles.length);
      var stacks = [];
      for (var i = 0; i < nStacks; i++) stacks.push([]);
      tiles.forEach(function (t, j) { stacks[j % nStacks].push(lv.colors[t.color] + t.count); });

      var st = createState(lv, stacks, { slots: o.slots });
      if (opts.opener && !openerShown(st)) {
        var shown = showOpener(st, stacks);
        stacks = shown[Math.floor(r() * shown.length)].stacks;
        st = createState(lv, stacks, { slots: o.slots });
      }
      var res = solve(st, { maxNodes: o.maxNodes });
      if (!res.solvable) continue;
      var est = tiles.length * o.thinkSecPerTap + lv.blocks * o.animSecPerBlock;
      if (tiles.length > o.maxTaps || est > o.budgetSec) continue;
      var winRate = randomPlayouts(st, { playouts: o.playouts, rand: r });
      found.push({
        stacks: stacks, solution: res.moves, taps: tiles.length, blocks: lv.blocks,
        difficulty: {
          score: Math.round(100 * (1 - winRate)), winRate: winRate,
          deadEndRatio: res.nodes ? +(res.deadEnds / res.nodes).toFixed(3) : 0
        },
        estSeconds: Math.round(est)
      });
    }
    if (!found.length) return fail('No solvable layout found with ' + o.slots + ' slots', attempts);
    var pick = found[0];
    found.forEach(function (c) {
      var better = o.target == null
        ? c.difficulty.score < pick.difficulty.score
        : Math.abs(c.difficulty.score - o.target) < Math.abs(pick.difficulty.score - o.target);
      if (better) pick = c;
    });
    pick.ok = true; pick.attempts = attempts; pick.candidates = found.length;
    return pick;
  }

  function buildLevel(level, opts) {
    var res = generateTiles(level, opts);
    if (!res.ok) throw new Error('Level "' + (level.id || level.name || '?') + '": ' + res.reason);
    var out = {};
    Object.keys(level).forEach(function (k) { out[k] = level[k]; });
    out.stacks = res.stacks;
    out.meta = { difficulty: res.difficulty.score, winRate: res.difficulty.winRate,
      deadEndRatio: res.difficulty.deadEndRatio, taps: res.taps, blocks: res.blocks,
      estSeconds: res.estSeconds, solution: res.solution, seed: opts && opts.seed };
    return out;
  }

  function buildLevels(levels, opts) {
    opts = opts || {};
    var base = opts.seed == null ? 1 : opts.seed;
    return levels.map(function (lvl, i) {
      var o = {}; Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
      o.seed = base + i * 7919;
      return buildLevel(lvl, o);
    }).sort(function (a, b) { return a.meta.difficulty - b.meta.difficulty || a.meta.blocks - b.meta.blocks; });
  }

  // ----------------------------------------------------------------- game --
  function createGame(level, opts) {
    opts = opts || {};
    var baseSlots = opts.slots || DEFAULT_SLOTS;
    var initial = createState(level, opts.stacks, { slots: baseSlots });
    var state = initial, history = [], extra = false;

    function slotsWanted() { return baseSlots + (extra ? 1 : 0); }
    function fit(s) { return s.slots.length === slotsWanted() ? s : (setSlotCount(s, slotsWanted()) || s); }

    var game = {
      get state() { return state; },
      get extraSlot() { return extra; },
      view: function () { return view(state); },
      status: function () { return status(state); },
      canTap: function (i) { return legalMoves(state).indexOf(i) >= 0; },
      tap: function (i) {
        if (!game.canTap(i)) return null;
        var r = applyMove(state, i);
        history.push(state); state = r.state;
        return r.events;
      },
      canUndo: function () { return history.length > 0; },
      undo: function () {
        if (!history.length) return false;
        state = fit(history.pop());
        return true;
      },
      restart: function () { history = []; state = fit(initial); },
      hint: function (o) { return hint(state, o); },
      setExtraSlot: function (on) {
        on = !!on;
        if (on === extra) return true;
        var ns = setSlotCount(state, baseSlots + (on ? 1 : 0));
        if (!ns) return false;
        extra = on; state = ns;
        return true;
      }
    };
    return game;
  }

  return {
    EMPTY: EMPTY, HOLE: HOLE, MAX_ANTS: MAX_ANTS,
    rng: rng, parseLevel: parseLevel, createState: createState,
    legalMoves: legalMoves, applyMove: applyMove, status: status,
    isReachable: isReachable, setSlotCount: setSlotCount, view: view,
    openerShown: openerShown, showOpener: showOpener,
    solve: solve, hint: hint, randomPlayouts: randomPlayouts,
    generateTiles: generateTiles, buildLevel: buildLevel, buildLevels: buildLevels,
    createGame: createGame
  };
});
