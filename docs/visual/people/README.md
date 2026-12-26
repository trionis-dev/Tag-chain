# People in the way

Officers, soldiers, grandmothers and women near the player are modelled people on medium and max. They come from the Rocketbox avatar library (MIT); see `game/ASSETS.md` for files, changes and the licence notice that must ship with the game.

![Before and after, max, the same frames](before-after.webp)

- **Who is who.** One figure per obstacle id: `navy` and `leather` are officers in navy and grey, `cap` and `pixel` soldiers in the game's field pattern, `scarf` and `beret` grandmothers, `trench` and `puffer` women. The route already chose the id; rules, timing and recordings are untouched.
- **How they are drawn.** `visual/people.ts` loads one mesh file and one atlas; `visual/pedestrians.ts` draws them with one call per figure in view. All poses go through the same 13 joints as before, held in one shared texture.
- **When the files do not arrive** the earlier figures built in code stand in.
- **At a distance** officers and soldiers are the same models with about an eighth of the triangles ([officers at a distance](../../far-people/README.md)). Grandmothers and women, and everyone on lite, keep the shapes of `crowd.ts`.
- **Rebuild:** `RB_SRC=<library> node tools/make-people.mjs` (sources in `game/assets-src/visual/rocketbox/SOURCES.md`). The distant figures alone: `node tools/make-people-far.mjs`, which needs no sources.

## Limits

- The library has no old people. Both grandmothers are adult women with grey hair or a headscarf and painted face lines.
- Hands do not close round the bag handles.
