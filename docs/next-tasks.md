# Next tasks

One task is one branch from the current `main` and one pull request; take any free task.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB (231.5 KB on `main` now); released route sets, saved recordings and challenge links keep working; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

## 1. A new cap follows the registry extension guide

`game/README.md` ("Add a cosmetic") shows a cap named `berry` in `game/src/berry.ts`, registered once in `game/src/content.ts`. That file is an example: `berry` is not registered. The caps already in the game are the default `standard` and the goal prizes `sun`, `dark`, `orange`, `snow` and `mint`.

- Done when: one new cap is exported as a typed `Cosmetic` with a one-line JSDoc comment, from its own definition file, and registered once in `game/src/content.ts`.
- Existing cosmetic ids stay registered, and the default loadout stays `standard`. Saved recordings and challenge links keep the clothes they name.
- The cap has no real-world brand, logo or emblem.
- A test checks that the new id is registered and can be looked up. If the cap is visible on the default preview, a capture from `shots.mjs` goes with the change.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.

## 2. The goal and duel word tables keep the same keys in Ukrainian and English

`game/tests/ux.test.ts` checks that `strings.uk` and `strings.en` have the same keys, no empty lines, and the same `{n}` placeholders. The wardrobe and goal lines live in `game/src/goal-strings.ts`, and the challenge, daily and share lines live in `game/src/duel-strings.ts`. The tip lines of the duel table are already compared in `game/tests/tip.test.ts`; the rest of those two tables is not compared as a whole.

- Done when: a test walks `goalStrings.uk` and `goalStrings.en`, and the Ukrainian and English duel word tables, and fails if a key is missing on one side, a line is empty, or a placeholder such as `{n}` or `{m}` is on one side only.
- The test does not rewrite player-facing copy unless a mismatch is actually found. If one is found, the fix keeps the canonical terms and the Ukrainian title "У квача".
- Put the check in the tests that already cover goals and duels, or in a new test file. Leave `game/tests/ux.test.ts` as it is.
- The tests are deterministic and need no timers or DOM.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.
