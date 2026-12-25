import { length, type Route, type Section, type SegmentType } from '../routes'

/** The same route with sections drawn as other types: the run, its rows and its recordings never see it. */
export function restyle(route: Route, typeOf: (route: Route, i: number) => SegmentType): Route {
  const slots = route.slots.map((real) => ({
    get index() {
      return real.index
    },
    get type() {
      return real.index < 0 ? real.type : typeOf(route, real.index)
    },
    get turn() {
      return real.turn
    },
    get items() {
      return real.items
    },
    get van() {
      return real.van
    },
  })) as Section[]
  return Object.create(route, {
    slots: { value: slots },
    typeAt: { value: (i: number) => typeOf(route, i) },
    at: { value: (i: number) => slots[(i + 3) % 3] },
    focus: { value: (z: number) => route.focus(z) },
  }) as Route
}
/** Metres into the route before which a city keeps its ordinary streets: the start is learned on a plain road. */
export const plainStart = 3 * length
