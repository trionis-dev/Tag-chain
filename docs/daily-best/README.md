# Best of the day

The daily run counted days in a row, but gave no reason to run today's street twice. Now the street has a best of its own.

![The menu with the daily run chosen, a second try as the runner, a first catch as the chaser](daily.webp)

- **Runner:** the farthest run of the day. **Chaser:** the catch in the fewest metres, as in a duel. A runner who gets away leaves
  the chaser's best alone.
- **Result:** the number of the try, the best of the day, and as the next goal the metres still missing. The clothes that goals open
  stay in the wardrobe and are still announced when they open.
- **Menu:** choosing the daily run says what it is and shows the best of the chosen role.
- At local midnight the street changes and the bests start again. A run belongs to the day it started on.
- Kept on the device (`tag-chain.daily-best.v1`), never sent. All-time bests, the streak and links work as before.
- A farther run than ever still says so first ("New best"). For the chaser the all-time mark counts more metres, so on
  the daily street only the best of the day is shown.

Code: `readDay` and `recordDay` in `game/src/daily.ts`, `result.ts`, `menu.ts`. No rule or route set changed.

**Checked:** `game/tests/daily.test.ts`; captures of the running game on Medium at 390 x 780, 360 x 640 and 844 x 390.

**To check on a phone:** whether the line above the roles is noticed, and whether people take a second try.
