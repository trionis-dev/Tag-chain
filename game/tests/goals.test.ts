// Goals that open clothes, and what the players wear (docs/goals/README.md).
import { describe, expect, it } from 'vitest'
import { cobalt } from '../src/cobalt'
import { content, defaults } from '../src/content'
import { goalStrings, sofar, task } from '../src/goal-strings'
import { collect, goals, goalsKey, meets, openGoal, progress, reached, totals, totalsKey, type Facts } from '../src/goals'
import { create, load, validate } from '../src/recordings'
import { dyeOf } from '../src/visual/hero'
import { wear, wearKey, worn } from '../src/wear'

const shelf = (data: Record<string, string> = {}) => ({ data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) })
const run = (over: Partial<Facts> = {}): Facts => ({ role: 'runner', winner: 'chaser', metres: 120, minutes: 0, bribes: 0, near: 0, streak: 0, beat: false, ...over })

describe('goals', () => {
  it('open one registered piece each, named in both languages', () => {
    expect(new Set(goals.map((g) => g.id)).size).toBe(goals.length)
    expect(new Set(goals.map((g) => g.prize)).size).toBe(goals.length)
    for (const g of goals) {
      expect(content.cosmetics.get(g.prize)).toMatchObject({ role: g.role, slot: g.slot, tint: expect.any(Number) })
      for (const lang of ['uk', 'en'] as const) {
        expect(goalStrings[lang].pieces[g.prize]).toBeTruthy()
        expect(task(lang, g)).not.toMatch(/[{}]|undefined/)
      }
    }
    // Every piece that is not a usual one has a goal.
    expect(content.cosmetics.all().filter((p) => p.role).map((p) => p.id).sort()).toEqual(goals.map((g) => g.prize).sort())
  })
  it('are reached by one run of their own role', () => {
    const met = (f: Facts) => goals.filter((g) => meets(g, f)).map((g) => g.id)
    expect(met(run())).toEqual([])
    expect(met(run({ metres: 499.9 }))).toEqual([])
    expect(met(run({ metres: 1500, bribes: 2, near: 8 }))).toEqual(['run-500', 'near-8', 'pay-2', 'run-1500'])
    expect(met(run({ role: 'chaser', metres: 9000, bribes: 3 }))).toEqual(['catch-1', 'take-3'])
    expect(met(run({ role: 'chaser', winner: 'runner' }))).toEqual([])
    expect(met(run({ beat: true, streak: 3 }))).toEqual(['daily-3', 'beat-1'])
  })
  it('are kept once, and what they open is put on', () => {
    const s = shelf()
    expect(collect(s, run({ metres: 640 }), reached(s)).map((g) => g.prize)).toEqual(['green'])
    expect(worn(s, 'runner')).toMatchObject({ outfit: 'green', cap: 'standard' })
    wear(s, 'runner', 'outfit')
    expect(collect(s, run({ metres: 700 }), reached(s))).toEqual([])
    expect(worn(s, 'runner').outfit).toBe(defaults.outfit)
    expect(openGoal('runner', reached(s))?.id).toBe('near-8')
    expect(openGoal('runner', new Set(goals.map((g) => g.id)))).toBeUndefined()
  })
  it('count records from before there were goals', () => {
    const s = shelf({ 'tag-chain.best.runner': '1720', 'tag-chain.daily.v1': JSON.stringify({ last: '2026-01-05', streak: 1, best: 4 }) })
    expect([...reached(s)].sort()).toEqual(['daily-3', 'run-1500', 'run-500'])
  })
  it('add up over many runs of their own role', () => {
    const s = shelf()
    const play = (over: Partial<Facts>) => collect(s, run(over), reached(s)).map((g) => g.id)
    const caught = { role: 'chaser', winner: 'chaser', metres: 300.9, bribes: 1 } as const
    expect(play(caught)).toEqual(['catch-1'])
    // A runner's catch by the chaser is not the player's catch, and a chaser who gives up caught nobody.
    play({ metres: 400, bribes: 1, near: 7 })
    play({ ...caught, winner: 'runner', bribes: 0 })
    expect(totals(s)).toEqual({ runner: { metres: 400, bribes: 1, near: 7, catch: 0 }, chaser: { metres: 600, bribes: 1, near: 0, catch: 1 } })
    for (let i = 0; i < 3; i++) expect(play(caught)).toEqual([])
    const five = goals.find((g) => g.id === 'catch-5')!
    expect(progress(five, totals(s))).toBe(4)
    expect(sofar('uk', five, 4)).toBe('4\u00a0з\u00a05')
    expect(play(caught)).toEqual(['catch-5'])
    expect(play(caught)).toEqual([])
    expect(progress(five, totals(s))).toBe(5)
  })
  it('say how far a long one is, never rounded up', () => {
    const far = goals.find((g) => g.id === 'run-25k')!
    expect(sofar('en', far, 24999)).toBe('24.9\u00a0of\u00a025\u00a0km')
    expect(sofar('uk', far, 1250)).toBe('1,2\u00a0з\u00a025\u00a0км')
    expect(sofar('en', goals[0], progress(goals[0], totals(undefined)))).toBe('')
  })
  it('name a long one early once it is nearly there', () => {
    const all = totals(undefined)
    all.runner.near = 79
    expect(openGoal('runner', new Set(), all)?.id).toBe('run-500')
    all.runner.near = 80
    expect(openGoal('runner', new Set(), all)?.id).toBe('near-100')
    expect(openGoal('runner', new Set(['near-100']), all)?.id).toBe('run-500')
  })
  it('survive broken storage', () => {
    for (const bad of ['{', '7', 'null', '{"a":1}', '[1,null]']) {
      const s = shelf({ [goalsKey]: bad, [wearKey]: bad, [totalsKey]: bad })
      expect(totals(s)).toEqual(totals(undefined))
      expect([...reached(s)]).toEqual([])
      expect(worn(s, 'chaser')).toEqual(defaults)
    }
    expect(reached(undefined).size).toBe(0)
    expect(worn(undefined, 'runner')).toEqual(defaults)
    expect(collect({ getItem: () => null, setItem: () => { throw Error('full') } }, run({ metres: 500 }), new Set())).toHaveLength(1)
  })
})
describe('clothes', () => {
  it('have the blue cap from a file of its own, and still every piece released before it', () => {
    expect(content.cosmetics.get('cobalt')).toBe(cobalt)
    expect(cobalt).toMatchObject({ id: 'cobalt', slot: 'cap', role: 'runner' })
    expect(defaults).toEqual({ cap: 'standard', outfit: 'street', shoes: 'trainers', reaction: 'steady', dance: 'stride' })
    // Saved recordings name these.
    for (const id of ['standard', 'sun', 'dark', 'orange', 'snow', 'mint']) expect(content.cosmetics.get(id).slot).toBe('cap')
    const caps = content.cosmetics.all().filter((p) => p.slot === 'cap' && p.tint !== undefined)
    expect(new Set(caps.map((p) => p.tint)).size).toBe(caps.length)
    // Fifteen close calls open it and put it on; the recording of the next run carries it.
    const s = shelf()
    expect(collect(s, run({ near: 14 }), reached(s)).map((g) => g.prize)).toEqual(['sun'])
    expect(collect(s, run({ near: 15 }), reached(s)).map((g) => g.prize)).toEqual(['cobalt'])
    const r = { ...create('runner'), cosmetics: worn(s, 'runner') }
    expect(dyeOf(load(validate(JSON.parse(JSON.stringify(r)))))).toEqual({ cap: cobalt.tint })
  })
  it('are worn only by their role, only in their slot, and only if they exist', () => {
    const s = shelf({ [wearKey]: JSON.stringify({ runner: { outfit: 'night', cap: 'green', shoes: 'gone' }, chaser: { outfit: 'winter' } }) })
    expect(worn(s, 'runner')).toEqual(defaults)
    expect(worn(s, 'chaser')).toEqual({ ...defaults, outfit: 'winter' })
  })
  it('travel with the recording and dye the hero; the usual ones leave the hero as painted', () => {
    const r = { ...create('runner'), cosmetics: { ...defaults, outfit: 'red', cap: 'sun' } }
    const design = load(validate(JSON.parse(JSON.stringify(r))))
    expect(dyeOf(design)).toEqual({ outfit: 0xc93434, cap: 0xf2c21a })
    expect(dyeOf(load(create('runner')))).toBeUndefined()
  })
})
