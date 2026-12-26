# Next tasks

One task is one branch from the current `main` and one pull request; take any free task.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB (231.6 KB on `main` now); released route sets, saved recordings and challenge links keep working; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

## 1. A challenge link can be sent when the share sheet or the clipboard is missing

`game/src/send-link.ts` sends a challenge link from the result screen and from the challenge screen of the menu. On a phone with a coarse pointer it opens the share sheet. If the player closes that sheet, nothing more happens. Otherwise, and on other devices, it copies the link. If the clipboard refuses, the link is put in a selected field under the button so it can be copied by hand. No test calls `send` directly.

- Done when: tests cover a share that succeeds, a share the player closes, a share that fails and then copies, a clipboard copy, and a clipboard that refuses and leaves the link in the field.
- A closed share sheet is not treated as a failure, and the field is not added twice.
- The tests are deterministic and do not need a real share sheet or clipboard.
- The way a link is sent, and the words around it, stay as they are unless a test shows a fault.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.

## 2. The cast capture script starts from the menu that is in the game now

`game/tools/README.md` says `game/tools/cast/game-shots.mjs` does not run now: it waits for the 3D menu that the illustrated menu replaced. The script is meant to capture the people of version 2 in a run, behind the runner and in the orbit, at a grandmother's and a woman's strike.

- Done when: `npm run build && node tools/cast/game-shots.mjs <folder>` starts a run from the current menu and writes those captures, or the page says plainly that the script is kept only as a record and names the script that takes the same pictures now.
- If the script runs again, the captures are real frames of the current game, and `game/tools/README.md` no longer says that it does not run.
- Released route sets, saved recordings and the look of a normal run stay as they are.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.
