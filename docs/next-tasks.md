# Next tasks

One task is one branch from the current `main` and one pull request; take any free task.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB (231.7 KB on `main` now); released route sets, saved recordings and challenge links keep working; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

## 1. The reduced-motion preference is read live, and is off when the browser cannot say

`reducedMotion` in `game/src/motion.ts` tells the camera, the speed effects and the dawn whether the system asks for reduced motion. It keeps one media query for the page and reads `matches` on every call. A browser without `matchMedia` counts as no such request. No test calls `reducedMotion`.

- Done when: tests show that it is false when `matchMedia` is missing, false when the query does not match, and true while the query matches.
- A change of the preference is seen on the next call, and `matchMedia` is asked once, for `(prefers-reduced-motion: reduce)`.
- The tests are deterministic and do not need a real browser preference.
- The camera, the speed effects and the look of a run stay as they are unless a test shows a fault.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.

## 2. A page whose storage is missing still gets the stand-in

`standIn` in `game/src/shelf.ts` puts a `localStorage` in memory on a page whose own storage cannot be read, so the game plays and only forgets on the next visit. `game/tests/lang.test.ts` covers a storage that throws when it is read, and a storage that works and is left alone. It does not cover a page that has no `localStorage` at all, or `clear()` and a `key` past the end of the stand-in.

- Done when: a test shows that a scope with no `localStorage` receives the stand-in, and that the stand-in keeps what is written until `clear()`, and returns null for a `key` past the end.
- A storage that works is still left alone, and a storage that throws when it is read still gets the stand-in.
- The tests are deterministic and do not need a real browser.
- What the game keeps, and when it forgets, stay as they are unless a test shows a fault.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.
