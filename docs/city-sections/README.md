# Sections of each city's own

Some straight streets of the course now look like a place that only one city has.

![Kyiv's bridge on Max; a narrow street in Lviv on Max; the bridge in Comic on Medium; the narrow street in Comic on Lite](sections.webp)

- **Kyiv, a bridge:** a cable-stayed bridge with a pylon in the middle, cables, railings and lamps, over a river between quays.
- **Lviv, narrow streets:** Serbska, Virmenska and Staroievreiska. Setts from wall to wall, stone strips along the houses,
  lanterns on brackets, shop boards, café tables and strings of lights. Houses stand closer than on a usual street.
- **The course is the same.** Lanes, officers, cash, speeds and turns do not change, so there is no new route set. Every
  recording, link and daily run replays as before, in either city.
- **Where:** the bridge takes the straight streets that have no van and lie between open streets or crossings, from the fourth section on, and
  never two in a row. The narrow look takes the straight sections of the three streets under the same condition
  ([which sections may meet](../route-transitions/README.md)).
- The sign in the HUD reads "Bridge" or "Old street" (in Lviv, the street's name where the street begins).

## In the code

`game/src/visual/sections.ts` draws the bridge and decides where it stands. `game/src/cities/lviv.ts` draws the narrow street.
`game/src/cities/restyle.ts` wraps a route to change how a section looks and nothing else. All of it loads with a run, and the
critical path is 229.2 of 230 KB.

`game/tests/city-sections.test.ts` checks that the course under both looks is unchanged, that the sections meet without holes and
that walkers stay on the footways.

**Rollback:** revert the commit. No stored data depends on it.

**Assumptions:** the bridge is a type, not a copy of a real one. The three streets being narrow and paved with setts is general
knowledge, not checked against a map or photographs.

**Not verified:** a phone. Captures and load checks use software rendering.
