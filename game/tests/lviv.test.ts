// Lviv (docs/lviv/README.md): its streets change the picture alone; courses, recordings and Kyiv stay as they were.
import { expect, it } from 'vitest'
import * as T from 'three'
import { content, home, readCity, writeCity } from '../src/content'
import { lviv, spans, streetOf, streets, tracks } from '../src/cities/lviv'
import { newTram, oldTram, tramCar, tramOf, trams } from '../src/cities/trams'
import { newLook, oldLook } from '../src/cities/tram-look'
import { Route, length, sets } from '../src/routes'
import { ground, places } from '../src/places'
import { scenery } from '../src/scenery'
import { endWalls, pavementRoad, roadCar } from '../src/visual/joints'

const texture = () => new T.Texture()
const look = { asphalt: texture(), setts: texture(), facades: texture(), paving: texture(), normal: texture(), tiles: texture(), detail: async () => texture() } as never

it('is a second city beside Kyiv, which stays the default', () => {
  expect(home.theme).toBe('kyiv-day')
  expect(content.themes.all().map((t) => t.id)).toEqual(expect.arrayContaining(['kyiv-day', 'lviv-day']))
  expect(content.themes.get('kyiv-day').city).toBeUndefined()
})

it('remembers the chosen city, and ignores one that does not exist', () => {
  const kept = new Map<string, string>(),
    storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
  home.theme = 'lviv-day'
  writeCity(storage)
  home.theme = 'kyiv-day'
  readCity(storage)
  expect(home.theme).toBe('lviv-day')
  home.theme = 'kyiv-day'
  readCity({ getItem: () => 'atlantis' })
  expect(home.theme).toBe('kyiv-day')
  readCity({ getItem: () => { throw Error('blocked') } })
  expect(home.theme).toBe('kyiv-day')
})

it('goes round real streets, each named in both languages, a landmark inside its section', () => {
  const round = streets.reduce((n, s) => n + s.sections, 0)
  const seen = Array.from({ length: round }, (_, i) => streetOf(i).id)
  expect([...new Set(seen)]).toEqual(streets.map((s) => s.id))
  expect(streetOf(round).id).toBe(seen[0])
  for (const id of ['rynok', 'pekarska', 'doroshenka', 'kalyny', 'sykhivska']) expect(seen).toContain(id)
  for (const s of streets) {
    expect(s.name.uk && s.name.en).toBeTruthy()
    if (s.mark) expect(s.at! + spans[s.mark]).toBeLessThanOrEqual(length)
  }
})

it('shows no metro and leaves the route it is drawn over untouched', () => {
  let metro = 0
  for (const set of sets.all())
    for (let seed = 0; seed < 4; seed++) {
      const r = new Route(seed, set.id),
        plain = new Route(seed, set.id),
        v = lviv.view(r)
      for (let i = 0; i < 120; i++) {
        if (r.typeAt(i).metro) metro++
        expect(v.typeAt(i).metro).toBeFalsy()
        // Tiled halls under the street would pass for a metro: none of them either, nothing below street level.
        expect(['underpass', 'arcade', 'underpass-turn', 'concourse']).not.toContain(v.typeAt(i).id)
        expect(ground(v, (i + 0.5) * length)).toBeGreaterThan(-0.5)
        expect(v.typeAt(i).bend).toBe(r.typeAt(i).bend)
        if (v.typeAt(i).id !== 'lane' && !r.typeAt(i).metro && !r.typeAt(i).stairs) expect(v.typeAt(i)).toBe(r.typeAt(i))
        expect(r.typeAt(i)).toBe(plain.typeAt(i))
      }
      for (const z of [0, 900, 2300]) {
        v.focus(z)
        plain.focus(z)
        expect(r.slots.map((s) => [s.index, s.type.id, s.turn, s.items])).toEqual(plain.slots.map((s) => [s.index, s.type.id, s.turn, s.items]))
      }
    }
  expect(metro).toBeGreaterThan(0)
})

it('closes the ends of streets with their own building lines', () => {
  const r = lviv.view(new Route(4, 'city-14')),
    own = (i: number, e: number, line: number) => lviv.line(r, i, e, line)
  for (let i = 1; i < 60; i++)
    for (const w of endWalls(r, i, own)) expect(Math.abs(w.to)).not.toBe(Math.abs(w.from))
  // Without a city nothing moves.
  const k = new Route(4, 'city-14')
  for (let i = 0; i < 60; i++) expect(endWalls(k, i)).toEqual(endWalls(k, i, (_, __, line) => line))
})

it.each(['lite', 'medium', 'max'] as const)('%s: every street is built with finite geometry, nothing of a landmark in the lanes', (tier) => {
  const r = lviv.view(new Route(4, 'city-14')),
    scene = new T.Scene(),
    city = scenery(scene, r, tier, tier === 'lite' ? undefined : look, lviv)
  const v = new T.Vector3()
  for (let i = 0; i < 26; i++) {
    r.focus(i * length)
    city.rebuild(i * length)
    scene.traverse((node) => {
      const p = (node as T.Mesh).geometry?.getAttribute('position')
      if (p) for (let k = 0; k < p.count; k += 7) expect(Number.isFinite(v.fromBufferAttribute(p as T.BufferAttribute, k).lengthSq())).toBe(true)
    })
  }
  city.dispose()
})

it('runs both trams, new and old, part behind part on the rails and clear of the footway', () => {
  const at = { x: 0, d: 0, yaw: 0, travel: 0 }
  expect(newTram.parts).toHaveLength(5)
  expect(newTram.parts.reduce((a, b) => a + b)).toBeCloseTo(30.5, 1)
  expect(oldTram.parts).toHaveLength(2)
  const seen = new Set<string>()
  for (let i = 0; i < 4; i++) {
    expect(tramOf(i, 0)).not.toBe(tramOf(i, 1))
    for (let r = 0; r < pavementRoad.length; r++) {
      const kind = tramOf(i, r)
      seen.add(kind.id + r)
      for (let t = 0; t < 24; t += 0.5) {
        const joints = [0]
        for (const l of kind.parts) joints.push(joints[joints.length - 1] + l)
        const line = joints.map((b) => ({ ...roadCar(i, r, tramCar, t, at, b) }))
        if (line.every((o) => Math.abs(o.x - pavementRoad[r]) < 1e-6))
          kind.parts.forEach((l, k) => expect(Math.abs(line[k].d - line[k + 1].d)).toBeCloseTo(l, 3))
        // The last car of the lane is left out for the tram's length: the next one keeps its distance.
        expect(line[0].travel - line[line.length - 1].travel).toBeLessThanOrEqual(joints[joints.length - 1] + 1e-6)
      }
    }
  }
  expect(seen.size).toBe(4)
  expect(Math.max(...pavementRoad) + newTram.wide / 2).toBeLessThan(-places.get('pavement').walk[0] + 2)
  expect(tracks).toHaveLength(2)
})

it('draws the smooth trams of the photo tiers part by part as long as the plain ones, with few triangles and marks', () => {
  for (const [kind, look] of [[newTram, newLook], [oldTram, oldLook]] as const)
    kind.parts.forEach((l, k) => {
      const v = look(k, l),
        g = v.build()
      g.computeBoundingBox()
      const { min, max } = g.boundingBox!
      // Within the bumper and coupler at the ends, the bellows at the joints and the mirrors.
      expect(max.z - min.z).toBeGreaterThan(l - 0.05)
      expect(max.z - min.z).toBeLessThan(l + 0.5)
      expect(Math.max(max.x, -min.x)).toBeLessThan(kind.wide / 2 + 0.25)
      expect(max.y).toBeLessThan(5.7)
      expect(v.triangles).toBeLessThan(2600)
      expect(v.look!.marks.length).toBeLessThanOrEqual(31)
      expect(g.userData.marksPerTriangle).toBeLessThanOrEqual(8)
      expect([...g.getAttribute('position').array].every(Number.isFinite) && [...g.getAttribute('normal').array].every(Number.isFinite)).toBe(true)
    })
  const t = trams(lviv.view(new Route(4, 'city-14')), () => true, 'max')
  expect(t.mesh.children).toHaveLength(6)
  t.dispose()
})

it('keeps the plain trams of lite small enough for a pavement with both of them', () => {
  const t = trams(lviv.view(new Route(4, 'city-14')), () => true, 'lite')
  const size = (t.mesh.children as T.InstancedMesh[]).map((m) => m.geometry.index!.count / 3)
  // New tram: front, second (used twice), middle and back part. Old tram: its two halves.
  expect(size[0] + 2 * size[1] + size[2] + size[3]).toBeLessThan(950)
  expect(size[4] + size[5]).toBeLessThan(600)
  t.dispose()
})

it('draws the trams in few triangles, and none on a street without rails', () => {
  const r = lviv.view(new Route(4, 'city-14')),
    t = trams(r, (i) => !!streetOf(i).tram),
    drawn = () => (t.mesh.children as T.InstancedMesh[]).reduce((n, m) => n + m.count, 0)
  let most = 0,
    triangles = 0
  for (let z = 0; z < 40 * length; z += 9) {
    r.focus(z)
    t.update(z, z / 7)
    const i = Math.floor(z / length)
    if (![i - 1, i, i + 1].some((k) => k >= 0 && r.typeAt(k).id === 'pavement' && streetOf(k).tram)) expect(drawn()).toBe(0)
    most = Math.max(most, drawn())
    triangles = Math.max(triangles, (t.mesh.children as T.InstancedMesh[]).reduce((n, m) => n + (m.count * m.geometry.index!.count) / 3, 0))
  }
  expect(most).toBeGreaterThanOrEqual(7)
  console.log('trams, most triangles', triangles)
  expect(triangles).toBeLessThan(6000)
  t.dispose()
})
