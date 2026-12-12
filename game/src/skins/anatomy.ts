import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Unit head, looking down -Z. Project a portrait over the cheekbones; give the profile physical relief. */
export function skull(cols = 24, rows = 18) {
  const g = new T.SphereGeometry(0.5, cols, rows)
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const ridge = (a: number, b: number, w: number, h: number) =>
      Math.exp(-(((Math.abs(x) - a) / w) ** 2 + ((y - b) / h) ** 2))
    if (z < 0) {
      z -= 0.18 * ridge(0, -0.08, 0.12, 0.15) + 0.055 * ridge(0.2, 0.11, 0.21, 0.045) + 0.05 * ridge(0, -0.25, 0.25, 0.07)
      z += 0.04 * ridge(0.2, 0.025, 0.11, 0.04)
      z += 0.025 * ridge(0.12, 0.08, 0.08, 0.06)
    }
    x *= 1 + Math.min(y, 0) * 0.28
    uv.setXY(i, 0.5 - x * 0.65, 0.54 + y * 0.9)
    p.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  return g
}
/** Rounded palm, bent thumb and four individual fingers. */
export function hand(side: number) {
  const parts: T.BufferGeometry[] = [new T.SphereGeometry(1, 7, 5).scale(0.035, 0.058, 0.044)]
  for (let i = 0; i < 4; i++)
    parts.push(
      new T.CapsuleGeometry(0.01, 0.035 - i * 0.003, 1, 5)
        .rotateZ(-side * 0.38)
        .translate(-side * 0.014, -0.058, (i - 1.5) * 0.02),
    )
  parts.push(new T.CapsuleGeometry(0.014, 0.037, 1, 5).rotateX(0.7).translate(-side * 0.025, -0.014, -0.046))
  return mergeGeometries(parts)
}
/** Shaped chest with separate front and rear cloth panels. */
export function shirt(uniform: boolean) {
  const g = new T.CylinderGeometry(0.215, 0.18, 0.6, 16, 8)
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      x = p.getX(i),
      z = p.getZ(i)
    const fold = 1 + 0.026 * Math.sin(y * 61 + 3 * x) + 0.12 * Math.exp(-((y - 0.16) ** 2) / 0.012)
    p.setXYZ(i, x * fold, y + 0.31, z * 0.69 * fold)
    uv.setXY(i, (z < 0 ? 0.75 : 0.25) + (z < 0 ? -1 : 1) * x * 1.1, (uniform ? 0.25 : 0.75) + y * 0.79)
  }
  g.computeVertexNormals()
  return g
}
/**
 * Lit portrait skin for a `skull()` head. The 3x3 `faces` sheet is sampled only inside a soft oval on the
 * front of the head; elsewhere, and towards the edge, the colour fades into a skin tone sampled from the
 * same portrait's cheek, so no sheet background or hard cut-out edge is ever visible. Light from the scene
 * shades the modelled brow, nose and chin relief. `cell` fixes one portrait; without it the instanced
 * `cell` attribute (x, y in cells) chooses one per instance.
 */
export function faceMaterial(map: T.Texture, cell?: [number, number]) {
  const material = new T.MeshLambertMaterial({ map })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.faceCell = { value: new T.Vector2(...(cell ?? [0, 0])) }
    shader.vertexShader =
      (cell ? '' : 'attribute vec4 cell;\n') +
      'uniform vec2 faceCell;\nvarying vec2 vFaceCell;\nvarying vec2 vLocal;\nvarying float vFront;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vLocal = uv;
        vFaceCell = ${cell ? 'faceCell' : 'cell.xy'};
        vFront = smoothstep(0.12, -0.22, position.z);`,
      )
    shader.fragmentShader =
      'varying vec2 vFaceCell;\nvarying vec2 vLocal;\nvarying float vFront;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `vec2 local = clamp(vLocal, 0.02, 0.98);
        vec3 photo = texture2D(map, (local + vFaceCell) / 3.0).rgb;
        vec3 cheek = 0.5 * (texture2D(map, (vec2(0.33, 0.42) + vFaceCell) / 3.0).rgb
          + texture2D(map, (vec2(0.67, 0.42) + vFaceCell) / 3.0).rgb);
        float oval = 1.0 - smoothstep(0.3, 0.44, length((vLocal - vec2(0.5, 0.48)) * vec2(1.35, 1.0)));
        diffuseColor.rgb *= mix(cheek, photo, oval * vFront);`,
      )
  }
  return material
}
