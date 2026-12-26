# Next tasks

One task is one branch from the current `main` and one pull request; take any free task.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB (231.6 KB on `main` now); released route sets, saved recordings and challenge links keep working; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

## 1. The runtime budget covers the Comic look and the dawn

`docs/visual/perf/budget.md` records the memory and scene limits on set `city-26` in Kyiv and Lviv, and says the check does not cover the Comic look or the dawn. `npm run budget` plays the Classic look. The dawn comes only at the end of a 30-minute run; `?debug&dawn` starts a runner half a minute before it, and `?style=comic` chooses the Comic look for that page load.

- Done when: the runtime budget can be measured with the Comic look, and through the dawn, in both cities and on all three tiers, without changing what the default Classic run measures.
- The numbers go in `docs/visual/perf/budget.md`. If a memory or scene limit fails there, the change brings it back within that limit and leaves released route sets, saved recordings and the Classic look as they are.
- Frame times from software rendering are not treated as phone results.

## 2. The short-run tip uses the string tables

The one tip after a short run keeps its Ukrainian and English lines in `tipWords` in `game/src/tip.ts`. The other player-facing lines live in the string tables.

- Done when: those lines are in the string tables, with the same words for a finger and for a keyboard in both languages; the tip still picks the same advice, and a run longer than a minute, a duel and the chaser still show what they show now.
- `game/tests/tip.test.ts` still passes, and a check covers that the moved lines stay in both languages.
- The critical path stays at or under 240 KB.
