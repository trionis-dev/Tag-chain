# Image prompts for gameplay v2 (for an image generator)

Purpose: reference images and textures for the new cash bundle, plain-clothes officers, grandmothers and women. Same workflow as `game/assets-src/`: generate, check, add to `game/assets-src/gameplay-v2/`. The files there are sources; they are converted before shipping and the `ref-*` files are never shipped.

Rights: the owner generated the images and checks the generator's terms for public and commercial use. Do not use real brands, real police emblems or lettering, real banknote designs, or real people's likeness.

## Shared style block (paste before every prompt)

```
Photographic look, soft overcast daylight, even lighting, no dramatic shadows, no film grain, no watermark, no captions, no logos, no real brand names, no real police emblems or uniforms. Neutral, believable everyday Ukrainian city clothing. Sharp, clean edges suitable for cut-out. Background is one flat solid magenta (#FF00FF) wherever a background is mentioned.
```

## 1. Cash bundle texture sheet

File: `cash-sheet.jpg` (square, 2048 x 2048)

```
[style block] A square texture sheet for a low-poly 3D box that represents a bundle of cash, laid out as a 2 x 2 grid with thin black grid lines: (top left) top face: a neat stack of fictional 100-dollar-style banknotes seen from directly above, light green and cream, with a beige paper band across the middle printed with "$100"; (top right) long side face: the layered paper edge of the stack with fine horizontal lines, the band crossing it; (bottom left) short end face: same edge detail, band crossing it; (bottom right) a single fictional banknote, front, filling the cell: ornamental frame, a large "100" in each corner, an oval empty medallion in the middle with a decorative pattern and NO portrait, a generic made-up design that does not copy any real currency. Flat, evenly lit, seen exactly from the front, no perspective, no curling of paper.
```

## 2. Plain-clothes officer turnaround (run three times, one variant each)

Files: `ref-police-a.jpg`, `ref-police-b.jpg`, `ref-police-c.jpg` (landscape 2720 x 1530)

```
[style block] A character turnaround reference sheet on a flat magenta background: one adult man standing in a neutral A-pose, shown full body in four views side by side (front, left side, back, three-quarter). He is an undercover police officer in civilian clothes who is clearly police to anyone who looks closely: a coiled clear earpiece wire running into his collar, a plain blank shield-shaped badge clipped to his belt (no text, no symbols), a stiff wide stance, a slightly too-alert expression, short hair. Outfit: [VARIANT]. Even lighting, no motion blur, hands visible, shoes visible, consistent proportions between views.
```

VARIANT A: grey cotton tracksuit with a cheap faux-leather jacket over it, white trainers, dark sunglasses pushed up on the head.
VARIANT B: long beige windbreaker, flat cap, dark trousers, a rolled-up newspaper under one arm, brown shoes.
VARIANT C: bright yellow courier-style jacket and cap with no lettering, black trousers, an empty cardboard box held under one arm, black sneakers.

## 3. Disguise clothing swatches

File: `fabric-disguise.jpg` (square, 2048 x 2048)

```
[style block] A square sheet of four flat, seamless, tileable fabric and material swatches in a 2 x 2 grid with thin black grid lines, each swatch filling its cell edge to edge, photographed exactly from above with no folds, no shadows and no perspective: (top left) grey cotton jersey tracksuit fabric with fine knit ribs; (top right) worn brown faux leather with small creases; (bottom left) beige cotton twill windbreaker nylon with a faint weave; (bottom right) bright yellow ripstop nylon with a fine square grid weave. Each swatch must tile without visible seams.
```

## 4. Grandmother and woman pedestrian turnarounds (run per variant)

Files: `ref-granny-a.jpg`, `ref-granny-b.jpg`, `ref-woman-a.jpg`, `ref-woman-b.jpg` (landscape 2720 x 1530)

```
[style block] A character turnaround reference sheet on a flat magenta background: one [PERSON] standing in a neutral pose holding [BAG] in one hand, shown full body in four views side by side (front, left side, back, three-quarter). Warm, friendly, ordinary, believable. Even lighting, no motion blur, consistent proportions between views, shoes visible.
```

GRANNY A: PERSON = elderly woman about 75, small and sturdy; BAG = a very large blue-and-white checked plaid market tote bag, heavy and full. Floral headscarf, quilted dark-green coat, thick tights, practical shoes.
GRANNY B: PERSON = elderly woman about 70; BAG = a bulging string bag with a loaf of bread and a cabbage plus a handbag. Knitted beret, long grey cardigan under a brown coat, thick glasses, orthopaedic shoes.
WOMAN A: PERSON = woman about 35, brisk; BAG = a large leather shoulder handbag. Beige trench coat, jeans, ankle boots, ponytail.
WOMAN B: PERSON = woman about 45; BAG = two full reusable shopping bags with vegetables and a baguette. Red puffer jacket, dark trousers, white sneakers, short hair.

## 5. Action pose strips (animation reference)

File: `ref-actions.jpg` (landscape 2720 x 1530)

```
[style block] Two horizontal strips of five key poses each, on a flat magenta background, same camera, same side view, consistent proportions. Top strip: an elderly woman in a floral headscarf and quilted coat swinging a large heavy checked tote bag at someone: wind-up, mid-swing, impact, follow-through, stepping back. Bottom strip: a man in a beige windbreaker and flat cap being hit by it: struck, staggering sideways, losing balance, stumbling off to the side with arms out, standing up dazed. Every pose is a clean full-body silhouette with nothing overlapping, comic but not violent, no blood, no pain expression.
```

## 6. HUD icon sheet

File: `icons-hud.jpg` (landscape 2720 x 1530)

```
[style block, but replace "Photographic look" with: "Flat vector icon style, bold dark outlines, limited bright palette of green, yellow, blue and pink on a white rounded square each"] A sheet of eight simple icons in a 4 x 2 grid, evenly spaced, each centred on a flat magenta background cell: (1) a bundle of cash with a band; (2) a wallet with a banknote sticking out; (3) a hand passing banknotes to another hand; (4) an elderly woman's checked bag swinging; (5) a plain blank shield badge with an exclamation mark; (6) a circular arrow around a small person for a 360-degree camera turn; (7) a heart made of banknotes; (8) a stopwatch. No text anywhere.
```

## 7. Route variety: environment sources

Same shared style block. Files go to `game/assets-src/gameplay-v2/`.

7a. `courtyard-atlas.jpg` (square, 2048 x 2048):
```
[style block] A square texture atlas in a 4 x 4 grid with thin black grid lines, each cell a flat, evenly lit, front-on photographic texture for a low-poly Ukrainian residential courtyard between Soviet-era apartment blocks: weathered grey panel-block wall, wall with small balconies and glazed loggias, stairwell entrance with a metal door and a canopy, painted brick base, peeling plaster, rusty metal garage doors, wooden fence, brick wall with ivy, concrete courtyard paving, cracked asphalt with a manhole, patch of grass with fallen leaves, playground sand, metal playground climbing frame texture, bench slats, laundry line with hung clothes. No people, no text, no brand names.
```
7b. `park-atlas.jpg` (square, 2048 x 2048):
```
[style block] A square texture atlas in a 4 x 4 grid with thin black grid lines, each cell a flat, evenly lit photographic texture for a low-poly city park: gravel path, paved park path with fallen leaves, short green lawn, long grass, flower bed, dark soil mulch, deciduous tree bark, chestnut leaves seen from the front, maple leaves in autumn colours, hedge, wooden park bench slats, painted green iron fence, stone border curb, small stone fountain wall, lamp post metal, wet leaves on pavement. No people, no text.
```
7c. `underpass-atlas.jpg` (square, 2048 x 2048):
```
[style block] A square texture atlas in a 4 x 4 grid with thin black grid lines, each cell a flat, evenly lit photographic texture for a low-poly pedestrian underpass: white and beige ceramic wall tiles with grime, dark floor tiles, concrete ceiling with fluorescent light panel, steel handrail, stair steps with a yellow edge strip, concrete stairwell wall with graffiti-free stains, kiosk shutter, advertising light box frame (empty), tunnel concrete column, drain grate, wet floor reflection, exit-sign plate (blank), ramp for strollers, warm light from above wall, cold light from ceiling panel. No people, no readable text.
```
7d. `road-crossing-atlas.jpg` (square, 2048 x 2048):
```
[style block] A square texture atlas in a 4 x 4 grid with thin black grid lines, each cell a flat, evenly lit photographic texture seen from directly above or front-on: zebra crossing stripes on asphalt, plain asphalt, asphalt with white lane line, asphalt with yellow line, kerb stone side, tram rail embedded in cobbles, manhole cover, traffic light pole, pedestrian light box (blank), road barrier, bollard, tactile paving for the blind, drain, pavement tiles with puddles, painted arrow, cobblestones. No cars, no people, no text.
```
7e. `ref-cars.jpg` (landscape 2720 x 1530):
```
[style block] A reference sheet on a flat magenta background: four generic everyday cars, each shown in side, front and back views, for low-poly modelling: a small grey hatchback, a white delivery van with no markings, a dark red sedan, a yellow city taxi with a blank roof sign. All without logos, badges or licence plate text. Even lighting, plain studio look.
```
7f. `ref-turn-vistas.jpg` (landscape 2720 x 1530):
```
[style block] Three wide street-level views in one image, side by side with thin black dividers, as seen by a runner: (left) a 90-degree street corner in a Ukrainian city with the road curving left between buildings; (middle) an entrance to a pedestrian underpass with stairs going down, in daylight; (right) a gap between two apartment blocks leading into a courtyard with parked cars. No people, no readable text, no logos.
```

## 8. More route visuals (version 3)

Same shared style block.

8a. `pavement-shopfronts-atlas.jpg` (square, 2048 x 2048):
```
[style block] A square texture atlas in a 4 x 4 grid with thin black grid lines, each cell a flat, front-on, evenly lit photographic texture of a Ukrainian pavement-level shopfront for a low-poly street: glass shop window with an empty display, window with roller shutter half down, pharmacy-style green cross frame without text, bakery window with bread, flower shop with buckets of flowers, kiosk window with a small counter, cafe window with chairs inside, brick pilaster, stone plinth, awning in red and white stripes, awning in dark green, metal door with a glass panel, shop sign board with NO text (blank, in four colours), market stall table with crates of apples, paving slabs with a gutter, tree pit grating. No people, no readable text, no brand names.
```
8b. `ref-street-props.jpg` (landscape 2720 x 1530):
```
[style block] A reference sheet on a flat magenta background, each object shown separately in front and side views, plain studio look, for low-poly modelling: a green street bin, a wooden park bench with metal legs, a bus stop shelter with a blank panel, a newspaper kiosk with a blank sign, a metal bollard, a bicycle rack with two bicycles, a concrete planter with a small tree, a pedestrian traffic light on a pole, a street lamp, a small fountain, a children's slide and swing frame, a parked grey hatchback seen from the back. No logos, no readable text.
```
8c. `ref-crowd.jpg` (landscape 2720 x 1530):
```
[style block] A character turnaround reference sheet on a flat magenta background: four different ordinary pedestrians in a row, each in a neutral standing pose, front view and back view, full body: a schoolboy with a blue backpack, a businessman in a grey coat with a briefcase, a teenage girl with a white hoodie and headphones, an elderly man with a walking stick and a flat cap. Even lighting, consistent proportions, shoes visible, no text.
```
8d. `ref-traffic-people.jpg` (landscape 2720 x 1530):
```
[style block] A reference sheet on a flat magenta background, each shown in side view and back view, for low-poly modelling: a cyclist in a blue jacket riding a city bicycle, a delivery courier on an electric scooter with a plain yellow box on the back, a woman pushing a pram, a man walking a medium brown dog on a lead. No logos, no readable text.
```
8e. `ref-underpass-stairs.jpg` (landscape 2720 x 1530):
```
[style block] Two street-level views side by side with a thin black divider, for modelling: (left) a concrete staircase going down into a pedestrian underpass with a steel handrail, seen from the top, daylight; (right) the inside of a tiled pedestrian underpass tunnel seen from the middle, with fluorescent ceiling lights, a kiosk shutter on one side and stairs up at the far end. No people, no readable text, no graffiti.
```

## Naming and delivery

Upload the results in the chat; they are committed under `game/assets-src/gameplay-v2/` with exactly the names above. Expected files: `cash-sheet.jpg`, `ref-police-a.jpg`, `ref-police-b.jpg`, `ref-police-c.jpg`, `fabric-disguise.jpg`, `ref-granny-a.jpg`, `ref-granny-b.jpg`, `ref-woman-a.jpg`, `ref-woman-b.jpg`, `ref-actions.jpg`, `icons-hud.jpg`.

Cheap order if the generator limit bites: 1, 2A, 4 GRANNY A, 5, then the rest.
