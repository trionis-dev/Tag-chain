// Visual overhaul, look-dev slice: the new bodies are smooth surfaces inside per-part triangle caps, people are
// skinned on the pivots of the existing poses, and the same pose always gives the same bones.
import { expect, it } from 'vitest'
import * as T from 'three'
import { chaserOutfit, grandmotherOutfit, human, runnerOutfit, womanOutfit } from '../src/visual/human'
import { Gait, skeleton, styles, traits } from '../src/visual/gait'
import { CAMO, camoPixels, decode } from '../src/visual/mh'
import { sedan, van } from '../src/visual/vehicles'

/** Share of the surface area whose normal lies within 2 degrees of a coordinate axis: 1 for a box-built model. */
function axisShare(g: T.BufferGeometry) {
  const p = g.getAttribute('position')
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  let total = 0,
    aligned = 0
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    const n = b.cross(c),
      area = n.length() / 2
    if (area < 1e-12) continue
    n.normalize()
    total += area
    if (Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)) > Math.cos((2 * Math.PI) / 180)) aligned += area
  }
  return aligned / total
}
const finite = (g: T.BufferGeometry) => [...g.getAttribute('position').array, ...g.getAttribute('normal').array].every(Number.isFinite)

it('builds the sedan and the van as smooth bodies, not boxes, inside the triangle caps of both details', () => {
  for (const [make, cap, liteCap] of [
    [(d: number) => sedan(false, 0x8f1d22, d), 1400, 650],
    [(d: number) => van(false, d), 1400, 650],
  ] as const) {
    const full = make(1),
      lite = make(0)
    expect(full.triangles).toBeLessThanOrEqual(cap)
    expect(lite.triangles).toBeLessThanOrEqual(liteCap)
    for (const shape of [full, lite]) {
      const g = shape.build()
      expect(finite(g)).toBe(true)
      expect(axisShare(g)).toBeLessThan(0.5)
      expect(g.getAttribute('position').count).toBe(shape.triangles * 3)
    }
  }
})
it('faces every closed body outward (normals agree with the triangle winding)', () => {
  const g = sedan(false, 0xffffff, 1).build()
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal')
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    m = new T.Vector3()
  let agree = 0,
    faces = 0
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    const face = b.cross(c)
    if (face.length() < 1e-10) continue
    m.fromBufferAttribute(n, i).add(c.fromBufferAttribute(n, i + 1)).add(a.fromBufferAttribute(n, i + 2))
    faces++
    if (face.dot(m) > 0) agree++
  }
  expect(agree / faces).toBeGreaterThan(0.99)
})
it('skins each person on the 13 pose pivots with weights that sum to one', () => {
  for (const outfit of [runnerOutfit, chaserOutfit, grandmotherOutfit, womanOutfit])
    for (const [detail, cap] of [
      [1, 2700],
      [0, 1200],
    ] as const) {
      const person = human(outfit, false, detail)
      expect(person.triangles).toBeLessThanOrEqual(cap)
      const mesh = person.root.children.find((n) => n instanceof T.SkinnedMesh) as T.SkinnedMesh
      expect(mesh.skeleton.bones.length).toBe(13)
      const w = mesh.geometry.getAttribute('skinWeight'),
        k = mesh.geometry.getAttribute('skinIndex')
      for (let i = 0; i < w.count; i++) {
        expect(w.getX(i) + w.getY(i)).toBeCloseTo(1, 5)
        expect(Math.max(k.getX(i), k.getY(i))).toBeLessThan(13)
      }
      expect(axisShare(mesh.geometry)).toBeLessThan(0.25)
    }
})
it('poses a person as a pure function of pose, phase and time', () => {
  const state = (phase: number) => {
    const person = human(chaserOutfit, false, 1)
    person.animate('fall', 0, 0.5)
    person.animate('run', phase, 0)
    person.root.updateMatrixWorld(true)
    return person.rig.legs.flatMap((l) => [...l.knee.matrixWorld.elements, ...l.ankle.matrixWorld.elements])
  }
  expect(state(1.3)).toEqual(state(1.3))
  expect(state(1.3)).not.toEqual(state(2.1))
})

// ---- max-tier characters (MakeHuman based), read from the shipped files.
const humanFiles = import.meta.glob<string>('../src/visual/humans/*.bin', { query: '?inline', import: 'default', eager: true })
const boneNames = ['hips', 'torso', 'chest', 'neck', 'head', 'clav0', 'arm0', 'fore0', 'hand0', 'clav1', 'arm1', 'fore1', 'hand1', 'thigh0', 'shin0', 'foot0', 'toe0', 'thigh1', 'shin1', 'foot1', 'toe1']
const humanNames = ['mh-runner', 'mh-chaser', 'mh-grandmother', 'mh-woman']
function loadHuman(n: string) {
  const text = atob(humanFiles[`../src/visual/humans/${n}.bin`].split(',')[1])
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return decode(bytes.buffer)
}
it('every max-tier character decodes to a skinned mesh on the pose rig plus chest, neck, collar bones, hands and toes', () => {
  for (const n of humanNames) {
    const d = loadHuman(n)
    expect(d.header.bones.map((b) => b.name)).toEqual(boneNames)
    expect(d.index.length).toBe(d.header.indices)
    let top = 0,
      bad = 0
    for (const i of d.index) top = Math.max(top, i)
    expect(top).toBeLessThan(d.header.vertices)
    for (let i = 0; i < d.header.vertices; i++) {
      if (d.weights[i * 4] + d.weights[i * 4 + 1] + d.weights[i * 4 + 2] + d.weights[i * 4 + 3] !== 255) bad++
      if (Math.max(d.joints[i * 4], d.joints[i * 4 + 1], d.joints[i * 4 + 2], d.joints[i * 4 + 3]) >= boneNames.length) bad++
    }
    expect(bad).toBe(0)
    // Hips at the height the poses expect, feet on the ground, side 0 on the negative x side.
    expect(d.header.bones[0].at[1]).toBeCloseTo(0.94, 2)
    expect(d.header.min[1]).toBeCloseTo(0, 2)
    expect(d.header.bones[boneNames.indexOf('clav0')].at[0]).toBeLessThan(0)
    expect(d.header.bones[boneNames.indexOf('clav1')].at[0]).toBeGreaterThan(0)
  }
})
it('the four max-tier characters together leave room for the street inside the max triangle limit', () => {
  const total = humanNames.reduce((s, n) => s + loadHuman(n).header.indices / 3, 0)
  expect(total).toBeLessThanOrEqual(35000)
})
it('the two heroes carry a richer max-tier index list over the same vertices, at most 30,000 triangles each', () => {
  for (const n of ['mh-runner', 'mh-chaser']) {
    const d = loadHuman(n)
    const detail = d.detail!
    expect(detail.length).toBe(d.header.detail!.indices)
    expect(d.header.detail!.opaque).toBeLessThanOrEqual(detail.length)
    let top = 0
    for (const i of detail) top = Math.max(top, i)
    expect(top).toBeLessThan(d.header.vertices)
    expect(detail.length).toBeGreaterThan(d.index.length)
    expect(detail.length / 3).toBeLessThanOrEqual(30000)
  }
})
it('the chaser wears the generated pixel pattern: four tones, sand the most, the same every time, rectangles inside the atlas', () => {
  const a = camoPixels(),
    b = camoPixels()
  // Byte for byte, but counted in a loop: the matcher's own walk of four million elements runs past the time limit on a slow runner.
  let differ = a.length === b.length ? 0 : 1
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++
  expect(differ).toBe(0)
  const count = new Map<number, number>()
  for (let y = 0; y < 2 * CAMO; y += 4) for (let x = 0; x < 2 * CAMO; x += 4) count.set(a[(y * 2 * CAMO + x) * 4], (count.get(a[(y * 2 * CAMO + x) * 4]) ?? 0) + 1)
  const shares = [...count.values()].sort((p, q) => q - p).map((v) => v / (CAMO * CAMO / 4))
  expect(shares.length).toBe(4)
  expect(shares[0]).toBeGreaterThan(0.33)
  expect(shares[0]).toBeLessThan(0.47)
  const p = loadHuman('mh-chaser').header.pattern!
  expect(p.length).toBe(2)
  for (const r of p) {
    expect(Math.min(...r.slice(0, 4))).toBeGreaterThanOrEqual(0)
    expect(Math.max(...r.slice(0, 4))).toBeLessThanOrEqual(1)
    expect(r[4]).toBeGreaterThan(0)
    expect(r[5]).toBeGreaterThan(0)
  }
  expect(loadHuman('mh-runner').header.pattern).toBeUndefined()
})

/** Skin the vertices of both feet on the CPU through a run cycle and measure them against the road. */
function footReport(n: string, speed: number, steps = 360) {
  const d = loadHuman(n)
  const { root, bones } = skeleton(d.header.bones)
  root.updateMatrixWorld(true)
  const rest = bones.map((b) => b.getWorldPosition(new T.Vector3()))
  const gait = new Gait(bones, n === 'mh-chaser' ? styles.chaser : styles.runner, 1)
  const stride = gait.stride(speed)
  const sides = [0, 1].map((s) => {
    const ids = [boneNames.indexOf('foot' + s), boneNames.indexOf('toe' + s)]
    const all: number[] = [],
      sole: number[] = []
    for (let i = 0; i < d.header.vertices; i++) {
      let w = 0,
        toe = 0
      for (let k = 0; k < 4; k++) {
        if (ids.includes(d.joints[i * 4 + k])) w += d.weights[i * 4 + k]
        if (d.joints[i * 4 + k] === ids[1]) toe += d.weights[i * 4 + k]
      }
      if (w > 200) all.push(i)
      // The part of the sole under the toes: what a sprinter stands on.
      if (toe > 230 && d.position[i * 3 + 1] < 0.02) sole.push(i)
    }
    return { all, sole }
  })
  const p = new T.Vector3(),
    q = new T.Vector3(),
    acc = new T.Vector3()
  const skin = (i: number) => {
    acc.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const w = d.weights[i * 4 + k] / 255
      if (!w) continue
      const b = d.joints[i * 4 + k]
      q.set(d.position[i * 3], d.position[i * 3 + 1], d.position[i * 3 + 2]).sub(rest[b])
      acc.addScaledVector(bones[b].localToWorld(q), w)
    }
    return p.copy(acc)
  }
  const out = { contacts: 0, gap: 0, sink: 0, slip: 0, soles: Math.min(sides[0].sole.length, sides[1].sole.length) }
  const start: (T.Vector3 | null)[] = [null, null]
  for (let f = 0; f < steps * 2; f++) {
    const c = f / steps
    gait.run(c * 2 * Math.PI, speed)
    root.updateMatrixWorld(true)
    let touching = false
    sides.forEach((side, s) => {
      let low = Infinity
      for (const i of side.all) low = Math.min(low, skin(i).y)
      out.sink = Math.max(out.sink, -low)
      // Contact is the planned one: the foot's own share of the cycle.
      const mine = (c + s * 0.5) % 1
      const planted = mine < gait.share(speed)
      if (!planted) return void (start[s] = null)
      touching = true
      out.gap = Math.max(out.gap, Math.abs(low))
      const mean = new T.Vector3()
      for (const i of side.sole) mean.add(skin(i))
      mean.divideScalar(side.sole.length)
      // In the world the character has moved forward (-Z) by the distance covered.
      mean.z -= c * stride
      if (!start[s]) start[s] = mean
      else out.slip = Math.max(out.slip, Math.hypot(mean.x - start[s]!.x, mean.z - start[s]!.z))
    })
    if (touching) out.contacts++
  }
  return out
}
it('a running foot stays on the road and on one spot of it for the whole contact', () => {
  for (const [n, speed] of [
    ['mh-runner', 11],
    ['mh-chaser', 11.04],
    ['mh-runner', 7],
    ['mh-runner', 14],
  ] as const) {
    const r = footReport(n, speed)
    console.log(n, speed, JSON.stringify(r))
    expect(r.soles).toBeGreaterThan(3)
    expect(r.contacts).toBeGreaterThan(100)
    // Under 1 cm between the lowest point of a planted shoe and the road, never more than 1 cm into it,
    // and under 2 cm of travel of the planted sole along the road.
    expect(r.gap).toBeLessThan(0.01)
    expect(r.sink).toBeLessThan(0.01)
    expect(r.slip).toBeLessThan(0.02)
  }
})
it('the run pose is a pure function of phase and speed, without jumps between neighbouring phases', () => {
  const d = loadHuman('mh-runner')
  const a = skeleton(d.header.bones),
    b = skeleton(d.header.bones)
  const ga = new Gait(a.bones, styles.runner, 1),
    gb = new Gait(b.bones, styles.runner, 1)
  let jump = 0
  const before = a.bones.map((x) => x.quaternion.clone())
  ga.run(0, 11)
  for (let f = 1; f <= 720; f++) {
    a.bones.forEach((x, i) => before[i].copy(x.quaternion))
    ga.run((f / 720) * 2 * Math.PI, 11)
    a.bones.forEach((x, i) => (jump = Math.max(jump, x.quaternion.angleTo(before[i]))))
  }
  gb.run(1.234, 9)
  gb.run(2 * Math.PI, 11)
  a.bones.forEach((x, i) => expect(x.quaternion.angleTo(b.bones[i].quaternion)).toBeLessThan(1e-6))
  // 720 steps a cycle is a frame at 60 Hz and 0.2x speed: the fastest joint turns well under 6 degrees a step.
  expect(jump).toBeLessThan(0.1)
})

// ---- passers-by: the walk (heel strike, double support, planted feet) and its per-person variation.
/** Skin both feet through a walking cycle and measure every sole point while it touches the road. */
function walkReport(n: string, seed: number, speed: number, steps = 360) {
  const d = loadHuman(n)
  const { root, bones } = skeleton(d.header.bones)
  root.updateMatrixWorld(true)
  const rest = bones.map((b) => b.getWorldPosition(new T.Vector3()))
  const gait = new Gait(bones, styles.runner, 1)
  gait.soles(d.position, d.joints, d.weights, boneNames)
  const walk = traits(seed)
  const stride = gait.walkStride(speed, walk)
  const feet = [0, 1].map((s) => {
    // The shoe: everything under 12 cm at rest skinned to the shin, foot and toes of that side (the heel of a
    // MakeHuman shoe takes much of its weight from the shin).
    const ids = ['shin', 'foot', 'toe'].map((b) => boneNames.indexOf(b + s))
    const all: number[] = []
    for (let i = 0; i < d.header.vertices; i++) {
      let w = 0
      for (let k = 0; k < 4; k++) if (ids.includes(d.joints[i * 4 + k])) w += d.weights[i * 4 + k]
      if (w > 250 && d.position[i * 3 + 1] < 0.12) all.push(i)
    }
    // The sole: what of the shoe is within 2 cm of the road standing at rest.
    return { all, sole: all.filter((i) => d.position[i * 3 + 1] < 0.02) }
  })
  const p = new T.Vector3(),
    q = new T.Vector3()
  const skin = (i: number) => {
    p.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const w = d.weights[i * 4 + k] / 255
      if (!w) continue
      const b = d.joints[i * 4 + k]
      q.set(d.position[i * 3], d.position[i * 3 + 1], d.position[i * 3 + 2]).sub(rest[b])
      p.addScaledVector(bones[b].localToWorld(q), w)
    }
    return p
  }
  const out = { contacts: 0, double: 0, gap: 0, sink: 0, slip: 0, share: 0, soles: Math.min(feet[0].sole.length, feet[1].sole.length) }
  // Where each sole point first touched in the current contact (world x, z), cleared when its foot lifts.
  const down = feet.map(() => new Map<number, [number, number]>())
  for (let f = 0; f < steps * 2; f++) {
    const c = f / steps
    gait.walk(c * 2 * Math.PI, speed, walk)
    root.updateMatrixWorld(true)
    out.share = gait.share(speed, walk)
    let planted = 0
    feet.forEach((foot, s) => {
      let low = Infinity
      for (const i of foot.all) low = Math.min(low, skin(i).y)
      out.sink = Math.max(out.sink, -low)
      if ((c + s * 0.5) % 1 >= out.share) return void down[s].clear()
      planted++
      out.gap = Math.max(out.gap, Math.abs(low))
      for (const i of foot.sole) {
        const at = skin(i)
        // In the world the walker has moved forward (-Z) by the distance covered.
        const x = at.x,
          z = at.z - c * stride
        if (at.y > 0.005) continue
        const first = down[s].get(i)
        if (!first) down[s].set(i, [x, z])
        else out.slip = Math.max(out.slip, Math.hypot(x - first[0], z - first[1]))
      }
    })
    if (planted) out.contacts++
    if (planted === 2) out.double++
  }
  return out
}
it('a walking foot strikes with the heel, stays on one spot of the road and both feet share the ground between steps', () => {
  for (const [n, seed] of [
    ['mh-grandmother', 11],
    ['mh-woman', 29],
  ] as const)
    for (const speed of [1, 1.3, 1.6]) {
      const r = walkReport(n, seed, speed)
      console.log('walk', n, seed, speed, JSON.stringify(r))
      expect(r.soles).toBeGreaterThan(10)
      expect(r.contacts).toBe(720)
      // Double support: more than half of the cycle on the ground for each foot.
      expect(r.share).toBeGreaterThan(0.55)
      expect(r.double).toBeGreaterThan(100)
      expect(r.gap).toBeLessThan(0.01)
      expect(r.sink).toBeLessThan(0.01)
      expect(r.slip).toBeLessThan(0.02)
    }
})
it('the walk pose is a pure function of phase, speed and seed, and two seeds walk differently', () => {
  const d = loadHuman('mh-woman')
  const pose = (seed: number, phase: number, speed: number, before?: [number, number]) => {
    const { root, bones } = skeleton(d.header.bones)
    const gait = new Gait(bones, styles.runner, 0.9)
    if (before) gait.walk(before[0], before[1], traits(seed + 1))
    gait.walk(phase, speed, traits(seed))
    root.updateMatrixWorld(true)
    return bones.map((b) => b.getWorldPosition(new T.Vector3()))
  }
  const a = pose(3, 1.1, 1.3),
    b = pose(3, 1.1, 1.3, [4.2, 1.6])
  a.forEach((x, i) => expect(x.distanceTo(b[i])).toBeLessThan(1e-9))
  // Another seed: other cadence, stride, posture and arms, by more than a centimetre at the hands or head.
  const c = pose(4, 1.1, 1.3)
  const far = Math.max(...['hand0', 'hand1', 'head'].map((n) => a[boneNames.indexOf(n)].distanceTo(c[boneNames.indexOf(n)])))
  expect(far).toBeGreaterThan(0.01)
  const [t3, t4] = [traits(3), traits(4)]
  for (const t of [t3, t4]) {
    expect(t.speed).toBeGreaterThanOrEqual(0.9)
    expect(t.speed).toBeLessThanOrEqual(1.6)
  }
  expect(t3).toEqual(traits(3))
  expect(t3).not.toEqual(t4)
})

// ---- resolution governor.
it('the resolution governor steps down on slow frames, never below 1x, never back up, and ignores stalls', async () => {
  const { pacer } = await import('../src/visual/pace')
  const p = pacer(1.5)
  const feed = (ms: number, n: number) => {
    let changed = 0
    for (let i = 0; i < n; i++) changed = p.frame(ms) || changed
    return changed
  }
  expect(feed(16.7, 900)).toBe(0)
  expect(p.ratio).toBe(1.5)
  // One long stall is not a reason to lower the picture.
  expect(feed(900, 1)).toBe(0)
  // Half of the frames slow: one step a window.
  for (let i = 0; i < 45; i++) feed(33.4, 1), feed(16.7, 1)
  expect(p.ratio).toBe(1.25)
  feed(33.4, 90)
  expect(p.ratio).toBe(1)
  feed(33.4, 900)
  expect(p.ratio).toBe(1)
  feed(16.7, 9000)
  expect(p.ratio).toBe(1)
  // A screen below 1x keeps its own ratio.
  const low = pacer(0.75)
  for (let i = 0; i < 900; i++) low.frame(40)
  expect(low.ratio).toBe(0.75)
})

it('protects the photo floor and permits one late drop only for a severely slow window', async () => {
  const { streetPacer } = await import('../src/visual/pace')
  const p = streetPacer(1.5)
  for (let i = 0; i < 180; i++) expect(p.frame(16)).toBe(0)
  for (let i = 0; i < 90; i++) expect(p.frame(i < 29 ? 34 : 16)).toBe(0)
  for (let i = 0; i < 89; i++) expect(p.frame(i < 30 ? 34 : 16)).toBe(0)
  expect(p.frame(16)).toBe(1.25)
  for (let i = 0; i < 720; i++) expect(p.frame(34)).toBe(0)
  const early = streetPacer(1.5)
  for (let i = 0; i < 900; i++) early.frame(34)
  expect(early.ratio).toBe(1.25)
  const high = streetPacer(1.65)
  for (let i = 0; i < 900; i++) high.frame(i < 180 ? 16 : 34)
  expect(high.ratio).toBeCloseTo(1.4)
})
