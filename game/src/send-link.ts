/** Sending a challenge link: the phone's share sheet, else the clipboard, else a field to copy from by hand. */

/**
 * Copy a link in the tap that asked for it. Without clipboard access the link appears in a selected field after `below`,
 * ready to be copied by hand, and this resolves to false.
 */
async function copy(link: string, below: Element) {
  try {
    await navigator.clipboard.writeText(link)
    return true
  } catch {
    let field = below.parentElement!.querySelector<HTMLInputElement>('#link')
    if (!field) {
      field = document.createElement('input')
      field.id = 'link'
      field.readOnly = true
      below.after(field)
    }
    field.value = link
    field.focus({ preventScroll: true })
    field.select()
    try {
      if (!document.execCommand('copy')) return false
      field.remove()
      return true
    } catch {
      return false
    }
  }
}
/** On a phone the link goes to its share sheet with a line of text (null: shown, nothing more to say); elsewhere it is copied. */
export async function send(link: string, words: () => Promise<string> | string, below: Element) {
  if (matchMedia('(pointer:coarse)').matches && typeof navigator.share === 'function')
    try {
      const text = await words()
      await navigator.share({ text, url: link })
      return null
    } catch (error) {
      // Closed by the player: not a failure.
      if ((error as Error).name === 'AbortError') return null
    }
  return copy(link, below)
}
