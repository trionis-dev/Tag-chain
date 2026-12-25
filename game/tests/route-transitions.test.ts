// Sections that meet have to fit together (docs/route-transitions/README.md): 500 courses drawn as Kyiv and as Lviv.
import { expect, it } from 'vitest'
import { lviv, railed, streetOf, tracks, tracksOf } from '../src/cities/lviv'
import type { City } from '../src/city'
import { current, dailySet, length, Route, sets } from '../src/routes'
import { runScenery, shown } from '../src/scenery'
import { pavementRoad, sideReach } from '../src/visual/joints'

await runScenery()
const seeds = 500,
  // A run of 30 minutes at full speed is about 183 sections.
  sections = 185
const plain = ['street', 'pavement', 'turn'],
  green = ['park', 'fork'],
  under = ['underpass', 'arcade', 'concourse', 'underpass-turn'],
  inside = ['station', 'metro-tunnel']
/** What each section type may touch, written out apart from the rule in the code. */
const allowed: Record<string, string[]> = {
  bridge: [...plain, 'crossing'],
  lane: [...plain, 'lane', 'crossing'],
  courtyard: plain,
  park: [...plain, ...green, 'crossing'],
  fork: [...plain, ...green, 'crossing'],
  crossing: [...plain, ...green, 'bridge', 'lane'],
  ...Object.fromEntries(under.map((id) => [id, plain])),
  'metro-down': plain,
  'metro-up': plain,
}
const fits = (a: string, b: string) => {
  if (inside.includes(a) || inside.includes(b)) return ['metro-down > station', 'station > metro-tunnel', 'metro-tunnel > metro-tunnel', 'metro-tunnel > metro-up'].includes(a + ' > ' + b)
  return [[a, b], [b, a]].every(([x, y]) => plain.includes(x) || allowed[x].includes(y))
}
const cities: { name: string; town?: City }[] = [{ name: 'Kyiv' }, { name: 'Lviv', town: lviv }]

it.each(cities)('$name: no impossible pair of neighbours in 500 courses, normal and daily', ({ town }) => {
  const wrong = new Set<string>(),
    met = new Set<string>()
  for (const set of [current, dailySet])
    for (let seed = 0; seed < seeds; seed++) {
      const course = new Route(seed, set),
        v = shown(course, town)
      for (let i = 1; i < sections; i++)
        for (const r of [course, v]) {
          const [a, b] = [r.typeAt(i - 1).id, r.typeAt(i).id]
          met.add(b)
          if (!fits(a, b)) wrong.add(a + ' > ' + b)
        }
    }
  expect([...wrong]).toEqual([])
  // Every kind of place still comes up, the city's own one too.
  for (const id of [...Object.keys(allowed), ...plain, ...inside]) if (id !== (town ? 'bridge' : 'lane')) expect(met, id).toContain(id)
}, 120000)

it('city-22 is city-20 with the rule for neighbours and weights that keep yards and forks coming; city-23 is its daily run', () => {
  // New runs keep the rule.
  for (const id of [current, dailySet]) expect(sets.get(id).joins).toBe(true)
  const before = sets.get('city-20')
  expect(sets.get('city-22')).toEqual({ ...before, id: 'city-22', joins: true, weights: { ...before.weights, street: 4, courtyard: 4, fork: 4 } })
  expect({ ...sets.get('city-23'), id: 'city-22' }).toEqual(sets.get('city-22'))
  // Frozen once released: a change here means saved runs and duel links no longer replay.
  let h = 0x811c9dc5
  for (let seed = 1; seed <= 20; seed++) {
    const r = new Route(seed, 'city-22')
    for (let i = 0; i < sections; i++) for (const c of r.typeAt(i).id) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193)
  }
  expect((h >>> 0).toString(16)).toBe('ba7046aa')
  for (const s of sets.all()) expect(!!s.joins, s.id).toBe(['city-22', 'city-23', 'city-24', 'city-25', 'city-26', 'city-27'].includes(s.id))
})

it('older sets keep their course; the looks a city adds fit their neighbours there too', () => {
  const wrong = new Set<string>()
  for (const { id: set } of sets.all())
    for (const { town } of cities)
      for (let seed = 0; seed < 40; seed++) {
        const v = shown(new Route(seed, set), town)
        for (let i = 1; i < 120; i++) {
          const [a, b] = [v.typeAt(i - 1).id, v.typeAt(i).id]
          if ([a, b].some((id) => id === 'bridge' || id === 'lane') && !fits(a, b)) wrong.add(`${set}: ${a} > ${b}`)
        }
      }
  expect([...wrong]).toEqual([])
}, 120000)

it('Lviv: the tracks of a tram street are whole, and every end lies on a stop, in a side street or on another track', () => {
  let streets = 0
  const loose = new Set<string>()
  for (let seed = 0; seed < seeds; seed++) {
    const v = lviv.view(new Route(seed, current))
    const plan = Array.from({ length: 65 }, (_, i) => tracksOf(v, i))
    for (let i = 1; i < 63; i++) {
      // On the road, tracks never stop for a section and come back within one street.
      if (railed(v, i)) {
        streets++
        for (let k = i + 1; streetOf(k) === streetOf(i); k++)
          if (railed(v, k)) for (let m = i; m < k; m++) expect(railed(v, m) || v.typeAt(m).id === 'pavement').toBe(true)
      } else if (v.typeAt(i).id !== 'pavement') expect(plan[i].lines).toEqual([])
      const points = [i - 1, i, i + 1].flatMap((k) => plan[k].lines.flatMap((l, n) => [l[0], l[l.length - 1]].map(([x, d]) => ({ x, d: d + (k - i) * length, of: `${k} ${n}` }))))
      plan[i].lines.forEach((l, n) => {
        for (const [x, d] of [l[0], l[l.length - 1]]) {
          const joined = points.some((p) => p.of !== `${i} ${n}` && Math.hypot(p.x - x, p.d - d) < 1e-6)
          if (!joined && x > -sideReach && !plan[i].stops.includes(d)) loose.add(`${v.typeAt(i).id} x ${x} d ${d}`)
        }
      })
    }
  }
  expect([...loose]).toEqual([])
  expect(streets).toBeGreaterThan(seeds)
  expect(new Set([...tracks, ...pavementRoad]).size).toBe(4)
}, 60000)
