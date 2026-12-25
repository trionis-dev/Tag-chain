// Build step of the offline cache (docs/visual/offline/decision.md), used by vite.config.ts. Vite bundles the config
// with its local imports, so the rules shared with the worker come straight from src/offline.ts.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { buildId, prefix } from '../src/offline'

/** Kill switch (docs/visual/offline/decision.md): a worker that deletes this game's caches and unregisters itself. */
const kill = `self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',(e)=>e.waitUntil(caches.keys().then((k)=>Promise.all(k.filter((n)=>n.startsWith(${JSON.stringify(prefix)})).map((n)=>caches.delete(n)))).then(()=>self.registration.unregister())))\n`

/**
 * Offline cache (docs/visual/offline/decision.md): after the app is built, writes the unhashed sw.js next to
 * index.html, with this build's id, entry, shell and file list baked in. SW=off writes the kill-switch worker instead.
 */
export function offlineWorker() {
  let root = '',
    out = ''
  const env = process.env
  return {
    name: 'offline-worker',
    apply: 'build',
    configResolved(c) {
      root = c.root
      out = resolve(c.root, c.build.outDir)
    },
    async closeBundle() {
      if (env.SW === 'off') return writeFileSync(join(out, 'sw.js'), kill)
      const manifest = JSON.parse(readFileSync(join(out, '.vite/manifest.json'), 'utf8'))
      const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry)
      const seen = new Set()
      const walk = (k) => {
        if (seen.has(k)) return
        seen.add(k)
        for (const i of manifest[k].imports ?? []) walk(i)
      }
      walk(entryKey)
      // The starting screen is a lazy module. Include its imports and stylesheet even on a cold HTTP cache.
      walk('src/menu.ts')
      const files = readdirSync(join(out, 'assets')).map((f) => 'assets/' + f)
      const info = {
        id: buildId(files, readFileSync(join(out, 'index.html'), 'utf8')),
        entry: manifest[entryKey].file,
        shell: [...seen].flatMap((k) => [manifest[k].file, ...(manifest[k].css ?? [])]),
        files: files.sort(),
      }
      await build({
        configFile: false,
        root,
        logLevel: 'warn',
        define: { __SW_BUILD__: JSON.stringify(info) },
        build: {
          outDir: out,
          emptyOutDir: false,
          copyPublicDir: false,
          target: 'es2020',
          lib: { entry: resolve(root, 'src/sw/worker.ts'), formats: ['iife'], name: 'sw', fileName: () => 'sw.js' },
        },
      })
    },
  }
}

