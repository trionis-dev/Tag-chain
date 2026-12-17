import type { FacadeKit } from './tiers'

/**
 * Grid of the facade atlas (skins/layout.json `facades`, 1024 px): four 512 px styles of three window columns each,
 * laid on the wall at 24 m of wall per unit of u (a 12 m block shows one style, `facade` in scenery.ts). Window and
 * shop-window centres sit at u = (2k + 1) / 12, k = 0..5, so 4 m apart, 2 m in from a style's edge. Heights are in
 * metres above the floor line of each 4 m storey, read from the atlas: sill 0.47 m, window head 3.6 m, window with
 * its surround 2 m wide; ground-floor shop windows 3.45 m wide with their head at 3.67 m.
 */
export const facadeGrid = { metresPerU: 24, storey: 4, sill: 0.47, head: 3.6, window: 2, shop: { width: 3.45, head: 3.67 } }
/** Atlas styles as [u0, v] of `facade`: plain white plaster, yellow arches, stained plaster, pink arches. */
export const facadeStyles = [
  [0, 0.5625],
  [0.5, 0.5625],
  [0, 0.125],
  [0.5, 0.125],
] as const
/** Ground-floor bay of each atlas window column k (style rows from the atlas): shop window, door or shutter. */
const bays: Record<number, string> = { 0.5625: 'wdwsdw', 0.125: 'wdswwd' }
/** Upper-floor columns with a balcony already painted on the wall (yellow style, middle window). */
const painted: Record<number, readonly number[]> = { 0.5625: [4], 0.125: [] }
/** Mean plaster colour of each style's wall (sampled from the atlas). */
const plaster = [0xd5ccbc, 0xc6ad83, 0xc6b7a3, 0xcaa890]

/**
 * Window columns of one facade quad starting at u0 and `span` metres long: o is the column centre in metres from the
 * quad's u0 end (the start of the block on the left side, its end on the right side, where `shopWall` turns the
 * picture), u its centre in the atlas, k its atlas column. Only whole windows (with surround) inside the quad.
 * The night windows can light the same cells from u.
 */
export function facadeWindows(u0: number, span: number) {
  const out: { o: number; u: number; k: number }[] = []
  for (let k = 0; k < 6; k++) {
    const u = (2 * k + 1) / 12,
      o = (u - u0) * facadeGrid.metresPerU
    if (o - facadeGrid.window / 2 >= -1e-6 && o + facadeGrid.window / 2 <= span + 1e-6) out.push({ o, u, k })
  }
  return out
}
/** Floor lines of the upper storeys of a wall of height h (the wall rises to the next whole storey) and its top. */
export function facadeFloors(h: number) {
  const top = Math.ceil(h / facadeGrid.storey) * facadeGrid.storey,
    floors: number[] = []
  for (let y = facadeGrid.storey; y < top; y += facadeGrid.storey) floors.push(y)
  return { floors, top }
}
const hash = (a: number, b: number, c: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}
/** Slight warm or cool cast per building, multiplied into the photo (white keeps the photo as it is). */
const casts = [0xffffff, 0xfff1e2, 0xf1f0fa, 0xf8f3e4, 0xeef3ec, 0xfde9e0]
/**
 * Look of one building (a 12 m facade block): atlas style, colour cast and a seeded roll for its pieces.
 * Deterministic from the route seed, the block (distance / 12) and the wall line x; a neighbour never repeats the
 * style it would have rolled itself.
 */
export function facadeLook(seed: number, block: number, x: number) {
  const side = Math.round(x * 4),
    roll = hash(seed, block, side),
    raw = (n: number) => hash(seed, n, side) % 4
  let style = raw(block)
  if (style === raw(block - 1)) style = (style + 1 + ((roll >>> 8) % 3)) % 4
  const [u0, v] = facadeStyles[style]
  return { style, u0, v, cast: casts[(roll >>> 4) % casts.length], roll }
}
/** One box of a facade: out from the wall plane towards the street (centre), y centre, o along the quad from its u0 end. */
export type FacadePiece = { out: number; y: number; o: number; depth: number; h: number; l: number; tint: number; tilt: number }
const mul = (a: number, b: number) => {
  let c = 0
  for (const s of [16, 8, 0]) c |= Math.min(255, Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255)) << s
  return c
}
const mix = (a: number, b: number, t: number) => {
  let c = 0
  for (const s of [16, 8, 0]) c |= Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s
  return c
}
/**
 * Depth pieces of one facade quad (block look `look`, `span` metres, wall height h), in the wall's own frame:
 * cornice and parapet (seeded height) along the top, chimneys or a roof box set back behind it, a raised attic over
 * the middle column, the string course over the ground floor, sills under the windows, a balcony (above head height),
 * an awning over a shop window. Every piece lines up with the atlas grid (`facadeWindows`, `facadeGrid`) and takes
 * the wall's plaster colour. `ground` false leaves the ground floor alone (it has its own shop fronts).
 */
export function facadePieces(kit: FacadeKit, look: ReturnType<typeof facadeLook>, span: number, h: number, ground = true) {
  const out: FacadePiece[] = []
  if (!kit.roofline || span < 2) return out
  const { roll } = look,
    r = (n: number) => ((roll >>> n) & 1023) / 1024,
    wall = mul(plaster[look.style], look.cast),
    // Darker than the photo's plaster: the lit boxes add their own sun on top and sky below.
    light = mix(wall, 0x000000, 0.16),
    dark = mix(wall, 0x000000, 0.3),
    // The roofline is seen from below against the sky and fades into the haze faster than the wall (full fog on
    // the props, half on the photo walls): darker still, so it reads as a shaded edge and not as a pale ghost.
    edge = mix(wall, 0x000000, 0.42),
    { floors, top } = facadeFloors(h),
    windows = facadeWindows(look.u0, span),
    g = facadeGrid
  const add = (out_: number, y: number, o: number, depth: number, hh: number, l: number, tint: number, tilt = 0) =>
    out.push({ out: out_, y, o, depth, h: hh, l, tint, tilt })
  // Roofline: a cornice that catches the sun on top and shades below, a parapet of one of four heights behind it.
  const parapet = [0.45, 0.8, 1.2, 1.7][(roll >>> 2) & 3]
  add(0.21, top + 0.16, span / 2, 0.42, 0.32, span, edge)
  add(-0.2, top + 0.32 + parapet / 2, span / 2, 0.3, parapet, span, edge)
  const middle = windows.find((w) => w.k % 3 === 1)
  if (middle && middle.o + 2.3 <= span && r(12) < kit.attic) {
    const rise = parapet + 1.3 + r(22) * 0.9
    add(-0.15, top + 0.32 + rise / 2, middle.o, 0.4, rise, 4.6, edge)
  }
  if (span >= 4 && r(14) < kit.roof) {
    // Chimneys of brick or plaster, or a low roof box, a few metres behind the wall line.
    const kind = (roll >>> 24) % 3,
      at = 1.2 + r(16) * Math.max(0, span - 2.4)
    const brick = [0x8a5a48, 0x7b6f66, 0x9a5f4a][(roll >>> 26) % 3]
    if (kind < 2) {
      const tall = 2.5 + r(18) * 1.1
      add(-1.6 - r(20) * 1.2, top + tall / 2, at, 0.75, tall, 0.95, brick)
      if (kind === 1 && span > 6) add(-2.4, top + tall / 2 - 0.3, Math.min(Math.max(at > span / 2 ? at - span / 2 : at + span / 2, 0.6), span - 0.6), 0.75, tall - 0.6, 0.95, brick)
    } else add(-3.6, top + 0.9, Math.min(Math.max(at, 1.7), span - 1.7), 3, 1.8, 3.4, mix(wall, 0x6e6c6a, 0.6))
  }
  // String course over the ground floor, on the painted line between the ground floor and the first storey.
  if (r(0) < kit.band) add(0.13, g.storey, span / 2, 0.26, 0.3, span, light)
  if (r(4) < kit.sills)
    for (const y of floors.slice(0, 2)) for (const w of windows) add(0.1, y + g.sill - 0.05, w.o, 0.2, 0.1, g.window + 0.1, light)
  if (r(6) < kit.balconies && floors.length > 1) {
    // One balcony on a storey above head height, under a window with none painted on the wall.
    const free = windows.filter((w) => !painted[look.v].includes(w.k))
    if (free.length) {
      const w = free[(roll >>> 9) % free.length],
        y = floors[1 + ((roll >>> 11) % (floors.length - 1))] + g.sill - 0.12
      add(0.37, y, w.o, 0.74, 0.14, g.window + 0.5, light)
      // A solid balustrade in the wall's plaster, a shade darker (an iron railing would need many bars).
      add(0.69, y + 0.52, w.o, 0.1, 0.9, g.window + 0.5, dark)
    }
  }
  if (ground && r(8) < kit.awnings) {
    // Awning over one shop window: canvas fixed above the window head, sloping down towards the street.
    const shops = windows.filter((w) => bays[look.v][w.k] === 'w')
    if (shops.length) {
      const w = shops[(roll >>> 13) % shops.length],
        a = 0.38,
        reach = 1.1
      add((reach / 2) * Math.cos(a), g.shop.head + 0.2 - (reach / 2) * Math.sin(a), w.o, reach, 0.05, g.shop.width + 0.2,
        [0x8e3b32, 0x2f5f52, 0x34496e, 0x6b5a3a][(roll >>> 28) & 3], a)
    }
  }
  return out
}

/**
 * Props above the ground floor are almost all facade pieces (and lamp heads): they take the same half haze as the
 * photo wall they sit on (scenery.ts `haze`), so far ledges and rooflines do not turn paler than their wall.
 * Chained after the material's earlier shader hooks; one program, no texture.
 */
export function highHaze(m: import('three').Material) {
  const setup = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey() + '-high-haze'
  m.customProgramCacheKey = () => key
  m.onBeforeCompile = (s, r) => {
    setup(s, r)
    const project = '#include <project_vertex>'
    s.vertexShader =
      'varying float propHeight;\n' +
      s.vertexShader.replace(
        project,
        project +
          '\n vec4 propAt=vec4(transformed,1.);\n #ifdef USE_INSTANCING\n propAt=instanceMatrix*propAt;\n #endif\n propHeight=(modelMatrix*propAt).y;',
      )
    s.fragmentShader =
      'varying float propHeight;\n' +
      s.fragmentShader.replace(
        '#include <fog_fragment>',
        '#ifdef USE_FOG\n #ifdef FOG_EXP2\n float hazeK=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);\n #else\n float hazeK=smoothstep(fogNear,fogFar,vFogDepth);\n #endif\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,hazeK*mix(1.,.5,smoothstep(3.4,3.9,propHeight)));\n#endif',
      )
  }
  m.needsUpdate = true
}
