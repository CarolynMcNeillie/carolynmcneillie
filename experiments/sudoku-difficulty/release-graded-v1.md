# Graded-v1 release (2026-12-30)
The bank is rated using the published SukakuExplainer v1.18.1 jar (LGPL 2.1),
SHA-256 37831647bf1727be02c159f25aefd8602918185d79d4aee73472eff40cd6736c.
Used its CLI:
`java -Xmx512m -cp SukakuExplainer.jar diuf.sudoku.test.serate --format="%g %r/%p/%d" --input=corpus.txt --output=rated.txt --threads=2`.
No reference solver binary or source is shipped. The independently verified
catalog contains 1,900 puzzles, with ER in disjoint bands:
- Easy: 500, 1.2–1.5
- Medium: 500, 1.7–2.6
- Hard: 400, 2.8–3.8
- Expert: 500, 4.2–6.6 (106 at 4.4 or higher)
The original generator is preserved in legacy-game.mjs for repeatable baseline
experiments. All bank entries include stable hash ID, givens, solution and
reference rating. Exact checker validated each grid; no exact duplicate strings.
HoDoKu cross-rating and human calibration remain future improvements.
Browser QA was attempted but the executor's browser binary is missing.
39 frontend automated tests and 5 backend SQLite tests passed. The app includes
bank modules in the service-worker shell; changed imports have cache-busted
URLs to avoid importing stale modules before the new worker activates.
The live backend version 4 was deployed first and checked: all four new
leaderboards returned empty and the original table/Expert scores remained.
Notes use the existing match class with a persistent default-on switch. No
styling changes. Legacy in-progress games and queued scores stay in their
original leaderboard. The native app is untouched.
