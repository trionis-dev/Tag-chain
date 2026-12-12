import * as T from 'three'

/** One submission for the moving parts that share a fabric atlas. Pivots remain on the rig. */
export function batchRig(root: T.Group, map: T.Texture | null) {
  const parts: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[] = []
  root.traverse((n) => {
    if (n instanceof T.Mesh && n.material instanceof T.MeshLambertMaterial && n.material.map === map) parts.push(n)
  })
  const vertices = parts.reduce((sum, m) => sum + (m.geometry.index?.count ?? m.geometry.attributes.position.count), 0)
  const mesh = new T.BatchedMesh(parts.length, vertices, 0, new T.MeshLambertMaterial({ map, side: T.DoubleSide }))
  mesh.frustumCulled = mesh.perObjectFrustumCulled = mesh.sortObjects = false
  const links = parts.map((part) => {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry
    const i = mesh.addInstance(mesh.addGeometry(g))
    mesh.setColorAt(i, part.material.color)
    const pivot = part.parent!
    pivot.remove(part)
    g.dispose()
    part.geometry.dispose()
    part.material.dispose()
    return { pivot, i }
  })
  root.add(mesh)
  const inv = new T.Matrix4(),
    local = new T.Matrix4()
  const submit = mesh.onBeforeRender.bind(mesh)
  mesh.onBeforeRender = (...args) => {
    inv.copy(root.matrixWorld).invert()
    for (const { pivot, i } of links) mesh.setMatrixAt(i, local.multiplyMatrices(inv, pivot.matrixWorld))
    submit(...args)
  }
}
