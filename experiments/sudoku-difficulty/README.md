# Simonomi Sudoku difficulty lab 001

Research checkpoint, 2026-12-30. No production code or native app changes.
Base commit: aeee7550776c2c1c0324bd148c65ccb8157eb7e3. Production game.js blob:
78cf96cac66f445895293fcd3148b13c11c78a1d.

## Finding

The existing generator first creates a random solved board, then removes shuffled
clues one at a time and keeps each removal only if its backtracking counter finds
one solution. It stops at the target (44/36/30/25 clues) or when it runs out of
removals. It does not grade logical solving difficulty. The exact counter is
useful for uniqueness and should continue to serve that purpose.

Node 24.24.0; 1,000 per legacy level, seed 20261230; independent exact checker
verified every puzzle and the stored solution. No exact duplicate strings among
the 4,000 puzzles (not a test for isomorphic boards). Every applied logical
placement and elimination was checked against the independently derived solution.
The table represents a deterministic easiest-first path through the prototype's
implemented techniques. It is not an SE or HoDoKu score and is not a proof that
a particular technique is mathematically indispensable across all solving paths.

| Legacy level | Singles only | Locked candidates / naked pair | Hidden pairs / triples | Fish / XY-wing | Stalled |
|---|---:|---:|---:|---:|---:|
| Easy | 1000 | 0 | 0 | 0 | 0 |
| Medium | 986 | 1 | 0 | 2 | 11 |
| Hard | 851 | 35 | 1 | 24 | 89 |
| Expert | 488 | 151 | 17 | 39 | 305 |

Buckets are exclusive; stalled means this limited grader could not finish, not
that the puzzle requires guessing. Many advanced human techniques are absent.
Expert clues ranged from 25 to 28. Across legacy Expert, 639/1000 were completed
with singles or at most locked candidates/naked pairs. This supports strengthening
the existing Expert tier before adding another.

## Reference systems and licensing

- SukakuExplainer (Sudoku Explainer descendant) is Java, has batch CLI and
  ER/EP/ED outputs, LGPL-2.1. ER is the peak step rating along the reference
  solver's path, useful for comparison. [Repository and license](https://github.com/SudokuMonster/SukakuExplainer).
- HoDoKu (Java) is GPLv3 and uses ordered human deductions. It assigns each
  technique a level and score, sums step scores, and sets the puzzle level using
  both technique difficulty and score thresholds. Its configuration can
  change ratings. [License](https://hodoku.sourceforge.net/en/index.php),
  [solver](https://hodoku.sourceforge.net/en/docs_solv.php),
  [grading](https://hodoku.sourceforge.net/en/docs_cre.php),
  [CLI](https://hodoku.sourceforge.net/en/docs_ref.php).
- Do not copy or port third-party implementation into the app or ship reference
  binaries as part of the app. Use separately installed, pinned builds as
  offline calibration tools; record version, exact configuration and command
  line. Review distributed components' license obligations if this changes.
  The prototype is original and defines its own provisional weights and ranks.
  Reference executables could not be retrieved/executed in this environment;
  actual comparative SE/HoDoKu scores are still outstanding.

## Repeat the experiment

From the repository root, with Node 24 (no dependencies):

```sh
node experiments/sudoku-difficulty/benchmark.mjs 1000 20261230
node --test experiments/sudoku-difficulty/grader.test.mjs
node experiments/sudoku-difficulty/pilot.mjs
```

The benchmark imports the actual web generator and verifies the Git blob hash
before sampling. Counts are deterministic; timings depend on the machine and
runtime. Results in baseline.json, shared versioned fixtures in fixtures.json.
There are 25 fixture records (some intentionally repeat puzzles across a
technique and bucket), all supported technique families covered, plus tests
for malformed and repeated givens, multiple solutions, a filled grid, and
digit relabeling. 29 tests passed on Node 24.24.0. Fixed row-major order, 81
characters (0 = empty), exact solution and expected histogram/score/peak/remaining
make these fixtures portable to Swift. No actual Swift work performed.

The pilot independently checked 80 distinct puzzle strings in four provisional
tiers (20 each, 1206 candidate attempts, seed 20261231). Every selected puzzle
completed through deductions only. It demonstrates offline rejection sampling,
not a production bank or proof of cross-solver ratings. In particular, the
provisional Expert tier uses fish or XY-wing; further techniques are required
to give experienced solvers more headroom.

## Recommended architecture, for review before integration

1. Extend the logical engine with quads, coloring, further wings and alternating
   inference chains, with explicit deduction witnesses and candidate-level unit
   tests. Keep solution counting separate. Freeze deterministic ordering,
   technique IDs and a grading version. Use hardest supported deduction plus
   weighted cumulative effort and require a complete logical trace. A stall
   is rejected, never labeled Expert automatically.
2. Calibrate reference results with pinned SE/HoDoKu versions on a stratified
   generated corpus, including stalled/advanced cases. Compare technique
   histograms and rating disagreement; set band thresholds from actual data.
   Provisional four-level definitions:
   - Easy: singles only, limited hidden-single burden.
   - Medium: locked candidates or naked pairs, modest cumulative effort.
   - Hard: subsets and other intermediate deductions, higher sustained effort.
   - Expert: advanced fish, wings, coloring and chains, with both a meaningful
     minimum and a deliberately wider upper range; prioritize multiple
     challenging deductions in some puzzles for Sarah. No guessing required.
   Actual SE bands and cumulative cutoffs are not yet established.
3. Prefer a build-time generated, independently rated bank over unbounded
   synchronous rejection sampling in the browser. Seeded offline generation
   can vary clue counts and discard out-of-band or stalled candidates. Start
   with at least 500 independently certified distinct puzzles per level, with
   stronger Expert coverage; measure isomorphic duplicates (digit/row/column
   symmetries). Store compact grids and stable IDs with versioned metadata;
   preload/cache the bank using an updated service worker. Avoid runtime network
   needs for starting puzzles. Keep a bounded, certified local fallback or
   bank reuse with no immediate repeat when offline.
4. Integrate through start(level) without changing gameplay, UI, hints, theme
   behavior, timer or existing save structure. New games carry graderVersion
   and puzzle ID. Retain in-progress legacy boards and their original solutions;
   do not regrade a saved game mid-play. The current service worker includes
   game.js in its app shell; bump cache version and test installation/update,
   reload and offline new-game generation in all four tiers.
5. Current public scoreboard sends level, name, id and ms and queries by numeric
   level. Keep legacy scores/history intact and partition new graded records
   by generator version; coordinate backend API and offline pending submissions.
   Preserve locally saved records with similar version tagging. Decide migration
   UX before deployment. Test score submission/queueing using a mock or isolated
   endpoint, not the live scoreboard.
6. Use a separate preview with an isolated storage key, service worker scope,
   and scoreboard disabled. Have Sarah test a selection of Expert puzzles;
   assess challenge, tedium, solve time and whether harder deductions are
   accessible in the current no-hints UI. Verify responsive/offline behavior,
   sample diversity, bounds, and independent solution/trace validation before
   any production merge. Native app remains out of scope; share only fixtures
   and rating specifications later.

## Limitations and next milestone

Prototype ranks/weights are intentionally provisional and path-dependent.
There is no official reference score, no mobile performance measurement,
no browser test, no production bank, and no UI integration yet. The pilot
uses a limited technique list, no advanced chains, and exact-string uniqueness
only. Timings are for the research environment, not an estimate of all phones.
Benchmark JSON retains raw histogram counts including steps before a stall;
solved-score quantiles omit stalled puzzles.

Next milestone: cross-rate the same sample with actual reference binaries,
expand the advanced deductions, set validated thresholds and make an isolated
playable preview before integrating or deploying any changes.
