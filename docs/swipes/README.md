# Swipes that steer

Missed swipes are on the playtest list. These strokes of a thumb got lost or came late, and now steer:

| Stroke | Before | Now |
|---|---|---|
| Diagonal up at 45° | a dash or nothing | a lane change, up to 50° from the horizontal |
| Diagonal down past 45° | nothing | a lane change, up to 60° |
| Short diagonal flick (12 to 21 px) past 45° | nothing | a lane change, at the same angles |
| Down first, then sideways in one touch | nothing | a lane change after a whole swipe (22 px) sideways |
| Quick level stroke | after 22 px | after 12 px, if within 250 ms and at least twice as long as high |

In the test's stroke (60 px in 160 ms) the answer comes 32 ms sooner.

What did not change: one touch is one action; a second swipe counts at once; a swipe up within 40° of the vertical is a dash; a swipe down,
a tap that trembles, a resting finger that drifts and the home gesture do nothing. Keys, rules and recordings are the same: a
recording stores the action and its tick, not the stroke.

The recogniser is `Swipe` in `game/src/input.ts`. `game/tests/swipes.test.ts` states which strokes must steer; four of its seven
tests fail on the recogniser from before.

**Not verified:** a phone. The strokes are drawn by the test, not by people. To check: swipes with either thumb while holding the
phone in one hand, a dash right after a lane change, and whether a dash that leans still comes.
