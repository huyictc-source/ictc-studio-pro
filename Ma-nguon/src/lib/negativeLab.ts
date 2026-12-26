/**
 * Negative Film Lab — GPU/Canvas Photochemical Negative Inversion Engine
 * (RAWmakase / Negative Lab Pro inspired, 100% offline).
 *
 * Converts DSLR/Mirrorless camera scans of 35mm / 120mm color (C-41) and B&W
 * film negatives into balanced positive images by:
 *  1. Measuring the orange film base mask (auto-border or manual pipette).
 *  2. Computing per-channel optical density inversion: D = log10(Base / Pixel).
 *  3. Auto-normalizing per-channel 0.5%..99.5% percentiles to remove base cast.
 *  4. Applying film print curve (Kodak Frontier, Noritsu, CineStill, Ilford B&W).
 */

export type FilmProfile = 'frontier' | 'noritsu' | 'cinestill' | 'bw_ilford'

export interface NegativeLabOptions {
  profile: FilmProfile
  /** Film base border RGB (0..255) sampled from unexposed film edge. */
  baseRgb: [number, number, number]
  /** Exposure / density offset (-1..1). */
  density: number
  /** Contrast multiplier (-50..50). */
  contrast: number
  /** Warmth shift (-50..50). */
  warmth: number
  /** Tint shift (-50..50). */
  tint: number
  /** Highlight roll-off protection (0..100). */
  softHighlights: number
}

export const DEFAULT_NEGATIVE_LAB: NegativeLabOptions = {
  profile: 'frontier',
  baseRgb: [235, 145, 95],
  density: 0,
  contrast: 10,
  warmth: 0,
  tint: 0,
  softHighlights: 35,
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Estimates the orange film base RGB by taking the 95th percentile of brightest pixels. */
export function autoDetectFilmBase(canvas: HTMLCanvasElement): [number, number, number] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return [235, 145, 95]
  const w = canvas.width
  const h = canvas.height
  const px = ctx.getImageData(0, 0, w, h).data
  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []
  const step = Math.max(1, Math.floor((w * h) / 6000))
  for (let i = 0; i < w * h; i += step) {
    const p = i * 4
    rs.push(px[p])
    gs.push(px[p + 1])
    bs.push(px[p + 2])
  }
  rs.sort((a, b) => a - b)
  gs.sort((a, b) => a - b)
  bs.sort((a, b) => a - b)
  const q = Math.floor(rs.length * 0.96)
  return [
    Math.max(40, rs[q] ?? 235),
    Math.max(30, gs[q] ?? 145),
    Math.max(20, bs[q] ?? 95),
  ]
}

/**
 * Inverts a scanned film negative canvas into a color-balanced positive canvas.
 */
export function renderNegativeInversion(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  opts: NegativeLabOptions,
): void {
  const w = source.width
  const h = source.height
  target.width = w
  target.height = h
  const sCtx = source.getContext('2d', { willReadFrequently: true })!
  const tCtx = target.getContext('2d')!
  const img = sCtx.getImageData(0, 0, w, h)
  const d = img.data
  const n = w * h

  const [bR, bG, bB] = opts.baseRgb.map((v) => Math.max(20, v) / 255)
  const invR = new Float32Array(n)
  const invG = new Float32Array(n)
  const invB = new Float32Array(n)

  // Step 1: Log-ratio optical transmission inversion relative to orange film base
  for (let i = 0; i < n; i++) {
    const p = i * 4
    const r = Math.max(0.004, d[p] / 255)
    const g = Math.max(0.004, d[p + 1] / 255)
    const b = Math.max(0.004, d[p + 2] / 255)
    invR[i] = Math.log2(bR / r)
    invG[i] = Math.log2(bG / g)
    invB[i] = Math.log2(bB / b)
  }

  // Step 2: Sample percentiles (1%..99%) to normalize each channel cleanly
  const sampleStep = Math.max(1, Math.floor(n / 12000))
  const sR: number[] = []
  const sG: number[] = []
  const sB: number[] = []
  for (let i = 0; i < n; i += sampleStep) {
    sR.push(invR[i])
    sG.push(invG[i])
    sB.push(invB[i])
  }
  sR.sort((a, b) => a - b)
  sG.sort((a, b) => a - b)
  sB.sort((a, b) => a - b)

  const loIdx = Math.floor(sR.length * 0.01)
  const hiIdx = Math.min(sR.length - 1, Math.floor(sR.length * 0.99))
  const minR = sR[loIdx], spanR = Math.max(0.15, sR[hiIdx] - minR)
  const minG = sG[loIdx], spanG = Math.max(0.15, sG[hiIdx] - minG)
  const minB = sB[loIdx], spanB = Math.max(0.15, sB[hiIdx] - minB)

  // Profile tinting & curve characteristics
  const profGain: [number, number, number] =
    opts.profile === 'frontier'
      ? [1.02, 1.0, 0.98]
      : opts.profile === 'noritsu'
        ? [1.0, 1.01, 1.02]
        : opts.profile === 'cinestill'
          ? [1.04, 0.98, 1.03]
          : [1, 1, 1]

  const gamma = Math.pow(2, -opts.density * 0.6)
  const ctr = 1 + (opts.contrast / 100) * 0.75
  const warm = (opts.warmth / 100) * 0.14
  const tint = (opts.tint / 100) * 0.12
  const roll = (opts.softHighlights / 100) * 0.35

  const shape = (v: number) => {
    let x = clamp(v, 0, 1)
    x = Math.pow(x, gamma)
    // Smooth contrast S-curve around 0.5
    x = clamp(0.5 + (x - 0.5) * ctr, 0, 1)
    // Soft highlight roll-off
    if (roll > 0 && x > 0.72) {
      const over = (x - 0.72) / 0.28
      x = 0.72 + (over / (1 + over * roll)) * 0.28
    }
    return x
  }

  for (let i = 0; i < n; i++) {
    const p = i * 4
    let r = shape((invR[i] - minR) / spanR) * profGain[0] + warm
    let g = shape((invG[i] - minG) / spanG) * profGain[1] - tint
    let b = shape((invB[i] - minB) / spanB) * profGain[2] - warm

    if (opts.profile === 'bw_ilford') {
      const y = clamp(0.299 * r + 0.587 * g + 0.114 * b, 0, 1)
      r = y
      g = y
      b = y
    }

    d[p] = Math.round(clamp(r, 0, 1) * 255)
    d[p + 1] = Math.round(clamp(g, 0, 1) * 255)
    d[p + 2] = Math.round(clamp(b, 0, 1) * 255)
  }

  tCtx.putImageData(img, 0, 0)
}
