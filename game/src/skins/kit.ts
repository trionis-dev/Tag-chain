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
/**
 * Two caches (docs/overhaul-v4 S2): the compressed files stay for the page's life (`blob`), the decoded textures
 * only for one run (`texture`, cleared by `endRun` when the run's view is disposed). A texture is decoded straight
 * into an ImageBitmap that is closed once it is on the GPU, so no decoded copy of an image stays in memory.
 */
const blobs = new Map<string, Promise<Blob>>()
/** Download a shipped image once per page, with byte progress (photo.ts `transfer`); the compressed bytes are kept. */
export function blob(name: string) {
  let pending = blobs.get(name)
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
      entry.done = true
      return new Blob(chunks, { type: response.headers.get('content-type') ?? '' })
    })()
    pending.catch(() => blobs.delete(name))
    blobs.set(name, pending)
  }
  return pending
}
/** Start downloading a shipped image without decoding it (the menu fetches the run-only sheets this way). */
export function prefetch(name: string) {
  blob(name).catch(() => {})
}
/** Download a file by URL as a Blob (the hero atlases, kept by mh.ts). */
export async function fetchBlob(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw Error(`${response.status} ${url}`)
  return response.blob()
}
/**
 * Decode options, the same for colour and data textures. three 0.180 uploads every texture with
 * UNPACK_COLORSPACE_CONVERSION none and unpremultiplied, and WebGL ignores the flip and premultiply unpack flags for
 * an ImageBitmap: so the bitmap is decoded flipped, unpremultiplied and without colour conversion, and the texture
 * says flipY false. tools/pixel-probe.mjs checks in Chromium that this gives the bytes of the old image path.
 */
export const bitmapOptions: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }

/** One run's textures by name, and every bitmap texture decoded in it with its file (to decode it again). */
export type Run = { textures: Map<string, Promise<T.Texture>>; live: Map<T.Texture, Blob>; ended?: boolean }
/** A texture owner outside the live run (debug-probe.ts); end it with `endRun(owner)`. */
export const newRun = (): Run => ({ textures: new Map(), live: new Map() })
let run = newRun()
/**
 * The run's view is gone: forget its textures (the view disposes them) and close any bitmap never uploaded. A decode
 * still in flight for the ended run closes its bitmap when it lands (`fromBlob`, `closed`).
 */
export function endRun(ended = run) {
  if (ended === run) run = newRun()
  ended.ended = true
  for (const t of ended.live.keys()) {
    const image = t.image as { close?: () => void } | null
    if (image && typeof image.close === 'function') {
      image.close()
      t.image = closed(t, ended)
    }
  }
}
/**
 * What a texture holds once its bitmap is closed: the size, and `complete` false so three skips the upload. three
 * reads `complete` only when it has to upload the texture again (disposed and drawn again in the same run, a lost
 * and restored context, a needsUpdate): then the image is decoded again from the kept file, once, and uploaded.
 */
function closed(t: T.Texture, owner: Run, width = 0, height = 0) {
  let asked = false
  return {
    width,
    height,
    get complete() {
      if (!asked && !owner.ended && owner.live.has(t)) {
        asked = true
        void bitmap(owner.live.get(t)!).then((b) => {
          if (!b) return
          if (owner.ended) return b.close()
          arm(t, b, owner)
          t.needsUpdate = true
        })
      }
      return false
    },
  }
}
/** Put a bitmap in a texture and close it right after it is uploaded. */
function arm(t: T.Texture, b: ImageBitmap, owner: Run) {
  t.image = b
  t.onUpdate = () => {
    t.onUpdate = null
    const { width, height } = b
    b.close()
    t.image = closed(t, owner, width, height)
  }
}
/**
 * True when the browser decodes a Blob to an ImageBitmap with the options honoured. Safari before 17 (every iOS
 * browser before iOS 17) and Firefox before 98 accept the call but ignore options such as imageOrientation without
 * throwing, so they keep the image path (the same gate as three's GLTFLoader). An unknown WebKit version counts as old.
 */
export function bitmapDecodes(ua: string) {
  const firefox = /Firefox\/(\d+)/.exec(ua)
  if (firefox) return Number(firefox[1]) >= 98
  if (/AppleWebKit/.test(ua) && !/Chrome|Android/.test(ua)) return Number(/(?:OS |Version\/)(\d+)/.exec(ua)?.[1] ?? 0) >= 17
  return true
}
/** Decode a file to an ImageBitmap with `bitmapOptions`; null where the image path is used (see `bitmapDecodes`). */
async function bitmap(file: Blob) {
  if (typeof createImageBitmap !== 'function' || !bitmapDecodes(typeof navigator === 'undefined' ? '' : navigator.userAgent)) return null
  try {
    return await createImageBitmap(file, bitmapOptions)
  } catch {
    return null
  }
}
function setup(t: T.Texture, color: boolean, repeat: boolean) {
  t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  t.needsUpdate = true
  return t
}
/** The old path, kept as the fallback: an image element decoded from the file, flipped by WebGL at upload. */
export async function imageTexture(file: Blob, color = true, repeat = false) {
  const image = new Image()
  const url = URL.createObjectURL(file)
  image.src = url
  try {
    await image.decode()
  } finally {
    URL.revokeObjectURL(url)
  }
  return setup(new T.Texture(image), color, repeat)
}
/**
 * A texture from a file for this run: an ImageBitmap (see `bitmapOptions`) closed after its upload, or the old
 * image path when createImageBitmap is missing, throws or is not trusted (see `bitmapDecodes`). A decode that lands
 * after its run ended closes the bitmap at once and gives an empty texture (the ended view never draws it).
 */
export async function fromBlob(file: Blob, color = true, repeat = false, owner = run) {
  const b = await bitmap(file)
  if (!b) return imageTexture(file, color, repeat)
  const t = new T.Texture()
  t.flipY = false
  if (owner.ended) {
    t.image = closed(t, owner, b.width, b.height)
    b.close()
    return setup(t, color, repeat)
  }
  arm(t, b, owner)
  owner.live.set(t, file)
  return setup(t, color, repeat)
}
/** A shipped image as a texture, decoded once per run from the page's download (faces etc. are shared, uploaded once). */
export function texture(name: string, color = true, repeat = false) {
  const owner = run
  let pending = owner.textures.get(name)
  if (!pending) {
    const made = blob(name).then((file) => fromBlob(file, color, repeat, owner))
    made.catch(() => owner.textures.get(name) === made && owner.textures.delete(name))
    owner.textures.set(name, (pending = made))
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
