/*
 * Gothic 1 lockpicking solver.
 *
 * Works both in the browser (attaches `LockSolver` to the global scope) and in
 * Node.js (via module.exports), so the same code powers the web UI and the
 * test suite.
 *
 * Model
 * -----
 * - Each panel has 7 holes; the pin sits in a hole numbered 1..7.
 * - Position 1 = panel pushed fully RIGHT, position 7 = fully LEFT.
 * - The goal is to centre every panel, i.e. every pin at position 4.
 * - Activating a panel "to the right" moves its own pin one hole toward 1.
 *   Coupled panels move with it: a "+" coupling moves the SAME physical
 *   direction (together), a "-" coupling moves the OPPOSITE direction.
 * - "to the left" is simply the negation of a "right" activation.
 * - A move is only legal if EVERY affected panel stays within 1..7. This
 *   mirrors the rigid in-game mechanism, which refuses to move past an edge.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LockSolver = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HOLES = 7;   // holes per panel (positions 1..7)
  var GOAL = 4;    // centred position

  // -- Parsing ---------------------------------------------------------------

  // Pull every signed integer out of a string, e.g. "-4 and 5" -> [-4, 5].
  function extractSigned(s) {
    var out = [];
    var re = /([+-]?\d+)/g;
    var m;
    while ((m = re.exec(s)) !== null) out.push(parseInt(m[1], 10));
    return out;
  }

  /*
   * Parse a puzzle description. One panel per non-empty, non-comment line.
   * The panel's number is its line order (1, 2, 3, ...).
   *
   * Two accepted styles:
   *   Compact:  "7: -4 +5"          (start position, then signed couplings)
   *   Verbose:  "Panel 1, starting at 7, moves -4 and 5"
   *
   * Couplings reference OTHER panels by number; the panel always moves itself.
   * Lines beginning with "#" are treated as comments.
   */
  function parsePuzzle(text) {
    var lines = String(text).split('\n')
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l.length > 0 && l.charAt(0) !== '#'; });

    if (lines.length === 0) throw new Error('No panels found.');

    var verboseRe = /panel\s+(\d+).*?start(?:ing)?(?:\s*(?:at|=|:))?\s*(\d+).*?moves?\s*[:=]?\s*(.*)/i;
    var panels = [];

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var start, couplings;

      var vm = line.match(verboseRe);
      if (vm) {
        start = parseInt(vm[2], 10);
        couplings = extractSigned(vm[3]);
      } else {
        var head, rest;
        var colon = line.indexOf(':');
        if (colon >= 0) {
          head = line.slice(0, colon);
          rest = line.slice(colon + 1);
        } else {
          var m = line.match(/^\s*([+-]?\d+)\s*[,;]?\s*(.*)$/);
          if (!m) throw new Error('Line ' + (i + 1) + ': cannot parse "' + line + '"');
          head = m[1];
          rest = m[2];
        }
        start = parseInt(head, 10);
        couplings = extractSigned(rest);
      }

      if (!isFinite(start)) {
        throw new Error('Line ' + (i + 1) + ': cannot read start position from "' + line + '"');
      }
      if (start < 1 || start > HOLES) {
        throw new Error('Line ' + (i + 1) + ': start ' + start + ' is out of range 1..' + HOLES + '.');
      }
      panels.push({ start: start, couplings: couplings });
    }

    var n = panels.length;
    panels.forEach(function (p, idx) {
      p.couplings.forEach(function (c) {
        var a = Math.abs(c);
        if (a < 1 || a > n) {
          throw new Error('Panel ' + (idx + 1) + ': coupling ' + c +
            ' refers to a non-existent panel (puzzle has ' + n + ' panels).');
        }
      });
    });

    return { n: n, panels: panels };
  }

  // -- Mechanics -------------------------------------------------------------

  // deltas[p][i] = how panel i's position changes when panel p is activated to
  // the RIGHT. "Left" uses the negation.
  function buildDeltas(puzzle) {
    var n = puzzle.n;
    var deltas = [];
    for (var p = 0; p < n; p++) {
      var d = new Array(n);
      for (var k = 0; k < n; k++) d[k] = 0;
      d[p] += -1; // self moves right => position decreases (toward 1 = rightmost)
      var cs = puzzle.panels[p].couplings;
      for (var c = 0; c < cs.length; c++) {
        var coup = cs[c];
        var j = Math.abs(coup) - 1;
        if (coup > 0) d[j] += -1; // together: same direction as self
        else d[j] += +1;          // opposite
      }
      deltas.push(d);
    }
    return deltas;
  }

  // Apply a grouped move {panel, dir, count} to a state, returning the new
  // state. Returns null if any intermediate step leaves the legal range.
  function applyMove(puzzle, deltas, state, move) {
    var n = puzzle.n;
    var cur = state.slice();
    var d = deltas[move.panel];
    for (var k = 0; k < move.count; k++) {
      var na = new Array(n);
      for (var i = 0; i < n; i++) {
        var v = cur[i] + move.dir * d[i];
        if (v < 1 || v > HOLES) return null;
        na[i] = v;
      }
      cur = na;
    }
    return cur;
  }

  // States after each grouped move, starting state first.
  function trace(puzzle, deltas, moves) {
    var states = [puzzle.panels.map(function (p) { return p.start; })];
    var cur = states[0];
    for (var i = 0; i < moves.length; i++) {
      cur = applyMove(puzzle, deltas, cur, moves[i]);
      states.push(cur);
    }
    return states;
  }

  // -- Solving (bounded BFS) -------------------------------------------------

  function solve(puzzle, opts) {
    opts = opts || {};
    var maxStates = opts.maxStates || 5000000;
    var n = puzzle.n;
    var deltas = buildDeltas(puzzle);

    var start = puzzle.panels.map(function (p) { return p.start; });
    var goalArr = new Array(n);
    for (var g = 0; g < n; g++) goalArr[g] = GOAL;

    function encode(arr) {
      var code = 0;
      for (var i = 0; i < n; i++) code = code * 8 + (arr[i] - 1);
      return code;
    }

    var startCode = encode(start);
    var goalCode = encode(goalArr);

    if (startCode === goalCode) {
      return { solved: true, moves: [], unitMoves: [], totalClicks: 0,
               start: start, goal: goalArr, statesExplored: 1, deltas: deltas };
    }

    var prev = new Map(); // code -> {from, panel, dir} | null for start
    prev.set(startCode, null);

    var queue = [{ arr: start, code: startCode }];
    var qi = 0;
    var explored = 0;

    while (qi < queue.length) {
      var node = queue[qi++];
      var arr = node.arr;
      var code = node.code;
      explored++;
      if (explored > maxStates) {
        return { solved: false, reason: 'state-limit', statesExplored: explored };
      }

      for (var p = 0; p < n; p++) {
        var d = deltas[p];
        for (var di = 0; di < 2; di++) {
          var dir = di === 0 ? 1 : -1; // 1 = right, -1 = left
          var ok = true;
          var na = new Array(n);
          for (var i = 0; i < n; i++) {
            var v = arr[i] + dir * d[i];
            if (v < 1 || v > HOLES) { ok = false; break; }
            na[i] = v;
          }
          if (!ok) continue;

          var nc = encode(na);
          if (prev.has(nc)) continue;
          prev.set(nc, { from: code, panel: p, dir: dir });

          if (nc === goalCode) {
            return finish(prev, goalCode, startCode, start, goalArr, explored, deltas);
          }
          queue.push({ arr: na, code: nc });
        }
      }
    }

    return { solved: false, reason: 'exhausted', statesExplored: explored };
  }

  function finish(prev, goalCode, startCode, start, goalArr, explored, deltas) {
    var path = [];
    var cur = goalCode;
    while (cur !== startCode) {
      var step = prev.get(cur);
      path.push({ panel: step.panel, dir: step.dir });
      cur = step.from;
    }
    path.reverse();

    var moves = [];
    for (var i = 0; i < path.length; i++) {
      var a = path[i];
      var last = moves[moves.length - 1];
      if (last && last.panel === a.panel && last.dir === a.dir) last.count++;
      else moves.push({ panel: a.panel, dir: a.dir, count: 1 });
    }

    return {
      solved: true,
      moves: moves,
      unitMoves: path,
      totalClicks: path.length,
      start: start,
      goal: goalArr,
      statesExplored: explored,
      deltas: deltas
    };
  }

  // -- Formatting ------------------------------------------------------------

  function dirName(dir, invert) {
    var right = dir === 1;
    if (invert) right = !right;
    return right ? 'right' : 'left';
  }

  function formatMoves(result, opts) {
    opts = opts || {};
    if (!result.solved) {
      var why = result.reason === 'state-limit'
        ? 'search limit reached'
        : 'this puzzle has no solution within the panel limits';
      return 'No solution found (' + why + '). States explored: ' + result.statesExplored + '.';
    }
    if (result.moves.length === 0) return 'Already solved — every panel is centred.';
    return result.moves.map(function (m, i) {
      return (i + 1) + '. Panel ' + (m.panel + 1) + ' to the ' +
        dirName(m.dir, opts.invert) + ' ' + m.count + 'x';
    }).join('\n');
  }

  return {
    HOLES: HOLES,
    GOAL: GOAL,
    parsePuzzle: parsePuzzle,
    buildDeltas: buildDeltas,
    applyMove: applyMove,
    trace: trace,
    solve: solve,
    formatMoves: formatMoves,
    dirName: dirName,
    extractSigned: extractSigned
  };
});
