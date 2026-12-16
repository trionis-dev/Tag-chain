import * as T from 'three'
import { length } from '../routes'
import { cullable } from './cull'
import { day } from './daytime'
import type { GroundKit } from './tiers'

/**
 * Detail on the open-air ground (street, turn, crossing, courtyard; medium and max): manhole covers, kerb drains,
 * repair patches, seams and cracks, oil stains, a worn band along the kerb, worn zebra paint, tyre marks through a
 * junction and shallow puddles. View layer only, seeded from the route seed and the section index (never random), so
 * a section always shows the same marks while it is in the window.
 *
 * All marks are flat quads of one instanced mesh, drawn procedurally (no texture, no loop) and blended as a 2x
 * modulate over what is already on screen: the asphalt keeps its own light, shade, sun and night, and a mark only
 * darkens it (or brightens a puddle after sunset). Marks fade out with distance, and thin lines with their pixel size,
 * so nothing shimmers far away.
 */

/** Kinds of mark (the shader's per-instance kind code is the index). */
export const markKinds = ['manhole', 'grate', 'patch', 'seam', 'stain', 'kerb', 'tyre', 'wear', 'puddle'] as const
export type MarkKind = (typeof markKinds)[number]
/**
 * One mark in the section's path frame: centre x (across) and d (along, absolute distance), width w across and length
 * l along before turning by `yaw`, height y over the floor, a seed (0..1) for its pattern and a tone (kind's own use:
 * a patch lighter (+) or darker (-), a seam's width 0..1, the kerb's side).
 */
export interface Mark {
  kind: MarkKind
  x: number
  d: number
  w: number
  l: number
  yaw: number
  y: number
  seed: number
  tone: number
}
/** What the placement needs of a section: index, type, a crossing's cross roads and a turn's van side street. */
export interface GroundSection {
  index: number
  kind: string
  /** Cross roads (absolute distance of each centre), crossing only. */
  roads?: number[]
  /** A turn's van side street: side (-1 or 1) and its distance. */
  van?: { side: number; z: number }
}

/** Half-width of the open-air carriageway and courtyard asphalt (scenery.ts `carriageway`). */
export const groundHalf = 5.6
/** Lane centres (config lane 2.4): oil drips there, manholes never sit in the middle of one. */
const lanes = [-2.4, 0, 2.4]
/** Cross road half-width, zebra gap and length, stop line offset (scenery.ts `crossHalf`, `zebraGap`, `zebraLength`). */
const cross = { half: 4, gap: 0.8, zebra: 3.5, stop: 1.3 }
/** Distance from a cross road's centre to the far side of the stop line: zebras and stop lines lie between the
 * cross road (`crossHalf`) and this, and general marks keep out of that band (the junction itself takes them). */
export const junctionReach = cross.half + cross.gap + cross.zebra + cross.stop + 0.4
/** Near side of the zebra band (a little inside the cross road). */
export const zebraFrom = cross.half + cross.gap - 0.3
/** Puddles keep their inner edge this far out: clear of the runner's path in an outer lane (centre 2.4). */
export const puddleFrom = 3
/** Floor heights: over the asphalt (0 to 0.006) and under the paint (0.02 to 0.03); over the zebra paint for wear. */
export const markHeight = 0.012
export const wearHeight = 0.034

/** Deterministic 0..1 numbers for a section of a route seed. */
export function groundHash(seed: number, index: number) {
  return (n: number) => {
    let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(n + 1, 0x27d4eb2f)
    h ^= h >>> 15
    h = Math.imul(h, 0x2c1b3c6d)
    h ^= h >>> 12
    h = Math.imul(h, 0x297a2d39)
    h ^= h >>> 15
    return (h >>> 0) / 4294967296
  }
}

/** Half extent across the path of a w x l mark turned by yaw. */
export function markReach(m: Pick<Mark, 'w' | 'l' | 'yaw'>) {
  return (Math.abs(Math.cos(m.yaw)) * m.w + Math.abs(Math.sin(m.yaw)) * m.l) / 2
}

/**
 * Marks of one section (absolute distances), deterministic for (seed, section, kit). Only street, turn, crossing and
 * courtyard sections get any. Everything stays on the asphalt; on a crossing the junction, zebras and stop lines are
 * kept clear except for worn zebra paint and tyre marks, which belong there.
 */
export function groundMarks(seed: number, s: GroundSection, kit: GroundKit): Mark[] {
  const marks: Mark[] = []
  const open = ['street', 'turn', 'crossing'].includes(s.kind),
    yard = s.kind === 'courtyard'
  if (s.index < 0 || (!open && !yard)) return marks
  const rnd = groundHash(seed, s.index),
    start = s.index * length,
    roads = s.kind === 'crossing' ? (s.roads ?? []) : []
  let n = 0
  const r = () => rnd(n++)
  const near = (d: number, reach: number) => roads.some((zc) => Math.abs(d - zc) < reach)
  /** A side street opens the kerb there (crossing roads both sides, a turn's van street one side). */
  const opening = (side: number, d: number) =>
    near(d, cross.half + 0.8) || (s.kind === 'turn' && !!s.van && s.van.side === side && Math.abs(d - s.van.z) < cross.half + 0.8)
  /** Whether a mark from d - along to d + along stays out of a crossing's zebras and stop lines. */
  const clear = (d: number, along: number) => !roads.some((zc) => Math.abs(d - zc) + along > zebraFrom && Math.abs(d - zc) - along < junctionReach)
  /** Keep a general mark inside the asphalt and out of a crossing's zebras and stop lines. */
  const add = (m: Mark) => {
    const across = markReach(m),
      along = (Math.abs(Math.sin(m.yaw)) * m.w + Math.abs(Math.cos(m.yaw)) * m.l) / 2
    if (Math.abs(m.x) + across > groundHalf - 0.08) return
    if (m.d - along < start + 0.5 || m.d + along > start + length - 0.5) return
    if (clear(m.d, along)) marks.push(m)
  }
  /** Spread k marks along the section, each in its own stretch, with jitter. */
  const spots = (k: number) => Array.from({ length: k }, (_, i) => start + 6 + ((i + 0.15 + r() * 0.7) * (length - 12)) / k)

  // Worn band along each kerb (also along the courtyard's kerbstone line), 6 m pieces.
  if (kit.kerb)
    for (const e of [-1, 1])
      for (let j = 0; j < length; j += 6) {
        const d = start + j + 3
        if (opening(e, d - 3) || opening(e, d + 3) || !clear(d, 3)) continue
        marks.push({ kind: 'kerb', x: e * (groundHalf - 0.5), d, w: 1, l: 6, yaw: 0, y: markHeight, seed: r(), tone: e })
      }
  // Drain grates at the kerb (open air), or one yard drain away from the houses.
  if (open)
    for (const e of [-1, 1])
      for (let j = 12; j < length - 6; j += 18) {
        const pick = r(),
          d = start + j + (r() - 0.5) * 4
        if (pick >= kit.grates || opening(e, d) || !clear(d, 0.43)) continue
        marks.push({ kind: 'grate', x: e * (groundHalf - 0.3), d, w: 0.42, l: 0.86, yaw: 0, y: markHeight, seed: r(), tone: 0 })
      }
  else if (kit.grates > 0) add({ kind: 'grate', x: (r() < 0.5 ? -1 : 1) * (1.4 + r() * 2), d: start + 30 + r() * 48, w: 0.6, l: 0.6, yaw: 0, y: markHeight, seed: r(), tone: 0 })
  // Manhole covers: on a lane line or beside the outer lanes, never in the middle of a lane.
  for (const d of spots(yard ? Math.min(1, kit.manholes) : kit.manholes)) {
    const x = [-3.6, -1.2, 1.2, 3.6][Math.floor(r() * 4)]
    add({ kind: 'manhole', x, d, w: 0.78, l: 0.78, yaw: 0, y: markHeight, seed: r(), tone: 0 })
  }
  // Repair patches: rectangles of slightly lighter or darker asphalt, and every third a long dark trench strip
  // (a pipe or cable dug in along the road).
  for (const [i, d] of spots(yard ? Math.max(0, kit.patches - 1) : kit.patches).entries()) {
    const trench = i % 3 === 1,
      w = trench ? 0.7 + r() * 0.4 : 0.8 + r() * 1.9,
      l = trench ? 6 + r() * 7 : 1.2 + r() * 3,
      x = (r() * 2 - 1) * (groundHalf - 0.3 - w / 2)
    add({ kind: 'patch', x, d, w, l, yaw: (r() - 0.5) * 0.06, y: markHeight, seed: r(), tone: trench || r() < 0.6 ? -1 : 1 })
  }
  // Seams and cracks: long along the road (a repair seam or a crack), the odd one across it.
  for (const d of spots(yard ? Math.ceil(kit.seams / 2) : kit.seams)) {
    const across = r() < 0.3,
      l = across ? 1.6 + r() * 2.2 : 3 + r() * 4,
      x = across ? (r() * 2 - 1) * 2.6 : (r() * 2 - 1) * 4.2
    add({ kind: 'seam', x, d, w: 0.5, l, yaw: across ? Math.PI / 2 + (r() - 0.5) * 0.3 : (r() - 0.5) * 0.12, y: markHeight, seed: r(), tone: r() })
  }
  // Oil stains, where cars drive: around the lane centres.
  for (const d of spots(yard ? Math.min(1, kit.stains) : kit.stains)) {
    const size = 0.5 + r() * 0.7
    add({ kind: 'stain', x: lanes[Math.floor(r() * 3)] + (r() - 0.5) * 0.6, d, w: size, l: size * (1 + r() * 0.6), yaw: r() * 3, y: markHeight, seed: r(), tone: 0 })
  }
  // Shallow puddles where water gathers along the kerb, out of the lanes the runner uses, in the gaps between the
  // parked cars' slots (scenery.ts `kerbCars`: slots every 18 m from 6 m; anywhere along the yard).
  for (const d of spots(kit.puddles)) {
    const w = 0.9 + r() * 0.9,
      l = 1.4 + r() * 1.6,
      yaw = (r() - 0.5) * 0.4,
      side = r() < 0.5 ? -1 : 1,
      reach = markReach({ w, l, yaw }),
      x = side * (puddleFrom + reach + r() * Math.max(0, groundHalf - 0.25 - puddleFrom - 2 * reach)),
      gap = start + 15 + Math.min(4, Math.max(0, Math.round((d - start - 15) / 18))) * 18 + (r() - 0.5) * 4
    add({ kind: 'puddle', x, d: yard ? d : gap, w, l, yaw, y: markHeight, seed: r(), tone: 0 })
  }
  for (const zc of roads) {
    // Worn zebra paint: a share of bars (the bar's own footprint, over the paint).
    if (kit.wear > 0)
      for (const e of [-1, 1]) {
        const a = zc + e * (cross.half + cross.gap),
          b = zc + e * (cross.half + cross.gap + cross.zebra)
        for (let x = 0.6 - groundHalf; x + 0.5 <= groundHalf - 0.5; x += 1)
          if (r() < kit.wear) marks.push({ kind: 'wear', x: x + 0.25, d: (a + b) / 2, w: 0.5, l: cross.zebra, yaw: 0, y: wearHeight, seed: r(), tone: 0 })
      }
    if (kit.tyres) {
      // Tyre marks of the cross traffic through the junction (wheel tracks along the cross road) ...
      for (const e of [-1, 1]) {
        const c = zc + e * (1.7 + (r() - 0.5) * 0.5)
        marks.push({ kind: 'tyre', x: (r() - 0.5) * 2, d: c, w: 2.1, l: 2 * groundHalf - 1, yaw: Math.PI / 2, y: markHeight, seed: r(), tone: 0 })
        // The dark drip line down the middle of each cross lane.
        marks.push({ kind: 'stain', x: (r() - 0.5) * 2, d: c, w: 0.55, l: 2 * groundHalf - 2, yaw: Math.PI / 2, y: markHeight, seed: r(), tone: 1 })
      }
      // ... and the dark band of the cars that wait at each stop line, in two of the lanes.
      for (const e of [-1, 1]) {
        const skip = Math.floor(r() * 3)
        for (const [k, x] of lanes.entries())
          if (k !== skip)
            add({ kind: 'stain', x: x + (r() - 0.5) * 0.3, d: zc + e * (junctionReach + 1.6), w: 0.7, l: 2.6, yaw: 0, y: markHeight, seed: r(), tone: 1 })
      }
    }
  }
  return marks
}

/** Most marks the window of three sections can hold (measured well under this; the rest are dropped). */
export const markCapacity = 480

/**
 * The marks mesh: one instanced quad, one draw call, culled per instance like the other instanced subsystems. `lay`
 * places a section's marks through the path frame of the current build; `clear` starts a new build.
 */
export function groundDecals() {
  const geometry = new T.PlaneGeometry(1, 1)
  geometry.rotateX(-Math.PI / 2)
  const code = new T.InstancedBufferAttribute(new Float32Array(markCapacity * 4), 4)
  geometry.setAttribute('mark', code)
  const material = new T.ShaderMaterial({
    uniforms: { dayGlow: day.glow, dayLamp: day.lamp },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.DstColorFactor,
    blendDst: T.SrcColorFactor,
  })
  material.name = 'ground-marks'
  const mesh = new T.InstancedMesh(geometry, material, markCapacity)
  mesh.name = 'ground-marks'
  mesh.frustumCulled = false
  mesh.count = 0
  cullable([mesh])
  const dummy = new T.Object3D()
  let count = 0
  return {
    mesh,
    clear() {
      count = 0
      mesh.count = 0
    },
    lay(marks: Mark[], path: (x: number, d: number) => { x: number; z: number; yaw: number }) {
      for (const m of marks) {
        if (count >= markCapacity) break
        const p = path(m.x, m.d)
        dummy.position.set(p.x, m.y, p.z)
        dummy.rotation.set(0, p.yaw + m.yaw, 0)
        dummy.scale.set(m.w, 1, m.l)
        dummy.updateMatrix()
        mesh.setMatrixAt(count, dummy.matrix)
        code.setXYZW(count++, markKinds.indexOf(m.kind), m.seed, m.tone, 0)
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      code.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}

const vertexShader = `
attribute vec4 mark;
varying vec4 vMark;
varying vec2 vP;
varying vec2 vSize;
varying vec2 vWorld;
varying float vFade;
void main(){
  vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
  vSize=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
  vP=(uv-.5)*vSize;
  vMark=mark;
  vWorld=w.xz;
  vec4 v=viewMatrix*w;
  vFade=1.-smoothstep(18.,42.,-v.z);
  gl_Position=projectionMatrix*v;
}`

// Output m/2 under the blend dst*src + src*dst: the floor times m (1 leaves it as it is).
const fragmentShader = `
uniform float dayGlow;
uniform vec3 dayLamp;
varying vec4 vMark;
varying vec2 vP;
varying vec2 vSize;
varying vec2 vWorld;
varying float vFade;
float gh(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(gh(i),gh(i+vec2(1.,0.)),f.x),mix(gh(i+vec2(0.,1.)),gh(i+1.),f.x),f.y);}
void main(){
  float k=vMark.x,s=vMark.y,tone=vMark.z;
  vec2 p=vP,h=vSize*.5;
  // Metres per pixel: fine patterns give way to their average before they could shimmer.
  float px=max(fwidth(p.x),fwidth(p.y))+1e-4;
  float fine=1.-smoothstep(.01,.03,px);
  float n=gn(vWorld*2.7+s*17.);
  float edge=min(h.x-abs(p.x),h.y-abs(p.y));
  vec3 m=vec3(1.);
  if(k<.5){
    // Manhole: dark rim, a cast lid with a faint cross-hatch, a lighter ring of worn asphalt around it.
    float r=length(p)/h.x,aa=1.5*px/h.x;
    float disc=1.-smoothstep(1.-aa,1.,r);
    float rim=disc*smoothstep(.82-aa,.82,r);
    float hatch=mix(.5,step(.5,fract((p.x+p.y)*6.)),fine);
    m=vec3(1.-.3*rim-(disc-rim)*(.12+.1*hatch));
    m*=1.+.06*smoothstep(1.,1.06,r)*(1.-smoothstep(1.12,1.24,r));
  } else if(k<1.5){
    // Drain grate: frame and dark slots across its length.
    float inside=smoothstep(0.,px,edge),frame=inside*(1.-smoothstep(.045,.045+px,edge));
    float slot=mix(.55,smoothstep(.45-px*6.,.45+px*6.,abs(fract(p.y/.085)*2.-1.)),fine);
    m=vec3(1.-inside*(.1+.12*frame+.32*slot*(1.-frame)));
  } else if(k<2.5){
    // Repair patch: a slightly different tone with a wobbly sealed edge.
    float e=edge+(gn(vWorld*1.7+s*9.)-.5)*.16;
    float inside=smoothstep(0.,1.5*px,e),seam=inside*(1.-smoothstep(.03,.03+1.5*px,e));
    m=vec3(1.+tone*.13*inside*(.75+.5*n)-.2*seam);
  } else if(k<3.5){
    // Seam or crack: a wandering line; thinner than a pixel it widens and fades instead of flickering.
    float c=(gn(vec2(p.y*.7,s*40.))-.5)*h.x*1.1+(gn(vec2(p.y*5.,s*40.+7.))-.5)*.06;
    float wid=mix(.014,.04,tone),lw=max(wid,px*.8);
    float cover=(1.-smoothstep(lw,lw+px,abs(p.x-c)))*(wid/lw)*smoothstep(0.,.8,h.y-abs(p.y));
    m=vec3(1.-mix(.42,.34,tone)*cover);
  } else if(k<4.5){
    // Oil stain: a soft irregular blot (tone 1: the long band before a stop line).
    float r=length(p/h)+(gn(vWorld*2.3+s*5.)-.5)*mix(.5,.3,tone);
    m=vec3(1.-mix(.3,.2,tone)*(1.-smoothstep(.3,1.,r))*(.7+.3*n));
  } else if(k<5.5){
    // Worn band at the kerb (tone: the kerb's side): grime gathering towards the kerb, patchy along it.
    float t=clamp(.5+tone*p.x/vSize.x,0.,1.);
    m=vec3(1.-.38*t*t*(.45+.55*gn(vWorld*vec2(1.6,.5)+s)));
  } else if(k<6.5){
    // Tyre marks: two wheel tracks along the length, patchy, fading at the ends.
    float b=1.-smoothstep(.07,.15+px,abs(abs(p.x)-.78));
    m=vec3(1.-.26*b*smoothstep(0.,2.5,h.y-abs(p.y))*(.35+.65*gn(vec2(p.y*.5,s*9.))));
  } else if(k<7.5){
    // Worn zebra paint: grimy ragged edges, chipped spots and a dull wheel track.
    // Fine grain (two octaves), fading to its average with distance; worn most in the wheel tracks.
    float grain=mix(.5,gn(vWorld*vec2(9.,14.)+s*3.),fine);
    float rag=1.-smoothstep(0.,.05,edge+(grain-.5)*.05);
    float track=smoothstep(.35,.8,gn(vec2(vWorld.x*.9,s*11.)));
    float worn=clamp(track*(.7+.6*grain)*.7,0.,1.);
    m=vec3(1.-.2*max(rag*.8,worn)-.03)*vec3(1.,.97,.93);
  } else {
    // Puddle: a darker wet blot by day; after sunset it gives back the lamp light that falls on it.
    float r=length(p/h)+(gn(vWorld*1.6+s*3.)-.5)*.45;
    float a=1.-smoothstep(.5,.95,r);
    m=vec3(1.-.16*a)*mix(vec3(1.),vec3(2.,1.75,1.35),a*dayGlow*min(1.,.4+dot(dayLamp,vec3(.3))));
  }
  gl_FragColor=vec4(mix(vec3(1.),m,vFade)*.5,1.);
}`
