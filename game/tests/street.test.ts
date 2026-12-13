import { expect, it } from 'vitest'
import * as T from 'three'
import { facade, ground, receiver } from '../src/visual/street'
import { Mesher } from '../src/skins/kit'
import { shopWall } from '../src/scenery'
import { benchAA, benchRows, drift } from '../src/visual/street-bench'
import { mood, streetShade } from '../src/visual/light'

it('projects only the opposite roof onto the low storey and leaves openings lit', () => {
  const geometry = new T.BufferGeometry()
  const vertices = [-8.5, 0, -10, -8.5, 0, -20, -8.5, 20, -20, -8.5, 20, -10, 8.5, 0, 0, 8.5, 0, 3, 8.5, 4, 3, 8.5, 4, 0]
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      vertices.map((_, i) => (i % 3 === 0 ? 1 : 0)),
      3,
    ),
  )
  geometry.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      vertices.map(() => 1),
      3,
    ),
  )
  facade(geometry, new T.Texture(), mood.sun)
  const t = geometry.getAttribute('streetTint')
  expect(t.getX(4)).toBeLessThan(t.getX(7))
  expect(t.getX(5)).toBe(t.getX(7))
  expect(geometry.getAttribute('color').getX(4)).toBe(1)
})

it('bakes only sunlight and samples actor shade only in the vertex stage', () => {
  function compile(m: T.Material, lib: keyof typeof T.ShaderLib) {
    const shader = { ...T.ShaderLib[lib], uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
    m.onBeforeCompile(shader, {} as T.WebGLRenderer)
    return shader
  }
  expect(compile(receiver(), 'shadow').fragmentShader).toContain('vec4(getShadowMask(),0.,0.,1.)')
  const road = ground(new T.Texture(), false)
  expect(compile(road, 'basic').fragmentShader).not.toContain('noiseWet')
  expect(compile(road, 'basic').fragmentShader).toContain('texture2D(streetMap,vStreet).r')
  expect(compile(road, 'basic').fragmentShader).not.toContain('skyY')
  const scene = new T.Scene(),
    actor = new T.MeshStandardMaterial()
  scene.add(new T.Mesh(new T.BoxGeometry(), [actor, actor]))
  streetShade(scene)
  const lit = compile(actor, 'standard')
  expect(lit.vertexShader).toContain('texture2D(streetShade')
  expect(lit.fragmentShader).not.toContain('texture2D(streetShade')
  expect(lit.fragmentShader).toContain('directLight.color *= sunAccess')
})

it('orients all four shop fronts toward the viewer with U increasing to their right', () => {
  for (const s of [-1, 1]) {
    for (const e of [-1, 0, 1]) {
      const m = new Mesher()
      if (!e) shopWall(m, [s * 8, 0, 0], [s * 8, 0, -12], 4, s > 0, [0, 0, 0.5, 1], 0xffffff)
      else shopWall(m, [s * 8, 0, -e * 6], [s * 20, 0, -e * 6], 4, s !== e, [0, 0, 0.5, 1], 0xffffff)
      const g = m.build(),
        p = g.getAttribute('position'),
        uv = g.getAttribute('uv')
      const facing = new T.Vector3(!e ? -s : 0, 0, e)
      const right = new T.Vector3(0, 1, 0).cross(facing)
      expect(new T.Vector3().fromBufferAttribute(g.getAttribute('normal'), 0).dot(facing)).toBe(1)
      const along = new T.Vector3().fromBufferAttribute(p, 1).sub(new T.Vector3().fromBufferAttribute(p, 0))
      expect(along.dot(right) * (uv.getX(1) - uv.getX(0))).toBeGreaterThan(0)
    }
  }
})

it('brackets each context with identical controls and flags drift over twenty frames', () => {
  for (const probe of [true, false]) {
    const rows = benchRows(probe, false, true)
    expect(rows[0]).toBe('whole')
    expect(rows.at(-1)).toBe('whole')
    expect(benchRows(probe, true, false).filter((x) => x !== 'high DPR')).toEqual(rows.reverse())
  }
  expect(benchAA(new URLSearchParams('order=reverse'))).toBe(false)
  expect(benchAA(new URLSearchParams('order=reverse&street-bench-2=2'))).toBe(true)
  expect(drift(20, 40)).toBe(false)
  expect(drift(41, 20)).toBe(true)
})
