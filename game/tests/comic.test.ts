// Comic style: the setting (storage, URL), and the comic view's setup and disposal without leftovers.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { comic, installChunks } from '../src/visual/comic'
import { coarseHull, inkDirections } from '../src/visual/ink'
import { streakCount, streaks, streakTarget } from '../src/visual/streaks'
import { readStyle, seam, styleKey, writeStyle } from '../src/visual/style'
import { newLook } from '../src/visual/daytime'
import { strings } from '../src/strings'

const store = (value: string | null) => ({ getItem: (k: string) => (k === styleKey ? value : null) })

describe('style setting', () => {
  it('is classic by default, for unknown values and when storage fails', () => {
    expect(readStyle(undefined)).toBe('classic')
    expect(readStyle(store(null))).toBe('classic')
    expect(readStyle(store('toString'))).toBe('classic')
    const broken = { getItem: () => { throw Error('private mode') }, setItem: () => { throw Error('quota') } }
    expect(readStyle(broken)).toBe('classic')
    expect(() => writeStyle(broken, 'comic')).not.toThrow()
  })
  it('reads back what it stored; a valid ?style= wins for the page load, an invalid one is ignored', () => {
    const kept = new Map<string, string>()
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
    writeStyle(storage, 'comic')
    expect(readStyle(storage)).toBe('comic')
    expect(readStyle(storage, '?tier=max&style=classic')).toBe('classic')
    expect(readStyle(storage, '?style=sepia')).toBe('comic')
    expect(readStyle(store('classic'), '?style=comic')).toBe('comic')
    expect(kept.get(styleKey)).toBe('comic')
  })
  it('is named in both languages', () => {
    for (const s of [strings.uk, strings.en]) expect([s.style, s.styles.classic, s.styles.comic].every(Boolean)).toBe(true)
    expect(strings.uk.styles.comic).not.toBe(strings.en.styles.comic)
  })
})

const ids = ['basic', 'lambert', 'phong', 'standard', 'physical'] as const
const released = JSON.stringify(T.ShaderChunk)
const clean = () => {
  expect(JSON.stringify(T.ShaderChunk)).toBe(released)
  expect(ids.some((id) => 'comicMood' in T.ShaderLib[id].uniforms)).toBe(false)
  expect(seam.shader).toBeUndefined()
}
afterEach(clean)

/** A renderer that only records what the outlines ask of it. */
function fake() {
  const compiled: T.Material[] = [], drawn: T.Material[] = []
  const renderer = {
    compile: (o: T.Mesh) => void compiled.push(o.material as T.Material),
    renderBufferDirect: (...a: unknown[]) => void drawn.push(a[3] as T.Material),
  } as unknown as T.WebGLRenderer
  return { renderer, compiled, drawn }
}
function set() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera()
  scene.fog = new T.Fog(0xffffff, 10, 60)
  const lamp = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 2)
  const officer = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 4)
  const shadow = new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ transparent: true }), 4)
  scene.add(lamp)
  return { scene, camera, lamp, officer, shadow }
}
const paint = (mesh: T.Mesh, renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, material = mesh.material as T.Material) =>
  mesh.onAfterRender(renderer, scene, camera, mesh.geometry, material, null as never)

describe('comic view', () => {
  it('every chunk it changes takes the change, and restoring twice or late never touches the next view', () => {
    const first = installChunks()
    for (const name of ['fog_pars_fragment', 'map_fragment', 'normal_fragment_maps', 'opaque_fragment', 'colorspace_fragment'] as const)
      expect(T.ShaderChunk[name], name).not.toBe(JSON.parse(released)[name])
    // The next comic view starts before the old one has let go: the late restore must not undo it.
    const second = installChunks()
    first()
    expect(T.ShaderChunk.opaque_fragment).toContain('comicStep')
    // Not stacked: one install over another leaves a single copy.
    expect(T.ShaderChunk.fog_pars_fragment.split('uniform vec4 comicMood').length).toBe(2)
    second()
    second()
    clean()
  })
  it('shares its mood uniform by reference with every program', () => {
    const undo = installChunks()
    const a = T.UniformsUtils.clone(T.ShaderLib.lambert.uniforms), b = T.UniformsUtils.clone(T.ShaderLib.physical.uniforms)
    expect(a.comicMood.value).toBe(b.comicMood.value)
    undo()
  })
  it('outlines actors and the world once on max, and leaves shadows alone', () => {
    const { renderer, compiled, drawn } = fake(), { scene, camera, lamp, officer, shadow } = set()
    const view = comic(renderer, scene, 'max')
    view.world(scene, camera)
    scene.add(officer, shadow)
    view.actors(scene, camera)
    view.actors(scene, camera)
    expect(compiled.length).toBe(2)
    expect(compiled.every((m) => m.name === 'ink' && m.side === T.BackSide)).toBe(true)
    // The meshes keep their own materials after the hulls are compiled.
    expect((officer.material as T.Material).name).toBe('')
    for (const mesh of [officer, shadow, lamp]) paint(mesh, renderer, scene, camera)
    expect(drawn.length).toBe(2)
    // An override pass (the shade bake) draws no line.
    paint(officer, renderer, scene, camera, new T.MeshBasicMaterial())
    expect(drawn.length).toBe(2)
    view.dispose()
  })
  it('lite and medium draw the line of figures and boxes in the shader, and only vehicles twice', () => {
    vi.stubGlobal('document', { body: { style: { setProperty() {} } } })
    for (const tier of ['lite', 'medium'] as const) {
      const { renderer, compiled, drawn } = fake(), { scene, camera, lamp, officer, shadow } = set()
      const view = comic(renderer, scene, tier)
      view.world(scene, camera)
      const lambert = () => new T.MeshLambertMaterial()
      const plain = new T.BufferGeometry().copy(new T.ConeGeometry() as T.BufferGeometry)
      const walkers = plain.clone().setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(4), 4))
      const batched = new T.BatchedMesh(1, 24, 0, lambert())
      const head = new T.InstancedMesh(new T.SphereGeometry(), lambert(), 2)
      const walker = new T.InstancedMesh(walkers, lambert(), 2)
      const hero = new T.SkinnedMesh(plain.clone(), [lambert(), lambert()])
      const car = new T.InstancedMesh(plain, lambert(), 2)
      ;(head.material as { defines?: object }).defines = { KEPT: '' }
      const all = [batched, head, walker, hero, car, officer, shadow]
      scene.add(...all)
      view.actors(scene, camera)
      view.actors(scene, camera)
      for (const mesh of [...all, lamp]) paint(mesh, renderer, scene, camera)
      expect(compiled.length).toBe(1)
      expect(drawn).toEqual(compiled)
      const line = (m: T.Material) => Object.keys((m as { defines?: object }).defines ?? {})
      expect(line(officer.material as T.Material)).toContain('COMIC_EDGE')
      expect(line(head.material as T.Material)).toEqual(expect.arrayContaining(['KEPT', 'COMIC_RIM']))
      for (const m of [batched.material, walker.material, (hero.material as T.Material[])[0]]) expect(line(m as T.Material)).toContain('COMIC_RIM')
      // Cut-out hair, shadows, vehicles and the place have none of it.
      for (const m of [(hero.material as T.Material[])[1], shadow.material, car.material, lamp.material])
        expect(line(m as T.Material).filter((k) => k.startsWith('COMIC'))).toEqual([])
      view.dispose()
    }
    vi.unstubAllGlobals()
  })
  it('disposal frees every material and geometry it made, on a style switch and on each restart', () => {
    let live = 0
    const { scene, camera, officer } = set()
    scene.add(officer)
    const objects = scene.children.length
    for (let run = 0; run < 5; run++) {
      const { renderer, compiled, drawn } = fake()
      const view = comic(renderer, scene, 'max')
      view.actors(scene, camera)
      const lines = scene.getObjectByName('comic-streaks') as T.Mesh
      for (const r of [lines.geometry, lines.material as T.Material, ...compiled]) {
        live++
        ;(r as T.Material).addEventListener('dispose', () => live--)
      }
      expect(live).toBe(2 + compiled.length)
      view.dispose()
      expect(live).toBe(0)
      expect(scene.children.length).toBe(objects)
      // Nothing of the comic view is drawn any more.
      paint(officer, renderer, scene, camera)
      expect(drawn.length).toBe(0)
      expect(Object.hasOwn(officer, 'onAfterRender')).toBe(false)
      clean()
    }
  })
  it('keeps the fog range usable by day, at night and underground', () => {
    const { renderer } = fake(), { scene } = set()
    const view = comic(renderer, scene, 'medium')
    const fog = scene.fog as T.Fog, look = newLook()
    for (const [sky, lamp] of [[1, 0], [1, 1], [0, 0]]) {
      fog.near = 10
      look.lamp = lamp
      view.air(100, sky, look, [])
      expect(fog.near).toBeLessThan(fog.far)
      expect(fog.color.toArray().every((v) => v >= 0 && v <= 1)).toBe(true)
    }
    view.dispose()
  })
})

it('outline directions close a box: every corner moves out by the full width on each axis', () => {
  const g = new T.BoxGeometry(2, 1, 4)
  const d = inkDirections(g.getAttribute('position'), g.getAttribute('normal')), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++)
    for (const [a, b] of [[d.getX(i), p.getX(i)], [d.getY(i), p.getY(i)], [d.getZ(i), p.getZ(i)]]) expect(a).toBeCloseTo(Math.sign(b), 5)
})

it('the simplified hull of a figure is lighter, stays on its vertices and leaves its own triangles as they were', () => {
  const g = new T.SphereGeometry(1, 80, 60)
  g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(g.getAttribute('position').count * 4), 4))
  const before = [...g.index!.array]
  const range = coarseHull(g, 0, before.length)
  expect([...g.index!.array].slice(0, before.length)).toEqual(before)
  expect(range).toEqual({ start: before.length, count: g.index!.count - before.length })
  expect(range.count).toBeGreaterThan(0)
  expect(range.count).toBeLessThan(before.length)
  expect(range.count % 3).toBe(0)
})

describe('comic speed lines', () => {
  const calm = { dashT: 0, hit: 0, lean: 0 }
  it('follow a sprint, a lane change and a tight chase, never a hit or the end', () => {
    expect(streakTarget(calm, 6.5, false)).toBe(0)
    expect(streakTarget({ ...calm, dashT: 10 }, 6.5, false)).toBe(1)
    expect(streakTarget({ ...calm, lean: 8 }, 6.5, false)).toBeGreaterThan(0)
    expect(streakTarget(calm, 2, false)).toBeGreaterThan(streakTarget(calm, 4, false))
    expect(streakTarget({ ...calm, dashT: 10, hit: 3 }, 1, false)).toBe(0)
    expect(streakTarget({ ...calm, dashT: 10 }, 1, true)).toBe(0)
  })
  it('cost nothing at rest, scale with the tier and stay faint and still under reduced motion', () => {
    expect(streakCount.lite).toBeLessThan(streakCount.medium)
    expect(streakCount.medium).toBeLessThan(streakCount.max)
    const lines = streaks(8)
    const random = vi.spyOn(Math, 'random')
    expect(lines.mesh.visible).toBe(false)
    for (let i = 0; i < 60; i++) lines.update(1, 1 / 60, false)
    expect(lines.mesh.visible).toBe(true)
    expect(lines.level).toBeCloseTo(1, 1)
    for (let i = 0; i < 120; i++) lines.update(0, 1 / 60, false)
    expect(lines.mesh.visible).toBe(false)
    const beat = (lines.mesh.material as T.ShaderMaterial).uniforms.beat.value
    for (let i = 0; i < 60; i++) lines.update(1, 1 / 60, true)
    expect(lines.level).toBeLessThan(0.3)
    expect((lines.mesh.material as T.ShaderMaterial).uniforms.beat.value).toBe(beat)
    expect(random).not.toHaveBeenCalled()
    random.mockRestore()
    lines.dispose()
  })
})
