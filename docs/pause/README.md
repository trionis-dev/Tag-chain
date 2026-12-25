# Pause

A run could only end with a catch. Now the player can stop it, start over or leave.

![The pause sheet on a phone held upright and on its side](pause.webp)

- **Where:** a round button at the lower left, across from the sound button. On a keyboard, Escape or P opens and closes it.
- **What stands still:** the simulation, the music and the effects. The last picture stays, and no frame is drawn until the run goes on or the window changes.
- **Keyboard:** Tab goes round the sheet's three buttons only. The sound button is hidden while the sheet is open.
- **A swipe that starts on the pause or the sound button** steers, as anywhere else, and does not press it. A tap still does.
- **Resume** counts 3, 2, 1, as after a call or another tab.
- **Start over** plays the same street against the same opponent. The daily run and a challenge start again as they were.
- **Leave to menu** drops the run.
- A dropped run keeps nothing: no recording, cash, best distance, goal or day of the streak. The sheet says so.
- The phone's back gesture still does nothing during a run, so a stray swipe from the edge does not stop the chase.

Recordings and links are not affected: a recording stores inputs by tick, and no tick passes during a pause.

Code: `game/src/pause.ts` (loads with the HUD), `controls` in `game/src/input.ts`, `play` in `game/src/main.ts`, `hush` in `game/src/audio/control.ts`.

**Checked:** `game/tests/pause.test.ts`, `game/tests/dash-input.test.ts`, and `node tools/pause.mjs` in Chromium with software rendering on Medium.

**To check on a phone:** whether a swipe from either round button steers and a tap still presses it, whether the music comes back after a pause and
after a call during a pause (iOS Safari above all), and that the picture stays when the phone wakes with the sheet open.
