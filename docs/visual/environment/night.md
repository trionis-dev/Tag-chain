# Night and skyline (audit weaknesses 3 and 4)

Shader work only, on materials Medium and Max already draw; 0 new textures, 0 draw calls. Seed 7, set city-8, same tick and camera as [audit.md](audit.md) (`max-*.jpg` there are the "before"). Captures in [night/](night/): Max 780x1560, minute 2 / 19 / 27, clear.

- **Lit windows** (`game/src/visual/night.ts` `nightWindows`, set in `scenery.ts` `haze()`): window cells found in texture space (facades sheet: six per width on the upper floor bands; courtyard sheet: the panel block cell), lit only on the photo's dark glass pixels, one hash per window from its world centre (screen derivatives of world position and u), floor and index. 42 % can light; each switches on at its own point of the dusk; warm white, yellow, warm, about 7 % TV blue. Faded by the fog. [street-night](night/max-street-night.jpg), [courtyard-night](night/max-courtyard-night.jpg), [street-dusk](night/max-street-dusk.jpg), [medium](night/medium-street-night.jpg).
- **Lamp heads**: props instances tinted with the lens colour emit warm light (`lampLens`, set in `scenery.ts` `illuminate`); the park lantern's lens is 8 cm wider so its glass shows out of the housing (same box, 0 triangles). [park-night](night/max-park-night.jpg).
- **Skyline variety** (`atmosphere.ts`, `kyiv.ts`): mirrored-repeat wrap; each layer slides with run distance (city 1/1100 width per m, far 1/2200, clouds 1/3300); a new offset and mirror per section is taken only while the camera looks along x (end of a bend, paintings out of view). [street-day](night/max-street-day.jpg) vs [crossing-day](night/max-crossing-day.jpg): different pictures (before: identical, audit).
- **City lights** on the city and far layers: short runs of window cells on bright grey texels (not trees), 3 % / 1.4 % of runs. [street-night](night/max-street-night.jpg).
- One shared uniform `day.glow` (`daytime.ts` keys: 0 day and golden, 0.3 at 18, 0.85 at 21, 1 from 25; set in `render.ts` next to `day.lamp`).

Measured (Max, headless SwiftShader, `renderer.info` via the debug stats):

| View | Triangles before / after | Calls | Live textures | Programs |
|---|---|---|---|---|
| street d=354 | 79,674 / 79,674 | 24 / 24 | 32 / 32 | 32 / 32 |
| courtyard d=138 | 44,774 / 44,774 | 26 / 26 | 32 / 32 | 32 / 32 |
| park d=570 | 49,310 / 49,310 | 19 / 19 | 32 / 32 | 32 / 32 |
| Medium street night d=354 | 28,632 / 28,632 | 21 / 21 | 30 / 30 | 31 / 31 |

- Loading (`tools/shots.mjs` `loading`): first 120 run frames add nothing (Max 31 programs, Medium 30, as warmed).
- Lite: street day and night, courtyard and park night pixel-identical to before below the HUD (max difference 0); only the HUD distance text differs by capture timing. [lite-street-night](night/lite-street-night.jpg).
- Tests: `tests/night.test.ts` (window share 0 by day, rising at dusk, 42 % at night; stable hash; skyline seeds).

Not verified: phone frame time (shader adds about 6 derivatives and 30 ALU ops per facade fragment, estimate); a real phone's look (owner playtest); overcast and haze weather at night; the skyline drift seen while running (captures are still frames); rare windows whose centre falls on a hash cell edge may flicker (estimate under 1 %); the existing skyline pop when the path frame turns back after a bend is unchanged.
