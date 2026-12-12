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

type Foot = { u: number; y: number; heel: number; stance: boolean; toe: number }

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
  /** Length of ground a foot stays on, file units. */
  private contact = 0
  private duty = 0
  private v = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()]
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
  }

  /** World metres covered in one cycle (two steps) at a speed in m/s. Phase is 2π · distance / stride. */
  stride(speed: number) {
    return speed / cadence(speed)
  }

  /** Share of the cycle one foot spends on the ground at a speed. */
  share(speed: number) {
    this.tune(speed)
    return this.duty
  }

  private tune(speed: number) {
    if (speed === this.tuned) return
    this.tuned = speed
    this.duty = Math.min(0.42, (this.contact * this.scale) / this.stride(speed))
    // The highest hips from which the leg still reaches the ground through the whole contact.
    for (this.high = 0.92; this.high > 0.7; this.high -= 0.004) {
      let far = 0
      for (let k = 0; k <= 16; k++) far = Math.max(far, this.solve((k / 16) * this.duty, speed, true))
      if (far <= 0.985) break
    }
  }

  /** Where foot 0 is at a point of its own cycle: toe joint forward of the hips and above the ground, heel lift. */
  private foot(c: number, speed: number): Foot {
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
    // Swing: the ankle follows a curve from toe-off, up behind, through under the hips, to the next contact,
    // leaving and meeting the ground at the speed of the ground so that there is no jump in either.
    const w = (c - D) / (1 - D),
      g = Math.min(1, Math.max(0.3, (speed - 3) / 6)),
      k = this.reach / 0.86,
      e = 0.002
    const a0 = ankle(1),
      a1 = ankle(0)
    const d0 = ankle(1 - e),
      d1 = ankle(e)
    const seg = (1 - D) / 4 / D
    const pts = [
      [a0[0], a0[1]],
      [-0.4 * k, mix(0.16, 0.46, g) * k],
      [0.02 * k, mix(0.14, 0.52, g) * k],
      [0.44 * k, mix(0.12, 0.3, g) * k],
      [a1[0], a1[1]],
    ]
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
    const heel = w < 0.6 ? mix(1.05, -0.12, smooth(w / 0.6)) : mix(-0.12, 0.1, smooth((w - 0.6) / 0.4))
    return { u: at(0), y: Math.max(at(1), a1[1] * 0.9), heel, stance: false, toe: Math.min(1, w / 0.15, (1 - w) / 0.15) }
  }

  /** Pose the hips and one leg; returns how far the leg is stretched (1 = straight). With `probe` only measures. */
  private solve(phase: number, speed: number, probe = false, side = 0) {
    const [H, A, K, n, p] = this.v
    const [qp, qt, qs, qf, qi, qo] = this.q
    const st = this.style,
      c = frac(phase),
      mid = 0.45 * this.duty,
      beat = 2 * Math.PI * (c - mid)
    const twist = -st.twist * Math.cos(2 * Math.PI * (c + 0.05)),
      roll = -0.05 * Math.cos(beat)
    qp.setFromAxisAngle(Y, twist)
      .multiply(qi.setFromAxisAngle(Z, roll))
      .multiply(qi.setFromAxisAngle(X, -st.lean * 0.45))
    const hips = this.b.hips
    const hx = -0.012 * Math.cos(beat),
      hy = this.high - st.bob * (1 + Math.cos(2 * beat))
    H.copy(this.rest['thigh' + side])
      .sub(this.rest.hips)
      .applyQuaternion(qp)
    H.x += hx
    H.y += hy
    H.z += this.rest.hips.z
    const f = this.foot(frac(c + side * 0.5), speed)
    A.set(this.rest['foot' + side].x * 0.55, f.y, this.rest.hips.z - f.u)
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
      hips.position.set(this.home.hips.x + hx, hy, this.home.hips.z)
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
}
