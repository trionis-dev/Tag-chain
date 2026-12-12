import { batchRig } from './batch'
import { skull, faceMaterial, shirt, hand } from './anatomy'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import layout from './layout.json'
import { config } from '../config'
import { part, texture, uv, type UV } from './kit'
import { pose, action } from './poses'
import type { CharacterLook, Design, Model, Pose } from '../look'

const L = layout.people
type Key = Exclude<keyof typeof L, 'size'>
const reg = (k: Key) => uv(L[k], L.size)
/** Appearance switches of one role's photo look. */
interface Spec {
  atlas: string
  /** Trousers painted neutral and coloured by the character definition (cosmetic tints apply to all clothes). */
  neutral: boolean
  hood: boolean
  patch: boolean
  boots: boolean
}
/** Map a geometry's 0..1 uvs into an atlas rectangle (clamped, so pole vertices stay inside). */
function into(g: T.BufferGeometry, r: UV) {
  const a = g.getAttribute('uv')
  for (let i = 0; i < a.count; i++) {
    const u = Math.min(1, Math.max(0, a.getX(i))),
      v = Math.min(1, Math.max(0, a.getY(i)))
    a.setXY(i, r[0] + u * (r[2] - r[0]), r[1] + v * (r[3] - r[1]))
  }
  return g
}
function capsule(radius: number, length: number, r: UV, sx = 1, sz = 1) {
  return into(new T.CapsuleGeometry(radius, length, 2, 8), r).scale(sx, 1, sz)
}
function merge(parts: T.BufferGeometry[]) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))
  parts.forEach((p) => p.dispose())
  return g
}
let blob: T.Texture | undefined
/** Soft round contact shadow, drawn once in code. */
function shadowTexture() {
  if (blob) return blob
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  r.addColorStop(0, 'rgba(0,0,0,0.6)')
  r.addColorStop(0.55, 'rgba(0,0,0,0.3)')
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  blob = new T.CanvasTexture(c)
  return blob
}
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
/** Build one character: rigid textured segments on a pivot hierarchy, animated in code. */
function build(
  parent: T.Object3D,
  design: Design,
  spec: Spec,
  map: T.Texture | null,
  faces: T.Texture | null,
  cloth: T.Texture | null,
): Model {
  const { character: c, equipment } = design
  const tint = (slot: string) => equipment.find((i) => i.slot === slot)?.tint
  const make = (color: number, _roughness = 0.9, side: T.Side = T.FrontSide) =>
    new T.MeshLambertMaterial({ map, color, side })
  const skin = make(map ? 0xffffff : 0xe6a57c, 0.6),
    outfit = make(tint('outfit') ?? (map ? 0xffffff : c.jacket)),
    pants = make(spec.neutral || !map ? c.pants : 0xffffff),
    cap = make(tint('cap') ?? (map ? 0xffffff : c.hat), 0.9, T.DoubleSide),
    shoes = make(tint('shoes') ?? (map ? 0xffffff : 0x202231), 0.7)
  if (spec.hood && !tint('outfit')) outfit.emissive.setHex(0x113663)
  const root = group(parent)
  const body = group(root, 0, 0.94)
  const add = (g: T.BufferGeometry, m: T.Material, at: T.Object3D) => at.add(new T.Mesh(g, m))
  add(capsule(0.15, 0.1, reg('pelvis'), 1.15, 0.78).translate(0, 0.02, 0), pants, body)
  const torso = group(body, 0, 0.04)
  const fabric = new T.MeshLambertMaterial({ map: cloth, color: tint('outfit') ?? (map ? 0xffffff : c.jacket) })
  add(shirt(spec.patch), fabric, torso)
  const head = group(torso, 0, 0.62)
  add(capsule(0.065, 0.092, reg('skin')).translate(0, 0.045, 0), skin, head)
  // Lit relief head; the portrait fades into its own cheek tone (see faceMaterial), lite keeps plain skin.
  const face = faces ? faceMaterial(faces, [spec.patch ? 1 : 0, 2]) : make(0xe6a57c)
  add(skull().scale(0.221, 0.28, 0.238).translate(0, 0.158, -0.013), face, head)
  const hair = new T.MeshLambertMaterial({ color: 0x372721 })
  add(new T.SphereGeometry(1, 10, 7).scale(0.113, 0.124, 0.092).translate(0, 0.179, 0.037), hair, head)
  for (const s of [-1, 1])
    add(
      into(new T.SphereGeometry(0.024, 6, 4), reg('skin'))
        .scale(0.54, 1.42, 0.83)
        .translate(s * 0.103, 0.148, -0.007),
      skin,
      head,
    )
  if (!faces) for (const s of [-1, 1]) add(new T.SphereGeometry(0.012, 5, 4).translate(s * 0.044, 0.165, -0.123), hair, head)
  if (spec.hood)
    add(
      capsule(0.086, 0.19, reg('sleeve'))
        .rotateZ(Math.PI / 2)
        .translate(0, 0.52, 0.133),
      outfit,
      torso,
    )
  const crown = into(new T.SphereGeometry(0.122, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), reg('cap'))
  crown.scale(1.02, spec.boots ? 0.62 : 0.8, 1.06).translate(0, 0.228, 0)
  const brim = into(new T.CircleGeometry(0.1, 14, 0, Math.PI), reg('brim')).rotateX(-Math.PI / 2 + 0.12)
  add(merge([crown, brim.scale(1.15, 1, 0.95).translate(0, 0.225, -0.095)]), cap, head)
  const sleeve = reg('sleeve'),
    leg = reg('pants')
  const arms = [-1, 1].map((s) => {
    const shoulder = group(torso, s * 0.211, 0.544)
    const upper = [capsule(0.085, 0.2, part(sleeve, 0, 0.5, 1, 1)).translate(0, -0.13, 0)]
    if (spec.patch)
      upper.push(
        into(new T.PlaneGeometry(0.065, 0.065), reg('patch'))
          .rotateY((s * Math.PI) / 2)
          .translate(s * 0.061, -0.08, 0),
      )
    add(merge(upper), outfit, shoulder)
    const elbow = group(shoulder, 0, -0.28)
    add(capsule(0.068, 0.194, part(sleeve, 0, 0, 1, 0.5)).translate(0, -0.12, 0), outfit, elbow)
    add(into(hand(s), reg('skin')).translate(0, -0.28, 0), skin, elbow)
    return { shoulder, elbow }
  })
  const legs = [-1, 1].map((s) => {
    const hip = group(body, s * 0.1, 0)
    add(capsule(0.09, 0.31, part(leg, 0, 0.5, 1, 1)).translate(0, -0.22, 0), pants, hip)
    const knee = group(hip, 0, -0.45)
    add(capsule(0.072, 0.32, part(leg, 0, 0, 1, 0.5)).translate(0, -0.2, 0), pants, knee)
    const ankle = group(knee, 0, -0.44)
    const foot = [
      capsule(0.068, 0.16, reg('shoe'), 1, spec.boots ? 0.95 : 0.85)
        .rotateX(Math.PI / 2)
        .translate(0, 0.0, -0.05),
    ]
    if (spec.boots) foot.push(capsule(0.064, 0.08, reg('shoe')).translate(0, 0.08, 0))
    add(merge(foot), shoes, ankle)
    return { hip, knee, ankle }
  })
  batchRig(root, map)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, color: 0x1c2230 }),
  )
  shadow.position.y = 0.012
  shadow.renderOrder = 1
  root.add(shadow)
  const rig = { body, torso, head, arms, legs }
  function animate(p: Pose, phase: number, t: number) {
    pose(rig, p, phase, t)
    const lift = Math.max(0, body.position.y - 0.94)
    shadow.scale.setScalar(0.85 / (1 + lift * 0.5))
    ;(shadow.material as T.MeshBasicMaterial).opacity = 1 / (1 + lift)
  }
  function update(a: Parameters<Model['update']>[0], phase: number, blend: number, result?: string | null) {
    root.position.x += (a.lane * config.lane - root.position.x) * blend
    root.position.z = -a.z
    const anim = action(a, result, c.id)
    animate(anim.pose, phase, anim.t)
    if (a.hit) body.rotation.z += 0.08 * Math.sin(a.hit)
  }
  const slots = { head, torso, feet: legs.map((l) => l.hip), fx: group(body) }
  return { root, slots, animate, update }
}
async function look(spec: Spec): Promise<CharacterLook> {
  const [map, faces, cloth] = await Promise.all([texture(spec.atlas), texture('faces'), texture('cloth')])
  map.anisotropy = 2
  return {
    build: (parent, design) => build(parent, design, spec, map, faces, cloth),
    dispose: () => {
      map.dispose()
      cloth.dispose()
      faces.dispose()
    },
  }
}
/** Runner photo look: hoodie, jeans, cap and trainers. */
export const runner = () => look({ atlas: 'runner', neutral: true, hood: true, patch: false, boots: false })
/** Chaser photo look: stylised pixel-pattern uniform, patrol cap, boots and the small sleeve patch. */
export const chaser = () => look({ atlas: 'chaser', neutral: false, hood: false, patch: true, boots: true })

/** Same pivots and silhouettes without image downloads. */
export function flat(scene: T.Scene, d: Design) {
  const patch = d.character.pixel
  return build(scene, d, { atlas: '', patch, boots: patch, hood: !patch, neutral: true }, null, null, null)
}
