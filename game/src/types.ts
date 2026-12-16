/** A recording always keeps its author's role. */
export type Role = 'runner' | 'chaser'
/** Zero-based tick actions, in arrival order. */
export type Action = 'L' | 'R' | 'J' | 'S'
/** Equipment and behaviour choices. */
export type Slot = 'cap' | 'outfit' | 'shoes' | 'reaction' | 'dance'
/** Portable input-only format. Result names the winning role. */
export interface RunRecording {
  v: 2 | 3 | 4
  setId?: string
  /** Course generator revision the run was played on. Absent means revision 1 (gameplay v2 before varied cash). */
  course?: number
  startWallet: number
  seed: number
  role: Role
  cityId: string
  mapThemeId: string
  cosmetics: Record<Slot, string>
  durationTicks: number
  inputs: [number, Action][]
  result: Role
  meta: { rating: number; depth: number }
}
/** Simulation notifications. */
export interface Events {
  nearMiss: Role
  bribe: number
  help: boolean
  /** Rules 6: a grandmother (true) or a woman (false) stopped the chaser. Sent by the run loop, not the simulation. */
  stopped: boolean
  distanceChanged: {
    gap: number
    previous: number
    metres: number
    wallet: number
    price: number
    taken: number
    hit: boolean
    tick: number
  }
  caught: undefined
  /** Brawler duel of the runner: start, every tick while it runs, and its end (see duel.ts). */
  duel: { phase: 'start' | 'tick' | 'win' | 'lose'; state: import('./duel').Duel; cost: number }
  runEnded: Role
}
/** Per-run synchronous dispatcher. Release with the run. */
export class Bus {
  private listeners: { [K in keyof Events]: Set<(event: Events[K]) => void> } = {
    nearMiss: new Set(),
    bribe: new Set(),
    help: new Set(),
    stopped: new Set(),
    distanceChanged: new Set(),
    caught: new Set(),
    duel: new Set(),
    runEnded: new Set(),
  }
  /** Subscribe. Returns a function that unsubscribes. */
  on<K extends keyof Events>(name: K, callback: (event: Events[K]) => void) {
    const set = this.listeners[name]
    set.add(callback)
    return () => set.delete(callback)
  }
  /** Call every subscriber of the event in order. */
  emit<K extends keyof Events>(name: K, event: Events[K]) {
    this.listeners[name]?.forEach((fn) => fn(event))
  }
}
