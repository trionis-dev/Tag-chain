import * as T from 'three'
import { options } from '../tier'
import { texture } from './kit'
import { installGrade, skyColor, skyDome, skyline, skylineShift } from './atmosphere'
import { length } from '../routes'

import type { StreetLook } from '../look'

/** Horizon haze; the fog colour and the base of the skyline paintings. */
const haze = 0xc4d0db
const sunAt = new T.Vector3(7, 12, 5)
/**
 * Skyline slide per metre run (city, far, clouds): one painting width every 1.1 km for the city, slower behind it, so
 * the far city drifts a little like parallax and no two streets close on the same picture. A fresh offset and mirror
 * per section is taken only while the painting is out of view (the camera looking sideways at the end of a turn).
 */
export const skylineRate = [1 / 1100, 1 / 2200, 1 / 3300]
/** Painting offsets (0..2 of the mirrored repeat) and mirror of a section, from its index. */
export function skylineSeed(section: number) {
  const h = Math.imul(section + 1, 0x9e3779b1) >>> 0,
    k = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0
  return { city: (k & 1023) / 512, far: ((k >>> 10) & 1023) / 512, clouds: ((k >>> 20) & 1023) / 512, mirror: (k >>> 30) & 1 ? -1 : 1 }
}

/** Download the Kyiv day textures and return the street look built from them. */
export async function load(): Promise<StreetLook> {
  const [asphalt, paving, facadeMap, skyMap, cash, cast, faces] = await Promise.all([
    texture('asphalt', true, true),

    texture('paving', true, true),

    texture('facades'),

    texture('skyline'),
    texture('cash'),
    texture('cast'),
    texture('faces'),
  ])
  const all = [asphalt, paving, facadeMap, skyMap, cash, cast, faces]
  return {
    async extras(this: StreetLook) {
      this.normal = await texture('asphalt_n', false, true)
      this.tiles = await texture('paving_n', false, true)
    },
    cash,
    cast,
    faces,
    asphalt,
    paving,
    facades: facadeMap,
    detail: (name) => texture(name),
    build(scene, renderer, _theme, items, tier) {
      installGrade()
      const anisotropy = Math.min(
        options(tier, 1).anisotropy,
        renderer.capabilities.getMaxAnisotropy(),
        tier === 'max' ? 2 : 1,
      )
      for (const t of all) t.anisotropy = t === skyMap ? 1 : anisotropy
      renderer.toneMapping = T.CustomToneMapping
      renderer.toneMappingExposure = 1.12
      const sky = skyColor(haze, 0x5a8fd6)
      scene.fog = new T.Fog(haze, 22, tier === 'max' ? 104 : 78)
      const sun = new T.DirectionalLight(0xfff0da, 2.6)
      sun.position.copy(sunAt)
      scene.add(sun)
      // The painting slides along its width (atmosphere.ts): mirrored repeat continues it without a seam.
      if (skyMap.wrapS !== T.MirroredRepeatWrapping) {
        skyMap.wrapS = T.MirroredRepeatWrapping
        skyMap.needsUpdate = true
      }
      const dome = skyDome(sky)
      const paintings = skyline(skyMap)
      scene.add(dome, paintings)
      const view = new T.Vector3()
      let seeded = -1,
        seed = skylineSeed(0)
      return {
        update(z, next, time, camera) {
          dome.position.copy(camera.position)
          paintings.position.set(camera.position.x, 0, camera.position.z)
          // The paintings face along z: looking along x (the end of a bend, before the path frame turns back) none
          // is in view, so a new section's picture is taken there and never seen to jump.
          const section = Math.floor(Math.max(0, z) / length)
          camera.getWorldDirection(view)
          if (seeded < 0 || (section !== seeded && Math.abs(view.z) < 0.2)) {
            seeded = section
            seed = skylineSeed(section)
          }
          const d = Math.max(0, z)
          skylineShift.value.set(
            (seed.city + d * skylineRate[0]) % 2,
            (seed.far + d * skylineRate[1]) % 2,
            (seed.clouds + d * skylineRate[2]) % 2,
            seed.mirror,
          )
        },
        dispose() {
          for (const t of all) t.dispose()
        },
      }
    },
  }
}
