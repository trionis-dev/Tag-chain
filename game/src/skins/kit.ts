import * as T from 'three'
import { transfer } from '../photo'

const files = import.meta.glob<string>('./assets/*.{webp,avif}', { query: '?url', import: 'default', eager: true })
/** Region in atlas pixels: x, y (from the top), width, height. */
export type Region = number[]
/** UV rectangle: u0, v0 (bottom), u1, v1 (top). */
export type UV = [number, number, number, number]

let avif: Promise<boolean> | undefined
/** True when the browser decodes AVIF (checked once with a 1x1 image). */
function avifSupported() {
  avif ??= new Promise<boolean>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img.width > 0)
    img.onerror = () => resolve(false)
    img.src =
      'data:image/avif;base64,AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAAA5waXRtAAAAAAABAAAAImlsb2MAAAAAREAAAQABAAAAAAD6AAEAAAAAAAAAFwAAACNpaW5mAAAAAAABAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAfbWRhdBIACgc4AAYQENBpMgoYAAAAQACwEpqY'
  })
  return avif
}
/** URL of a shipped image: AVIF when one was shipped and the browser decodes it, else WebP. */
export async function assetUrl(name: string) {
  const a = files[`./assets/${name}.avif`],
    w = files[`./assets/${name}.webp`]
  if (!w) throw Error(name)
  return a && (await avifSupported()) ? a : w
}
const textures = new Map<string, Promise<T.Texture>>()
/** Download a shipped image with byte progress and wrap it in a texture (cached across views). */
export function texture(name: string, color = true, repeat = false) {
  let pending = textures.get(name)
  if (!pending) {
    transfer.set(name, { received: 0, expected: 0, done: false })
    pending = (async () => {
      const url = await assetUrl(name)
      const response = await fetch(url)
      if (!response.ok || !response.body) throw Error(`${response.status} ${url}`)
      const entry = transfer.get(name)!
      entry.expected = Number(response.headers.get('content-length')) || 0
      const reader = response.body.getReader()
      const chunks: BlobPart[] = []
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        entry.received += value.length
      }
      const image = new Image()
      image.src = URL.createObjectURL(new Blob(chunks, { type: response.headers.get('content-type') ?? '' }))
      await image.decode()
      URL.revokeObjectURL(image.src)
      entry.done = true
      const t = new T.Texture(image)
      t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace
      if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
      t.needsUpdate = true
      return t
    })()
    pending.catch(() => textures.delete(name))
    textures.set(name, pending)
  }
  return pending
}
/** Convert an atlas region to UVs, inset by a texel margin so mipmaps bleed less. */
export function uv([x, y, w, h]: Region, size: number, inset = 1.5): UV {
  return [(x + inset) / size, 1 - (y + h - inset) / size, (x + w - inset) / size, 1 - (y + inset) / size]
}
/** Sub-rectangle of a UV rectangle, with fractions measured from its bottom-left corner. */
export function part(r: UV, u0: number, v0: number, u1: number, v1: number): UV {
  return [r[0] + (r[2] - r[0]) * u0, r[1] + (r[3] - r[1]) * v0, r[0] + (r[2] - r[0]) * u1, r[1] + (r[3] - r[1]) * v1]
}
type V3 = [number, number, number]
/** Accumulates quads into one indexed geometry with uv and vertex colour (tint times baked occlusion). */
export class Mesher {
  private p: number[] = []
  private n: number[] = []
  private t: number[] = []
  private c: number[] = []
  private i: number[] = []
  /** Quad from bottom-left, bottom-right, top-right, top-left as seen from its front. Shade is per corner (a value, or one per channel). */
  quad(a: V3, b: V3, c: V3, d: V3, r: UV, tint = 0xffffff, shade: readonly (number | readonly [number, number, number])[] = [1, 1, 1, 1]) {
    const base = this.p.length / 3
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const nx = e1[1] * e2[2] - e1[2] * e2[1],
      ny = e1[2] * e2[0] - e1[0] * e2[2],
      nz = e1[0] * e2[1] - e1[1] * e2[0]
    const l = Math.hypot(nx, ny, nz) || 1
    const col = new T.Color(tint)
    ;[a, b, c, d].forEach((v, k) => {
      this.p.push(...v)
      this.n.push(nx / l, ny / l, nz / l)
      this.t.push(k === 0 || k === 3 ? r[0] : r[2], k < 2 ? r[1] : r[3])
      const f = shade[k]
      if (typeof f === 'number') this.c.push(col.r * f, col.g * f, col.b * f)
      else this.c.push(col.r * f[0], col.g * f[1], col.b * f[2])
    })
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  /** Axis-aligned box from its centre and size. Faces map `faces[name] ?? all`; the bottom is skipped. */
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, all: UV, tint = 0xffffff, faces: Partial<Record<'front' | 'back' | 'side' | 'top', UV>> = {}, ao = 0.75) {
    const x0 = cx - w / 2,
      x1 = cx + w / 2,
      y0 = cy - h / 2,
      y1 = cy + h / 2,
      z0 = cz - d / 2,
      z1 = cz + d / 2
    const s = [ao, ao, 1, 1]
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], faces.back ?? all, tint, s)
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], faces.front ?? all, tint, s)
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], faces.side ?? all, tint, s)
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], faces.side ?? all, tint, s)
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], faces.top ?? all, tint)
  }
  /** Vertical prism around the y axis, uv wrapping once around and spanning the height. */
  prism(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, sides: number, r: UV, tint = 0xffffff) {
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2,
        a1 = ((k + 1) / sides) * Math.PI * 2
      const u = part(r, k / sides, 0, (k + 1) / sides, 1)
      this.quad(
        [cx + Math.sin(a0) * r0, y0, cz + Math.cos(a0) * r0],
        [cx + Math.sin(a1) * r0, y0, cz + Math.cos(a1) * r0],
        [cx + Math.sin(a1) * r1, y1, cz + Math.cos(a1) * r1],
        [cx + Math.sin(a0) * r1, y1, cz + Math.cos(a0) * r1],
        u,
        tint,
        [0.7, 0.7, 1, 1],
      )
    }
  }
  /** Build the geometry. */
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    return g
  }
}
