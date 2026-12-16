// Loading screen steps: run the real preparation steps in order and report progress from them (no timer).
// Kept free of the DOM and of three.js so the tests drive it with plain promises.

/** One real preparation step. `weight` is its share of the bar; `report` takes the step's own fraction 0..1. */
export interface Step {
  id: string
  weight: number
  /** A failed or timed-out optional step is skipped (music, extras); a failed required step stops the list. */
  optional?: boolean
  /** Milliseconds after which this step is no longer waited for (it may still finish in the background). */
  timeout?: number
  run(report: (fraction: number) => void): Promise<unknown> | unknown
}
/** What a list of steps came to, for the caller's fallback and the measured times. */
export interface Outcome {
  /** True when every required step finished in time. */
  ok: boolean
  /** The overall deadline passed: the caller goes on with what is ready. */
  timedOut: boolean
  /** Id of the required step that failed, if any. */
  failed?: string
  /** Optional steps that failed or timed out. */
  skipped: string[]
  /** Milliseconds per step, as measured by `clock`. */
  ms: Record<string, number>
}
const late = Symbol('late')
function within<T>(work: Promise<T>, ms: number | undefined): Promise<T | typeof late> {
  if (ms === undefined || !Number.isFinite(ms)) return work
  let id: ReturnType<typeof setTimeout> | undefined
  const timer = new Promise<typeof late>((done) => (id = setTimeout(() => done(late), Math.max(0, ms))))
  return Promise.race([work, timer]).finally(() => clearTimeout(id))
}

/**
 * Run the steps one after another and call `show(fraction, stepId)` with the share of the weighted work done (never
 * going back). The whole list waits at most `deadline` ms: past it the outcome says timedOut and the rest is left to
 * finish in the background. It never throws.
 */
export async function runSteps(
  steps: Step[],
  show: (fraction: number, step: string) => void,
  deadline = Infinity,
  clock: () => number = () => performance.now(),
): Promise<Outcome> {
  const total = steps.reduce((s, x) => s + Math.max(0, x.weight), 0) || 1
  const start = clock()
  const out: Outcome = { ok: true, timedOut: false, skipped: [], ms: {} }
  let done = 0,
    shown = 0
  const emit = (f: number, id: string) => {
    shown = Math.max(shown, Math.min(1, f))
    show(shown, id)
  }
  for (const step of steps) {
    const weight = Math.max(0, step.weight)
    emit(done / total, step.id)
    const began = clock()
    const left = deadline - (began - start)
    if (left <= 0) {
      out.ok = false
      out.timedOut = true
      break
    }
    // A step left behind by a timeout goes on in the background; its late progress must not redraw the loading
    // screen over the menu or the run that has started since.
    let live = true
    const report = (f: number) => {
      if (live) emit((done + weight * Math.max(0, Math.min(1, f))) / total, step.id)
    }
    let result: unknown
    let error = false
    try {
      result = await within(Promise.resolve().then(() => step.run(report)), Math.min(step.timeout ?? Infinity, left))
    } catch (e) {
      console.warn('Loading step failed', step.id, e)
      error = true
    }
    live = false
    out.ms[step.id] = Math.round(clock() - began)
    if (result === late && !(step.timeout !== undefined && step.timeout < left)) {
      // The overall deadline, not the step's own timeout, ran out.
      if (step.optional) out.skipped.push(step.id)
      out.ok = false
      out.timedOut = true
      break
    }
    if (error || result === late) {
      if (!step.optional) {
        out.ok = false
        out.failed = step.id
        break
      }
      out.skipped.push(step.id)
    }
    done += weight
  }
  if (out.ok) emit(1, steps.length ? steps[steps.length - 1].id : '')
  return out
}
