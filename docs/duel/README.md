# Challenge duels

A finished run becomes a link, and the menu makes one without a run. Whoever opens it runs the same street, with the same start wallet and against the same
opponent, next to the challenger's recording. Everything is in the link: no server, no names, no tracking.

## Link

`?challenge=<seed>&role=<role>&goal=<metres>.<ticks>.<wallet>.<set>&run=<payload>`

| Part | Content |
|---|---|
| plain fields | enough for a target challenge on their own; they come first, so a cut link loses the recording first |
| payload | base64url of: version 1, flags, set, course revision, seed, ticks, metres, both start wallets, the challenger's inputs, the opponent's inputs if it was recorded, a 4-byte checksum. Numbers are varints; inputs use the frozen recording wire (`wire.ts`) |

Limit: 2,000 characters for the whole link. Order of fallback when writing: full, opponent cut at the run's end, opponent
left out (runner only), target only, seed only. When reading: recording, target, seed, menu with a notice.

Measured with the bots, base address of 38 characters: 47 s run 129 characters, 3:49 chaser run with a recorded runner 480.
The inputs of a clean 30 minute bot run take about 1,500 characters.

## From the menu

**Challenge** in the menu (`challenge-menu.ts`, a chunk of its own) has the side to play and two ways in:

- **New street:** a seed to run at once or to send as `?challenge=<seed>&role=<role>`. The street stays for the visit, so the
  one that was sent can be run afterwards. A seed link names no route set: it opens on the set that is current then. The result
  screen's link names its own.
- **Got a challenge:** a number from 1 to 999999, or a whole link, alone or inside a message (`challenge-entry.ts`). A link is
  read by `readChallenge`, the same as the page address, whatever address stands before it; the page never goes there. Its own
  role wins. The seeds of the scripted opponents (3, 5, 8, 27, 56) are refused, but a duel link may name them.

What is wrong with an entry is said under the field, also when a duel names a route set that this build lacks.
`npm run build && node tools/menu-challenge.mjs [folder]` plays the screen on phone sizes and captures it.

## Checks on an opened link

Size and alphabet, checksum, version, known set (rules 5 or later) and course, ranges, no trailing bytes, inputs in order and
before the end, `validate` from `recordings.ts`, same seed and role as the plain fields, and a distance the time allows. Then
the recording is replayed behind the loading screen: if it does not reach the stated metres it is not raced, only the target
is. The checksum finds damage; it is not a signature, so a made-up target that is possible in the time is accepted.

## Catch me

A caught runner's link can also be played as the chaser of that recording: `docs/catch-me/README.md`.

## Rules of a duel

- Runner: farther wins. Chaser: a catch in fewer metres wins, because a chaser's run ends with the catch.
- The gap compares both runs at the same tick. Without a recording it uses the target's average pace.
- The figure on the street blocks nobody and the simulation never sees it. It fades when it stands in the player's space.
- Cost: at most three draw calls (figure, line), no new image. The code loads only for duels (`duel-view`, `rival`) or during a run (`duel`, `card`).

## Sets, styles and screens

- New links are made on city-24, daily ones on city-25. Links made on city-11 to city-23 replay there. Links from normal runs before the sprint name city-10 and replay there
  without it. Older ones name city-8 or city-9 and replay there, with the
  courtyard parking they were run with. `tests/duel.test.ts` holds two such links as frozen samples.
- Comic: the challenger gets the ink line inside the body, on every tier. Classic has no code for it.
- A card from a phone on its side shows a closer part of the last picture.
- While the invitation is read, the run's files download as they do in the menu (`ahead` in `duel-view.ts`).
- Lite in a duel draws about 17,000 triangles at most in the captures (an ordinary run's budget is 15,000): the challenger is
  about 3,000 of them.

## Captures

390 x 780, headless Chromium (software rendering), `?debug`, made with a one-off Playwright script (not committed).

| File | What |
|---|---|
| `invite-uk.jpg` | an opened link, Ukrainian |
| `medium-run.jpg` | Medium: 3 m behind the challenger (blue figure) |
| `lite-line-uk.jpg` | Lite, chaser: 15 m before the line where the challenger's run ended |
| `lite-result-uk.jpg` | short of the target |
| `card-solo.jpg`, `card-duel.jpg` | the 720 x 960 PNG cards of a solo run and a lost duel (converted to JPEG here) |
| `menu-uk-360.jpg`, `menu-en-412.jpg` | the menu, 360 x 640 and 412 x 915, made with `tools/menu-challenge.mjs` |
| `challenge-uk-360.jpg`, `challenge-en-412.jpg`, `challenge-uk-844.jpg` | its challenge screen, also on a phone on its side |
| `problem-uk-360.jpg` | a number out of range |
| `max-comic-run.jpg` | Max, Comic: the challenger with the ink line, a link made before city-10 |
