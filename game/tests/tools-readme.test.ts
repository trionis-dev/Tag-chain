// tools/README.md lists every script of game/tools/ and every npm command that runs one.
import { expect, it } from 'vitest'
import { scripts } from '../package.json'
import page from '../tools/README.md?raw'

it('names every file in tools/', () => {
  const files = Object.keys(import.meta.glob('../tools/**/*.{mjs,mts,js,ts,html,json}')).map((f) => f.replace('../tools/', ''))
  expect(files.length).toBeGreaterThan(30)
  expect(files.filter((f) => !page.includes('`' + f + '`'))).toEqual([])
})
it('names every npm command that runs a tool, and no file that is gone', () => {
  const run = Object.entries(scripts).filter(([, line]) => line.startsWith('node tools/'))
  expect(run.filter(([name]) => !page.includes('npm run ' + name)).map(([name]) => name)).toEqual([])
  const known = new Set(Object.keys(import.meta.glob('../tools/**/*.{mjs,mts,js,ts,html,json}')).map((f) => f.replace('../tools/', '')))
  const named = [...page.matchAll(/^\| (`[^|]+`) \|/gm)].flatMap(([, cell]) => cell.split(', ').map((f) => f.replaceAll('`', '')))
  expect(named.filter((f) => !known.has(f))).toEqual([])
})
