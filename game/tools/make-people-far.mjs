// Adds the distant figures of officers and soldiers to src/visual/people/people.bin: per figure a second, much shorter
// triangle list on a few of the near figure's own points, so the clothes, the colours, the cap and the walk are the same.
// Usage: node tools/make-people-far.mjs. It needs no sources, only people.bin, and gives the same file when it runs again.
// make-people.mjs runs it at its end.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshoptSimplifier } from 'meshoptimizer'

const file = join(dirname(fileURLToPath(import.meta.url)), '../src/visual/people/people.bin')
/** Those who block the runner; everyone else keeps the simple shapes of crowd.ts at a distance. */
const ids = ['navy', 'leather', 'cap', 'pixel']
/** Triangles of a distant figure: close to what the simple shapes cost (264 to 312). */
const goal = { head: 120, body: 240 }
await MeshoptSimplifier.ready

const align = (n) => (n + 3) & ~3
const source = readFileSync(file)
// A copy of its own: typed arrays need the file to start at offset 0.
const buffer = source.buffer.slice(source.byteOffset, source.byteOffset + source.length)
const length = new DataView(buffer).getUint32(4, true)
const heads = JSON.parse(Buffer.from(buffer, 8, length).toString())
const blocks = []
const put = (array) => {
  const bytes = Buffer.alloc(align(array.byteLength))
  Buffer.from(array.buffer, array.byteOffset, array.byteLength).copy(bytes)
  blocks.push(bytes)
}
let at = 8 + length
for (const h of heads) {
  const stored = h.vertices
  // What an earlier run added is left out and made anew: its vertices are the last ones, its list follows the near one.
  const n = stored - (h.farVertices ?? 0)
  const read = (Type, size, count) => {
    const start = at
    at += align(count * size * Type.BYTES_PER_ELEMENT)
    return new Type(buffer, start, count * size)
  }
  const position = read(Uint16Array, 3, stored).subarray(0, n * 3)
  const normal = read(Int8Array, 4, stored).subarray(0, n * 4)
  const uv = read(Uint16Array, 2, stored).subarray(0, n * 2)
  const bones = read(Uint8Array, 4, stored).subarray(0, n * 4)
  const index = read(Uint16Array, 1, h.indices)
  if (h.far) read(Uint16Array, 1, h.far)
  delete h.far
  delete h.farVertices
  h.vertices = n
  if (!ids.includes(h.id)) {
    for (const array of [position, normal, uv, bones, index]) put(array)
    continue
  }
  const p = Float32Array.from(position, (v, i) => h.min[i % 3] + (v / 65535) * h.size[i % 3])
  const extra = new Float32Array(n * 5)
  for (let i = 0; i < n; i++) extra.set([uv[i * 2] / 65535, uv[i * 2 + 1] / 65535, normal[i * 4] / 127, normal[i * 4 + 1] / 127, normal[i * 4 + 2] / 127], i * 5)
  // The head and cap have a share of their own: they are small, and the cap is what one knows a person by from afar.
  const list = []
  for (const [head, most] of [[true, goal.head], [false, goal.body]]) {
    const part = []
    for (let t = 0; t < index.length; t += 3) if ((bones[index[t] * 4] === 2) === head) part.push(index[t], index[t + 1], index[t + 2])
    list.push(...MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(part), p, 3, extra, 5, [2, 2, 0.05, 0.05, 0.05], null, most * 3, 1, ['Prune', 'Permissive'])[0])
  }
  // The near normals do not fit the few large faces (the edge light would fall on the chest): the distant figure has
  // vertices of its own, with the mean normal of the faces that meet in a place.
  const used = [...new Set(list)]
  const place = (i) => position.subarray(i * 3, i * 3 + 3).join()
  const sums = new Map(used.map((i) => [place(i), [0, 0, 0, 0]]))
  for (let t = 0; t < list.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => p.subarray(list[t + k] * 3, list[t + k] * 3 + 3))
    const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k])
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    for (const key of new Set([0, 1, 2].map((k) => place(list[t + k])))) {
      const s = sums.get(key)
      for (let k = 0; k < 3; k++) s[k] += face[k]
      s[3] += Math.hypot(...face)
    }
  }
  const own = used.flatMap((i) => {
    const [x, y, z, area] = sums.get(place(i)), s = [x, y, z], l = Math.hypot(x, y, z)
    // Two sides of a thin part, such as the peak of a cap, cancel out: there the near normal stays.
    if (l < 0.2 * area) return [...normal.subarray(i * 4, i * 4 + 4)]
    return [...s.map((x) => Math.round((x / l) * 127)), 0]
  })
  const pick = (array, size) => array.constructor.from([...array, ...used.flatMap((i) => [...array.subarray(i * size, (i + 1) * size)])])
  h.vertices = n + used.length
  h.farVertices = used.length
  h.far = list.length
  put(pick(position, 3))
  put(Int8Array.from([...normal, ...own]))
  put(pick(uv, 2))
  put(pick(bones, 4))
  put(index)
  const order = new Map(used.map((i, k) => [i, n + k]))
  put(Uint16Array.from(list, (i) => order.get(i)))
  console.log(h.id, h.indices / 3, 'triangles near,', h.far / 3, 'far on', used.length, 'vertices')
}
const text = Buffer.from(JSON.stringify(heads))
const header = Buffer.concat([text, Buffer.alloc(align(text.length) - text.length, 32)])
const lead = Buffer.alloc(8)
lead.write('TCP1')
lead.writeUInt32LE(header.length, 4)
writeFileSync(file, Buffer.concat([lead, header, ...blocks]))
