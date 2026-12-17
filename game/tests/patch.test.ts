// Regression tests for the patch-v1 findings (docs/patch-v1-report.md).
import { expect, it } from 'vitest'
import {c,limit,step} from './classic'
import { content, home } from '../src/content'
import { create, load, LocalRecordingStore, reader, scriptedRecordings, validate } from '../src/recordings'
import { actor, advance, course, initial } from '../src/simulation'
import { steer } from '../src/bot'
import type { RunRecording } from '../src/types'

function local() {
  const data = new Map<string, string>()
  return new LocalRecordingStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
}
it('replays a recording identically whichever city theme its run uses (F-06)', () => {
  const kyiv = content.themes.get('kyiv-day')
  const art = { sky: 0x8fd3ff, road: 0x7a6a5a, leaves: 0x5aa33f }
  content.themes.register({ ...kyiv, id: 'f06-map', cityId: 'f06-city', palette: art, buildings: [0xe8c39e] })
  const runner = create('runner', undefined, 21)
  const items = course(runner.seed)
  const a = actor(c.lead)
  for (let tick = 0; tick < limit; tick++) {
    const actions = steer(a, 'runner', items, tick + 1)
    for (const action of actions) runner.inputs.push([tick, action])
    advance(a, 'runner', actions, items, () => {}, tick + 1)
  }
  const elsewhere: RunRecording = { ...runner, cityId: 'f06-city', mapThemeId: 'f06-map' }
  const end = (r: RunRecording) => {
    const read = reader(r),
      track = course(r.seed)
    let state = initial()
    while (!state.result) state = step(state, track, { runner: read(state.tick), chaser: [] }).state
    return state
  }
  expect(load(elsewhere).theme.palette).toEqual(art)
  expect(end(elsewhere)).toEqual(end(runner))
  expect(end(runner).runner.z).toBeCloseTo(a.z)
})

it('adds a home city from its definition and content.ts only (F-03b)', () => {
  const kyiv = content.themes.get('kyiv-day')
  expect(kyiv.name).toEqual({ uk: 'Київ', en: 'Kyiv' })
  content.themes.register({ ...kyiv, id: 'f03-map', cityId: 'f03-city', name: { uk: 'Львів', en: 'Lviv' } })
  const previous = home.theme
  home.theme = 'f03-map'
  try {
    const r = create('runner')
    expect([r.cityId, r.mapThemeId]).toEqual(['f03-city', 'f03-map'])
    expect(load(r).theme.name.en).toBe('Lviv')
  } finally {
    home.theme = previous
  }
  expect(Object.keys(c)).not.toContain('authorTheme')
})

it('exports scripted recordings and a validator for other stores (F-03c)', async () => {
  const bots = scriptedRecordings()
  expect(bots).toEqual(await local().list())
  expect(bots.map((r) => r.role).sort()).toEqual(['chaser', 'chaser', 'chaser', 'runner', 'runner'])
  const r = create('runner')
  expect(validate(JSON.parse(JSON.stringify(r)))).toEqual(r)
  for (const bad of [null, { v: 1 }, { ...r, inputs: [[0, 'X']] }, { ...r, role: 'tagger' }, { ...r, v: 5 }, { ...r, v: 3 }])
    expect(() => validate(bad)).toThrow()
})
it('skips unreadable stored records instead of blocking every run (F-09)', async () => {
  // S12: v4 is the current city's version, so an old-build unknown is v5 (migrate throws, the entry stays).
  const future = { ...create('runner', undefined, 7), v: 5 }
  const data = new Map([['tag-chain.v3', JSON.stringify([future])]])
  const store = new LocalRecordingStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
  expect((await store.pickOpponent('chaser', 1000)).meta.depth).toBe(0)
  await store.save(create('runner', undefined, 9))
  expect(JSON.parse(data.get('tag-chain.v3')!)).toHaveLength(2)
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(9)
  data.set('tag-chain.v3', '{bad')
  expect((await store.pickOpponent('runner', 1000)).meta.depth).toBe(0)
})

it('catches when a setback moves the runner past the chaser in the same lane (F-07)', () => {
  const box = content.obstacles.get('leather')
  const items = [{ z: 10.1, lane: 0, obstacle: box }]
  const state = { ...initial(), runner: actor(10), chaser: { ...actor(8.5), next: 1 } }
  const next = step(state, items, { runner: [], chaser: [] }).state
  expect(next.runner.z).toBeLessThan(next.chaser.z - c.catchDistance)
  expect(next.result).toBe('chaser')
  const apart = { ...state, chaser: { ...state.chaser, lane: 1 } }
  expect(step(apart, items, { runner: [], chaser: [] }).state.result).toBe(null)
})

it('lets a clean chaser catch a clean runner before the timer, but not one that is set back (F-08)', () => {
  const closing = c.speed.chaser - c.speed.runner
  expect((c.lead - c.catchDistance) / closing).toBeLessThan(c.seconds)
  let state = initial()
  while (!state.result) state = step(state, [], { runner: [], chaser: [] }).state
  expect(state.result).toBe('chaser')
  expect(state.tick).toBeGreaterThan(limit * 0.75)
  state = { ...initial(), chaser: actor(-c.penalty) }
  while (!state.result) state = step(state, [], { runner: [], chaser: [] }).state
  expect([state.result, state.tick]).toEqual(['runner', limit])
})

it('keeps UI text in the string tables and documents every export (F-10, F-11)', () => {
  const sources = import.meta.glob<string>('../src/*.ts', { query: '?raw', import: 'default', eager: true })
  expect(sources['../src/ui.ts']).toMatch(/^[\x00-\x7f]*$/)
  const missing: string[] = []
  for (const [file, text] of Object.entries(sources)) {
    const lines = text.split('\n')
    let inClass = false
    lines.forEach((line, i) => {
      if (/^export (class|interface)/.test(line)) inClass = /^export class/.test(line)
      else if (/^\S/.test(line)) inClass = false
      const member = inClass && /^ {2}(constructor|get \w+|async \w+|\w+)(<.*>)?\(/.test(line)
      if ((/^export /.test(line) || member) && !lines[i - 1]?.trim().endsWith('*/')) missing.push(`${file}:${i + 1}`)
    })
  }
  expect(missing).toEqual([])
})
