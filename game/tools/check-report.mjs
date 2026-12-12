// Report claim gate. Usage: npm run check:report [-- --base <ref>] [-- --vitest-json <file>] [-- <report.md> ...]
// Checks the test counts stated in the report files changed against the base (default origin/main, else HEAD~1):
// docs/**/report.md and docs/*-report.md. Claims recognised: "N/M tests", "N/M passed", "Vitest N" or "Vitest N/M",
// "N tests pass(ed)", "Tests: N passed". Each must match the real Vitest run of this tree: passed = N and
// total = M, and the real run must have no failure. Text in double quotes is ignored (a report may quote an
// earlier false claim). Older reports keep their historical numbers; a changed report that keeps them on purpose
// can carry the line <!-- check-report: historical --> and is then listed, not checked.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const game = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = join(game, '..')
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim()
const args = process.argv.slice(2)
const opt = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined)
const jsonArg = opt('--vitest-json') ?? process.env.VITEST_JSON
let base = opt('--base') ?? process.env.REPORT_BASE
const isReport = (f) => /^docs\/(.+\/)?report\.md$|^docs\/[^/]*-report\.md$/.test(f)

let reports = args.map((a) => relative(root, resolve(a)))
if (!reports.length) {
  const has = (ref) => {
    try {
      git('rev-parse', '--verify', '--quiet', ref + '^{commit}')
      return true
    } catch {
      return false
    }
  }
  base ??= ['origin/main', 'HEAD~1'].find(has)
  if (!base) {
    console.log('check:report: no base commit available (shallow clone?), nothing to compare.')
    process.exit(0)
  }
  const changed = new Set([
    ...git('diff', '--name-only', '--diff-filter=AM', base + (has(base) && base !== 'HEAD~1' ? '...HEAD' : ''), '--').split('\n'),
    ...git('diff', '--name-only', '--diff-filter=AM', 'HEAD', '--').split('\n'),
  ])
  reports = [...changed].filter((f) => f && isReport(f) && existsSync(join(root, f)))
  console.log(`Reports changed against ${base}: ${reports.length ? reports.join(', ') : 'none'}`)
}

const claims = []
const historical = []
for (const f of reports) {
  const text = readFileSync(join(root, f), 'utf8')
  if (text.includes('<!-- check-report: historical -->')) {
    historical.push(f)
    continue
  }
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/"[^"\n]*"|“[^”\n]*”/g, '')
    const add = (passed, total) => claims.push({ where: `${f}:${i + 1}`, passed: +passed, total: total && +total })
    for (const m of line.matchAll(/\b(\d+)\s*\/\s*(\d+)\s+(?:tests?\b|passed\b)/gi)) add(m[1], m[2])
    for (const m of line.matchAll(/\bVitest\s+(\d+)(?:\s*\/\s*(\d+))?/gi)) add(m[1], m[2])
    for (const m of line.matchAll(/\b(\d+)\s+tests?\s+pass(?:ed|es)?\b/gi)) add(m[1])
    for (const m of line.matchAll(/\bTests:?\s+(\d+)\s+passed\b/gi)) add(m[1])
  })
}
if (historical.length) console.log(`Marked historical, not checked: ${historical.join(', ')}`)
if (!claims.length) {
  console.log('No test count claims to check.')
  process.exit(0)
}

let file = jsonArg
if (!file) {
  file = join(mkdtempSync(join(tmpdir(), 'check-report-')), 'vitest.json')
  try {
    execFileSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${file}`], { cwd: game, stdio: 'ignore' })
  } catch {
    // Failing tests still write the JSON; the comparison below reports them.
  }
}
const real = JSON.parse(readFileSync(file, 'utf8'))
const failures = []
if (real.numFailedTests || !real.success) failures.push(`the real run is not green: ${real.numFailedTests} failed of ${real.numTotalTests}`)
for (const c of claims) {
  const ok = c.passed === real.numPassedTests && (c.total === undefined || c.total === real.numTotalTests)
  const said = c.total === undefined ? `${c.passed} passed` : `${c.passed}/${c.total}`
  console.log(`${ok ? 'ok ' : 'BAD'} ${c.where}: report says ${said}, real ${real.numPassedTests}/${real.numTotalTests}`)
  if (!ok) failures.push(`${c.where}: report says ${said}, real ${real.numPassedTests}/${real.numTotalTests}`)
}
if (failures.length) {
  console.error(`Report claim gate failed:\n  ${failures.join('\n  ')}`)
  process.exit(1)
}
console.log('Report claims match the real test run.')
