import { expect, it } from 'vitest'
import * as T from 'three'
import { facade, ground, receiver } from '../src/visual/street'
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

it('packs water into the bake, keeps the road cheap, and samples actor shade only in the vertex stage', () => {
  function compile(m: T.Material, lib: keyof typeof T.ShaderLib) {
    const shader = { ...T.ShaderLib[lib], uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
    m.onBeforeCompile(shader, {} as T.WebGLRenderer)
    return shader
  }
  expect(compile(receiver(0, 0, 128), 'shadow').fragmentShader).toContain('getShadowMask(),water')
  const road = ground(new T.Texture(), false)
  expect(compile(road, 'basic').fragmentShader).not.toContain('noiseWet')
  road.userData.reflect.value = false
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
