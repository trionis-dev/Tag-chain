// After npm run build, run node tools/menu.mjs [capture folder] with both browser engines installed.
import { strict as assert } from 'node:assert'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { preview } from 'vite'
import sharp from 'sharp'
import { menu } from './play.mjs'

const { chromium, webkit } = createRequire(import.meta.url)('playwright')
const server = await preview({ preview: { host: '127.0.0.1' }, logLevel: 'warn' })
const output = process.argv[2]
const phone = { width: 390, height: 844 }
const tall = { width: 412, height: 915 }
const desktop = { width: 1440, height: 900 }

async function check(engine, tier, executablePath) {
  const name = engine.name()
  const args = name === 'chromium' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []
  const browser = await engine.launch({ executablePath, args })
  try {
    const page = await browser.newPage({ viewport: phone, hasTouch: true, isMobile: true, locale: 'en', reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => localStorage.setItem('tag-chain.goals.v1', '["run-500","near-8","catch-1"]'))
    await page.goto(server.resolvedUrls.local[0] + '?debug&tier=' + tier)
    await menu(page)
    // The menu is illustrated: no canvas, so no WebGL context stays open behind it.
    assert.equal(await page.locator('.lobby canvas').count(), 0)
    const cast = page.locator('.cast')
    async function shot(viewport, label) {
      await page.setViewportSize(viewport)
      await page.waitForFunction(() => [...document.querySelectorAll('.street')].every(i => i.naturalWidth))
      for (const rect of await page.locator('.lobby button:visible, .lobby h1').evaluateAll(nodes =>
        nodes.map(n => n.getBoundingClientRect().toJSON()))) {
        assert(rect.top >= 0 && rect.left >= 0 && rect.right <= viewport.width && rect.bottom <= viewport.height, label)
      }
      if (output) await page.screenshot({ path: join(output, name + '-' + label + '.png') })
    }
    async function city(place) {
      const current = page.locator('#city button[aria-pressed=true]')
      assert.equal(await current.getAttribute('data-theme'), place + '-day')
      const active = page.locator('.street.active')
      assert((await active.getAttribute('src')).endsWith('/bg-' + place + '.webp'))
      assert.equal(await active.evaluate(img => getComputedStyle(img).opacity), '1')
      const colors = await current.evaluate(b => {
        const s = getComputedStyle(b)
        return [s.appearance, s.webkitTextFillColor, s.backgroundColor]
      })
      assert.deepEqual(colors, ['none', 'rgb(16, 18, 30)', 'rgb(255, 218, 53)'])
    }
    await city('kyiv')
    await shot(phone, 'kyiv')
    await page.click('[data-theme=lviv-day]')
    await page.click('#lang')
    assert.equal(await page.textContent('h1'), 'У квача')
    await city('lviv')
    await shot(tall, 'lviv')
    // With motion off, new clothes must visibly change the glow of both figures.
    const pixels = async () => sharp(await cast.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    const before = await pixels()
    await page.click('#clothes')
    for (const id of ['green', 'sun', 'night']) await page.click('[data-id=' + id + ']')
    await page.click('#close')
    const changed = [0, 0]
    for (let attempt = 0; attempt < 8; attempt++) {
      const after = await pixels()
      changed.fill(0)
      for (let i = 0; i < before.data.length; i += 3) {
        if (Math.abs(before.data[i + 2] - after.data[i + 2]) > 25)
          changed[Number((i / 3) % before.info.width >= before.info.width / 2)]++
      }
      if (changed.every(n => n > 300)) break
    }
    assert(changed.every(n => n > 300), 'both figures must change')
    await shot(tall, 'wardrobe')
    await shot(desktop, 'desktop-lviv')
    await page.click('[data-theme=kyiv-day]')
    await city('kyiv')
    await page.click('#lang')
    await shot(desktop, 'desktop-kyiv')
    await page.click('#daily')
    await page.click('[data-pick=chaser]')
    assert(await page.isVisible('#chaser'))
    assert.equal(await page.locator('.cast.sel-chaser .figure img').count(), 2)
    assert.deepEqual(errors, [])
    console.log(name, tier, 'passed, changed pixels', changed)
  } finally {
    await browser.close()
  }
}
try {
  await check(chromium, 'medium', process.env.CHROMIUM_PATH)
  await check(webkit, 'max', process.env.WEBKIT_PATH)
} finally {
  await server.close()
}
