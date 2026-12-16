// Home screen install (docs/install/README.md): the web app manifest in public/, its icons (tools/make-icons.mjs)
// and the links in index.html. The site is served at a domain root and below /Tag-chain/, so every URL is relative.
import { describe, expect, it } from 'vitest'
import { classify } from '../src/offline'
import html from '../index.html?raw'
import text from '../public/manifest.webmanifest?raw'

/** Every PNG in public/, as data URLs, keyed by file name. */
const pngs = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../public/*.png', { query: '?inline', import: 'default', eager: true })).map(([k, v]) => [
    k.replace('../public/', ''),
    v,
  ]),
)
/** Width and height from a PNG's IHDR chunk. */
function size(dataUrl: string): [number, number] {
  const b = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0))
  expect([...b.subarray(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG')
  const u32 = (p: number) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0
  return [u32(16), u32(20)]
}
/** Relative: no scheme, no protocol-relative or root-absolute path, no climbing out of the site. */
const relative = (u: string) => !/^[a-z][a-z0-9+.-]*:/i.test(u) && !u.startsWith('/') && !u.split('/').includes('..')

interface Icon {
  src: string
  sizes: string
  type: string
  purpose?: string
}
const manifest = JSON.parse(text) as Record<string, unknown> & { icons: Icon[] }

describe('web app manifest', () => {
  it('has the fields an installed, full screen, portrait app needs', () => {
    expect(manifest.name).toBe('Tag Chain')
    expect(typeof manifest.short_name).toBe('string')
    expect((manifest.short_name as string).length).toBeLessThanOrEqual(12)
    expect(manifest.display).toBe('standalone')
    expect((manifest.display_override as string[])[0]).toBe('fullscreen')
    expect(manifest.orientation).toBe('portrait')
    expect(manifest.theme_color).toBe('#122145')
    expect(manifest.background_color).toBe('#122145')
    expect(html).toContain('<meta name="theme-color" content="#122145" />')
  })

  it('uses only relative URLs, inside its own scope', () => {
    for (const k of ['start_url', 'scope', 'id']) expect(relative(manifest[k] as string), k).toBe(true)
    expect(manifest.scope).toBe('./')
    for (const i of manifest.icons) expect(relative(i.src), i.src).toBe(true)
  })

  it('names icons that exist with the stated pixel size: 192, 512 and a maskable one', () => {
    for (const i of manifest.icons) {
      expect(pngs[i.src], i.src).toBeDefined()
      expect(i.type).toBe('image/png')
      const [w, h] = size(pngs[i.src])
      expect(`${w}x${h}`, i.src).toBe(i.sizes)
    }
    const any = manifest.icons.filter((i) => (i.purpose ?? 'any').split(' ').includes('any')).map((i) => i.sizes)
    expect(any).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(manifest.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512')).toBe(true)
  })
})

describe('index.html', () => {
  const links = [...html.matchAll(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map((m) => [m[1], m[2]])

  it('links the manifest, a favicon and a 180 px apple-touch-icon, all relative and present', () => {
    expect(links.map(([rel]) => rel).sort()).toEqual(['apple-touch-icon', 'icon', 'manifest'])
    for (const [rel, href] of links) {
      expect(relative(href), href).toBe(true)
      if (rel !== 'manifest') expect(pngs[href.replace('./', '')], href).toBeDefined()
    }
    expect(links.find(([rel]) => rel === 'manifest')?.[1]).toBe('./manifest.webmanifest')
    expect(size(pngs['apple-touch-icon.png'])).toEqual([180, 180])
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />')
    expect(html).toMatch(/<meta name="apple-mobile-web-app-status-bar-style" content="[a-z-]+" \/>/)
  })

  it('leaves the manifest and icons to the worker as unhashed files (network first), under a sub-path and at the root', () => {
    for (const scope of ['https://example.github.io/Tag-chain/', 'https://example.com/'])
      for (const f of ['manifest.webmanifest', ...Object.keys(pngs)])
        expect(classify({ url: scope + f, method: 'GET', mode: 'cors', range: false }, scope), f).toBe('unhashed')
  })
})
