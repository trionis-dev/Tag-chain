# Fight encounters: gameplay plan (draft)

## Outcome
A runner who meets a "brawler" obstacle stops for a short duel. Win: keep running. Lose: pay a price and keep running. Serves the runner role first; the chaser role replays the same duel from the recording.

## Smallest valuable slice (v1)
- One new obstacle kind `brawler` (registry entry, no special case), one opponent look, one duel type.
- Duel: 6-8 s, deterministic, fixed 60 Hz, inputs only (no Date.now, no Math.random; opponent pattern from the run seed).
- Controls (phone, thumbs): **Strike** (right), **Block** (left), **Dodge** (swipe up/down). Three inputs total.
- Opponent telegraphs: high hit, low hit, heavy hit (readable in under 1 s). Correct answer: block high, dodge low, strike during the heavy wind-up.
- Win: opponent health to 0 before the timer ends, or most hits landed. Lose: runner health to 0 first.
- Cost of time: the chaser keeps closing while the duel runs (the run clock does not stop). A long duel is the real price.
- Lose result: pay a bribe (existing wallet rule) and a 1.0 s stagger; never an instant run end. Win result: small cash bundle and 1.0 s of immunity.

## Flow
1. Telegraph: brawler visible 2 s before contact, distinct silhouette and colour (rule: recognisable in 2 s).
2. Contact: camera slides to a side-on 2D framing, HUD swaps to 3 buttons.
3. Duel: 6-8 s.
4. Result flash 0.5 s, camera returns, run resumes in the same lane.
Reduced motion: no slow-mo, cut instead of slide.

## Out of scope for v1
Combos, special moves, several fighter types, character stats, gear, online play, duels for the chaser role in live play. Chaser sees the recorded duel only.

## Data and tests
- Recording version bump; old recordings skip fight events without crashing.
- Duel is a pure function `duel(state, input)`; unit tests: determinism (same seed and inputs, same result), each telegraph has a counter, timeout rule, old recording loads.
- Budget: report triangle/draw-call/size numbers from `npm run budget`; no new texture over the current limit.

## Phases
| Step | Deliverable | Verified by |
|---|---|---|
| 1 | Duel logic + tests (no visuals) | Vitest, determinism test |
| 2 | Brawler obstacle + trigger in the run, plain placeholders | shots.mjs capture, 2 s recognisability check |
| 3 | Duel UI, camera slide, buttons | phone playtest on preview |
| 4 | Recording support + chaser replay | test + capture |
| 5 | Tuning (duration, damage, price) from owner feedback | owner playtest |

## Assumptions
- The opponent is a street brawler, not an officer (no fighting the police; avoids real-insignia and taste risk).
- Duel does not freeze the chase clock (adds tension, avoids a free pause).
- Lose is never game over, so flow is kept.

## Owner decisions
1. Opponent identity: street brawler (recommended) vs. other.
2. Does the chase clock keep running during the duel (recommended: yes)?
3. Is losing a duel a payment only (recommended) or can it end the run?
