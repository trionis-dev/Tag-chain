// Skin v1: tier detection and persistence, and that photo looks stay outside the simulation.
import { expect, it } from 'vitest'
import { detect, options, readSetting, tierKey, writeSetting } from '../src/tier'
import { content } from '../src/content'

it('detects lite for software rendering, weak devices or slow frames, and never high on phones', () => {
  expect(detect(16.7, { gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' })).toBe('lite')
  expect(detect(16.7, { memory: 2, cores: 8 })).toBe('lite')
  expect(detect(16.7, { memory: 8, cores: 2 })).toBe('lite')
  expect(detect(30, { memory: 8, cores: 8 })).toBe('lite')
  expect(detect(16.7, { memory: 4, cores: 8, coarse: true })).toBe('medium')
  expect(detect(8.3, { memory: 8, cores: 8, coarse: true })).toBe('medium')
  expect(detect(8.3, { memory: 8, cores: 8, coarse: false })).toBe('medium')
  expect(detect(16.7, {})).toBe('medium')
  expect(options('lite', 1.6).pixelRatio).toBe(1.6)
})
it('persists the graphics setting, lets ?tier= override it and survives broken storage', () => {
  const data = new Map<string, string>()
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
  expect(readSetting(storage)).toBe('auto')
  writeSetting(storage, 'lite')
  expect(data.get(tierKey)).toBe('lite')
  expect(readSetting(storage)).toBe('lite')
  expect(readSetting(storage, '?tier=max')).toBe('max')
  expect(readSetting(storage, '?tier=ultra')).toBe('lite')
  data.set(tierKey, 'bogus')
  expect(readSetting(storage)).toBe('auto')
  const broken = { getItem: () => { throw Error('denied') }, setItem: () => { throw Error('denied') } }
  expect(readSetting(broken)).toBe('auto')
  expect(() => writeSetting(broken, 'max')).not.toThrow()
})
it('registers photo looks as lazy loaders on the Kyiv theme and both characters', () => {
  expect(typeof content.themes.get('kyiv-day').photo).toBe('function')
  expect(typeof content.characters.get('runner').photo).toBe('function')
  expect(typeof content.characters.get('chaser').photo).toBe('function')
})
