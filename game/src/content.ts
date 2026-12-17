import { Registry, type Character, type Cosmetic, type MapTheme, type Obstacle, type Piece } from './registry'
import type { Slot } from './types'
/** Single registration point for content packs. */
export const content = {
  characters: new Registry<Character>(),
  cosmetics: new Registry<Cosmetic>(),
  themes: new Registry<MapTheme>(),
  obstacles: new Registry<Obstacle>(),
  music: new Registry<Piece>(),
}
/** Default loadout for new authors. */
export const defaults: Record<Slot, string> = {
  cap: 'standard',
  outfit: 'street',
  shoes: 'trainers',
  reaction: 'steady',
  dance: 'stride',
}
/** Theme of the local author's city, stamped on new recordings. Set after registering a theme. */
export const home = { theme: 'kyiv-day' }
for (const slot of Object.keys(defaults) as Slot[]) content.cosmetics.register({ slot, id: defaults[slot] })
// Photo looks are separate chunks, downloaded only on the medium and high tiers.
content.characters.register({
  id: 'runner',
  jacket: 0x36bdfc,
  pants: 0x20244c,
  hat: 0xff338c,
  pixel: false,
  photo: () => import('./skins/people').then((m) => m.runner()),
})
content.characters.register({
  id: 'chaser',
  jacket: 0x778451,
  pants: 0x465138,
  hat: 0x58683f,
  pixel: true,
  photo: () => import('./skins/people').then((m) => m.chaser()),
})
for (const [id, color] of [
  ['leather', 0x2c3038],
  ['cap', 0xb4a08a],
  ['navy', 0x222b3c],
] as const)
  content.obstacles.register({ id, color, kind: 'officer' })
for (const [id, color] of [
  ['scarf', 0x3a4c4c],
  ['beret', 0x6e4e40],
  ['trench', 0xc8b296],
  ['puffer', 0xbc2c3c],
] as const)
  content.obstacles.register({ id, color, kind: 'pedestrian' })
content.obstacles.register({ id: 'bundle', kind: 'cash', color: 0x72be75 })
// Rules 9 pickups (city-9): a shield and a magnet for the runner, a radio tip for the chaser. One colour each.
content.obstacles.register({ id: 'shield', kind: 'power', for: 'runner', color: 0x3fa9ff })
content.obstacles.register({ id: 'magnet', kind: 'power', for: 'runner', color: 0xff4a3d })
content.obstacles.register({ id: 'radio', kind: 'power', for: 'chaser', color: 0xffc928 })
// Rules 9 hazards (city-9): a generic electric kick scooter (no brand) and a roadworks barrier. One colour each.
content.obstacles.register({ id: 'scooter', kind: 'scooter', color: 0x3c4250 })
content.obstacles.register({ id: 'roadworks', kind: 'works', color: 0xe8a317 })
content.themes.register({
  id: 'kyiv-day',
  cityId: 'kyiv',
  name: { uk: 'Київ', en: 'Kyiv' },
  palette: { sky: 0x65ccff, road: 0x657298, leaves: 0x69bb47 },
  buildings: [0xffcd85, 0xf29778, 0x77cabc, 0xffdb9c, 0x93afd9],
  props: ['trees', 'flags', 'lights'],
  photo: () => import('./skins/kyiv').then((m) => m.load()),
})
content.obstacles.register({id:'car',kind:'car',color:0x187599})
// Van ambush (city-4): officers in the chaser's pixel-pattern uniform, and background runners in hoodies (some in
// pixel-pattern clothes). Background runners are drawn only; they never enter the simulation.
content.obstacles.register({ id: 'pixel', kind: 'officer', color: 0x778451 })
content.obstacles.register({ id: 'hoodie', kind: 'runner', color: 0x4a5566 })
content.obstacles.register({ id: 'hoodie-pixel', kind: 'runner', color: 0x778451 })
// Music (src/audio/music, game/ASSETS.md): CC0 and public-domain Standard MIDI Files. Pieces sharing a use take turns.
content.music.register({ id: 'frantic-boss-battle', uses: ['chase'], file: new URL('./audio/music/frantic-boss-battle.mid', import.meta.url).href })
content.music.register({ id: 'mine-all-mine', uses: ['chase'], file: new URL('./audio/music/mine-all-mine.mid', import.meta.url).href })
content.music.register({ id: 'movin-on', uses: ['chase'], file: new URL('./audio/music/movin-on.mid', import.meta.url).href })
content.music.register({ id: 'maybe', uses: ['chase'], file: new URL('./audio/music/maybe.mid', import.meta.url).href })
content.music.register({ id: 'lighthearted-battle-theme', uses: ['chase'], file: new URL('./audio/music/lighthearted-battle-theme.mid', import.meta.url).href })
// Public-domain piano pieces (Mutopia editions), cut to an opening plus a section that loops (seconds, see Piece.loop).
// Grieg: bars 25-64 of the original; the 154 bpm bars 49-64 repeat. Mozart: the A minor theme once, then the A major
// alla turca episode (to the return of the theme) repeats.
content.music.register({
  id: 'grieg-hall-of-the-mountain-king',
  uses: ['chase'],
  file: new URL('./audio/music/grieg-hall-of-the-mountain-king.mid', import.meta.url).href,
  loop: { start: 41.739072, end: 66.674112 },
})
content.music.register({
  id: 'mozart-rondo-alla-turca',
  uses: ['chase'],
  file: new URL('./audio/music/mozart-rondo-alla-turca.mid', import.meta.url).href,
  loop: { start: 48, end: 128 },
})
content.music.register({ id: 'do-you-remember', uses: ['menu', 'result'], file: new URL('./audio/music/do-you-remember.mid', import.meta.url).href })
content.music.register({ id: 'ukr-oi-khodyt-son', uses: ['menu', 'result'], file: new URL('./audio/music/ukr-oi-khodyt-son.mid', import.meta.url).href })
