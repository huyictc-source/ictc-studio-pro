/**
 * Body Shaping & Leg Elongation Engine (100% local Canvas2D bilinear warp).
 *
 * Two studio tools:
 *  1. `renderLegStretch`: Smoothly stretches the vertical band [topFrac, bottomFrac]
 *     (hips to ankles) by up to +25% while keeping head, face and torso 100% untouched.
 *  2. `applyLiquifyPush`: Interactive smooth bilinear Liquify push brush for waist
 *     slimming, shoulder/arm sculpting, and hair volume adjustment.
 */

export function renderLegStretch(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  topFrac: number,
  bottomFrac: number,
  stretchPct: number, // 0..25
): void {
  const w = source.width
  const h = source.height
  const t0 = Math.max(0.1, Math.min(0.85, Math.min(topFrac, bottomFrac)))
  const t1 = Math.max(t0 + 0.08, Math.min(0.98, Math.max(topFrac, bottomFrac)))

  const bandSrcH = Math.round((t1 - t0) * h)
  const extraH = Math.round(bandSrcH * (Math.max(0, stretchPct) / 100))
  const outH = h + extraH

  target.width = w
  target.height = outH
  const ctx = target.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const yTop = Math.round(t0 * h)
  const yBot = Math.round(t1 * h)
  const botH = h - yBot

  // 1. Upper body (0 -> yTop): 100% untouched
  if (yTop > 0) {
    ctx.drawImage(source, 0, 0, w, yTop, 0, 0, w, yTop)
  }
  // 2. Stretched leg band (yTop -> yBot) -> (yTop -> yTop + bandSrcH + extraH)
  ctx.drawImage(source, 0, yTop, w, yBot - yTop, 0, yTop, w, yBot - yTop + extraH)
  // 3. Feet / lower ground (yBot -> h): 100% untouched
  if (botH > 0) {
    ctx.drawImage(source, 0, yBot, w, botH, 0, yBot + extraH, w, botH)
  }
}

/**
 * Interactive bilinear Liquify Push stroke from (x0, y0) to (x1, y1).
 */
export function applyLiquifyPush(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  strength = 0.5,
): void {
  const r = Math.max(12, Math.round(radius))
  const dx = x1 - x0
  const dy = y1 - y0
  if (Math.hypot(dx, dy) < 0.5) return

  const pad = Math.ceil(Math.hypot(dx, dy)) + 4
  const bx = Math.max(0, Math.floor(Math.min(x0, x1) - r - pad))
  const by = Math.max(0, Math.floor(Math.min(y0, y1) - r - pad))
  const bw = Math.min(ctx.canvas.width - bx, Math.ceil(Math.max(x0, x1) + r + pad) - bx)
  const bh = Math.min(ctx.canvas.height - by, Math.ceil(Math.max(y0, y1) + r + pad) - by)
  if (bw <= 4 || bh <= 4) return

  const img = ctx.getImageData(bx, by, bw, bh)
  const src = new Uint8ClampedArray(img.data)
  const dst = img.data

  const cx = x1 - bx
  const cy = y1 - by
  const r2 = r * r
  const maxDisp = Math.min(r * 0.45, Math.hypot(dx, dy) * strength * 1.15)
  const len = Math.max(1, Math.hypot(dx, dy))
  const ux = (dx / len) * maxDisp
  const uy = (dy / len) * maxDisp

  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const rx = x - cx
      const ry = y - cy
      const d2 = rx * rx + ry * ry
      if (d2 >= r2) continue

      const t = 1 - Math.sqrt(d2) / r
      const falloff = t * t * (3 - 2 * t)
      const sx = Math.max(0, Math.min(bw - 1.001, x - ux * falloff))
      const sy = Math.max(0, Math.min(bh - 1.001, y - uy * falloff))

      const sx0 = Math.floor(sx), sy0 = Math.floor(sy)
      const fx = sx - sx0, fy = sy - sy0
      const i00 = (sy0 * bw + sx0) * 4
      const i10 = i00 + 4
      const i01 = i00 + bw * 4
      const i11 = i01 + 4
      const outIdx = (y * bw + x) * 4
      for (let ch = 0; ch < 3; ch++) {
        const top = src[i00 + ch] * (1 - fx) + src[i10 + ch] * fx
        const bot = src[i01 + ch] * (1 - fx) + src[i11 + ch] * fx
        dst[outIdx + ch] = Math.round(top * (1 - fy) + bot * fy)
      }
      dst[outIdx + 3] = 255
    }
  }

  ctx.putImageData(img, bx, by)
}
