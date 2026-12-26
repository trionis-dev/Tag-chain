# Next tasks

One task is one branch from the current `main` and one pull request; take any free task.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB (231.5 KB on `main` now); released route sets, saved recordings and challenge links keep working; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

## 1. The scripts in `game/tools/` are written down in one place

`game/README.md` names some of the commands, and the rest of `game/tools/` is described only at the top of each script. There is no `game/tools/README.md`.

- Done when: `game/tools/README.md` lists each script with a one-line purpose, the command that runs it, whether it needs Playwright with Chromium, and where it writes its output.
- `game/README.md` links to that page.
- The page has no personal details. `npm run check:privacy` and `npm run check:images` pass in `game/`.

## 2. Registry and the frame-time ring have edge-case tests

`Registry` in `game/src/registry.ts` throws on a duplicate id and on an unknown id, and returns definitions in insertion order. `Ring` in `game/src/perf-stats.ts` keeps the last frames and feeds the percentiles. The current tests cover the ring keeping the last frames, and do not pin the duplicate-id throw, the unknown-id throw, insertion order, wrap-around past capacity together with `clear()`, or an empty ring.

- Done when: tests cover a duplicate id, an unknown id, and insertion order of `all()`; and cover the ring wrapping past its capacity, `clear()`, and `nearestRank` on an empty ring.
- The tests are deterministic and need no timers or DOM.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.
