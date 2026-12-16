# Decision: how the brawler duel is built (fight foundation)

Goal: a runner who touches a `brawler` fights a short, deterministic duel and the run goes on; the chaser role replays the same duel from the recording. Owner decisions already taken (docs/fight/plan.md): the opponent is a street brawler; the chase clock keeps running during the duel; losing costs a bribe only.

## Options (numbers are measured in this step unless marked estimate)

| | Option | Frame cost | Recording | Replay | Main risk |
|---|---|---|---|---|---|
| a | Duel as per-actor state inside `step()` (fields on the actor, rules in `advance`) | none | duel answers are ordinary inputs | exact | `advance` and `Actor` grow; every existing frozen state comparison sees new fields; harder to unit test the duel alone |
| b | Pure `duel.ts` (`start`, `step(duel, answer)`) driven by `step()`; the sim state holds one optional `duel` | none (a few integer ops per tick while a duel runs) | duel answers are ordinary inputs | exact: same inputs, same state | one more branch in `step()` |
| c | Separate mode outside the simulation (own loop, own clock) | none | needs a second input stream and clock | must be stitched to the 60 Hz sim | chase clock and replay drift; breaks "inputs only, one clock" |

Input encoding for duel answers:

| | Option | Wire cost | Risk |
|---|---|---|---|
| i | Reuse the existing four actions while a duel runs: L block, R strike, J or S dodge | 0 bytes, wire alphabet unchanged | an old build would read them as lane changes, hence the version bump |
| ii | New Action values (block, strike, dodge) | alphabet needs 3 bits; every stored recording changes encoding | breaks the packed format of all old recordings |

Numbers: the packed input format keeps 2 bits per action (`wire.ts`); a perfect fighter's duel is 6 inputs in about 180 ticks (`tests/fight.test.ts`, early seed).

Chase clock: the runner stands still, the chaser keeps moving at full speed. With the chaser `config.lead` (6.5 m) behind, he arrives in about 0.6 s (6.5 m at 11.15 m/s): a runner with less cash than the bribe is caught during the duel, a richer one pays the bribe (chaser set back 1.5 s, 2 s immunity) and fights on. This is the plan's "real price"; tuning is step 5 of the plan (owner playtest).

## Five views

- Art: placeholder only (the brawler wears the existing `puffer` figure look, the panel is plain text and three buttons). No texture, no model: nothing to license. Art is a later step.
- Performance: no draw calls, triangles or bytes added (the duel panel is DOM). While a duel runs the sim does one `duel.step` per tick (integers only).
- Gameplay: three inputs, three telegraphs, one counter each (high: block, low: dodge, heavy: strike while he winds up); strikes land only on an open opponent. Telegraph 34 ticks (0.57 s) for high and low, 54 (0.9 s) for heavy: readable in under 1 s on a phone. Win by health or by more hits landed; a tie loses.
- Player: buttons answer on pointer down (no click delay); swipe up or down also dodges, but only while a duel runs, so lane swipes feel the same as before. Losing is never a game over by itself.
- Rights and privacy: opponent is a street brawler, no uniform, no insignia, no real brand. No personal data in recordings (inputs only).

## Decision

b + i. `duel.ts` is a pure module; `step()` runs it for the runner while `state.duel` exists and applies the result (win: one bundle and 1 s immunity from being caught; lose: one bribe at the current price, never more than the wallet, and a 1 s stagger). Duel answers are the existing actions, so recordings stay inputs-only and the packed wire format is unchanged; a chaser replay is the same `step()` fed with the recorded runner inputs.

Versioning (a deliberate deviation from the first brief, which asked to bump `courseRevision`): brawlers do not touch `generate()` (the old straight course); they live in a new frozen route set `city-7` (rules 7). Courses are versioned by set in this repo, so city-1..6 stay bit-identical and their stored recordings keep replaying, while a recording with duel inputs is version 4 and exists only on a rules 7 set (`validate()` rejects any other pairing). Bumping `courseRevision` would have invalidated every stored city-1..6 recording and every frozen fixture for no gain. New runs use city-7 only on the preview address (`?fight`); `current` stays `city-6` until the owner releases it.

## Rejected

- a: couples duel rules to `advance` and changes the shape of every actor.
- c: a second clock; replay would need to stitch two streams.
- ii: changes the packed encoding of all recordings.
- Bumping `courseRevision`: invalidates frozen city-1..6 fixtures and stored chains for no benefit (see above).

## Not decided here (owner)

Duel length and prices (`config.duel`), the chase gap during a duel (see the chase clock note: a 6-8 s duel is longer than the 0.6 s gap), whether `?fight` becomes the default set, brawler art and camera slide.
