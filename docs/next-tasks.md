# Next tasks

One task is one branch from the current `main` and one pull request; take any free task. The best of the day for the daily run is already under way on its own branch.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB (230.5 KB on `main` now); released route sets, saved recordings and challenge links keep working; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

## 1. The pause sheet keeps the keyboard, and the pause button ignores swipes
With the sheet open, the sound button shows through it at the lower right, and Tab moves focus out of the sheet to the page and then to that button (`game/src/pause.ts`). A swipe that starts on the pause button at the lower left does not steer and can open the sheet.
- Done when: focus stays on the sheet's three buttons while it is open and returns to the run after it closes; the sound setting cannot be changed from the keyboard while paused, and the sound button does not look available; a drag that starts on the pause button and travels like a swipe does not pause, a tap still does.
- Resume, start over, leave, Escape and P work as now; `game/tests/pause.test.ts` and `node tools/pause.mjs` pass, with checks for the new cases.

## 2. The chosen language survives a reload
The menu language button switches Ukrainian and English for the current visit only (`toggleLanguage` in `game/src/ui.ts`); a reload goes back to the browser language.
- Done when: a chosen language is still used after a reload and on the next visit; with nothing saved the browser language decides, as now; missing or blocked storage does not break the menu; a test covers saving, reloading and the fallback.

## 3. The fork reads at first sight
The roadmap still asks whether the choice at a fork is clear at first sight. A sign and a HUD line (`hud.ts`) name the shortcut and the long way about 45 m before the split.
- Done when: in captures at phone portrait size, the shortcut and the long way can be told apart before the lanes split, in both cities and both looks; fork rules, released sets and replay of old recordings stay as they are; before and after captures are in `docs/fork/`.

## 4. Swipes that feel late or get lost
The recogniser in `game/src/input.ts` acts at 22 CSS px, or on a flick of 12 px within 250 ms. Missed swipes are on the playtest list.
- Done when: diagonal swipes, short flicks and a second swipe right after the first have tests that state which must steer; any change makes lane changes answer sooner or more reliably without turning a vertical swipe or the home gesture into a lane change or a dash; recordings still replay tick for tick.

## 5. Sound comes back after a pause, a call or a locked screen
Music and effects share one audio context (`game/src/audio/control.ts`); coming back to the page resumes it only when sound is on and the run is not paused.
- Done when: after a pause, a call during a pause, or a locked and woken screen, music and effects play or stay muted exactly as the sound setting says; switching sound off and on while paused starts nothing until the run goes on; tests cover these orders where the audio context can be faked, and what only a phone can show is listed as not verified.
