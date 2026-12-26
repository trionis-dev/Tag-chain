import { content } from './content'
import { create, load } from './recordings'
import type { Role } from './types'
import { worn } from './wear'

/** Street art follows the same theme id as the next recording. */
export function backdrop(theme: string) {
  const id = content.themes.get(theme).cityId
  return `bg-${id === 'tisza' ? 'kyiv' : id}.webp`
}

/** Resolve every registered slot again on each wardrobe change, for both roles. */
export function menuDesigns(storage: Pick<Storage, 'getItem'>) {
  const dressed = (role: Role) => load({ ...create(role), cosmetics: worn(storage, role) })
  return { runner: dressed('runner'), chaser: dressed('chaser') }
}
