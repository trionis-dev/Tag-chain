# Concept

[English](concept.md) | [Українська](concept.uk.md)

The rules of the current game. Exact values live in `game/src/config.ts` and in the route set `city-26` (`game/src/routes.ts`); the daily run uses the same data as `city-27`.

## Roles

- **Runner** flees from a chaser, collects cash and pays bribes.
- **Chaser** catches the runner.

Both run on three lanes at nearly the same speed. The course comes from a seed, so the same seed gives the same street.

## The chain

The game is asynchronous. A finished run is saved as a **recording** of its inputs. Played in the other role, it becomes the **opponent** of a later run. When there is no suitable recording, a scripted opponent plays. After the last recorded input, the autopilot takes over.

Recordings stay in the player's browser. A challenge link carries one to another player.

## Outcome

- **Touch:** both in one lane with a gap under 1.15 m, or crossing in one lane within a tick. A runner who falls level with or behind the chaser is touched in any lane.
- **Bribe:** a touched runner with enough cash pays the chaser automatically. The first bribe is $1,000, and each payment doubles the next. The runner is then immune for 2 seconds, and the chaser drops back by 1.5 seconds of running.
- **Catch:** a touched runner who cannot pay loses.
- **Escape:** a runner still free after 30 minutes of game time wins. The night ends in the last three of them, and the run closes with a [dawn](dawn/README.md) over the city.
- **Wallet:** the balance carries over between normal runs. The bribe price resets. A daily run starts the runner with $1,000 and leaves the saved wallet alone, as do challenges.

## Moves

- **Hit:** running into something costs 3 m. What hits is what is drawn: a car takes its whole length and width, and a lane change takes nine ticks, during which the player is [between the lanes](collisions/README.md).
- **Sprint and lunge:** a ring starts 60 % full. When full, it gives the runner a sprint (3 m gained over 1.2 s) or the chaser a lunge. A lunge starts only in the runner's lane, within 2.7 m.
- **Close call:** a dodge at the last moment. A series of them raises the value of bundles.
- **Slipstream:** a chaser who stays in the runner's lane for a second, 4.4 to 30 m behind, runs faster until either changes lane or the chaser is hit.
- **Fork:** some parks part into two alleys, and the lane at the parting picks one. The shortcut is faster and has more officers; the long way, also the choice of the middle lane, has cash. Nobody can be tagged across the island between them.
- **Pace:** after 30 seconds the clock speeds up, to 1.15 times at minute 3 and 1.3 times at minute 10. Rules and recordings count ticks, so they are unaffected.

## On the street

| What | Runner | Chaser |
|---|---|---|
| Officers, who lean before changing lane | blocks | passes |
| Grandmothers and women who step in | passes | blocks |
| Cars, scooters, road works | blocks | blocks |
| Cash bundles, cash trails | collects | passes |
| Shield, magnet | collects | passes |
| Coffee, which fills the ring | collects | passes |
| Whistle, which fills the ring | passes | collects |

Runs get harder by stage. Crossings, underpasses and the metro come later in a run, and rows of officers grow denser.

## Characters

- **Runner:** a man in a hoodie and a pink cap.
- **Chaser:** a man in a stylised pixel-pattern uniform with no real insignia. The small blue-yellow patch on the sleeve is intentional and is the only exception.

Goals open other colours of clothes. Clothes change looks only.

## Camera

The camera follows the player from behind for the whole run. There is no orbit and no slow motion.

## Setting

Ukrainian locations. Kyiv is the default, and a location can have streets, surroundings and landmarks of its own. Some straight streets become a bridge in Kyiv and a narrow cobbled street in Lviv. The location changes the picture, never the course, so every recording replays in any of them.

What may come next is in the [roadmap](roadmap.md).
