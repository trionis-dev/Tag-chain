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
  const { actor, advance, course } = await vite.ssrLoadModule('/src/simulation.ts')
  const { steer } = await vite.ssrLoadModule('/src/bot.ts')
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
      median: values[values.length >> 1],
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
          if (row.z - last < 132) throw Error('cash spacing')
          last = row.z
          if (row.z <= c.lead + 40 * 11) cash += c.bundle
        }
        for (const m of row.moves ?? []) if (Math.abs(pose(row, m.tick - 27).lean) !== 1) throw Error('warning ' + seed)
      }
    }
    earnings.push(cash)
    for (const strong of [false, true]) {
      if (strong && seed >= 20) continue
      route.focus(0)
      let s = initial()
      while (!s.result) {
        const row = route.ahead(s.runner.z, s.runner.lastZ)
        const runner =
          !strong && row && sample(seed, Math.floor(row.z), 42) < 0.06 ? [] : steer(s.runner, 'runner', route, s.tick + 1)
        const chaser = steer(s.chaser, 'chaser', route, s.tick + 1)
        s = step(s, route, { runner, chaser }).state
      }
      if (strong) good.push(s.tick / 60)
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
    segments: summary(segments),
    clean40sBundles: summary(earnings.map((v) => v / c.bundle)),
    firstBribe40sWindows: summary(affords),
  })
} finally {
  await vite.close()
}
