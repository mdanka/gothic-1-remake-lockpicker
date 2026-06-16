'use strict';

var S = require('./solver.js');

var passed = 0, failed = 0;

function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ok  - ' + name); }
  else { failed++; console.log('FAIL  - ' + name + (detail ? '  :: ' + detail : '')); }
}

// Verify a result actually reaches all-4 from the start, respecting bounds.
function verify(puzzle, result) {
  if (!result.solved) return false;
  var deltas = S.buildDeltas(puzzle);
  var states = S.trace(puzzle, deltas, result.moves);
  if (states.indexOf(null) >= 0) return false; // an illegal (out of range) step
  var final = states[states.length - 1];
  return final.every(function (v) { return v === S.GOAL; });
}

// --- Parsing --------------------------------------------------------------

var verbose = [
  'Panel 1, starting at 7, moves -4 and 5',
  'Panel 2, starting at 1, moves 1, -3, -5',
  'Panel 3, starting at 2, moves 1, -2',
  'Panel 4, starting at 2, moves 1, -2',
  'Panel 5, starting at 5, moves -4'
].join('\n');

var compact = [
  '7: -4 +5',
  '1: +1 -3 -5',
  '2: +1 -2',
  '2: +1 -2',
  '5: -4'
].join('\n');

var pv = S.parsePuzzle(verbose);
var pc = S.parsePuzzle(compact);

check('verbose parses 5 panels', pv.n === 5, 'got ' + pv.n);
check('compact parses 5 panels', pc.n === 5, 'got ' + pc.n);
check('verbose & compact agree on starts',
  JSON.stringify(pv.panels.map(function (p) { return p.start; })) ===
  JSON.stringify(pc.panels.map(function (p) { return p.start; })));
check('verbose & compact agree on couplings',
  JSON.stringify(pv.panels.map(function (p) { return p.couplings; })) ===
  JSON.stringify(pc.panels.map(function (p) { return p.couplings; })));
check('panel 1 couplings are [-4, 5]',
  JSON.stringify(pv.panels[0].couplings) === JSON.stringify([-4, 5]));

// --- Solving the worked example -------------------------------------------

var r = S.solve(pv);
check('example is solved', r.solved, r.reason);
check('example solution is valid (reaches all 4s, in range)', verify(pv, r));
console.log('\n--- Example solution (' + r.totalClicks + ' clicks) ---');
console.log(S.formatMoves(r));
var st = S.trace(pv, S.buildDeltas(pv), r.moves);
console.log('start :', JSON.stringify(st[0]));
console.log('final :', JSON.stringify(st[st.length - 1]));
console.log('---------------------------------\n');

// --- Edge cases -----------------------------------------------------------

var already = S.solve(S.parsePuzzle('4:\n4:\n4:'));
check('already-centred puzzle needs no moves', already.solved && already.moves.length === 0);

// A trivially solvable single panel with no couplings: start 6 -> 4 is 2 right.
var single = S.parsePuzzle('6:');
var rs = S.solve(single);
check('single panel 6 -> 4 solved', rs.solved && verify(single, rs));
check('single panel uses 2 clicks', rs.totalClicks === 2, 'got ' + rs.totalClicks);
check('single panel grouped as one move "right 2x"',
  rs.moves.length === 1 && rs.moves[0].count === 2 && rs.moves[0].dir === 1);

// Coupling that would push a neighbour out of range must not be used blindly.
// Panel 1 start 4 (centred) but panel 2 needs to move; ensure validity holds.
var coupled = S.parsePuzzle('5: +2\n5:');
var rc = S.solve(coupled);
check('coupled puzzle solved & valid', rc.solved && verify(coupled, rc), rc.reason);

// Random fuzz: generate small solvable puzzles by walking backward from goal,
// then confirm the solver finds a valid solution.
function rng(seed) { return function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }
var rand = rng(42);
var fuzzOk = 0, fuzzTotal = 0;
for (var t = 0; t < 200; t++) {
  var n = 2 + Math.floor(rand() * 4); // 2..5 panels
  var panels = [];
  for (var p = 0; p < n; p++) {
    var couplings = [];
    for (var j = 0; j < n; j++) {
      if (j === p) continue;
      var roll = rand();
      if (roll < 0.25) couplings.push(j + 1);
      else if (roll < 0.5) couplings.push(-(j + 1));
    }
    panels.push({ start: 4, couplings: couplings });
  }
  var puzzle = { n: n, panels: panels };
  var deltas = S.buildDeltas(puzzle);
  // Walk backward from all-4 by applying random legal moves; the resulting
  // state is therefore reachable back to all-4.
  var state = panels.map(function () { return 4; });
  for (var s = 0; s < 6; s++) {
    var pp = Math.floor(rand() * n);
    var dir = rand() < 0.5 ? 1 : -1;
    var moved = S.applyMove(puzzle, deltas, state, { panel: pp, dir: dir, count: 1 });
    if (moved) state = moved;
  }
  for (var k = 0; k < n; k++) puzzle.panels[k].start = state[k];
  fuzzTotal++;
  var fr = S.solve(puzzle);
  if (fr.solved && verify(puzzle, fr)) fuzzOk++;
}
check('fuzz: all generated-reachable puzzles solved & valid',
  fuzzOk === fuzzTotal, fuzzOk + '/' + fuzzTotal);

// --- Summary --------------------------------------------------------------

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
