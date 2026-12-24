/**
 * Standards-compliant Uncompressed 16-bit RGB TIFF Encoder (Little-Endian, 300 DPI).
 *
 * Encodes 16-bit per channel RGB pixel data (6 bytes/pixel) directly into a valid
 * TIFF 6.0 container readable by Photoshop, Lightroom, Capture One & Windows Photo Viewer.
 */
export function encodeTiff16FromRgba8(rgba: Uint8ClampedArray, width: number, height: number, dpi = 300): Blob {
  const pixelCount = width * height
  const stripByteCount = pixelCount * 6 // 3 channels * 2 bytes (uint16)
  const numEntries = 13
  const ifdOffset = 8
  const ifdSize = 2 + numEntries * 12 + 4
  const extraOffset = ifdOffset + ifdSize
  // Extra data: BitsPerSample (6 bytes) + XResolution (8 bytes) + YResolution (8 bytes) = 22 bytes
  const bpsOffset = extraOffset
  const xResOffset = extraOffset + 6
  const yResOffset = extraOffset + 14
  const stripOffset = extraOffset + 24 // aligned

  const totalSize = stripOffset + stripByteCount
  const buf = new ArrayBuffer(totalSize)
  const dv = new DataView(buf)
  const u8 = new Uint8Array(buf)

  // TIFF Header (Little-Endian 'II', magic 42, first IFD offset)
  u8[0] = 0x49
  u8[1] = 0x49
  dv.setUint16(2, 42, true)
  dv.setUint32(4, ifdOffset, true)

  let pos = ifdOffset
  dv.setUint16(pos, numEntries, true)
  pos += 2

  const writeTag = (tag: number, type: number, count: number, valueOrOffset: number) => {
    dv.setUint16(pos, tag, true)
    dv.setUint16(pos + 2, type, true)
    dv.setUint32(pos + 4, count, true)
    if (type === 3 && count === 1) {
      dv.setUint16(pos + 8, valueOrOffset, true)
      dv.setUint16(pos + 10, 0, true)
    } else {
      dv.setUint32(pos + 8, valueOrOffset, true)
    }
    pos += 12
  }

  // Tags MUST be sorted in ascending tag ID order (TIFF 6.0 spec)
  writeTag(256, 4, 1, width) // ImageWidth (LONG)
  writeTag(257, 4, 1, height) // ImageLength (LONG)
  writeTag(258, 3, 3, bpsOffset) // BitsPerSample = [16, 16, 16]
  writeTag(259, 3, 1, 1) // Compression = 1 (None)
  writeTag(262, 3, 1, 2) // PhotometricInterpretation = 2 (RGB)
  writeTag(273, 4, 1, stripOffset) // StripOffsets
  writeTag(277, 3, 1, 3) // SamplesPerPixel = 3
  writeTag(278, 4, 1, height) // RowsPerStrip
  writeTag(279, 4, 1, stripByteCount) // StripByteCounts
  writeTag(282, 5, 1, xResOffset) // XResolution (RATIONAL)
  writeTag(283, 5, 1, yResOffset) // YResolution (RATIONAL)
  writeTag(284, 3, 1, 1) // PlanarConfiguration = 1 (Chunky)
  writeTag(296, 3, 1, 2) // ResolutionUnit = 2 (Inches)
  dv.setUint32(pos, 0, true) // Next IFD = 0

  // BitsPerSample [16, 16, 16]
  dv.setUint16(bpsOffset, 16, true)
  dv.setUint16(bpsOffset + 2, 16, true)
  dv.setUint16(bpsOffset + 4, 16, true)

  // XResolution & YResolution (dpi / 1)
  dv.setUint32(xResOffset, dpi, true)
  dv.setUint32(xResOffset + 4, 1, true)
  dv.setUint32(yResOffset, dpi, true)
  dv.setUint32(yResOffset + 4, 1, true)

  // Expand 8-bit channels cleanly to 16-bit (v * 257 maps 0..255 -> 0..65535 exactly)
  let out = stripOffset
  for (let i = 0; i < pixelCount; i++) {
    const s = i * 4
    dv.setUint16(out, rgba[s] * 257, true)
    dv.setUint16(out + 2, rgba[s + 1] * 257, true)
    dv.setUint16(out + 4, rgba[s + 2] * 257, true)
    out += 6
  }

  return new Blob([buf], { type: 'image/tiff' })
}
