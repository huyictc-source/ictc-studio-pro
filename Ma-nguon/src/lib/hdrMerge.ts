/**
 * True Multi-Exposure HDR Merge (Mertens Exposure Fusion, LightCraft-inspired).
 *
 * Combines 2..5 bracketed exposures (e.g. -2 EV, 0 EV, +2 EV) directly into a
 * natural, halo-free High Dynamic Range image without artificial tone-mapping
 * artifacts by computing per-pixel Contrast, Saturation & Well-Exposedness weights.
 */

export async function mergeHdrExposureFusion(bitmaps: ImageBitmap[]): Promise<Blob> {
  if (bitmaps.length < 2) {
    throw new Error('Cần ít nhất 2 ảnh chụp lệch sáng (ví dụ -2 EV / 0 EV / +2 EV) để ghép HDR.')
  }

  // Target dimensions match the first reference frame (capped at 4096px for safe RAM usage)
  const refW = bitmaps[0].width
  const refH = bitmaps[0].height
  const scale = Math.min(1, 4096 / Math.max(refW, refH, 1))
  const w = Math.max(1, Math.round(refW * scale))
  const h = Math.max(1, Math.round(refH * scale))
  const n = w * h

  const accR = new Float32Array(n)
  const accG = new Float32Array(n)
  const accB = new Float32Array(n)
  const accW = new Float32Array(n)

  const work = document.createElement('canvas')
  work.width = w
  work.height = h
  const ctx = work.getContext('2d', { willReadFrequently: true })!

  for (const bmp of bitmaps) {
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data

    const lum = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const p = i * 4
      lum[i] = (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255
    }

    for (let y = 0; y < h; y++) {
      const row = y * w
      const ym = Math.max(0, y - 1) * w
      const yp = Math.min(h - 1, y + 1) * w
      for (let x = 0; x < w; x++) {
        const i = row + x
        const p = i * 4
        const r = d[p] / 255
        const g = d[p + 1] / 255
        const b = d[p + 2] / 255

        // 1. Contrast weight (local Laplacian magnitude)
        const xm = Math.max(0, x - 1)
        const xp = Math.min(w - 1, x + 1)
        const contrast = Math.abs(
          4 * lum[i] - lum[row + xm] - lum[row + xp] - lum[ym + x] - lum[yp + x],
        )

        // 2. Saturation weight (RGB standard deviation)
        const mean = (r + g + b) / 3
        const sat = Math.sqrt(((r - mean) ** 2 + (g - mean) ** 2 + (b - mean) ** 2) / 3)

        // 3. Well-exposedness weight (Gaussian centered at 0.5, sigma = 0.22)
        const er = Math.exp(-0.5 * ((r - 0.5) / 0.22) ** 2)
        const eg = Math.exp(-0.5 * ((g - 0.5) / 0.22) ** 2)
        const eb = Math.exp(-0.5 * ((b - 0.5) / 0.22) ** 2)
        const exposed = er * eg * eb

        const weight = (contrast + 0.05) * (sat + 0.1) * (exposed + 1e-4) + 1e-6
        accR[i] += r * weight
        accG[i] += g * weight
        accB[i] += b * weight
        accW[i] += weight
      }
    }
  }

  const outImg = ctx.createImageData(w, h)
  const od = outImg.data
  for (let i = 0; i < n; i++) {
    const p = i * 4
    const inv = 1 / Math.max(1e-6, accW[i])
    od[p] = Math.max(0, Math.min(255, Math.round(accR[i] * inv * 255)))
    od[p + 1] = Math.max(0, Math.min(255, Math.round(accG[i] * inv * 255)))
    od[p + 2] = Math.max(0, Math.min(255, Math.round(accB[i] * inv * 255)))
    od[p + 3] = 255
  }
  ctx.putImageData(outImg, 0, 0)

  const blob = await new Promise<Blob>((resolve, reject) => {
    work.toBlob((b) => (b ? resolve(b) : reject(new Error('Không xuất được ảnh ghép HDR.'))), 'image/png')
  })
  work.width = 0
  work.height = 0
  return blob
}
