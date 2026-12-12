# Tag Chain audio: SUNO prompts and integration notes

Prompts for the owner to paste into SUNO (Custom mode). No audio code exists in `game/src` yet; section 5 is for a later task.

## 1. Sound direction

1. Mood: a nervous chase through ordinary Ukrainian streets at dusk; tense, quick, a little absurd; dry dark humour, never heroic.
2. Tempo: everything heard during a run is 128 BPM in D minor (Ukrainian Dorian colour, raised 4th, G#), so layers and route variants crossfade on one bar grid.
3. Menu 96 BPM, idle 80 BPM; stingers are free tempo but end on D so they sit over any bed.
4. Instruments: tight breakbeat drums, dry analog bass, hammered dulcimer (tsymbaly) and plucked bandura-like strings, bayan accordion, sopilka-like flute, muted trumpet, tuba for the jokes.
5. Texture: dry and close, short room reverb; the underpass alone gets a long concrete echo.
6. Humour comes from instrumentation (tuba slides, a wonky accordion, deadpan pauses), not from cartoon sound effects.
7. Avoid: snare marches, fanfares, anthems, epic trailer brass, choirs, war or patriotic tone, sirens imitating real police, dubstep drops.
8. Instrumental only: no vocals, no lyrics, no spoken words; never name or imitate a real artist, band, song, brand, army or police anthem.

## 2. Track list

All run tracks: 128 BPM, one bar = 1.875 s, 16 bars = 30.0 s, 8 bars = 15.0 s. Menu: one bar = 2.5 s. Idle: one bar = 3.0 s.

| id | Game use | Shipped length | Loop | BPM, key | Tier |
|---|---|---|---|---|---|
| `menu` | Main menu, settings | 30 s (12 bars) | yes | 96, D minor | Max (Lite uses `idle`) |
| `chase-low` | Run start, both roles, calm | 30 s (16 bars) | yes | 128, D minor | Lite + Max |
| `chase-mid` | Run, opponent within mid range | 30 s (16 bars) | yes | 128, D minor | Max |
| `chase-high` | Run, opponent close or bribe streak | 30 s (16 bars) | yes | 128, D minor | Lite + Max |
| `chaser` | Run in the chaser role (replaces `chase-mid`/`high`) | 30 s (16 bars) | yes | 128, D minor | Lite + Max |
| `route-courtyard` | Courtyard bed | 15 s (8 bars) | yes | 128, D minor | Max |
| `route-park` | Park bed | 15 s (8 bars) | yes | 128, D minor | Max |
| `route-underpass` | Underpass bed | 15 s (8 bars) | yes | 128, D minor | Max |
| `route-crossing` | Crossing accent, once per crossing | 7.5 s (4 bars) | no | 128, D minor | Max |
| `route-turn` | Turn accent, once per turn | 3.75 s (2 bars) | no | 128, D minor | Max |
| `sting-bribe` | Bribe paid | 2-3 s | no | free, ends on D | Lite + Max |
| `sting-caught` | Caught sequence | 3-4 s | no | free, ends on D | Lite + Max |
| `result-win` | Result screen, win | 8-10 s | no | 96, D major | Lite + Max |
| `result-lose` | Result screen, lose | 8-10 s | no | 80, D minor | Lite + Max |
| `idle` | Low-tension idle, pauses, Lite menu | 30 s (10 bars) | yes | 80, D minor | Lite + Max |

Street and pavement have no variant: they use the chase layers alone. Crossing and turn are short accents because they last seconds.

**menu**. Style: `instrumental, 96 BPM, D minor, sly urban groove, bayan accordion, plucked dulcimer, dry breakbeat, muted trumpet, deadpan, dusk city`
Exclude: `vocals, choir, lyrics, spoken word, march, anthem, epic orchestral, trailer`
Structure: `[Instrumental] [Intro: 2 bars] [Loop section: 12 bars, steady groove, no build] [Outro]`

**chase-low**. Style: `instrumental, 128 BPM, D minor, minimal tense chase, ticking hi-hats, dry analog bass pulse, sparse dulcimer plucks, no melody lead`
Exclude: `vocals, choir, lyrics, march, snare roll, anthem, epic, brass fanfare, drop`
Structure: `[Instrumental] [Intro: 1 bar] [Loop section: 16 bars, flat energy, same pattern throughout] [End]`

**chase-mid**. Style: `instrumental, 128 BPM, D minor, running breakbeat, driving analog bass, bayan accordion riff, dulcimer ostinato, nervous`
Exclude: `vocals, choir, lyrics, march, anthem, epic orchestral, heroic, drop`
Structure: `[Instrumental] [Intro: 1 bar] [Loop section: 16 bars, constant energy, no breakdown] [End]`

**chase-high**. Style: `instrumental, 128 BPM, D minor, frantic breakbeat chase, distorted bass, fast dulcimer, shrill sopilka flute lead, panicky, dark comic`
Exclude: `vocals, choir, lyrics, march, anthem, trailer, heroic, war drums, dubstep`
Structure: `[Instrumental] [Intro: 1 bar] [Loop section: 16 bars, full energy, no breakdown, no fill at bar 16] [End]`

**chaser**. Style: `instrumental, 128 BPM, D minor, heavy stalking groove, low tuba, stomping kick, bowed bass, grim accordion, deadpan menace`
Exclude: `vocals, choir, lyrics, military march, anthem, snare roll, heroic brass, siren`
Structure: `[Instrumental] [Intro: 1 bar] [Loop section: 16 bars, constant stomp, no breakdown] [End]`

**route-courtyard**. Style: `instrumental, 128 BPM, D minor, cramped courtyard, pizzicato strings, wonky accordion, light percussion, nosy and playful`
Exclude: `vocals, lyrics, choir, march, epic, orchestral swell`
Structure: `[Instrumental] [Loop section: 8 bars, steady] [End]`

**route-park**. Style: `instrumental, 128 BPM, D minor, open airy park, soft dulcimer arpeggio, sopilka flute, brushed drums, light but uneasy`
Exclude: `vocals, lyrics, choir, march, new age, epic`
Structure: `[Instrumental] [Loop section: 8 bars, steady] [End]`

**route-underpass**. Style: `instrumental, 128 BPM, D minor, concrete underpass, deep sub bass, dripping metallic percussion, long dark echo, muffled`
Exclude: `vocals, lyrics, choir, march, horror screams, epic`
Structure: `[Instrumental] [Loop section: 8 bars, steady, dark] [End]`

**route-crossing**. Style: `instrumental, 128 BPM, D minor, short tense stop-and-go phrase, staccato muted trumpet, tick-tock woodblock, sudden pause then run`
Exclude: `vocals, lyrics, choir, march, siren, car horn`
Structure: `[Instrumental] [Short phrase: 4 bars, stop on bar 3, rush on bar 4] [End]`

**route-turn**. Style: `instrumental, 128 BPM, D minor, quick swerving accordion glissando, dulcimer run, short drum fill`
Exclude: `vocals, lyrics, choir, march, epic`
Structure: `[Instrumental] [Short phrase: 2 bars, swerve and land on D] [End]`

**sting-bribe**. Style: `instrumental short sting, sleazy muted trumpet wah, tuba slide down, cash register-like dulcimer flourish, dry comic`
Exclude: `vocals, lyrics, choir, fanfare, anthem, long intro`
Structure: `[Instrumental] [Sting: 2 seconds, ends on a held D] [End]`

**sting-caught**. Style: `instrumental short sting, abrupt stop, sad trombone-like tuba fall, single accordion chord, deadpan`
Exclude: `vocals, lyrics, choir, march, siren, dramatic orchestra`
Structure: `[Instrumental] [Sting: 3 seconds, hit then falling phrase, ends on D] [End]`

**result-win**. Style: `instrumental, 96 BPM, D major, cheeky victory jingle, bayan accordion, plucked dulcimer, light drums, relieved and smug`
Exclude: `vocals, lyrics, choir, fanfare, anthem, epic orchestral, heroic brass`
Structure: `[Instrumental] [Intro: 1 bar] [Jingle: 4 bars] [Short ending on D] [End]`

**result-lose**. Style: `instrumental, 80 BPM, D minor, dry tragicomic outro, slow tuba, out-of-tune accordion, sparse drums, shrug`
Exclude: `vocals, lyrics, choir, funeral march, anthem, epic`
Structure: `[Instrumental] [Phrase: 3 bars] [Short ending on D] [End]`

**idle**. Style: `instrumental, 80 BPM, D minor, quiet low tension, soft analog pad, slow dulcimer notes, distant city hum, sparse`
Exclude: `vocals, lyrics, choir, drums heavy, march, epic, build-up`
Structure: `[Instrumental] [Intro: 1 bar] [Loop section: 10 bars, no build, no ending] [End]`

## 3. Generation workflow

1. Custom mode, Instrumental on. If the version hides the lyrics box with Instrumental on, turn it off and paste the Structure line exactly: it has tags only, so there is nothing to sing. Discard any take with a voice.
2. Paste Style and Exclude as written (both under 200 characters). Generate 4 takes per prompt (two runs of 2); 6 for `chase-*` and `chaser`, which carry 30-minute runs.
3. Pick: steady tempo on a click (check with any tempo detector), clear downbeat, no breakdown inside the loop section, not tiring after 10 plays on a phone speaker. Discard takes with a voice, a recognisable tune or a march feel.
4. Layers: if the plan offers stems, take `chase-low` and `chase-mid` from the chosen `chase-high` take (drums+bass = low, + one melodic stem = mid) so the three stay in sync. Otherwise use three separate takes; they then crossfade rather than stack.
5. Off tempo or key: time-stretch at most 3 percent or re-roll; never ship a loop that drifts.
6. Trim loops in an audio editor: snap to the bar grid (section 2), start on a downbeat inside the loop section (not the intro), cut exactly 16, 8 or 10 bars. Copy the reverb tail past the cut end and mix it onto the loop start; then a 5 ms fade only if a click remains. Test by looping 20 times.
7. One-shots: trim silence to 10 ms before the attack; fade the end out over 200 ms.
8. Loudness: loops -18 LUFS integrated, one-shots -16 LUFS, true peak -1 dBTP, all files normalised the same way.
9. Format: MP3 (plays everywhere, including iOS in-app browsers), 44.1 kHz. Lite: mono 64-80 kbps. Max: stereo 112-128 kbps.
10. Size: Lite total at most 2 MB (about 155 s at 96 kbps, more in mono), Max at most 6 MB (about 6 minutes at 128 kbps). Plan: Lite ships 8 files, about 150 s (about 1.5 MB at 80 kbps); Max ships all 15, about 265 s (about 4.2 MB at 128 kbps).
11. Loading: no audio in the first frame. Load `idle` (Lite) or `menu` (Max) after the first touch, run tracks when a run starts, route variants on Max only and lazily.
12. Names: `game/public/audio/<tier>/<id>.mp3`, e.g. `game/public/audio/lite/chase-low.mp3`. Lowercase, hyphens, no dates, no account or take ids.
13. Sources: original downloads (WAV preferred) in `game/assets-src/audio/<id>/take-<n>.wav`; they never ship. Each shipped file gets a row in `game/ASSETS.md` (source, date, licence).
14. Records: `game/assets-src/audio/records.md`, one row per take: id, date, Style, Exclude, Structure, take number, picked yes/no, plan type. No account names, emails or links.

## 4. Owner checklist (before anything ships)

- [ ] Check the current SUNO plan and terms for commercial use and ownership of outputs; free-plan outputs may not be usable commercially.
- [ ] Keep the generation records (step 14) and the source takes for every shipped file.
- [ ] Do not publish raw exports or share links that carry account metadata.
- [ ] Strip tags (ID3, embedded artwork, comments) from every file before commit, e.g. `ffmpeg -i in.mp3 -map_metadata -1 -map 0:a -c copy out.mp3`.
- [ ] No vocals at all; nothing that imitates a real singer, artist, song, brand, army or police anthem.
- [ ] Listen to each pick once on a phone speaker and once on headphones.

## 5. Integration notes (later task, not implemented)

- Audio is presentation only: it reads simulation state, never writes it; no `Math.random` or `Date.now` in the simulation for audio.
- Web Audio: one `AudioContext`, buffers decoded once, loops via `AudioBufferSourceNode` with explicit `loopStart`/`loopEnd` (skips MP3 encoder padding).
- Layers: `chase-low` starts at 0; `chase-mid` (runner) or `chaser` fades in by opponent distance; `chase-high` when close or after a bribe. Hysteresis of 2 bars so layers do not flicker.
- Route changes: switch on the next bar line (1.875 s grid), 1-bar equal-power crossfade. Courtyard, park and underpass beds replace `chase-mid`; street and pavement return to plain layers.
- Underpass also low-passes the bed (about 1.2 kHz) and adds the echo bus; release over 1 bar on exit.
- Crossing and turn accents play once on the next beat, at most one accent per 4 bars.
- Ducking: bribe and caught stingers duck music by 9 dB (80 ms attack, 600 ms release). Slow-motion orbit low-passes music to 800 Hz for its 1.6 s.
- Caught: stop run music with a 150 ms fade, play `sting-caught`, then the result track. Result: 1 s fade, `result-win` or `result-lose`, then `idle`.
- Cash pickups: short procedural Web Audio blip (no file), pitch steps up with a streak, capped at 8 per second.
- Mobile: create or resume the context on the first touch only; nothing before. Mute toggle in the menu and pause screen, stored in localStorage, separate music and effects volumes later.
- Suspend the context when the page is hidden (Telegram and in-app browsers), resume on return with a 300 ms fade.
- Memory: decoded PCM is about 345 KB per second stereo at 44.1 kHz. Lite decodes mono into a 22.05 kHz context (about 86 KB/s): cap 16 MB. Max cap 48 MB; route beds decoded on first use, freed after 2 minutes unused.
- Long runs: in 30 minutes a 30 s loop repeats 60 times. Every 3 to 5 minutes drop to `chase-low` or `idle` for 8 bars; on Max alternate two takes per layer if the owner generates them.
- Budgets: add an audio size row per tier to `npm run budget` (limits 2 MB and 6 MB need the owner's word).
