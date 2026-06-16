'use strict';

(function () {
  var S = window.LockSolver;

  // Holes are shown left -> right exactly as the panel slides in-game:
  // position 7 = fully left ... position 1 = fully right. The centre (4) is
  // the goal and sits in the middle either way.
  var DISPLAY_ORDER = [7, 6, 5, 4, 3, 2, 1];

  var $ = function (id) { return document.getElementById(id); };
  var builder = $('builder');
  var errorBox = $('error');
  var summary = $('summary');
  var movesList = $('moves');
  var boardSection = $('board-section');
  var board = $('board');
  var invert = $('invert');
  var textPre = $('text-pre');

  // --- State ----------------------------------------------------------------
  // Each panel: { start: 1..7, couplings: { targetIndex: +1 | -1 } }
  var state = [];

  function exampleState() {
    return [
      { start: 7, couplings: { 3: -1, 4: 1 } },        // Panel 1: -4, +5
      { start: 1, couplings: { 0: 1, 2: -1, 4: -1 } }, // Panel 2: +1, -3, -5
      { start: 2, couplings: { 0: 1, 1: -1 } },        // Panel 3: +1, -2
      { start: 2, couplings: { 0: 1, 1: -1 } },        // Panel 4: +1, -2
      { start: 5, couplings: { 3: -1 } }               // Panel 5: -4
    ];
  }

  function blankState() {
    return [
      { start: 4, couplings: {} },
      { start: 4, couplings: {} },
      { start: 4, couplings: {} }
    ];
  }

  // Convert builder state into the solver's puzzle shape.
  function toPuzzle() {
    return {
      n: state.length,
      panels: state.map(function (p) {
        var couplings = [];
        Object.keys(p.couplings).forEach(function (k) {
          var j = parseInt(k, 10);
          var sign = p.couplings[k];
          couplings.push(sign * (j + 1));
        });
        couplings.sort(function (a, b) { return Math.abs(a) - Math.abs(b); });
        return { start: p.start, couplings: couplings };
      })
    };
  }

  // Compact text form, e.g. "7: -4 +5".
  function toText() {
    return state.map(function (p) {
      var couplings = [];
      Object.keys(p.couplings).forEach(function (k) {
        var j = parseInt(k, 10);
        var sign = p.couplings[k];
        couplings.push((sign > 0 ? '+' : '-') + (j + 1));
      });
      couplings.sort(function (a, b) {
        return Math.abs(parseInt(a, 10)) - Math.abs(parseInt(b, 10));
      });
      return p.start + ':' + (couplings.length ? ' ' + couplings.join(' ') : '');
    }).join('\n');
  }

  // --- Builder rendering ----------------------------------------------------

  function makeStartHoles(panelIdx) {
    var holes = document.createElement('div');
    holes.className = 'holes click';
    DISPLAY_ORDER.forEach(function (pos) {
      var h = document.createElement('button');
      h.type = 'button';
      h.className = 'hole';
      if (pos === S.GOAL) h.className += ' center';
      if (pos === state[panelIdx].start) h.className += ' pin';
      h.title = 'Position ' + pos;
      h.addEventListener('click', function () {
        state[panelIdx].start = pos;
        update();
      });
      holes.appendChild(h);
    });
    return holes;
  }

  function makeCouplingChips(panelIdx) {
    var wrap = document.createElement('div');
    wrap.className = 'chips';
    var others = 0;
    for (var j = 0; j < state.length; j++) {
      if (j === panelIdx) continue;
      others++;
      (function (j) {
        var sign = state[panelIdx].couplings[j]; // undefined | 1 | -1
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        var label = 'Panel ' + (j + 1);
        if (sign === 1) { chip.className += ' together'; label += ' · together'; }
        else if (sign === -1) { chip.className += ' opposite'; label += ' · opposite'; }
        chip.textContent = label;
        chip.addEventListener('click', function () {
          var cur = state[panelIdx].couplings[j];
          if (cur === undefined) state[panelIdx].couplings[j] = 1;
          else if (cur === 1) state[panelIdx].couplings[j] = -1;
          else delete state[panelIdx].couplings[j];
          update();
        });
        wrap.appendChild(chip);
      })(j);
    }
    if (others === 0) {
      var note = document.createElement('span');
      note.className = 'muted small-note';
      note.textContent = 'Add more panels to set couplings.';
      wrap.appendChild(note);
    }
    return wrap;
  }

  function removePanel(idx) {
    state.splice(idx, 1);
    // Drop and re-index couplings that referenced moved panels.
    state.forEach(function (p) {
      var next = {};
      Object.keys(p.couplings).forEach(function (k) {
        var j = parseInt(k, 10);
        if (j === idx) return;          // dropped target
        var nj = j > idx ? j - 1 : j;   // shift down
        next[nj] = p.couplings[k];
      });
      p.couplings = next;
    });
    update();
  }

  function renderBuilder() {
    builder.innerHTML = '';
    state.forEach(function (panel, i) {
      var card = document.createElement('div');
      card.className = 'panel-card';

      var head = document.createElement('div');
      head.className = 'card-head';
      var title = document.createElement('span');
      title.className = 'card-title';
      title.textContent = 'Panel ' + (i + 1);
      head.appendChild(title);

      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'link-btn';
      rm.textContent = 'Remove';
      rm.disabled = state.length <= 1;
      rm.addEventListener('click', function () { removePanel(i); });
      head.appendChild(rm);
      card.appendChild(head);

      var startLabel = document.createElement('div');
      startLabel.className = 'mini-label';
      startLabel.innerHTML = 'Start position <span class="ends">left&nbsp;←&nbsp;&nbsp;→&nbsp;right</span>';
      card.appendChild(startLabel);
      card.appendChild(makeStartHoles(i));

      var coupLabel = document.createElement('div');
      coupLabel.className = 'mini-label';
      coupLabel.textContent = 'Drags these panels';
      card.appendChild(coupLabel);
      card.appendChild(makeCouplingChips(i));

      builder.appendChild(card);
    });
  }

  // --- Results rendering ----------------------------------------------------

  function renderHoles(pos, solved) {
    var holes = document.createElement('div');
    holes.className = 'holes';
    DISPLAY_ORDER.forEach(function (i) {
      var h = document.createElement('div');
      h.className = 'hole';
      if (i === S.GOAL) h.className += ' center';
      if (i === pos) h.className += ' pin' + (solved && pos === S.GOAL ? ' solved' : '');
      holes.appendChild(h);
    });
    return holes;
  }

  function renderStep(title, st, prev, n) {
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
      var holes = renderHoles(st[p], true);
      if (prev && prev[p] !== st[p]) holes.classList.add('changed');
      row.appendChild(holes);
      panels.appendChild(row);
    }
    step.appendChild(panels);
    return step;
  }

  function renderResult(result, puzzle) {
    errorBox.hidden = true;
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
      li.appendChild(num); li.appendChild(text); li.appendChild(pill);
      movesList.appendChild(li);
    });

    var states = S.trace(puzzle, S.buildDeltas(puzzle), result.moves);
    board.innerHTML = '';
    board.appendChild(renderStep('<b>Start</b>', states[0], null, puzzle.n));
    result.moves.forEach(function (m, k) {
      var dir = S.dirName(m.dir, invert.checked);
      var title = '<b>Move ' + (k + 1) + '</b> — Panel ' + (m.panel + 1) +
        ' ' + dir + ' ' + m.count + '×';
      board.appendChild(renderStep(title, states[k + 1], states[k], puzzle.n));
    });
    boardSection.hidden = false;
  }

  // --- Glue -----------------------------------------------------------------

  function update() {
    renderBuilder();
    textPre.textContent = toText();
    try {
      var puzzle = toPuzzle();
      var result = S.solve(puzzle);
      renderResult(result, puzzle);
    } catch (e) {
      errorBox.textContent = e.message || String(e);
      errorBox.hidden = false;
      summary.hidden = true;
      movesList.innerHTML = '';
      boardSection.hidden = true;
    }
  }

  $('add').addEventListener('click', function () {
    state.push({ start: 4, couplings: {} });
    update();
  });
  $('example').addEventListener('click', function () { state = exampleState(); update(); });
  $('reset').addEventListener('click', function () { state = blankState(); update(); });
  invert.addEventListener('change', update);

  state = exampleState();
  update();
})();
