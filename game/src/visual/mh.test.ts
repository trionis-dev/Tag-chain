import { afterEach, expect, it, vi } from 'vitest'
import { humanFiles, humanProgramKey, patchSurface, rimColour, source } from './mh'
import { prefetchHeroes } from './hero'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Record the URLs mh.ts asks for, without a network or an image decoder (atlases are fetched as Blobs). */
function record() {
  const fetched: string[] = [],
    images: string[] = []
  vi.stubGlobal('fetch', (u: string) => {
    ;(u.endsWith('.webp') ? images : fetched).push(u)
    return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)), blob: () => Promise.resolve(new Blob()) })
  })
  return { fetched, images }
}

it('medium hero files are the 1024 colour and 512 normal atlases; max keeps 2048 and 1024', () => {
  for (const n of ['mh-runner', 'mh-chaser'] as const) {
    const medium = humanFiles(n, 'medium'),
      max = humanFiles(n, 'max')
    expect(medium.colour).toMatch(new RegExp(`/${n}-1k\\.webp`))
    expect(medium.normals).toMatch(new RegExp(`/${n}_n-512\\.webp`))
    expect(max.colour).toMatch(new RegExp(`/${n}\\.webp`))
    expect(max.normals).toMatch(new RegExp(`/${n}_n\\.webp`))
    expect(medium.bin).toBe(max.bin)
  }
  // Figures without medium copies load their own files on every tier.
  expect(humanFiles('mh-woman', 'medium').colour).toMatch(/\/mh-woman\.webp/)
})

it("source('mh-runner', 'medium') downloads the 1k files, max the 2048 ones; cached per name and tier, mesh once", async () => {
  const { fetched, images } = record()
  const medium = source('mh-runner', 'medium')
  expect(source('mh-runner', 'medium')).toBe(medium)
  await medium
  expect(images).toEqual([expect.stringMatching(/\/mh-runner-1k\.webp/), expect.stringMatching(/\/mh-runner_n-512\.webp/)])
  const max = source('mh-runner', 'max')
  expect(max).not.toBe(medium)
  await max
  expect(images.slice(2)).toEqual([expect.stringMatching(/\/mh-runner\.webp/), expect.stringMatching(/\/mh-runner_n\.webp/)])
  expect(fetched).toEqual([expect.stringMatching(/\/mh-runner\.bin/)])
  // Only the last tier's atlases stay per figure: max dropped the medium ones, so medium downloads them again.
  expect(source('mh-runner', 'max')).toBe(max)
  const again = source('mh-runner', 'medium')
  expect(again).not.toBe(medium)
  await again
  expect(images.slice(4)).toEqual([expect.stringMatching(/\/mh-runner-1k\.webp/), expect.stringMatching(/\/mh-runner_n-512\.webp/)])
  expect(source('mh-runner', 'medium')).toBe(again)
  expect(fetched).toHaveLength(1)
})

it('prefetch starts the files of the given tier only; lite and no tier start nothing', async () => {
  const { images } = record()
  prefetchHeroes()
  prefetchHeroes('lite')
  expect(images).toEqual([])
  // The runner's medium files are cached by the test above (one download per page); the chaser's start now.
  prefetchHeroes('medium')
  await Promise.resolve()
  expect(images).toEqual([expect.stringMatching(/\/mh-chaser-1k\.webp/), expect.stringMatching(/\/mh-chaser_n-512\.webp/)])
})

it('max hero rim is a fresnel times the hemisphere sky colour; medium keeps today\'s shader and program key', () => {
  const chunk = '#include <roughnessmap_fragment>\n#include <lights_physical_fragment>\n#include <aomap_fragment>\n#include <opaque_fragment>'
  const medium = patchSurface(chunk, {}, false, true)
  const uniforms: { rimColour?: { value: typeof rimColour } } = {}
  const max = patchSurface(chunk, uniforms, true, true)
  // Roughness still comes from the normal-map alpha already loaded. No new sampler.
  const rough = 'float roughnessFactor = roughness * texture2D( normalMap, vNormalMapUv ).a;'
  expect(medium).toContain(rough)
  expect(max).toContain(rough)
  expect(medium).not.toContain('rimColour')
  expect(medium).not.toContain('uniform vec3')
  expect(max).toContain('uniform vec3 rimColour;')
  expect(max).toContain('outgoingLight += 0.45 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 4.0) * rimColour;')
  expect(uniforms.rimColour?.value).toBe(rimColour)
  // The medium key is the one compiled before the rim. The rim does not share that program.
  expect(humanProgramKey(true, false, false)).toBe('tc-human-true')
  expect(humanProgramKey(true, true, false)).toBe('tc-human-true-print')
  expect(humanProgramKey(false, false, false)).toBe('tc-human-false')
  expect(humanProgramKey(true, false, true)).toBe('tc-human-true-rim')
  expect(rimColour.getHex()).toBe(0xe2e4ea)
})
