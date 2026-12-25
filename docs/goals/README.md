# Goals, clothes, and a simpler menu

Something to come back for that costs nothing and changes no rule.

| Goal | Opens |
|---|---|
| Runner: 500 m | green hoodie |
| Runner: 8 close calls in a run | yellow cap |
| Runner: pay 2 bribes in a run | red hoodie |
| Runner: 1,500 m | black cap |
| Daily run 3 days in a row | violet hoodie |
| Runner: 4,000 m | black hoodie |
| Runner: 2, 5, 10, 15, 20 and 30 minutes free in a run | [six more pieces](../dawn/README.md) |
| Chaser: a catch | night uniform |
| Chaser: take 3 bribes in a run | sand uniform |
| Beat a friend's challenge | winter uniform |

- The result screen names the easiest open goal of the role; missing cash for the bribe (up to $300) still comes first. A reached
  goal shows there and the piece is put on at once. All of them are in the *Wardrobe* on the menu.
- Records and streaks from before count. Debug runs do not.
- `goals.ts` (list, rules), `goal-strings.ts` (words), `wear.ts` (what is worn), `wardrobe.ts` (screen, a lazy chunk).
- A recording keeps what its author wore (`cosmetics`), so an own run comes back in those clothes. Duel links do not carry it.
- Medium and Max: the hero's own shader dyes the cloth areas of its atlas (`mh.ts` `Dye`) and keeps the folds. No new texture. In
  the usual clothes the shader is the one it was. Lite: a material colour.

Menu: two roles, daily run, wardrobe, one line (the rules for a new player, records later) and *Settings*, which now folds sound,
vibration, hints and graphics on every screen. HUD: the metres are the large number; the role's name is gone.

Captures (software rendering): `menu.webp` (Max, wardrobe, other clothes, Lite 320 x 568), `run.webp` (Max; Medium, Comic; result).

Assumptions: the numbers of the goals are guesses from bot runs; nobody is asked before a new piece is put on.

Not verified: a phone, people instead of bots.
