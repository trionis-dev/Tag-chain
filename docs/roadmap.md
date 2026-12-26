# Roadmap

What is being worked on, what may follow, and what has shipped. Items are not promises, and there are no dates.

**Current state.** Normal runs use the route set `city-26`, and the daily run uses the same rules as `city-27`. The game has locations chosen in the menu, challenge links, Classic and Comic looks and quality levels. Recordings live in the player's browser; there is no server.

**Performance targets.** Max aims for 60 fps on a Pixel 6 Pro class phone. A Redmi 7 class phone stays supported on Lite and Medium. New visual work is built for Max and reaches Lite only when it costs nothing there.

## Now

Checks on real phones. Balance has been tuned with bots, and phone measurements so far come from runs of under a minute.

| Item | Where |
|---|---|
| 30-minute session: heat, throttling, quality drops | [phone measurements](visual/perf/README.md) |
| Whether new players choose a way at a fork on purpose, now that the sign, the boards and the lanes show it | [forks](fork/README.md) |
| One-handed swipes, and swipes that start on the pause or the sound button | [pause](pause/README.md) |
| Sound after a real call and after a locked screen | [sound](sound/README.md) |
| Feel of the quicker clock, slipstream, sprint and lunge | [quicker chase](quicker-chase/README.md), [sprint](sprint/README.md) |
| Whether the hints are enough for a first-time player | [first run](first-run/README.md) |

Reports from any phone help; see the [playtest guide](playtest.md).

## Next

| Item | Where |
|---|---|
| Starter tasks: string parity test, more edge-case tests, a new cap, a guide to the tools | [good first issues](https://github.com/trionis-dev/Tag-chain/labels/good%20first%20issue) |
| Decide whether Medium stays a separate level, after the 30-minute session | this page |

The start-up bundle limit is 240 KB, so anything new in it still means watching what loads with the first frame.

## Later

| Item | Where |
|---|---|
| Denser crowd and more light effects on Max, if the measurements leave room | [rendering decision](visual/decision.md) |
| A bent transfer tunnel in the metro | [metro](metro/decision.md) |
| A server for recordings, so that other people's runs arrive without a link | [remote store](../game/README.md#swap-in-a-remote-store) |
| More cities and cosmetics | [extension guides](../game/README.md#add-a-cosmetic) |

## Shipped

Newest first. All of it is on the public site.

| What | Where |
|---|---|
| Full runtime budget on set `city-26` in both cities: memory and scene within every limit | [runtime budget](visual/perf/budget.md) |
| The panel in the corner when the phone is on its side | [first run](first-run/README.md) |
| A fork that shows which lane leads where | [forks](fork/README.md) |
| Sound that comes back after a call and stays off in a pause | [sound](sound/README.md) |
| A language that is remembered | `game/src/lang.ts` |
| Goals that add up over many runs | [goals](goals/README.md) |
| A best of the day and the number of the try in the daily run | [best of the day](daily-best/README.md) |
| Pausing, starting over and leaving a run | [pause](pause/README.md) |
| Hits that match the picture: cars with their real size, a lane change that takes its time: sets `city-26` and `city-27` | [collisions](collisions/README.md) |
| Coffee that fuels a sprint and a whistle that points the runner out: sets `city-24` and `city-25` | [coffee and whistle](coffee-whistle/README.md) |
| Cash that flies to the wallet, a lit edge on a close call, a visible shield, pigeons and startled passers-by | [run feedback](run-feedback/README.md) |
| Sections of each city's own: a cable-stayed bridge in Kyiv, narrow cobbled streets in Lviv | [city sections](city-sections/README.md) |
| Dawn over the city for a runner free after 30 minutes, clothes for 2 to 20 minutes on the way | [dawn](dawn/README.md) |
| A clock that quickens, a slipstream for the chaser, slaloms and scooter pairs: sets `city-18` and `city-19` | [quicker chase](quicker-chase/README.md) |
| Neighbouring sections that fit together, tram tracks that lead somewhere: sets `city-22` and `city-23` | [route transitions](route-transitions/README.md) |
| Forks in the road, a shortcut with officers or a long way with cash: sets `city-20` and `city-21` | [forks](fork/README.md) |
| Goals that open clothes, a wardrobe, a shorter menu and HUD | [goals](goals/README.md) |
| "Catch me": a friend chases a caught runner's recording from its link | [catch me](catch-me/README.md) |
| A new street for every run, an equal $1,000 for everyone in the daily run, one next goal after a run | [fresh streets](fresh-streets/README.md) |
| Brighter cash, dust underfoot, livelier falls and tags | [run effects](visual/run-effects/README.md) |
| Evening light, softer shadows, an hour and weather that change from run to run | [evening](visual/evening/README.md) |
| Built ground floors, trees and street furniture; car bodies, taxis and trams; modelled people in the way | [streets](visual/streets/README.md), [traffic](visual/traffic/README.md), [people](visual/people/README.md) |
| Lviv, the second city | [Lviv](lviv/README.md) |
| Full speed on stairs and escalators: sets `city-16` and `city-17` | [steady stairs](steady-stairs/README.md) |
| Cash by the courtyards' parked cars, the daily run on the rules of normal runs: sets `city-14` and `city-15` | [first seconds](first-seconds/README.md) |
| Countdown on return, see-through people, smoother falls on Lite, small-screen menu | [quick wins](quick-wins/README.md) |
| Cash trail, scooters and road works: set `city-13` | [street extras](street-extras/README.md) |
| Sprint, lunge, close-call bonuses and pickups in normal runs: set `city-12` | [sprint](sprint/README.md) |
| Shorter loading, no shader compiles in a run, first-run hints, recovery from lost graphics. On a Pixel 6 Pro the worst measured frame went from 424.9 to 33.4 ms | [phone results](visual/perf/results.md), [smoothness](visual/smoothness/README.md), [stability](stability/README.md) |
| Comic look | [comic](visual/comic/README.md) |
| Challenge duels and the share card | [duel](duel/README.md) |
| Chase camera | [chase feel](chase-feel/README.md) |
| Metro, time of day and weather, a difficulty curve over 30 minutes | [metro](metro/decision.md), [daytime](visual/daytime/decision.md), [curve](phase2/decision.md) |
| Loading screen, offline cache, home screen install | [loading](visual/loading/decision.md), [offline](visual/offline/decision.md), [install](install/README.md) |

## Key design decisions

| Question | Decision | Why |
|---|---|---|
| Released route sets | Frozen. New content comes in new sets | Older recordings and challenge links replay as they were played |
| Rules of the daily run | The same data as normal runs, under a set name of its own | One set of rules to learn, and daily recordings are not matched as opponents of normal runs |
| Camera | Follows from behind for the whole run | The cost of an orbit goes to the look of the run itself |
| Bribe price | Doubles after every payment, for the whole run | The player has already learnt the rule, and it lets every run end |
| An error-free runner | The chaser's edge grows slowly until the runner's next hit or bribe | Skilled runs stay under pressure |
| Balance | Bots are the automatic check, people on phones are the acceptance | A bot of one skill varies less than a person |
| Default quality | Max for new players, stepping down when frames drop | New players see the full look, and weak devices still get a lighter one |
| Back gesture during a run | Ignored | A stray edge swipe must not end a run |
| Close calls | Only a late dodge counts | Counting every pass would show the label about 17 times a minute |
| Encounters with street fighters | Dropped | They draw attention away from the chase |
| Home-screen icons | PNG, an exception to the WebP and AVIF rule | iOS reads the icon only as PNG |
