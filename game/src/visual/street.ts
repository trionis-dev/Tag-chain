import * as T from 'three'
import { day } from './daytime'

const white = new T.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1)
white.needsUpdate = true
/** Single-channel sunlight shared by actors and ground. */
export const shade = {
  map: { value: white as T.Texture },
  box: { value: new T.Vector3() },
  reset() {
    this.map.value = white
  },
}

/** Uniform declarations of `day` for a shader stage. */
export const dayUniforms = 'uniform vec3 dayFill; uniform vec3 daySun; uniform vec3 dayLamp;\n'
/** Add the `day` uniforms to a shader. */
export function dayInto(s: { uniforms: Record<string, T.IUniform> }) {
  s.uniforms.dayFill = day.fill
  s.uniforms.daySun = day.sun
  s.uniforms.dayLamp = day.lamp
}

/** Write only the direct sunlight fraction into the red receiver target. */
export function receiver() {
  const material = new T.ShadowMaterial({ transparent: false, toneMapped: false, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
      'gl_FragColor = vec4(getShadowMask(),0.,0.,1.);',
    )
  }
  return material
}

/** Dry aggregate with a single sunlight fetch. Filter out coarse paving grain in close views. */
export function ground(map: T.Texture, paving: boolean, shaded = true) {
  const m = new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide })
  m.name = paving ? 'paving' : 'road'
  m.customProgramCacheKey = () => m.name + shaded
  m.onBeforeCompile = (s) => {
    dayInto(s)
    s.uniforms.streetMap = shade.map
    s.uniforms.streetBox = shade.box
    s.vertexShader =
      'varying highp vec2 vStreet; uniform vec3 streetBox;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
    #include <project_vertex>
    vec2 world=(modelMatrix*vec4(transformed,1.)).xz;
    vStreet=.5+(world-streetBox.xy)*vec2(1.,-1.)*streetBox.z;`,
      )
    s.fragmentShader =
      'varying highp vec2 vStreet; uniform sampler2D streetMap;\n' +
      dayUniforms +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
    mediump float sun=${shaded ? 'texture2D(streetMap,vStreet).r' : '1.'};
    ${drySurface(paving)}`,
      )
  }
  return m
}

export const facadeKey = 2.7 / Math.PI
const fill = [0.34, 0.33, 0.33]
export const facadeFill = 'vec3(' + fill.join(',') + ')'

/** Project the facing roof line onto the opposite shop fronts at load time. The central crossing is straight. */
export function facade(g: T.BufferGeometry, map: T.Texture, sun: T.Vector3) {
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    c = g.getAttribute('color').clone()
  const roofs = new Map<number, number>()
  for (let i = 0; i < p.count; i += 4) {
    if (p.getX(i) !== -8.5 || p.getX(i + 1) !== -8.5) continue
    const lo = Math.min(p.getZ(i), p.getZ(i + 1)),
      hi = Math.max(p.getZ(i), p.getZ(i + 1))
    for (let z = Math.floor(lo); z < hi; z++) roofs.set(z, Math.max(roofs.get(z) ?? 0, p.getY(i + 2)))
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    const facing = Math.abs(n.getX(i)) > 0.99 ? -Math.sign(x) * sun.x : Math.abs(n.getZ(i) * sun.z)
    const t = (-8.5 - x) / sun.x
    const blocked = x === 8.5 && (roofs.get(Math.floor(z + sun.z * t)) ?? 0) > p.getY(i) + sun.y * t
    const key = blocked ? 0 : Math.max(0, facing) * facadeKey
    c.setXYZ(i, c.getX(i) * (fill[0] + key), c.getY(i) * (fill[1] + 0.745 * key), c.getZ(i) * (fill[2] + 0.456 * key))
  }
  g.setAttribute('streetTint', c)
  const m = new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide })
  // Side streets expose the reverse of a wall through gaps. Keep those faces for the bake only.
  m.side = T.FrontSide
  m.shadowSide = T.DoubleSide
  m.name = 'facade'
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 streetTint;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor=streetTint;')
    s.fragmentShader = '#define streetFacade\n' + s.fragmentShader
  }
  return m
}

/** Preserve the material's own shader hooks. Only the direct sun is occluded, never sky fill or emission. */
export function streetShade(scene: T.Scene) {
  const seen = new Set<T.Material>()
  scene.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    if (Array.isArray(n.material)) n.material.forEach(attach)
    else attach(n.material)
  })
  function attach(m: T.Material) {
    if (!(m instanceof T.MeshStandardMaterial) || seen.has(m)) return
    seen.add(m)
    const setup = m.onBeforeCompile.bind(m),
      key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-baked'
    m.onBeforeCompile = (s, r) => {
      setup(s, r)
      s.uniforms.streetShade = shade.map
      s.uniforms.streetBox = shade.box
      s.vertexShader =
        'varying float sunAccess; uniform sampler2D streetShade; uniform vec3 streetBox;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `
       #include <project_vertex>
       vec2 baseXZ=(modelMatrix*vec4(transformed,1.)).xz;
       sunAccess=texture2D(streetShade,.5+(baseXZ-streetBox.xy)*vec2(1.,-1.)*streetBox.z).r;`,
        )
      directShade(s)
    }
  }
}

/**
 * Floor light: fill and direct light scaled by the time of day. `sun` is the tile's light share: the sun by day, the
 * lamp pools after sunset (see tiles.ts), when daySun is zero and dayLamp lights them.
 */
export function drySurface(paving: boolean, sampled = false, lit = false) {
  // A floor lit by the scene lights as well (max: normal-mapped road and paving) takes their colour from those lights
  // and keeps only the sun's strength here, so the time of day is not applied twice.
  const fill = lit ? '' : '*dayFill',
    sun = lit ? '*dot(daySun,vec3(.2126,.7152,.0722))' : '*daySun'
  return `    ${paving ? 'float streetPaving=max(1.7,log2(max(length(dFdx(vMapUv)),length(dFdy(vMapUv)))*512.));' : ''}
    ${sampled && !paving ? '' : "diffuseColor*=" + (paving ? 'textureLod(map,vMapUv,streetPaving)' : 'texture2D(map,vMapUv)') + ';'}
    diffuseColor.rgb*=vec3(.45,.49,.56)${fill}+sun*(vec3(.34,.25,.15)${sun}+dayLamp${lit ? '*1.6' : ''});
    diffuseColor.rgb+=vec3(.035,.039,.049)${fill}+sun*(vec3(.105,.078,.05)${sun}+dayLamp*.3);`
}

// Wet asphalt, kept off this string when the uniform is 0: `mix` with 1 and adds times `wetHere` are the dry colour.
// Darken toward a cooler albedo (not a black road). Medium has no roughness, so a small sheen stands in for it.
const wetDark = [0.55, 0.58, 0.64]
const wetSheenK = [0.04, 0.045, 0.05]
/** Phong highlight tightness at full wet. Higher is smoother. 1 leaves today's shininess. */
const wetShine = 2.2
/** Phong specular strength at full wet. The material's specular colour is already dark, so this stays modest. */
const wetSpec = 1.45
/** Sky fresnel added into indirect specular at full wet. Small on purpose: an over-shiny road is the risk. */
const wetEnv = 0.14
const outgoingLight =
  'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;'

/**
 * Albedo darken after `drySurface`, and on an unlit floor a sheen that stands in for roughness. `wetHere` 0 (the
 * uniform at 0, or a tunnel) leaves the dry colour. Lit floors skip the sheen: phong carries the highlight.
 */
export function wetFloor(lit: boolean) {
  const albedo = `diffuseColor.rgb*=mix(vec3(1.),vec3(${wetDark.join(',')}),wetHere);`
  return lit ? albedo : albedo + `\n    diffuseColor.rgb+=wetHere*vec3(${wetSheenK.join(',')})*(.35+sun);`
}
/**
 * Max road and paving only. Smoother highlight and a fresnel of `dayEnv`, both identity at wet 0. No new map.
 * `wetHere` is declared next to the tile sample, so a tunnel (tile.w above a half) stays dry.
 */
export function wetGloss(fragment: string) {
  return (
    'uniform vec3 dayEnv;\n' +
    fragment
      .replace(
        '#include <lights_phong_fragment>',
        `#include <lights_phong_fragment>
    material.specularShininess*=mix(1.,${wetShine},wetHere);
    material.specularStrength*=mix(1.,${wetSpec},wetHere);`,
      )
      .replace(
        outgoingLight,
        `reflectedLight.indirectSpecular+=wetHere*${wetEnv}*dayEnv*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),4.);
    ${outgoingLight}`,
      )
  )
}
/**
 * The albedo and medium sheen as a colour, the same arithmetic as `wetFloor`. Wet 0 returns `rgb` unchanged.
 * `lit` skips the sheen, as the max shader does.
 */
export function applyRoadWet(rgb: readonly [number, number, number], sun: number, wet: number, lit = false): [number, number, number] {
  return rgb.map((c, i) => c * (1 + (wetDark[i] - 1) * wet) + (lit ? 0 : wet * wetSheenK[i] * (0.35 + sun))) as [number, number, number]
}

export function directShade(s: Parameters<T.Material['onBeforeCompile']>[0]) {
  s.fragmentShader =
    'varying float sunAccess;\n' +
    s.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      T.ShaderChunk.lights_fragment_begin.replaceAll(
        'RE_Direct( directLight',
        'directLight.color *= sunAccess; RE_Direct( directLight',
      ),
    )
}
