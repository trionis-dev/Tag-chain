/**
 * The dawn: what a runner sees who is still free after 30 minutes (docs/dawn/README.md). The run is over by then, so this is
 * drawing alone: the last state is moved to a place worth ending at, the chaser gives up, and the city lies in the first light
 * (visual/daytime.ts `runLook`). A chunk of its own, fetched in the last minute of a run.
 */
import './dawn.css'
import type * as T from 'three'
import type { City } from './city'
import { reducedMotion } from './motion'
import { goalStrings } from './goal-strings'
import { length, type Route } from './routes'
import { shown } from './scenery'
import type { initial } from './simulation'
import type { Lang } from './strings'
import type { ChaseCam } from './visual/chasecam'

type State = ReturnType<typeof initial>
/** What main.ts draws from the end of the run to the result. */
export interface Finale {
  /** How long it plays before the result screen; a tap or a key ends it. */
  seconds: number
  /** The state to draw this many seconds after the end of the run. */
  at(time: number): State
}
/** Seconds of the look back at the chaser, and of the whole. */
export const scene = { back: 2.4, all: 7 } as const
/** Metres between the runner and the pylon or the landmark. */
const ahead = { bridge: 38, mark: 46 }
/** Lviv's best known landmarks (cities/lviv.ts street ids) come before the others. */
const favourites = ['svobody', 'rynok']
/** Sections searched: four rounds of Lviv's streets. */
const reach = 100

/**
 * Where the run ends for the eye: in Kyiv on a bridge before its pylon, in a city with landmarks on a straight street before
 * one of them. `side`: where it stands (0: straight ahead). Always a place under open sky without the officers' van.
 */
export function placeOf(course: Route, city: City | undefined, from: number) {
  const route = shown(course, city),
    first = Math.max(0, Math.floor(from / length)) + 1
  let other: { z: number; side: number } | undefined, plain: { z: number; side: number } | undefined
  for (let i = first; i < first + reach; i++) {
    const type = route.typeAt(i).id
    if (course.van(i)) continue
    if (type === 'bridge') return { z: (i + 0.5) * length - ahead.bridge, side: 0 }
    // Not the pavement: its stops and trees stand between the runner and the view.
    if (type !== 'street') continue
    plain ??= { z: i * length + 20, side: 0 }
    if (!city) continue
    for (let j = 0; j < length; j += 12)
      if (city.lot(route, i, -1, j)) {
        const at = { z: Math.max(i * length + 3, i * length + j - ahead.mark), side: -1 }
        if (favourites.includes(city.street(i).id)) return at
        other ??= at
        break
      }
  }
  return other ?? plain ?? { z: from, side: 0 }
}
/** Smooth step from 0 to 1. */
const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
/** Move the finished run to its last place and take over the camera and the screen; `end` is its last state. */
export function finale(lang: Lang, course: Route, end: State, city: City | undefined, cam: ChaseCam): Finale {
  const place = placeOf(course, city, end.runner.z),
    calm = reducedMotion(),
    s = goalStrings[lang]
  const still = { hit: 0, knock: 0, lean: 0, fork: undefined }
  const state: State = {
    ...end,
    runner: { ...end.runner, ...still, lane: 0, z: place.z },
    // Beaten: well behind and in the next lane, so that the look back shows them both.
    chaser: { ...end.chaser, ...still, lane: 1, z: place.z - 4.6 },
  }
  // Nobody stands in the way any more.
  course.focus(place.z)
  for (const slot of course.slots) slot.items.length = 0
  const words = document.createElement('div')
  words.className = 'dawn'
  words.innerHTML = `<i></i><div role="status"><b>${s.dawn}</b><span>${s.free}</span></div>`
  document.querySelector('main')!.prepend(words)
  const flash = words.firstElementChild!
  const cut = (ms: number) => flash.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' })
  cut(900)
  let clock = 0,
    second = false
  // From the front past the runner to the chaser who stops; then from behind, up and away over the city.
  cam.angle = calm ? 0 : 3.22
  cam.shot = (camera: T.Object3D) => {
    if (!second) return
    const k = calm ? 1 : ease((clock - scene.back) / (scene.all - scene.back))
    camera.rotateY(-place.side * (0.1 + 0.1 * k))
    camera.translateX(-place.side * 0.6)
    camera.translateZ(0.8 * k - 1.2)
    camera.position.y += 0.5 * k
    camera.rotateX(0.03 + 0.05 * k)
  }
  const out: Finale = {
    seconds: scene.all,
    at(time) {
      clock = time
      if (!second && (calm || time >= scene.back)) {
        second = true
        cam.angle = 0
        if (!calm) cut(500)
        words.classList.add('on')
      }
      return state
    },
  }
  // The first moment belongs to the last swipe of the run.
  const skip = () => {
    if (clock < 1) return
    out.seconds = 0
    removeEventListener('pointerdown', skip)
    removeEventListener('keydown', skip)
  }
  addEventListener('pointerdown', skip)
  addEventListener('keydown', skip)
  return out
}
