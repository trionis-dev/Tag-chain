import * as T from 'three'

/**
 * Run cycle of the max-tier characters. The feet are placed first and the legs solved to reach them:
 * a foot in contact stays on one spot of the road while the body passes over it, so nothing slides as long as
 * the caller advances the phase with the distance covered (`stride`). Pure math on a bone set, no clock.
 * Units are those of the character file (hips 0.94 above the ground); forward is -Z, side 0 is x < 0.
 */
export interface Style {
  /** Forward lean of the trunk, radians. */
  lean: number
  /** Arm swing amplitude, radians. */
  arms: number
  /** Elbow angle at rest in the cycle, radians. */
  elbow: number
  /** Rise and fall of the hips, file units. */
  bob: number
  /** Turn of the hips about the vertical, radians. */
  twist: number
  /** Left-right difference of the arm swing, so that the two sides are not mirror copies. */
  skew: number
}
export const styles = {
  runner: { lean: 0.2, arms: 0.8, elbow: 1.55, bob: 0.028, twist: 0.13, skew: 0.07 },
  chaser: { lean: 0.13, arms: 0.62, elbow: 1.7, bob: 0.022, twist: 0.09, skew: -0.04 },
} satisfies Record<string, Style>

export interface BoneSpec {
  name: string
  parent: number
  at: [number, number, number]
}
/** Bones of a character file, parented, in the rest pose. */
export function skeleton(specs: BoneSpec[]) {
  const bones = specs.map((b) => {
    const bone = new T.Bone()
    bone.name = b.name
    bone.position.set(...b.at)
    return bone
  })
  const root = new T.Group()
  specs.forEach((b, i) => (b.parent < 0 ? root : bones[b.parent]).add(bones[i]))
  return { root, bones }
}

const X = new T.Vector3(1, 0, 0),
  Y = new T.Vector3(0, 1, 0),
  Z = new T.Vector3(0, 0, 1)
const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const frac = (x: number) => x - Math.floor(x)
/** Strides (two steps) per second at a speed in m/s: cadence rises slowly, the stride grows. */
const cadence = (speed: number) => (2.6 + 0.19 * Math.min(13, Math.max(2, speed))) / 2

/** Points of the walking foot's contact: heel down until s1, flat until s2, then the heel rises. */
const WALK = { s1: 0.13, s2: 0.5 }

type Foot = { u: number; y: number; heel: number; stance: boolean; toe: number; x?: number }
/** How the hips move in a gait: the run takes them from its style, the walk from a person's traits. */
type Hips = { lean: number; twist: number; bob: number; dip: number; roll: number; sway: number; width: number }

/**
 * A passer-by's way of walking, all from a seed (see `traits`). Angles in radians, lengths in file units unless
 * named otherwise.
 */
export interface Traits {
  seed: number
  /** Own walking speed, m/s (0.9 to 1.6). */
  speed: number
  /** Step length against the person's leg length at the same speed: below 1 short steps at a higher cadence. */
  stride: number
  /** Forward bend of the back, carried by the head looking ahead again: about 0 upright, 0.3 for an old person. */
  stoop: number
  /** Forward tilt of the pelvis. */
  lean: number
  /** Arm swing amplitude from the shoulder. */
  arms: number
  /** Elbow bend of a hanging arm. */
  elbow: number
  /** One shoulder carried higher than the other. */
  shoulder: number
  /** Left-right difference of the arm swing. */
  skew: number
  /** Step width as a share of the rest width of the feet. */
  width: number
  /** Side shift of the hips over the standing foot. */
  sway: number
  /** Rounding of the hips' path over the standing foot, file units: higher is a softer, lower rise. */
  ease: number
  /** Turn of the pelvis about the vertical. */
  twist: number
  /** Drop of the hip of the swinging leg. */
  roll: number
}
/** A well mixed number in [0, 1) from a seed and an index: the same pair always gives the same number. */
export function hash(seed: number, k: number) {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 0x632be5ab, 0xc2b2ae35)
  x ^= x >>> 15
  x = Math.imul(x, 0x2c1b3c6d)
  x ^= x >>> 12
  x = Math.imul(x, 0x297a2d39)
  x ^= x >>> 15
  return (x >>> 0) / 4294967296
}
/** Walking traits of one person from a seed; `fix` overrides some (an old person's stoop, say). */
export function traits(seed: number, fix: Partial<Traits> = {}): Traits {
  const r = (k: number, lo: number, hi: number) => lo + (hi - lo) * hash(seed, k)
  return {
    seed,
    speed: r(0, 1.05, 1.5),
    stride: r(1, 0.9, 1.06),
    stoop: r(2, 0, 0.07),
    lean: r(3, 0.02, 0.08),
    arms: r(4, 0.22, 0.4),
    elbow: r(5, 0.14, 0.32),
    shoulder: r(6, -0.045, 0.045),
    skew: r(7, -0.14, 0.14),
    width: r(8, 0.34, 0.46),
    sway: r(9, 0.014, 0.026),
    ease: r(10, 0.03, 0.05),
    twist: r(11, 0.07, 0.12),
    roll: r(12, 0.03, 0.055),
    ...fix,
  }
}
/**
 * Where a person looks, as a yaw (to the person's left is positive) and a pitch (down is positive): ahead or
 * aside on a slow timer of their own, or with `interest` from 0 to 1 towards a yaw `toward` (something passing).
 * A pure function of time and seed.
 */
export function gaze(t: number, seed: number, toward = 0, interest = 0) {
  const span = 2.4 + 2.8 * hash(seed, 50),
    k = Math.floor(t / span),
    into = t - k * span
  const yaw = (i: number) => (hash(seed, 100 + i) < 0.4 ? 0.04 * (hash(seed, 200 + i) - 0.5) : 1.5 * (hash(seed, 300 + i) - 0.5))
  const pitch = (i: number) => 0.22 * (hash(seed, 400 + i) - 0.35)
  const b = smooth(into / 0.7)
  const look = mix(yaw(k - 1), yaw(k), b),
    nod = mix(pitch(k - 1), pitch(k), b)
  return { yaw: mix(look, toward, interest), pitch: mix(nod, 0.02, interest) }
}

export class Gait {
  private b: Record<string, T.Bone> = {}
  private rest: Record<string, T.Vector3> = {}
  private home: Record<string, T.Vector3> = {}
  private thigh: T.Vector3[] = []
  private shin: T.Vector3[] = []
  private ball: T.Vector3[] = []
  private reach = 0
  private high = 0
  private tuned = -1
  private tunedFor: Traits | undefined
  /** Length of ground a foot stays on, file units. */
  private contact = 0
  private duty = 0
  /** The walk being tuned (undefined while running) and the ground its planted foot covers, file units. */
  private walking: Traits | undefined
  private span = 0
  /** Lowest points of each shoe at rest, with their bones and weights (from the character file, see `soles`). */
  private sole: { at: T.Vector3; by: [number, number][] }[][] = [[], []]
  private hipsOf: Hips
  private runHips: Hips
  private v = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()]
  private toeAt = new T.Vector3()
  private ankleAt = new T.Vector3()
  private toeOff = new T.Vector3()
  private q = [new T.Quaternion(), new T.Quaternion(), new T.Quaternion(), new T.Quaternion(), new T.Quaternion(), new T.Quaternion()]

  constructor(
    bones: T.Bone[],
    private style: Style,
    /** World metres per file unit. */
    private scale = 1,
  ) {
    for (const bone of bones) {
      this.b[bone.name] = bone
      this.home[bone.name] = bone.position.clone()
      const p = bone.position.clone()
      for (let up = bone.parent; up instanceof T.Bone; up = up.parent) p.add(up.position)
      this.rest[bone.name] = p
    }
    for (const s of [0, 1]) {
      this.thigh.push(this.rest['shin' + s].clone().sub(this.rest['thigh' + s]))
      this.shin.push(this.rest['foot' + s].clone().sub(this.rest['shin' + s]))
      this.ball.push(this.rest['toe' + s].clone().sub(this.rest['foot' + s]))
    }
    this.reach = this.thigh[0].length() + this.shin[0].length()
    this.contact = 0.85 * this.reach
    this.runHips = { lean: style.lean, twist: style.twist, bob: style.bob, dip: 1, roll: 0.05, sway: 0.012, width: 0.55 }
    this.hipsOf = this.runHips
  }

  /** World metres covered in one cycle (two steps) at a speed in m/s. Phase is 2π · distance / stride. */
  stride(speed: number) {
    return speed / cadence(speed)
  }

  /**
   * World metres of one walking cycle (two steps) of a person at a speed in m/s: the step grows with the leg
   * and, more slowly than the speed, with the speed, so faster walking is also quicker stepping.
   */
  walkStride(speed: number, walk: Traits) {
    return 2 * 0.78 * walk.stride * this.reach * this.scale * Math.sqrt(Math.max(0.3, speed) / 1.3)
  }

  /** Share of the cycle one foot spends on the ground at a speed (of the walk with `walk`, else of the run). */
  share(speed: number, walk?: Traits) {
    this.tune(speed, walk)
    return this.duty
  }

  private tune(speed: number, walk?: Traits) {
    if (speed === this.tuned && walk === this.tunedFor) return
    this.tuned = speed
    this.tunedFor = this.walking = walk
    if (walk) {
      // Both feet are down for a while at every step (double support), the less so the faster.
      this.duty = Math.min(0.65, Math.max(0.57, 0.63 - 0.06 * (speed - 1)))
      this.span = (this.duty * this.walkStride(speed, walk)) / this.scale
      this.hipsOf = { lean: walk.lean, twist: walk.twist, bob: 0, dip: -1, roll: walk.roll, sway: walk.sway, width: walk.width }
      // The walk sets the height of the hips at every moment (see `walkLegs`).
      return
    } else {
      this.hipsOf = this.runHips
      this.duty = Math.min(0.42, (this.contact * this.scale) / this.stride(speed))
    }
    // The highest hips from which the leg still reaches the ground through the whole contact.
    for (this.high = 0.92; this.high > 0.7; this.high -= 0.004) {
      let far = 0
      for (let k = 0; k <= 16; k++) far = Math.max(far, this.solve((k / 16) * this.duty, speed, true))
      if (far <= 0.985) break
    }
  }

  /** Where foot 0 is at a point of its own cycle: toe joint forward of the hips and above the ground, heel lift. */
  private foot(c: number, speed: number): Foot {
    if (this.walking) return this.walkFoot(c)
    const D = this.duty,
      L = this.contact,
      ty = this.rest.toe0.y
    const stand = (s: number) => {
      const heel = s < 0.35 ? mix(0.1, 0.02, smooth(s / 0.35)) : mix(0.02, 1.05, Math.pow((s - 0.35) / 0.65, 1.7))
      return { u: (0.4 - s) * L, heel }
    }
    /** Ankle of a planted foot in the forward/up plane. */
    const ankle = (s: number) => {
      const f = stand(s),
        r = this.ball[0],
        ru = -r.z,
        ry = r.y,
        co = Math.cos(f.heel),
        si = Math.sin(f.heel)
      return [f.u - (ru * co + ry * si), ty - (-ru * si + ry * co), f.heel]
    }
    if (c < D) {
      const s = c / D,
        a = ankle(s)
      return { u: a[0], y: a[1], heel: a[2], stance: true, toe: 0 }
    }
    const w = (c - D) / (1 - D),
      g = Math.min(1, Math.max(0.3, (speed - 3) / 6)),
      k = this.reach / 0.86
    const heel = w < 0.6 ? mix(1.05, -0.12, smooth(w / 0.6)) : mix(-0.12, 0.1, smooth((w - 0.6) / 0.4))
    return this.swing(
      w,
      ankle,
      () => [
        [-0.4 * k, mix(0.16, 0.46, g) * k],
        [0.02 * k, mix(0.14, 0.52, g) * k],
        [0.44 * k, mix(0.12, 0.3, g) * k],
      ],
      heel,
      Math.min(1, w / 0.15, (1 - w) / 0.15),
    )
  }

  /**
   * Swing: the ankle follows a curve from toe-off through three points to the next contact, leaving and meeting
   * the ground at the speed of the ground so that there is no jump in either. `ankle` is the planted foot over its
   * contact (0 to 1), `via` the three middle points from the ends.
   */
  private swing(w: number, ankle: (s: number) => number[], via: (a0: number[], a1: number[]) => number[][], heel: number, toe: number): Foot {
    const D = this.duty,
      e = 0.002
    const a0 = ankle(1),
      a1 = ankle(0)
    const d0 = ankle(1 - e),
      d1 = ankle(e)
    const seg = (1 - D) / 4 / D
    const pts = [[a0[0], a0[1]], ...via(a0, a1), [a1[0], a1[1]]]
    const tan = pts.map((p, i) => {
      if (i === 0) return [((a0[0] - d0[0]) / e) * seg, ((a0[1] - d0[1]) / e) * seg]
      if (i === 4) return [((d1[0] - a1[0]) / e) * seg, ((d1[1] - a1[1]) / e) * seg]
      return [(pts[i + 1][0] - pts[i - 1][0]) / 2, (pts[i + 1][1] - pts[i - 1][1]) / 2]
    })
    const n = Math.min(3, Math.floor(w * 4)),
      t = w * 4 - n,
      t2 = t * t,
      t3 = t2 * t
    const h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2]
    const at = (a: number) => h[0] * pts[n][a] + h[1] * tan[n][a] + h[2] * pts[n + 1][a] + h[3] * tan[n + 1][a]
    return { u: at(0), y: Math.max(at(1), a1[1] * 0.9), heel, stance: false, toe }
  }

  /**
   * Walking foot: the heel strikes with the toes up and the foot rolls over the heel to lie flat, stays flat
   * while the body passes over it, then rolls over the ball until the toes leave. Each roll turns about the
   * point that is on the road (heel, then ball), so nothing of the sole slides.
   */
  private walkFoot(c: number): Foot {
    const D = this.duty,
      L = this.span,
      r = this.ball[0],
      ru = -r.z,
      ry = r.y,
      ty = this.rest.toe0.y,
      ay = this.rest.foot0.y
    // Heel point under and behind the ankle; contact starts this far ahead of the hips.
    const hu = -0.4 * ru,
      hy = 0.012 - ay,
      ahead = 0.5 + 0.07 / L
    const { s1, s2 } = WALK,
      strike = 0.24,
      off = 0.7
    const ankle = (s: number) => {
      const heel = s < s1 ? -strike * (1 - smooth(s / s1)) : s < s2 ? 0 : off * Math.pow((s - s2) / (1 - s2), 1.6)
      const pu = heel < 0 ? hu : ru,
        py = heel < 0 ? hy : ry,
        co = Math.cos(heel),
        si = Math.sin(heel)
      // The ankle of the flat foot moves with the ground; a roll turns it about the pivot (heel or ball).
      return [(ahead - s) * L - ru + pu - (pu * co + py * si), ty - ry + py - (-pu * si + py * co), heel]
    }
    if (c < D) {
      const s = c / D,
        a = ankle(s)
      return { u: a[0], y: a[1], heel: a[2], stance: true, toe: s < s1 ? 1 : 0 }
    }
    const w = (c - D) / (1 - D)
    const heel = w < 0.5 ? mix(off, -0.04, smooth(w / 0.5)) : mix(-0.04, -strike, smooth((w - 0.5) / 0.5))
    return this.swing(
      w,
      ankle,
      (a0, a1) => [
        [mix(a0[0], a1[0], 0.2), a0[1] + 0.05],
        [mix(a0[0], a1[0], 0.5), ay + 0.04],
        [mix(a0[0], a1[0], 0.8), a1[1] + 0.025],
      ],
      heel,
      Math.min(1, w / 0.2),
    )
  }

  /** Pose the hips and one leg; returns how far the leg is stretched (1 = straight). With `probe` only measures. */
  private solve(phase: number, speed: number, probe = false, side = 0) {
    const [qp, qi] = [this.q[0], this.q[4]]
    const st = this.hipsOf,
      c = frac(phase),
      mid = 0.45 * this.duty,
      beat = 2 * Math.PI * (c - mid)
    const twist = -st.twist * Math.cos(2 * Math.PI * (c + 0.05)),
      roll = -st.roll * Math.cos(beat)
    qp.setFromAxisAngle(Y, twist)
      .multiply(qi.setFromAxisAngle(Z, roll))
      .multiply(qi.setFromAxisAngle(X, -st.lean * 0.45))
    const hx = -st.sway * Math.cos(beat),
      hy = this.high - st.bob * (1 + st.dip * Math.cos(2 * beat))
    return this.leg(side, this.foot(frac(c + side * 0.5), speed), hx, hy, 0, probe)
  }

  /** Pose one leg to reach a foot from hips turned by `q[0]` and moved by (hx, hy, hz); side 0 also places the hips. */
  private leg(side: number, f: Foot, hx: number, hy: number, hz: number, probe: boolean) {
    const [H, A, K, n, p] = this.v
    const [qp, qt, qs, qf, qi, qo] = this.q
    const hips = this.b.hips
    H.copy(this.rest['thigh' + side])
      .sub(this.rest.hips)
      .applyQuaternion(qp)
    H.x += hx
    H.y += hy
    H.z += this.rest.hips.z + hz
    A.set(f.x ?? this.rest['foot' + side].x * this.hipsOf.width, f.y, this.rest.hips.z - f.u)
    n.copy(A).sub(H)
    const l1 = this.thigh[side].length(),
      l2 = this.shin[side].length(),
      far = n.length() / (l1 + l2),
      d = Math.min(n.length(), (l1 + l2) * 0.999)
    if (probe) return far
    n.normalize()
    const co = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
    // The knee bends forward: the pole is the forward axis with the part along the leg removed.
    p.set(0, 0, -1).addScaledVector(n, n.z).normalize()
    K.copy(H)
      .addScaledVector(n, l1 * co)
      .addScaledVector(p, l1 * Math.sqrt(1 - co * co))
    if (side === 0) {
      hips.position.set(this.home.hips.x + hx, hy, this.home.hips.z + hz)
      hips.quaternion.copy(qp)
    }
    qt.setFromUnitVectors(n.copy(this.thigh[side]).normalize(), p.copy(K).sub(H).normalize())
    this.b['thigh' + side].quaternion.copy(qi.copy(qp).invert()).multiply(qt)
    n.copy(this.shin[side]).normalize().applyQuaternion(qt)
    qs.setFromUnitVectors(n, p.copy(A).sub(K).normalize()).multiply(qt)
    this.b['shin' + side].quaternion.copy(qi.copy(qt).invert()).multiply(qs)
    qf.setFromAxisAngle(X, -f.heel)
    this.b['foot' + side].quaternion.copy(qi.copy(qs).invert()).multiply(qf)
    // Toes lie flat while the foot is down and follow the foot in the air.
    qo.identity().slerp(qf, f.toe)
    this.b['toe' + side].quaternion.copy(qi.copy(qf).invert()).multiply(qo)
    return far
  }

  /**
   * Give the walk the shoes of the character file (positions, joints and weights as decoded): the lowest points
   * of each sole at rest, a few along its length. Skinned shoes do not follow the foot bone alone (the heel
   * takes much of the shin), so the walk measures these points to set the sole itself on the road.
   */
  soles(position: ArrayLike<number>, joints: ArrayLike<number>, weights: ArrayLike<number>, names: string[]) {
    for (const s of [0, 1]) {
      const own = ['shin' + s, 'foot' + s, 'toe' + s].map((n) => names.indexOf(n))
      const bins = new Map<number, number>()
      for (let i = 0; i < position.length / 3; i++) {
        let w = 0
        for (let k = 0; k < 4; k++) if (own.includes(joints[i * 4 + k])) w += weights[i * 4 + k]
        if (w < 250 || position[i * 3 + 1] > 0.04) continue
        // One lowest point per 3 cm of the length of the shoe.
        const bin = Math.floor(position[i * 3 + 2] / 0.03),
          best = bins.get(bin)
        if (best === undefined || position[i * 3 + 1] < position[best * 3 + 1]) bins.set(bin, i)
      }
      this.sole[s] = [...bins.values()].map((i) => ({
        at: new T.Vector3(position[i * 3], position[i * 3 + 1], position[i * 3 + 2]),
        by: [0, 1, 2, 3].filter((k) => own.includes(joints[i * 4 + k]) && weights[i * 4 + k] > 0).map((k): [number, number] => [own.indexOf(joints[i * 4 + k]), weights[i * 4 + k] / 255]),
      }))
    }
  }

  /** Highest hips (turned by `q[0]`, moved by hx and hz) from which one leg reaches its foot stretched to `most`. */
  private reachable(side: number, f: Foot, hx: number, hz: number, most: number) {
    const H = this.v[0],
      far = most * (this.thigh[side].length() + this.shin[side].length())
    H.copy(this.rest['thigh' + side])
      .sub(this.rest.hips)
      .applyQuaternion(this.q[0])
    const dx = (f.x ?? this.rest['foot' + side].x * this.hipsOf.width) - (H.x + hx),
      dz = -f.u - (H.z + hz)
    return f.y - H.y + Math.sqrt(Math.max(0, far * far - dx * dx - dz * dz))
  }

  /** Height above the road of the lowest sole point of one leg as `leg` has just posed it (Infinity without soles). */
  private low(side: number) {
    const K = this.v[2]
    const [, , qs, qf, , qo] = this.q
    // Where the leg really ends (short of the target when it cannot reach), and the toe joint.
    const ankle = this.ankleAt.copy(this.shin[side]).applyQuaternion(qs).add(K)
    const toe = this.toeAt.copy(this.ball[side]).applyQuaternion(qf).add(ankle)
    const frames: [T.Vector3, T.Quaternion, T.Vector3][] = [
      [K, qs, this.rest['shin' + side]],
      [ankle, qf, this.rest['foot' + side]],
      [toe, qo, this.rest['toe' + side]],
    ]
    let low = Infinity
    for (const p of this.sole[side]) {
      let y = 0
      for (const [b, w] of p.by) {
        const [at, q, rest] = frames[b]
        y += w * (at.y + this.toeOff.copy(p.at).sub(rest).applyQuaternion(q).y)
      }
      low = Math.min(low, y)
    }
    return low
  }

  /**
   * Both legs of the walk at a point of the cycle. The hips go as high as both feet allow (the standing leg
   * nearly straight, rounded over the top), which gives the rise over the standing foot and the dip between
   * steps by itself. A second pass lowers or lifts each foot so that its lowest sole point is on the road while it
   * is planted and never under it.
   */
  private walkLegs(c: number, speed: number) {
    const [qp, qi] = [this.q[0], this.q[4]]
    const st = this.hipsOf,
      w = this.walking!,
      D = this.duty,
      beat = 2 * Math.PI * (c - 0.45 * D)
    qp.setFromAxisAngle(Y, -st.twist * Math.cos(2 * Math.PI * (c + 0.05)))
      .multiply(qi.setFromAxisAngle(Z, -st.roll * Math.cos(beat)))
      .multiply(qi.setFromAxisAngle(X, -st.lean * 0.45))
    const hx = -st.sway * Math.cos(beat),
      top = this.rest.hips.y - 0.003
    const feet = [0, 1].map((s) => this.foot(frac(c + s * 0.5), speed))
    // How much each foot wants its lowest sole point on the road: planted until the heel rises, and the last
    // part of the swing coming down to it.
    const want = [0, 1].map((s) => {
      const k = frac(c + s * 0.5)
      if (k < D) return 1 - smooth((k / D - WALK.s2) / 0.15)
      return smooth(((k - D) / (1 - D) - 0.8) / 0.2)
    })
    const drop = [0, 0]
    for (let pass = 0; pass < 2; pass++) {
      // Smooth minimums: the hips round over the standing foot instead of stopping at a corner, and only just
      // under the top, where the standing leg is all but straight.
      const smin = (a: number, b: number, k: number) => Math.min(a, b) - (Math.max(0, k - Math.abs(a - b)) ** 2 / k) / 4
      const legs = smin(...([0, 1].map((s) => this.reachable(s, { ...feet[s], y: feet[s].y - drop[s] }, hx, 0, 0.993)) as [number, number]), w.ease)
      const hy = smin(legs, top, 0.008)
      for (const s of [0, 1]) {
        this.leg(s, { ...feet[s], y: feet[s].y - drop[s] }, hx, hy, 0, false)
        if (pass || !this.sole[s].length) continue
        const low = this.low(s) - 0.002
        drop[s] += want[s] * low + (1 - want[s]) * Math.min(0, low)
      }
    }
  }

  /** Bones the older poses do not know about go back to rest. */
  relax() {
    for (const n of ['chest', 'neck', 'clav0', 'clav1', 'hand0', 'hand1', 'toe0', 'toe1']) this.b[n].rotation.set(0, 0, 0)
    this.b.hips.position.copy(this.home.hips)
  }

  /** The run pose at a phase in radians (2π per two steps) and a speed in m/s. */
  run(phase: number, speed = 11) {
    this.tune(speed)
    const c = phase / (2 * Math.PI),
      st = this.style,
      b = this.b
    this.solve(c, speed, false, 0)
    this.solve(c, speed, false, 1)
    const turn = 2 * Math.PI * (frac(c) + 0.05),
      twist = -st.twist * Math.cos(turn),
      beat = 2 * Math.PI * (frac(c) - 0.45 * this.duty)
    // The trunk leans, turns against the hips and the head stays on the road.
    b.torso.rotation.set(-st.lean * 0.3, -twist * 0.9, 0.03 * Math.cos(beat))
    b.chest.rotation.set(-st.lean * 0.25, -twist * 1.0 + 0.02 * Math.sin(turn * 2), 0.03 * Math.cos(beat))
    b.neck.rotation.set(st.lean * 0.45, twist * 0.55, -0.02 * Math.cos(beat))
    b.head.rotation.set(st.lean * 0.4 + 0.02 * Math.cos(2 * beat + 0.6), twist * 0.3, -0.015 * Math.cos(beat + 0.4))
    for (const s of [0, 1]) {
      const out = s ? 1 : -1,
        // An arm is forward when the leg of the other side is.
        a = Math.cos(2 * Math.PI * (frac(c) + 0.03 + (s ? 0 : 0.5)) + st.skew * out),
        amp = st.arms * (1 + st.skew * out)
      b['clav' + s].rotation.set(0, -out * 0.1 * a, out * 0.05 * (1 - a))
      // Forward the hand comes up towards the chin and across the body; back the elbow opens.
      b['arm' + s].rotation.set(0.12 + amp * a, out * 0.16 * Math.max(0, a), out * (0.1 + 0.05 * Math.max(0, -a)))
      b['fore' + s].rotation.set(st.elbow + 0.38 * a - 0.12 * Math.max(0, -a), 0, -out * 0.12 * Math.max(0, a))
      b['hand' + s].rotation.set(0.12 - 0.1 * a, 0, 0)
    }
  }

  /**
   * The walk of a person with `walk` traits at a phase in radians (2π per two steps, advanced by
   * 2π · distance / walkStride) and a speed in m/s: heel strike, both feet down between steps, hips rising over
   * the standing foot and shifting onto it, the pelvis turning, arms hanging and swinging from the shoulder.
   */
  walk(phase: number, speed: number, walk: Traits) {
    this.tune(speed, walk)
    const c = frac(phase / (2 * Math.PI)),
      b = this.b,
      w = walk
    this.walkLegs(c, speed)
    const twist = -w.twist * Math.cos(2 * Math.PI * (c + 0.05)),
      beat = 2 * Math.PI * (c - 0.45 * this.duty)
    // The back bends by the stoop and turns against the pelvis; neck and head bring the eyes level again.
    b.torso.rotation.set(-0.35 * w.stoop - 0.01, -twist * 0.55, 0.02 * Math.cos(beat))
    b.chest.rotation.set(-0.45 * w.stoop + 0.01 * Math.sin(4 * Math.PI * c), -twist * 0.5, 0.015 * Math.cos(beat))
    b.neck.rotation.set(0.5 * w.stoop + 0.02, twist * 0.55, -0.012 * Math.cos(beat))
    b.head.rotation.set(0.4 * w.stoop + 0.012 * Math.cos(2 * beat + 0.6), twist * 0.45, -0.01 * Math.cos(beat + 0.4))
    for (const s of [0, 1]) {
      const out = s ? 1 : -1,
        turn = 2 * Math.PI * (c + 0.04 + (s ? 0 : 0.5)) + w.skew * out,
        // An arm is forward when the leg of the other side is; the forearm follows a little later.
        a = Math.cos(turn),
        amp = w.arms * (1 + w.skew * out)
      b['clav' + s].rotation.set(0, -out * 0.03 * a, w.shoulder + out * 0.01 * (1 - a))
      b['arm' + s].rotation.set(0.03 + amp * a, 0, out * (0.075 + 0.01 * (1 - a)))
      b['fore' + s].rotation.set(w.elbow + 0.7 * amp * Math.max(0, Math.cos(turn - 0.5)), 0, 0)
      b['hand' + s].rotation.set(0.1 + 0.12 * amp * Math.cos(turn - 0.9), 0, -out * 0.06)
    }
  }

  /**
   * Standing about at a time in seconds: feet planted, the weight going from one leg to the other now and then
   * (the hip of the free leg drops and its knee bends), a slow sway over the ankles, breathing, arms hanging.
   */
  stand(t: number, walk: Traits) {
    const b = this.b,
      w = walk,
      seed = w.seed,
      [qp, qi] = [this.q[0], this.q[4]]
    const span = 4 + 3 * hash(seed, 60),
      k = Math.floor(t / span)
    const side = (i: number) => (i % 2 ? 1 : -1) * (0.55 + 0.45 * hash(seed, 700 + i))
    const weight = mix(side(k - 1), side(k), smooth((t - k * span) / 1.6))
    const roll = -0.05 * weight,
      twist = 0.04 * weight + 0.015 * Math.sin(0.31 * t + seed)
    qp.setFromAxisAngle(Y, twist)
      .multiply(qi.setFromAxisAngle(Z, roll))
      .multiply(qi.setFromAxisAngle(X, -w.lean * 0.45))
    const hx = -0.032 * weight + 0.004 * Math.sin(0.83 * t + seed),
      hz = 0.006 * Math.sin(0.57 * t + 2 * seed)
    const ay = this.rest.foot0.y
    const feet: Foot[] = [0, 1].map((s) => ({
      u: (s ? -0.02 : 0.03) + 0.05 * (hash(seed, 80 + s) - 0.5),
      y: ay,
      heel: 0,
      stance: true,
      toe: 0,
      x: this.rest['foot' + s].x * (0.52 + 0.1 * hash(seed, 82)),
    }))
    // The highest hips both legs reach from: the standing leg straight, the free one bent.
    const hy = Math.min(this.rest.hips.y - 0.004, this.reachable(0, feet[0], hx, hz, 0.995), this.reachable(1, feet[1], hx, hz, 0.995))
    this.leg(0, feet[0], hx, hy, hz, false)
    this.leg(1, feet[1], hx, hy, hz, false)
    const breath = Math.sin((2 * Math.PI * t) / (3.8 + hash(seed, 90)))
    b.torso.rotation.set(-0.35 * w.stoop + 0.006 * Math.sin(0.6 * t), -twist * 0.6, 0.035 * weight)
    b.chest.rotation.set(-0.45 * w.stoop + 0.012 * breath, -twist * 0.3, 0.02 * weight)
    b.neck.rotation.set(0.5 * w.stoop + 0.02, 0, -0.03 * weight)
    b.head.rotation.set(0.4 * w.stoop - 0.004 * breath, 0, -0.02 * weight)
    for (const s of [0, 1]) {
      const out = s ? 1 : -1,
        drift = Math.sin(0.7 * t + s * 2 + seed)
      b['clav' + s].rotation.set(0, 0, w.shoulder + out * 0.012 * breath)
      b['arm' + s].rotation.set(0.04 + 0.02 * drift, 0, out * (0.08 + 0.02 * weight * out))
      b['fore' + s].rotation.set(w.elbow * 0.8 + 0.03 * drift, 0, 0)
      b['hand' + s].rotation.set(0.12, 0, -out * 0.08)
    }
  }

  /** Turn the head (yaw, to the left positive) and tilt it (pitch, down positive), shared by chest, neck and head. */
  look(yaw: number, pitch: number) {
    const b = this.b
    b.chest.rotation.y += 0.12 * yaw
    b.neck.rotation.y += 0.38 * yaw
    b.head.rotation.y += 0.5 * yaw
    b.neck.rotation.x += 0.4 * pitch
    b.head.rotation.x += 0.6 * pitch
  }
}
