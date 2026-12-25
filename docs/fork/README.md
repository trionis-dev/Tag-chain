# A fork in the road (city-20, city-21)

A new kind of section: a park whose alley parts in two. The player chooses the way.

- **Shortcut** (asphalt, orange board with an officer and chevrons): 0.4 m/s faster for both roles, more officers, no cash.
- **Long way** (pale paving, green board with two bundles): fewer officers and a trail of five bundles.
- **Choice:** the lane at the parting, 8 m into the section, picks the alley. The middle lane leads to the long way. The sign says
  which way is which 45 m ahead. Each alley has all three lanes, and the choice cannot be changed until they meet at 100 m.
- **Chase:** nobody can be touched, lunged at or followed in the slipstream across the island. A chaser who is ahead where the
  alleys meet makes the tag.
- **How often:** from the second stage on, about one section in seven or eight; the first usually after 80 seconds.
- Both cities have the same fork. The rules are in `game/src/fork.ts`, the scenery in `game/src/visual/sections.ts`.
- The HUD (`hud.ts`) and the fork's scenery now load with a run and not with the menu: critical path 228.9 of 230 KB.

## At first sight

On a phone held upright the outer board used to leave the screen on the last twenty metres, the sign was one blue line, and
nothing said that the middle lane goes the long way. Now three things say the same in the same two colours, orange and green:

- **The sign** has a half for each way. The half the player's lane leads to is lit, and changes with the lane.
- **The boards** stand closer together, with a picture of what waits: an officer, or bundles.
- **Arrows** on each lane, from 13 m before the entry, in the colour of the alley the lane leads to.

![Before above, now below, 20 m ahead: Kyiv on Medium, Lviv on Medium in Comic, Kyiv on Lite in Comic, Lviv on Lite](at-a-glance.webp)

Only the picture and the sign changed: rules, route sets and recordings are the same. A fork draws at most 11,014 triangles on
lite in Kyiv and 13,162 in Lviv (limit 15,000), 57,220 on max (limit 180,000).

**To check on a phone:** that a new player picks a way on purpose at the first fork, and that the sign can be read at a run.

## Balance (bots, not people)

`node tools/balance.mjs --curve city-20`, 200 seeds. The runner bot takes the long way until its wallet covers a bribe.

| Check | Target | city-20 |
|---|---|---|
| Casual runner, median | 2-3.5 min | **3.67** |
| Skilled runner, median | 10-16 min | 10.45 |
| Expert runner: median, reaching 30 minutes | 12+ min, 10-30 % | 18.21, 19 % |
| Skilled chaser: median, p10, caught | 2.5-5 min, 1+ min, 90 %+ | 4.29, 2.64, 100 % |
| Lunge share of touches | 15-40 % | 16.7-32.2 % |
| Cash offered per minute, skilled | at most $848 | $750 |

Outside the target (bold): the casual run is ten seconds long. The load ratio of runner to chaser is 0.86-1.14 for casual bots.
For skilled ones it is not comparable after minute 6: that pass has no catches, so the slower chaser falls far behind.

**Recordings and links:** older sets are untouched, so links made on them replay. Saved chains stay stored but are no longer matched.

**Rollback:** in `routes.ts`, `current` back to `city-18` and `dailySet` to `city-19`. Keep both new sets registered.

Capture (software rendering, before the change above): `run.webp`, Kyiv on Max and Lite, Lviv on Medium as the chaser and in Comic on Lite.

**Not verified:** a phone, people instead of bots.
