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

## How to use this page

Every block below is complete: copy one block, paste it into the image generator, save the result under the file
name written above the block. Nothing has to be filled in. Start with the first six vehicles (sheets A and C) and
send them for a check before generating the rest.

## Shared sheets (generate once)

### Detail atlas

File: `vehicle-detail-atlas.jpg` (square, 2048 x 2048)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat mid grey. A square texture atlas in a 4 x 4 grid with thin
black grid lines, each cell one flat, evenly lit, exactly front-on vehicle detail filling its cell: a five-spoke
alloy wheel; a plain steel wheel with a hubcap; a truck wheel with a deep rim; a tyre tread strip that tiles
sideways; a rectangular headlamp lens; a round headlamp lens; a red tail lamp cluster; an amber indicator lens; a
black plastic radiator grille with horizontal slats; a honeycomb mesh grille; a blank white number plate with a thin
black border; a ribbed bus or truck floor panel; dark cloth seat fabric; a plain dashboard with round vents and no
logos; a roof beacon bar in plain amber; a rubber door seal strip that tiles sideways. No text, no symbols.
```

### Max close-ups: small city car

File: `max-details-small.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). A sheet of six close-up studio views
of an invented small city car, in a 3 x 2 grid: front corner with headlamp and bumper; rear corner with tail lamp; a
wheel in its arch; door handle and mirror; the cabin seen through the side window with seats, steering wheel and a
plain dashboard; the roof and its equipment from above. Evenly lit.
```

### Max close-ups: large estate car

File: `max-details-estate.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). A sheet of six close-up studio views
of an invented large estate car, in a 3 x 2 grid: front corner with headlamp and bumper; rear corner with tail lamp;
a wheel in its arch; door handle and mirror; the cabin seen through the side window with seats, steering wheel and a
plain dashboard; the roof and its equipment from above. Evenly lit.
```

### Max close-ups: panel van

File: `max-details-van.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). A sheet of six close-up studio views
of an invented panel van, in a 3 x 2 grid: front corner with headlamp and bumper; rear corner with tail lamp; a
wheel in its arch; door handle and mirror; the cabin seen through the side window with seats, steering wheel and a
plain dashboard; the roof and its equipment from above. Evenly lit.
```

### Max close-ups: city bus

File: `max-details-bus.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). A sheet of six close-up studio views
of an invented city bus, in a 3 x 2 grid: front corner with headlamp and bumper; rear corner with tail lamp; a wheel
in its arch; door handle and mirror; the cabin seen through the side window with seats, steering wheel and a plain
dashboard; the roof and its equipment from above. Evenly lit.
```

## Vehicles

Size class sets how much of the road a vehicle blocks later: S up to 4 m, M up to 5.5 m, L up to 8 m, XL longer.
The first 34 are the minimum set; 35 to 38 are spares in case a type reads badly on a phone.

### 1. hatch (class S)

A. Type reference, file `ref-hatch.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a small three-door city hatchback with a short bonnet and upright tail. Five views
at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: yellow-green. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-hatch.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a small three-door city hatchback with a
short bonnet and upright tail. Built from about ten plain boxes and wedges, at most four flat colours: body
yellow-green, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views
at the same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated;
everything else is removed.
```

C. Skins, file `skins-hatch.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a small three-door city
hatchback with a short bonnet and upright tail, shown four times in exact left side orthographic view at the same
scale, in a 2 x 2 grid, each in a different paint scheme: (1) yellow-green; (2) worn white; (3) dark graphite; (4)
faded brick red. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 2. micro (class S)

A. Type reference, file `ref-micro.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a tiny rounded two-seat microcar, almost as tall as it is long. Five views at
exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: pastel blue. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-micro.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a tiny rounded two-seat microcar, almost
as tall as it is long. Built from about ten plain boxes and wedges, at most four flat colours: body pastel blue,
dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same
scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else
is removed.
```

C. Skins, file `skins-micro.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a tiny rounded two-seat
microcar, almost as tall as it is long, shown four times in exact left side orthographic view at the same scale, in
a 2 x 2 grid, each in a different paint scheme: (1) pastel blue; (2) cream with a red roof; (3) worn white; (4) dark
graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels,
no lettering, no symbols.
```

### 3. sedan (class M)

A. Type reference, file `ref-sedan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a plain four-door family sedan with a three-box shape. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: silver. Proportions consistent between views.
```

B. Lite silhouette, file `lite-sedan.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a plain four-door family sedan with a
three-box shape. Built from about ten plain boxes and wedges, at most four flat colours: body silver, dark blue-grey
glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side,
front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-sedan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a plain four-door family
sedan with a three-box shape, shown four times in exact left side orthographic view at the same scale, in a 2 x 2
grid, each in a different paint scheme: (1) silver; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 4. boxy-sedan (class M)

A. Type reference, file `ref-boxy-sedan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: an old boxy angular four-door sedan from the 1980s with thin pillars and chrome
bumpers. Five views at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top,
and one three-quarter front view on the right. Wheels round and fully visible in the side view, doors closed,
windows dark tinted glass, lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: beige.
Proportions consistent between views.
```

B. Lite silhouette, file `lite-boxy-sedan.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: an old boxy angular four-door sedan from
the 1980s with thin pillars and chrome bumpers. Built from about ten plain boxes and wedges, at most four flat
colours: body beige, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic
views at the same scale: left side, front, top. The feature that identifies the type is kept and slightly
exaggerated; everything else is removed.
```

C. Skins, file `skins-boxy-sedan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, an old boxy angular
four-door sedan from the 1980s with thin pillars and chrome bumpers, shown four times in exact left side
orthographic view at the same scale, in a 2 x 2 grid, each in a different paint scheme: (1) beige; (2) pale green;
(3) rust-spotted white; (4) worn white. Schemes use at most two paint colours and one thin stripe each, simple
shapes that follow the body panels, no lettering, no symbols.
```

### 5. estate (class M)

A. Type reference, file `ref-estate.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a long-roof estate car with roof rails. Five views at exactly the same scale with no
perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the right. Wheels
round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly shaped, panel gaps
visible as thin dark lines. Main paint colour: dark green. Proportions consistent between views.
```

B. Lite silhouette, file `lite-estate.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a long-roof estate car with roof rails.
Built from about ten plain boxes and wedges, at most four flat colours: body dark green, dark blue-grey glass,
near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side, front,
top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-estate.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a long-roof estate car
with roof rails, shown four times in exact left side orthographic view at the same scale, in a 2 x 2 grid, each in a
different paint scheme: (1) dark green; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes use at most
two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no symbols.
```

### 6. coupe (class M)

A. Type reference, file `ref-coupe.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a low two-door sports coupe with a long bonnet and a short tail. Five views at
exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: red. Proportions consistent between
views.
```

B. Lite silhouette, file `lite-coupe.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a low two-door sports coupe with a long
bonnet and a short tail. Built from about ten plain boxes and wedges, at most four flat colours: body red, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-coupe.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a low two-door sports
coupe with a long bonnet and a short tail, shown four times in exact left side orthographic view at the same scale,
in a 2 x 2 grid, each in a different paint scheme: (1) red; (2) black with a thin gold stripe; (3) worn white; (4)
dark graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 7. cabrio (class M)

A. Type reference, file `ref-cabrio.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a small open convertible with the roof folded down and two seats visible. Five views
at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: white. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-cabrio.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a small open convertible with the roof
folded down and two seats visible. Built from about ten plain boxes and wedges, at most four flat colours: body
white, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the
same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything
else is removed.
```

C. Skins, file `skins-cabrio.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a small open convertible
with the roof folded down and two seats visible, shown four times in exact left side orthographic view at the same
scale, in a 2 x 2 grid, each in a different paint scheme: (1) white; (2) worn white; (3) dark graphite; (4) faded
brick red. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 8. suv (class M)

A. Type reference, file `ref-suv.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a tall five-door SUV with big wheels and a flat bonnet. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: black. Proportions consistent between views.
```

B. Lite silhouette, file `lite-suv.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a tall five-door SUV with big wheels and
a flat bonnet. Built from about ten plain boxes and wedges, at most four flat colours: body black, dark blue-grey
glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side,
front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-suv.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a tall five-door SUV with
big wheels and a flat bonnet, shown four times in exact left side orthographic view at the same scale, in a 2 x 2
grid, each in a different paint scheme: (1) black; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 9. crossover (class M)

A. Type reference, file `ref-crossover.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a compact rounded crossover with plastic wheel-arch cladding. Five views at exactly
the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view
on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps
clearly shaped, panel gaps visible as thin dark lines. Main paint colour: orange. Proportions consistent between
views.
```

B. Lite silhouette, file `lite-crossover.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a compact rounded crossover with plastic
wheel-arch cladding. Built from about ten plain boxes and wedges, at most four flat colours: body orange, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-crossover.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a compact rounded
crossover with plastic wheel-arch cladding, shown four times in exact left side orthographic view at the same scale,
in a 2 x 2 grid, each in a different paint scheme: (1) orange; (2) worn white; (3) dark graphite; (4) faded brick
red. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no
lettering, no symbols.
```

### 10. offroader (class M)

A. Type reference, file `ref-offroader.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: an old square short off-road car with a spare wheel on the back door. Five views at
exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: khaki green. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-offroader.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: an old square short off-road car with a
spare wheel on the back door. Built from about ten plain boxes and wedges, at most four flat colours: body khaki
green, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the
same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything
else is removed.
```

C. Skins, file `skins-offroader.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, an old square short
off-road car with a spare wheel on the back door, shown four times in exact left side orthographic view at the same
scale, in a 2 x 2 grid, each in a different paint scheme: (1) khaki green; (2) sand; (3) worn white; (4) dark
graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels,
no lettering, no symbols.
```

### 11. pickup (class M)

A. Type reference, file `ref-pickup.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a double-cab pickup truck with an open load bed. Five views at exactly the same
scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the
right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: dark blue. Proportions consistent between views.
```

B. Lite silhouette, file `lite-pickup.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a double-cab pickup truck with an open
load bed. Built from about ten plain boxes and wedges, at most four flat colours: body dark blue, dark blue-grey
glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side,
front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-pickup.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a double-cab pickup truck
with an open load bed, shown four times in exact left side orthographic view at the same scale, in a 2 x 2 grid,
each in a different paint scheme: (1) dark blue; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes use
at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 12. long-sedan (class L)

A. Type reference, file `ref-long-sedan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a long black executive sedan with a stretched rear door. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: black. Proportions consistent between views.
```

B. Lite silhouette, file `lite-long-sedan.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a long black executive sedan with a
stretched rear door. Built from about ten plain boxes and wedges, at most four flat colours: body black, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-long-sedan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a long black executive
sedan with a stretched rear door, shown four times in exact left side orthographic view at the same scale, in a 2 x
2 grid, each in a different paint scheme: (1) black; (2) dark burgundy; (3) worn white; (4) dark graphite. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 13. taxi (class M)

A. Type reference, file `ref-taxi.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a sedan taxi with a plain yellow roof light box and a chequered band along the
doors. Five views at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and
one three-quarter front view on the right. Wheels round and fully visible in the side view, doors closed, windows
dark tinted glass, lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: yellow.
Proportions consistent between views.
```

B. Lite silhouette, file `lite-taxi.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a sedan taxi with a plain yellow roof
light box and a chequered band along the doors. Built from about ten plain boxes and wedges, at most four flat
colours: body yellow, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic
views at the same scale: left side, front, top. The feature that identifies the type is kept and slightly
exaggerated; everything else is removed.
```

C. Skins, file `skins-taxi.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a sedan taxi with a plain
yellow roof light box and a chequered band along the doors, shown four times in exact left side orthographic view at
the same scale, in a 2 x 2 grid, each in a different paint scheme: (1) yellow; (2) white with a yellow band; (3)
worn white; (4) dark graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that
follow the body panels, no lettering, no symbols.
```

### 14. minivan (class M)

A. Type reference, file `ref-minivan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a one-box family minivan with sliding rear doors. Five views at exactly the same
scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the
right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: champagne. Proportions consistent between views.
```

B. Lite silhouette, file `lite-minivan.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a one-box family minivan with sliding
rear doors. Built from about ten plain boxes and wedges, at most four flat colours: body champagne, dark blue-grey
glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side,
front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-minivan.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a one-box family minivan
with sliding rear doors, shown four times in exact left side orthographic view at the same scale, in a 2 x 2 grid,
each in a different paint scheme: (1) champagne; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes use
at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 15. panel-van (class L)

A. Type reference, file `ref-panel-van.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a tall plain panel van with no side windows and a sliding door. Five views at
exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: off-white. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-panel-van.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a tall plain panel van with no side
windows and a sliding door. Built from about ten plain boxes and wedges, at most four flat colours: body off-white,
dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same
scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else
is removed.
```

C. Skins, file `skins-panel-van.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a tall plain panel van
with no side windows and a sliding door, shown four times in exact left side orthographic view at the same scale, in
a 2 x 2 grid, each in a different paint scheme: (1) off-white; (2) grey; (3) worn white; (4) dark graphite. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 16. delivery-van (class L)

A. Type reference, file `ref-delivery-van.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a courier delivery van with a tall box body and a roll-up rear door. Five views at
exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: white with a wide orange band.
Proportions consistent between views.
```

B. Lite silhouette, file `lite-delivery-van.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a courier delivery van with a tall box
body and a roll-up rear door. Built from about ten plain boxes and wedges, at most four flat colours: body white
with a wide orange band, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three
orthographic views at the same scale: left side, front, top. The feature that identifies the type is kept and
slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-delivery-van.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a courier delivery van
with a tall box body and a roll-up rear door, shown four times in exact left side orthographic view at the same
scale, in a 2 x 2 grid, each in a different paint scheme: (1) white with a wide orange band; (2) green band; (3)
blue band; (4) worn white. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow
the body panels, no lettering, no symbols.
```

### 17. camper (class L)

A. Type reference, file `ref-camper.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a camper van with a raised roof, a side awning rolled up and a rear ladder. Five
views at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one
three-quarter front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark
tinted glass, lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: cream and teal
two-tone. Proportions consistent between views.
```

B. Lite silhouette, file `lite-camper.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a camper van with a raised roof, a side
awning rolled up and a rear ladder. Built from about ten plain boxes and wedges, at most four flat colours: body
cream and teal two-tone, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three
orthographic views at the same scale: left side, front, top. The feature that identifies the type is kept and
slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-camper.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a camper van with a
raised roof, a side awning rolled up and a rear ladder, shown four times in exact left side orthographic view at the
same scale, in a 2 x 2 grid, each in a different paint scheme: (1) cream and teal two-tone; (2) worn white; (3) dark
graphite; (4) faded brick red. Schemes use at most two paint colours and one thin stripe each, simple shapes that
follow the body panels, no lettering, no symbols.
```

### 18. minibus (class L)

A. Type reference, file `ref-minibus.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a high-roof city minibus with a row of small windows and a folding front door. Five
views at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one
three-quarter front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark
tinted glass, lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: yellow. Proportions
consistent between views.
```

B. Lite silhouette, file `lite-minibus.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a high-roof city minibus with a row of
small windows and a folding front door. Built from about ten plain boxes and wedges, at most four flat colours: body
yellow, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the
same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything
else is removed.
```

C. Skins, file `skins-minibus.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a high-roof city minibus
with a row of small windows and a folding front door, shown four times in exact left side orthographic view at the
same scale, in a 2 x 2 grid, each in a different paint scheme: (1) yellow; (2) white with a blue stripe; (3) worn
white; (4) dark graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow
the body panels, no lettering, no symbols.
```

### 19. bus (class XL)

A. Type reference, file `ref-bus.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a low-floor two-door city bus with a large windscreen. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: blue and yellow two-tone. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-bus.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a low-floor two-door city bus with a
large windscreen. Built from about ten plain boxes and wedges, at most four flat colours: body blue and yellow
two-tone, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at
the same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated;
everything else is removed.
```

C. Skins, file `skins-bus.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a low-floor two-door city
bus with a large windscreen, shown four times in exact left side orthographic view at the same scale, in a 2 x 2
grid, each in a different paint scheme: (1) blue and yellow two-tone; (2) green and white; (3) worn white; (4) dark
graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels,
no lettering, no symbols.
```

### 20. trolleybus (class XL)

A. Type reference, file `ref-trolleybus.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a city trolleybus with two long poles on the roof folded down. Five views at exactly
the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view
on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps
clearly shaped, panel gaps visible as thin dark lines. Main paint colour: pale blue and white. Proportions
consistent between views.
```

B. Lite silhouette, file `lite-trolleybus.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a city trolleybus with two long poles on
the roof folded down. Built from about ten plain boxes and wedges, at most four flat colours: body pale blue and
white, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the
same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything
else is removed.
```

C. Skins, file `skins-trolleybus.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a city trolleybus with
two long poles on the roof folded down, shown four times in exact left side orthographic view at the same scale, in
a 2 x 2 grid, each in a different paint scheme: (1) pale blue and white; (2) yellow and white; (3) worn white; (4)
dark graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 21. tram (class XL)

A. Type reference, file `ref-tram.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a short single-car city tram with a rounded front and one roof pantograph. Five
views at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one
three-quarter front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark
tinted glass, lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: red and cream.
Proportions consistent between views.
```

B. Lite silhouette, file `lite-tram.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a short single-car city tram with a
rounded front and one roof pantograph. Built from about ten plain boxes and wedges, at most four flat colours: body
red and cream, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views
at the same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated;
everything else is removed.
```

C. Skins, file `skins-tram.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a short single-car city
tram with a rounded front and one roof pantograph, shown four times in exact left side orthographic view at the same
scale, in a 2 x 2 grid, each in a different paint scheme: (1) red and cream; (2) blue and cream; (3) worn white; (4)
dark graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 22. box-truck (class L)

A. Type reference, file `ref-box-truck.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a medium box truck with a cab and a square cargo box. Five views at exactly the same
scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the
right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: white cab, grey box. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-box-truck.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a medium box truck with a cab and a
square cargo box. Built from about ten plain boxes and wedges, at most four flat colours: body white cab, grey box,
dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same
scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else
is removed.
```

C. Skins, file `skins-box-truck.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a medium box truck with a
cab and a square cargo box, shown four times in exact left side orthographic view at the same scale, in a 2 x 2
grid, each in a different paint scheme: (1) white cab, grey box; (2) worn white; (3) dark graphite; (4) faded brick
red. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no
lettering, no symbols.
```

### 23. flatbed (class L)

A. Type reference, file `ref-flatbed.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a flatbed truck carrying stacked timber boards held by straps. Five views at exactly
the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view
on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps
clearly shaped, panel gaps visible as thin dark lines. Main paint colour: blue cab. Proportions consistent between
views.
```

B. Lite silhouette, file `lite-flatbed.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a flatbed truck carrying stacked timber
boards held by straps. Built from about ten plain boxes and wedges, at most four flat colours: body blue cab, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-flatbed.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a flatbed truck carrying
stacked timber boards held by straps, shown four times in exact left side orthographic view at the same scale, in a
2 x 2 grid, each in a different paint scheme: (1) blue cab; (2) worn white; (3) dark graphite; (4) faded brick red.
Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no
lettering, no symbols.
```

### 24. dump-truck (class L)

A. Type reference, file `ref-dump-truck.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a dump truck with a tall ribbed tipping body. Five views at exactly the same scale
with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the right.
Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly shaped,
panel gaps visible as thin dark lines. Main paint colour: orange. Proportions consistent between views.
```

B. Lite silhouette, file `lite-dump-truck.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a dump truck with a tall ribbed tipping
body. Built from about ten plain boxes and wedges, at most four flat colours: body orange, dark blue-grey glass,
near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side, front,
top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-dump-truck.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a dump truck with a tall
ribbed tipping body, shown four times in exact left side orthographic view at the same scale, in a 2 x 2 grid, each
in a different paint scheme: (1) orange; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes use at most
two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no symbols.
```

### 25. mixer (class L)

A. Type reference, file `ref-mixer.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a concrete mixer truck with a striped rotating drum. Five views at exactly the same
scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the
right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: white cab, red and white drum. Proportions
consistent between views.
```

B. Lite silhouette, file `lite-mixer.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a concrete mixer truck with a striped
rotating drum. Built from about ten plain boxes and wedges, at most four flat colours: body white cab, red and white
drum, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the
same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything
else is removed.
```

C. Skins, file `skins-mixer.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a concrete mixer truck
with a striped rotating drum, shown four times in exact left side orthographic view at the same scale, in a 2 x 2
grid, each in a different paint scheme: (1) white cab, red and white drum; (2) worn white; (3) dark graphite; (4)
faded brick red. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 26. garbage (class L)

A. Type reference, file `ref-garbage.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a refuse truck with a rear loading hopper. Five views at exactly the same scale with
no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the right.
Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly shaped,
panel gaps visible as thin dark lines. Main paint colour: orange and white. Proportions consistent between views.
```

B. Lite silhouette, file `lite-garbage.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a refuse truck with a rear loading
hopper. Built from about ten plain boxes and wedges, at most four flat colours: body orange and white, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-garbage.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a refuse truck with a
rear loading hopper, shown four times in exact left side orthographic view at the same scale, in a 2 x 2 grid, each
in a different paint scheme: (1) orange and white; (2) green and white; (3) worn white; (4) dark graphite. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 27. sweeper (class M)

A. Type reference, file `ref-sweeper.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a compact street sweeper with round front brushes and an amber roof beacon. Five
views at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one
three-quarter front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark
tinted glass, lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: orange. Proportions
consistent between views.
```

B. Lite silhouette, file `lite-sweeper.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a compact street sweeper with round
front brushes and an amber roof beacon. Built from about ten plain boxes and wedges, at most four flat colours: body
orange, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the
same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything
else is removed.
```

C. Skins, file `skins-sweeper.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a compact street sweeper
with round front brushes and an amber roof beacon, shown four times in exact left side orthographic view at the same
scale, in a 2 x 2 grid, each in a different paint scheme: (1) orange; (2) worn white; (3) dark graphite; (4) faded
brick red. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 28. tow (class L)

A. Type reference, file `ref-tow.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a tow truck with a tilted flat platform and an amber beacon bar. Five views at
exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: yellow. Proportions consistent
between views.
```

B. Lite silhouette, file `lite-tow.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a tow truck with a tilted flat platform
and an amber beacon bar. Built from about ten plain boxes and wedges, at most four flat colours: body yellow, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-tow.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a tow truck with a tilted
flat platform and an amber beacon bar, shown four times in exact left side orthographic view at the same scale, in a
2 x 2 grid, each in a different paint scheme: (1) yellow; (2) worn white; (3) dark graphite; (4) faded brick red.
Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no
lettering, no symbols.
```

### 29. ambulance (class L)

A. Type reference, file `ref-ambulance.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: an ambulance van with a raised roof, a plain red band along the side and a blue roof
light bar, no symbols. Five views at exactly the same scale with no perspective, arranged in a row: left side,
front, rear, top, and one three-quarter front view on the right. Wheels round and fully visible in the side view,
doors closed, windows dark tinted glass, lamps clearly shaped, panel gaps visible as thin dark lines. Main paint
colour: white with a red band. Proportions consistent between views.
```

B. Lite silhouette, file `lite-ambulance.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: an ambulance van with a raised roof, a
plain red band along the side and a blue roof light bar, no symbols. Built from about ten plain boxes and wedges, at
most four flat colours: body white with a red band, dark blue-grey glass, near-black wheels, one pale yellow for the
headlamps. Three orthographic views at the same scale: left side, front, top. The feature that identifies the type
is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-ambulance.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, an ambulance van with a
raised roof, a plain red band along the side and a blue roof light bar, no symbols, shown four times in exact left
side orthographic view at the same scale, in a 2 x 2 grid, each in a different paint scheme: (1) white with a red
band; (2) yellow with a green band; (3) worn white; (4) dark graphite. Schemes use at most two paint colours and one
thin stripe each, simple shapes that follow the body panels, no lettering, no symbols.
```

### 30. fire (class L)

A. Type reference, file `ref-fire.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a fire engine with a roof ladder, side lockers and hose reels. Five views at exactly
the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view
on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps
clearly shaped, panel gaps visible as thin dark lines. Main paint colour: red with a white band. Proportions
consistent between views.
```

B. Lite silhouette, file `lite-fire.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a fire engine with a roof ladder, side
lockers and hose reels. Built from about ten plain boxes and wedges, at most four flat colours: body red with a
white band, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at
the same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated;
everything else is removed.
```

C. Skins, file `skins-fire.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a fire engine with a roof
ladder, side lockers and hose reels, shown four times in exact left side orthographic view at the same scale, in a 2
x 2 grid, each in a different paint scheme: (1) red with a white band; (2) worn white; (3) dark graphite; (4) faded
brick red. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 31. food-truck (class L)

A. Type reference, file `ref-food-truck.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a food truck with an open serving hatch and a striped awning on one side. Five views
at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: teal. Proportions consistent between
views.
```

B. Lite silhouette, file `lite-food-truck.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a food truck with an open serving hatch
and a striped awning on one side. Built from about ten plain boxes and wedges, at most four flat colours: body teal,
dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same
scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else
is removed.
```

C. Skins, file `skins-food-truck.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a food truck with an open
serving hatch and a striped awning on one side, shown four times in exact left side orthographic view at the same
scale, in a 2 x 2 grid, each in a different paint scheme: (1) teal; (2) pink; (3) mustard yellow; (4) worn white.
Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no
lettering, no symbols.
```

### 32. coffee-trike (class S)

A. Type reference, file `ref-coffee-trike.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a three-wheel mobile coffee cart with a small cabin and a serving window. Five views
at exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: brown and cream. Proportions
consistent between views.
```

B. Lite silhouette, file `lite-coffee-trike.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a three-wheel mobile coffee cart with a
small cabin and a serving window. Built from about ten plain boxes and wedges, at most four flat colours: body brown
and cream, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at
the same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated;
everything else is removed.
```

C. Skins, file `skins-coffee-trike.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a three-wheel mobile
coffee cart with a small cabin and a serving window, shown four times in exact left side orthographic view at the
same scale, in a 2 x 2 grid, each in a different paint scheme: (1) brown and cream; (2) worn white; (3) dark
graphite; (4) faded brick red. Schemes use at most two paint colours and one thin stripe each, simple shapes that
follow the body panels, no lettering, no symbols.
```

### 33. tractor (class M)

A. Type reference, file `ref-tractor.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a small farm tractor with huge rear wheels and an open cab. Five views at exactly
the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view
on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps
clearly shaped, panel gaps visible as thin dark lines. Main paint colour: green. Proportions consistent between
views.
```

B. Lite silhouette, file `lite-tractor.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a small farm tractor with huge rear
wheels and an open cab. Built from about ten plain boxes and wedges, at most four flat colours: body green, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-tractor.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a small farm tractor with
huge rear wheels and an open cab, shown four times in exact left side orthographic view at the same scale, in a 2 x
2 grid, each in a different paint scheme: (1) green; (2) red; (3) worn white; (4) dark graphite. Schemes use at most
two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no symbols.
```

### 34. motorbike (class S)

A. Type reference, file `ref-motorbike.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a naked street motorcycle with no rider, on its stand. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: black. Proportions consistent between views.
```

B. Lite silhouette, file `lite-motorbike.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a naked street motorcycle with no rider,
on its stand. Built from about ten plain boxes and wedges, at most four flat colours: body black, dark blue-grey
glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side,
front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-motorbike.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a naked street motorcycle
with no rider, on its stand, shown four times in exact left side orthographic view at the same scale, in a 2 x 2
grid, each in a different paint scheme: (1) black; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 35. scooter (class S)

A. Type reference, file `ref-scooter.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a delivery moped with a large square box on the back, no rider. Five views at
exactly the same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter
front view on the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass,
lamps clearly shaped, panel gaps visible as thin dark lines. Main paint colour: red with a plain yellow box.
Proportions consistent between views.
```

B. Lite silhouette, file `lite-scooter.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a delivery moped with a large square box
on the back, no rider. Built from about ten plain boxes and wedges, at most four flat colours: body red with a plain
yellow box, dark blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at
the same scale: left side, front, top. The feature that identifies the type is kept and slightly exaggerated;
everything else is removed.
```

C. Skins, file `skins-scooter.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a delivery moped with a
large square box on the back, no rider, shown four times in exact left side orthographic view at the same scale, in
a 2 x 2 grid, each in a different paint scheme: (1) red with a plain yellow box; (2) green box; (3) worn white; (4)
dark graphite. Schemes use at most two paint colours and one thin stripe each, simple shapes that follow the body
panels, no lettering, no symbols.
```

### 36. sidecar (class S)

A. Type reference, file `ref-sidecar.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: an old motorcycle with a sidecar, no rider. Five views at exactly the same scale
with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on the right.
Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly shaped,
panel gaps visible as thin dark lines. Main paint colour: dark green. Proportions consistent between views.
```

B. Lite silhouette, file `lite-sidecar.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: an old motorcycle with a sidecar, no
rider. Built from about ten plain boxes and wedges, at most four flat colours: body dark green, dark blue-grey
glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale: left side,
front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is removed.
```

C. Skins, file `skins-sidecar.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, an old motorcycle with a
sidecar, no rider, shown four times in exact left side orthographic view at the same scale, in a 2 x 2 grid, each in
a different paint scheme: (1) dark green; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes use at
most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 37. cargo-bike (class S)

A. Type reference, file `ref-cargo-bike.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: an electric cargo bicycle with a big front box, no rider. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: blue. Proportions consistent between views.
```

B. Lite silhouette, file `lite-cargo-bike.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: an electric cargo bicycle with a big
front box, no rider. Built from about ten plain boxes and wedges, at most four flat colours: body blue, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-cargo-bike.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, an electric cargo bicycle
with a big front box, no rider, shown four times in exact left side orthographic view at the same scale, in a 2 x 2
grid, each in a different paint scheme: (1) blue; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

### 38. trailer-car (class L)

A. Type reference, file `ref-trailer-car.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). An orthographic blueprint-style
reference sheet of one vehicle: a family sedan towing a small covered single-axle trailer. Five views at exactly the
same scale with no perspective, arranged in a row: left side, front, rear, top, and one three-quarter front view on
the right. Wheels round and fully visible in the side view, doors closed, windows dark tinted glass, lamps clearly
shaped, panel gaps visible as thin dark lines. Main paint colour: grey. Proportions consistent between views.
```

B. Lite silhouette, file `lite-trailer-car.jpg` (landscape 2720 x 1530)

```
Very simple low-poly model with large flat faces, no textures, flat unshaded colours, soft even overcast light, no
reflections of surroundings, no sky, no ground, no cast shadows, no motion blur, no film grain, no watermark, no
captions, no text, no logos, no badges, no brand names, no emblems, blank white number plates. An invented vehicle
that copies no real make or model. No people. Paint is one clean satin colour per panel. Background is one flat
solid magenta (#FF00FF). One vehicle reduced to its simplest readable form: a family sedan towing a small covered
single-axle trailer. Built from about ten plain boxes and wedges, at most four flat colours: body grey, dark
blue-grey glass, near-black wheels, one pale yellow for the headlamps. Three orthographic views at the same scale:
left side, front, top. The feature that identifies the type is kept and slightly exaggerated; everything else is
removed.
```

C. Skins, file `skins-trailer-car.jpg` (landscape 2720 x 1530)

```
Clean studio product render, soft even overcast light, no reflections of surroundings, no sky, no ground, no cast
shadows, no motion blur, no film grain, no watermark, no captions, no text, no logos, no badges, no brand names, no
emblems, blank white number plates. An invented vehicle that copies no real make or model. No people. Paint is one
clean satin colour per panel. Background is one flat solid magenta (#FF00FF). One vehicle, a family sedan towing a
small covered single-axle trailer, shown four times in exact left side orthographic view at the same scale, in a 2 x
2 grid, each in a different paint scheme: (1) grey; (2) worn white; (3) dark graphite; (4) faded brick red. Schemes
use at most two paint colours and one thin stripe each, simple shapes that follow the body panels, no lettering, no
symbols.
```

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
