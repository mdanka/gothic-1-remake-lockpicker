# Gothic 1 Lockpicking Solver

A small, dependency-free solver for the coupled-panel lockpicking puzzles in
*Gothic 1*. Describe the lock and it returns the exact sequence of moves needed
to centre every pin.

➡️ **Live app:** enable GitHub Pages (see below) and open your Pages URL.

## The puzzle

A lock has **N panels** (panel 1 nearest, N furthest). Each panel has **7 holes**;
a pin sits in one of them, numbered **1 (fully right) … 7 (fully left)**. The goal
is to get **every pin to the centre, position 4**.

Panels are coupled: moving one drags others along. Each panel lists the others it
moves and the direction relative to its own movement:

- `+n` — panel *n* moves the **same** way (together).
- `-n` — panel *n* moves the **opposite** way.

A panel always moves itself. A move is only legal if **every** affected pin stays
within 1–7, mirroring the rigid in-game mechanism.

## Building a lock (web UI)

The app is a click-to-build editor — no typing required:

- **+ Add panel / Remove** to match your lock's size.
- **Start position** — click a hole to place each panel's pin. Holes run
  left → right as in-game; the ringed middle hole is the goal.
- **Drags these panels** — click a panel chip to cycle it through
  *together* → *opposite* → off.

The solution recomputes automatically on every edit. A read-only **Text
equivalent** is shown for sharing/debugging.

## Text format (engine)

The underlying engine also accepts a text description (one panel per line,
numbered by order). Useful for tests or scripting:

```
# Compact
7: -4 +5
1: +1 -3 -5
2: +1 -2
2: +1 -2
5: -4
```

```
# Verbose
Panel 1, starting at 7, moves -4 and 5
Panel 2, starting at 1, moves 1, -3, -5
Panel 3, starting at 2, moves 1, -2
Panel 4, starting at 2, moves 1, -2
Panel 5, starting at 5, moves -4
```

- First number = the panel's **start position** (1–7).
- Remaining signed numbers = **couplings** to other panels (`+` together, `-` opposite).
- Lines starting with `#` are comments.

### Direction convention

Position 1 = fully right, 7 = fully left, 4 = centred. "Right" moves a pin toward
1. If your game's left/right feels flipped, tick **Invert left/right** in the UI
(this only relabels the instructions — the solution is unchanged).

## Output

A numbered list of moves, e.g.:

```
1. Panel 2 to the right 2x
2. Panel 5 to the left 1x
...
```

plus a step-by-step board showing each pin after every move. The solver returns a
**fewest-clicks** solution via breadth-first search over the bounded state space.

## How it works

`solver.js` builds, for each panel, the position change it applies to all panels
when activated. It then runs BFS from the start state to the all-4 goal, only
following moves that keep every pin in range, and reconstructs the shortest path.
Consecutive identical clicks are grouped into `Nx`.

The same file works in the browser (global `LockSolver`) and Node (`require`).

## Develop & test

```bash
node test.js        # run the test suite
npm run serve       # serve locally at http://localhost:8000
```

## Deploy to GitHub Pages

This is a static site — no build step.

**Option A — GitHub Actions (included).** Push to `main`; the workflow in
`.github/workflows/deploy.yml` runs the tests and deploys. In your repo settings
go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.

**Option B — Serve from branch.** **Settings → Pages → Source: Deploy from a
branch**, branch `main`, folder `/ (root)`. The `.nojekyll` file ensures files are
served as-is.

To create the repo and push:

```bash
git add -A
git commit -m "Gothic 1 lockpicking solver"
gh repo create gothic-1-remake-lockpicker --public --source=. --push
```

## License

MIT
