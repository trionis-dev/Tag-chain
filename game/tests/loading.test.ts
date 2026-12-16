// Loading screen: real steps drive the progress bar, failures and timeouts never hang it, and the default tier.
import { afterEach, expect, it, vi } from 'vitest'
import { runSteps, type Step } from '../src/loading'
import { Quality, defaultTier, pixelCap } from '../src/tier'

afterEach(() => {
  vi.restoreAllMocks()
})
const quietWarn = () => vi.spyOn(console, 'warn').mockImplementation(() => {})
/** A step that resolves when `open` is called, reporting `parts` sub-fractions on the way. */
function gate(id: string, weight: number, extra: Partial<Step> = {}) {
  let open = () => {}
  const step: Step = {
    id,
    weight,
    ...extra,
    run: (report) =>
      new Promise<void>((done) => {
        report(0.5)
        open = done
      }),
  }
  return { step, open: () => open() }
}

it('reports weighted progress from the steps themselves, never going back, ending at 1', async () => {
  const seen: [number, string][] = []
  const a = gate('street', 2),
    b = gate('heroes', 1),
    c = gate('shaders', 1)
  const done = runSteps([a.step, b.step, c.step], (f, id) => seen.push([f, id]))
  await Promise.resolve()
  await Promise.resolve()
  // Half of the first step (weight 2 of 4).
  expect(seen.at(-1)).toEqual([0.25, 'street'])
  a.open()
  await vi.waitFor(() => expect(seen.at(-1)).toEqual([0.625, 'heroes']))
  b.open()
  await vi.waitFor(() => expect(seen.at(-1)).toEqual([0.875, 'shaders']))
  c.open()
  const out = await done
  expect(out).toMatchObject({ ok: true, timedOut: false, skipped: [] })
  expect(Object.keys(out.ms)).toEqual(['street', 'heroes', 'shaders'])
  expect(seen.at(-1)![0]).toBe(1)
  for (let i = 1; i < seen.length; i++) expect(seen[i][0]).toBeGreaterThanOrEqual(seen[i - 1][0])
})

it('skips a failed optional step (music) and stops at a failed required one', async () => {
  quietWarn()
  const ran: string[] = []
  const step = (id: string, fail: boolean, optional = false): Step => ({
    id,
    weight: 1,
    optional,
    run: () => {
      ran.push(id)
      if (fail) throw Error(id)
    },
  })
  const soft = await runSteps([step('music', true, true), step('shaders', false)], () => {})
  expect(soft).toMatchObject({ ok: true, skipped: ['music'] })
  expect(ran).toEqual(['music', 'shaders'])
  ran.length = 0
  const hard = await runSteps([step('street', true), step('shaders', false)], () => {})
  expect(hard).toMatchObject({ ok: false, failed: 'street', timedOut: false })
  expect(ran).toEqual(['street'])
})

it('never hangs: a slow optional step is skipped at its timeout, the deadline ends the list', async () => {
  quietWarn()
  const never = (id: string, extra: Partial<Step> = {}): Step => ({ id, weight: 1, ...extra, run: () => new Promise(() => {}) })
  const started: string[] = []
  const track = (s: Step): Step => ({ ...s, run: (r) => (started.push(s.id), s.run(r)) })
  const music = await runSteps([track(never('music', { optional: true, timeout: 20 })), track({ id: 'shaders', weight: 1, run: () => {} })], () => {})
  expect(music).toMatchObject({ ok: true, skipped: ['music'] })
  expect(started).toEqual(['music', 'shaders'])
  started.length = 0
  const late = await runSteps([track(never('heroes')), track({ id: 'shaders', weight: 1, run: () => {} })], () => {}, 30)
  expect(late).toMatchObject({ ok: false, timedOut: true })
  expect(started).toEqual(['heroes'])
  // A deadline already spent starts nothing.
  const spent = await runSteps([track({ id: 'shaders', weight: 1, run: () => {} })], () => {}, 0)
  expect(spent.timedOut).toBe(true)
  expect(started).toEqual(['heroes'])
})

it('a step left behind by a timeout cannot redraw the loading screen later', async () => {
  quietWarn()
  const seen: number[] = []
  let report = (_: number) => {}
  const slow = (id: string, extra: Partial<Step> = {}): Step => ({ id, weight: 1, ...extra, run: (r) => new Promise(() => (report = r)) })
  // Its own timeout: the list goes on and ends; the skipped step reports afterwards.
  await runSteps([slow('music', { optional: true, timeout: 20 }), { id: 'shaders', weight: 1, run: () => {} }], (f) => seen.push(f))
  const after = seen.length
  report(0.9)
  expect(seen.length).toBe(after)
  // The overall deadline: the same.
  const out = await runSteps([slow('heroes')], (f) => seen.push(f), 30)
  expect(out.timedOut).toBe(true)
  const count = seen.length
  report(0.5)
  report(1)
  expect(seen.length).toBe(count)
})

it('defaults new players to max where the existing checks accept the device, else lite', () => {
  expect(defaultTier(16, { memory: 8, cores: 8 })).toBe('max')
  expect(defaultTier(16, { memory: 4, cores: 8, coarse: true })).toBe('max')
  // Unknown hints (no deviceMemory, e.g. Safari) are not counted as weak.
  expect(defaultTier(16, {})).toBe('max')
  expect(defaultTier(16, { webgl: false, memory: 8, cores: 8 })).toBe('lite')
  expect(defaultTier(16, { gpu: 'software', memory: 8, cores: 8 })).toBe('lite')
  expect(defaultTier(16, { memory: 2, cores: 8 })).toBe('lite')
  expect(defaultTier(16, { memory: 8, cores: 4 })).toBe('lite')
  expect(defaultTier(30, { memory: 8, cores: 8 })).toBe('lite')
  // Auto: max; data saver or a slow link: lite; a stored choice is kept; drops latch max down to medium.
  expect(new Quality('auto', { memory: 8, cores: 8 }).selected).toBe('max')
  expect(new Quality('auto', { memory: 8, cores: 8, saveData: true }).selected).toBe('lite')
  expect(new Quality('auto', { memory: 8, cores: 8, effectiveType: '2g' }).selected).toBe('lite')
  expect(new Quality('medium', { memory: 8, cores: 8 }).selected).toBe('medium')
  expect(new Quality('lite', { memory: 8, cores: 8 }).selected).toBe('lite')
  const q = new Quality('auto', { memory: 8, cores: 8 })
  for (let i = 0; i < 240; i++) q.sample(24, 12)
  expect(q).toMatchObject({ selected: 'medium', locked: true, reason: 'drops' })
  q.choose('auto')
  expect(q.selected).toBe('lite')
  expect(new Quality('max', { memory: 2, cores: 8 }).reason).toBe('warning')
})

it('caps the pixel ratio at 1.5 on phones and 2 elsewhere', () => {
  expect(pixelCap(true)).toBe(1.5)
  expect(pixelCap(false)).toBe(2)
})
