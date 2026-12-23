/**
 * Lightweight zero-dependency EXIF Metadata Reader (LightCraft-style camera readout).
 * Reads Make, Model, FocalLength, FNumber, ExposureTime, and ISO from JPEG APP1 EXIF.
 */

export interface ExifSummary {
  camera?: string
  focalLength?: string
  aperture?: string
  shutter?: string
  iso?: string
  formatted: string
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = ''
  const end = Math.min(view.byteLength, offset + length)
  for (let i = offset; i < end; i++) {
    const code = view.getUint8(i)
    if (code === 0) break
    out += String.fromCharCode(code)
  }
  return out.trim()
}

function readRational(view: DataView, offset: number, le: boolean): number | null {
  if (offset + 8 > view.byteLength) return null
  const num = view.getUint32(offset, le)
  const den = view.getUint32(offset + 4, le)
  return den === 0 ? null : num / den
}

export async function readExifSummary(blob: Blob): Promise<ExifSummary | null> {
  try {
    // Only scan the first 256 KB where EXIF APP1 headers always reside
    const slice = await blob.slice(0, 262144).arrayBuffer()
    const view = new DataView(slice)
    if (view.byteLength < 16 || view.getUint16(0) !== 0xffd8) return null

    let offset = 2
    let tiffStart = -1

    while (offset + 4 < view.byteLength) {
      if (view.getUint8(offset) !== 0xff) break
      const marker = view.getUint8(offset + 1)
      if (marker === 0xda || marker === 0xd9) break
      const segLen = view.getUint16(offset + 2)
      if (marker === 0xe1 && offset + 10 < view.byteLength) {
        if (readAscii(view, offset + 4, 4) === 'Exif') {
          tiffStart = offset + 10
          break
        }
      }
      if (segLen < 2) break
      offset += 2 + segLen
    }

    if (tiffStart < 0 || tiffStart + 8 > view.byteLength) return null
    const byteOrder = view.getUint16(tiffStart)
    const le = byteOrder === 0x4949
    if (!le && byteOrder !== 0x4d4d) return null

    const ifd0Offset = tiffStart + view.getUint32(tiffStart + 4, le)
    let make = ''
    let model = ''
    let exifIfdOffset = -1

    const scanIfd = (ifdPos: number, onTag: (tag: number, type: number, count: number, valOffset: number) => void) => {
      if (ifdPos < 0 || ifdPos + 2 > view.byteLength) return
      const entries = view.getUint16(ifdPos, le)
      for (let i = 0; i < entries; i++) {
        const entry = ifdPos + 2 + i * 12
        if (entry + 12 > view.byteLength) break
        const tag = view.getUint16(entry, le)
        const type = view.getUint16(entry + 2, le)
        const count = view.getUint32(entry + 4, le)
        const valField = entry + 8
        const typeSizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }
        const totalBytes = count * (typeSizes[type] ?? 1)
        const valOffset = totalBytes > 4 ? tiffStart + view.getUint32(valField, le) : valField
        onTag(tag, type, count, valOffset)
      }
    }

    scanIfd(ifd0Offset, (tag, _type, count, valOffset) => {
      if (tag === 0x010f) make = readAscii(view, valOffset, count)
      else if (tag === 0x0110) model = readAscii(view, valOffset, count)
      else if (tag === 0x8769 && valOffset + 4 <= view.byteLength) {
        exifIfdOffset = tiffStart + view.getUint32(valOffset, le)
      }
    })

    const parsed: {
      exposureTime: number | null
      fNumber: number | null
      iso: number | null
      focalLength: number | null
    } = {
      exposureTime: null,
      fNumber: null,
      iso: null,
      focalLength: null,
    }

    if (exifIfdOffset > 0) {
      scanIfd(exifIfdOffset, (tag, type, _count, valOffset) => {
        if (tag === 0x829a) parsed.exposureTime = readRational(view, valOffset, le)
        else if (tag === 0x829d) parsed.fNumber = readRational(view, valOffset, le)
        else if (tag === 0x8827 && valOffset + 2 <= view.byteLength) {
          parsed.iso = type === 3 ? view.getUint16(valOffset, le) : view.getUint32(valOffset, le)
        } else if (tag === 0x920a) parsed.focalLength = readRational(view, valOffset, le)
      })
    }

    const camera = model
      ? model.toLowerCase().startsWith(make.toLowerCase())
        ? model
        : `${make} ${model}`.trim()
      : make || undefined

    const focalStr = parsed.focalLength !== null ? `${Math.round(parsed.focalLength)}mm` : undefined
    const apStr = parsed.fNumber !== null ? `f/${Number(parsed.fNumber.toFixed(1))}` : undefined
    const shutStr =
      parsed.exposureTime !== null
        ? parsed.exposureTime >= 1
          ? `${Number(parsed.exposureTime.toFixed(1))}s`
          : `1/${Math.round(1 / parsed.exposureTime)}s`
        : undefined
    const isoStr = parsed.iso !== null ? `ISO ${parsed.iso}` : undefined

    const parts = [camera, focalStr, apStr, shutStr, isoStr].filter(Boolean)
    if (parts.length === 0) return null

    return {
      camera,
      focalLength: focalStr,
      aperture: apStr,
      shutter: shutStr,
      iso: isoStr,
      formatted: parts.join(' · '),
    }
  } catch {
    return null
  }
}
