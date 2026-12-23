import { validateLut, type Lut } from '../types/lut'

/**
 * Decodes a standard HaldCLUT PNG (RawTherapee / Darktable / G'MIC / fujiLUT format)
 * into a WebGL2-ready 3D LUT (max 64^3).
 *
 * HaldCLUT geometry:
 *   level L -> cube size N = L^2, image dimensions W = H = L^3.
 *   Common levels:
 *     L = 4  -> 64×64     (16³ LUT)
 *     L = 6  -> 216×216   (36³ LUT)
 *     L = 8  -> 512×512   (64³ LUT — RawTherapee standard)
 *     L = 12 -> 1728×1728 (144³ LUT, resampled cleanly to 64³)
 *     L = 16 -> 4096×4096 (256³ LUT, resampled cleanly to 64³)
 */
export function parseHaldClutBitmap(bitmap: ImageBitmap, title: string): Lut {
  const w = bitmap.width
  const h = bitmap.height
  if (w !== h || w < 64) {
    throw new Error('Tệp HaldCLUT không hợp lệ: ảnh phải là hình vuông (ví dụ 512×512 cho Level 8).')
  }

  const level = Math.round(Math.cbrt(w))
  if (level * level * level !== w || level < 4 || level > 16) {
    throw new Error(
      `Kích thước ${w}×${h} không khớp chuẩn HaldCLUT (cần 64×64, 216×216, 512×512, 1728×1728 hoặc 4096×4096).`,
    )
  }

  const srcSize = level * level // N = L^2
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Không khởi tạo được bộ đọc điểm ảnh HaldCLUT.')
  ctx.drawImage(bitmap, 0, 0)
  const rgba = ctx.getImageData(0, 0, w, h).data

  // Cap at 64^3 so GPU texture upload stays fast & portable on all Windows drivers
  const outSize = Math.min(srcSize, 64)
  const data = new Array<number>(outSize * outSize * outSize * 3)

  let outIdx = 0
  for (let b = 0; b < outSize; b++) {
    const sb = outSize === srcSize ? b : Math.round((b * (srcSize - 1)) / (outSize - 1))
    for (let g = 0; g < outSize; g++) {
      const sg = outSize === srcSize ? g : Math.round((g * (srcSize - 1)) / (outSize - 1))
      for (let r = 0; r < outSize; r++) {
        const sr = outSize === srcSize ? r : Math.round((r * (srcSize - 1)) / (outSize - 1))
        // Standard HaldCLUT linear index: r + g * N + b * N * N
        const linear = sr + sg * srcSize + sb * srcSize * srcSize
        const px = linear % w
        const py = Math.floor(linear / w)
        const off = (py * w + px) * 4
        data[outIdx++] = rgba[off] / 255
        data[outIdx++] = rgba[off + 1] / 255
        data[outIdx++] = rgba[off + 2] / 255
      }
    }
  }

  return validateLut({
    id: `hald-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.replace(/\.png$/i, ''),
    size: outSize,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
    amount: 1,
    data,
  })
}
