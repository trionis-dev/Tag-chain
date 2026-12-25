// Shared steps of the capture tools: the illustrated menu, then a run started with the menu's own controls.
/** Wait until the menu is on the page with its pictures. It opens no WebGL context and reports no quality tier. */
export async function menu(page) {
  await page.waitForSelector('[data-pick]', { timeout: 120000 })
  await page.waitForFunction(() => [...document.querySelectorAll('.lobby img')].every((i) => i.naturalWidth), null, { timeout: 60000 })
}
/** From the menu: pick the role, start, and wait until the run draws on `tier`. Needs `?debug`. */
export async function play(page, role, tier) {
  await menu(page)
  await page.click(`[data-pick=${role}]`)
  await page.click('#' + role)
  await page.waitForSelector('aside', { timeout: 120000 })
  await page.waitForFunction(
    (t) => {
      const { stats, endurance, route } = window.tagChain
      return stats.tier === t && stats.tick > 0 && endurance && route
    },
    tier,
    { timeout: 120000 },
  )
}
