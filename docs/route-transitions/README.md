# Sections that fit together (city-22, city-23)

A course used to put almost any two kinds of section side by side: a bridge ran into a courtyard's arch, a yard opened onto
the stairs of an underpass. Now neighbours have to be places that could adjoin in a city.

![Top, before: bridge into a yard, bridge into a fork, narrow street into a yard, tracks cut at the footway. Bottom, now: bridge to a crossing, pavement to a yard, narrow street to a pavement, tracks turning into the side street](joins.webp)

| Section | May touch |
|---|---|
| Street, pavement, turn | anything, but not the inside of a metro run |
| Courtyard | street, pavement, turn |
| Underpass, arcade, hall, bending underpass, metro escalators | street, pavement, turn |
| Park, fork | street, pavement, turn, crossing, each other |
| Bridge (Kyiv) | street, pavement, turn, crossing |
| Narrow street (Lviv) | street, pavement, turn, crossing, another narrow street |

- **Course:** the rule is `joins` in `game/src/routes.ts`, and only sets with `joins: true` draw by it: `city-22` for normal runs and
  `city-23` for the daily run. City-1 to city-21 draw exactly the courses they always drew.
- **Looks:** the bridge and the narrow street ask the same rule about both neighbours, on every set. Where one does not fit, the
  section stays an ordinary street. This changes the picture of older recordings, not their course.
- **Weights:** yards and forks 4 instead of 2 and 3, streets 4 instead of 3. Half the sections can no longer draw a yard or a fork.
- **Share of sections, city-20 and city-22** (at least 300 seeds, 110 sections each): courtyards 10 and 8 %, forks 14 and 10 %, parks 11 and
  6 %, streets, pavements and turns together 36 and 51 %.
- **Bridges and narrow streets** come up 2.3 and 2.9 times in the first 60 sections. The first one now comes within four minutes
  in most runs, not within two.

## Tram tracks in Lviv

- Beside a pavement the tracks turn into the side streets at both ends, along the way the trams take. The tracks of a street
  before or after it leave through the same side street.
- Tracks on the road run through the whole of a tram street. If a yard, a park or a fork stands in its middle, its road has none.
- Where there is no side street, at a street's last section or at a yard, they end two metres short on a band of pale stone, and a
  span wire holds the contact wires.

`tracksOf` in `game/src/cities/lviv.ts` gives the tracks as lines, so a test can follow them.

## Balance (bots, not people)

`node tools/balance.mjs --curve city-22`, 200 seeds. The chaser's edge is that of city-20.

| Check | Target | city-20 | city-22 |
|---|---|---|---|
| Casual runner, median | 2-3.5 min | **3.67** | 3.38 |
| Skilled runner, median | 10-16 min | 10.45 | 10.37 |
| Expert runner: median, reaching 30 minutes | 12+ min, 10-30 % | 18.21, 19 % | 18.23, 22.5 % |
| Skilled chaser: median, p10, caught | 2.5-5 min, 1+ min, 90 %+ | 4.29, 2.64, 100 % | 4.01, 2.63, 100 % |
| Lunge share of touches | 15-40 % | 16.7-32.2 % | 17.5-33.1 % |
| Cash offered per minute, skilled | at most $848 | $750 | $773 |

**Tests:** `game/tests/route-transitions.test.ts` draws 500 courses for each city, normal and daily, and allows none of the pairs
above to be broken; it also follows every tram track to its end. `joints.test.ts` and `city-sections.test.ts` check for holes.

**Rollback:** in `routes.ts`, `current` back to `city-20` and `dailySet` to `city-21`. Keep both new sets registered. Saved chains
stay stored but are no longer matched as opponents.

**Not verified:** a phone; the side streets the tracks take are not compared with a map.
