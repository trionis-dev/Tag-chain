import { Route, sets } from './routes'

/**
 * Debug playtest run (`?debug&set=<id>[&stage=N][&metro]`, see debug.ts `playtest`): the set, seed and start stage
 * of the run. Null when the set is unknown (the run keeps the opponent's set). With `metro` on a set whose stages hold
 * metro runs, the seed is the first one from the opponent's seed upward whose metro run starts one or two sections
 * after the start of the first stage with metro runs (or the asked stage, if it has them), so the descent comes about
 * 10 to 20 s after the start. Only the seed is chosen: the route is the set's own.
 */
export function trial(set: string, seed: number, stage: number | null, metro: boolean): { set: string; seed: number; stage: number | null } | null {
  if (!sets.all().some((s) => s.id === set)) return null
  const stages = sets.get(set).stages
  if (!metro || !stages) return { set, seed, stage }
  let k = Math.min(stages.length, stage ?? 1) - 1
  while (k < stages.length && !((stages[k].metro ?? 0) > 0)) k++
  if (k >= stages.length) return { set, seed, stage }
  for (let s = seed; s < seed + 2000; s++) {
    const r = new Route(s >>> 0, set)
    for (const i of [stages[k].from + 1, stages[k].from + 2]) if (r.metro(i)?.k === 0) return { set, seed: s >>> 0, stage: k + 1 }
  }
  return { set, seed, stage: k + 1 }
}
