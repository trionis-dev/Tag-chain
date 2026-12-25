// Pause check in a real browser: the run stands still, keys and buttons work, leaving and starting over keep nothing.
// Usage: npm run build && node tools/pause.mjs [outDir] (with outDir it saves pause-portrait.jpg and pause-landscape.jpg)
// Needs Playwright with Chromium (not a project dependency). Exits with 1 when a check fails.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { play } from './play.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const out = process.argv[2] && resolve(process.argv[2])
if (out) mkdirSync(out, { recursive: true })
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await preview({ root: join(here, '..'), preview: { port: Number(process.env.PORT ?? 4319), strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let failed = 0
const check = (name, ok) => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
}
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 }, locale: 'uk-UA' })
  page.on('pageerror', (e) => check(`page error: ${e.message}`, false))
  await page.goto(server.resolvedUrls.local[0] + '?debug&tier=medium')
  await play(page, 'runner', 'medium')
  const tick = () => page.evaluate(() => window.tagChain.stats.tick)
  const moves = async (ms = 700) => {
    const from = await tick()
    await page.waitForTimeout(ms)
    return (await tick()) - from
  }
  // Everything the game keeps, except the hints shown and the hour of the next run.
  const saved = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !/hints|hour/.test(k)).sort()))
  const before = await saved()
  // A swipe that starts on a round button steers and presses nothing.
  const lane = () => page.evaluate(() => window.tagChain.stats.lane)
  for (const [id, to] of [['#pause', 60], ['#sound', -60]]) {
    const box = await page.locator(id).boundingBox()
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    const [from, sound] = [await lane(), await page.getAttribute('#sound', 'class')]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + to / 2, y, { steps: 3 })
    await page.mouse.move(x + to, y, { steps: 3 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    check(`a swipe from ${id} steers and does not press it`, (await lane()) !== from && !(await page.$('.pause')) && (await page.getAttribute('#sound', 'class')) === sound)
  }
  await page.click('#pause')
  await page.waitForSelector('.pause')
  await page.waitForTimeout(200)
  const focus = () => page.evaluate(() => document.activeElement.id || document.activeElement.tagName)
  const round = []
  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    round.push(await focus())
  }
  check(`Tab stays on the sheet: ${round.join(' ')}`, round.join() === 'again,leave,resume,leave')
  await page.mouse.click(12, 12)
  await page.keyboard.press('Tab')
  check('Tab comes back to the sheet after a tap beside it', (await focus()) === 'resume')
  check('the sound button is not shown', !(await page.isVisible('#sound')))
  check('the run stands still', (await moves()) === 0)
  if (out) {
    await page.screenshot({ path: join(out, 'pause-portrait.jpg'), type: 'jpeg', quality: 85 })
    await page.setViewportSize({ width: 844, height: 390 })
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(out, 'pause-landscape.jpg'), type: 'jpeg', quality: 85 })
    await page.setViewportSize({ width: 390, height: 780 })
    await page.waitForTimeout(300)
  }
  check('the picture stays behind the sheet', await page.evaluate(() => !!document.querySelector('canvas')?.width))
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  check('Space presses the button in focus: resume', !(await page.$('.pause')))
  check('the focus is back on the run, the sound button too', (await focus()) === 'BODY' && (await page.isVisible('#sound')))
  check('a countdown comes first', await page.waitForSelector('#count', { timeout: 5000 }).then(() => true, () => false))
  await page.waitForFunction(() => !document.querySelector('#count'), null, { timeout: 20000 })
  check('the run goes on', (await moves()) > 0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check('Escape pauses', !!(await page.$('.pause')) && (await moves()) === 0)
  await page.keyboard.press('KeyP')
  check('P resumes', !(await page.$('.pause')))
  await page.keyboard.press('KeyP')
  await page.click('#again')
  await page.waitForFunction(() => document.querySelector('aside') && !document.querySelector('.pause') && window.tagChain.stats.tick > 0, null, { timeout: 60000 })
  check('start over begins a new run', (await tick()) < 600 && (await page.$$('canvas')).length === 1 && (await moves()) > 0)
  await page.click('#pause')
  await page.click('#leave')
  await page.waitForSelector('[data-pick]')
  check('leaving opens the menu without a canvas', !(await page.$('main canvas, body > canvas')))
  const after = await saved()
  check(`nothing was saved${after === before ? '' : ': ' + after}`, after === before)
  check('the quality was not lowered', (await page.evaluate(() => document.querySelector('#tier')?.value)) === 'medium')
  await page.keyboard.press('Escape')
  check('Escape does nothing in the menu', !(await page.$('.pause')))
} finally {
  await browser.close()
  await server.close()
}
process.exit(failed ? 1 : 0)
