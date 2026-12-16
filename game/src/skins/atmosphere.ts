import * as T from 'three'
import layout from './layout.json'
import { Mesher, uv } from './kit'
import { day } from '../visual/daytime'
import { skylineHead, skylineLights } from '../visual/night'

let graded = false
/**
 * Install the colour grade in three's custom tone-mapping slot: ACES filmic, then a little saturation,
 * warm highlights and cool shadows. Costs a few ALU ops in each lit fragment and no extra pass.
 */
export function installGrade() {
  if (graded) return
  graded = true
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 color ) {
      color = ACESFilmicToneMapping( color );
      float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
      color = mix( vec3( l ), color, 1.12 );
      color *= mix( vec3( 0.94, 0.99, 1.06 ), vec3( 1.05, 1.0, 0.93 ), smoothstep( 0.04, 0.55, l ) );
      return clamp( color, 0.0, 1.0 );
    }`,
  )
}
/** Paint a sphere's vertex colours from a function of the normalised height. */
function gradient(g: T.BufferGeometry, color: (y: number) => T.Color) {
  const p = g.getAttribute('position')
  const c = new Float32Array(p.count * 3)
  const r = g.boundingSphere?.radius ?? 1
  for (let i = 0; i < p.count; i++) color(p.getY(i) / r).toArray(c, i * 3)
  g.setAttribute('color', new T.BufferAttribute(c, 3))
  return g
}
/** Sky colour: haze at and below the horizon, deepening to the zenith. */
export function skyColor(haze: number, zenith: number) {
  const h = new T.Color(haze),
    z = new T.Color(zenith)
  return (y: number) => h.clone().lerp(z, Math.pow(Math.max(0, y), 0.55))
}
/** Small prefiltered environment from a sky gradient, a warm ground and a bright sun. */
export function environment(renderer: T.WebGLRenderer, sky: (y: number) => T.Color, sunAt: T.Vector3) {
  const scene = new T.Scene()
  const dome = new T.SphereGeometry(10, 24, 12)
  dome.computeBoundingSphere()
  const ground = new T.Color(0x6e675d)
  gradient(dome, (y) => (y < -0.05 ? ground.clone() : sky(y)))
  const sun = new T.Mesh(new T.SphereGeometry(0.9, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(0xfff0d2).multiplyScalar(14) }))
  sun.position.copy(sunAt).setLength(8)
  const domeMesh = new T.Mesh(dome, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true }))
  scene.add(domeMesh, sun)
  const pmrem = new T.PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.02, 0.1, 40, { size: 64 })
  pmrem.dispose()
  for (const m of [domeMesh, sun]) {
    m.geometry.dispose()
    ;(m.material as T.Material).dispose()
  }
  return target
}
/** Sky dome that follows the camera; drawn first, never writes depth. */
export function skyDome(sky: (y: number) => T.Color) {
  const g = new T.SphereGeometry(100, 32, 16)
  g.computeBoundingSphere()
  gradient(g, sky)
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }))
  mesh.renderOrder = -2
  mesh.frustumCulled = false
  // Tinted by the time of day (render.ts).
  mesh.name = 'sky'
  return mesh
}
/** Offsets along the width of the skyline layers (city, far, clouds) and their mirror (w: 1 or -1); see kyiv.ts. */
export const skylineShift = { value: new T.Vector4(0, 0, 0, 1) }
/** Matte-painting skyline: a far layer, the city layer and a cloud strip at both ends of the street, in one draw call. */
export function skyline(map: T.Texture) {
  const S = layout.skyline
  const m = new Mesher()
  const cards: [keyof typeof S, number, number, number][] = [
    ['clouds', 99, 170, 16],
    ['far', 97, 120, -1.5],
    ['city', 92, 96, -2],
  ]
  for (const dir of [-1, 1])
    for (const [name, dist, width, y0] of cards) {
      const r = uv(S[name] as number[], S.size)
      const [, , rw, rh] = S[name] as number[]
      const h = (width * rh) / rw,
        z = dir * dist,
        x = (-dir * width) / 2
      // Facing the street centre from either end.
      m.quad([-x, y0, z], [x, y0, z], [x, y0 + h, z], [-x, y0 + h, z], r)
    }
  const material = new T.MeshBasicMaterial({ map, transparent: true, fog: false, depthWrite: false, vertexColors: true, side: T.DoubleSide })
  // Each layer slides along its width by `skylineShift` (city, far, clouds; w mirrors), told apart by its distance;
  // after sunset a sprinkle of city lights (visual/night.ts), untouched by the sky tint of the time of day.
  material.customProgramCacheKey = () => 'skyline-night'
  material.onBeforeCompile = (s) => {
    s.uniforms.dayGlow = day.glow
    s.uniforms.skyShift = skylineShift
    s.vertexShader =
      'uniform vec4 skyShift;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
  #ifdef USE_MAP
    float skyLayer=abs(position.z);
    vMapUv.x=(vMapUv.x-.5)*skyShift.w+.5+(skyLayer>98. ? skyShift.z : skyLayer>94. ? skyShift.y : skyShift.x);
  #endif`,
      )
    s.fragmentShader =
      skylineHead +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        skylineLights + '\n  outgoingLight+=skyLights;\n  #include <opaque_fragment>',
      )
  }
  const mesh = new T.Mesh(m.build(), material)
  mesh.renderOrder = -1
  mesh.frustumCulled = false
  mesh.name = 'sky'
  return mesh
}
