# Officers and soldiers at a distance

On Medium and Max people near the runner are detailed models. Farther off they were simple shapes, and officers and soldiers visibly
changed clothes on the way in: at 14 m on Medium, at 25 m on Max, and closer still when the near places were taken.

Now a distant officer or soldier is the same model with fewer triangles, on the same picture and in the same pose.

![Medium, Classic: 24 m, just outside and just inside the range of 14 m](medium.webp)

![Max at its range of 25 m, and the Comic look on Medium](max-comic.webp)

Real captures of the same places on both builds (`tools/cast/far-shots.mjs`, a phone screen at 3x, enlarged).

## What changed

- **`people.bin`** holds a second mesh for `navy`, `leather`, `cap` and `pixel`: 355 to 360 triangles instead of 2,700 to 3,000. The
  simple shape had 264 to 312. The file grew by 29 KB. `tools/make-people-far.mjs` makes it from the near mesh.
- **One material and one pose** on both sides of the range, so uniform, cap, arms, walk and the light on those who block are the same.
- **No detail is lost beyond 40 m:** the cap and the arms stay.
- **When the near places are full** an officer is the distant model, not a shape.
- **More than eight of one kind far away** would be simple shapes in the model's own colours, with a cap. In the test's runs that
  never happens.
- **The range stays** at 14 m and 25 m. More detailed people at a time would use up the triangles Medium has left.

Unchanged: Lite; women, grandmothers and joggers at a distance; the earlier uniform while the models load or if they do not arrive;
rules, route sets, recordings and links.

## Measured

`npm run budget` in software rendering, set `city-26`. Peaks before and after:

| | Limit | Before | After |
|---|---:|---:|---:|
| Medium, Lviv, Classic: triangles | 60,000 | 54,362 | 54,892 |
| Medium, Lviv, Comic: triangles | 60,000 | 57,018 | 57,807 |
| Medium, Kyiv, Comic: triangles | 60,000 | 57,022 | 57,731 |
| Max, Lviv, Comic: triangles | 180,000 | 164,688 | 165,766 |
| Medium, Lviv, Comic: draw calls | 80 | 48 | 51 |
| Max, Lviv, Comic: draw calls | 150 | 66 | 72 |
| Medium: live geometries, Lviv, Comic | 64 | 63 | 63 |
| Medium: live textures, Lviv | 32 | 31 | 31 |
| Critical path, gzip | 240 KB | 231.6 KB | 231.7 KB |

`game/tests/far-people.test.ts` keeps the two figures together: the same points, picture, joints and height, the same pose on both
sides of the range, no simple shape and no pixel pattern of the chaser once the models are in.

**Not verified:** a phone. To look at: soldiers out of a van and the first police officer on Medium, from far off until they are passed.
