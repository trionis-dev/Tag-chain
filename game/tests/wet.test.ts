// Wet road (G3): a uniform on the existing floor shader. Wet 0 is today's colour. Rules below 9 stay at 0.
import { expect, it } from 'vitest'
import * as T from 'three'
import { ShaderLib } from 'three'
import { lookAt, newLook, roadWet, weathers, wetFor } from '../src/visual/daytime'
import { applyRoadWet } from '../src/visual/street'
import { streetTiles } from '../src/visual/tiles'

const look = (weather: string, clock: number) => lookAt(clock, weathers.get(weather), newLook())

it('keeps every released set dry, and a clear afternoon is exactly dry', () => {
  const clear = look('clear', 0)
  expect(clear.lamp).toBe(0)
  expect(roadWet(clear, 1)).toBe(0)
  expect(wetFor(9, clear, 1)).toBe(0)
  for (const rules of [1, 4, 6, 8])
    for (const w of weathers.all())
      for (const clock of [0, 12, 28]) expect(wetFor(rules, look(w.id, clock), 1), `${rules} ${w.id} ${clock}`).toBe(0)
})

it('films an open city-9 road in rain, haze and night, and stays dry with no sky', () => {
  expect(roadWet(look('overcast', 0), 1)).toBeCloseTo(0.7)
  expect(roadWet(look('haze', 0), 1)).toBeCloseTo(0.15)
  expect(roadWet(look('haze', 0), 0.5)).toBeCloseTo(0.075)
  const night = look('clear', 28)
  expect(night.lamp).toBe(1)
  expect(roadWet(night, 1)).toBeCloseTo(0.5)
  // Rain already covers the night film, so the lamp fade does not add a second step.
  expect(roadWet(look('overcast', 28), 1)).toBeCloseTo(0.7)
  expect(roadWet(look('overcast', 0), 0)).toBe(0)
  expect(wetFor(9, look('overcast', 0), 0)).toBe(0)
  // The night film follows the lamp, so it does not jump when night flips at sunset.
  const before = roadWet(look('clear', 21 - 1e-4), 1)
  const after = roadWet(look('clear', 21), 1)
  expect(before).toBe(0)
  expect(after).toBe(0)
})

it('wet 0 leaves the road colour unchanged, and only road and paving declare the uniform', () => {
  const rgb: [number, number, number] = [0.42, 0.4, 0.38]
  expect(applyRoadWet(rgb, 0.6, 0)).toEqual(rgb)
  expect(applyRoadWet(rgb, 0.6, 0, true)).toEqual(rgb)
  const filmed = applyRoadWet(rgb, 0.6, 1)
  expect(filmed[0]).toBeLessThan(rgb[0])
  expect(filmed[2]).toBeGreaterThan(filmed[0] * 0.9)
  const renderer = { initRenderTarget() {} }
  const tiles = streetTiles(renderer as unknown as T.WebGLRenderer)
  const compile = (mat: T.Material, kind: 'road' | 'paving' | 'wall' | 'place') => {
    tiles.attach(mat, kind)
    const lib = mat instanceof T.MeshPhongMaterial ? ShaderLib.phong : ShaderLib.basic
    const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }
    mat.onBeforeCompile(shader as unknown as Parameters<T.Material['onBeforeCompile']>[0], renderer as unknown as T.WebGLRenderer)
    return shader.fragmentShader
  }
  const road = compile(new T.MeshPhongMaterial(), 'road')
  const paving = compile(new T.MeshBasicMaterial(), 'paving')
  const wall = compile(new T.MeshBasicMaterial(), 'wall')
  const place = compile(new T.MeshBasicMaterial(), 'place')
  for (const src of [road, paving]) {
    expect(src).toContain('uniform float wet;')
    expect(src).toContain('float wetHere=wet*(tile.w>.5?0.:1.);')
    expect(src).toContain('mix(vec3(1.),vec3(')
  }
  // Max (phong) gloss is identity at wet 0 and sits after the normal is known. Medium has no phong term.
  expect(road).toContain('material.specularShininess*=mix(1.,')
  expect(road.indexOf('geometryNormal')).toBeGreaterThan(road.indexOf('#include <lights_fragment_begin>'))
  expect(road.match(/uniform vec3 dayEnv/g)).toHaveLength(1)
  expect(paving).not.toContain('specularShininess')
  expect(wall).not.toContain('uniform float wet')
  expect(place).not.toContain('wetHere')
  tiles.dispose()
})
