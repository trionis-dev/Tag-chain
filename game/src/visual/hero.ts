import * as T from 'three'
import type { Design, Model, Pose, Tier } from '../look'
import type { Actor } from '../simulation'
import { action, tag } from '../skins/poses'
import type { Role } from '../types'
import { loadHuman, readyHuman, source, type Dye, type HumanName } from './mh'

export { heroesFor } from './tiers'
/** File of each role's hero. */
export const heroFile: Record<Role, HumanName> = { runner: 'mh-runner', chaser: 'mh-chaser' }
/**
 * Pose of a hero for one simulation state: the same states as the photo figures (skins/poses `action`), plus
 * the step phase taken from the distance run, so a planted foot stays where it landed.
 */
export function heroState(a: Actor, result: string | null | undefined, role: Role, stride: number) {
  const { pose, t } = action(a, result, role)
  return { pose, t, phase: (2 * Math.PI * Math.max(0, a.z)) / stride }
}
/** Soft contact patch under a figure (blob texture from light.ts); drawn after the ground, never writes depth. */
export function contactPatch(blob: T.Texture, size: number, opacity: number) {
  const m = new T.Mesh(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, color: 0x06080d, opacity }))
  m.position.y = 0.014
  m.renderOrder = 1
  return m
}
/** Opacity of a hero's contact patch with the feet down; it fades as the body rises. */
const contact = 0.85
type Human = Awaited<ReturnType<typeof loadHuman>>
/** Hero materials: skin and hair of the one skinned mesh, with their own reflection intensity. */
function materials(h: Human) {
  const out: T.MeshStandardMaterial[] = []
  h.root.traverse((n) => {
    if (n instanceof T.SkinnedMesh) for (const m of n.material as T.MeshStandardMaterial[]) out.push(m)
  })
  return out
}
/**
 * A loaded hero as a game Model: driven by simulation states through `update`, or by a pose and phase through
 * `animate` (title screen). `light` scales its image-based light with the place (tunnel dark, park bright) and is
 * the only lighting it adds: the street is not changed. No allocation per frame.
 */
export function heroModel(h: Human, role: Role, blob: T.Texture, env: T.Texture | null, speed: number) {
  const stride = h.stride(speed)
  const patch = contactPatch(blob, 0.95, contact)
  h.root.add(patch)
  const mats = materials(h)
  const base = mats.map((m) => m.envMapIntensity)
  for (const m of mats) m.envMap = env
  const slot = (parent: T.Object3D) => {
    const g = new T.Group()
    parent.add(g)
    return g
  }
  const slots = {
    head: slot(h.rig.head),
    torso: slot(h.rig.torso),
    feet: h.rig.legs.map((l) => slot(l.ankle)),
    fx: slot(h.root),
  }
  const lift = () => {
    const up = Math.max(0, h.rig.body.position.y - 0.94)
    patch.scale.setScalar(1 / (1 + up * 0.5))
    ;(patch.material as T.MeshBasicMaterial).opacity = contact / (1 + up)
  }
  const model: Model & { light(k: number): void; dispose(): void; triangles: number; materials: T.Material[] } = {
    root: h.root as T.Group,
    slots,
    triangles: h.triangles,
    materials: mats,
    animate(pose: Pose, phase: number, t: number) {
      h.animate(pose, phase, t, speed)
      lift()
    },
    update(a, _phase, blend, result, grab = 0) {
      const s = heroState(a, result, role, stride)
      h.animate(s.pose, s.phase, s.t, speed, blend)
      tag(h.rig, s.pose, grab, blend)
      if (a.hit) h.rig.body.rotation.z += 0.08 * Math.sin(a.hit)
      lift()
    },
    light(k: number) {
      for (let i = 0; i < mats.length; i++) mats[i].envMapIntensity = base[i] * k
    },
    dispose() {
      patch.geometry.dispose()
      ;(patch.material as T.Material).dispose()
      h.dispose()
    },
  }
  return model
}
export type Hero = ReturnType<typeof heroModel>
/**
 * Start downloading the hero files of a tier for this page (kept by mh.ts); later calls reuse the same download.
 * The files depend on the tier (medium: colour 1024, normals 512; max: 2048, 1024), so without one nothing starts:
 * `loadHeroes` fetches the same files for its tier.
 */
export function prefetchHeroes(tier?: Tier) {
  if (!tier || tier === 'lite') return
  for (const role of ['runner', 'chaser'] as const) source(heroFile[role], tier).catch(() => {})
}

/** The loading screen's head start: the heroes' files, decoded while the street loads, and the code that lights them. */
export function readyHeroes(tier: Tier) {
  for (const part of [readyHuman(heroFile.runner, tier), readyHuman(heroFile.chaser, tier), import('./light'), import('./particles')]) part.catch(() => {})
}

/** The colours a design's clothes bring; undefined for the usual ones, which are painted in the atlas. */
export function dyeOf(design?: Design): Dye | undefined {
  const colors = design?.equipment.filter(item => item.tint !== undefined)
  const dye: Dye | undefined = colors?.length ? Object.fromEntries(colors.map(item => [item.slot, item.tint])) : undefined
  // The dawn outfit fades from the shoulders to the hem and cuffs (main).
  const fade = design?.equipment.find(item => item.slot === 'outfit')?.fade
  return fade === undefined ? dye : { ...dye, fade }
}
/** Load both heroes for a tier, in the clothes of their designs. */
export async function loadHeroes(tier: Tier, blob: T.Texture, env: T.Texture | null, speeds: Record<Role, number>, designs?: Record<Role, Design>) {
  const [runner, chaser] = await Promise.all([
    loadHuman(heroFile.runner, 4, tier, tier === 'max', dyeOf(designs?.runner)),
    loadHuman(heroFile.chaser, 4, tier, tier === 'max', dyeOf(designs?.chaser)),
  ])
  return { runner: heroModel(runner, 'runner', blob, env, speeds.runner), chaser: heroModel(chaser, 'chaser', blob, env, speeds.chaser) }
}
