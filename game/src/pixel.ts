/** Colours of the pixel-pattern uniform: the chaser, the van officers and pixel-clothed background runners. */
export const pixelColors = [0x414832, 0xa6a16c, 0x59613d, 0xc0b984] as const
/** The only insignia: the small blue-yellow sleeve patch (chaser and van officers). */
export const patchColors = [0x1374ea, 0xffd632] as const
/** Fixed square layout of the pattern on a panel: offsets in cells, one colour index each. */
export function pixelSquares(n: number) {
  return Array.from({ length: n }, (_, i) => ({ x: ((i * 7) % 5) - 2, y: ((i * 11) % 7) - 3, color: pixelColors[i % 4] }))
}
