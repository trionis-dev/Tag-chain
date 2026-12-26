import { strings } from './strings'
import { cobalt } from './cobalt'
import { Registry, type Character, type Cosmetic, type MapTheme, type Obstacle, type Piece } from './registry'
import type { Role, Slot } from './types'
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
// Clothes that goals open (goals.ts, wardrobe.ts). A recording names what its author wore, so an id stays once released.
for (const [role, slot, id, tint, fade] of [
  ['runner', 'outfit', 'green', 0x2f9e57],
  ['runner', 'outfit', 'red', 0xc93434],
  ['runner', 'outfit', 'violet', 0x7d4bc4],
  ['runner', 'outfit', 'black', 0x2c2f38],
  ['runner', 'cap', 'sun', 0xf2c21a],
  ['runner', 'cap', 'dark', 0x25272e],
  ['runner', 'cap', 'orange', 0xf0742a],
  ['runner', 'outfit', 'sea', 0x1fa3a3],
  ['runner', 'cap', 'snow', 0xeef0f4],
  ['runner', 'outfit', 'wine', 0x8a2342],
  ['runner', 'outfit', 'cream', 0xe9dcc0],
  ['runner', 'cap', 'mint', 0x5fd3a8],
  ['runner', 'outfit', 'denim', 0x33507f],
  ['runner', 'outfit', 'rose', 0xe884a8],
  // The only one in two colours: the sky at dawn.
  ['runner', 'outfit', 'dawn', 0xffa62e, 0xd8407e],
  ['chaser', 'outfit', 'night', 0x44557a],
  ['chaser', 'outfit', 'sand', 0xb9a072],
  ['chaser', 'outfit', 'winter', 0xd8dee4],
  ['chaser', 'outfit', 'forest', 0x254f38],
  ['chaser', 'outfit', 'brick', 0x743a2e],
  ['chaser', 'outfit', 'coal', 0x33363d],
  ['chaser', 'outfit', 'plum', 0x4d3757],
] as [Role, Slot, string, number, number?][])
  content.cosmetics.register({ role, slot, id, tint, fade })
content.cosmetics.register(cobalt)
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
// From city-24: a coffee to go for the runner, a whistle for the chaser. Each fills its role's meter.
content.obstacles.register({ id: 'coffee', kind: 'power', for: 'runner', color: 0xff9a3d })
content.obstacles.register({ id: 'whistle', kind: 'power', for: 'chaser', color: 0xffc928 })
// Street extras (city-13): an unbranded kick scooter and a road works barrier. Both block both roles.
content.obstacles.register({ id: 'scooter', kind: 'scooter', color: 0x23b8a6 })
content.obstacles.register({ id: 'works', kind: 'works', color: 0xe8452c })
content.themes.register({
  id: 'kyiv-day',
  cityId: 'kyiv',
  name: { uk: 'Київ', en: 'Kyiv' },
  palette: { sky: 0x65ccff, road: 0x657298, leaves: 0x69bb47 },
  buildings: [0xffcd85, 0xf29778, 0x77cabc, 0xffdb9c, 0x93afd9],
  props: ['trees', 'flags', 'lights'],
  photo: () => import('./skins/kyiv').then((m) => m.load()),
})
content.themes.register({
  id: 'lviv-day',
  cityId: 'lviv',
  name: { uk: 'Львів', en: 'Lviv' },
  palette: { sky: 0x74c4f2, road: 0x6a6764, leaves: 0x5fa548 },
  buildings: [0xe9c98f, 0xd9a48a, 0xb9c9a6, 0xe8dcc0, 0xc9b6a8],
  props: ['trees', 'flags', 'lights'],
  photo: () => import('./skins/lviv').then((m) => m.load()),
  city: () => import('./cities/lviv').then((m) => m.lviv),
})
content.themes.register({
  id: 'tisza-day',
  cityId: 'tisza',
  name: { uk: strings.uk.tisza, en: strings.en.tisza },
  palette: { sky: 0x8dd3f2, road: 0x318e95, leaves: 0x518550 },
  buildings: [0xd7c893],
  props: ['trees'],
  city: () => import('./cities/tisza').then(m => m.tisza),
})
/** Where the menu keeps the chosen city. */
const cityKey = 'tag-chain.city.v1'
/** Take over the city chosen earlier, if it still exists; new players start in Kyiv. */
export function readCity(storage: Pick<Storage, 'getItem'>) {
  try {
    const id = storage.getItem(cityKey)
    if (id && content.themes.all().some((t) => t.id === id)) home.theme = id
  } catch {}
}
/** Keep the chosen city for the next visit. */
export function writeCity(storage: Pick<Storage, 'setItem'>) {
  try {
    storage.setItem(cityKey, home.theme)
  } catch {}
}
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
