# Sound effects

Short effects on run events, synthesised in `game/src/audio/sfx.ts` (Web Audio oscillators and one seeded noise
buffer; no audio file, no dependency). They use the music's audio context and its switch, follow the run's bus like
`game/src/haptics.ts`, and play nothing while sound is off or the page is hidden.

**Control:** one switch. The menu switch is now labelled "Sound" / "Звук" and the run's speaker button "Mute sound" /
"Unmute sound"; both use the existing `tag-chain.music` setting and mute music and effects together. Reason: the
context only exists once sound is on and a tap has opened it, so a second setting would need a second unlock path;
the speaker button already reads as "all sound"; no new key, no new string.

## Effects

Peak and length are measured: each effect rendered alone in an `OfflineAudioContext` (48 kHz, mono) in headless
Chromium through its soft limiter, length up to the last sample above 0.001 (-60 dBFS). Re-run with
`node tools/sfx-render.mjs` in `game/` (needs Playwright's Chromium).

| Effect | Event | Role | Waveform | Pitches | Length (s) | Peak (dBFS) |
|---|---|---|---|---|---:|---:|
| cash | runner's wallet grows without a bribe | runner | triangle, two blips | G6, D7; +1 semitone per pickup within 2 s, up to +7 | 0.164 | -14.4 |
| hit | start of a hit (person or car) | both | sine thump + low band-passed noise knock | 150 to 50 Hz; noise 320 to 200 Hz | 0.196 | -10.8 |
| whoosh | near miss of the local role | both | noise, band-pass swept, 100 ms attack | 500 to 2600 Hz | 0.207 | -16.1 |
| pay | `bribe` | runner (loss) | noise click + square, falling | E6, B5 | 0.348 | -18.6 |
| take | `bribe` | chaser (win) | noise click + triangle, rising | E6, A6 | 0.417 | -14.4 |
| help | `help` or `stopped` | runner | sine glide up | E5 to B5 | 0.161 | -14.1 |
| blocked | `help` or `stopped` | chaser | sine glide down | E4 to B3 | 0.178 | -13.4 |
| lose | `caught` (runner); `runEnded` runner at minute 30 (chaser) | both | triangle, falling | G5, E5, C5 to G4 | 0.983 | -13.3 |
| win | `caught` | chaser | triangle, rising | C5, E5, G5, C6 | 0.830 | -13.4 |
| fanfare | `runEnded` runner at minute 30 | runner | square + triangle, rising | G4, C5, E5, G5, held C6 | 1.262 | -12.7 |
| all ten at once | (worst overlap) | | | | 1.262 | -4.0 |

Rate limits (ms between two plays of one effect): cash 60, hit 250, whoosh 150, bribe and help 300; at most 10 voices
at once (the endings always play). The soft limiter (`WaveShaper`) is straight up to 0.5 and bends to at most 0.84.

## How to hear them

There is no preview address for this branch yet. On a preview of it: open it on a phone, tap once (this opens audio),
keep "Sound" on in the menu, start a run. As the runner: run through cash bundles (rising blips), hit a person, pass
close to one (whoosh), get caught with enough cash (pay). As the chaser: take a bribe, meet a grandmother who blocks
you, catch the runner. The minute-30 fanfare needs a full 30 minute run as the runner.

Not verified: how they sound on a phone speaker, and their balance against the music. That needs the owner's ears.
