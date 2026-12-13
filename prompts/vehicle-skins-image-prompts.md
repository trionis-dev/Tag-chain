# Image prompts for vehicle skins (for an image generator)

Purpose: owner reference sheets and texture sources for at least 34 vehicle types, each with a look for the three
quality tiers (lite, medium, max). Same workflow as `gameplay-v2-image-prompts.md`: generate, check, add to
`game/assets-src/vehicles/`. The files there are sources and never ship; shipped textures are converted (WebP or
AVIF), stripped of metadata and listed in `game/ASSETS.md`.

Rights: the owner generates the images and checks the generator's terms for public and commercial use. Invented
vehicles only: no real makes or models, no badges, logos, lettering, real number plates, police or army emblems, no
protected medical emblems. Plates are blank white rectangles. No people in or near the vehicles.

## What each tier can afford (why the prompts look the way they do)

Vehicles are meshes built in code (`game/src/visual/vehicles.ts`); paint, gaps, lamps and glass are drawn by the
material, and reflections are added by the engine. A picture is therefore a guide for shape and colour, not a photo
wrapped around a box. This is what keeps 34 types inside the budgets.

| Tier | Vehicle look | Texture the vehicles may ship | Triangle target per vehicle (estimate) |
|---|---|---|---|
| Lite | Flat colours, silhouette only, no texture, no reflections | none | up to 150 (today's box car: about 130) |
| Medium | Lofted body, painted panel gaps, lamps, dark glass, sky reflection | one shared 1024 px detail atlas, about 120 KB | up to 1,500 (today: sedan 1,320, van 1,200) |
| Max | Same body, see-through glass with a simple interior, round lamps, mirrors, wheel detail | one shared 2048 px detail atlas, up to 1 MB | up to 4,000 |

Scene limits that do not move: medium 45,000 triangles, 80 draw calls, 3 MB package (2,915 KB already used), 192 MB
decoded textures; max 150,000 triangles, 150 calls, 12 MB, 512 MB. All vehicles of a tier share one material and one
atlas, so 34 types cost no extra draw calls.

Consequences for the images:
- No reflections of surroundings, no sky, no ground shadows, no dirt streaks baked into the paint: the engine adds
  light. Paint must be evenly lit and one clean colour per panel.
- Exact orthographic views (no perspective), same scale in every view, wheels round and fully visible.
- The silhouette must tell the type from 40 metres on a phone: exaggerate the one feature that names the type
  (roof box, ladder, drum, long bonnet), keep everything else plain.

## Shared style block (paste before every prompt)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF).
```

## 1. Type reference sheet (medium and max shape): run once per vehicle

File: `ref-<id>.jpg` (landscape 2720 x 1530)

```
[style block] An orthographic blueprint-style reference sheet of one vehicle: [VEHICLE]. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: [COLOUR]. Proportions consistent between views.
```

## 2. Lite sheet (flat silhouette): run once per vehicle

File: `lite-<id>.jpg` (landscape 2720 x 1530)

```
[style block, but replace "Clean studio product render" with "Very simple low-poly model with large flat faces, no
textures, flat unshaded colours"] The same vehicle reduced to its simplest readable form: [VEHICLE]. Built from about
ten plain boxes and wedges, at most four flat colours: body [COLOUR], dark blue-grey glass, near-black wheels, one
pale yellow for the headlamps. Three orthographic views at the same scale: left side, front, top. The feature that
identifies the type is kept and slightly exaggerated; everything else is removed.
```

## 3. Skins (paint schemes): run once per vehicle

File: `skins-<id>.jpg` (landscape 2720 x 1530)

```
[style block] One vehicle, [VEHICLE], shown four times in exact left side orthographic view at the same scale, in a
2 x 2 grid, each in a different paint scheme: (1) [SKIN 1]; (2) [SKIN 2]; (3) [SKIN 3]; (4) [SKIN 4]. Schemes use
at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

Default schemes when a type lists none: (1) worn white, (2) dark graphite, (3) faded brick red, (4) dusty blue.

## 4. Shared detail atlas (medium 1024 px, max 2048 px): run once

File: `vehicle-detail-atlas.jpg` (square, 2048 x 2048; the medium atlas is the same file reduced to 1024)

```
[style block, but background is flat mid grey instead of magenta] A square texture atlas in a 4 x 4 grid with thin
black grid lines, each cell one flat, evenly lit, exactly front-on vehicle detail filling its cell: a five-spoke
alloy wheel; a plain steel wheel with a hubcap; a truck wheel with a deep rim; a tyre tread strip that tiles
sideways; a rectangular headlamp lens; a round headlamp lens; a red tail lamp cluster; an amber indicator lens; a
black plastic radiator grille with horizontal slats; a honeycomb mesh grille; a blank white number plate with a
thin black border; a ribbed bus or truck floor panel; dark cloth seat fabric; a plain dashboard with round vents
and no logos; a roof beacon bar in plain amber; a rubber door seal strip that tiles sideways. No text, no symbols.
```

## 5. Max close-ups (detail the max tier models in geometry): run per size class, four times in all

File: `max-details-<class>.jpg` (landscape 2720 x 1530)

```
[style block] A sheet of six close-up studio views of an invented [CLASS] on a flat magenta background, in a 3 x 2
grid: front corner with headlamp and bumper; rear corner with tail lamp; a wheel in its arch; door handle and
mirror; the cabin seen through the side window with seats, steering wheel and a plain dashboard; the roof and its
equipment from above. Evenly lit, no reflections of surroundings.
```

CLASS values: small city car; large estate car; panel van; city bus.

## Vehicle list (id, VEHICLE text, default COLOUR, special skins)

Size class sets how much of the road a vehicle blocks later: S up to 4 m, M up to 5.5 m, L up to 8 m, XL longer.

| # | id | Class | VEHICLE | COLOUR | Skins beyond the default four |
|---|---|---|---|---|---|
| 1 | hatch | S | a small three-door city hatchback with a short bonnet and upright tail | yellow-green | |
| 2 | micro | S | a tiny rounded two-seat microcar, almost as tall as it is long | pastel blue | cream with a red roof |
| 3 | sedan | M | a plain four-door family sedan with a three-box shape | silver | |
| 4 | boxy-sedan | M | an old boxy angular four-door sedan from the 1980s with thin pillars and chrome bumpers | beige | pale green; rust-spotted white |
| 5 | estate | M | a long-roof estate car with roof rails | dark green | |
| 6 | coupe | M | a low two-door sports coupe with a long bonnet and a short tail | red | black with a thin gold stripe |
| 7 | cabrio | M | a small open convertible with the roof folded down and two seats visible | white | |
| 8 | suv | M | a tall five-door SUV with big wheels and a flat bonnet | black | |
| 9 | crossover | M | a compact rounded crossover with plastic wheel-arch cladding | orange | |
| 10 | offroader | M | an old square short off-road car with a spare wheel on the back door | khaki green | sand |
| 11 | pickup | M | a double-cab pickup truck with an open load bed | dark blue | |
| 12 | long-sedan | L | a long black executive sedan with a stretched rear door | black | dark burgundy |
| 13 | taxi | M | a sedan taxi with a plain yellow roof light box and a chequered band along the doors | yellow | white with a yellow band |
| 14 | minivan | M | a one-box family minivan with sliding rear doors | champagne | |
| 15 | panel-van | L | a tall plain panel van with no side windows and a sliding door | off-white | grey (the unmarked van stays plain) |
| 16 | delivery-van | L | a courier delivery van with a tall box body and a roll-up rear door | white with a wide orange band | green band; blue band |
| 17 | camper | L | a camper van with a raised roof, a side awning rolled up and a rear ladder | cream and teal two-tone | |
| 18 | minibus | L | a high-roof city minibus with a row of small windows and a folding front door | yellow | white with a blue stripe |
| 19 | bus | XL | a low-floor two-door city bus with a large windscreen | blue and yellow two-tone | green and white |
| 20 | trolleybus | XL | a city trolleybus with two long poles on the roof folded down | pale blue and white | yellow and white |
| 21 | tram | XL | a short single-car city tram with a rounded front and one roof pantograph | red and cream | blue and cream |
| 22 | box-truck | L | a medium box truck with a cab and a square cargo box | white cab, grey box | |
| 23 | flatbed | L | a flatbed truck carrying stacked timber boards held by straps | blue cab | |
| 24 | dump-truck | L | a dump truck with a tall ribbed tipping body | orange | |
| 25 | mixer | L | a concrete mixer truck with a striped rotating drum | white cab, red and white drum | |
| 26 | garbage | L | a refuse truck with a rear loading hopper | orange and white | green and white |
| 27 | sweeper | M | a compact street sweeper with round front brushes and an amber roof beacon | orange | |
| 28 | tow | L | a tow truck with a tilted flat platform and an amber beacon bar | yellow | |
| 29 | ambulance | L | an ambulance van with a raised roof, a plain red band along the side and a blue roof light bar, no symbols | white with a red band | yellow with a green band |
| 30 | fire | L | a fire engine with a roof ladder, side lockers and hose reels | red with a white band | |
| 31 | food-truck | L | a food truck with an open serving hatch and a striped awning on one side | teal | pink; mustard yellow |
| 32 | coffee-trike | S | a three-wheel mobile coffee cart with a small cabin and a serving window | brown and cream | |
| 33 | tractor | M | a small farm tractor with huge rear wheels and an open cab | green | red |
| 34 | motorbike | S | a naked street motorcycle with no rider, on its stand | black | |
| 35 | scooter | S | a delivery moped with a large square box on the back, no rider | red with a plain yellow box | green box |
| 36 | sidecar | S | an old motorcycle with a sidecar, no rider | dark green | |
| 37 | cargo-bike | S | an electric cargo bicycle with a big front box, no rider | blue | |
| 38 | trailer-car | L | a family sedan towing a small covered single-axle trailer | grey | |

The first 34 are the minimum set; 35 to 38 are spares in case a type reads badly on a phone.

## Checking a generated sheet before it goes into `game/assets-src/vehicles/`

1. No text, logo, badge, emblem or readable plate anywhere; no person.
2. Views are at the same scale and the side view has no perspective (both wheels the same size).
3. The type is recognisable from the side view shrunk to 64 px wide; if not, regenerate with the feature exaggerated.
4. Paint has no baked reflections or shadows.
5. Save as JPEG, strip metadata, keep the file name from this page.

## What happens with the sheets

A separate task (written once the first sheets exist) builds the types in code through the obstacle registry, one
shared material and atlas per tier, with a triangle and draw-call line per tier from `npm run budget`. Not part of
this page: which types appear on which route type and how long vehicles change the rules.
