// Budget gate for CI. Usage: npm run check:budget [-- --static-only]
// Runs tools/budget.mjs unchanged and keeps every limit blocking except the p95 frame time rows, which are
// measured in headless software rendering (SwiftShader) and say nothing about a phone. With BUDGET_FRAME=info
// (the default here) a frame-time-only failure is printed as a warning and exits 0; with BUDGET_FRAME=enforce
// the exit code of budget.mjs is kept as is. Size, texture memory, triangle, draw call, geometry, texture,
// JS+GPU, retained growth, canvas and page error checks always fail the gate. A crash fails the gate.
import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const game = join(dirname(fileURLToPath(import.meta.url)), '..')
const mode = process.env.BUDGET_FRAME ?? 'info'
const child = spawn(process.execPath, ['tools/budget.mjs', ...process.argv.slice(2)], { cwd: game })
let out = ''
child.stdout.on('data', (d) => (process.stdout.write(d), (out += d)))
child.stderr.on('data', (d) => (process.stderr.write(d), (out += d)))
const code = await new Promise((r) => child.on('close', r))

const frame = /^(lite|medium|max) p95 frame time \(0\.1ms\)$/
const line = out.split('\n').find((l) => l.startsWith('Budget exceeded: '))
const failed = line ? line.slice('Budget exceeded: '.length).split('; ') : []
const frameOnly = failed.filter((f) => frame.test(f))
const hard = failed.filter((f) => !frame.test(f))
const failedRows = out.split('\n').filter((l) => /'NO'\s*│\s*$/.test(l)).map((l) => l.split('│').map((c) => c.trim().replace(/^'|'$/g, '')))

let verdict
if (code === 0) verdict = 'All budgets pass.'
else if (!line) verdict = `budget.mjs crashed (exit ${code}).`
else if (hard.length) verdict = `Hard limits exceeded: ${hard.join('; ')}`
else verdict = `Only SwiftShader frame time exceeded (${frameOnly.join('; ')}); informational, not a phone measurement.`
const pass = code === 0 || (mode === 'info' && line && !hard.length)

const summary = [
  `### Budget (${process.argv.includes('--static-only') ? 'static' : 'static + headless runtime'}, BUDGET_FRAME=${mode})`,
  '',
  `${pass ? 'PASS' : 'FAIL'}: ${verdict}`,
  ...(failedRows.length ? ['', '| Budget | Measured | Limit |', '|---|---:|---:|', ...failedRows.map((c) => `| ${c[2]} | ${c[3]} | ${c[4]} |`)] : []),
  '',
].join('\n')
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
if (!pass) {
  console.error(verdict)
  process.exit(1)
}
if (code !== 0) console.log(`::warning title=Frame time (SwiftShader)::${verdict}`)
console.log(verdict)
