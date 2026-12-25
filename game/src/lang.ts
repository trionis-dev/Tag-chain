import type { Lang } from './strings'
/** Where the language chosen in the menu is kept: 'uk' or 'en'. */
export const langKey = 'tag-chain.lang.v1'
/** The language to start in: the chosen one, else Ukrainian for a browser in Ukrainian and English for any other. */
export function readLang(storage: Pick<Storage, 'getItem'> | undefined, browser: string): Lang {
  try {
    const kept = storage?.getItem(langKey)
    if (kept === 'uk' || kept === 'en') return kept
  } catch {}
  return browser.startsWith('uk') ? 'uk' : 'en'
}
/** Keep the chosen language for the next visit. Without storage it lasts as long as the page. */
export function writeLang(storage: Pick<Storage, 'setItem'> | undefined, lang: Lang) {
  try {
    storage?.setItem(langKey, lang)
  } catch {}
}
