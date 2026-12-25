# The dawn: a reward for 30 minutes, and steps on the way

A runner who stays free for 30 minutes used to get the usual result screen and one line of text. Now the night ends with them.

![The dawn in Kyiv and in Lviv on Max; Lviv on Lite; a caught runner's result](dawn.webp)

## The dawn

- **Light:** from minute 27 the day clock runs back through sunset to a low sun, and the weather clears. Every run ends in the
  same light, whatever hour it began at (`visual/daytime.ts`, `runLook`).
- **The end of the run** (`dawn.ts`, a chunk fetched in the last minute): seven seconds. The runner looks back at the chaser, who
  has stopped. Then the city: in Kyiv a bridge with its pylon, in Lviv the Town Hall or the Opera. A tap skips it.
- **After it:** the "Dawn" hoodie, the only one in two colours, and *Nobody caught me!* on the card.
- Only the player's own runner sees the scene. A chaser whose runner got away sees the first light and the usual end.

## Steps

| Minutes free in one run | Opens |
|---|---|
| 2 | orange cap |
| 5 | teal hoodie |
| 10 | white cap |
| 15 | cherry hoodie |
| 20 | cream hoodie |
| 30 | "Dawn" hoodie |

- Reaching a step shows a line during the run. A caught runner's result shows the time left until dawn and the steps on a bar.
- The numbers come from bots on `city-20` (200 seeds): a casual runner is still free after 2 minutes in 56 % of runs, after 5 in 33 %
  and after 10 in 1.5 %. A skilled one reaches 10 minutes in 56 %, 20 in 5 % and 30 in 1.5 %.
- Minutes are game time. The clock quickens, so 30 of them last about 24 real minutes.
- Runs from before the steps count only if they are played again: their length was not kept.

## What does not change

Rules, route sets, recordings and links. The scene moves a copy of the finished run's last state for the picture only.

**Playtest:** `?debug&dawn` starts a runner's run half a minute before the end, with cash for every bribe. Nothing is stored.

**Rollback:** revert the commit. Pieces already opened stay in the browser's storage and are ignored.

**Assumptions:** the scene's length, its places and which piece belongs to which step.

**Not verified:** a phone; people instead of bots.
