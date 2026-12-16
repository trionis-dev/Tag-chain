# Run feedback (feat/feedback)

The camera orbit and slow motion are gone; good play is now answered by small DOM feedback over the run and a fuller
result screen. View layer only (`game/src/ui.ts`, `style.css`, `strings.ts`, `main.ts`; helpers in `game/src/feedback.ts`).

- Result screen: run time (m:ss from the simulation's tick count at 60 Hz), bribes paid (runner) or taken (chaser),
  this role's near misses, and the best distance per role (`tag-chain.best.runner`, `tag-chain.best.chaser`) with a
  "New best" / "Новий рекорд" mark. Only a saved run counts. The menu shows the stored bests in one line under the role buttons.
- Cash pop: "+$N" rises from the right end of the wallet line on a pickup and grows 8 % per pickup within 2 s (the sound's row window), up to 1.4×.
- Near miss: "Close!" / "Близько!" on the left under the HUD, "x2", "x3" for near misses within 4 s of each other.
  Only a late dodge counts (the player steered at most 0.5 s before passing beside the obstacle, `closeCall` in
  `feedback.ts`): the simulation reports every pass beside an obstacle, about 17 a minute. The captures below were
  made before this rule, with the autopilot playing, so they show the label on every pass.
- Hit kick: a 160 ms decaying shake of the canvas (CSS transform through Web Animations, camera untouched).
- Bribe: the wallet line flashes red (runner) or green (chaser) next to the existing notice.
- `prefers-reduced-motion`: no kick, the pop and the label only fade (no movement or scaling).

Captures: 360 × 640, device pixel ratio 2, Lite, headless Chromium (SwiftShader), `?debug` with the autopilot playing
the local role. Animations were paused for the run captures so the frame stays still. Made with a one-off Playwright
script (not committed).

| File | What |
|---|---|
| `uk-runner-cash-pop.jpg` | "+$100" at the wallet line, "Близько! x3" label |
| `en-chaser-near-miss.jpg` | "Close!" as the chaser |
| `uk-runner-result-new-best.jpg` | runner result, first run: "Новий рекорд!" |
| `uk-runner-result-best.jpg` | the same run again: best not beaten, "Рекорд 19422 м" |
| `en-runner-result.jpg` | runner caught: 3 bribes paid, new best |
| `en-chaser-result.jpg` | chaser result: bribes taken, near misses |
