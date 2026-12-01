// The receipt as a picture: made from what is on screen, then shared or saved.
import { toBlob } from 'html-to-image'
import { downloadBlob } from './download'

/**
 * `owlet-<title>-<date>.png`. Only Latin letters and digits of the title are
 * kept: some browsers drop the whole name when it has Thai in it.
 */
export function receiptFileName(title: string, date: string): string {
  const safe = title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return `owlet-${safe || 'bill'}-${date}.png`
}

/** Draws `node` as a PNG, twice as sharp as the screen, once the fonts are ready. */
export async function receiptImage(node: HTMLElement): Promise<Blob> {
  await document.fonts.ready
  const blob = await toBlob(node, { pixelRatio: 2, backgroundColor: '#FBF7F1' })
  if (!blob) throw new Error('no image')
  return blob
}

/**
 * Hands the picture to the phone's share sheet when it can take a file, and
 * otherwise saves it. Closing the share sheet is not a failure.
 */
export async function shareOrSaveImage(blob: Blob, fileName: string): Promise<'shared' | 'saved' | 'closed'> {
  const file = new File([blob], fileName, { type: 'image/png' })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'closed'
      // Some browsers refuse once the tap is too old; saving still works.
    }
  }
  downloadBlob(blob, fileName)
  return 'saved'
}
