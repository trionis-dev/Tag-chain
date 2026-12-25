# The run answers the player

Four small effects that come up in every run, the same in Kyiv and Lviv. View only: the simulation, routes and recordings are
untouched, so saved chains and duels replay as before.

![Notes on the way to the wallet, a close call on the left, the shield, the shield breaking; the shield on lite, pigeons, passers-by in Lviv](run.webp)

- **Cash flies to the wallet** (`game/src/hud.ts`, `run.css`): three notes leave the runner's hands, the sum jumps when they land, and the
  light round it grows with every bundle in a row, gold from the third on.
- **A close call lights the edge of the screen** on the side of what the player slipped past (`dodge.ts` reads the side from the state).
- **The shield shows.** On medium and max a glass bubble that flickers in its last two seconds and breaks into shards on a hit
  (`visual/particles.ts`); on lite six plates that circle the runner and fly apart (`visual/alive.ts`). The chaser sees it too.
- **The street notices** (`visual/alive.ts`): passers-by look round, and two in three step aside with a small jump, early enough to be in an
  upright phone's picture. Pigeons on free road fly up from under the runner's feet: 60 % of the open sections with room for a flock.

No new draw call, texture or geometry: the bubble and shards are quads of the particles' draw, birds and plates are pieces of the crowd's
batches. The effects load with a run. Reduced motion: no flying notes and no jumping sum, only a soft light.

**Tests:** `game/tests/run-feedback.test.ts`.

**Captures:** real frames, 390 x 780, software rendering. The shield was switched on, and the hit provoked, by a capture script.

**Not verified:** on a phone.
