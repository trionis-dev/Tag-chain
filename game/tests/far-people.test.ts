import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { content } from '../src/content'
import { carsAhead, crowd, crowdProbe, people } from '../src/crowd'
import { frame } from '../src/path'
import { pixelColors } from '../src/pixel'
import { Route, current } from '../src/routes'
import { pedestrians } from '../src/visual/pedestrians'
import { decodePeople } from '../src/visual/people'

const file = import.meta.glob<string>('../src/visual/people/people.bin', { query: '?inline', import: 'default', eager: true })
const bytes = Uint8Array.from(atob(Object.values(file)[0].split(',')[1]), (c) => c.charCodeAt(0))
const officers = ['cap', 'pixel', 'navy', 'leather']
const tiers = ['medium', 'max'] as const
const range = { medium: 14, max: 25 }
const path = (x: number, d: number) => ({ x, z: -d, yaw: 0 })

function stage(tier: 'medium' | 'max') {
  const scene = new T.Scene(),
    figures = decodePeople(bytes.buffer),
    cast = people(scene, true, undefined, new T.Texture(), undefined, tier),
    simple = [...scene.children] as T.InstancedMesh[],
    // With the chaser's cloth sheet loaded, as in the game.
    batch = pedestrians(scene, tier === 'max', { attach: vi.fn() }, { cast: new T.Texture(), cloth: new T.Texture(), people: { figures, map: new T.Texture() } })
  const near = (id: string) => batch.bodies[1 + figures.findIndex((f) => f.id === id)]
  const far = (id: string) => batch.bodies[1 + figures.length + figures.filter((f) => f.far).findIndex((f) => f.id === id)]
  const draw = (id: string, metres: number, count = 1, walk = NaN) => {
    cast.begin(path, { x: 0, z: 5.7 }, 0, undefined, batch, { x: 0, z: 0 })
    for (let i = 0; i < count; i++) cast.person(content.obstacles.get(id), 1, -metres, 0, 0, 0, 0, 1, 0, walk)
    cast.end()
  }
  return { batch, figures, simple, near, far, draw }
}

it('officers and soldiers have a distant figure made from the near one', () => {
  for (const { id, geometry, near, far } of decodePeople(bytes.buffer)) {
    expect(!!far, id).toBe(officers.includes(id))
    if (!far) continue
    expect(geometry.index!.count).toBe(far.start + far.count)
    expect(far.start).toBe(near.count)
    expect(far.count / 3).toBeLessThanOrEqual(360)
    expect(geometry.drawRange).toEqual(near)
    const { position, uv, skinIndex, normal } = geometry.attributes
    const index = [...(geometry.index!.array as Uint16Array)]
    /** Outline, bones and the points of the figure with their place on the picture. */
    const read = (list: number[]) => {
      const box = new T.Box3(), points = new Set<string>(), bones = new Set<number>()
      for (const i of list) {
        box.expandByPoint(new T.Vector3().fromBufferAttribute(position, i))
        bones.add(skinIndex.getX(i))
        points.add([position.getX(i), position.getY(i), position.getZ(i), uv.getX(i), uv.getY(i)].join())
      }
      return { box, points, bones }
    }
    const a = read(index.slice(0, near.count)), b = read(index.slice(near.count))
    for (const i of index.slice(near.count)) expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeGreaterThan(0.9)
    // Every point of the distant figure is a point of the near one, on the same place of the same picture.
    expect([...b.points].filter((p) => !a.points.has(p)), id).toEqual([])
    // The same height with the cap, the same width with both arms, the same joints.
    for (const [p, q] of [[a.box.min, b.box.min], [a.box.max, b.box.max]]) expect(p.distanceTo(q), id).toBeLessThan(0.05)
    expect(b.bones).toEqual(a.bones)
  }
})

it('on both sides of the range the same officer stands in the same pose and wears the same picture', () => {
  for (const tier of tiers) {
    const { batch, near, far, draw } = stage(tier)
    for (const id of officers)
      for (const walk of [NaN, 0.4]) {
        draw(id, range[tier] - 0.001, 1, walk)
        expect([near(id).mesh.count, far(id).mesh.count], id).toEqual([1, 0])
        const pose = near(id).palette.slice(0, 13 * 16), place = new T.Matrix4()
        near(id).mesh.getMatrixAt(0, place)
        draw(id, range[tier] + 0.001, 1, walk)
        expect([near(id).mesh.count, far(id).mesh.count], id).toEqual([0, 1])
        const other = new T.Matrix4()
        far(id).mesh.getMatrixAt(0, other)
        // Nothing jumps: neither the limbs nor the place.
        for (let i = 0; i < pose.length; i++) expect(far(id).palette[i]).toBeCloseTo(pose[i], 3)
        for (let i = 0; i < 16; i++) expect(other.elements[i]).toBeCloseTo(place.elements[i], 1)
        const a = near(id).mesh.material as T.MeshLambertMaterial, b = far(id).mesh.material as T.MeshLambertMaterial
        expect(b.map).toBe(a.map)
        expect(b.customProgramCacheKey()).toBe(a.customProgramCacheKey())
      }
    batch.dispose()
  }
})

it('with the models loaded no distant officer or soldier is a simple shape or wears the pixel pattern of the chaser', () => {
  for (const tier of tiers) {
    const { batch, simple, far, draw } = stage(tier)
    for (const id of officers)
      for (const metres of [range[tier] + 1, 39, 41, 60]) {
        draw(id, metres)
        expect(far(id).mesh.count).toBe(1)
        expect(simple.reduce((n, m) => n + m.count, 0), `${id} at ${metres} m`).toBe(0)
      }
    // Refused a near place, he is the distant figure as well.
    draw('cap', 5, batch.capacity + 1)
    expect(far('cap').mesh.count).toBe(1)
    // More of one kind than there are places: a simple shape in the colours of the model, with its cap at any distance.
    const squares = new Set(pixelColors.map((c) => new T.Color(c).getHex()))
    const c = new T.Color()
    for (const id of officers)
      for (const metres of [30, 50]) {
        draw(id, metres, batch.farCapacity + 1)
        expect(simple.some((m) => m.count > 0)).toBe(true)
        let caps = 0
        for (const mesh of simple)
          for (let i = 0; i < mesh.count; i++) {
            const cell = mesh.geometry.getAttribute('cell'), m = new T.Matrix4()
            // A negative cell size is the chaser's cloth sheet (skins/cast.ts).
            expect(cell.getZ(i), id).toBeGreaterThanOrEqual(0)
            mesh.getColorAt(i, c)
            expect(squares.has(c.getHex()), id).toBe(false)
            mesh.getMatrixAt(i, m)
            if (m.elements[13] > 1.84) caps++
          }
        expect(caps, `${id} at ${metres} m`).toBeGreaterThan(0)
      }
    batch.dispose()
  }
})

it('until the models are in, near and distant officers both wear the earlier uniform', () => {
  const scene = new T.Scene(), cast = people(scene, true, undefined, undefined, undefined, 'medium')
  const batch = pedestrians(scene, false, { attach: vi.fn() })
  cast.begin(path, { x: 0, z: 5.7 }, 0, undefined, batch, { x: 0, z: 0 })
  cast.person(content.obstacles.get('cap'), 1, -10, 0, 0)
  cast.person(content.obstacles.get('cap'), 1, -20, 0, 0)
  cast.end()
  expect(batch.bodies[1].mesh.count).toBe(1)
  expect((scene.children[0] as T.InstancedMesh).count).toBeGreaterThan(0)
  batch.dispose()
})

it('a run never has more distant officers of one kind than there are places', () => {
  for (const tier of tiers) {
    const { batch } = stage(tier)
    let most = 0
    for (const seed of [3, 56, 4242]) {
      const route = new Route(seed, current), draw = crowd(new T.Scene(), route, true, undefined, undefined, undefined, tier)
      const drawn: number[] = []
      crowdProbe.on = (_seed, how) => void (how === 'far' && drawn.push(1))
      for (let z = 60; z < 16000; z += 23) {
        route.focus(z)
        const at = frame(route, z)
        draw(z, 0, Math.round((z * 60) / 11), at(0, z - 5.7), undefined, batch, at(0, z))
        for (const body of batch.bodies.slice(-4)) most = Math.max(most, body.mesh.count)
      }
      crowdProbe.on = null
      expect(drawn.length).toBeGreaterThan(0)
    }
    expect(most).toBeGreaterThan(1)
    expect(most, tier).toBeLessThan(batch.farCapacity)
    batch.dispose()
  }
  expect(carsAhead).toBeGreaterThan(60)
}, 60000)
