# S13 lucky trail

Branch `v4/s13-lucky-trail` (`a8f6a47` plus this evidence commit). Not merged. Rollback `73cb556`.

## What changed
City-9 only, from stage 2. Salt 920, chances 0 / 0 / 0.04 / 0.05 / 0.06: five runner bundles in one lane, 6 m apart, yellow arrow 25 m before the first (`trailLaw` in `game/src/routes.ts`). A shared z skips the whole trail. City-1..8 unchanged. Cash batch 8 -> 16 instances, still one draw. Label: "Lucky street!" / "Щаслива вулиця!".

## Gate (this tree, before the screenshot commit)
`tsc --noEmit` clean. Vitest `Test Files 48 passed (48)`, `Tests 350 passed (350)` (`--testTimeout=120000`). `vite build` ok. `npm run budget -- --static-only`: `All budgets pass.` `check:images`, `check:privacy`, `check:report --base 73cb556` pass. No limit changed.

Changed tests, one reason: city-9 digest `4562f62a` -> `b846004c` and fixture wallet 900 -> 1300 (trail cash; city-9 is unreleased). F2 seeds `[3, 11]` -> `[6, 11]` because seed 3 no longer lunges inside four minutes.

## Captures
Headless Chromium, SwiftShader, phone 390x780 at 2x, medium, `?debug&set=city-9`, seed of the scripted opponent, camera seek. Not a phone.
- [medium-trail-arrow.jpg](s13/medium-trail-arrow.jpg): yellow arrow in the right lane, 8 m before the sign (section 14, first bundle z 1515.7).
- [medium-trail-row.jpg](s13/medium-trail-row.jpg): the five bundles in lane 1. That frame: 21 calls, 32501 triangles (SwiftShader).

## Assumptions
Chances are by stage index. The arrow is two boxes on the existing block batch, not an encounter. Matchmaking stays city-8; balance constants were not retuned.

## Not verified
Owner phone playtest. The HUD label (it follows the runner, not the capture camera). Headless scene budget (it plays city-8, which has no trail).
