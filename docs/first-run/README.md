# First run, HUD and result screen

Checked on 360×740, 320×568 and 740×360 (touch), Ukrainian and English, by screenshots and an overflow check of every element.

![Menu and first hint: before, before, after, after](menu-and-hints.webp)

| Found | Now |
|---|---|
| The menu had two role buttons and nothing about who does what | One line under them: the runner collects cash to buy the way out, the chaser follows |
| The first-run hints did not explain Danger, or what a bribe means for the chaser | One more hint per role: Danger, wallet and bribe for the runner; the bribe for the chaser |
| The dash ring of the daily run was never explained | A hint the first time it turns green, once per role, for touch or keyboard |
| Wallet line 10 px, Danger line 11 px at 360 px wide; metres shown as "6.5M" | 13 and 12 px, "6.5м"; the panel is 2 px taller |
| On its side a phone cut off the title and two of four buttons of the result, with no scroll | All four in one row; it scrolls if the text is larger still |
| On its side the hint covered the runner | The hint sits at the bottom edge |
| The place sign overlapped the panel on 320×568 | It starts below the panel |
| A winning chaser read "Caught, not enough cash" as if they had been caught | "Runner caught: not enough cash for the bribe" |
| One text, "Recording unavailable", for a damaged link, a failed start, a failed save and a failed share | Four texts that say what happened |
| The English help said "dodge officers", the Ukrainian "people" | People in both |

![Result on its side: before, after](result-landscape.webp)

## One tip after a short run

A runner caught within a minute used to see how far away the dawn is. Now that place says the one thing that would have helped,
the plainest first: steer at all, change lanes sooner after two knocks or more, pick up cash, sprint. A run that did all of it, or lasted
longer, shows the way to the dawn as before. Duels and the chaser have no tip. The rule and its words are in `game/src/tip.ts`.

![Three short runs and their tips](tip.webp)

To check with new players: whether the tip names what they felt went wrong. The order is a guess.
## A run on a phone's side

The panel stood in the middle and the notices over the player's head: on 740×360 they hid the road ahead and the runner. On a
screen up to 480 px high the panel now sits in the left corner, the place sign in the right one, notices beside the panel and the
close call under it. Upright nothing changes. Checked at 740×360, 568×320 and 915×412 in both languages.

![On its side: before on the left, now on the right](on-its-side.webp)

To check on a phone: that the corner clears the camera cutout, and that the panel is still read at a glance.

**Paths:** again is one tap (Enter or Space on a keyboard); a challenge link is one tap to accept, and Menu leaves it.

**Tests:** new in `ux.test.ts` (dash hint, both languages complete, the end line). Changed: one line in `rules5.test.ts` (the chaser's end text).

**Not verified:** a real phone and a first-time player.
