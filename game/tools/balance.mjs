// Fixed 500-course sample. Isolate road difficulty from the opposing player's decisions.
// Cash rule: each course holds 2 to 4 bundles; the mean over the sample must stay at or below $1,000 per
// 120 s of running (that is, mean cash per 40 s run <= $333), no course above 4 bundles.
import { createServer } from 'vite'
const vite = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
try {
  // `--curve [set]`: the run curve by minute up to the 30-minute cap (load per role, survival, cash), then exit.
  const curveAt = process.argv.indexOf('--curve')
  if (curveAt >= 0) {
    const { current } = await vite.ssrLoadModule('/src/routes.ts')
    const arg = process.argv[curveAt + 1]
    await runCurve(vite, arg && !arg.startsWith('-') ? arg : current)
    process.exit(0)
  }
  // `--roles [set ...]`: only the role balance (what slows each role, per 1,000 m), then exit.
  const roles = process.argv.indexOf('--roles')
  if (roles >= 0) {
    const { current } = await vite.ssrLoadModule('/src/routes.ts')
    const list = process.argv.slice(roles + 1).filter((a) => !a.startsWith('-'))
    for (const set of list.length ? list : [current]) console.log(await roleBalance(vite, set))
    process.exit(0)
  }
  const { actor, advance, course } = await vite.ssrLoadModule('/src/simulation.ts')
  const { steer, autopilot } = await vite.ssrLoadModule('/src/bot.ts')
  const { classic: c } = await vite.ssrLoadModule('/src/world.ts')
  const limit = c.hz * c.seconds
  const n = 500
  const rows = []
  for (let seed = 0; seed < n; seed++) {
    const items = course(seed)
    const clean = actor(c.lead),
      idle = actor(c.lead)
    let hits = 0,
      cleanHits = 0
    for (let t = 1; t <= limit; t++) {
      advance(clean, 'runner', steer(clean, 'runner', items, t), items, () => {}, t)
      advance(idle, 'runner', [], items, () => {}, t)
      if (idle.hit === c.hitTicks) hits++
      if (clean.hit === c.hitTicks) cleanHits++
    }
    rows.push({
      seed,
      bundles: items.filter((i) => i.obstacle.kind === 'cash').length,
      cleanHits,
      hits,
      earned: clean.wallet,
    })
  }
  const summary = (values) => {
    values.sort((a, b) => a - b)
    return {
      min: values[0],
      p25: values[values.length >> 2],
      median: values[values.length >> 1],
      p75: values[(values.length * 3) >> 2],
      max: values[values.length - 1],
      mean: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(3),
    }
  }
  const histogram = {}
  for (const r of rows) histogram[r.bundles] = (histogram[r.bundles] ?? 0) + 1
  const meanCash = rows.reduce((a, r) => a + r.bundles * c.bundle, 0) / n
  // First run on which a perfect, non-spending runner can afford the first bribe.
  const firstRun = (earn) => {
    let wallet = 0
    for (let run = 1; run <= 20; run++) if ((wallet += earn(run)) >= c.bribe) return run
    return Infinity
  }
  const share = (runs, list) =>
    Object.fromEntries(runs.map((k) => [k, +(list.filter((x) => x === k).length / list.length).toFixed(3)]))
  // A: the same course repeated. B: each run on the next course of the sample (seed, seed+1, ...).
  const same = rows.map((r) => firstRun(() => r.earned))
  const chain = rows.map((r, i) => firstRun((run) => rows[(i + run - 1) % n].earned))
  console.log({
    seeds: n,
    bundles: summary(rows.map((r) => r.bundles)),
    histogram,
    meanCashPerRun: meanCash,
    meanSecondsPer1000: +((c.bribe / meanCash) * c.seconds).toFixed(1),
    firstBribeAfterRuns_sameCourse: share([2, 3, 4, 5, 6], same),
    firstBribeAfterRuns_nextCourses: share([2, 3, 4, 5, 6], chain),
    cleanHits: rows.reduce((a, r) => a + r.cleanHits, 0),
    cleanMissedCash: rows.filter((r) => r.earned !== r.bundles * c.bundle).length,
    idleHitShare: rows.filter((r) => r.hits > 0).length / n,
    idleHits: summary(rows.map((r) => r.hits)),
  })
  if (process.argv.includes('--all')) console.table(rows)
  const { Route, length, sample, current } = await vite.ssrLoadModule('/src/routes.ts')
  const { initial, step } = await vite.ssrLoadModule('/src/simulation.ts')
  const { pose } = await vite.ssrLoadModule('/src/world.ts')
  const mix = {},
    pairs = {},
    durations = [],
    good = [],
    piloted = [],
    pilotRunner = [],
    segments = [],
    earnings = []
  for (let seed = 0; seed < n; seed++) {
    const route = new Route(seed, current)
    let cash = 0,
      last = -Infinity
    for (let i = 0; i < 184; i++) {
      route.focus(i * length)
      const s = route.at(i)
      mix[s.type.id] = (mix[s.type.id] ?? 0) + 1
      if (i) pairs[route.at(i - 1).type.id + '>' + s.type.id] = (pairs[route.at(i - 1).type.id + '>' + s.type.id] ?? 0) + 1
      if (
        ((!i || i === 183) && s.turn) ||
        (i && s.type.id === route.at(i - 1).type.id) ||
        length / 11 < 8 ||
        length / 11 > 10
      )
        throw Error('boundary ' + seed)
      for (const row of s.items) {
        if (row.obstacle.kind === 'cash') {
          // Rules 7 adds bundles on half slots (66 m after a regular slot).
          if (row.z - last < (route.rules >= 7 ? 66 : 132)) throw Error('cash spacing')
          last = row.z
          if (row.z <= c.lead + 40 * 11) cash += c.bundle
        }
        for (const m of row.moves ?? []) if (Math.abs(pose(row, m.tick - 27).lean) !== 1) throw Error('warning ' + seed)
      }
    }
    earnings.push(cash)
    // Average runner (misses 6 % of rows) against the steering bot chaser, expert runner (first 20 seeds), and
    // (rules 5 sets) the average runner against a chaser on the autopilot that drives a recording after its end.
    // 'runner': a runner recording continued by the autopilot (with its seeded mistakes) against the steering bot.
    for (const kind of ['average', 'strong', 'pilot', 'runner']) {
      const strong = kind === 'strong'
      if (strong && seed >= 20) continue
      if ((kind === 'pilot' || kind === 'runner') && !(route.rules >= 5)) continue
      route.focus(0)
      let s = initial()
      while (!s.result) {
        const row = route.ahead(s.runner.z, s.runner.lastZ)
        const runner = kind === 'runner' ? autopilot(s, 'runner', route) :
          !strong && row && sample(seed, Math.floor(row.z), 42) < 0.06 ? [] : steer(s.runner, 'runner', route, s.tick + 1)
        const chaser = kind === 'pilot' ? autopilot(s, 'chaser', route) : steer(s.chaser, 'chaser', route, s.tick + 1)
        s = step(s, route, { runner, chaser }).state
      }
      if (strong) good.push(s.tick / 60)
      else if (kind === 'pilot') piloted.push(s.tick / 60)
      else if (kind === 'runner') pilotRunner.push(s.tick / 60)
      else {
        durations.push(s.tick / 60)
        segments.push(Math.ceil(s.runner.z / length))
      }
    }
  }
  const affords = earnings.map((_, i) => firstRun((run) => earnings[(i + run - 1) % n]))
  const types = Object.keys(mix)
  const missing = types.flatMap((a) => types.filter((b) => a !== b && !pairs[a + '>' + b]).map((b) => a + '>' + b))
  console.log({
    set: current,
    mix,
    orderedPairs: Object.keys(pairs).length + ' of ' + types.length * (types.length - 1),
    missingPairs: missing,
    rarestPair: Math.min(...Object.values(pairs)),
    seeds: n,
    seconds: summary(durations),
    expertSeconds: summary(good),
    autopilotChaserSeconds: piloted.length ? summary(piloted) : 'rules 5 only',
    autopilotRunnerSeconds: pilotRunner.length ? summary(pilotRunner) : 'rules 5 only',
    segments: summary(segments),
    clean40sBundles: summary(earnings.map((v) => v / c.bundle)),
    firstBribe40sWindows: summary(affords),
  })
} finally {
  await vite.close()
}

/**
 * Role balance of a route set over 200 seeds. Exposure: blocking encounters a role meets per 1,000 m at its
 * nominal pace (the row stands in a lane on arrival). Matched skill: both roles steer and skip the same seeded
 * share of rows (6 % and 20 %); hits and time lost (penalty / speed) per 1,000 m, catch share within 5 minutes.
 */
async function roleBalance(vite, set) {
  const { Route, length, sample } = await vite.ssrLoadModule('/src/routes.ts')
  const { initial, step, blocks } = await vite.ssrLoadModule('/src/simulation.ts')
  const { steer } = await vite.ssrLoadModule('/src/bot.ts')
  const { pose } = await vite.ssrLoadModule('/src/world.ts')
  const { config: c } = await vite.ssrLoadModule('/src/config.ts')
  const seeds = 200,
    sections = 28
  const exposure = { runner: {}, chaser: {} }
  for (let seed = 0; seed < seeds; seed++) {
    const route = new Route(seed, set)
    for (let i = 0; i < sections; i++) {
      route.focus(i * length)
      for (const item of route.at(i).items) {
        if (item.obstacle.kind === 'cash') continue
        for (const role of ['runner', 'chaser']) {
          if (!blocks(item, role, route.rules)) continue
          const tick = Math.round(role === 'runner' ? ((item.z - c.lead) * c.hz) / c.speed.runner : (item.z * c.hz) / c.route.chaseSpeed)
          const p = pose(item, tick)
          if (p.open || Math.abs(p.lane) > 1) continue
          const kind = item.vehicle ? 'car' : item.against ? 'pedestrian' : item.obstacle.id === 'car' ? 'parked' : 'officer'
          exposure[role][kind] = (exposure[role][kind] ?? 0) + 1
        }
      }
    }
  }
  const km = (seeds * sections * length) / 1000
  const per = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / km).toFixed(1)]))
  const total = (o) => +(Object.values(o).reduce((a, b) => a + b, 0) / km).toFixed(1)
  const out = { set, exposurePer1000m: { runner: per(exposure.runner), chaser: per(exposure.chaser), runnerTotal: total(exposure.runner), chaserTotal: total(exposure.chaser) } }
  for (const miss of [0.06, 0.2]) {
    const hits = { runner: 0, chaser: 0 },
      metres = { runner: 0, chaser: 0 },
      times = []
    let caught = 0
    for (let seed = 0; seed < seeds; seed++) {
      const route = new Route(seed, set)
      let s = initial()
      const skip = (a, salt) => {
        const row = route.ahead(a.z, a.lastZ)
        return row && sample(seed, Math.floor(row.z), salt) < miss
      }
      while (!s.result && s.tick < 300 * c.hz) {
        const runner = skip(s.runner, 42) ? [] : steer(s.runner, 'runner', route, s.tick + 1)
        const chaser = skip(s.chaser, 43) ? [] : steer(s.chaser, 'chaser', route, s.tick + 1)
        s = step(s, route, { runner, chaser }).state
        if (s.runner.hit === c.hitTicks) hits.runner++
        if (s.chaser.hit === c.hitTicks) hits.chaser++
      }
      metres.runner += s.runner.z - c.lead
      metres.chaser += Math.max(1, s.chaser.z)
      if (s.result === 'chaser') {
        caught++
        times.push(s.tick / c.hz)
      }
    }
    times.sort((a, b) => a - b)
    const rate = (role) => +((hits[role] * 1000) / metres[role]).toFixed(2)
    const speed = { runner: c.speed.runner, chaser: c.route.chaseSpeed }
    out['miss' + miss * 100] = {
      hitsPer1000m: { runner: rate('runner'), chaser: rate('chaser') },
      secondsLostPer1000m: Object.fromEntries(['runner', 'chaser'].map((r) => [r, +((rate(r) * c.penalty) / speed[r]).toFixed(2)])),
      caughtWithin300s: +(caught / seeds).toFixed(3),
      catchSeconds: times.length ? { p25: +times[times.length >> 2].toFixed(1), median: +times[times.length >> 1].toFixed(1), p75: +times[(times.length * 3) >> 2].toFixed(1) } : null,
    }
  }
  return out
}

/**
 * Run curve of a route set by run-minute, up to the 30-minute cap. Deterministic for a given set (fixed seeds, no
 * clock, no Math.random). Two passes with the repo's bots at two skills: skilled skips 6 % of rows, casual 20 %
 * (seeded per row, as in `roleBalance`).
 * - Load pass (catches off: the runner is immune all run, so every run lasts 30 minutes): both roles steer at the
 *   same skill. Per minute and role: blocking encounters met by kind (standing in a lane when the role passes
 *   them), stairs slowdown in seconds, hits, lane changes the bot asked for; for the runner also cash offered
 *   (every bundle passed, any lane), cash collected and the section-type mix.
 * - Survival pass (catches and bribes on): matched skill (both bots skip the same share of rows), and each role at
 *   a skill against the repo's autopilot opponent (what a recording turns into once its inputs end). The runner
 *   bot steers; the chaser bot is the autopilot chaser (dodge, then the runner's lane) that skips rows like the
 *   runner, since a chaser that only dodges passes the runner in another lane. Share still running per minute,
 *   bribe price reached, run length.
 */
async function runCurve(vite, set) {
  const { Route, length, sample, edgeAt, sets } = await vite.ssrLoadModule('/src/routes.ts')
  const { initial, step, blocks } = await vite.ssrLoadModule('/src/simulation.ts')
  const { steer, autopilot } = await vite.ssrLoadModule('/src/bot.ts')
  const { pose } = await vite.ssrLoadModule('/src/world.ts')
  const { config: c, capTicks } = await vite.ssrLoadModule('/src/config.ts')
  // `--wallet N`: the runner starts with N dollars carried from earlier runs (wallets persist); default 0.
  const w = process.argv.indexOf('--wallet')
  const wallet = w >= 0 ? Number(process.argv[w + 1]) || 0 : 0
  // `--quick`: 40 seeds, only the runner against the autopilot chaser at four skip shares, no load pass (for tuning).
  // `--chaser`: 200 seeds, only the chaser bots against the autopilot runner, no load pass (for tuning, under a minute).
  const chaserOnly = process.argv.includes('--chaser')
  const quick = process.argv.includes('--quick') || chaserOnly
  // Rules 8: the autopilot runner starts with the scripted runner recordings' wallet (what a chaser meets on first launch).
  const { scriptedWallet } = await vite.ssrLoadModule('/src/recordings.ts')
  const pilotWallet = (sets.get(set).rules ?? 1) >= 8 ? scriptedWallet : wallet
  // `--try <json>`: tuning only; merged into the set's registered data (for example a pressure or edge) for this run.
  const tried = process.argv.indexOf('--try')
  if (tried >= 0) Object.assign(sets.get(set), JSON.parse(process.argv[tried + 1]))
  const loadSeeds = 40,
    runSeeds = quick && !chaserOnly ? 40 : 200,
    minutes = Math.round(capTicks / (60 * c.hz)),
    perMin = 60 * c.hz
  // Mirrors the stairs rule in simulation.ts `advance` (0.55 of speed over 8 m at each end).
  const stairsFactor = 0.55,
    stairsSpan = 8
  const skills = { skilled: 0.06, casual: 0.2 }
  const kinds = ['officer', 'van', 'pedestrian', 'car', 'parked']
  const kindOf = (item) =>
    item.from ? 'van' : item.vehicle ? 'car' : item.against ? 'pedestrian' : item.obstacle.id === 'car' ? 'parked' : 'officer'
  const t0 = performance.now()
  const roles = ['runner', 'chaser']
  const salt = { runner: 42, chaser: 43 }
  const skipper = (route, seed, miss) => (a, role) => {
    const row = route.ahead(a.z, a.lastZ)
    return row && sample(seed, Math.floor(row.z), salt[role]) < miss
  }
  const onStairs = (route, z) => {
    const type = route.typeAt(Math.max(0, Math.floor(z / length)))
    if (!(route.rules >= 6 ? type.stairs : type.id === 'underpass')) return false
    const local = z % length
    return local < stairsSpan || local > length - stairsSpan
  }
  /** What the actor passed this tick: the row it consumed, if any. */
  const passed = (route, before, after) => (after.lastZ !== before.lastZ ? route.ahead(before.z, before.lastZ) : undefined)

  // Load pass.
  const load = {}
  const mixBands = {}
  for (const [skill, miss] of quick ? [] : Object.entries(skills)) {
    const zero = () => Array.from({ length: minutes }, () => Object.fromEntries([...kinds, 'stairs', 'hits', 'lanes'].map((k) => [k, 0])))
    const acc = { runner: zero(), chaser: zero(), offered: new Array(minutes).fill(0), collected: new Array(minutes).fill(0) }
    const bands = Array.from({ length: Math.ceil(minutes / 5) }, () => ({}))
    // Rules 7: blocking met and ticks spent per stage of the section (by role).
    const nStages = new Route(0, set).stages?.length ?? 0
    acc.stage = { runner: { ticks: new Array(nStages).fill(0), met: new Array(nStages).fill(0) }, chaser: { ticks: new Array(nStages).fill(0), met: new Array(nStages).fill(0) } }
    for (let seed = 0; seed < loadSeeds; seed++) {
      const route = new Route(seed, set)
      const skip = skipper(route, seed, miss)
      let s = initial()
      let got = 0
      while (!s.result) {
        const m = Math.floor(s.tick / perMin)
        const inputs = {}
        for (const role of roles) {
          inputs[role] = skip(s[role], role) ? [] : steer(s[role], role, route, s.tick + 1)
          acc[role][m].lanes += inputs[role].length
          if (onStairs(route, s[role].z)) acc[role][m].stairs += (1 - stairsFactor) / c.hz
          const at = route.stageAt?.(Math.max(0, Math.floor(s[role].z / length)))
          if (at) acc.stage[role].ticks[at.k]++
        }
        if (skill === 'skilled') {
          const id = route.typeAt(Math.max(0, Math.floor(s.runner.z / length))).id
          const band = bands[Math.floor(m / 5)]
          band[id] = (band[id] ?? 0) + 1
        }
        const before = s
        s = step({ ...s, immuneUntil: Infinity }, route, inputs).state
        for (const role of roles) {
          const a = s[role]
          if (a.hit === c.hitTicks) acc[role][m].hits++
          const item = passed(route, before[role], a)
          if (!item) continue
          if (item.obstacle.kind === 'cash') {
            if (role === 'runner') acc.offered[m] += c.bundle
            continue
          }
          if (!blocks(item, role, route.rules)) continue
          const p = pose(item, s.tick)
          if (p.open || Math.abs(p.lane) > 1) continue
          acc[role][m][kindOf(item)]++
          const at = route.stageAt?.(Math.max(0, Math.floor(item.z / length)))
          if (at) acc.stage[role].met[at.k]++
        }
        acc.collected[m] += s.runner.wallet - got
        got = s.runner.wallet
      }
    }
    load[skill] = acc
    if (skill === 'skilled') mixBands.skilled = bands
  }

  // Survival pass.
  const pilots = {
    'runner expert0 v autopilot': { miss: 0, runner: 'bot', chaser: 'pilot' },
    'runner expert2 v autopilot': { miss: 0.02, runner: 'bot', chaser: 'pilot' },
    'runner skilled v autopilot': { miss: 0.06, runner: 'bot', chaser: 'pilot' },
    'runner casual v autopilot': { miss: 0.2, runner: 'bot', chaser: 'pilot' },
  }
  const chasers = {
    'chaser skilled v autopilot': { miss: 0.06, runner: 'pilot', chaser: 'bot' },
    'chaser casual v autopilot': { miss: 0.2, runner: 'pilot', chaser: 'bot' },
  }
  const configs = chaserOnly ? chasers : quick ? pilots : {
    'runner expert0 v autopilot': pilots['runner expert0 v autopilot'],
    'runner expert2 v autopilot': pilots['runner expert2 v autopilot'],
    'both skilled': { miss: 0.06, runner: 'bot', chaser: 'bot' },
    'both casual': { miss: 0.2, runner: 'bot', chaser: 'bot' },
    'runner skilled v autopilot': { miss: 0.06, runner: 'bot', chaser: 'pilot' },
    'runner casual v autopilot': { miss: 0.2, runner: 'bot', chaser: 'pilot' },
    ...chasers,
  }
  const survival = {}
  for (const [name, cfg] of Object.entries(configs)) {
    const alive = new Array(minutes).fill(0),
      price = Array.from({ length: minutes }, () => []),
      bribes = new Array(minutes).fill(0),
      lengths = [],
      perRun = []
    let paid = 0,
      taken = 0
    let full = 0,
      passed30 = 0
    for (let seed = 0; seed < runSeeds; seed++) {
      const route = new Route(seed, set)
      const skip = skipper(route, seed, cfg.miss)
      let s = initial(cfg.runner === 'pilot' ? pilotWallet : wallet)
      const paid0 = paid
      while (!s.result) {
        const inputs = {}
        for (const role of roles)
          inputs[role] =
            cfg[role] === 'pilot'
              ? autopilot(s, role, route)
              : skip(s[role], role)
                ? []
                : role === 'chaser'
                  ? autopilot(s, role, route) // a chaser at a skill: dodges and moves towards the runner's lane
                  : steer(s[role], role, route, s.tick + 1)
        const before = s.price
        s = step(s, route, inputs).state
        if (s.price !== before) {
          bribes[Math.floor((s.tick - 1) / perMin)]++
          paid++
        }
        if (s.tick % perMin === 0 && !s.result) {
          alive[s.tick / perMin - 1]++
          price[s.tick / perMin - 1].push(s.price)
        }
      }
      if (s.result === 'runner') {
        if (s.chaser.z > s.runner.z) passed30++
        full++
        alive[minutes - 1]++
        price[minutes - 1].push(s.price)
      }
      lengths.push(s.tick / perMin)
      perRun.push(paid - paid0)
      taken += s.chaser.taken
    }
    perRun.sort((a, b) => a - b)
    lengths.sort((a, b) => a - b)
    const q = (p) => +lengths[Math.min(lengths.length - 1, Math.floor(p * lengths.length))].toFixed(2)
    survival[name] = {
      alive,
      price: price.map((l) => (l.length ? l.sort((a, b) => a - b)[l.length >> 1] : null)),
      bribes,
      summary: { p10: q(0.1), median: q(0.5), p90: q(0.9), reach30: +(full / runSeeds).toFixed(3), clean30: +((full - passed30) / runSeeds).toFixed(3), passed30, bribes: +(paid / runSeeds).toFixed(2), bribesMedian: perRun[perRun.length >> 1], noBribe: +(perRun.filter((b) => !b).length / runSeeds).toFixed(3), taken: Math.round(taken / runSeeds) },
    }
  }

  // Print.
  const piloted = Object.values(configs).some((cfg) => cfg.runner === 'pilot')
  const pad = (v, w = 6) => String(v).padStart(w)
  const f1 = (v) => (v / loadSeeds).toFixed(1)
  const blocking = (row) => kinds.reduce((a, k) => a + row[k], 0)
  console.log(
    `curve ${set}: ` + (quick ? 'quick, no load pass, ' : `load pass ${loadSeeds} seeds x ${minutes} min (catches off), `) +
      `survival pass ${runSeeds} seeds (catches on, runner starts with $${wallet}` +
      (piloted ? `, the autopilot runner with $${pilotWallet})` : ')') + (tried >= 0 ? ', tried ' + process.argv[tried + 1] : ''),
  )
  console.log('Bot numbers, not a person. Per run and minute; stairs = seconds lost on stairs; lanes = lane changes the bot asked for.')
  for (const skill of quick ? [] : Object.keys(skills)) {
    const acc = load[skill]
    console.log(`\nLoad, ${skill} (both roles skip ${skills[skill] * 100} % of rows)`)
    console.log(
      'min |' + ' runner: off   van   ped   car  park  stair  hits lanes |' + ' chaser: off   van   ped   car  park  stair  hits lanes | R/C block | cash offered  got',
    )
    for (let m = 0; m < minutes; m++) {
      const cols = (r) =>
        kinds.map((k) => pad(f1(r[k]), 5)).join(' ') + ' ' + pad((r.stairs / loadSeeds).toFixed(2), 6) + ' ' + pad(f1(r.hits), 5) + ' ' + pad(f1(r.lanes), 5)
      const R = acc.runner[m],
        C = acc.chaser[m]
      const ratio = blocking(C) ? (blocking(R) / blocking(C)).toFixed(2) : '-'
      console.log(
        `${pad(m + 1, 3)} |        ${cols(R)} |        ${cols(C)} | ${pad(ratio, 9)} | ${pad('$' + Math.round(acc.offered[m] / loadSeeds), 12)} ${pad('$' + Math.round(acc.collected[m] / loadSeeds), 5)}`,
      )
    }
    const sum = (role) => acc[role].reduce((a, r) => a + blocking(r), 0) / loadSeeds / minutes
    console.log(`mean blocking per minute: runner ${sum('runner').toFixed(1)}, chaser ${sum('chaser').toFixed(1)}, ratio ${(sum('runner') / sum('chaser')).toFixed(2)}`)
  }
  if (!quick) {
    console.log('\nSection mix of the runner by 5-minute band (share of ticks, skilled load pass)')
    const types = [...new Set(mixBands.skilled.flatMap((b) => Object.keys(b)))]
    console.log('band   | ' + types.map((t) => pad(t, 14)).join(' '))
    mixBands.skilled.forEach((b, i) => {
      const total = Object.values(b).reduce((a, v) => a + v, 0)
      console.log(`${pad(i * 5 + 1, 2)}-${String(i * 5 + 5).padEnd(3)} | ` + types.map((t) => pad((((b[t] ?? 0) / total) * 100).toFixed(1) + '%', 14)).join(' '))
    })
  }
  const route0 = new Route(0, set)
  if (route0.stages && !quick) {
    console.log('\nStages (skilled load pass): blocking met per minute spent in the stage\'s sections, chaser edge at the stage\'s start minute')
    console.log('stage | sections | runner | chaser | ratio | edge m/s')
    route0.stages.forEach((st, k) => {
      const rate = (role) => {
        const a = load.skilled.stage[role]
        return a.ticks[k] ? (a.met[k] * perMin) / a.ticks[k] : 0
      }
      const r = rate('runner'),
        ch = rate('chaser')
      const startMin = st.from / ((c.speed.runner * 60) / length)
      console.log(`${pad(k + 1, 5)} | ${pad(st.from + '+', 8)} | ${pad(r.toFixed(1))} | ${pad(ch.toFixed(1))} | ${pad((r / ch).toFixed(2))} | ${pad(edgeAt(route0.edge, Math.round(startMin * perMin)))}`)
    })
  }
  const names = Object.keys(configs)
  console.log(`\nSurvival: share of ${runSeeds} runs still running at the end of each minute (runner free); price = median bribe price among them`)
  console.log('min | ' + names.map((n) => pad(n, 27)).join(' '))
  for (let m = 0; m < minutes; m++)
    console.log(
      `${pad(m + 1, 3)} | ` +
        names
          .map((n) => {
            const sv = survival[n]
            return pad(`${((sv.alive[m] / runSeeds) * 100).toFixed(1)}% $${sv.price[m] ?? '-'} b${sv.bribes[m]}`, 27)
          })
          .join(' '),
    )
  console.log('\nRun length in minutes (p10 / median / p90) and share reaching 30 minutes')
  for (const n of names) {
    const { p10, median, p90, reach30, clean30, passed30, bribes, bribesMedian, noBribe, taken } = survival[n].summary
    console.log(
      `${n.padEnd(28)} ${pad(p10)} / ${pad(median)} / ${pad(p90)}   reach 30: ${(reach30 * 100).toFixed(1)} %, clean ${(clean30 * 100).toFixed(1)} %, bribes per run ${bribes}` +
        (passed30 ? ` (${passed30} runs end with the chaser ahead in another lane)` : '') +
        (configs[n].runner === 'pilot' ? `, median ${bribesMedian}, none ${(noBribe * 100).toFixed(1)} %, taken $${taken} per run; caught before 30: ${((1 - reach30) * 100).toFixed(1)} %` : ''),
    )
  }
  console.log(`\n(${((performance.now() - t0) / 1000).toFixed(0)} s)`)
}
