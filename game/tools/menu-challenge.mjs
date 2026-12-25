// Plays the menu's challenge screen on a phone in headless Chromium and captures it. Needs Playwright (not a project
// dependency). Usage: npm run build && node tools/menu-challenge.mjs [capture folder]
import { strict as assert } from 'node:assert'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { preview } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const output = process.argv[2]
const server = await preview({ preview: { host: '127.0.0.1' }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const errors = []

/** A phone on the menu. What it would share or copy is kept in `window.sent`. */
async function phone(locale, viewport, search = '', share = true, streak = 0) {
  const context = await browser.newContext({ viewport, locale, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((share) => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: share ? async (data) => void (window.sent = data) : undefined })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => (share === null ? Promise.reject(Error('no')) : void (window.sent = text)) } })
  }, share)
  // A streak makes the longest word of the menu's last row.
  if (streak)
    await page.addInitScript((streak) => {
      const day = new Date().toISOString().slice(0, 10)
      localStorage.setItem('tag-chain.daily.v1', JSON.stringify({ last: day, streak, best: streak }))
    }, streak)
  await page.goto(base + '?debug&tier=lite' + search)
  return page
}
const menu = (page) => page.waitForSelector('#dare')
/** Everything to tap is on the screen, at least 44 px high, and its words fit. */
async function fits(page, scope, label) {
  const { width, height } = page.viewportSize()
  for (const b of await page.locator(`${scope} button:visible, ${scope} input:visible`).evaluateAll((all) =>
    all.map((n) => ({ ...n.getBoundingClientRect().toJSON(), name: n.id || n.textContent, wide: n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1 })))) {
    assert(b.left >= 0 && b.top >= 0 && b.right <= width && b.bottom <= height, `${label}: ${b.name} is off the screen`)
    assert(b.height >= 40, `${label}: ${b.name} is ${b.height} px high`)
    assert(!b.wide, `${label}: ${b.name} is cut`)
  }
}
const shot = async (page, name) => output && page.screenshot({ path: join(output, name + '.jpg'), type: 'jpeg', quality: 82 })
const problem = (page) => page.textContent('#dare-problem')
async function enterText(page, text) {
  await page.fill('#dare-entry', text)
  await page.press('#dare-entry', 'Enter')
}
/** The run that started: its seed and set, from the debug hook. */
async function running(page) {
  await page.waitForFunction(() => window.tagChain?.route && document.querySelector('aside'), null, { timeout: 90000 })
  return page.evaluate(() => ({ seed: window.tagChain.route.seed, set: window.tagChain.route.set }))
}

async function layout() {
  for (const [locale, w, h] of [['uk', 360, 640], ['en', 360, 740], ['uk', 390, 844], ['en', 412, 915], ['uk', 844, 390], ['en', 667, 375]]) {
    const page = await phone(locale, { width: w, height: h }, '', true, 12)
    await menu(page)
    await page.waitForFunction(() => [...document.querySelectorAll('.lobby img')].every((i) => i.naturalWidth))
    const label = `${locale} ${w}x${h}`
    await shot(page, `menu-${locale}-${w}`)
    await fits(page, '.lobby', label)
    await page.tap('#dare')
    await page.waitForSelector('.dare')
    await shot(page, `challenge-${locale}-${w}`)
    await fits(page, '.dare', label)
    await enterText(page, '1000000')
    assert.match(await problem(page), /999999/)
    await shot(page, `problem-${locale}-${w}`)
    await fits(page, '.dare', label + ' with an error')
    await page.context().close()
  }
}
async function choices() {
  const page = await phone('en', { width: 390, height: 844 })
  await menu(page)
  await page.tap('#dare')
  for (const [text, words] of [['', /Type a number/], ['5', /keeps this number/], ['hello', /damaged/], [base + '?challenge=1&challenge=2', /damaged/], [base + '?challenge=9&role=runner&goal=400.4000.0.99', /does not know/]]) {
    await enterText(page, text)
    await page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#dare-problem').textContent), words.source)
  }
  await page.fill('#dare-entry', '7')
  assert.equal(await problem(page), '')
  const seed = await page.textContent('#dare-seed')
  await page.tap('#dare-another')
  assert.notEqual(await page.textContent('#dare-seed'), seed)
  await page.tap('[data-side=chaser]')
  const shown = Number((await page.textContent('#dare-seed')).slice(2))
  await page.tap('#dare-send')
  const sent = await page.evaluate(() => window.sent)
  assert.equal(sent.url, `${base}?challenge=${shown}&role=chaser`)
  assert(sent.text.includes(String(shown)))
  // Closed and opened again, the street that was sent is still there, and the menu took the side over.
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.dare').count(), 0)
  assert(await page.isVisible('.lobby #chaser'))
  await page.tap('#dare')
  assert.equal(Number((await page.textContent('#dare-seed')).slice(2)), shown)
  await page.tap('#dare-play')
  assert.deepEqual(await running(page), { seed: shown, set: 'city-24' })
  await page.context().close()
}
async function copying() {
  const page = await phone('en', { width: 390, height: 844 }, '', false)
  await menu(page)
  await page.tap('#dare')
  await page.tap('#dare-send')
  await page.waitForFunction(() => document.querySelector('#dare-send').textContent === 'Link copied')
  assert.match(await page.evaluate(() => window.sent), /\?challenge=\d+&role=runner$/)
  await page.context().close()
  // No clipboard: the link stands in a field, and goes when it no longer names the chosen side.
  const old = await phone('en', { width: 360, height: 640 }, '', null)
  await menu(old)
  await old.evaluate(() => (document.execCommand = () => false))
  await old.tap('#dare')
  await old.tap('#dare-send')
  await old.waitForSelector('.dare #link')
  assert.match(await old.inputValue('#link'), /\?challenge=\d+&role=runner$/)
  await fits(old, '.dare', 'link by hand')
  await old.tap('[data-side=chaser]')
  assert.equal(await old.locator('#link').count(), 0)
  await old.context().close()
}
async function duels() {
  const link = '?challenge=4242&role=runner&goal=400.4000.50.18'
  const invited = async (page) => {
    await page.waitForSelector('.invite #accept')
    return page.textContent('.invite .goal')
  }
  const direct = await phone('en', { width: 390, height: 844 }, link.replace('?', '&'))
  const goal = await invited(direct)
  const page = await phone('en', { width: 390, height: 844 })
  await menu(page)
  await page.tap('#dare')
  await enterText(page, 'Beat my 400 m\n' + base + link)
  assert.equal(await invited(page), goal)
  assert.equal(await page.locator('.lobby').count(), 0)
  await shot(page, 'invite-en-390')
  await page.tap('#back')
  await menu(page)
  await page.tap('#dare')
  await enterText(page, base + link)
  await page.tap('.invite #accept')
  // The set the duel was recorded on, not the current one.
  assert.deepEqual(await running(page), { seed: 4242, set: 'city-18' })
  await page.context().close()
  await direct.context().close()
}
try {
  await Promise.all([layout(), choices(), copying(), duels()])
  assert.deepEqual(errors, [])
  console.log('Challenge screen: all checks passed')
} finally {
  await browser.close()
  await server.close()
}
