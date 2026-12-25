# Sound that comes back

Music and effects share one audio context. It now follows one rule, wherever the change comes from: **there is sound when the
setting is on, the run is not paused, and the page is in sight.**

Three orders of events broke it before, and each has a test that failed:

| What happened | Before | Now |
|---|---|---|
| Sound first switched on during a pause | the music started under the sheet | quiet until the run goes on |
| A call that ends without the page being told | silence for the rest of the visit | sound returns by itself, or at the next tap |
| The phone gives the sound back during a pause | the music started under the sheet | quiet until the run goes on |

These orders already worked and have tests now: a plain pause, a locked and woken screen with sound on and off, a page that
comes back during a pause, off and on during a pause, a quick pause and resume.

In the code: `live`, `settle` and `check` in `game/src/audio/control.ts`; tests in `game/tests/sound-return.test.ts` on a faked audio context.

**Checked in Chromium:** the context stops and goes on with the pause and the switch, and comes back when it is suspended from outside.

**Not verified, only a phone can show it:**

- A real call during a run and during a pause, on iPhone and on Android. The test assumes that the context reads `interrupted` or
  `suspended` and refuses to resume until the call ends.
- A locked and woken screen, with the pause sheet open and without it.
- The silent switch of an iPhone, and headphones or Bluetooth unplugged in a run.
