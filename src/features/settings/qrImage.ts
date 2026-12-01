import { isQrImage } from '../../storage/schema'

/**
 * Turns a picture of my bank QR into a PNG data URL that fits in storage.
 * Shrunk step by step, never below a size a phone camera can still read.
 * Returns null when the file is not a picture or will not fit.
 */
export async function shrinkQrImage(file: File): Promise<string | null> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return null
  }
  for (const longest of [800, 640, 480]) {
    const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/png')
    if (isQrImage(url)) {
      bitmap.close()
      return url
    }
  }
  bitmap.close()
  return null
}
