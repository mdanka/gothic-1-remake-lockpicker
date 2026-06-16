'use strict';

(function () {
  var S = window.LockSolver;

  var EXAMPLE = [
    '# Panel: start position, then coupled panels (+ together, - opposite)',
    'Panel 1, starting at 7, moves -4 and 5',
    'Panel 2, starting at 1, moves 1, -3, -5',
    'Panel 3, starting at 2, moves 1, -2',
    'Panel 4, starting at 2, moves 1, -2',
    'Panel 5, starting at 5, moves -4'
  ].join('\n');

  var $ = function (id) { return document.getElementById(id); };
  var input = $('input');
  var errorBox = $('error');
  var summary = $('summary');
  var movesList = $('moves');
  var boardSection = $('board-section');
  var board = $('board');
  var invert = $('invert');

  input.value = EXAMPLE;

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
    summary.hidden = true;
    movesList.innerHTML = '';
    boardSection.hidden = true;
  }

  function clearError() { errorBox.hidden = true; }

  function renderHoles(positions, prevPositions, solved) {
    var holes = document.createElement('div');
    holes.className = 'holes';
    for (var i = 1; i <= S.HOLES; i++) {
      var h = document.createElement('div');
      h.className = 'hole';
      if (i === S.GOAL) h.className += ' center';
      if (i === positions) h.className += ' pin' + (solved && positions === S.GOAL ? ' solved' : '');
      holes.appendChild(h);
    }
    return holes;
  }

  function renderStep(title, state, prevState, n) {
    var step = document.createElement('div');
    step.className = 'step';

    var head = document.createElement('div');
    head.className = 'step-head';
    head.innerHTML = title;
    step.appendChild(head);

    var panels = document.createElement('div');
    panels.className = 'panels';
    for (var p = 0; p < n; p++) {
      var row = document.createElement('div');
      row.className = 'panel-row';

      var name = document.createElement('div');
      name.className = 'panel-name';
      name.textContent = 'Panel ' + (p + 1);
      row.appendChild(name);

      var changed = prevState && prevState[p] !== state[p];
      var holes = renderHoles(state[p], null, true);
      if (changed) holes.classList.add('changed');
      // mark the active pin's change
      row.appendChild(holes);
      panels.appendChild(row);
    }
    step.appendChild(panels);
    return step;
  }

  function render(result, puzzle) {
    clearError();

    // Summary
    summary.hidden = false;
    if (!result.solved) {
      summary.className = 'summary';
      summary.innerHTML = S.formatMoves(result, { invert: invert.checked });
      movesList.innerHTML = '';
      boardSection.hidden = true;
      return;
    }
    summary.className = 'summary ok';
    if (result.moves.length === 0) {
      summary.innerHTML = '<b>Already solved</b> — every panel is centred.';
      movesList.innerHTML = '';
      boardSection.hidden = true;
      return;
    }
    summary.innerHTML = '<b>Solved</b> in ' + result.moves.length + ' moves (' +
      result.totalClicks + ' total clicks).';

    // Move list
    movesList.innerHTML = '';
    result.moves.forEach(function (m, i) {
      var li = document.createElement('li');
      var dir = S.dirName(m.dir, invert.checked);

      var num = document.createElement('span');
      num.className = 'num';
      num.textContent = (i + 1);

      var text = document.createElement('span');
      text.className = 'text';
      text.innerHTML = 'Panel ' + (m.panel + 1) + ' to the ' +
        '<span class="dir-' + dir + '">' + dir + '</span>';

      var pill = document.createElement('span');
      pill.className = 'pill';
      pill.textContent = m.count + '×';

      li.appendChild(num);
      li.appendChild(text);
      li.appendChild(pill);
      movesList.appendChild(li);
    });

    // Board: state after each grouped move
    var states = S.trace(puzzle, S.buildDeltas(puzzle), result.moves);
    board.innerHTML = '';
    board.appendChild(renderStep('<b>Start</b>', states[0], null, puzzle.n));
    for (var k = 0; k < result.moves.length; k++) {
      var m = result.moves[k];
      var dir = S.dirName(m.dir, invert.checked);
      var title = '<b>Move ' + (k + 1) + '</b> — Panel ' + (m.panel + 1) +
        ' ' + dir + ' ' + m.count + '×';
      board.appendChild(renderStep(title, states[k + 1], states[k], puzzle.n));
    }
    boardSection.hidden = false;
  }

  var lastPuzzle = null;
  var lastResult = null;

  function run() {
    try {
      var puzzle = S.parsePuzzle(input.value);
      var result = S.solve(puzzle);
      lastPuzzle = puzzle;
      lastResult = result;
      render(result, puzzle);
    } catch (e) {
      showError(e.message || String(e));
    }
  }

  $('solve').addEventListener('click', run);
  $('example').addEventListener('click', function () {
    input.value = EXAMPLE;
    run();
  });
  invert.addEventListener('change', function () {
    if (lastResult && lastPuzzle) render(lastResult, lastPuzzle);
  });

  // Solve the example on load.
  run();
})();
