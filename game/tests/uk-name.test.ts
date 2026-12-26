// The Ukrainian menu subtitle and the share title name the game «У квача».
import { expect, it } from 'vitest'
import { strings } from '../src/strings'
import html from '../index.html?raw'

it('names the Ukrainian game «У квача» in the menu subtitle', () => {
  expect(strings.uk.name).toBe('У квача')
})

it('uses «у квача» in the share title', () => {
  expect(html).toContain('<meta property="og:title" content="Tag Chain: 3D-гра «У квача» в браузері на українських локаціях" />')
})
