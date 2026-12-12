import * as T from 'three'
import { options } from '../tier'
import { texture } from './kit'
import { installGrade, skyColor, skyDome, skyline } from './atmosphere'

import type { StreetLook } from '../look'

/** Horizon haze; the fog colour and the base of the skyline paintings. */
const haze = 0xc4d0db
const sunAt = new T.Vector3(7, 12, 5)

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
      const dome = skyDome(sky)
      const paintings = skyline(skyMap)
      scene.add(dome, paintings)
      return {
        update(z, next, time, camera) {
          dome.position.copy(camera.position)
          paintings.position.set(camera.position.x, 0, camera.position.z)
        },
        dispose() {
          for (const t of all) t.dispose()
        },
      }
    },
  }
}
