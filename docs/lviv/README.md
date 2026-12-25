# Lviv, the second city

The menu's city list has Kyiv (still the default) and Lviv. The choice is kept in the browser. A city changes the picture
alone: routes, rules, recordings, duels and the daily run are the same in both, so every saved run replays in either.

![Menu; Rynok Square; the Town Hall at a bend; an old-town yard; Doroshenka; the Opera; Sykhiv](streets.webp)

## The streets

A run goes round eleven real streets, two or three sections of 108 m each, and starts again. The street's name stands on
plates by the houses and in the HUD where the street begins. The order is a tour, not a map: the streets do not meet like
this in the city, and the bends, crossings and yards along them come from the game's route.

| Street | Drawn as | Landmark |
|---|---|---|
| Rynok Square | setts, tram, three-bay burgher houses, the Black House | Town Hall, a fountain with a figure |
| Serbska | [narrow](../city-sections/README.md): setts from wall to wall, lanterns, café tables | |
| Doroshenka | setts, tram, Secession houses with majolica | a corner house with a dome |
| Pekarska | setts, no tram, two to four storeys | the neo-Gothic palace at No. 50 behind its fence |
| Chervonoi Kalyny Avenue, Sykhiv | asphalt, tram, nine-storey panel houses set back behind lawns | Church of the Nativity, five gilt domes |
| Sykhivska | asphalt, panel houses | |
| Horodotska | setts, tram | Church of Sts Olha and Elizabeth |
| Svobody Avenue | setts, trees on one side | Opera |
| Virmenska | narrow, as Serbska | bell tower of the Armenian Cathedral |
| Ruska | setts, tram | Korniakt Tower and the Dormition Church |
| Staroievreiska | narrow, as Serbska | |

- A landmark stands in the building line on straight streets and faces the runner on the outside of a bend.
- Lviv has no metro, and the route's tiled underpasses, arcades and halls would pass for one: all of them are drawn as
  streets at ground level.
- Yards between old houses have galleries with iron rails on every storey; Sykhiv keeps the panel yard.
- Two trams run on the road beside the pavement, one in each lane, and change lanes from street to street: the new
  low-floor one (30 m, five parts, lime yellow, black glass, green roof edge) and the old one (18 m, two halves, red and
  white). They bend at their joints, and carry no lettering or badges. The tracks turn into the side streets with them
  ([route transitions](../route-transitions/README.md)).

![Top: a capture of the game on Rynok Square; bottom: the two models alone, outside the game](trams.webp)

The picture shows the plain models, which lite still draws. Medium and max have smoother ones: [cars and trams](../visual/traffic/README.md).

## Triangles on lite

A pavement with both trams in view took 15,212 triangles of the 15,000 lite allows. Posts, glass joints and lines on the
plain trams were whole boxes; now only the face that can be seen is drawn. The new tram went from 1,086 to 726 triangles
a set of parts, the old one from 862 to 542, and the pavement to 14,456. The trams look the same:

![Lite, the old model above and the trimmed one below](lite-trams.webp)

The budget check can now measure this city: `npm run budget` still takes Kyiv, and after `npm run build`

    node tools/budget.mjs --city lviv --tier lite --scene

draws every section type and stops before the long memory part. All three tiers pass in Lviv, lite passes in Kyiv.

- The check samples a few points of each section. A closer look, every 12 m, found single frames about 1 % over the limit
  on lite in both cities (15,182 at most). Left as it is.
- Memory over many runs in Lviv was not measured. To check on a phone: trams on lite, close to the pavement.

## What is true and what is not

Checked against OpenStreetMap (read 2026-12-23): surfaces, tram tracks and their 1,000 mm gauge, the usual number of
storeys along these streets. Checked against photographs: the Town Hall, the Black House, houses on Rynok and at
Doroshenka 21, the Opera, the Korniakt Tower, the view along Chervonoi Kalyny Avenue, both trams. From written descriptions only:
Pekarska 50, the Nativity church, the Armenian bell tower, Sts Olha and Elizabeth, the Secession details.

Not true to life: towers are about six tenths of their height, so that a phone held upright shows them; distances are
the game's; shop signs are plain words (coffee, books, bakery), not real shops; the name plates' design is a guess.

## References

Looked at, not copied: no photograph or map data is in the game or in this repository.

- Photographs on Wikimedia Commons: `2023-12-30 Lviv old town - Lviv City Council - 1` and `- 2`, `Lvov, Rynok, východní strana`, `Rynok Square 1957`, `11 Market Square, Lviv (04)`, `2022 Львів Чорна Кам'яниця`, `21 Doroshenka Street, Lviv (01)`, `19 Doroshenka Street, Lviv (22)`, `Lviv National Opera, Lviv, Ukraine`, `46-101-1483 Lviv Opera SAM 7712 Panorama`, `46-101-9012 Lviv SAM 2213`, `Sykhiv, prospekt Chervonoi Kalyny (3)`.
- Trams, same source: `Electron T5L64 Nechuia-Levytskoho`, `Electron T5L64 (№ 1179)`, `Tatra KT-4D у Львові`, `2017-05-25 Tatra KT4 on Market Square, Lviv`.
- Interactive Lviv of the Center for Urban History: [Rynok 4](https://lia.lvivcenter.org/en/objects/rynok-4/), Rynok Square, Doroshenka 15, Pekarska 18 and 50a, the church at Chervonoi Kalyny 70.
- [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors; [trams in Lviv](https://en.wikipedia.org/wiki/Lviv_tram).

## In the code

`src/cities/lviv.ts` holds the streets, landmarks, rails, plates; `src/cities/trams.ts` the trams (`tram-look.ts` their shape on medium and max); `src/city.ts` is what a city may change;
`src/skins/lviv.ts` loads the three images that `node tools/make-lviv.mjs` paints. A player in Kyiv downloads none of it.
Captures: `node tools/shots.mjs <dir> max lviv`.
