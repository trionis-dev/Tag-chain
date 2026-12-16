import { expect, it } from 'vitest'
import * as T from 'three'
import { cullable, cullScene, framePlanes, markVisible } from './cull'

/** Camera at the origin looking down -z, 90 degree field of view, near 0.1, far 100. */
function view() {
  const camera = new T.PerspectiveCamera(90, 1, 0.1, 100)
  camera.updateMatrixWorld()
  return { camera, planes: framePlanes(camera.projectionMatrix.elements, camera.matrixWorldInverse.elements, new Float32Array(24)) }
}
function matrices(points: [number, number, number][], scale = 1) {
  const out = new Float32Array(points.length * 16)
  const m = new T.Matrix4()
  points.forEach(([x, y, z], i) => m.makeScale(scale, scale, scale).setPosition(x, y, z).toArray(out, i * 16))
  return out
}
const identity = new T.Matrix4().elements
const unit = new Float32Array([0, 0, 0, 1])

it('keeps instances whose sphere touches the frustum, drops the rest, and respects the margin', () => {
  const { planes } = view()
  // In front; behind the camera; far left (the left plane is x = z at 90 degrees); beyond the far plane.
  const points: [number, number, number][] = [[0, 0, -10], [0, 0, 10], [-20, 0, -10], [0, 0, -103]]
  const marks = new Uint8Array(points.length)
  expect(markVisible(matrices(points), points.length, identity, unit, planes, 0, marks)).toBe(1)
  expect([...marks]).toEqual([1, 0, 0, 0])
  // (-20, 0, -10) is 10 / sqrt(2) = 7.07 outside the left plane: radius 1 plus margin 6 misses it, radius 2 (scale 2)
  // plus margin 5.2 reaches it. The far one is 3 beyond the far plane: both reach it.
  marks.fill(0)
  markVisible(matrices(points), points.length, identity, unit, planes, 6, marks)
  expect([...marks]).toEqual([1, 0, 0, 1])
  marks.fill(0)
  markVisible(matrices(points, 2), points.length, identity, unit, planes, 5.2, marks)
  expect([...marks]).toEqual([1, 0, 1, 1])
})

it('applies the object matrix and the local sphere centre', () => {
  const { planes } = view()
  const marks = new Uint8Array(1)
  const behind = matrices([[0, 0, 10]])
  // The object is moved 20 m forward: the instance 10 m behind the origin is now in front of the camera.
  markVisible(behind, 1, new T.Matrix4().makeTranslation(0, 0, -20).elements, unit, planes, 0, marks)
  expect(marks[0]).toBe(1)
  marks.fill(0)
  // A sphere centred 15 m ahead of the instance origin is in view too.
  markVisible(behind, 1, identity, new Float32Array([0, 0, -15, 1]), planes, 0, marks)
  expect(marks[0]).toBe(1)
})

it('compacts the tracked buffers to the visible instances in order and restores them for another camera', () => {
  const { camera } = view()
  const scene = new T.Scene()
  const mesh = new T.InstancedMesh(new T.SphereGeometry(1), new T.MeshBasicMaterial(), 4)
  const tag = new T.InstancedBufferAttribute(new Float32Array(4), 1)
  mesh.geometry.setAttribute('tag', tag)
  scene.add(mesh)
  cullable([mesh])
  cullScene(scene)
  const z = [-10, 10, -20, 20]
  mesh.count = 0
  for (let i = 0; i < 4; i++) {
    mesh.setMatrixAt(mesh.count, new T.Matrix4().makeTranslation(0, 0, z[i]))
    tag.array[mesh.count++] = i
  }
  mesh.instanceMatrix.needsUpdate = true
  const fire = (c: T.Camera) => scene.onBeforeRender({ shadowMap: { enabled: false } } as T.WebGLRenderer, scene, c, null as never, null as never, null as never)
  fire(camera)
  expect(mesh.count).toBe(2)
  expect([...tag.array.slice(0, 2)]).toEqual([0, 2])
  expect(mesh.instanceMatrix.array[14]).toBe(-10)
  expect(mesh.instanceMatrix.array[16 + 14]).toBe(-20)
  // Turned around, the same full set is culled again: the other two, in their order.
  const back = camera.clone()
  back.rotation.y = Math.PI
  back.updateMatrixWorld()
  fire(back)
  expect(mesh.count).toBe(2)
  expect([...tag.array.slice(0, 2)]).toEqual([1, 3])
  // A writer starting a new frame from count 0 replaces the set.
  mesh.count = 0
  mesh.setMatrixAt(mesh.count, new T.Matrix4().makeTranslation(0, 0, -5))
  tag.array[mesh.count++] = 7
  mesh.instanceMatrix.needsUpdate = true
  fire(back)
  expect(mesh.count).toBe(0)
  fire(camera)
  expect(mesh.count).toBe(1)
  expect(tag.array[0]).toBe(7)
  // The object moves without a rewrite: its kept set follows (the static scenery path).
  mesh.position.z = 10
  scene.updateMatrixWorld()
  fire(camera)
  expect(mesh.count).toBe(0)
  fire(back)
  expect(mesh.count).toBe(1)
})
