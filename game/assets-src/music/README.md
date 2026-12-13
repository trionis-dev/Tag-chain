# assets-src/music

Source music for the in-game Web Audio player (Standard MIDI Files). Sources only: nothing here ships. When a piece is used, the build copies it into the shipped assets and lists it in `game/ASSETS.md`.

Licence bar: CC0 or an explicit public-domain dedication that covers the MIDI sequence itself (not only the old composition). Every file below is the unchanged original byte stream (SHA-256 listed). Files were fetched 2026-12-13 from GitHub (pinned commits); licence pages were read on the same day.

Sources:
- **A** = repository `m-malandro/CC0-midis`, commit `846665068b3d1d82cd88ddcb5b6e6ddc2a3c6ba4`. Licence page: https://github.com/m-malandro/CC0-midis/blob/846665068b3d1d82cd88ddcb5b6e6ddc2a3c6ba4/LICENSE (full CC0 1.0 legal code; first lines: "Creative Commons Legal Code / CC0 1.0 Universal"). Repository description: "CC0 midi files". Direct file URL: `https://raw.githubusercontent.com/m-malandro/CC0-midis/846665068b3d1d82cd88ddcb5b6e6ddc2a3c6ba4/midis/<name>.mid`.
- **B** = repository `tactilegalactic/public-domain-midi`, commit `09b39605e6654f3e71756ce19c1b505d63f90054`, which redistributes unchanged files with per-file provenance (`catalog.json`). The repository is only the download mirror; the licence evidence is the original edition page quoted per row. Direct file URL: `https://raw.githubusercontent.com/tactilegalactic/public-domain-midi/09b39605e6654f3e71756ce19c1b505d63f90054/midi/<source name>`.

## Accepted

| File | Title | Author (as published) | Licence | Licence page | Quoted licence text | Source (direct file) | Size (bytes) | Duration | Tracks (with notes) | Use |
|---|---|---|---|---|---|---|---|---|---|---|
| `frantic-boss-battle.mid` | frantic-boss-battle | m-malandro | CC0 1.0 | A LICENSE | "CC0 1.0 Universal" (repo LICENSE) | A `midis/frantic-boss-battle.mid` | 15691 | 73.9 s, 160 bpm | 6 (5), drums ch10 | chase |
| `mine-all-mine.mid` | mine-all-mine | m-malandro | CC0 1.0 | A LICENSE | as above | A `midis/mine-all-mine.mid` | 11729 | 55.8 s, 151 bpm | 6 (5), drums | chase |
| `movin-on.mid` | movin-on | m-malandro | CC0 1.0 | A LICENSE | as above | A `midis/movin-on.mid` | 18356 | 82.6 s, 140 bpm | 7 (6), drums | chase |
| `maybe.mid` | maybe | m-malandro | CC0 1.0 | A LICENSE | as above | A `midis/maybe.mid` | 19648 | 88.3 s, 155 bpm | 5 (4), drums | chase |
| `lighthearted-battle-theme.mid` | lighthearted-battle-theme | m-malandro | CC0 1.0 | A LICENSE | as above | A `midis/lighthearted-battle-theme.mid` | 33243 | 74.9 s, 205 bpm | 7 (6), drums | chase (fast, busy) |
| `do-you-remember.mid` | do-you-remember | m-malandro | CC0 1.0 | A LICENSE | as above | A `midis/do-you-remember.mid` | 6427 | 108.6 s, 105 bpm | 5 (4), no drums | menu |
| `game-over.mid` | game-over | m-malandro | CC0 1.0 | A LICENSE | as above | A `midis/game-over.mid` | 969 | 4.8 s | 8 (7), drums | result sting (caught) |
| `grieg-hall-of-the-mountain-king.mid` | In the Hall of the Mountain King, Op. 46 No. 4 (E. Grieg, piano) | Mutopia maintainer "Coyau" | Public Domain (contributor dedication) | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1888 and https://www.mutopiaproject.org/legal.html#publicdomain | Edition page: "Copyright: Public Domain". Policy: "The contributor of this music has dedicated their contribution into the public domain. You can do what you like with this music - print it out, sell it, change it, distribute it, record it, and perform it, etc." | B `midi/mutopia-1888.mid` (origin: mutopiaproject.org/ftp/GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.mid) | 15156 | 145.2 s, accelerating | 3 (2), piano, no drums | chase (build-up; loop a section) |
| `mozart-rondo-alla-turca.mid` | Sonata KV 331, Rondo alla Turca (W. A. Mozart) | Mutopia maintainers "Rune Zedeler and Chris Sawer" | Public Domain (contributor dedication) | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=108 and legal page above | Edition page: "Copyright: Public Domain"; policy text as above | B `midi/mutopia-108.mid` (origin: mutopiaproject.org/ftp/MozartWA/KV331/KV331_3_RondoAllaTurca/KV331_3_RondoAllaTurca.mid) | 13772 | 255 s (with repeats) | 3 (2), piano, no drums | chase (loop a section) |
| `ukr-oi-khodyt-son.mid` | Oi khodyt' son kolo vikon (Ukrainian lullaby, 4-voice setting) | "Rabanus Flavus (Peter Gerloff)" | CC0 1.0 | https://commons.wikimedia.org/wiki/File:Oi_khodyt%27_son_kolo_vikon.mid (revision 738128476) | "I, the copyright holder of this work, hereby publish it under the following license: This file is made available under the Creative Commons CC0 1.0 Universal Public Domain Dedication." Author field: "Melody: from Ukraine; setting & sound file: Rabanus Flavus (Peter Gerloff)" | B `midi/oi-khodyt.mid` (origin: upload.wikimedia.org/wikipedia/commons/b/b8/Oi_khodyt%27_son_kolo_vikon.mid) | 4164 | 90.2 s, 100 bpm | 5 (4), no drums | menu |
| `grieg-larvikspolka.mid` | Larvikspolka, EG 101 (E. Grieg) | IMSLP user "MSQE43058402" (MS Editions) | CC0 1.0 | https://imslp.org/wiki/Larvikspolka,_EG_101_(Grieg,_Edvard) (file #935159) | MIDI block: "Publisher Info.: MS Editions, 2023. ... Copyright: Creative Commons Zero 1.0" | B `midi/grieg-larvikspolka.mid` (origin: IMSLP file PMLP18511-Edvarg_Grieg_-_Larvikspolka_EG._101.mid; SHA-1 matches the published bca6b8c4...) | 4725 | 48.2 s | 2 (2), piano, no drums | result (escaped) |

Total: 11 files, 143 880 bytes. Format 1 for all. Ticks per beat: 960 (A), 384 (Mutopia, Commons), 480 (IMSLP).

SHA-256:
```
5bd77d5e7f759829aa3c27437019542d3d808da0866c2d9ec0ea08dc6201c15d  frantic-boss-battle.mid
00a264e8c613f4897ba30e0a0d2043e4243de63f9ac5f7a39e7f6535e31e5bf4  mine-all-mine.mid
55c84b39d637e93da1bdaaeb909735e7d2354ee98cc9669d0bcadd37ec7bd869  movin-on.mid
71af91ca1f72b659948b5f3846a944d2d99989746dee085cbf332e29b2d64cb0  maybe.mid
a551c68faa1b82d28443315ea4eb218f3d30490c7538574a49c378957167873b  lighthearted-battle-theme.mid
8f087f270f8a0946d15aa03d2a39b89cd37809019770edf405f5b663095050e5  do-you-remember.mid
0b6c823de2e996d9a660930c2a4f98885fccb12e6005b11c1310745fa1ce614b  game-over.mid
0c256a809b5af1faef81b6aad6106088a71d76b12435d5f0775d4ceee60c917e  grieg-hall-of-the-mountain-king.mid
c14299cbdd34c8b2081da84dc06519ef8a52a0d589ee53c758d28b8e3d727d1c  mozart-rondo-alla-turca.mid
b6ca682723aa03b4a5594bf19a9992ffc977ee362df78c964b045b0db230e081  ukr-oi-khodyt-son.mid
084587bbda58bba4c222cd1d05f7a684f73797238f5db9194f75b54798d9afbb  grieg-larvikspolka.mid
```

Embedded text: only track names, piece names, "GNU LilyPond" creator tags and a soundfont name ("SF2: Fluid R3 GM"). No personal data. Durations are computed from the tempo map (last event), not listened to.

Notes for the player:
- Source A pieces use GM programs (e.g. 0 piano, 30 distortion guitar, 34 picked bass, 81 saw lead) and channel 10 drums; they map well to square/saw/triangle/noise.
- Mutopia/IMSLP/Commons pieces are piano or small ensemble with no drums; the player must add its own beat or treat them as melody-only.
- Pieces longer than about 120 s should loop a section (loop points not chosen yet).

Open point: source A has a CC0 LICENSE and the description "CC0 midi files" but no text saying the pieces are the publisher's own compositions. They are not covers of anything recognisable by title; this was not checked by ear.

## Second choice (CC BY 4.0, needs a credit line; not downloaded)

Repository `tannerhelland/free-music`, commit `f6bfe16f49feab2181075ab86b13b24740592aa6`. Licence page: https://github.com/tannerhelland/free-music/blob/master/LICENSE.md. Quoted (README): "All of the music is provided under a Creative Commons Attribution 4.0 License. This allows you to use the music anywhere you like, as long as you provide proper attribution (something like \"music by Tanner Helland\" and a link to this page is fine)." Credit line: "Music by Tanner Helland (CC BY 4.0), github.com/tannerhelland/free-music".

| File (in `midi/`) | Size | Duration | Note tracks | Drums | Use |
|---|---|---|---|---|---|
| `Reign of Anarchy.mid` | 15042 | 61.0 s, 185 bpm | 8 | yes | chase |
| `Now or Never.mid` | 13764 | 83.3 s | 9 | yes | chase |
| `Thugs.mid` | 41301 | 166.9 s, 196 bpm | 8 | yes | chase |
| `Honky-Tonk Villain.mid` | 8004 | 60.0 s | 3 | no | result |

Do not use the covers in that repository (e.g. "Aerith's Theme", "Bloody Tears (Castlevania remix)", "Those Who Fight Further"): they are arrangements of copyrighted game music.

## Blocked by host (licence read, file not downloadable here)

| Item | Licence (as read) | Page | Host to allow |
|---|---|---|---|
| "Original MIDI Album" by roppychop (7 MIDIs, 11.6 KB zip) | Licence field: CC0 (links creativecommons.org/publicdomain/zero/1.0/) | https://opengameart.org/content/original-midi-album | opengameart.org |
| "High Quality 8-bit / Chiptune Musics" by HydroGene (18 tracks, MIDI zip 32 KB) | "these musics are under CC0, in short, meanings: You can use any of these tracks for commercial purpose; If you don't want to give credits, it's also possible!" | https://hydrogene.itch.io/high-quality-8-bit-musics | hydrogene.itch.io (and itch.io download CDN) |

## Rejected

| Item | Reason |
|---|---|
| Witches' Dance, Op. 4 No. 2 (Kullak), PianoXML/MuseScore 3545571 | Licence unverified: the live page shows no licence; only an archived declaration exists. |
| `aljanaki/Symbolic_Corpus_Of_Ukrainian_Folk_Music` (MusicXML) | No licence stated anywhere in the repository. |
| `junglelaz/3pm-midi-commons` | Machine-generated loops; not a found source. |
| Ukrainian anthem MIDI in source B | Anthem; not suitable as game music (setting includes Cantonese lyric translation). |
| "The Russian March", Tchaikovsky and other Russian composers in source B | Russian repertoire excluded by project rule. |
| `wdebeaum/xm-player` | CC0 code, but contains only test instruments, no music. |
