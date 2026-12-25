import * as T from 'three'
import type { Tier } from '../look'
import { config } from '../config'
import { day } from './daytime'
import { stepLength } from './chasecam'
import { marked, spread, steam, warmth, wave } from './brew'
/**
 * Small render-side particles in one instanced draw: dust on a hit, under the feet and where a body lands, sparks and a
 * flash on a tag, a glow behind every bundle in sight, a short trail while an actor dashes, a burst when a wallet grows, a
 * bubble around a shielded runner that breaks into shards. Driven by state changes seen by the view, never by
 * the simulation; variation comes from a hash of the tick and index (no random numbers), so captures repeat.
 * Camera-facing quads with a soft falloff: no texture, no depth writes.
 */
export type Kind = 'dust' | 'spark' | 'trail' | 'cash' | 'step' | 'slam' | 'flash' | 'notes' | 'shard' | 'steam'
/** Per kind: count, r, g, b, alpha, life, life spread, start size, end size, speed, lift, gravity, drag. */
const kinds: Record<Kind, number[]> = {
  dust: [6, 0.97, 0.9, 0.78, 0.7, 0.5, 0.2, 0.2, 0.95, 2.3, 1.35, -2.9, 3.4],
  spark: [10, 1, 0.75, 0.21, 1, 0.34, 0.15, 0.5, 0.05, 2.8, 1.3, -9, 2.8],
  trail: [1, 0.49, 0.89, 1, 0.87, 0.29, 0.05, 0.13, 0.018, 0.11, 0.42, -1.4, 2],
  cash: [6, 0.49, 1, 0.53, 1, 0.46, 0.11, 0.19, 0.05, 2.1, 3, -7, 1.9],
  step: [3, 0.97, 0.93, 0.86, 0.6, 0.42, 0.16, 0.2, 0.72, 0.7, 0.85, -0.9, 3],
  slam: [9, 0.97, 0.91, 0.8, 0.7, 0.62, 0.3, 0.3, 1.45, 3.6, 1.1, -1.4, 3.2],
  flash: [1, 1, 0.93, 0.6, 0.9, 0.3, 0, 0.3, 2.3, 0, 0, 0, 1],
  notes: [10, 0.55, 1, 0.55, 1, 0.7, 0.25, 0.26, 0.12, 2.9, 3.6, -7.5, 1.6],
  shard: [14, 0.5, 0.84, 1, 1, 0.62, 0.25, 0.42, 0.16, 3.4, 2.2, -8, 1.5],
  steam: [1, 1, 0.98, 0.94, 0.62, 0.7, 0.3, 0.24, 0.95, 0.35, 1.9, 0.4, 1.2],
}
const code = { dust: 1, spark: 2, trail: 3, cash: 4, edge: 5, step: 6, slam: 7, flash: 8, notes: 9, shard: 11, steam: 15 }
/** Shape of a bundle's glow in the shader: drawn from the bundles themselves, it takes no slot of the pool. */
const glowShape = 10
/** Shape of the shield's bubble: one quad around the runner, drawn from the state, no slot of the pool. */
const bubbleShape = 12
/** Shapes of the whistle: the light behind a runner it points out, and its wave over the road. Drawn from the state too. */
const markShape = 13,
  waveShape = 14
/** The bubble's width in metres, the height of its middle, and the ticks before its end in which it flickers. */
const bubble = { size: 2.35, y: 1, ending: 120 }
/** Farthest bundle with a glow (metres); it fades in over the last third. */
const glowFar = 72
/** Dust off the ground by place: strength and colour. Trodden earth gives most, swept halls almost none. */
const earth = [1.25, 0.98, 0.84, 0.62] as const
const asphalt = [1, 0.97, 0.93, 0.86] as const
const hall = [0.5, 0.8, 0.8, 0.82] as const
const soils: Record<string, readonly number[]> = { courtyard: earth, park: earth, fork: earth, street: asphalt, bridge: asphalt, lane: asphalt, pavement: asphalt, crossing: asphalt, turn: asphalt }
const profiles = [kinds.dust, kinds.spark, kinds.trail, kinds.cash, kinds.trail, kinds.step, kinds.slam, kinds.flash, kinds.notes, kinds.notes, kinds.shard, kinds.shard, kinds.shard, kinds.shard, kinds.steam]
/** Fewer in a burst on medium, whose pool is smaller. */
const medium: Partial<Record<Kind, number>> = { spark: 6, step: 1, slam: 6, notes: 6, shard: 9 }
/** Pool size by tier: lite has no particles. */
export const particleCap = (tier: Tier) => (tier === 'max' ? 64 : tier === 'medium' ? 24 : 0)
/** Knock-down ticks left when the body meets the road (skins/poses.ts: 57 to 38 is the fall). */
const landed = 42
/** Speed (m/s) at which the runner's wake draws the dust of a step along. */
const wake = 4.5
/** Integer hash to 0..1. */
export function hash(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
type Who = { hit: number; wallet: number; dashT?: number; z?: number; lean?: number; knock?: number; shieldUntil?: number; absorbed?: number; perk?: number }
/** The part of the simulation state the particles read (the optional `dashT` arrives with the dash step). */
export type Seen = { tick: number; result: string | null; runner: Who; chaser: Who }
export type Particles = ReturnType<typeof particles>
export function particles(tier: Tier) {
  const cap = particleCap(tier)
  if (!cap) return undefined
  const geometry = new T.PlaneGeometry(1, 1)
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  const tint = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('tint', tint)
  const kick = { value: 0 }
  const material = new T.ShaderMaterial({
    // Dust is lit by the hour's sky light; sparks, cash and glows shine by themselves.
    uniforms: { kick, air: day.env },
    // Pack size, kind, phase and age in the first column and trail direction in the second.
    vertexShader: `uniform float kick;attribute vec4 tint;varying vec4 vT;varying vec2 vP;varying float shape;varying float vA;
void main(){
  vA=instanceMatrix[0].z;
  vT=tint; vP=position.xy*2.0;
  vec4 data=instanceMatrix[0];
  float size=data.x, a=data.z, t=data.w;
  shape=data.y;
  vec4 c=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.0);
  vec2 dir=vec2(cos(a),sin(a));
  vec2 ortho=vec2(-dir.y,dir.x);
  if(shape==5.0 && kick>0.0){
    // Medium reuses trail quads at the edges of the screen. Keep the centre clear.
    vec2 edge=dir/max(abs(dir.x),abs(dir.y));
    vec2 xy=edge*(0.59+0.58*t+0.215*vP.x)+ortho*0.011*vP.y*(1.0+0.65*vP.x);
    gl_Position=vec4(xy,-0.99,1.0);
    vT.a*=smoothstep(0.0,0.10,t)*smoothstep(0.0,4.0,kick);
    return;
  }
  if(shape==3.0 || shape==5.0){
    vec3 along=mat3(modelViewMatrix)*instanceMatrix[1].xyz;
    c.xyz+=along*position.x*1.95;
    c.xy+=vec2(-along.y,along.x)*position.y*size/max(length(along.xy),0.001);
  }else if(shape==2.0){
    // The result captures the first contact frame. Start outside the overlapping bodies.
    c.xy+=dir*(0.56+0.19*sin(7.0*a)+t*0.85+position.x*size)+ortho*position.y*size*0.21;
  }else if(shape==14.0){
    // Flat on the road.
    c=modelViewMatrix*vec4(instanceMatrix[3].xyz+vec3(position.x,0.0,-position.y)*size,1.0);
  }else if(shape==10.0 || shape==13.0){
    // Behind the bundle or the runner, who stays as it is.
    c.xyz+=normalize(c.xyz)*0.6;
    c.xy+=position.xy*size;
  }else if(shape==11.0){
    c.xy+=(dir*position.x+ortho*position.y)*size;
  }else if(shape==4.0 || shape==9.0){
    c.xy+=(dir*position.x+ortho*position.y*0.59)*size;
  }else{
    c.xy+=position.xy*size;
  }
  gl_Position=projectionMatrix*c;
  if(shape==1.0 || shape==6.0 || shape==7.0){
    // Tested as if a metre nearer: the road would cut the lower half off a puff that lies on it.
    vec4 near=projectionMatrix*vec4(c.xyz-normalize(c.xyz),1.0);
    gl_Position.z=near.z/near.w*gl_Position.w;
  }
}`,
    fragmentShader: `uniform vec3 air;varying vec4 vT;varying vec2 vP;varying float shape;varying float vA;
// Direction of this point from the middle, turned by an angle (no atan: its seam shows on some drivers).
vec2 turned(float a){vec2 p=vP/max(length(vP),0.001);float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
// Cosine of four times that direction's angle.
float folded(vec2 p){float c=2.0*p.x*p.x-1.0;return 2.0*c*c-1.0;}
void main(){
  // Interpolated, a whole number may come out a hair off.
  float kind=floor(shape+0.5);
  float f=max(0.0,1.0-dot(vP,vP));
  if(kind==1.0 || kind==6.0 || kind==7.0 || kind==15.0){
    // A puff with a ragged edge, darker underneath.
    vec2 q=turned(vA*3.0);
    float d=dot(vP,vP)*(1.0+0.2*q.x*(4.0*q.x*q.x-3.0)+0.12*q.x*q.y);
    f=max(0.0,1.0-d);
    gl_FragColor=vec4(vT.rgb*(0.86+0.16*vP.y)*min(air*1.15,vec3(1.0)),vT.a*f*sqrt(f));
    return;
  }
  if(kind==8.0){
    // A ring running outwards over a short bright star.
    float r=length(vP), c=folded(turned(vA));
    float ring=smoothstep(0.66,0.9,r)*(1.0-smoothstep(0.9,1.0,r));
    float star=pow(abs(c),12.0)*max(0.0,0.9-r)*vT.a;
    gl_FragColor=vec4(mix(vT.rgb,vec3(1.0),star),vT.a*min(1.0,ring+star));
    return;
  }
  if(kind==10.0){
    // Soft halo with eight slowly turning rays, fading out where it meets the road.
    float r=length(vP), c=folded(turned(vA));
    float rays=0.1+0.9*c*c;
    float halo=smoothstep(1.0,0.4,r)*smoothstep(-0.8,-0.3,vP.y);
    gl_FragColor=vec4(vT.rgb,vT.a*halo*(0.45+0.55*rays));
    return;
  }
  if(kind==11.0){
    // A splinter of glass: a slim triangle, brightest along one edge.
    float edge=min(vP.y+0.8,0.75-abs(vP.x*1.5)-vP.y*0.85);
    if(edge<0.0) discard;
    gl_FragColor=vec4(mix(vec3(1.0),vT.rgb,smoothstep(0.0,0.3,edge)),vT.a*(0.6+0.4*step(edge,0.14)));
    return;
  }
  if(kind==12.0){
    // A bubble of glass panes: clear in the middle, bright at the rim, a gleam running over it.
    float r=length(vP);
    if(r>1.0) discard;
    float bulge=sqrt(1.0-r*r);
    vec2 q=vP/(0.55+0.45*bulge)*3.6+vec2(0.0,vA);
    // Distance to the nearest edge of a honeycomb.
    vec2 cell=vec2(1.0,1.7320508);
    vec2 a=mod(q,cell)-cell*0.5, b=mod(q-cell*0.5,cell)-cell*0.5;
    vec2 g=abs(dot(a,a)<dot(b,b)?a:b);
    float comb=smoothstep(0.42,0.5,max(g.x,dot(g,vec2(0.5,0.8660254))));
    float rim=pow(1.0-bulge,1.8);
    float gleam=exp(-18.0*pow(vP.x*0.6+vP.y-1.9*fract(vA*0.45)*1.6+1.5,2.0));
    float a1=(0.05+0.85*rim+0.42*comb*(0.12+r*r)+0.22*gleam)*(1.0-smoothstep(0.96,1.0,r));
    gl_FragColor=vec4(mix(vT.rgb,vec3(1.0),0.55*rim+0.4*gleam),vT.a*min(1.0,a1));
    return;
  }
  if(kind==13.0){
    // A warm light round the runner inside a turning ring of four arcs.
    float r=length(vP), c=folded(turned(vA));
    float arcs=smoothstep(0.0,0.35,c)*smoothstep(0.8,0.86,r)*(1.0-smoothstep(0.94,1.0,r));
    float halo=0.75*pow(max(0.0,1.0-r),0.8);
    gl_FragColor=vec4(mix(vT.rgb,vec3(1.0),0.35*arcs),vT.a*min(1.0,arcs+halo));
    return;
  }
  if(kind==14.0){
    // A front with a paler one behind it.
    float r=length(vP);
    float front=smoothstep(0.72,0.96,r)*(1.0-smoothstep(0.96,1.0,r));
    float second=0.5*smoothstep(0.42,0.6,r)*(1.0-smoothstep(0.6,0.64,r));
    gl_FragColor=vec4(mix(vT.rgb,vec3(1.0),0.4*front),vT.a*(front+second));
    return;
  }
  if(kind==4.0 || kind==9.0) f=1.0-smoothstep(0.68,1.0,max(abs(vP.x),abs(vP.y)));
  else f*=1.0-0.42*vP.x;
  gl_FragColor=vec4(mix(vT.rgb,vec3(1.0),0.58*f),vT.a*f);
}`,
    transparent: true,
    depthWrite: false,
  })
  const mesh = new T.InstancedMesh(geometry, material, cap)
  // Only the player's kick enables screen streaks. An opponent dashing alone leaves a world trail.
  if (tier === 'medium') mesh.onBeforeRender = (_, __, camera) => { kick.value = camera.userData.chaseKick ?? 0 }
  mesh.name = 'particles'
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const matrix = mesh.instanceMatrix.array as Float32Array
  // Count 0 draws nothing; the mesh stays visible until the first update so shader warm-up compiles it.
  mesh.count = 0
  // Per slot: position, velocity, age, life, sizes, colour, alpha, shape, angle and heading.
  const pos = new Float32Array(cap * 3),
    vel = new Float32Array(cap * 3),
    age = new Float32Array(cap),
    life = new Float32Array(cap),
    size = new Float32Array(cap * 2),
    rgba = new Float32Array(cap * 4),
    kindId = new Uint8Array(cap),
    phase = new Float32Array(cap),
    direction = new Float32Array(cap * 3)
  let next = 0
  /** Metres between footfalls of the runner and the chaser. */
  const pace = [stepLength(config.speed.runner), stepLength(config.speed.chaser)]
  function emit(kind: Kind, x: number, y: number, z: number, seed: number) {
    const count = tier === 'medium' ? (medium[kind] ?? kinds[kind][0]) : kinds[kind][0]
    const k = kinds[kind]
    for (let i = 0; i < count; i++) {
      const s = next
      next = (next + 1) % cap
      const h = (seed * 8 + i) * 5 + code[kind]
      const a = ((i + hash(h) * 0.65) / count) * Math.PI * 2,
        v = k[9] * (0.5 + 0.5 * hash(h + 101))
      pos[s * 3] = x
      pos[s * 3 + 1] = y
      pos[s * 3 + 2] = z
      vel[s * 3] = Math.cos(a) * v
      vel[s * 3 + 1] = k[10] * (0.6 + 0.4 * hash(h + 202))
      vel[s * 3 + 2] = Math.sin(a) * v
      age[s] = 0
      life[s] = k[5] + k[6] * hash(h + 303)
      size[s * 2] = k[7]
      size[s * 2 + 1] = k[8]
      rgba[s * 4] = k[1]
      rgba[s * 4 + 1] = k[2]
      rgba[s * 4 + 2] = k[3]
      rgba[s * 4 + 3] = k[4]
      kindId[s] = code[kind]
      phase[s] = a
      if (kind === 'trail') {
        direction[s * 3] = direction[s * 3 + 1] = 0
        direction[s * 3 + 2] = 1
      }
    }
  }
  /** Integrate linear horizontal drag and vertical gravity independently of frame subdivision. */
  function advance(d: number) {
    if (!Number.isFinite(d) || d <= 0) return
    for (let s = 0; s < cap; s++) {
      if (life[s] <= 0) continue
      age[s] += d
      if (age[s] >= life[s]) {
        life[s] = 0
        continue
      }
      const k = profiles[kindId[s] - 1]
      const drag = Math.exp(-k[12] * d)
      const travel = (1 - drag) / k[12]
      for (let j = 0; j < 3; j++) {
        const index = s * 3 + j
        if (j === 1) {
          pos[index] += (vel[index] + 0.5 * k[11] * d) * d
          vel[index] += k[11] * d
        } else {
          pos[index] += vel[index] * travel
          vel[index] *= drag
        }
      }
    }
  }
  function update(dt: number) {
    advance(dt)
    let n = 0
    for (let s = 0; s < cap; s++) {
      if (!life[s]) continue
      const t = age[s] / life[s], id = kindId[s]
      const m = n * 16
      const blend = t * t * (3 - 2 * t)
      matrix[m] = size[s * 2] + (size[s * 2 + 1] - size[s * 2]) * blend
      matrix[m + 1] = id
      matrix[m + 2] = phase[s] + (id === code.cash || id === code.notes ? t * 5 : id === code.shard ? t * 7 : 0)
      matrix[m + 3] = t
      if (id === code.trail || id === code.edge) for (let j = 0; j < 3; j++) matrix[m + 4 + j] = direction[s * 3 + j]
      matrix[m + 12] = pos[s * 3]
      matrix[m + 13] = pos[s * 3 + 1]
      matrix[m + 14] = pos[s * 3 + 2]
      for (let j = 0; j < 3; j++) tint.array[n * 4 + j] = rgba[s * 4 + j]
      tint.array[n * 4 + 3] = rgba[s * 4 + 3] * (1 - blend)
      n++
    }
    if (n || mesh.count) {
      mesh.instanceMatrix.needsUpdate = true
      tint.needsUpdate = true
    }
    mesh.count = n
    mesh.visible = n > 0
  }
  // The last state seen: compare hit and wallet edges only after a baseline.
  let tick = -1,
    result: string | null = null
  const hit = [0, 0],
    wallet = [0, 0],
    stride = [-1, -1],
    lean = [0, 0],
    knock = [0, 0]
  let soil = asphalt as readonly number[]
  /** Dust of the place's ground: `emit` in its colour and strength, drawn along at (wx, wz) m/s. */
  function puff(kind: Kind, x: number, y: number, z: number, seed: number, wx = 0, wz = 0) {
    const from = next
    emit(kind, x, y, z, seed)
    for (let s = from; s !== next; s = (s + 1) % cap) {
      vel[s * 3] += wx
      vel[s * 3 + 2] += wz
      rgba[s * 4] = soil[1]
      rgba[s * 4 + 1] = soil[2]
      rgba[s * 4 + 2] = soil[3]
      rgba[s * 4 + 3] = Math.min(0.85, rgba[s * 4 + 3] * soil[0])
    }
  }
  const previous = [new T.Vector3(), new T.Vector3()]
  const trailTick = [-2, -2], sequence = [0, 0]
  /** Dust as each foot leaves the road, a skid at a lane change, a cloud where a body comes down. */
  function steps(a: Who, at: T.Vector3, last: T.Vector3, i: number, fresh: boolean) {
    // A foot leaves the road 0.7 of a step after it landed (visual/gait.ts).
    const n = Math.floor(a.z! / pace[i] - 0.7),
      turned = a.lean ?? 0,
      down = a.knock ?? 0
    if (!fresh && !result) {
      const dx = at.x - last.x, dz = at.z - last.z, length = Math.hypot(dx, dz)
      const seed = tick * 2 + i
      if (length > 0 && length < 2) {
        const fx = dx / length, fz = dz / length, foot = n & 1 ? 0.12 : -0.12
        if (n > stride[i] && !down) puff('step', at.x - fx * 0.35 - fz * foot, at.y + 0.06, at.z - fz * 0.35 + fx * foot, seed, fx * wake, fz * wake)
        // The outer foot pushes off.
        if (Math.abs(turned) > Math.abs(lean[i])) for (let k = 0; k < 2; k++) puff('step', at.x + fz * Math.sign(turned) * 0.25, at.y + 0.06, at.z - fx * Math.sign(turned) * 0.25, seed + 7 + k, fx * wake, fz * wake)
      }
      if (knock[i] > landed && down <= landed && down) puff('slam', at.x, at.y + 0.12, at.z, seed)
    }
    stride[i] = n
    lean[i] = turned
    knock[i] = down
  }
  function side(a: Who, at: T.Vector3, i: number, fresh: boolean) {
    if (!fresh) {
      if (a.hit > hit[i]) emit('dust', at.x, at.y + 0.25, at.z, tick * 2 + i)
      if (a.wallet > wallet[i]) emit('cash', at.x, at.y + 0.95, at.z, tick * 2 + i)
      // Handed over at a tag: the notes fly from the runner's hands.
      if (a.wallet < wallet[i]) {
        emit('notes', at.x, at.y + 1.15, at.z, tick * 2 + i)
        emit('flash', at.x, at.y + 1.15, at.z, tick)
      }
    }
    const last = previous[i]
    if (a.z !== undefined) steps(a, at, last, i, fresh)
    if ((a.dashT ?? 0) <= 0) trailTick[i] = -2
    else if (tick - trailTick[i] >= 2 && !result) {
      const dx = fresh ? 0 : last.x - at.x, dz = fresh ? 1 : last.z - at.z
      const length = Math.hypot(dx, dz)
      const x = length ? dx / length : 0, z = length ? dz / length : 1
      const s = next, j = sequence[i]++
      const offset = (j & 1 ? 1 : -1) * (0.18 + hash(tick) * 0.12)
      emit('trail', at.x + z * offset, at.y + 0.17 + hash(tick + 1) * 0.22, at.z - x * offset, tick * 2 + i)
      direction[s * 3] = x
      direction[s * 3 + 2] = z
      if (tier === 'medium' && (j % 4 === 1 || j % 4 === 2)) {
        kindId[s] = code.edge
        phase[s] = (j & 1 ? Math.PI : 0) + 1.16 * Math.sin(j * 3.7)
      }
      // The sprint of a coffee burns: warmer, longer and thicker strokes.
      if (!i && hot) {
        rgba.set([1, 0.5 + 0.3 * hash(tick + 2), 0.16], s * 4)
        size[s * 2] *= 1.7
        life[s] *= 1.6
      }
      trailTick[i] = tick
    }
    last.copy(at)
    hit[i] = a.hit
    wallet[i] = a.wallet
  }
  /** Compare the state with the last one seen, emit at the actors' positions, after ageing previous bursts. */
  function watch(state: Seen, runner: T.Vector3, chaser: T.Vector3, dt: number) {
    const fresh = tick < 0 || state.tick < tick
    if (fresh) {
      life.fill(0)
      next = sequence[0] = sequence[1] = 0
      trailTick[0] = trailTick[1] = -2
    }
    advance(dt)
    const caught = state.result === 'chaser' && result !== 'chaser' && (tick < 0 || !fresh)
    result = state.result
    tick = state.tick
    hot = burns(state.runner, tick)
    const hx = runner.x - previous[0].x,
      hz = runner.z - previous[0].z,
      far = Math.hypot(hx, hz) || 1
    side(state.runner, runner, 0, fresh)
    side(state.chaser, chaser, 1, fresh)
    if (caught) {
      emit('flash', (runner.x + chaser.x) / 2, Math.max(runner.y, chaser.y) + 1.1, (runner.z + chaser.z) / 2, tick)
      emit('spark', (runner.x + chaser.x) / 2, Math.max(runner.y, chaser.y) + 1.1, (runner.z + chaser.z) / 2, tick)
    }
    const cup = state.runner.perk ? tick - state.runner.perk : steam
    if (!fresh && cup >= 0 && cup < steam && tick >= steamed + 4 && !result) {
      steamed = tick
      const s = next
      emit('steam', runner.x + 0.3 * (hash(tick) - 0.5), runner.y + 1.45, runner.z, tick)
      // Carried along by the runner at first.
      vel[s * 3] += (hx / far) * wake * 1.5
      vel[s * 3 + 2] += (hz / far) * wake * 1.5
    } else if (tick < steamed) steamed = -9
    update(0)
    extra = 0
    shield(state.runner, runner, dt, fresh)
    const since = state.chaser.perk ? tick - state.chaser.perk : -1
    if (since < 0 || result) return
    if (since < wave.ticks) place(waveShape, spread(since) * 2, 0, chaser, 0.07, 1, 0.8, 0.2, 0.95 * (1 - (since / wave.ticks) ** 2))
    const lit = marked(since)
    if (lit > 0) place(markShape, 3.1 * (1.25 - 0.25 * lit) * (1 + 0.04 * Math.sin(tick * 0.3)), tick * 0.05, runner, 1.05, 1, 0.78, 0.2, 0.95 * lit)
  }
  const burns = warmth()
  let worn = 0,
    absorbed = -1,
    steamed = -9,
    extra = 0,
    hot = false
  /** One quad drawn from the state this frame: it takes free room, or the place of the newest particles when there is none. */
  function place(shape: number, size: number, phase: number, at: T.Vector3, up: number, r: number, g: number, b: number, a: number) {
    const n = mesh.count < cap ? mesh.count++ : cap - 1 - extra
    extra++
    const m = n * 16
    matrix[m] = size
    matrix[m + 1] = shape
    matrix[m + 2] = phase
    matrix[m + 3] = 0
    matrix[m + 12] = at.x
    matrix[m + 13] = at.y + up
    matrix[m + 14] = at.z
    tint.array.set([r, g, b, a], n * 4)
    mesh.visible = true
    mesh.instanceMatrix.needsUpdate = true
    tint.needsUpdate = true
  }
  /** The shield: its bubble grows round the runner, flickers before its time is up, and breaks when it takes a hit. */
  function shield(a: Who, at: T.Vector3, dt: number, fresh: boolean) {
    const left = (a.shieldUntil ?? 0) - tick,
      broke = a.absorbed ?? -1
    if (!fresh && broke > absorbed) {
      const from = next
      emit('shard', at.x, at.y + bubble.y, at.z, tick)
      // Off the bubble's skin, all round and drawn along with the runner.
      for (let s = from; s !== next; s = (s + 1) % cap) {
        const h = hash(tick + s * 7)
        pos[s * 3] += Math.cos(phase[s]) * 0.85
        pos[s * 3 + 1] += (h - 0.5) * 1.7
        pos[s * 3 + 2] += Math.sin(phase[s]) * 0.85 - wake * 0.1
        vel[s * 3 + 1] += (h - 0.4) * 2
      }
      emit('flash', at.x, at.y + bubble.y, at.z, tick)
    }
    absorbed = broke
    if (left <= 0 || result) return void (worn = 0)
    worn += dt
    const grow = Math.min(1, worn / 0.28)
    place(bubbleShape, bubble.size * grow * (1 + 0.35 * Math.sin(Math.PI * grow) + 0.012 * Math.sin(worn * 5)), worn, at, bubble.y, 0.36, 0.76, 1, left < bubble.ending && left % 20 < 7 ? 0.25 : 0.95)
  }
  /** After `watch`: a glow at each of the bundles drawn this frame, in the room the particles leave. */
  function glow(bundles: T.InstancedMesh, time: number, camera: T.Vector3) {
    const from = bundles.instanceMatrix.array
    let n = mesh.count
    for (let i = 0; i < bundles.count && n < cap; i++) {
      const x = from[i * 16 + 12], y = from[i * 16 + 13], z = from[i * 16 + 14]
      // The second half of a crossed pair.
      if (i && Math.hypot(x - from[i * 16 - 4], z - from[i * 16 - 2]) < 0.5) continue
      const far = Math.hypot(x - camera.x, z - camera.z)
      if (far > glowFar) continue
      const m = n * 16
      matrix[m] = (2 + 0.018 * far) * (1 + 0.07 * Math.sin(time * 5 + z))
      matrix[m + 1] = glowShape
      matrix[m + 2] = time * 0.8 + z
      matrix[m + 12] = x
      matrix[m + 13] = y
      matrix[m + 14] = z
      tint.array[n * 4] = 1
      tint.array[n * 4 + 1] = 0.86
      tint.array[n * 4 + 2] = 0.3
      tint.array[n * 4 + 3] = 0.8 * Math.min(1, (3 * (glowFar - far)) / glowFar)
      n++
    }
    if (n === mesh.count) return
    mesh.count = n
    mesh.visible = true
    mesh.instanceMatrix.needsUpdate = true
    tint.needsUpdate = true
  }
  function dispose() {
    mesh.removeFromParent()
    mesh.dispose()
    geometry.dispose()
    material.dispose()
  }
  return {
    mesh, cap, emit, update, watch, glow, dispose,
    /** Place underfoot (places.ts id): sets the dust. */
    set soil(place: string) { soil = soils[place] ?? hall },
    arrays: [pos, vel, age, life, size, rgba, kindId, phase, direction] as const,
  }
}
