import { Route, sets, current } from './routes'
import { encode, unpack } from './wire'
import { courseRevision, pose } from './world'
import { steer, autopilot } from './bot'
import { config as c, capTicks } from './config'
import { content, defaults, home } from './content'
import { advance, actor, course, initial } from './simulation'
import type { Action, Role, RunRecording, Slot } from './types'
/** Add a version branch converting older fields before returning the current shape. */
export function migrate(recording: RunRecording): RunRecording {
  if (recording.v === 2 || recording.v === 3 || recording.v === 4) return recording
  throw Error(String(recording.v))
}
const roles: unknown[] = ['runner', 'chaser']
/** Check an untrusted value at a storage or network boundary and migrate it. Throws when it is not a recording. */
export function validate(data: unknown): RunRecording {
  if (typeof data !== 'object' || data === null) throw Error('recording')
  const r = migrate(unpack(data as RunRecording))
  if (r.v >= 3) sets.get(r.setId ?? '')
  // Inputs only replay on the course they were played on. Older revisions cannot be migrated, only skipped.
  if ((r.course ?? 1) !== courseRevision) throw Error('course ' + String(r.course ?? 1))
  const ok =
    Number.isSafeInteger(r.startWallet) &&
    r.startWallet >= 0 &&
    typeof r.seed === 'number' &&
    roles.includes(r.role) &&
    roles.includes(r.result) &&
    typeof r.cityId === 'string' &&
    typeof r.mapThemeId === 'string' &&
    typeof r.cosmetics === 'object' &&
    r.cosmetics !== null &&
    Number.isInteger(r.durationTicks) &&
    r.durationTicks >= 0 &&
    r.durationTicks <= capTicks &&
    Array.isArray(r.inputs) &&
    r.inputs.every(
      (input, i) =>
        Array.isArray(input) &&
        Number.isInteger(input[0]) &&
        input[0] >= (i ? r.inputs[i - 1][0] : 0) &&
        ['L', 'R', 'J', 'S'].includes(input[1]),
    ) &&
    typeof r.meta?.rating === 'number' &&
    typeof r.meta?.depth === 'number'
  if (!ok) throw Error('recording')
  // Version 4 holds duel answers among its inputs (L block, R strike, J or S dodge) and exists only on sets with
  // duels (rules 9); those sets take no other version.
  if (r.v >= 3 && (r.v === 4) !== ((sets.get(r.setId ?? '').rules ?? 1) >= 9)) throw Error('rules')
  return r
}
/** Resolve the author's city and equipment before starting the clock. */
export function load(recording: RunRecording) {
  const theme = content.themes.get(recording.mapThemeId)
  if (theme.cityId !== recording.cityId) throw Error(recording.cityId)
  const equipment = (Object.keys(defaults) as Slot[]).map((slot) => {
    const item = content.cosmetics.get(recording.cosmetics[slot])
    if (item.slot !== slot) throw Error(item.id)
    return item
  })
  return { theme, equipment, character: content.characters.get(recording.role) }
}
/** Start the next link on the same deterministic course. */
export function create(role: Role, opponent?: RunRecording, seed = 1): RunRecording {
  return {
    // Version 4 marks a set with duels (rules 9): its inputs include duel answers.
    v: sets.get(opponent?.setId ?? current).rules! >= 9 ? 4 : 3,
    setId: opponent?.setId ?? current,
    course: courseRevision,
    startWallet: 0,
    role,
    seed: opponent?.seed ?? seed,
    cityId: content.themes.get(home.theme).cityId,
    mapThemeId: home.theme,
    cosmetics: { ...defaults },
    durationTicks: 0,
    inputs: [],
    result: 'runner',
    meta: { rating: c.rating, depth: (opponent?.meta.depth ?? -1) + 1 },
  }
}
/** Consume inputs monotonically, including multiple actions on one tick. */
export function reader(recording: RunRecording) {
  let index = 0
  return (tick: number) => {
    const actions: Action[] = []
    while (recording.inputs[index]?.[0] === tick) actions.push(recording.inputs[index++][1])
    return actions
  }
}
/**
 * Rules 5 inputs of a recorded actor in a new run: its recorded inputs, then the autopilot from the tick its
 * recording ended. Call once per tick, in order.
 */
export function opponent(recording: RunRecording, route: Route) {
  const read = reader(recording)
  return (state: ReturnType<typeof initial>) =>
    state.tick < recording.durationTicks ? read(state.tick) : autopilot(state, recording.role, route)
}
/**
 * Rules 8: start wallet of the scripted runner recordings (data of the scripted recordings, docs/phase2/decision.md,
 * step 5), so that a chaser's first touch is a bribe and the chase goes on at the doubled price.
 */
export const scriptedWallet = 1000
function scripted(role: Role, seed: number, legacy = false) {
  const r = create(role, undefined, seed)
  r.durationTicks = legacy ? 2400 : role === 'chaser' ? capTicks : 3600 + seed * 12
  if (!legacy && role === 'runner') r.result = 'chaser'
  if (legacy) {
    r.v = 2
    delete r.setId
  }
  const items = legacy ? course(seed) : new Route(seed, current)
  const a = actor(role === 'runner' ? c.lead : 0)
  if (seed === 27) r.startWallet = c.bribe
  // Rules 8: the scripted runner is the autopilot runner from the first tick (his inputs are the autopilot's), so a
  // chaser on first launch meets the same runner before and after the recording ends, with a start wallet.
  const pilot = items instanceof Route && items.rules >= 8 && role === 'runner'
  if (pilot) r.startWallet = Math.max(r.startWallet, scriptedWallet)
  for (let tick = 0; tick < r.durationTicks; tick++) {
    if (items instanceof Route) {
      items.focus(a.z)
      // The skip below moves without the stairs slowdown; the autopilot's inputs must match the replay tick by tick.
      if (pilot) {
        const actions = autopilot({ ...initial(), runner: a, tick }, 'runner', items)
        for (const action of actions) r.inputs.push([tick, action])
        advance(a, role, actions, items, () => {}, tick + 1)
        continue
      }
      const row = items.ahead(a.z, a.lastZ)
      if (row && row.z - a.z > c.botLead + 1) {
        const speed = (role === 'runner' ? c.speed.runner : c.route.chaseSpeed) / c.hz
        const skip = Math.min(r.durationTicks - tick - 1, Math.floor((row.z - a.z - c.botLead) / speed) - 1)
        for (let i = 0; i < skip; i++) a.z += speed
        tick += skip
      }
    }
    const actions: Action[] =
      seed === 27
        ? tick === 0
          ? ['L']
          : tick === 15
            ? ['R']
            : []
        : (legacy || seed !== 3) && (seed + (legacy ? a.next : Math.floor(a.z / 20))) % c.botSkip === 0
          ? []
          : steer(a, role, items, tick + 1)
    const row = items instanceof Route ? items.ahead(a.z, a.lastZ) : items[a.next]
    if (seed === 56 && row?.strike && row.z - a.z < c.botLead && pose(row, tick + 1).open) {
      const target = pose(row, tick + 1).lane
      if (target !== a.lane) actions.push(target > a.lane ? 'R' : 'L')
    }
    for (const action of actions) r.inputs.push([tick, action])
    advance(a, role, actions, items, () => {}, tick + 1)
  }
  return r
}
/** The five scripted recordings that make the game playable with an empty store. Any store can fall back to them. */
export function scriptedRecordings(legacy = false) {
  // Deterministic, so made once per kind; callers get their own copies.
  let made = madeRecordings.get(legacy)
  if (!made) madeRecordings.set(legacy, (made = [3, 56, 5, 27, 8].map((seed, i) => scripted(i % 2 ? 'runner' : 'chaser', seed, legacy))))
  return structuredClone(made)
}
const madeRecordings = new Map<boolean, RunRecording[]>()
/** Asynchronous boundary shared by local and remote stores. */
export interface RecordingStore {
  save(recording: RunRecording): Promise<void>
  pickOpponent(role: Role, rating: number): Promise<RunRecording>
  list(): Promise<RunRecording[]>
}
/** Prefer unused recordings, then the nearest rating and newest link. */
export class LocalRecordingStore implements RecordingStore {
  private key = 'tag-chain.v3'
  private turns = { runner: 0, chaser: 0 }
  private bots = scriptedRecordings()
  /** Storage is injected so tests can use memory. */
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'>) {}
  private parse(key: string): unknown[] {
    try {
      const data: unknown = JSON.parse(this.storage.getItem(key) ?? '[]')
      return Array.isArray(data) ? data : []
    } catch {
      return []
    }
  }
  /** Readable records with their storage index. Unreadable ones are skipped but kept in storage. */
  private saved() {
    return this.parse(this.key).flatMap((data, index) => {
      try {
        const r = validate(data)
        return r.v >= 3 ? [{ r, index }] : []
      } catch {
        return []
      }
    })
  }
  /** Read old revision-two matches for standalone replay only, never for new matchmaking. */
  legacy() {
    return this.parse('tag-chain.v2').flatMap((raw) => {
      try {
        const r = validate(raw)
        return r.v === 2 ? [r] : []
      } catch {
        return []
      }
    })
  }
  /** Readable saved recordings, then the scripted ones. */
  async list() {
    return [...this.saved().map(({ r }) => r), ...this.bots]
  }
  /** Append a finished recording. */
  async save(recording: RunRecording) {
    this.storage.setItem(this.key, JSON.stringify([...this.parse(this.key), encode(recording)]))
  }
  /** Pick an opposite-role recording, falling back to the scripted ones. */
  async pickOpponent(role: Role, rating: number) {
    // Appending keeps indices stable across sessions, including equal recordings.
    const usedKey = this.key + '.used'
    const used = new Set(this.parse(usedKey))
    // Only chains on the current route set: an old chain would replay an old route (older place rules, no van).
    const players = this.saved().filter(({ r }) => r.role !== role && r.setId === current)
    const best = players.sort(
      (a, b) =>
        Number(used.has(a.index)) - Number(used.has(b.index)) ||
        Math.abs(a.r.meta.rating - rating) - Math.abs(b.r.meta.rating - rating) ||
        b.index - a.index,
    )[0]
    if (best) {
      used.add(best.index)
      this.storage.setItem(usedKey, JSON.stringify([...used]))
      return best.r
    }
    const choices = this.bots.filter((r) => r.role !== role)
    return choices[this.turns[role]++ % choices.length]
  }
}
