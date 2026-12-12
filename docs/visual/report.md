# Visual overhaul: step 2, third pass (motion of the max-tier characters)

**Owner gate: judge the run on a real phone.** Steps 3 to 7 have not started. Preview (manual deploy; the deployed commit is named in the pull request): https://tag-chain-lookdev.vercel.app/?lookdev&tier=max (tap changes the view, drag orbits; `&slow=0.25` slows time; without `?lookdev` it is the unchanged game).

## What changed since the second pass
- Owner audit of the MakeHuman pass: motion not approved (feet never on the road, steps not tied to distance, 13 bones, open hands). This pass is stage 1 of that audit (motion), done without new third-party data. Recorded in `docs/visual/decision.md` (second addendum).
- Skeleton 13 to 21 bones: chest, neck, collar bones, hands, toes; fingers closed to a loose fist in `game/tools/make-humans.mjs`. Triangle counts unchanged; the four characters grew 0.7 KB.
- New run in `game/src/visual/gait.ts`: feet are placed on the road and the legs solved to reach them; heel-to-toe roll, hips rise, turn and tilt, trunk counter-turn, uneven arms, separate style for the chaser. The phase follows distance covered (`stride`).
- The slice now moves the pair along the street (23 m stretch, then again) instead of running on the spot; under the capture tools they stay at the start, so numbers compare with the earlier passes.
- Fall, rise and the other old poses: the hips are lifted until no probe point (hands, feet, knees, elbows, chest, head) is under the road (`game/src/visual/mh.ts`).

## Evidence
- Test "a running foot stays on the road and on one spot of it" (`game/tests/visual.test.ts`) skins the shoe vertices on the CPU over 720 phases. Printed: runner at 11 m/s gap 6.4 mm, into the road 6.4 mm, travel of the planted sole 1.3 mm; chaser at 11.04 m/s 5.4 mm, 5.4 mm, 0.1 mm; runner at 7 and 14 m/s within the same limits. Limits in the test: 10 mm, 10 mm, 20 mm. Before this pass the audit measured no contact in 360 phases (audit number, not re-measured here).
- Test "the run pose is a pure function of phase and speed, without jumps": same phase and speed give the same bones; no joint turns more than 0.1 rad between neighbouring phases of 720.
- Vitest 74/74 (8 files); `npx tsc --noEmit` clean; `npm run build` ok; `check:images`, `check:privacy` pass; `node tools/balance.mjs` exit 0; `npm run check:budget` exit 0 (frame time informational).
- Changed test, one line: "every max-tier character decodes..." now expects the 21 bone names instead of 13 (the file format gained bones).
- 25 captures in `docs/visual/slice/` retaken (`node tools/shots.mjs ../docs/visual/slice lite,medium,max lookdev`); the run: `max-slice-heroes.jpg`, `max-slice-run.jpg`.

## Numbers (run view; current set, seed 3, first crossing)
| Tier | Calls (limit) | Triangles (limit) | Frame ms, SwiftShader, not a phone (median / p95 at 2x) |
|---|---|---|---|
| lite | 21 (30) | 9,503 (15,000) | 16.7 / 16.8 |
| medium | 21 (50) | 17,382 (25,000) | 133.5 / 150.1 |
| max | 23 (80) | 43,752 (45,000); worst view 43,780 | 200.0 / 233.4 |

Max-tier characters 1,253.5 KB of 1,536 KB; max package 2,370.6 KB of 3,072 KB; max textures 112 MB of 192 MB. No limit changed.

## Not verified, not done
- Not seen on a phone. Motion in the browser was checked only on still frames (side, back), not as video; whether it reads as natural at 0.25x is the owner's call.
- The run is computed, not recorded from a person: it will not reach a filmed look. The fall and rise lift was not captured (unverified); rise is still the fall played backwards.
- Not started (later stages of the audit): faces, materials per surface, hoodie and cap, cloth and hair motion, crowd walks, distance swap, the real game. Max is still 1,220 triangles under its limit. Counters exclude the shadow pass.

## Assumptions
- The audit is the owner's feedback and the next task; "one runner first" covers both heroes because they share the code. Lite and Medium untouched.

## Owner decisions
1. Is this run good enough to continue to stage 2 (anatomy and look), or is recorded motion needed first?
2. If recorded motion: approve a source in writing (licence decision). Nothing was downloaded.
