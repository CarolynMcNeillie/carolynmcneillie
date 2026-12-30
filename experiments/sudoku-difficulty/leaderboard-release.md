# Leaderboard reset alongside the graded puzzle release

Decision approved 2026-12-30. Reset the public ranking and personal bests for all
four levels when the certified puzzle bank launches. Preserve existing lifetime
counts and in-progress games. The legacy ranking remains available to old clients;
no records are deleted.

## Prepared implementation

The live scoreboard runs as a separate Site Worker. Source base:
5ea88005d6f1e45310fe6a279ac1de332e5ae4d7. Backend changes prepared on its
isolated source branch lab/graded-leaderboard-v1, commit
388a7aa2cf3316ea2a81190629e2444a2cc7a632. The source branch was pushed, not
published. The combined web changes live on lab/sudoku-difficulty-001.
The backend migration creates an independent graded_scores table and an index
on version, level, time, and ID. The existing scores table and its rows remain
intact. Endpoints:

- GET/POST /scores: legacy; old unversioned payloads remain compatible.
- GET/POST /scores/graded-v1: new empty leaderboards. POST requires
  graderVersion "graded-v1", a puzzleId in the certified catalog at the correct
  difficulty, and the existing UUID/name/level/time validation.
- Future unknown versions fail closed. No version query fallback.

The frontend routes an in-progress game or queued submission using its own
saved version. Old unversioned games and queued times stay on the legacy
endpoint. The displayed board and local best times follow ACTIVE_VERSION.
Existing lifetime totals and local best arrays are unchanged; new best times
are stored separately. The new module is in the app shell and cache version
has been bumped on this branch.

The switch is intentionally still legacy until the new certified generator/bank
is ready. The backend catalog is deliberately empty, so it will refuse graded
score submissions until release. A catalog ID check prevents accidental
misrouting; it does not cryptographically prove a client's elapsed time or
that a puzzle was solved. That limitation is inherited from the current app.

## Validation

Five backend tests ran against a real in-memory SQLite instance with a D1
adapter using the actual Worker and migration. They cover preservation, blank
rankings, legacy/graded isolation, replay idempotence, invalid scores and
catalog IDs, difficulty separation and top ten ordering. Five frontend tests
cover version-aware URLs, offline JSON roundtrip, legacy best preservation,
unsupported versions and validation. The prior 29 grader tests also pass.
The worker build succeeded. Hosted migration and browser/service-worker QA
have not been run; no writes have been made to the live DB.

## Release sequence

1. Finish reference calibration and certified bank, then generate a stable
   catalog mapping puzzle IDs to levels. Ensure both app and Worker use the
   identical catalog. Tag new games with graderVersion and puzzleId. Existing
   games must retain their original puzzle, timer and unversioned identity.
2. Test the combined app and Worker in an isolated preview using an in-memory
   or local test database, including navigation, cache upgrade, legacy saved
   games, legacy offline submissions and new offline submissions. Do not
   test posts against the production ranking.
3. Review the backend branch against the latest live source; apply the additive
   migration and publish the Worker first. Verify the new four rankings are
   empty via read-only GET and that the legacy ranking is unchanged.
4. Flip ACTIVE_VERSION to graded-v1 together with the final catalog and
   generator in the web app, bump cache and script revision again as required,
   then deploy. No destructive reset or truncation. Old clients and in-progress
   legacy games may still post into the archived legacy ranking.
5. Preserve the old records in the scores table indefinitely; if an archive UI
   is desired later, it can read that endpoint without mixing eras. Rollback
   can restore legacy client functionality without removing new scores.
