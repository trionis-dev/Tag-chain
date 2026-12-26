# Playtest guide

[English](playtest.md) | [Українська](playtest.uk.md)

How to try a build and report what you found.

## Where to play

- **Current version:** <https://trionis-dev.github.io/Tag-chain/>, updated after each merge to `main`.
- **A pull request that changes code:** CI attaches a build named `preview-<number>` to its run. Download it (GitHub login needed), unpack it and serve the folder with any static web server. You can also check out the branch and run `npm run dev` in `game/`.

## What to play

At least three runs: one as the runner, one as the chaser, and one that lasts three minutes or more. Note the quality level in the settings. Add `?perf=1` to the address for frame times; the [measurement guide](visual/perf/README.md) explains them.

## What to look for

- **Smoothness:** where it stutters, for example at the start, on bends or in crowds
- **Places:** whether you can tell each type of place within about two seconds
- **People:** whether the runner, the chaser, officers and passers-by read clearly
- **Fairness:** whether you saw an obstacle in time, and whether a touch felt earned
- **Money:** whether you could pay a bribe, and whether cash felt scarce or plentiful
- **Controls and text:** missed swipes, unclear hints, clipped text

## Report

Comment on the pull request, or open an [issue](https://github.com/trionis-dev/Tag-chain/issues/new/choose) for the current version:

```
Build: public site or PR number
Device and browser:
Quality level, and whether it changed by itself:
Runs: roles and rough length
Smoothness:
What worked:
What did not, and what you did just before:
```

Remove personal details from screenshots, including notifications in the status bar.
