# Owner playtest (one page)

The owner does not run code. Every build is played in the phone browser from a public address.

## Where to play

- **`main` (released state):** https://trionis-dev.github.io/Tag-chain/ . It updates a few minutes after a merge to `main`.
- **A branch or pull request (preview):** `<to be filled in: preview address once the workflow provides one>`.
  Until then, a branch can only be judged from its screenshots in `docs/<step>/`.

How the preview is meant to work: every draft pull request gets its own build at its own address, posted on the pull request by the workflow. The owner opens that link on the phone, plays, and answers on the pull request. Nothing is installed; nothing is merged by playing.

## Before you start

- Open the address in the browser you want to test (phone browser, Telegram in-app browser).
- Settings: note the quality setting ("Auto", "Lite", "Medium", "Max") and, in Auto, the tier and reason it shows.
- Play at least 3 runs: one as runner, one as chaser, one long run (try to last 3 minutes or more).

## What to note

- **Device:** phone model, browser (or Telegram), Wi-Fi or mobile data.
- **Quality tier:** which one was used; did it change by itself?
- **Smoothness:** smooth / small stutter / jerky. When did it stutter (start, bends, tunnel, crowds, orbit)?
- **Route types:** Street, Pavement, Crossing, Turn, Courtyard, Park, Underpass. For each one you met: could you tell which one it was within 2 seconds? Write the ones that look the same.
- **People:** do runner, chaser, officers, grandmothers and women look like people? What looks wrong first (face, hands, feet, clothes, movement)?
- **Money pacing:** how many bundles per run; could you pay a bribe; did it feel too rich or too poor?
- **Bugs:** what happened, what you did just before, a phone screenshot if you can.

## How to send feedback (one message)

Copy, fill, send as one comment on the pull request (or one message to the team):

```
Build: <address> (main or PR #<n>)
Device: <phone>, <browser or Telegram>, <Wi-Fi or mobile>
Tier: <Auto -> Medium / Lite / ...>, changed by itself: <yes/no>
Smoothness: <smooth / small stutter / jerky>, when: <...>
Route types I could tell apart in 2 s: <list>; look the same: <list>
People: <what looks wrong first>
Money: <bundles per run>, bribe paid: <yes/no>, feels <too rich / ok / too poor>
Bugs: <what, when>
Best moment / worst moment: <one line each>
Decision for the team: <go / fix first: ...>
```

## How feedback becomes the next prompt

1. The team turns each line of the message into a fact in the FACTS section of [prompts/TEMPLATE.md](../prompts/TEMPLATE.md) ("Known broken: courtyard and park look the same on Medium, owner playtest, PR #n").
2. The worst item becomes the GOAL of the next prompt; the owner's words go into "the owner will see/feel".
3. Things that need a choice (money, licence, rules, release) go to STOP CONDITIONS, not into the work.
4. The new prompt is added to [prompts/README.md](../prompts/README.md); the owner plays the next preview with this same page.
