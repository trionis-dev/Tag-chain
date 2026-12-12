// Privacy gate. Usage: npm run check:privacy [-- --commits N] (default 50)
// Fails on:
// - an author or committer email in the last N commits of HEAD that is neither a no-reply form nor an
//   allowed project address (check-privacy.allow.json, stored as sha256);
// - a raw email address in any tracked text file, with the same allow list (example.* domains are placeholders);
// - an AI model or vendor name in the path of a tracked file that is not a listed legacy path.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const allow = JSON.parse(readFileSync(join(root, 'game/tools/check-privacy.allow.json'), 'utf8'))
const sha = (s) => createHash('sha256').update(s).digest('hex')
const patterns = allow.allowedEmailPatterns.map((p) => new RegExp(p, 'i'))
const allowedEmail = (e) => patterns.some((p) => p.test(e)) || allow.allowedEmailSha256.includes(sha(e.toLowerCase()))
/** Mask an address in the output so the log does not republish it. */
const mask = (e) => e.replace(/^(.).*?(.)?@(.).*$/, (_, a, b, c) => `${a}***${b ?? ''}@${c}***`)
const failures = []

// 1. Commit identities.
const n = Number(process.argv[process.argv.indexOf('--commits') + 1]) || 50
for (const line of git('log', `-${n}`, '--format=%h%x00%ae%x00%ce').split('\n').filter(Boolean)) {
  const [h, ...emails] = line.split('\0')
  for (const e of new Set(emails)) if (!allowedEmail(e)) failures.push(`commit ${h}: email ${mask(e)} is not a no-reply form`)
}

// 2. Raw emails in tracked text files. A "user@2x.png" style asset name is not an address.
const files = git('ls-files', '-z').split('\0').filter(Boolean)
const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.([A-Za-z]{2,})\b/g
const fileExt = /^(png|jpe?g|webp|avif|gif|svg|js|mjs|ts|tsx|css|json|md|html|glb|gltf|csv|txt)$/i
for (const f of files) {
  let b
  try {
    b = readFileSync(join(root, f))
  } catch {
    continue // deleted in the work tree
  }
  if (b.subarray(0, 8000).includes(0)) continue // binary
  const lines = b.toString('utf8').split('\n')
  lines.forEach((text, i) => {
    for (const m of text.matchAll(email)) {
      if (fileExt.test(m[1]) || allowedEmail(m[0])) continue
      failures.push(`${f}:${i + 1}: email ${mask(m[0])}`)
    }
  })
}

// 3. Model or vendor names in file paths (folder and base names, extension ignored). The list is encoded so this
// script does not itself contain the names it rejects.
const names = JSON.parse(
  Buffer.from(
    'WyJjbGF1ZGUiLCJjaGF0Z3B0IiwiZ3B0IiwiZ2VtaW5pIiwiYmFyZCIsImNvZGV4Iiwib3B1cyIsInNvbm5ldCIsImhhaWt1IiwibGxhbWEiLCJtaXN0cmFsIiwibWl4dHJhbCIsImRhbGxlIiwiZGFsbC1lIiwibWlkam91cm5leSIsInNvcmEiLCJpbWFnZW4iLCJncm9rIiwiZGVlcHNlZWsiLCJxd2VuIiwiY29waWxvdCIsImFudGhyb3BpYyIsIm9wZW5haSJd',
    'base64',
  ).toString(),
)
const model = new RegExp(`(^|[^a-z])(${names.join('|')})(?=[^a-z]|$)`, 'i')
for (const f of files) {
  const path = f.replace(/\.[^./]+$/, '')
  if (model.test(path) && !allow.legacyModelPathSha256.includes(sha(f)))
    failures.push(`${f}: model or vendor name in the path (legacy paths: add sha256 ${sha(f)} only with owner consent)`)
}

if (failures.length) {
  console.error(`Privacy gate failed (${failures.length}):\n  ` + failures.join('\n  '))
  console.error('Use a no-reply commit email (git -c user.email=...), remove addresses from files, rename new files.')
  process.exit(1)
}
console.log(`Privacy gate passes: ${n} commits, ${files.length} tracked files.`)
