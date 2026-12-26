# Next tasks

One task is one branch from the current `main` and one pull request; take any free task.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB (231.6 KB on `main` now); released route sets, saved recordings and challenge links keep working; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

## 1. The share card download saves the file and lets the object URL go

`downloadCard` in `game/src/card.ts` is the fallback when the share sheet cannot take the result card. It makes an object URL for the PNG, clicks a link whose `download` is the file name, and then revokes that URL. `offerCard` is tested; no test calls `downloadCard` directly.

- Done when: a test calls `downloadCard` and checks that the link points at an object URL made from that file, that `download` is the file name, that the click happens, and that the same URL is revoked afterwards.
- The test is deterministic and does not download a real file. The click can be the function the caller passes in.
- The way the card is shared or saved, and the file name, stay as they are unless a test shows a fault.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.

## 2. Vibration stays quiet while the page is hidden, and before the first tap

`game/src/haptics.ts` vibrates on a catch, a bribe, cash, a hit and a near miss. It does nothing while the page is hidden. The browser's own `vibrate` is also skipped until the page has had a real tap, because some browsers refuse and log a vibration before that. `game/tests/ux.test.ts` covers the switch and the patterns of the run events, and does not cover a hidden page or a page that has not been tapped yet.

- Done when: tests show that a hidden page gets no vibration, and that the browser's `vibrate` is not called while `userActivation.hasBeenActive` is false.
- A page that is visible again can vibrate, and a page that has been tapped can vibrate.
- The tests are deterministic and do not need a real phone.
- When vibration happens, and the patterns, stay as they are unless a test shows a fault.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.
