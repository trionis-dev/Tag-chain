import * as T from 'three'

const white = new T.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1)
white.needsUpdate = true
/** R is sunlight, G is puddle coverage. Both use the same world projection. */
export const shade = {
  map: { value: white as T.Texture },
  box: { value: new T.Vector3() },
  reset() {
    this.map.value = white
  },
}

/** Encode water once in the existing top-down receiver pass. */
export function receiver(x: number, z: number, size: number) {
  const m = new T.ShadowMaterial({ transparent: false, toneMapped: false, side: T.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main()',
        `
    float hashWet(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noiseWet(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hashWet(i),hashWet(i+vec2(1,0)),f.x),mix(hashWet(i+vec2(0,1)),hashWet(i+1.),f.x),f.y);
    }
    void main()`,
      )
      .replace(
        'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
        `
      vec2 p=vec2(${x.toFixed(5)},${z.toFixed(5)})+(gl_FragCoord.xy/1024.-.5)*vec2(${size.toFixed(1)},-${size.toFixed(1)});
      float water=smoothstep(.57,.61,.7*noiseWet(p*.33)+.3*noiseWet(p*1.4));
      gl_FragColor=vec4(getShadowMask(),water,0.,1.);`,
      )
  }
  return m
}

/** Use the hardware mip chain as a low-pass filter on the coarse paving grain. */
export function ground(map: T.Texture, paving: boolean) {
  const m = new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide })
  m.name = paving ? 'paving' : 'road'
  const reflect = { value: true }
  m.userData.reflect = reflect
  m.customProgramCacheKey = () => m.name + reflect.value
  m.onBeforeCompile = (s) => {
    s.uniforms.streetMap = shade.map
    s.uniforms.streetBox = shade.box
    s.vertexShader =
      'varying highp vec3 vWet; uniform vec3 streetBox;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
    #include <project_vertex>
    vec2 world=(modelMatrix*vec4(transformed,1.)).xz;
    vWet=vec3(.5+(world-streetBox.xy)*vec2(1.,-1.)*streetBox.z, normalize(cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz).y);`,
      )
    s.fragmentShader =
      'varying highp vec3 vWet; uniform sampler2D streetMap;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
    mediump vec2 mask=texture2D(streetMap,vWet.xy).rg;
    mediump float water=mask.g*${paving ? '.45' : '1.'};
    ${paving ? 'float streetPaving=max(1.7,log2(max(length(dFdx(vMapUv)),length(dFdy(vMapUv)))*512.));' : ''}
    diffuseColor*=${paving ? 'textureLod(map,vMapUv,streetPaving)' : 'texture2D(map,vMapUv)'};
    diffuseColor.rgb*=mix(${paving ? '.69' : '.55'},.3,water)*(vec3(.68,.74,.85)+mask.r*vec3(.52,.38,.22));
    diffuseColor.rgb+=vec3(.029,.032,.043)+mask.r*vec3(.099,.072,.043);
    ${
      reflect.value
        ? `
      mediump float skyY=clamp(vWet.z,0.,1.);
      mediump vec3 sky=mix(vec3(1.54,1.34,1.22),vec3(.82,.98,1.36),sqrt(skyY));
      mediump float grazing=1.-skyY;
      grazing*=grazing;
      diffuseColor.rgb+=sky*(.014+water*(.063+.4*grazing*grazing))*(.55+.45*mask.r);`
        : ''
    }`,
      )
  }
  return m
}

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
    const key = blocked ? 0 : (Math.max(0, facing) * 2.7) / Math.PI
    c.setXYZ(i, c.getX(i) * (0.34 + key), c.getY(i) * (0.33 + 0.745 * key), c.getZ(i) * (0.33 + 0.456 * key))
  }
  g.setAttribute('streetTint', c)
  const m = new T.MeshBasicMaterial({ map, vertexColors: true, side: T.DoubleSide })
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
  }
}
