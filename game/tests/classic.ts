// Run the released v2 scenarios with their original timing and scripted inputs.
import { classic } from '../src/world'
import { step as transition } from '../src/simulation'
import { scriptedRecordings as scripts } from '../src/recordings'
import type { Action, Role } from '../src/types'
export const limit = classic.hz * classic.seconds
export const c = classic
export const scriptedRecordings = () => scripts(true)
export function step(
  s: Parameters<typeof transition>[0],
  items: Parameters<typeof transition>[1],
  actions: Record<Role, Action[]>,
) {
  return transition(s, items, actions, 'runner', limit)
}
