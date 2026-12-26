import * as T from 'three'
import type { Tier } from '../look'
import type { Actor } from '../simulation'
import type { Look } from './daytime'
import { inkLines, type InkWidth } from './ink'
import { streakCount, streaks, streakTarget } from './streaks'
import { rimColour } from './rim'
import { seam } from './style'

/** `defines` works on every material but is typed on some only. */
export type Defined = { defines?: Record<string, string> }

/**
 * Comic style: cel-shaded light, ink outlines, a brighter palette and comic speed lines over the same scene, models and
 * layout. A separate chunk, loaded only when the player picks it (main.ts).
 *
 * The shading lives in three's shader chunks, not in the materials: every built-in material of the render, also those
 * that arrive later (heroes, traffic, route sheets) and those with shader code of their own, ends in the same chunks. A
 * render makes all its programs itself, so putting the chunks back on dispose returns the next view to classic.
 * Only fogged materials are drawn by it: the light tiles and reflection maps are baked without fog and stay exact.
 */

/** Light steps in stops (factors of two), relative to the surface colour: about three between shade and full sun. */
const step = { lit: 0.8, flat: 0.55 }
/** Mip levels added to photo textures: windows and bricks stay, grain turns into flat colour. */
const flatten = '1.6'

const functions = `
#if defined( USE_FOG ) || defined( COMIC_SKY )
uniform vec4 comicMood;
float comicLuma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
// Brightness in steps with an edge one pixel wide at any distance.
float comicStep( float v, float size ) {
  float x = log2( max( v, 0.002 ) ) / size;
  float f = fract( x );
  float w = clamp( fwidth( x ) * 0.75, 0.02, 0.5 );
  return exp2( size * ( x - f + smoothstep( 0.5 - w, 0.5 + w, f ) ) );
}
// Display colour. comicMood: x share underground, y path distance of the camera, z night, w exposure underground.
// actor 0..1: how far a surface keeps its own colour in the neon.
vec3 comicGrade( vec3 c, float away, float actor ) {
  float l = comicLuma( c );
  vec3 day = max( mix( vec3( l ), c, 1.7 ), 0.0 );
  day = pow( day, vec3( mix( 0.64, 0.85, comicMood.z ) ) );
  day *= mix( vec3( 0.88, 0.94, 1.2 ), vec3( 1.08, 1.03, 0.9 ), smoothstep( 0.12, 0.6, l ) );
  if ( comicMood.x > 0.0 ) {
    float lamp = smoothstep( 0.82, 0.97, l );
    l *= comicMood.w;
    // Neon zones 30 m long, fixed to the place: magenta, then cyan, on what the lamps light, over deep violet shade.
    float zone = smoothstep( -0.4, 0.4, sin( ( comicMood.y + away ) * 0.105 ) );
    vec3 neon = mix( vec3( 1.0, 0.24, 0.82 ), vec3( 0.12, 0.84, 1.0 ), zone );
    vec3 shadow = mix( vec3( 0.13, 0.05, 0.34 ), vec3( 0.05, 0.1, 0.36 ), zone );
    vec3 lit = mix( shadow * ( 0.35 + 2.2 * l ), neon, smoothstep( 0.22, 0.85, l ) * 0.9 );
    lit = mix( lit, vec3( 1.0 ), lamp );
    // Strong own colours (signs, platform edge, clothes) and all figures keep most of themselves.
    float chroma = max( c.r, max( c.g, c.b ) ) - min( c.r, min( c.g, c.b ) );
    vec3 own = pow( max( mix( vec3( comicLuma( c ) ), c, 1.7 ), 0.0 ), vec3( 0.7 ) );
    float keep = max( smoothstep( 0.14, 0.4, chroma ) * 0.85, actor );
    day = mix( day, mix( lit, own, keep ), comicMood.x );
  }
  return clamp( day, 0.0, 1.0 );
}
#endif
`
const banded = `
#if defined( USE_FOG ) || defined( COMIC_SKY )
{
  float comicOut = max( comicLuma( gl_FragColor.rgb ), 0.002 );
  #if defined( LAMBERT ) || defined( PHONG ) || defined( STANDARD )
    float comicOwn = max( comicLuma( diffuseColor.rgb ), 0.03 );
    float comicSize = ${step.lit.toFixed(2)};
  #else
    float comicOwn = 1.0;
    float comicSize = ${step.flat.toFixed(2)};
  #endif
  float comicLight = comicOut / comicOwn;
  gl_FragColor.rgb *= comicStep( comicLight, comicSize ) / comicLight;
  #if defined( USE_MAP ) && ( defined( LAMBERT ) || defined( STANDARD ) )
    // Printed folds and washed cloth fall into flat patches too.
    gl_FragColor.rgb *= comicStep( comicOwn, 0.9 ) / comicOwn;
  #endif
}
#endif
`
const graded = `
#if defined( USE_FOG )
  // Lit and one-sided: figures, vehicles and props. Lit walls are two-sided.
  #if ( defined( LAMBERT ) || defined( STANDARD ) ) && !defined( DOUBLE_SIDED )
    gl_FragColor.rgb = comicGrade( gl_FragColor.rgb, vFogDepth, 0.42 );
  #else
    gl_FragColor.rgb = comicGrade( gl_FragColor.rgb, vFogDepth, 0.0 );
  #endif
  #if defined( COMIC_RIM ) && !defined( FLAT_SHADED )
    // Round figures on lite and medium: the line is drawn inside the body, where it turns away from the camera.
    float comicFacing = abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
    float comicSoft = clamp( fwidth( comicFacing ), 0.02, 0.2 );
    gl_FragColor.rgb = mix( vec3( 0.05, 0.03, 0.11 ), gl_FragColor.rgb, smoothstep( 0.5 - comicSoft, 0.5 + comicSoft, comicFacing ) );
  #endif
  #ifdef COMIC_EDGE
  {
    // Boxes on lite and medium: a line along each edge whose other side is out of sight, as wide as a hull's would be.
    vec3 comicSide = vec3( 1.0 ) - 2.0 * step( comicAt, vec3( 0.0 ) );
    vec3 comicIn = comicHalf - comicSide * comicAt;
    vec3 comicHidden = step( comicSide * comicEye, comicIn );
    // The face itself is an edge to nobody.
    vec3 comicFace = step( comicIn, vec3( min( comicIn.x, min( comicIn.y, comicIn.z ) ) ) );
    vec3 comicWide = min( vec3( min( vFogDepth * 0.0036, 0.04 ) ), comicHalf * 0.4 );
    vec3 comicSoft = max( fwidth( comicIn ), vec3( 1e-4 ) );
    vec3 comicLine = comicHidden * ( 1.0 - comicFace ) * ( 1.0 - smoothstep( comicWide - comicSoft * 0.5, comicWide + comicSoft * 0.5, comicIn ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 0.05, 0.03, 0.11 ), max( comicLine.x, max( comicLine.y, comicLine.z ) ) );
  }
  #endif
#elif defined( COMIC_SKY )
{
  // The skyline painting: by day a print in blues, so the city stands far behind the warm street.
  vec3 blues = mix( vec3( 0.1, 0.36, 0.84 ), vec3( 0.7, 0.92, 1.0 ), smoothstep( 0.1, 0.85, comicLuma( gl_FragColor.rgb ) ) );
  gl_FragColor.rgb = mix( comicGrade( gl_FragColor.rgb, 60.0, 0.0 ), blues, 0.78 * ( 1.0 - comicMood.z ) );
}
#endif
`
/** Boxes of one metre, scaled by their instance: the point and the eye in the box's own axes, in metres. */
const edgePars = `
#ifdef COMIC_EDGE
varying vec3 comicAt;
varying vec3 comicHalf;
varying vec3 comicEye;
#endif
`
const edgeVertex = `
#if defined( COMIC_EDGE ) && defined( USE_INSTANCING )
{
  mat3 comicAxes = mat3( modelViewMatrix * instanceMatrix );
  vec3 comicSize = max( vec3( length( comicAxes[0] ), length( comicAxes[1] ), length( comicAxes[2] ) ), vec3( 1e-4 ) );
  comicHalf = comicSize * 0.5;
  comicAt = position * comicSize;
  comicEye = -mvPosition.xyz * comicAxes / comicSize;
}
#endif
`
/** The changed chunks. Light bumps are dropped: they would break the steps into speckle. */
const changes: Partial<Record<keyof typeof T.ShaderChunk, (chunk: string) => string>> = {
  fog_pars_vertex: (c) => c + edgePars,
  fog_vertex: (c) => c + edgeVertex,
  fog_pars_fragment: (c) => c + functions + edgePars,
  map_fragment: (c) => c.replace('texture2D( map, vMapUv )', `texture2D( map, vMapUv, ${flatten} )`),
  normal_fragment_maps: () => '',
  opaque_fragment: (c) => c + banded,
  colorspace_fragment: (c) => c + graded,
}
const shaded = ['basic', 'lambert', 'phong', 'standard', 'physical'] as const
/** Read by reference in every program (three clones only its own value types), so one write a frame sets them all. */
const mood = { x: 0, y: 0, z: 0, w: 1 }

/** The street tiles' own shader code: the same flat textures, and white tunnel lamps for the neon to colour. */
function restyle(s: { vertexShader: string; fragmentShader: string }) {
  for (const stage of ['vertexShader', 'fragmentShader'] as const)
    s[stage] = s[stage].replace(
      'return vec3(.04,.05,.08)+l*mix(vec3(1.75,1.2,.68)',
      'return vec3(.16,.15,.2)+l*mix(vec3(1.8,1.75,1.9)',
    )
  // Floors and place sheets lose their grain altogether: in steps it would turn into blotches.
  const bias = s.fragmentShader.includes('#define streetFloor') ? '4.' : s.fragmentShader.includes('vec3 slope=') ? '2.6' : flatten
  if (bias !== flatten) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', T.ShaderChunk.map_fragment.replace(flatten, bias))
  s.fragmentShader = s.fragmentShader
    .replaceAll('texture2D(map,vMapUv)', `texture2D(map,vMapUv,${flatten})`)
    .replace('float streetPaving=max(1.7,', `float streetPaving=max(2.6,${flatten}+`)
}

let release: (() => void) | undefined
/** Put the comic chunks in place; the returned function restores three's own (once, and only if still ours). */
export function installChunks() {
  release?.()
  const chunks = T.ShaderChunk as Record<string, string>
  const before = Object.entries(changes).map(([name, change]) => {
    const own = chunks[name]
    chunks[name] = change(own)
    return [name, own] as const
  })
  for (const id of shaded) T.ShaderLib[id].uniforms.comicMood = { value: mood }
  seam.shader = restyle
  const undo = () => {
    if (release !== undo) return
    release = undefined
    for (const [name, own] of before) chunks[name] = own
    for (const id of shaded) delete T.ShaderLib[id].uniforms.comicMood
    delete seam.shader
  }
  release = undo
  return undo
}

const ink = new T.Color(0.05, 0.03, 0.11)
/**
 * Line widths: actors on every tier; lamps, trees and street furniture a finer line on max only. `shaded`: figures and
 * boxes get their line in the shader and only vehicles, trams and bundles a hull. Hulls of the figures (up to 25,000
 * triangles on a full pavement) do not fit the budgets of lite (15,000) and medium (60,000).
 */
const lines: Record<Tier, { actors: InkWidth; world?: InkWidth; shaded?: boolean }> = {
  lite: { actors: { share: 0.0036, most: 0.04 }, shaded: true },
  medium: { actors: { share: 0.0034, most: 0.04 }, shaded: true },
  max: { actors: { share: 0.0034, most: 0.04 }, world: { share: 0.0022, most: 0.03 } },
}
/** The shader line that suits a mesh: `COMIC_EDGE` for instanced unit boxes, `COMIC_RIM` for round figures. */
function shaderLine(n: T.Object3D) {
  if (n instanceof T.BatchedMesh || n instanceof T.SkinnedMesh) return 'COMIC_RIM'
  if (!(n instanceof T.InstancedMesh)) return
  if (n.geometry instanceof T.BoxGeometry && n.name !== 'cash') return 'COMIC_EDGE'
  if (n.geometry instanceof T.SphereGeometry || n.geometry.getAttribute('skinIndex')) return 'COMIC_RIM'
}
/** Sky by the sine of the height: a pale horizon into a deep saturated blue. */
const horizon = new T.Color(0x9fe4ff),
  zenith = new T.Color(0x0a62f0),
  dusk = new T.Color(0x2b1266)
const haze = new T.Color(0.6, 0.86, 1),
  violet = new T.Color(0.13, 0.05, 0.3),
  white = new T.Color(1, 1, 1)

export function comic(renderer: T.WebGLRenderer, scene: T.Scene, tier: Tier) {
  const restore = installChunks()
  const outlines = inkLines(renderer, ink)
  const lineSet = lines[tier]
  const motion = streaks(streakCount[tier])
  scene.add(motion.mesh)
  scene.traverse((n) => {
    if (n.name !== 'sky' || !(n instanceof T.Mesh) || !(n.material instanceof T.MeshBasicMaterial)) return
    // The skyline painting is a photo: it gets the steps and the grade. The plain dome is repainted.
    if (n.material.map) {
      ;(n.material as Defined).defines = { COMIC_SKY: '' }
      return
    }
    n.material.toneMapped = false
    const p = n.geometry.getAttribute('position'),
      c = n.geometry.getAttribute('color'),
      paint = new T.Color()
    const r = n.geometry.boundingSphere?.radius ?? 1
    for (let i = 0; i < p.count; i++) {
      paint.copy(horizon).lerp(zenith, Math.pow(Math.max(0, p.getY(i) / r), 0.6))
      c.setXYZ(i, paint.r, paint.g, paint.b)
    }
    c.needsUpdate = true
  })
  if (tier === 'lite') document.body.style.setProperty('--sky', '#1583f5')
  // Lite has no lamp pools: its evenly lit halls are taken down to the brightness of the others.
  mood.w = tier === 'lite' ? 0.78 : 1
  const air = new T.Color()
  return {
    /** The place itself: outlined on tiers that have a world line, left alone (for good) on the others. */
    world(root: T.Scene, camera: T.Camera) {
      if (lineSet.world) outlines.adopt(root, scene, camera, lineSet.world)
      else outlines.skip(root)
    },
    /** Outline the runner, chaser, officers, passers-by, vehicles and bundles under `root` that have no line yet. */
    actors(root: T.Object3D, camera: T.Camera) {
      if (lineSet.shaded)
        root.traverse((n) => {
          const line = outlines.has(n) ? undefined : shaderLine(n)
          if (!line) return
          outlines.skip(n)
          // Skin first, then cut-out hair: only the closed skin has a line.
          const { material } = n as T.Mesh
          const own = (Array.isArray(material) ? material[0] : material) as T.Material & Defined
          if (!own.transparent && !(own instanceof T.ShaderMaterial)) own.defines = { ...own.defines, [line]: '' }
        })
      outlines.adopt(root, scene, camera, lineSet.actors)
    },
    /** After the frame's light is set: the palette of the air. `sky` is the share of open sky at the camera. */
    air(z: number, sky: number, look: Look, skies: readonly T.MeshBasicMaterial[]) {
      mood.x = 1 - sky
      mood.y = z
      mood.z = look.lamp
      // The ink line takes the place of the light rim round the figures.
      rimColour.setRGB(0, 0, 0)
      if (scene.fog instanceof T.Fog) {
        // Clear air by day in the colour of the horizon, violet at night and underground.
        air.copy(haze).multiply(look.sky).lerp(dusk, 0.75 * look.lamp).lerp(violet, 1 - sky)
        scene.fog.color.lerp(air, 0.85)
        scene.fog.near *= 1.5
      }
      if (sky < 1) for (const m of skies) m.color.lerp(violet, 1 - sky)
      else if (look.lamp > 0) for (const m of skies) m.color.lerp(m.map ? white : dusk, 0.35 * look.lamp)
    },
    /** Speed lines for one state of the player's own figure. */
    action(a: Actor, gap: number, over: boolean, dt: number, calm: boolean) {
      motion.update(streakTarget(a, gap, over), dt, calm)
    },
    restore,
    dispose() {
      restore()
      outlines.dispose()
      motion.dispose()
    },
  }
}
