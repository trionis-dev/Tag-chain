# Documentation

Start with the [game rules](concept.md) ([українською](concept.uk.md)) and the [roadmap](roadmap.md) ([українською](roadmap.uk.md)). To build or extend the game, see [`game/README.md`](../game/README.md).

The notes below record why something was built and what was measured at the time. Numbers belong to the route set and build they name. The current behaviour is described in the game rules and in the code.

## Gameplay

| Topic | Notes |
|---|---|
| Action rules: sprint, lunge, pickups | [design](design/action-rules.md) |
| Current sets: what hits, and where a lane change is | [collisions](collisions/README.md) |
| Which sections may meet | [route transitions](route-transitions/README.md) |
| Forks in the road | [forks](fork/README.md) |
| Pace, slipstream, slaloms | [quicker chase](quicker-chase/README.md) |
| Sprint and lunge in normal runs | [sprint](sprint/README.md) |
| Cash trails, scooters, road works | [street extras](street-extras/README.md) |
| Start of a run, courtyard cash | [first seconds](first-seconds/README.md) |
| Speed on stairs and escalators | [steady stairs](steady-stairs/README.md) |
| New streets, daily run | [fresh streets](fresh-streets/README.md) |
| Best of the day in the daily run | [daily best](daily-best/README.md) |
| Difficulty over 30 minutes | [decision](phase2/decision.md) |
| Cross traffic, people in the chaser's way | [decision](rules6/decision.md) |
| Metro | [decision](metro/decision.md) |
| Earlier versions | [v2](v2/report.md), [v3](v3/report.md), [v5](v5/report.md) |

## Challenges, goals and interface

| Topic | Notes |
|---|---|
| Challenge links and duels | [duel](duel/README.md) |
| Chasing a friend's recording | [catch me](catch-me/README.md) |
| Goals and wardrobe | [goals](goals/README.md) |
| Swipes that steer | [swipes](swipes/README.md) |
| Dawn after 30 minutes, steps on the way | [dawn](dawn/README.md) |
| Hints, HUD and result screen | [first run](first-run/README.md), [feedback](feedback/README.md) |
| Sound after a pause, a call, a locked screen | [sound](sound/README.md) |
| Countdown, small screens | [quick wins](quick-wins/README.md) |
| Pausing, starting over, leaving a run | [pause](pause/README.md) |

## Visuals

| Topic | Notes |
|---|---|
| Rendering approach | [decision](visual/decision.md), [character look](v3/decision.md) |
| Lviv | [streets and landmarks](lviv/README.md) |
| A bridge in Kyiv, narrow streets in Lviv | [city sections](city-sections/README.md) |
| Comic look | [comic](visual/comic/README.md) |
| Time of day, weather, evening light | [daytime](visual/daytime/decision.md), [evening](visual/evening/README.md) |
| Houses, trees, street furniture | [streets](visual/streets/README.md) |
| Cars and trams | [traffic](visual/traffic/README.md) |
| People | [people](visual/people/README.md), [officers at a distance](far-people/README.md), [passers-by](visual/passers-by/README.md) |
| Cash, dust, falls | [run effects](visual/run-effects/README.md) |
| Coffee for the runner, a whistle for the chaser | [coffee and whistle](coffee-whistle/README.md) |
| Flying cash, close calls, the shield, pigeons | [run feedback](run-feedback/README.md) |
| Camera | [chase feel](chase-feel/README.md) |

## Performance and reliability

| Topic | Notes |
|---|---|
| Measuring on a phone | [guide](visual/perf/README.md), [results](visual/perf/results.md) |
| Load time and frame hitches | [smoothness](visual/smoothness/README.md), [loading](visual/loading/decision.md) |
| Graphics recovery | [stability](stability/README.md) |
| Generated runs and WebGL checks | [generated checks](generated-checks/README.md) |

## Audio

| Topic | Notes |
|---|---|
| Sound effects | [sfx](visual/sfx/README.md) |
| Music sources and licences | [music](../game/assets-src/music/README.md) |

## Release and contribution

| Topic | Notes |
|---|---|
| Offline cache | [decision](visual/offline/decision.md) |
| Home screen install | [install](install/README.md) |
| Reviewing a pull request | [review checklist](review-checklist.md) |
| Playtesting a build | [playtest guide](playtest.md) ([українською](playtest.uk.md)) |
| Contributing | [contribution guide](../CONTRIBUTING.md), [contributor agreement](../CLA.md) |
