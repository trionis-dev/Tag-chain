import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { streetTiles } from '../src/visual/tiles'
import { streetFor } from '../src/visual/tiers'

function fixture() {
  const targets: T.WebGLRenderTarget[] = []
  const render = vi.fn()
  const renderer = {
    initRenderTarget(t: T.WebGLRenderTarget) { targets.push(t) },
    compileAsync: async () => {},
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    render,
  }
  const tiles = streetTiles(renderer as unknown as T.WebGLRenderer)
  return { tiles, render, targets, warm: () => tiles.warm(new T.Scene(), new T.Camera()) }
}

it('keeps three targets, reuses the same section and never bakes at a seam', async () => {
  const { tiles, targets, render, warm } = fixture()
  await warm()
  for (let i = 0; i < 10; i++) {
    tiles.section(i, 'street', 0, -108 * i, 0)
    tiles.roof(-8.5, 108 * i, 12, 14)
    tiles.advance(i, true)
    expect(render).toHaveBeenCalledTimes(i)
    tiles.advance(i, false)
    tiles.section(i, 'street', 0, -108 * i, 0)
    tiles.advance(i, false)
    expect(render).toHaveBeenCalledTimes(i + 1)
  }
  expect(targets).toHaveLength(3)
  expect(targets.every(t => t.texture.format === T.RedFormat && !t.depthBuffer)).toBe(true)
  const release = vi.fn()
  targets.forEach(t => t.addEventListener('dispose', release))
  tiles.dispose()
  tiles.advance(11, false)
  expect(release).toHaveBeenCalledTimes(3)
  expect(render).toHaveBeenCalledTimes(10)
})

it('leaves cold, deferred and unsupported sections at original light', async () => {
  const { tiles, render, warm } = fixture()
  tiles.section(0, 'crossing', 0, 0, 0)
  tiles.section(1, 'pavement', 0, -108, 0)
  tiles.advance(0, false)
  expect(tiles.weights.length()).toBe(0)
  await warm()
  tiles.advance(0, false)
  expect(tiles.weights.x).toBeGreaterThan(0)
  expect(tiles.weights.y).toBe(0)
  tiles.advance(0, false)
  expect(tiles.weights.y).toBeGreaterThan(0)
  for (const kind of ['turn', 'courtyard', 'underpass', 'park']) {
    tiles.section(1, kind, 0, -108, 0)
    tiles.advance(1, false)
    expect(tiles.weights.y).toBe(0)
  }
  expect(render).toHaveBeenCalledTimes(2)
  tiles.dispose()
})

it('leaves lite and non-photo runs outside the photo lighting path', () => {
  const map = new T.Texture()
  const photo = { asphalt: map, paving: map, facades: map, build: vi.fn() }
  expect(streetFor('lite', photo)).toBe(false)
  expect(streetFor('medium')).toBe(false)
  expect(streetFor('max', { ...photo, asphalt: undefined })).toBe(false)
  expect(streetFor('medium', photo)).toBe(true)
  expect(streetFor('max', photo)).toBe(true)
})
