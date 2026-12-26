# Goals, clothes, and a simpler menu

Something to come back for that costs nothing and changes no rule.

| Goal | Opens |
|---|---|
| Runner: 500 m | green hoodie |
| Runner: 8 close calls in a run | yellow cap |
| Runner: 15 close calls in a run | [blue cap](#the-blue-cap) |
| Runner: pay 2 bribes in a run | red hoodie |
| Runner: 1,500 m | black cap |
| Daily run 3 days in a row | violet hoodie |
| Runner: 4,000 m | black hoodie |
| Runner: 2, 5, 10, 15, 20 and 30 minutes free in a run | [six more pieces](../dawn/README.md) |
| Chaser: a catch | night uniform |
| Chaser: take 3 bribes in a run | sand uniform |
| Beat a friend's challenge | winter uniform |

Long goals add up over all runs of the role, so that every run brings one nearer:

| Goal | Opens |
|---|---|
| Runner: 100 close calls | mint cap |
| Runner: pay 20 bribes | denim hoodie |
| Runner: 25 km | pink hoodie |
| Chaser: 5 catches | forest uniform |
| Chaser: 10 km | brick uniform |
| Chaser: take 30 bribes | plum uniform |
| Chaser: 25 catches | coal uniform |

![Wardrobe with bars, the result of a run, two of the new pieces](long-goals.webp)

- Counting starts with this release: older runs left no such numbers (`tag-chain.totals.v1`). A run that was not saved does not count.
- The wardrobe shows a bar under an open long goal. The result screen names a long goal ahead of the others once it is four
  fifths done, and says how far it is.
- A run that opens more than three pieces says how many instead of naming each.
- To check on a phone: the bars' small text, and the new colours in daylight and in the evening. The numbers are guesses, to be
  tuned once people have played.

- The result screen names the easiest open goal of the role (or a long one that is nearly there); missing cash for the bribe (up to $300) still comes first. A reached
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

## The blue cap

![The wardrobe, and a run on Medium and Lite in the blue cap](blue-cap.webp)

The first piece in a definition file of its own (`game/src/cobalt.ts`), as the guide in `game/README.md` describes. It is a plain cap
without a sign, a step up from the yellow one: 15 close calls in one run instead of 8. The number is a guess. Nobody's clothes change
until they reach it, and older recordings and links look as they did. To check on a phone: that it stands out from the blue hoodie.
