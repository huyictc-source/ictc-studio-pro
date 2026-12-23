/**
 * Instant Camera RAW Preview Extractor (LightCraft-style instant RAW ingestion).
 *
 * Supports Canon (.CR2, .CR3), Sony (.ARW), Nikon (.NEF), Fujifilm (.RAF),
 * Leica/Adobe (.DNG), Olympus (.ORF), Panasonic (.RW2), Pentax (.PEF), Samsung (.SRW).
 *
 * Extracts the largest embedded full-resolution JPEG preview directly from the
 * RAW container in pure TypeScript (< 100ms, 100% offline, zero external binaries).
 */

export const RAW_EXTENSIONS = /\.(cr2|cr3|nef|arw|dng|raf|orf|rw2|pef|srw)$/i

export function isRawFile(name: string, mime = ''): boolean {
  if (RAW_EXTENSIONS.test(name)) return true
  return /^image\/x-(canon|nikon|sony|adobe|fuji|olympus|panasonic|pentax|dcraw)/i.test(mime)
}

/**
 * Scans the binary RAW container for embedded JPEG streams (SOI 0xFFD8FF .. EOI 0xFFD9)
 * and returns the largest valid full-resolution JPEG preview as a Blob.
 */
export async function extractRawPreviewBlob(blob: Blob): Promise<Blob> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  const len = buf.length
  let bestStart = -1
  let bestEnd = -1
  let bestLen = 0

  let i = 0
  while (i < len - 4) {
    // Look for JPEG SOI followed by APP0/APP1/DQT/DHT/SOF marker (0xFF 0xD8 0xFF 0xE0..0xFE)
    if (
      buf[i] === 0xff &&
      buf[i + 1] === 0xd8 &&
      buf[i + 2] === 0xff &&
      (buf[i + 3] === 0xe0 ||
        buf[i + 3] === 0xe1 ||
        buf[i + 3] === 0xdb ||
        buf[i + 3] === 0xc0 ||
        buf[i + 3] === 0xc4)
    ) {
      // Walk JPEG markers cleanly to find the true matching EOI (0xFF 0xD9)
      let pos = i + 2
      let valid = true
      let foundEoi = -1

      while (pos < len - 1) {
        if (buf[pos] !== 0xff) {
          valid = false
          break
        }
        while (pos < len && buf[pos] === 0xff) pos++
        if (pos >= len) break
        const marker = buf[pos++]

        if (marker === 0xd9) {
          foundEoi = pos
          break
        }
        // Standalone markers with no length field
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue

        if (pos + 2 > len) {
          valid = false
          break
        }
        const segLen = (buf[pos] << 8) | buf[pos + 1]
        if (segLen < 2 || pos + segLen > len) {
          valid = false
          break
        }
        pos += segLen

        // Start of Scan (0xDA): scan entropy-coded data until non-stuffed 0xFFD9
        if (marker === 0xda) {
          while (pos < len - 1) {
            if (buf[pos] === 0xff) {
              const next = buf[pos + 1]
              if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
                pos += 2
                continue
              }
              if (next === 0xd9) {
                foundEoi = pos + 2
                break
              }
              if (next === 0xff) {
                pos++
                continue
              }
              // Another marker inside/after scan
              break
            }
            pos++
          }
          if (foundEoi > 0) break
        }
      }

      if (valid && foundEoi > i) {
        const size = foundEoi - i
        if (size > bestLen) {
          bestLen = size
          bestStart = i
          bestEnd = foundEoi
        }
        i = foundEoi
        continue
      }
    }
    i++
  }

  if (bestStart < 0 || bestLen < 4096) {
    throw new Error(
      'Không tìm thấy ảnh xem trước chất lượng cao trong tệp RAW này. Hãy thử chuyển sang DNG hoặc JPEG/PNG.',
    )
  }

  return new Blob([buf.subarray(bestStart, bestEnd)], { type: 'image/jpeg' })
}
