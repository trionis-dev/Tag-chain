import { swing } from './fork'
import { crowd } from './crowd'
import * as T from 'three'
import { flat as character } from './skins/people'
import { Route, length } from './routes'
import { frame as pathFrame, width } from './path'
import { scenery, shown, viewFar } from './scenery'
import { ceilingAt, gradeOf, ground, head, placeAt, places, tail } from './places'
import { config, inView } from './config'
import { options, pixelCap } from './tier'
import { lookBack } from './skins/poses'
import { debug } from './debug'
import { probe } from './probe'
import type { Design, Model, Street, Tier } from './look'
import { resetLooks, type Looks } from './photo'
import { endRun } from './skins/kit'
import { apart, type initial, type Item } from './simulation'
import { across } from './footprint'
import type { Role } from './types'
import { heroesFor, streetFor } from './visual/tiers'
import { day, lookAt, newLook, runDay, runLook, weathers } from './visual/daytime'
import type { Step } from './loading'
import type { Particles } from './visual/particles'
import { chaseCam, spotPhase, type ChaseCam } from './visual/chasecam'
import { reducedMotion } from './motion'
import { rimColour } from './visual/rim'
import { threatLight } from './visual/threat'
import type { comic } from './visual/comic'
import { clearFor } from './visual/clear'
import { cullScene } from './visual/cull'
import type { Rival } from './visual/rival'
/**
 * A single scene owner for the title screen or a run. The lite tier, or a theme without a photo look,
 * draws the original flat street and characters; medium and max draw the downloaded photo looks.
 */
export function render(
  designs: Record<Role, Design>,
  course: Route,
  theme = designs.runner.theme,
  tier: Tier = 'lite',
  looks: Looks = {},
  race?: (scene: T.Scene) => Rival,
  /** The comic style (visual/comic.ts, loaded by the caller). Without it the render is the classic look. */
  style?: typeof comic,
  /** Number of the player's own run, which picks its hour and weather (visual/daytime.ts `runDay`). */
  turn?: number,
) {
  // A city with streets of its own (city.ts) gives the route's sections its look; the run itself never sees it.
  const town = theme.built,
    route = shown(course, town)
  const photo = tier !== 'lite' && looks.street ? looks.street : undefined
  const opts = options(photo ? tier : 'lite', config.maxPixelRatio)
  const renderer = new T.WebGLRenderer({ antialias: opts.antialias, alpha: true, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  if (probe.on) probe.renderer = renderer
  document.body.prepend(canvas)
  document.body.classList.toggle('photo', !!photo)
  const scene = new T.Scene()
  // Instanced subsystems draw only what this render's camera can see (visual/cull.ts).
  cullScene(scene)
  const camera = new T.PerspectiveCamera(54, 1, 0.05, viewFar)
  let built: Street
  if (photo) built = photo.build(scene, renderer, theme, [], tier)
  else {
    scene.fog = new T.Fog(0xfff4db, 13, 62)
    scene.add(new T.HemisphereLight(0xfffaff, 0xffe6dc, 1.98))
    const sun = new T.DirectionalLight(0xfff3d9, 2.1)
    sun.position.set(-5, 9, 5)
    scene.add(sun)
    document.body.style.setProperty('--sky', '#' + theme.palette.sky.toString(16).padStart(6, '0'))
    built = { update() {}, dispose() {} }
  }
  const wantHeroes = heroesFor(tier, !!photo),
    wantStreet = streetFor(tier, photo)
  // Max heroes cast the sun's shadow (light.ts followHeroes). A shadow light changes the key of every lit program, so it
  // is declared before the first one is made; with no map and no strength it draws nothing until the heroes arrive.
  if (tier === 'max' && wantHeroes) castable(renderer, scene)
  // Before any program is made: it changes the shader chunks of this render (visual/comic.ts).
  const toon = style?.(renderer, scene, photo ? tier : 'lite')
  const city = scenery(scene, route, tier, photo, town)
  const moving = town?.live(scene, route, photo ? tier : 'lite')
  toon?.world(scene, camera)
  const model = (role: Role): Model => {
    if (town?.actor) {
      const actor = town.actor(role)
      scene.add(actor.root)
      return actor
    }
    const look = photo && looks[role]
    return look ? look.build(scene, designs[role], tier) : character(scene, designs[role])
  }
  const models = { runner: model('runner'), chaser: model('chaser') }
  // Medium and max: one instanced pool of small particles in the scene (not in the figures, which are swapped).
  let pfx: Particles | undefined
  // Speed feel (medium FOV kick, max also speed lines); lite has none.
  // Comic draws its own speed lines on every tier and keeps the kick.
  let fx: ReturnType<typeof import('./visual/speedfx').speedFx> | undefined
  const effects = photo && Promise.all([import('./visual/particles'), import('./visual/speedfx')]).then(([m, speed]) => {
    if (disposed) return
    if ((pfx = m.particles(tier))) scene.add(pfx.mesh)
    if (opts.fx) fx = speed.speedFx(toon ? 1 : opts.fx, camera, scene, reducedMotion)
  })
  effects?.catch((error) => console.warn('Particles unavailable', error))
  // Medium and max: the MakeHuman runner and chaser replace the photo figures once loaded (see `heroes` below).
  let disposed = false
  const heroes: { light(k: number): void; dispose(): void }[] = []
  const retired: T.Texture[] = []
  const heroParts: { dispose(): void }[] = []
  debug.stats.heroes = false
  // Started by the loading screen (`steps`), or else by the first drawn frame; each runs once per render.
  let heroTask: Promise<void> | undefined
  let streetTask: Promise<void> | undefined
  const startHeroes = () => (heroTask ??= bringHeroes())
  const startStreet = () =>
    (streetTask ??= warming =
      prepareStreet()
        .catch((error) => console.warn('Street lighting unavailable', error))
        .finally(() => {
          warming = undefined
        }))
  /** The loading screen is still preparing this render: it compiles every program once, at its end, in one batch. */
  let behind = false
  /** Hidden meshes that carry the route sheets' materials until the loading screen compiled them. */
  const sheets = new T.Group()
  /** While the loading screen draws warm-up frames, the debug stats (read by the tools) stay untouched. */
  let quiet = false
  const firstBatch = scene.children.length
  const cast = (town?.threats ?? crowd)(scene, route, !!photo, photo?.cash, photo?.cast, photo?.faces, tier, town && ((i) => !!town.street(i).tram))
  const bundles = scene.getObjectByName('cash') as T.InstancedMesh
  let grab = 0
  const batches = photo ? scene.children.slice(firstBatch) : undefined
  toon?.actors(scene, camera)
  let tiles: ReturnType<typeof import('./visual/tiles').streetTiles> | undefined
  let pedestrians: ReturnType<typeof import('./visual/pedestrians').pedestrians> | undefined
  let traffic: ReturnType<typeof import('./visual/fleet').fleet> | undefined
  debug.stats.traffic = false
  let warming: Promise<void> | undefined
  // Duels: the challenger's figure and finish line (visual/rival.ts), in the scene before the shaders compile.
  const rival = race?.(scene)
  let center = -1
  let previousZ = 0
  async function prepareStreet() {
    const { streetTiles } = await import('./visual/tiles')
    if (disposed) return
    const cache = streetTiles(renderer)
    tiles = cache
    city.illuminate(cache)
    for (const map of [photo?.asphalt, photo?.paving, photo?.facades, photo?.cast, photo?.faces])
      if (map) renderer.initTexture(map)
    for (const node of batches ?? []) {
      if (node instanceof T.InstancedMesh && node.material instanceof T.MeshLambertMaterial)
        cache.attach(node.material, 'actor')
    }
    scene.traverse(n => {
      if (n instanceof T.SkinnedMesh) for (const m of Array.isArray(n.material) ? n.material : [n.material])
        if (m instanceof T.MeshStandardMaterial) cache.attach(m, 'actor')
    })
    // A city's trams stand in the shade of the houses like the cars.
    moving?.attach?.(cache)
    await cache.warm(behind ? undefined : scene, camera)
    if (disposed || tier === 'lite') return
    const [{ fleet }, walkers, people] = await Promise.all([
      import('./visual/fleet'),
      import('./visual/pedestrians'),
      // Without them (a failed download) the simpler figures stand in.
      import('./visual/people').then((m) => m.loadPeople(tier)).catch((error) => void console.warn('People unavailable', error)),
    ])
    if (disposed) {
      people?.map.dispose()
      return
    }
    const live = fleet(tier,cache,renderer)
    for (const batch of live.batches) scene.add(batch.group)
    const near = walkers.pedestrians(scene, tier === 'max', cache, { cast: photo?.cast, faces: photo?.faces, cloth: looks.chaser?.cloth, people: people ?? undefined })
    for (const texture of near.textures) renderer.initTexture(texture)
    toon?.actors(scene, camera)
    if (!behind) {
      const view = camera.clone()
      view.layers.enable(1)
      try {
        await renderer.compileAsync(scene, view)
      } catch (error) {
        near.dispose()
        throw error
      }
      if (disposed) return near.dispose()
    }
    near.group.traverse(node => node.layers.set(0))
    pedestrians = near
    for (const batch of live.batches) batch.group.traverse(node=>node.layers.set(0))
    traffic = live
    debug.stats.traffic = true
  }
  // Base light and fog of the tier; each frame scales them by the blended place (tunnel dark, park bright) and by
  // the time of day and weather under open sky (visual/daytime.ts; underground keeps its own light).
  const lights: [T.Light, number, T.Color, T.Color | null][] = []
  scene.traverse((n) => {
    if (n instanceof T.Light) lights.push([n, n.intensity, n.color.clone(), n instanceof T.HemisphereLight ? n.groundColor.clone() : null])
  })
  const skies: T.MeshBasicMaterial[] = []
  scene.traverse((n) => {
    if (n.name === 'sky' && n instanceof T.Mesh && n.material instanceof T.MeshBasicMaterial) skies.push(n.material)
  })
  const fog = scene.fog instanceof T.Fog ? { near: scene.fog.near, far: scene.fog.far, color: scene.fog.color.clone() } : undefined
  const tint = new T.Color()
  // Lite has no lamps or lit windows: its runs start no later than the evening.
  const run = runDay(route.seed, turn),
    clear = weathers.get('clear'),
    look = newLook(),
    open = new T.Color(),
    warm = new T.Color(1, 0.7, 0.4).multiplyScalar(0.95),
    white = new T.Color(1, 1, 1),
    exposure = renderer.toneMappingExposure,
    begin = photo ? run.start : Math.min(run.start, 24),
    graded = { z: 0, exposure: 1, mix: 0, haze: new T.Color(1, 1, 1) }
  /** tick null: the title screen, always the afternoon in clear weather. */
  function atmosphere(z: number, tick: number | null) {
    const place = placeAt(route, z)
    if (tick === null) lookAt(0, clear, look)
    else {
      const sky = debug.weather ? weathers.get(debug.weather) : run.weather
      if (debug.minute === null) runLook(begin, tick / (config.hz * 60), sky, look)
      else lookAt(debug.minute, sky, look)
    }
    // Share of open sky over the camera: 1 in the street (courtyard included), 0 in an underground hall.
    const sky = Math.min(1, place.sky / 0.35)
    for (const [light, base, color, ground] of lights) {
      light.intensity = base * place.light
      // The sun light after sunset is the lamps' warm light (on medium and max only inside the pools of the tiles).
      // Figures and props keep more fill than the floors (gamma 0.6) so they stand out against the night street.
      if (ground) open.setRGB(Math.pow(look.fill.r, 0.6), Math.pow(look.fill.g, 0.6), Math.pow(look.fill.b, 0.6))
      else open.copy(look.sun).add(tint.copy(warm).multiplyScalar(look.lamp * 0.4))
      open.lerp(white, 1 - sky)
      light.color.copy(color).multiply(open)
      if (ground) (light as T.HemisphereLight).groundColor.copy(ground).multiply(open)
      // The max hero rim is this sky light (fresnel in the hero shader), dim where the place is dim. Medium has no rim uniform.
      if (ground && tier === 'max') rimColour.copy(light.color).multiplyScalar(place.light)
    }
    for (let i = 0; i < heroes.length; i++) heroes[i].light(place.light)
    threatLight(Math.max((1 - sky) * Math.min(1, (1 - place.light) * 2), look.lamp * 0.6 * sky), !toon)
    day.night = look.night
    day.direct = Math.max(look.sun.r, look.sun.g, look.sun.b) * sky
    city.glow(look.lamp)
    day.fill.value.copy(look.fill)
    day.sun.value.copy(look.sun)
    day.lamp.value.copy(warm).multiplyScalar(look.lamp)
    day.glow.value = look.glow
    day.env.value.setRGB(Math.pow(look.fill.r, 0.6), Math.pow(look.fill.g, 0.6), Math.pow(look.fill.b, 0.6)).lerp(white, 1 - sky)
    // A closed metro hall (station, transfer tunnel; rules 8) never shows the sky, but its long straight view runs past
    // the camera's far plane: there the sky dome and the lite page background take the hall's dark tint instead.
    const here = places.get(route.typeAt(Math.max(0, Math.floor(z / length))).id)
    const closed = tick !== null && !!here.ends && head(here) === tail(here)
    for (let i = 0; i < skies.length; i++) {
      if (closed) skies[i].color.setHex(here.tint)
      else skies[i].color.copy(look.sky)
    }
    if (fog && scene.fog instanceof T.Fog) {
      scene.fog.far = fog.far * place.fog[1] * (1 + (look.far - 1) * sky)
      scene.fog.near = Math.min(fog.near * place.fog[0], scene.fog.far * 0.5)
      open.setRGB(1, 1, 1).lerp(look.fog, sky)
      scene.fog.color.copy(fog.color).multiply(open).lerp(tint.setHex(place.tint).multiply(open), place.mix)
      // The place's exposure and haze (places.ts grades), eased over a few metres; a seek or the title snaps.
      const g = gradeOf(place.id),
        moved = Math.abs(z - graded.z),
        k = tick === null || moved > 12 ? 1 : 1 - Math.exp(-moved / 6)
      graded.z = z
      graded.exposure += (g.exposure - graded.exposure) * k
      graded.mix += (g.mix - graded.mix) * k
      graded.haze.lerp(tint.setHex(g.haze), k)
      renderer.toneMappingExposure = exposure * graded.exposure
      // The place's tint and haze are daylight colours: both darken with the hour, or far trees glow at night.
      scene.fog.color.lerp(open.copy(graded.haze).multiply(look.fog), graded.mix * sky)
      if (photo && sky < 1) {
        // Medium and max underground: the far end of a hall fades into darkness (its lamps keep shining into it,
        // scenery.ts), not into a grey wall; the fog starts later so the nearest 40 m read clearer than before.
        const under = 1 - sky
        scene.fog.far = Math.min(scene.fog.far * (1 + 0.35 * under), 100)
        scene.fog.near = Math.min(scene.fog.near * (1 + 0.6 * under), scene.fog.far * 0.5)
        scene.fog.color.lerp(tint.setRGB(0.012, 0.013, 0.018), 0.8 * under)
        // A closed metro hall: the sky dome past the far plane takes the same dark.
        if (closed) for (let i = 0; i < skies.length; i++) skies[i].color.copy(scene.fog.color)
      }
    }
    toon?.air(z, sky, look, skies)
    // Medium and max: the daylight through the way out ahead, by time of day (scenery.ts).
    city.exits(z, tick === null ? null : look)
    if (!photo) {
      // Lite: unlit flat surfaces take a mean of fill, sun and lamps (no pools); the page sky behind the canvas is
      // covered by the fog colour as the sky darkens (clear alpha 0 in the afternoon: the look of before).
      open.copy(look.fill).multiplyScalar(0.6).add(tint.copy(look.sun).multiplyScalar(0.4))
      open.add(tint.copy(warm).multiplyScalar(look.lamp * 0.2))
      city.tint(tint.setRGB(1, 1, 1).lerp(open, sky))
      const l = look.sky.r * 0.2126 + look.sky.g * 0.7152 + look.sky.b * 0.0722
      renderer.setClearColor(scene.fog ? scene.fog.color : look.sky, closed ? 1 : Math.min(0.92, Math.max(0, 1 - l)))
    }
    return place
  }
  // Bank, shake and danger lean of the run's camera (every tier: no draw, no allocation).
  const cam = chaseCam(reducedMotion)
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.7 ? 65 : 54
    fx?.rebase()
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, opts.pixelRatio, pixelCap(phone)))
    renderer.setSize(innerWidth, innerHeight)
  }
  const phone = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
  resize()
  window.addEventListener('resize', resize)
  let last = 0,
    after = 0
  function draw() {
    renderer.render(scene, camera)
    if (!debug.on || quiet) return
    const now = performance.now()
    const s = debug.stats
    s.calls = renderer.info.render.calls
    s.triangles = renderer.info.render.triangles
    s.geometries = renderer.info.memory.geometries
    s.textures = renderer.info.memory.textures
    s.programs = renderer.info.programs?.length ?? 0
    s.tier = photo ? tier : 'lite'
    if (last) s.frames.push(now - last)
    if (s.frames.length > 240) s.frames.shift()
    last = now
  }
  function title(time: number) {
    if (!quiet) behind = false
    if (wantHeroes && !heroTask) void startHeroes()
    for (const role of ['runner', 'chaser'] as const) {
      const s = role === 'runner' ? -1 : 1
      const model = models[role]
      model.root.position.set(0.82 * s, 0, 0)
      model.root.rotation.y = Math.PI + s * 0.34
      model.animate('run', spotPhase(time, config.speed[role]) + s * 1.35, 0)
    }
    camera.position.set(0, 1.27, Math.max(4.65, 2.85 / camera.aspect))
    camera.lookAt(0, 1.18, 0)
    clearFor(null, camera)
    city.rebuild(0)
    atmosphere(0, null)
    built.update(0, 0, time, camera)
    draw()
  }
  /** sub: share of the next simulation tick already elapsed (0..1), used by moving cars only. */
  function frame(state: ReturnType<typeof initial>, role: Role, dt: number, sub = 0) {
    if (!quiet) behind = false
    // The game camera always follows from behind; a view angle exists only for the capture and budget tools
    // and for the dawn after a run (dawn.ts), which also moves the camera.
    const angle = (debug.angle ?? cam.angle) % (2 * Math.PI)
    if (debug.tick !== null) {
      state = { ...state, tick: debug.tick }
      sub = 0
    }
    const player = state[role],
      z = debug.distance ?? player.z
    route.focus(z)
    const index = Math.max(0, Math.floor(z / length))
    const seam = !!tiles && center >= 0 && Math.abs(center - index) === 1
    // A seek can skip the entire preparation window. Rebuild geometry for that view.
    // Running on, the next geometry is made a piece per frame.
    if (Math.abs(z - previousZ) > 2) city.rebuild(z)
    else if (!seam) city.follow(z)
    previousZ = z
    tiles?.advance(index, seam)
    moving?.update(z, state.tick / config.hz)
    if (wantStreet && !streetTask) void startStreet()
    if (wantHeroes && !heroTask) void startHeroes()
    center = index
    const path = pathFrame(route, z)
    after = state.result ? after + dt : 0
    /** Where the alley of a fork leads at distance d. */
    const way = (r: Role, d: number) => swing(route, d, state[r].fork)
    const lane = (r: Role) => across(state[r]) * width(route, z)
    // Close behind in the same lane the chaser's hand is already out for the tag.
    const close = state.result ? state.result === 'chaser' : !state.chaser.knock && state.runner.lane === state.chaser.lane && !apart(route, state.runner, state.chaser)
    grab += ((close ? Math.min(1, Math.max(0, (3 - Math.abs(state.runner.z - state.chaser.z)) / 1.5)) : 0) - grab) * (1 - Math.exp(-14 * dt))
    for (const r of ['runner', 'chaser'] as const) {
      const a = state[r],
        model = models[r],
        d = z + a.z - player.z
      model.update(a, state.tick * 0.23, state.result ? Math.min(1, after / settle) : 1, state.result, r === 'chaser' ? grab : 0)
      const p = path(lane(r) + way(r, d), d)
      model.root.position.set(p.x, ground(route, d), p.z)
      // The runner who got away stops and turns round to look back at the chaser.
      model.root.rotation.y = p.yaw + (r === 'runner' && state.result === 'runner' ? Math.PI * lookBack(after) : 0)
      // Same lane and more than ~5 m behind: the other actor is behind the chase camera, so hide them.
      // 0.25 m hid a chaser in the runner's lane for the whole final approach, including the tag.
      model.root.visible = r === role || inView(player.z - a.z, a.lane === player.lane && !apart(route, a, player), angle)
      if (debug.pose) model.animate(debug.pose, 1.22, debug.pose === 'rise' ? 0.5 : 0.84)
    }
    rival?.update(path, player, state.tick, dt)
    if (pfx) pfx.soil = route.typeAt(index).id
    pfx?.watch(state, models.runner.root.position, models.chaser.root.position, dt)
    const arc = Math.sin(angle / 2),
      radius = 5.7 - 2.55 * Math.min(1, arc * 2)
    const x = lane(role)
    // Camera height follows the ground under the player and the place (lower in the tunnel), never above a
    // ceiling over the camera itself.
    const place = atmosphere(z, state.tick)
    const back = z - Math.cos(angle) * radius,
      ahead = z + 3.7 * (1 - Math.min(1, arc * 3))
    const eye = path(x * 0.74 + way(role, back) + Math.sin(angle) * radius, back)
    const aim = path(x * 0.78 + way(role, ahead), ahead)
    const height = Math.min(ground(route, z) + place.eye - 1.18 * arc * (place.eye / 3.05), ceilingAt(route, back) - 0.25)
    camera.position.set(eye.x, height - (town?.river ? 0.85 * arc : 0), eye.z)
    camera.lookAt(aim.x, ground(route, ahead) + (town?.river ? 1.03 - 0.48 * arc : 1.03), aim.z)
    // The view grows to what is built ahead (scenery.ts `look`).
    const far = city.look(back)
    if (far !== camera.far) {
      camera.far = far
      camera.updateProjectionMatrix()
    }
    // The capture tools fix the view: they get the plain camera.
    if (debug.angle === null && debug.distance === null) cam.apply(camera, state, role, dt)
    cam.shot?.(camera)
    clearFor(models[role].root.position, camera)
    fx?.update(player.z, state.tick, config.speed[role], (player.dashT ?? 0) > 0, !!state.result, dt)
    toon?.action(player, Math.abs(state.runner.z - state.chaser.z), !!state.result, dt, reducedMotion())
    // Bundles are the runner's: they leave the street when the runner passes them, never at the chaser.
    cast(z, state.runner.lastZ, state.tick, eye, traffic, pedestrians, models.runner.root.position, state.result ? 0 : sub, state.runner, z + state.runner.z - player.z, lane('runner') + way('runner', z + state.runner.z - player.z), state.chaser, lane('chaser') + way('chaser', state.chaser.z))
    pfx?.glow(bundles, state.tick / config.hz, camera.position)
    debug.stats.section = route.typeAt(Math.floor(z / length)).id
    built.update(z, player.next, state.tick / config.hz, camera)
    draw()
  }
  /**
   * Load the heroes in the background (code and files are fetched only on these tiers), add them hidden from the
   * camera (layer 1), upload their textures and compile their shaders, then swap them in for the photo figures
   * between two frames. Their only extra light is a reflection map of their own; the street is not changed.
   */
  async function bringHeroes() {
    try {
      const [{ loadHeroes, prefetchHeroes }, { reflections, blobTexture }] = await Promise.all([import('./visual/hero'), import('./visual/light')])
      // Once per page, whatever happens to this render: the files land early and only once (see mh.ts `source`).
      prefetchHeroes(tier)
      if (disposed) return
      const env = reflections(renderer),
        blob = blobTexture()
      heroParts.push(env, blob)
      const pair = await loadHeroes(tier, blob, env.texture, config.speed, designs)
      if (disposed) return void (pair.runner.dispose(), pair.chaser.dispose())
      heroParts.push(pair.runner, pair.chaser)
      for (const role of ['runner', 'chaser'] as const) {
        const hero = pair[role]
        for (const m of hero.materials) if (m instanceof T.MeshStandardMaterial) tiles?.attach(m, 'actor')
        hero.root.traverse((n) => n.layers.set(1))
        scene.add(hero.root)
        for (const m of hero.materials)
          for (const t of [(m as T.MeshStandardMaterial).map, (m as T.MeshStandardMaterial).normalMap, ...((m.userData.textures as T.Texture[] | undefined) ?? [])]) if (t) renderer.initTexture(t)
      }
      // Like compileAsync, but only for the heroes and it stops waiting once this render is gone (compileAsync would
      // keep polling materials that dispose() already released).
      const pending = new Set<T.Material>()
      if (!behind) for (const role of ['runner', 'chaser'] as const) for (const m of renderer.compile(pair[role].root, camera, scene)) pending.add(m)
      await new Promise<void>((done) => {
        const check = () => {
          if (disposed) return done()
          for (const m of pending) {
            const program = (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram as { isReady(): boolean } | undefined
            if (!program || program.isReady()) pending.delete(m)
          }
          if (pending.size) setTimeout(check, 10)
          else done()
        }
        check()
      })
      // Three's compileAsync polls currentProgram on each submitted material.
      // Keep the original figures alive until that poll finishes.
      if (warming) await warming
      if (disposed) return
      for (const role of ['runner', 'chaser'] as const) toon?.actors(pair[role].root, camera)
      for (const role of ['runner', 'chaser'] as const) {
        const old = models[role]
        old.root.removeFromParent()
        // The crowd heads (title and run) keep drawing with the shared faces sheet, the street walkers also with the
        // cloth sheet: do not drop them from the GPU (releaseScene frees them with the scene).
        release(old.root, retired, [photo?.faces, pedestrians && looks.chaser?.cloth])
        pair[role].root.traverse((n) => n.layers.set(0))
        models[role] = pair[role]
        heroes.push(pair[role])
      }
      debug.stats.heroes = true
    } catch (error) {
      console.warn('Heroes unavailable, keeping the photo figures', error)
    }
  }
  /** The title's one place, whole; meshes with nothing in it are hidden, or three would link their programs too. */
  async function titlePlace() {
    // Without its picture the shops sheet would be compiled a second time, in a frame of the menu.
    await city.ready(['shops']).catch(() => {})
    if (disposed) return
    city.rebuild(0)
    atmosphere(0, null)
    scene.traverse((n) => {
      if (n instanceof T.InstancedMesh && !n.count) n.visible = false
    })
  }
  /** The title's heroes; while their files are read, the driver already gets the street's maps and programs. */
  async function titleHeroes() {
    const made = startHeroes()
    await titlePlace()
    if (disposed) return
    // The photo figures only stand in for heroes that fail to load: then the last step prepares them.
    const figures = heroes.length ? [] : [models.runner.root, models.chaser.root]
    figures.forEach((f) => f.removeFromParent())
    try {
      upload()
      renderer.compile(new Drawn(scene), camera, scene)
    } finally {
      for (const f of figures) scene.add(f)
    }
    return made
  }
  /** Upload every map of every material in the scene (decoding any image not decoded yet). */
  function upload() {
    const seen = new Set<T.Texture>()
    scene.traverse((node) => {
      // A skinned figure first drawn later would make its bone texture then.
      if (node instanceof T.SkinnedMesh && !node.skeleton.boneTexture) {
        node.skeleton.computeBoneTexture()
        renderer.initTexture(node.skeleton.boneTexture!)
      }
      const m = (node as T.Mesh).material
      if (!m) return
      for (const mat of Array.isArray(m) ? m : [m])
        for (const value of Object.values(mat))
          if (value instanceof T.Texture && !seen.has(value) && (value.image || value instanceof T.DataTexture)) {
            seen.add(value)
            renderer.initTexture(value)
          }
    })
  }
  /**
   * Draw everything once behind the loading screen, into one pixel: passers-by, vans, effects and places that are not in
   * the first view too. A driver finishes a program (and three uploads a geometry) only when it is first drawn, which
   * otherwise is a stall in the middle of the run.
   */
  function firstDraws() {
    const undo: (() => void)[] = []
    const { onBeforeRender, onAfterRender } = scene
    // Not the culling and light hooks: they would drop the empty batches again.
    scene.onBeforeRender = scene.onAfterRender = () => {}
    scene.add(sheets)
    scene.traverse((node) => {
      // A light more or less would ask for other programs.
      if (node instanceof T.Light) return
      const { visible, frustumCulled } = node
      node.visible = true
      node.frustumCulled = false
      undo.push(() => {
        node.visible = visible
        node.frustumCulled = frustumCulled
      })
      if (node instanceof T.InstancedMesh && !node.count) {
        node.count = 1
        undo.push(() => (node.count = 0))
      }
      if (node instanceof T.Mesh)
        for (const m of (Array.isArray(node.material) ? node.material : [node.material]) as T.Material[])
          if (!m.visible) {
            m.visible = true
            undo.push(() => (m.visible = false))
          }
    })
    renderer.setScissor(0, 0, 1, 1)
    renderer.setScissorTest(true)
    try {
      renderer.render(scene, camera)
    } finally {
      renderer.setScissorTest(false)
      scene.remove(sheets)
      scene.onBeforeRender = onBeforeRender
      scene.onAfterRender = onAfterRender
      for (let i = undo.length - 1; i >= 0; i--) undo[i]()
    }
  }
  /** Wait for the next display frame (or a short timer when the page is hidden) so the loading bar can paint. */
  const yieldFrame = () => new Promise<void>((done) => (document.hidden ? setTimeout(done, 16) : requestAnimationFrame(() => done())))
  /**
   * The loading screen's work for this render, as steps with real progress: street lighting, traffic and crowd
   * (run only), the two heroes, the route sheets (run only), then every shader compiled, every map uploaded and a few
   * hidden frames drawn behind the loading screen so the tile light is baked and faded in and every buffer is on the
   * GPU before the first visible frame. `run` is the run's first state; without it the steps prepare the title.
   */
  function steps(run?: { state: ReturnType<typeof initial>; role: Role }): Step[] {
    const list: Step[] = []
    behind = true
    // The heroes' files are read and decoded while the street is made; the next step waits for what is left of them.
    if (run && wantStreet)
      list.push({
        id: 'traffic',
        weight: 3,
        optional: true,
        run() {
          if (wantHeroes) void startHeroes()
          return startStreet()
        },
      })
    if (wantHeroes) list.push({ id: 'heroes', weight: 3, optional: true, run: run ? startHeroes : titleHeroes })
    if (run && photo?.detail)
      list.push({
        id: 'sheets',
        weight: 1,
        optional: true,
        async run() {
          const mats = await city.prepare()
          if (disposed || !mats.length) return
          // Each sheet material on a quad, compiled and drawn once with the scene's lights and fog, then removed.
          const quad = new T.PlaneGeometry(1, 1)
          for (const m of mats) {
            sheets.add(new T.Mesh(quad, m))
            if (m.map) renderer.initTexture(m.map)
          }
        },
      })
    list.push({
      id: 'shaders',
      weight: 2,
      async run(report) {
        await effects?.catch(() => {})
        if (disposed) return
        if (!run) await titlePlace()
        if (disposed) return
        upload()
        const view = camera.clone()
        view.layers.enableAll()
        // The run needs every program; the title shows one place and never moves, so it takes only what it draws.
        const wanted = new Drawn(scene, run ? sheets : undefined)
        await renderer.compileAsync(wanted, view, scene)
        if (disposed) return
        // Hidden frames: tiles bake one slot a frame and fade in over eight; heroes and buffers upload on first draw.
        const frames = run ? 12 : 2
        quiet = true
        try {
          for (let i = 0; i < frames && !disposed; i++) {
            if (run) frame(run.state, run.role, 0, 0)
            else title(0)
            report((i + 1) / frames)
            await yieldFrame()
          }
          if (run && !disposed) firstDraws()
        } finally {
          quiet = false
          if (sheets.children.length) (sheets.children[0] as T.Mesh).geometry.dispose()
          sheets.clear()
        }
        // Read by the tools: what the first visible frame starts with (it should add no program and no texture).
        if (debug.on) debug.warm = { programs: renderer.info.programs?.length ?? 0, textures: renderer.info.memory.textures }
      },
    })
    return list
  }
  function dispose() {
    if (disposed) return
    disposed = true
    if (probe.renderer === renderer) probe.renderer = null
    window.removeEventListener('resize', resize)
    canvas.remove()
    // Now, not in releaseScene: the next view may be classic and must find three's own shader chunks.
    toon?.restore()
    // Here and not in releaseScene (which may wait for the warm-up): the next view's loads start a fresh run cache.
    endRun()
    resetLooks()
    if (warming) void warming.then(releaseScene)
    else releaseScene()
  }
  function releaseScene() {
    heroParts.forEach((p) => p.dispose())
    fx?.dispose()
    toon?.dispose()
    pedestrians?.dispose()
    tiles?.dispose()
    city.dispose()
    moving?.dispose()
    built.dispose()
    pfx?.dispose()
    looks.runner?.dispose()
    looks.chaser?.dispose()
    photo?.normal?.dispose()
    photo?.tiles?.dispose()
    release(scene)
    retired.forEach((map) => map.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return handle(canvas, { title, frame, dispose, steps }, cam)
}

/** Seconds in which the heroes go from the stride into their final pose. */
const settle = 0.3
/** Let the scene's sun cast a shadow from the start, with no map and no strength yet. */
function castable(renderer: T.WebGLRenderer, scene: T.Scene) {
  const sun = scene.children.find((n): n is T.DirectionalLight => n instanceof T.DirectionalLight)
  if (!sun) return
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  sun.shadow.autoUpdate = false
  sun.shadow.intensity = 0
  sun.castShadow = true
}

/**
 * What to compile: every mesh of a scene plus `more` (a run), or, without `more`, only the meshes the scene draws now.
 * three's compile walks its first argument with `traverse`; the lights come from the target scene.
 */
class Drawn extends T.Object3D {
  constructor(
    readonly source: T.Scene,
    readonly more?: T.Object3D,
  ) {
    super()
  }
  traverse(call: (node: T.Object3D) => void) {
    if (this.more) {
      this.source.traverse(call)
      this.more.traverse(call)
    } else this.source.traverseVisible((node) => !(node instanceof T.InstancedMesh && !node.count) && call(node))
  }
  traverseVisible() {}
}

type Live = { title(time: number): void; frame: Frame; dispose(): void; steps: Steps }
type Steps = (run?: { state: ReturnType<typeof initial>; role: Role }) => Step[]
type Frame = (state: ReturnType<typeof initial>, role: Role, dt: number, sub?: number) => void

/**
 * The handle given to the caller. The result screen keeps the finished run's handle (its retry button closes over
 * it), so the handle holds the render only until dispose: after that the run's scene, figures and heroes can be
 * collected instead of staying alive until the next run (a hidden, timing-dependent megabyte).
 */
function handle(canvas: HTMLCanvasElement, scene: Live, cam: ChaseCam) {
  let live: Live | null = scene
  return {
    canvas,
    /** Camera feel: takes the run's jolts (visual/chasecam.ts `camFeel`). Holds no scene. */
    cam,
    title: (time: number) => live?.title(time),
    frame: ((state, role, dt, sub) => live?.frame(state, role, dt, sub)) as Frame,
    steps: ((run) => live?.steps(run) ?? []) as Steps,
    dispose() {
      const s = live
      live = null
      s?.dispose()
    },
  }
}

/**
 * Free the GPU side of everything under a node, maps included. Shared maps (the photo figures' contact shadow) are
 * kept by their modules and upload again when next drawn; a map left undisposed keeps this renderer alive, so the
 * maps of the figures the heroes replaced are released once more when this render goes.
 */
export function release(root: T.Object3D, maps?: T.Texture[], keep: (T.Texture | undefined)[] = []) {
  const resources = new Set<T.BufferGeometry | T.Material>()
  root.traverse((node) => {
    if (node instanceof T.InstancedMesh || node instanceof T.BatchedMesh) node.dispose()
    if (node instanceof T.Mesh) {
      resources.add(node.geometry)
      for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
        if (m.map && !keep.includes(m.map)) {
          m.map.dispose()
          maps?.push(m.map)
        }
        resources.add(m)
      }
    }
  })
  resources.forEach((r) => r.dispose())
}
