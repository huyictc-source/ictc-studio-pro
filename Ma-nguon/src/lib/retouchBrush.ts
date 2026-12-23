/**
 * Local Studio Retouch Brush Engine (Lumato AI / Evoto style).
 *
 * Two specialized non-destructive canvas tools:
 *  1. `applySpotHeal`: Removes acne, pimples, moles, dust and blemishes by
 *     interpolating clean skin from an outer perimeter ring and blending
 *     subtle local skin micro-texture so healed spots never look blurry/flat.
 *  2. `applyDewrinkle`: Edge-preserving bilateral low-frequency smoothing
 *     that irons out garment creases (vest, áo dài, wedding dress) and smooths
 *     studio backdrop folds while preserving sharp seams and outlines.
 */

export type RetouchTool = 'heal' | 'dewrinkle' | 'stray-hair'

/**
 * Radial perimeter-matched Spot Healing dab at `(cx, cy)` with pixel `radius`.
 */
export function applySpotHeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strength = 0.92,
): void {
  const r = Math.max(4, Math.round(radius))
  const pad = Math.max(6, Math.round(r * 0.65))
  const bx = Math.max(0, Math.floor(cx - r - pad))
  const by = Math.max(0, Math.floor(cy - r - pad))
  const bw = Math.min(ctx.canvas.width - bx, Math.ceil(cx + r + pad) - bx)
  const bh = Math.min(ctx.canvas.height - by, Math.ceil(cy + r + pad) - by)
  if (bw <= 4 || bh <= 4) return

  const img = ctx.getImageData(bx, by, bw, bh)
  const src = new Uint8ClampedArray(img.data)
  const dst = img.data

  const lcx = cx - bx
  const lcy = cy - by
  const innerR = r * 1.05
  const outerR = r + pad

  // Collect clean ring pixels just outside the blemish
  const ringPts: { x: number; y: number; r: number; g: number; b: number }[] = []
  const ringStep = Math.max(1, Math.floor(r / 6))
  for (let y = 0; y < bh; y += ringStep) {
    for (let x = 0; x < bw; x += ringStep) {
      const dist = Math.hypot(x - lcx, y - lcy)
      if (dist >= innerR && dist <= outerR) {
        const idx = (y * bw + x) * 4
        ringPts.push({ x, y, r: src[idx], g: src[idx + 1], b: src[idx + 2] })
      }
    }
  }
  if (ringPts.length < 4) return

  // Compute ring mean & micro-variance for realistic skin grain matching
  let meanR = 0
  let meanG = 0
  let meanB = 0
  for (const pt of ringPts) {
    meanR += pt.r
    meanG += pt.g
    meanB += pt.b
  }
  meanR /= ringPts.length
  meanG /= ringPts.length
  meanB /= ringPts.length

  // Inverse-distance weighted interpolation from the surrounding ring
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const dist = Math.hypot(x - lcx, y - lcy)
      if (dist >= r) continue

      const norm = dist / r
      // Smooth cosine falloff: full heal at center, feather at rim
      const falloff = 0.5 * (1 + Math.cos(norm * Math.PI))
      const alpha = falloff * strength

      let wSum = 0
      let accR = 0
      let accG = 0
      let accB = 0
      for (const pt of ringPts) {
        const dx = x - pt.x
        const dy = y - pt.y
        const w = 1 / (dx * dx + dy * dy + 12)
        wSum += w
        accR += pt.r * w
        accG += pt.g * w
        accB += pt.b * w
      }

      const estR = accR / wSum
      const estG = accG / wSum
      const estB = accB / wSum

      // Transfer fine high-frequency texture from a mirrored ring sample so
      // healed skin keeps natural pore structure instead of looking airbrushed.
      const sx = Math.max(0, Math.min(bw - 1, Math.round(x + r * 1.15)))
      const sy = Math.max(0, Math.min(bh - 1, Math.round(y)))
      const sIdx = (sy * bw + sx) * 4
      const texR = (src[sIdx] - meanR) * 0.28
      const texG = (src[sIdx + 1] - meanG) * 0.28
      const texB = (src[sIdx + 2] - meanB) * 0.28

      const idx = (y * bw + x) * 4
      const targetR = Math.max(0, Math.min(255, estR + texR))
      const targetG = Math.max(0, Math.min(255, estG + texG))
      const targetB = Math.max(0, Math.min(255, estB + texB))

      dst[idx] = Math.round(src[idx] * (1 - alpha) + targetR * alpha)
      dst[idx + 1] = Math.round(src[idx + 1] * (1 - alpha) + targetG * alpha)
      dst[idx + 2] = Math.round(src[idx + 2] * (1 - alpha) + targetB * alpha)
    }
  }

  ctx.putImageData(img, bx, by)
}

/**
 * Edge-preserving bilateral de-wrinkle / backdrop smoothing stroke.
 * Flattens fabric creases and backdrop uneven shadows without blurring hard outlines.
 */
export function applyDewrinkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strength = 0.65,
): void {
  const r = Math.max(8, Math.round(radius))
  const kernelR = Math.max(3, Math.min(10, Math.round(r * 0.35)))
  const bx = Math.max(0, Math.floor(cx - r - kernelR))
  const by = Math.max(0, Math.floor(cy - r - kernelR))
  const bw = Math.min(ctx.canvas.width - bx, Math.ceil(cx + r + kernelR) - bx)
  const bh = Math.min(ctx.canvas.height - by, Math.ceil(cy + r + kernelR) - by)
  if (bw <= 4 || bh <= 4) return

  const img = ctx.getImageData(bx, by, bw, bh)
  const src = new Uint8ClampedArray(img.data)
  const dst = img.data

  const lcx = cx - bx
  const lcy = cy - by
  const sigmaColor = 32 // Protects garment seams & collars while smoothing creases
  const invColor2 = 1 / (2 * sigmaColor * sigmaColor)
  const step = kernelR > 5 ? 2 : 1

  for (let y = kernelR; y < bh - kernelR; y++) {
    for (let x = kernelR; x < bw - kernelR; x++) {
      const dist = Math.hypot(x - lcx, y - lcy)
      if (dist >= r) continue

      const idx = (y * bw + x) * 4
      const cR = src[idx]
      const cG = src[idx + 1]
      const cB = src[idx + 2]

      let wSum = 0
      let sumR = 0
      let sumG = 0
      let sumB = 0

      for (let ky = -kernelR; ky <= kernelR; ky += step) {
        const row = (y + ky) * bw
        for (let kx = -kernelR; kx <= kernelR; kx += step) {
          const nIdx = (row + x + kx) * 4
          const dR = src[nIdx] - cR
          const dG = src[nIdx + 1] - cG
          const dB = src[nIdx + 2] - cB
          const cDist2 = 0.3 * dR * dR + 0.59 * dG * dG + 0.11 * dB * dB
          const w = Math.exp(-cDist2 * invColor2)
          wSum += w
          sumR += src[nIdx] * w
          sumG += src[nIdx + 1] * w
          sumB += src[nIdx + 2] * w
        }
      }

      const falloff = 0.5 * (1 + Math.cos((dist / r) * Math.PI))
      const alpha = falloff * strength

      dst[idx] = Math.round(cR * (1 - alpha) + (sumR / wSum) * alpha)
      dst[idx + 1] = Math.round(cG * (1 - alpha) + (sumG / wSum) * alpha)
      dst[idx + 2] = Math.round(cB * (1 - alpha) + (sumB / wSum) * alpha)
    }
  }

  ctx.putImageData(img, bx, by)
}

/**
 * Stray Hair Cleanup Brush (Evoto-style flyaway hair suppressor).
 * Detects thin dark/outlier hair strands against lighter skin or studio backdrops
 * and replaces only those thin filament pixels with the local upper-percentile
 * background/skin color, keeping solid edges intact.
 */
export function applyStrayHairCleanup(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strength = 0.85,
): void {
  const r = Math.max(8, Math.round(radius))
  const pad = 4
  const bx = Math.max(0, Math.floor(cx - r - pad))
  const by = Math.max(0, Math.floor(cy - r - pad))
  const bw = Math.min(ctx.canvas.width - bx, Math.ceil(cx + r + pad) - bx)
  const bh = Math.min(ctx.canvas.height - by, Math.ceil(cy + r + pad) - by)
  if (bw <= 8 || bh <= 8) return

  const img = ctx.getImageData(bx, by, bw, bh)
  const src = new Uint8ClampedArray(img.data)
  const dst = img.data
  const lcx = cx - bx
  const lcy = cy - by

  const offsets = [
    [-3, -3], [0, -3], [3, -3],
    [-3, 0], [3, 0],
    [-3, 3], [0, 3], [3, 3],
  ]

  for (let y = 3; y < bh - 3; y++) {
    for (let x = 3; x < bw - 3; x++) {
      const dist = Math.hypot(x - lcx, y - lcy)
      if (dist >= r) continue

      const idx = (y * bw + x) * 4
      const cR = src[idx], cG = src[idx + 1], cB = src[idx + 2]
      const cLum = 0.299 * cR + 0.587 * cG + 0.114 * cB

      // Sample surrounding ring; pick top-50% brightest (clean backdrop/skin)
      const samples: { l: number; r: number; g: number; b: number }[] = []
      for (const [ox, oy] of offsets) {
        const ni = ((y + oy) * bw + (x + ox)) * 4
        const nr = src[ni], ng = src[ni + 1], nb = src[ni + 2]
        samples.push({ l: 0.299 * nr + 0.587 * ng + 0.114 * nb, r: nr, g: ng, b: nb })
      }
      samples.sort((a, b) => b.l - a.l)
      const top = samples.slice(0, 4)
      const bgR = top.reduce((s, p) => s + p.r, 0) / 4
      const bgG = top.reduce((s, p) => s + p.g, 0) / 4
      const bgB = top.reduce((s, p) => s + p.b, 0) / 4
      const bgLum = top.reduce((s, p) => s + p.l, 0) / 4

      // Only suppress thin strands noticeably darker than local skin/backdrop
      const diff = bgLum - cLum
      if (diff < 10) continue
      const strandWeight = Math.min(1, (diff - 10) / 36)
      const falloff = 0.5 * (1 + Math.cos((dist / r) * Math.PI))
      const alpha = falloff * strength * strandWeight

      dst[idx] = Math.round(cR * (1 - alpha) + bgR * alpha)
      dst[idx + 1] = Math.round(cG * (1 - alpha) + bgG * alpha)
      dst[idx + 2] = Math.round(cB * (1 - alpha) + bgB * alpha)
    }
  }

  ctx.putImageData(img, bx, by)
}
