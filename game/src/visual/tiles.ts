import * as T from 'three'
import { debug } from '../debug'
import { length } from '../routes'
import { mood } from './light'
import { directShade, drySurface, facadeFill, facadeKey } from './street'

// One cache per run. The same section always occupies the same slot, even after a seek.
export function streetTiles(renderer: T.WebGLRenderer) {
  const bake = new T.Scene()
  bake.background = new T.Color(0xffffff)
  const camera = new T.OrthographicCamera(-18, 18, length, 0, 0, 2)
  camera.position.z = 1
  const ink = new T.MeshBasicMaterial({ color: 0, side: T.DoubleSide, toneMapped: false })
  const uniforms: Record<string, T.IUniform> = {}
  const weights = new T.Vector3()
  uniforms.tileWeight = { value: weights }
  const slots = [0, 1, 2].map((i) => {
    const target = new T.WebGLRenderTarget(288, length * 8, { format: T.RedFormat, depthBuffer: false })
    renderer.initRenderTarget(target)
    const basis = new T.Vector4()
    uniforms['tileBasis' + i] = { value: basis }
    uniforms['tileMap' + i] = { value: target.texture }
    const geometry = new T.BufferGeometry()
    const vertices = new T.BufferAttribute(new Float32Array(length / 12 * 6 * 3), 3)
    geometry.setAttribute('position', vertices)
    const mesh = new T.Mesh(geometry, ink)
    mesh.frustumCulled = false
    bake.add(mesh)
    return { target, basis, vertices, mesh, index: -1, ready: false, count: 0 }
  })
  let active = -1
  function section(index: number, kind: string, x: number, z: number, yaw: number) {
    const i = index % 3
    const slot = slots[i]
    active = -1
    if (kind !== 'street' && kind !== 'pavement' && kind !== 'crossing') {
      slot.index = -1
      weights.setComponent(i, 0)
      return
    }
    slot.basis.set(x, z, Math.cos(yaw), Math.sin(yaw))
    if (slot.index !== index) {
      slot.index = index
      slot.ready = false
      weights.setComponent(i, 0)
    }
    slot.count = 0
    active = i
  }
  // Extrude the actual left-hand shop fronts onto the receiver. Gaps admit full sun.
  function roof(x: number, d: number, span: number, height: number) {
    if (active < 0 || x >= 0) return
    const slot = slots[active]
    const a = d - slot.index * length
    const y = Math.ceil(height / 4) * 4
    const b = a + y * mood.sun.z / mood.sun.y
    const right = x - y * mood.sun.x / mood.sun.y
    const v = slot.vertices
    v.setXYZ(slot.count++, x, a, 0)
    v.setXYZ(slot.count++, x, a + span, 0)
    v.setXYZ(slot.count++, right, b, 0)
    v.setXYZ(slot.count++, right, b, 0)
    v.setXYZ(slot.count++, x, a + span, 0)
    v.setXYZ(slot.count++, right, b + span, 0)
  }
  let warmed = false
  let dead = false
  async function warm(scene: T.Scene, view: T.Camera) {
    await Promise.all([renderer.compileAsync(bake, camera), renderer.compileAsync(scene, view)])
    warmed = !dead
  }
  function advance(center: number, seam: boolean) {
    if (seam || !warmed || dead) return
    let pending = -1
    for (let j = 0; j < 3; j++) {
      const index = center + (j === 2 ? -1 : j)
      const i = index % 3
      if (index < 0 || slots[i].index !== index) {
        weights.setComponent((index + 3) % 3, 0)
        continue
      }
      if (slots[i].ready) weights.setComponent(i, Math.min(1, weights.getComponent(i) + 0.125))
      else if (pending < 0) pending = i
    }
    if (pending < 0) return
    const start = debug.on ? performance.now() : 0
    const slot = slots[pending]
    for (let i = 0; i < 3; i++) slots[i].mesh.visible = i === pending
    slot.vertices.needsUpdate = true
    slot.mesh.geometry.setDrawRange(0, slot.count)
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(slot.target)
    renderer.render(bake, camera)
    renderer.setRenderTarget(previous)
    if (debug.on) {
      debug.stats.bakeMs = performance.now() - start
      debug.stats.bakes++
    }
    slot.ready = true
    weights.setComponent(pending, 0.125)
  }
  const attached = new WeakSet<T.Material>()
  function attach(m: T.Material, kind: 'actor' | 'wall' | 'road' | 'paving') {
    if (attached.has(m)) return
    attached.add(m)
    const setup = m.onBeforeCompile.bind(m)
    const key = m.customProgramCacheKey() + '-tiles-' + kind
    m.customProgramCacheKey = () => key
    m.onBeforeCompile = (s, r) => {
      setup(s, r)
      Object.assign(s.uniforms, uniforms)
      const project = '#include <project_vertex>'
      if (kind === 'actor') {
        s.vertexShader = lookup + 'varying float sunAccess;\n' + s.vertexShader.replace(project, project + `
          vec4 foot=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            foot=instanceMatrix*foot;
          #endif
          vec3 tile=streetLight((modelMatrix*foot).xz);
          sunAccess=mix(1.,tile.x,tile.y);`)
        directShade(s)
        return
      }
      const wall = kind === 'wall'
      const varying = 'varying highp vec3 streetPoint;\n'
      s.vertexShader = varying + s.vertexShader.replace(project, project + `
        vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
        streetPoint=wp.xzy;`)
      const map = '#include <map_fragment>'
      s.fragmentShader = varying + lookup + s.fragmentShader.replace(map, `
        vec3 tile=streetLight(streetPoint.xy);
        float sun=tile.x;
        vec4 original=diffuseColor;
        ${map}
        vec4 fallback=diffuseColor;
        ${wall ? `
          float facing=tile.z>0. ? ${-mood.sun.x} : 0.;
          float key=facing*${facadeKey}*mix(sun,1.,smoothstep(0.,5.,streetPoint.z));
          diffuseColor.rgb*=${facadeFill}+key*vec3(1.,.745,.456);` : `
          ${kind === 'paving' ? 'diffuseColor=original;' : ''}
          ${drySurface(kind === 'paving', true)}`}
        diffuseColor=mix(fallback,diffuseColor,tile.y);`)
    }
    m.needsUpdate = true
  }
  function dispose() {
    dead = true
    for (const slot of slots) {
      slot.target.dispose()
      slot.mesh.geometry.dispose()
    }
    ink.dispose()
  }
  return { section, roof, advance, warm, attach, dispose, weights }
}

// Inverse of path.frame's quarter turn. Explicit samplers work on WebGL2 without dynamic indexing.
const lookup = `
uniform vec3 tileWeight;
${[0,1,2].map(i => `uniform vec4 tileBasis${i}; uniform sampler2D tileMap${i};`).join('\n')}
vec3 streetLight(highp vec2 world){
  ${[0,1,2].map(i => `{
    vec4 axis=tileBasis${i};
    vec2 p=world-axis.xy;
    float x=dot(p,vec2(axis.z,-axis.w));
    float d=-dot(p,axis.wz);
    float edge=min(min(d,${length}.0-d),18.-abs(x));
    if(tileWeight[${i}]>0. && edge>0.){
      float sun=texture2D(tileMap${i},vec2(.5+x/36.,d/${length}.0)).r;
      return vec3(sun,tileWeight[${i}]*smoothstep(0.,4.,edge),x);
    }
  }`).join('\n')}
  return vec3(1.,0.,0.);
}
`
