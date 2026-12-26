# Assets

Shipped images come from two sources, except the character and people files built from MakeHuman (CC0) and Rocketbox (MIT) data, which have sections of their own below. No font file is shipped.

- **Procedural (P):** `tools/paint/*.js` paints a texture on a canvas in headless Chromium from seeded noise and canvas drawing. Licence: [`ASSETS-LICENSE.md`](../ASSETS-LICENSE.md) (original work); the code that draws them is GPL-3.0.
- **Source images (O):** images in `game/assets-src/`, supplied by the project owner, 2026-12-12 (see `game/assets-src/README.md`). They are not CC0 and not photographs of real places or people (exceptions among the reference sheets are marked in `game/assets-src/gameplay-v2/README.md`). "Photo" in file and tier names is only the name of the textured look. The originals are kept in the repository but never shipped: `tools/make-assets.mjs` crops, keys, resizes and composes them into the atlases below. `ref-runner.jpg` and `ref-chaser.jpg` were used as visual references only, not shipped and not sampled.
- **Build:** `tools/make-assets.mjs` (`npm run assets`) paints and encodes everything with sharp. If a source file in `assets-src/` is missing, the procedural painter for that part takes over.
- **Format:** each image ships as WebP; an AVIF copy ships beside it when AVIF measured smaller. The browser downloads one of them (AVIF if it can decode it). Sizes below are bytes in `src/skins/assets/`; the build adds hashes to the file names.
- **Geometry:** all meshes (street, buildings, props, officers, cash, characters) are built in code at runtime. No glTF is shipped, so meshopt does not apply.
- **KTX2:** not used. The transcoder cost still does not pay back on transfer, and medium already has headroom after the half-size hero atlases.
- **Decoded texture memory (measured, Chromium/SwiftShader, set as built):** lite 1.00 MiB, medium 44.00 MiB of 64, max 84.67 MiB of 112 (real load). Medium hero colour atlases are 1024 and normals 512; max keeps 2048 / 1024.
- **Runtime-only textures:** the characters' soft contact shadow (64x64 canvas gradient) and the 64 px environment map (prefiltered from a code-built sky gradient) are generated on the device and never downloaded.
- **Text on textures:** generic Ukrainian words only: МАГАЗИН on the facade sheet's shutter cell and "вул. Каштанова" on the procedural street plate. The procedural facade fallback adds КАВ’ЯРНЯ, КНИГАРНЯ, АПТЕКА and КВІТИ. No brand names or logos.
- **Characters:** no real person's likeness. The chaser's uniform is a stylised four-colour pixel pattern. The small blue-yellow sleeve patch is kept as a stylised patch (see `docs/concept.md`); there are no other flags or insignia on either character.

## Kyiv day photo theme

| File | Pixels | WebP | AVIF | Source | Content |
|------|--------|------|------|--------|---------|
| `asphalt` | 512 | 28 796 | 16 778 | P | Tiling asphalt, 4 m per tile: aggregate, tar patches, sealed cracks |
| `asphalt_n` | 256 | 34 280 | — | P | Normal map of the asphalt (normal map 1 of 2) |
| `paving` | 512 | 42 442 | 33 945 | P | Tiling granite slab paving, 2.4 m per tile |
| `paving_n` | 256 | 4 378 | — | P | Normal map of the paving (normal map 2 of 2) |
| `facades` | 1024 | 131 550 | 97 801 | O: `facade-atlas.jpg` | Atlas: four facade styles (cornice, upper floor, shop ground floor) composed from the sheet's plaster, yellow stucco and stained wall, plain and arched windows, balcony, cornice, storefront, door and shutter cells (mirrored wall tiles, feathered windows), plus its brick and stained-wall cells for side walls. Concrete panel, roof tiles, ivy, lamp base and tram sign cells are unused |
| `skyline` | 1024 | 121 960 | 53 738 | O: `skyline-kyiv.jpg` + P | City layer from the source skyline (magenta keyed out with despill, empty top cropped, haze added toward its base); procedural far hills layer and cloud strip |
| `cash` | 512 | 64 648 | — | O: `gameplay-v2/cash-sheet.jpg` | Fictional bundle atlas, WebP quality 88 |

## Lviv day photo theme

Painted by `tools/make-lviv.mjs` (`tools/paint/lviv.js`), downloaded only when that city is chosen; everything else is shared with Kyiv. No photograph of a real place is used; what was looked at is listed in `docs/lviv/README.md`. Licence: [`ASSETS-LICENSE.md`](../ASSETS-LICENSE.md).

| File | Pixels | WebP | AVIF | Source | Content |
|------|--------|------|------|--------|---------|
| `lviv-facades` | 1024 | 140 516 | 109 300 | O: `facade-atlas.jpg` + P | Atlas laid out like `facades`: Renaissance, Black House, Secession and historicism. Plaster, windows, doors, shop fronts, balcony, cornice and roof tiles from the sheet; stonework modelled as a height field and lit. Signs КАВА, КНИГИ, ЦУКЕРНЯ, КВІТИ, ПЕКАРНЯ |
| `lviv-skyline` | 1024 | 116 796 | 55 374 | P + O: `facade-atlas.jpg` (roof tiles) | High Castle hill, old-town roofs with nine towers and domes, clouds |
| `lviv-setts` | 512 | 31 742 | 22 947 | P | Tiling basalt setts |

## Gameplay v2 cast

Officers and pedestrians are procedural instanced rigid segments (boxes and spheres, three draw calls for the whole cast) dressed after the reference sheets: `ref-police-a` (black leather jacket open over a grey zip hoodie, grey tracksuit trousers, white trainers, sunglasses on the head), `ref-police-b` (beige knee-length coat over a navy jumper, dark trousers, brown boots, tweed flat cap, newspaper under the arm), `ref-police-navy` (navy soft-shell with a high collar, black belt, charcoal cargo trousers with side pockets, black boots), `ref-granny-a` (long dark green diamond-quilted coat, floral skirt edge, black tights, maroon floral headscarf with knot and back tail, blue and white checked tote), `ref-granny-b` (brown wool coat over a grey cardigan, dark check skirt, maroon beret, glasses, dark handbag, string bag with a loaf and a cabbage), `ref-woman-a` (beige belted trench with back storm flap and buttons, blue jeans, brown boots, ponytail, brown leather handbag) and `ref-woman-b` (red puffer with horizontal channels, dark trousers, white trainers, short hair, teal and navy shopping bags with a baguette and greens). Colours were measured on the back views and lifted for the grey fabric cells. Officers keep the lean arrows, earpiece and plain belt badge. The bag swing (an arc from the shoulder up to head height) and the stagger are procedural. The `ref-*` sheets are references only: never shipped, never sampled into a texture. Lite draws the same shapes untextured.

| File | Pixels | WebP | AVIF | Source | Content |
|------|--------|------|------|--------|---------|
| `cast` | 512 | 48 344 | 24 001 | O: `gameplay-v2/fabric-disguise.jpg` + P | 4x4 atlas of 128 px cells, built by `tools/make-cast.mjs`. From the swatch sheet: grey jersey, leather (from the brown swatch), beige twill and ripstop, each cropped from the middle of its quadrant, flattened (large shading removed), made seamless by an offset blend and normalised to neutral grey so each garment is tinted at runtime; seams checked numerically (edge step / interior step 0.9 to 1.3, ripstop 1.65 because of its fine grid) and by eye on a 2x2 repeat. Painted in code after the references: diamond quilting and puffer channels (both over the ripstop cell), floral headscarf print, blue/white/red checked tote, string bag with loaf and cabbage, wool, denim twill, hair, herringbone tweed, newspaper (no real masthead or text), dark check skirt. Counted with the characters in `npm run budget` |

Licence of the swatch sheet: source image supplied by the project owner; not CC0.

## Characters

| File | Pixels | WebP | AVIF | Source | Content |
|------|--------|------|------|--------|---------|
| `runner` | 512 | 30 752 | 14 592 | O: `fabric-hoodie.jpg`, `fabric-cap.jpg` + P | Hoodie and hood from the knit swatch, cap and brim from the twill swatch (both downscaled to 512, then tiled; seams checked 2x2), with painted seams, pocket and drawstrings. Jeans (neutral, tinted at runtime), trainers, head and skin procedural |
| `chaser` | 512 | 40 642 | 32 741 | O: `fabric-pixel.jpg` + P | Uniform, trousers and cap from the pixel-pattern swatch (512, tiled, seams checked) with painted zip, pockets and belt. Coyote boots (colour from the reference sheet), head and the sleeve patch procedural |

## Needed

Everything the source images do not cover is a procedural texture. Photo textures would improve these, in order of visual impact:

1. Asphalt albedo + normal, 1K, downscaled to 512 / 256 (for example ambientCG "Asphalt" series or Poly Haven "asphalt" textures, CC0).
2. Granite slab or cobblestone paving albedo + normal, 512 / 256.
3. A leaf/foliage alpha card (horse chestnut or similar), 512, for the street trees.
4. Denim twill for the runner's jeans, 512 tileable.
5. Two more skyline layers (far and near) on a keyable background; only one was supplied, so the far layer is procedural.

To swap one in: replace the painter's output with the photo (same pixel size and layout region), run `npm run assets`, then `npm run build && npm run budget`, and add a row with its source URL, author and licence here.

## Route sets (city-1 to city-3)

| WebP | Size | Bytes | Source and rights |
|---|---:|---:|---|
| shops | 512² | 34,654 | O, gameplay-v2/pavement-shopfronts-atlas.jpg |
| courtyard | 768² | 79,126 | O, gameplay-v2/courtyard-atlas.jpg, made by tools/make-courtyard.mjs (route type sheet, loaded on first courtyard) |
| park | 512² | 70,012 | O, gameplay-v2/park-atlas.jpg (route type sheet, loaded on first park) |
| underpass | 512² | 27,624 | O, gameplay-v2/underpass-atlas.jpg (route type sheet, loaded on first underpass) |
| faces | 768² | 82,730 | Sheet of nine portraits of invented people, made for this project |
| cloth | 512² | 39,698 | Sheet of front and rear cloth panels, made for this project |

O denotes source images supplied by the project owner. These assets and the `faces` and `cloth` sheets are not CC0. All of them are covered by [`ASSETS-LICENSE.md`](../ASSETS-LICENSE.md). The WebPs of the last two are the compressed masters. The asset tool preserves both while rebuilding the two street atlases at quality 74. No reference sheet or real photograph is distributed.

## Look-dev slice (`src/visual/`)

No new image, model or font is shipped. Vehicles (sedan, unmarked van) and people (runner, chaser, grandmother, woman) are meshes built in code at runtime; they reuse the existing `runner`, `chaser`, `cloth`, `faces` and `cast` sheets. Runtime-only textures: one soft contact-shadow patch (64 x 64), the sun's shadow map (1024 px on Medium, 2048 px on Max) and, on Max, a 128 x 128 film-grain tile. The slice is a separate lazy chunk opened with `?lookdev`.

## Max-tier characters (`src/visual/humans/`)

Built by `tools/make-humans.mjs` from MakeHuman data; sources, identifiers and the licence text are in `assets-src/visual/makehuman/SOURCES.md`. All source assets are CC0 1.0. The runner and chaser are the game's heroes on medium and max (max loads the 2048² / 1024² atlases, medium the 1024² / 512² copies); grandmother and woman are loaded only by the look-dev slice (`?lookdev`).

| File | Size | Bytes | Made from (all CC0, MakeHuman) |
|---|---:|---:|---|
| mh-runner.bin / .webp / _n.webp | medium 9,201 / max 16,384 triangles / 2048² / 1024² | 366,812 / 282,548 / 38,218 | young male body; `male_casualsuit02` and `shoes05` baked into a blue hoodie, jeans and white trainers (stock stripes and print removed), hair `short02`, skin `young_caucasian_male`; pink cap (hair under it pressed flat), hood, fabric, seams and shading generated by the tool |
| mh-chaser.bin / .webp / _n.webp | medium 9,061 / max 18,804 triangles / 2048² / 1024² | 416,648 / 222,570 / 33,564 | young male body; `male_casualsuit01` baked into the shading of a field uniform (the invented pixel pattern is generated in `mh.ts` at load, nothing shipped), `shoes03` (shafts inside the trousers removed), hair `short04` (its shell only), brows `eyebrow010`, skin `middleage_caucasian_male`; pockets, flaps, plain olive hook-and-loop rectangles, sleeve patch, placket, cuff tabs and shading generated by the tool |
| mh-runner-1k.webp / mh-runner_n-512.webp | 1024² / 512² | 94,000 / 13,370 | medium-tier copies of `mh-runner.webp` / `mh-runner_n.webp`, downscaled by `tools/make-humans.mjs --medium` (colour and alpha filtered apart, Lanczos 3, WebP q80 / q78, no metadata) |
| mh-chaser-1k.webp / mh-chaser_n-512.webp | 1024² / 512² | 77,876 / 10,284 | medium-tier copies of `mh-chaser.webp` / `mh-chaser_n.webp`, made the same way |
| mh-grandmother.bin / .webp / _n.webp | 7,431 triangles / 1024² / 1024² | 155,140 / 79,210 / 15,502 | female body, 65% old; `female_elegantsuit01`, `shoes04`, hair `bob02`, skin `old_caucasian_female` |
| mh-woman.bin / .webp / _n.webp | 7,431 triangles / 1024² / 1024² | 153,848 / 64,478 / 10,316 | young female body; `female_casualsuit01` (shirt repainted plain, the printed logo removed), `shoes06` (repainted plain), hair `ponytail01`, skin `young_caucasian_female` |

Changes made by the tool: meshes simplified to the triangle counts above; arms turned down into the rest pose of `src/skins/poses.ts`; textures cropped to the used parts, packed into one atlas per character and painted over outside the used triangles (the source sheets carry a small project mark in unused corners; it is not in the atlases). No real brand, emblem or likeness: the only insignia is the blue-yellow sleeve patch on the chaser.

## People in the way (`src/visual/people/`)

Built by `tools/make-people.mjs` from the Rocketbox avatar library (MIT, copyright (c) 2020 Microsoft; sources, commit and licence text in `assets-src/visual/rocketbox/`). The licence notice ships with the game as `public/third-party-notices.txt` and must stay there. Medium and max draw them near the player, and officers and soldiers at any distance: `tools/make-people-far.mjs` adds a reduced mesh of those four to `people.bin`. Lite and the other far figures keep the shapes of `crowd.ts`.

| File | Size | Bytes | Made from |
|---|---:|---:|---|
| people.bin | 8 figures, 2,700 to 3,132 triangles each; the four officers and soldiers again with 355 to 360 | 484,948 | obstacle ids: `navy` Police_Male_03, `leather` Security_Male_01, `cap` Military_Male_02, `pixel` Military_Male_05, `scarf` Female_Adult_06, `beret` Business_Female_03, `trench` Female_Adult_09, `puffer` Female_Adult_14 |
| people.webp | 2048² | 455,554 | body and head sheet of each figure, max |
| people-1k.webp | 1024² | 134,568 | the same sheet, medium |

Changes made by the tool: simplified; limbs turned straight down and weights reduced to two of the 13 joints of `skins/poses.ts`; loose equipment (radios, weapons), hair cards and lashes left out; flags, unit patches, badges, name tapes and the words on uniforms covered with the cloth beside them; uniforms recoloured (navy; the game's own field pattern); the grandmothers' clothes, headscarf, grey hair, face lines, beret and all bags added from the game's own `cast` fabrics or by code. No real emblem or likeness.

## Music (`src/audio/music/`)

Standard MIDI Files played by the built-in Web Audio synth (`src/audio/synth.ts`: oscillator and noise voices, no sample banks), so no recorded audio is shipped. Each file is registered in `src/content.ts` (`content.music`) with its uses (`chase`, `menu`, `result`) and is fetched only after the first tap, when its screen first asks for it.

| File | Bytes | Uses | Source and licence |
|---|---:|---|---|
| `frantic-boss-battle.mid` | 15,691 | chase | `m-malandro/CC0-midis` on GitHub (commit `8466650`), repository LICENSE: CC0 1.0 Universal |
| `mine-all-mine.mid` | 11,729 | chase | `m-malandro/CC0-midis` on GitHub (commit `8466650`), repository LICENSE: CC0 1.0 Universal |
| `movin-on.mid` | 18,356 | chase | `m-malandro/CC0-midis` on GitHub (commit `8466650`), repository LICENSE: CC0 1.0 Universal |
| `maybe.mid` | 19,648 | chase | `m-malandro/CC0-midis` on GitHub (commit `8466650`), repository LICENSE: CC0 1.0 Universal |
| `lighthearted-battle-theme.mid` | 33,243 | chase | `m-malandro/CC0-midis` on GitHub (commit `8466650`), repository LICENSE: CC0 1.0 Universal |
| `do-you-remember.mid` | 6,427 | menu, result | `m-malandro/CC0-midis` on GitHub (commit `8466650`), repository LICENSE: CC0 1.0 Universal |
| `ukr-oi-khodyt-son.mid` | 4,164 | menu, result | Ukrainian lullaby "Oi khodyt son kolo vikon", setting by Rabanus Flavus, Wikimedia Commons file page: CC0 1.0 Universal Public Domain Dedication |
| `grieg-hall-of-the-mountain-king.mid` | 6,334 | chase | E. Grieg, "In the Hall of the Mountain King", Op. 46 No. 4 (piano), Mutopia Project edition 1888 by "Coyau": "Copyright: Public Domain" (contributor dedication, mutopiaproject.org legal page). Cut from `assets-src/music/` (bars 25-64, ticks 38400-99840); loops 41.739072-66.674112 s (bars 49-64) |
| `mozart-rondo-alla-turca.mid` | 6,661 | chase | W. A. Mozart, Sonata KV 331, "Rondo alla Turca", Mutopia Project edition 108 by "Rune Zedeler and Chris Sawer": "Copyright: Public Domain" (contributor dedication, mutopiaproject.org legal page). Cut from `assets-src/music/` (ticks 0-49152: the A minor theme, then the A major episode); loops 48-128 s |

The CC0 files are unchanged originals; the two public-domain piano pieces are cut from their originals with `docs/music/cut-midi.mjs` (notes, program changes, tempo, time and key signatures kept; controllers and text dropped; SHA-256 of the cut files: Grieg `cdb9dd65003ec32c53291b65023d4243da4886cb5f967127cf3f276f3fa61560`, Mozart `25142d66573402119cccc83d8633d194bdc756b29acf86ae91e66b80523cdf70`). Full evidence for the originals (page URLs, quoted licence text, SHA-256) is in `assets-src/music/README.md`. These pieces are third-party works under CC0 or public domain, not project Creative Material. Not shipped yet: `game-over.mid` and `grieg-larvikspolka.mid` from `assets-src/music/`.

To add a piece: put the `.mid` (format 0 or 1; CC0 or another licence the project accepted) in `src/audio/music/`, register it in `src/content.ts` with an id, its uses and `new URL('./audio/music/<name>.mid', import.meta.url).href`, add a row here with its source URL, author and licence, then run `npm test`, `npm run build` and `npm run budget`. Several pieces for one use take turns. A piece loops at its end of track, so it should end on a bar line; a long piece can be cut to the part it needs and given `loop: { start, end }` (seconds on its own timeline, see `Piece` in `src/registry.ts`): it plays once from 0, then repeats from `start`, and notes still sounding at `end` stop there.

## Home screen install (`public/`)

Copied unchanged to the site root next to `index.html` (fixed names, so `manifest.webmanifest` and `index.html` can name them with relative URLs; see `docs/install/README.md`). Format: PNG, not WebP or AVIF, because iOS reads `apple-touch-icon` only as PNG and PNG is the icon format every install path accepts; the images are outside `assets/`, so the texture budgets do not count them (the whole-site size does). Motif: two interlocked chain links, yellow `#ffdc2f` in front of pale blue `#d0ddff`, with three yellow speed streaks, on navy `#122145`. No brand, logo, emblem or third-party art.

| File | Pixels | Bytes | Source | Content |
|---|---:|---:|---|---|
| `manifest.webmanifest` | — | 655 | hand-written | Web app manifest: name, standalone with fullscreen preferred, portrait, colours, relative `start_url`, `scope`, `id`, icons |
| `share.jpg` | 1200 x 630 | 292,405 | Cover artwork | Preview of a link to the game (`og:image`). JPEG, because not every messenger draws a WebP preview. Never loaded by the game |
| `icon-192.png` | 192 | 3,653 | P: `tools/make-icons.mjs` | Rounded navy tile on transparent, motif at 80 % |
| `icon-512.png` | 512 | 12,332 | P: `tools/make-icons.mjs` | As `icon-192.png` |
| `icon-maskable-512.png` | 512 | 8,321 | P: `tools/make-icons.mjs` | Full-bleed navy, motif at 62 %, inside the 80 % safe circle (purpose `maskable`) |
| `apple-touch-icon.png` | 180 | 2,715 | P: `tools/make-icons.mjs` | Opaque full-bleed navy (iOS rounds the corners), motif at 74 % |
| `favicon-48.png` | 48 | 1,014 | P: `tools/make-icons.mjs` | Browser tab icon, motif at 86 % |

P: procedural, drawn from an SVG written in `tools/make-icons.mjs` and rendered with sharp (`node tools/make-icons.mjs`); no metadata is written. Licence: [`ASSETS-LICENSE.md`](../ASSETS-LICENSE.md) (original work); the code that draws them is GPL-3.0. Together 28,690 bytes.

## Menu backdrop and character artwork (`public/menu/`)

Layered menu artwork in WebP (no metadata), sized for mobile and desktop viewports. The transparent cutouts are the menu characters: the chaser follows on the left, the runner leads on the right, both mirrored to run to the right, with a CSS running stride.

| File | Pixels | Bytes | Source | Content |
|---|---:|---:|---|---|
| `menu/bg-kyiv.webp` | 1440 x 810 | 308,032 | Menu artwork | Golden-hour Kyiv street with cable-stayed bridge, domes, and white minibus |
| `menu/bg-lviv.webp` | 1440 x 810 | 291,768 | Menu artwork | Golden-hour Lviv cobblestone street with tram tracks, facades, and white minibus |
| `menu/runner.webp` | 515 x 960 | 86,802 | Menu artwork | Runner character cutout on transparent background |
| `menu/chaser.webp` | 530 x 960 | 107,896 | Menu artwork | Chaser character cutout on transparent background |
