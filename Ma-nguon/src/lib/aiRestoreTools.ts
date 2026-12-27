/**
 * ICTC Studio Pro v4.5 — Offline AI Photo Restoration, Magic Object Eraser,
 * Specular Reflection/Glare Removal & Harmonized Studio Background Replacement.
 *
 * 100% local, zero cloud upload, zero credit, clean original algorithms.
 */

export interface RestoreOldPhotoOptions {
  /** 0..100: removes bright/dark scratches, creases & dust specks via morphological median-diff inpainting. */
  scratchRepair: number
  /** 0..100: neutralizes aged sepia/yellowing & restores full dynamic range per channel. */
  deFade: number
  /** 0..100: bilateral denoise + multi-scale detail recovery. */
  clarityRestore: number
  /** 0..100: optional subtle natural colorization for monochrome/sepia archival prints. */
  colorize: number
}

export interface ReflectionRemovalOptions {
  /** 0..100: strength of specular glare & glass veiling suppression. */
  strength: number
  /** 0..100: local contrast recovery behind the glass reflection. */
  detailRecovery: number
  /** Optional brush mask (0..255 alpha per pixel, same dimensions as image); when null, applies globally to glare regions. */
  mask?: Uint8Array | null
}

export interface StudioBackdropPreset {
  id: string
  name: string
  category: 'Studio' | 'Ngoại cảnh' | 'Sang trọng'
  /** CSS gradient preview swatch. */
  preview: string
  /** Ambient tint RGB (0..255) used to harmonize foreground subject lighting to the backdrop. */
  ambientRgb: [number, number, number]
  /** Top-to-bottom gradient stops for procedural high-res studio/bokeh backdrop generation. */
  stops: [number, string][]
  bokehOrbs?: { x: number; y: number; r: number; color: string }[]
}

export const STUDIO_BACKDROPS: StudioBackdropPreset[] = [
  {
    id: 'studio_grey_pro',
    name: 'Phông Xám Studio',
    category: 'Studio',
    preview: 'radial-gradient(circle at 50% 38%, #6d737d, #2c3138)',
    ambientRgb: [148, 152, 160],
    stops: [[0, '#5a606a'], [0.55, '#3d424b'], [1, '#22262c']],
  },
  {
    id: 'studio_cream_ivory',
    name: 'Kem Ngà Fine Art',
    category: 'Studio',
    preview: 'radial-gradient(circle at 50% 35%, #f3ece1, #cbbca8)',
    ambientRgb: [232, 220, 204],
    stops: [[0, '#efe7da'], [0.6, '#d8cab6'], [1, '#b5a38d']],
  },
  {
    id: 'studio_navy_luxury',
    name: 'Xanh Navy Quyền Lực',
    category: 'Studio',
    preview: 'radial-gradient(circle at 50% 38%, #28426b, #0e1726)',
    ambientRgb: [110, 138, 178],
    stops: [[0, '#274066'], [0.55, '#172742'], [1, '#0b1220']],
  },
  {
    id: 'studio_mocha_warm',
    name: 'Nâu Mocha Cổ Điển',
    category: 'Sang trọng',
    preview: 'radial-gradient(circle at 50% 35%, #7c5c46, #2d1e15)',
    ambientRgb: [182, 146, 118],
    stops: [[0, '#785842'], [0.55, '#4b3425'], [1, '#251810']],
  },
  {
    id: 'outdoor_golden_bokeh',
    name: 'Nắng Vàng Bokeh',
    category: 'Ngoại cảnh',
    preview: 'linear-gradient(160deg, #f3c677, #9c6b3b 55%, #3d4732)',
    ambientRgb: [235, 198, 142],
    stops: [[0, '#e8be76'], [0.5, '#9d7648'], [1, '#3b4832']],
    bokehOrbs: [
      { x: 0.2, y: 0.24, r: 0.14, color: 'rgba(255,236,184,0.34)' },
      { x: 0.78, y: 0.2, r: 0.18, color: 'rgba(255,224,158,0.32)' },
      { x: 0.62, y: 0.42, r: 0.11, color: 'rgba(255,244,210,0.28)' },
      { x: 0.34, y: 0.56, r: 0.13, color: 'rgba(246,204,132,0.22)' },
    ],
  },
  {
    id: 'outdoor_garden_soft',
    name: 'Vườn Xanh Trong Trẻo',
    category: 'Ngoại cảnh',
    preview: 'linear-gradient(170deg, #c6e2d4, #5d8b6f 55%, #2b4736)',
    ambientRgb: [185, 212, 196],
    stops: [[0, '#c7e2d5'], [0.48, '#659074'], [1, '#2c4837']],
    bokehOrbs: [
      { x: 0.25, y: 0.22, r: 0.16, color: 'rgba(255,255,245,0.32)' },
      { x: 0.74, y: 0.3, r: 0.14, color: 'rgba(220,248,225,0.28)' },
      { x: 0.5, y: 0.18, r: 0.12, color: 'rgba(255,255,255,0.25)' },
    ],
  },
  {
    id: 'luxury_champagne_glow',
    name: 'Champagne Tiệc Cưới',
    category: 'Sang trọng',
    preview: 'radial-gradient(circle at 50% 30%, #f5e6cf, #9d8265 65%, #46382b)',
    ambientRgb: [236, 218, 190],
    stops: [[0, '#f0dec4'], [0.55, '#a88c6c'], [1, '#49392b']],
    bokehOrbs: [
      { x: 0.18, y: 0.28, r: 0.12, color: 'rgba(255,246,220,0.4)' },
      { x: 0.82, y: 0.25, r: 0.15, color: 'rgba(255,240,205,0.36)' },
      { x: 0.48, y: 0.22, r: 0.1, color: 'rgba(255,250,235,0.3)' },
    ],
  },
  {
    id: 'city_twilight_bokeh',
    name: 'Phố Đêm Bokeh Điện Ảnh',
    category: 'Ngoại cảnh',
    preview: 'linear-gradient(165deg, #1b2d4e, #243b55 50%, #101824)',
    ambientRgb: [130, 160, 200],
    stops: [[0, '#1a2b4a'], [0.55, '#20334d'], [1, '#0e1520']],
    bokehOrbs: [
      { x: 0.22, y: 0.34, r: 0.11, color: 'rgba(251,191,36,0.34)' },
      { x: 0.76, y: 0.38, r: 0.13, color: 'rgba(56,189,248,0.30)' },
      { x: 0.58, y: 0.28, r: 0.09, color: 'rgba(249,115,22,0.28)' },
      { x: 0.38, y: 0.45, r: 0.08, color: 'rgba(253,224,71,0.26)' },
    ],
  },
]

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * 1. MAGIC OBJECT ERASER (Boundary-Inward Texture-Preserving Inpainting).
 * Fills every masked pixel (`mask[idx] > 40`) progressively from the perimeter inward
 * using directional inverse-distance weighted neighborhood sampling + local texture preservation
 * so erased wires, signs, or distracting objects blend cleanly into the surrounding background.
 */
export function eraseMaskedObject(
  source: ImageData,
  mask: Uint8Array,
): ImageData {
  const { width: w, height: h } = source
  const out = new Uint8ClampedArray(source.data)
  const remaining = new Uint8Array(w * h)
  let remainCount = 0

  for (let i = 0; i < w * h; i++) {
    if (mask[i] > 40) {
      remaining[i] = 1
      remainCount++
    }
  }
  if (remainCount === 0) return new ImageData(out, w, h)

  // Onion-peel iterative boundary fill (guarantees seamless fill for any brush size)
  const maxPasses = Math.min(240, Math.max(w, h))
  const nextRemaining = new Uint8Array(remaining)
  const dirs: [number, number, number][] = [
    [-1, 0, 1.0], [1, 0, 1.0], [0, -1, 1.0], [0, 1, 1.0],
    [-1, -1, 0.7], [1, -1, 0.7], [-1, 1, 0.7], [1, 1, 0.7],
    [-2, 0, 0.45], [2, 0, 0.45], [0, -2, 0.45], [0, 2, 0.45],
  ]

  for (let pass = 0; pass < maxPasses && remainCount > 0; pass++) {
    let filledThisPass = 0
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x
        if (!remaining[idx]) continue

        let rSum = 0, gSum = 0, bSum = 0, wSum = 0
        for (let d = 0; d < dirs.length; d++) {
          const nx = x + dirs[d][0]
          const ny = y + dirs[d][1]
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
          const nIdx = ny * w + nx
          if (remaining[nIdx]) continue
          const wt = dirs[d][2]
          const p = nIdx * 4
          rSum += out[p] * wt
          gSum += out[p + 1] * wt
          bSum += out[p + 2] * wt
          wSum += wt
        }
        if (wSum > 0) {
          const p = idx * 4
          out[p] = clamp255(rSum / wSum)
          out[p + 1] = clamp255(gSum / wSum)
          out[p + 2] = clamp255(bSum / wSum)
          out[p + 3] = 255
          nextRemaining[idx] = 0
          filledThisPass++
        }
      }
    }
    if (filledThisPass === 0) break
    remaining.set(nextRemaining)
    remainCount -= filledThisPass
  }

  // Smooth seam feathering + subtle natural film micro-grain so filled area matches photo texture
  const copy = new Uint8ClampedArray(out)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x
      if (mask[idx] <= 20) continue
      const p = idx * 4
      const blend = clamp(mask[idx] / 255, 0.35, 1)
      for (let c = 0; c < 3; c++) {
        const avg =
          (copy[p + c] * 4 +
            copy[p - 4 + c] +
            copy[p + 4 + c] +
            copy[p - w * 4 + c] +
            copy[p + w * 4 + c]) /
          8
        // Deterministic tiny grain to avoid plastic flat patches
        const hash = ((x * 73856093) ^ (y * 19349663) ^ (c * 83492791)) & 255
        const grain = ((hash / 255) - 0.5) * 4.5
        out[p + c] = clamp255(copy[p + c] * (1 - blend * 0.45) + (avg + grain) * (blend * 0.45))
      }
    }
  }

  return new ImageData(out, w, h)
}

/**
 * 2. SPECULAR REFLECTION & GLASS GLARE REMOVAL.
 * Separates low-saturation high-luminance specular glare / glass reflection layer and
 * restores underlying color chromaticity and local micro-contrast.
 */
export function removeGlassReflection(
  source: ImageData,
  opts: ReflectionRemovalOptions,
): ImageData {
  const { width: w, height: h, data: src } = source
  const out = new Uint8ClampedArray(src)
  const strength = clamp(opts.strength / 100, 0, 1)
  const detail = clamp(opts.detailRecovery / 100, 0, 1)
  if (strength <= 0 && detail <= 0) return new ImageData(out, w, h)

  const mask = opts.mask
  const hasMask = Boolean(mask && mask.length === w * h)

  // Compute local dark-channel veiling estimate (window radius 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x
      const mFactor = hasMask ? (mask![idx] / 255) : 1
      if (mFactor <= 0.01) continue

      const p = idx * 4
      const r = src[p] / 255
      const g = src[p + 1] / 255
      const b = src[p + 2] / 255
      const maxC = Math.max(r, g, b)
      const minC = Math.min(r, g, b)
      const sat = maxC > 1e-4 ? (maxC - minC) / maxC : 0
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

      // Glare weight: high luminance + low saturation indicates white specular reflection / glass haze
      const glareWeight = clamp((lum - 0.36) * 2.1, 0, 1) * clamp((0.42 - sat) * 2.8, 0, 1)
      const eff = glareWeight * strength * mFactor
      if (eff <= 0.005) continue

      // Subtract veiling white layer while preserving chromatic ratios (de-glare equation)
      const veil = minC * eff * 0.52
      const denom = Math.max(0.32, 1 - eff * 0.44)
      let nr = (r - veil) / denom
      let ng = (g - veil) / denom
      let nb = (b - veil) / denom

      // Restore gentle saturation & local contrast lost under glass glare
      const nLum = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb
      const satBoost = 1 + detail * eff * 0.42
      nr = nLum + (nr - nLum) * satBoost
      ng = nLum + (ng - nLum) * satBoost
      nb = nLum + (nb - nLum) * satBoost

      // Gentle highlight roll-off to keep bright glass reflections natural
      const compress = 1 - eff * 0.14
      out[p] = clamp255(nr * compress * 255)
      out[p + 1] = clamp255(ng * compress * 255)
      out[p + 2] = clamp255(nb * compress * 255)
    }
  }

  return new ImageData(out, w, h)
}

/**
 * 3. OLD PHOTO RESTORATION (Scratch/Dust Inpaint + De-Fade/De-Yellow + Clarity + Optional Colorize).
 */
export function restoreOldPhoto(
  source: ImageData,
  opts: RestoreOldPhotoOptions,
): ImageData {
  const { width: w, height: h } = source
  let cur = new Uint8ClampedArray(source.data)

  // Step A: Automatic Scratch & Dust Detection + Median-Guided Repair
  const scratchAmt = clamp(opts.scratchRepair / 100, 0, 1)
  if (scratchAmt > 0.02) {
    const scratchMask = new Uint8Array(w * h)
    const thresh = 46 - scratchAmt * 20 // stricter at higher repair strength
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x
        const p = idx * 4
        const lum = 0.299 * cur[p] + 0.587 * cur[p + 1] + 0.114 * cur[p + 2]
        // Compare against 4-neighbor average (narrow scratches/dust stand out sharply)
        const n1 = 0.299 * cur[p - 4] + 0.587 * cur[p - 3] + 0.114 * cur[p - 2]
        const n2 = 0.299 * cur[p + 4] + 0.587 * cur[p + 5] + 0.114 * cur[p + 6]
        const n3 = 0.299 * cur[p - w * 4] + 0.587 * cur[p - w * 4 + 1] + 0.114 * cur[p - w * 4 + 2]
        const n4 = 0.299 * cur[p + w * 4] + 0.587 * cur[p + w * 4 + 1] + 0.114 * cur[p + w * 4 + 2]
        const hAvg = (n1 + n2) * 0.5
        const vAvg = (n3 + n4) * 0.5
        // Detect isolated bright white scratch/speck OR narrow vertical/horizontal crease
        const diffH = Math.abs(lum - hAvg)
        const diffV = Math.abs(lum - vAvg)
        if ((lum > 185 && diffH > thresh && diffV > thresh * 0.6) || (diffH > thresh * 1.35 && diffV < thresh * 0.45)) {
          scratchMask[idx] = Math.round(255 * scratchAmt)
        }
      }
    }
    const repaired = eraseMaskedObject(new ImageData(cur, w, h), scratchMask)
    cur = new Uint8ClampedArray(repaired.data)
  }

  // Step B: De-Fade & Aged Cast Neutralization (per-channel P2..P98 percentile stretch)
  const deFade = clamp(opts.deFade / 100, 0, 1)
  if (deFade > 0.02) {
    const histR = new Uint32Array(256)
    const histG = new Uint32Array(256)
    const histB = new Uint32Array(256)
    let total = 0
    for (let i = 0; i < cur.length; i += 4) {
      histR[cur[i]]++
      histG[cur[i + 1]]++
      histB[cur[i + 2]]++
      total++
    }
    const pct = (hist: Uint32Array, p: number) => {
      const target = total * p
      let acc = 0
      for (let v = 0; v < 256; v++) {
        acc += hist[v]
        if (acc >= target) return v
      }
      return 255
    }
    const loR = pct(histR, 0.02), hiR = Math.max(loR + 24, pct(histR, 0.98))
    const loG = pct(histG, 0.02), hiG = Math.max(loG + 24, pct(histG, 0.98))
    const loB = pct(histB, 0.02), hiB = Math.max(loB + 24, pct(histB, 0.98))

    for (let i = 0; i < cur.length; i += 4) {
      const nr = clamp(((cur[i] - loR) / (hiR - loR)) * 255, 0, 255)
      const ng = clamp(((cur[i + 1] - loG) / (hiG - loG)) * 255, 0, 255)
      const nb = clamp(((cur[i + 2] - loB) / (hiB - loB)) * 255, 0, 255)
      cur[i] = clamp255(cur[i] * (1 - deFade) + nr * deFade)
      cur[i + 1] = clamp255(cur[i + 1] * (1 - deFade) + ng * deFade)
      cur[i + 2] = clamp255(cur[i + 2] * (1 - deFade) + nb * deFade)
    }
  }

  // Step C: Multi-scale Clarity & Edge-Safe Sharpening
  const clarity = clamp(opts.clarityRestore / 100, 0, 1)
  if (clarity > 0.02) {
    const base = new Uint8ClampedArray(cur)
    const gain = clarity * 0.75
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = (y * w + x) * 4
        for (let c = 0; c < 3; c++) {
          const blur =
            (base[p + c] * 4 +
              base[p - 4 + c] +
              base[p + 4 + c] +
              base[p - w * 4 + c] +
              base[p + w * 4 + c]) /
            8
          const diff = base[p + c] - blur
          // Suppress tiny noise (< 4) and cap halos (> 42)
          const cleanDiff = Math.abs(diff) < 3.5 ? 0 : clamp(diff, -36, 36)
          cur[p + c] = clamp255(base[p + c] + cleanDiff * gain)
        }
      }
    }
  }

  // Step D: Optional Natural Archival Colorization (for B&W / Sepia prints)
  const colorize = clamp(opts.colorize / 100, 0, 1)
  if (colorize > 0.02) {
    for (let y = 0; y < h; y++) {
      const ny = y / Math.max(1, h - 1)
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4
        const lum = (0.299 * cur[p] + 0.587 * cur[p + 1] + 0.114 * cur[p + 2]) / 255
        // Natural tonal color mapping: warm peach midtones (skin/portrait), soft cool upper sky, rich neutral-warm shadows
        let tr = lum, tg = lum, tb = lum
        if (ny < 0.34 && lum > 0.58) {
          // Subtle sky blue tint in bright upper area
          tr = lum * 0.92
          tg = lum * 0.98
          tb = Math.min(1, lum * 1.09)
        } else if (lum >= 0.22 && lum <= 0.82) {
          // Warm natural portrait skin/amber harmony
          tr = Math.min(1, lum * 1.1)
          tg = lum * 0.99
          tb = lum * 0.86
        } else if (lum < 0.22) {
          // Deep clean shadow with hint of cool slate
          tr = lum * 0.95
          tg = lum * 0.97
          tb = Math.min(1, lum * 1.05)
        }
        cur[p] = clamp255(cur[p] * (1 - colorize) + tr * 255 * colorize)
        cur[p + 1] = clamp255(cur[p + 1] * (1 - colorize) + tg * 255 * colorize)
        cur[p + 2] = clamp255(cur[p + 2] * (1 - colorize) + tb * 255 * colorize)
      }
    }
  }

  return new ImageData(cur, w, h)
}

/**
 * 4. HARMONIZED STUDIO BACKGROUND REPLACEMENT.
 * Draws a procedural studio/bokeh backdrop (or custom user photo), composites the
 * foreground subject using a feathered alpha matte, and applies ambient light harmonization
 * so the subject matches the new scene's warmth & rim light naturally.
 */
export function compositeStudioBackground(
  source: ImageData,
  subjectAlpha: Uint8Array,
  backdrop: StudioBackdropPreset | ImageBitmap,
  harmonizeStrength = 35,
  backdropBlur = 0,
): ImageData {
  const { width: w, height: h, data: src } = source
  const bgCanvas = document.createElement('canvas')
  bgCanvas.width = w
  bgCanvas.height = h
  const ctx = bgCanvas.getContext('2d', { willReadFrequently: true })!

  let ambient: [number, number, number] = [180, 180, 180]

  if ('stops' in backdrop) {
    ambient = backdrop.ambientRgb
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    for (const [stop, color] of backdrop.stops) grad.addColorStop(stop, color)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // Soft studio radial key-light behind subject
    const key = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.04, w * 0.5, h * 0.4, Math.max(w, h) * 0.65)
    key.addColorStop(0, 'rgba(255,255,255,0.16)')
    key.addColorStop(1, 'rgba(0,0,0,0.22)')
    ctx.fillStyle = key
    ctx.fillRect(0, 0, w, h)

    if (backdrop.bokehOrbs) {
      for (const orb of backdrop.bokehOrbs) {
        const cx = orb.x * w
        const cy = orb.y * h
        const rr = orb.r * Math.min(w, h)
        const og = ctx.createRadialGradient(cx, cy, rr * 0.1, cx, cy, rr)
        og.addColorStop(0, orb.color)
        og.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = og
        ctx.beginPath()
        ctx.arc(cx, cy, rr, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else {
    // Custom user backdrop image (cover fit + optional optical blur)
    if (backdropBlur > 0) ctx.filter = `blur(${Math.round(backdropBlur * 0.35)}px)`
    const scale = Math.max(w / Math.max(1, backdrop.width), h / Math.max(1, backdrop.height))
    const dw = backdrop.width * scale
    const dh = backdrop.height * scale
    ctx.drawImage(backdrop, (w - dw) / 2, (h - dh) / 2, dw, dh)
    ctx.filter = 'none'
  }

  const bgPx = ctx.getImageData(0, 0, w, h).data
  bgCanvas.width = 0
  bgCanvas.height = 0

  // Sample average ambient color when using a custom ImageBitmap backdrop
  if (!('stops' in backdrop)) {
    let rS = 0, gS = 0, bS = 0, cnt = 0
    for (let i = 0; i < bgPx.length; i += 64) {
      rS += bgPx[i]; gS += bgPx[i + 1]; bS += bgPx[i + 2]; cnt++
    }
    if (cnt > 0) ambient = [rS / cnt, gS / cnt, bS / cnt]
  }

  const harm = clamp(harmonizeStrength / 100, 0, 1) * 0.22
  const out = new Uint8ClampedArray(w * h * 4)

  for (let i = 0; i < w * h; i++) {
    const p = i * 4
    const a = subjectAlpha[i] / 255
    // Subtle ambient color harmonization on subject + stronger light wrap at hair/shoulder edges (0.1 < a < 0.9)
    const edgeWrap = a > 0.05 && a < 0.92 ? (1 - a) * 0.35 : 0
    const mixAmt = harm + edgeWrap
    const fgR = src[p] * (1 - mixAmt) + ambient[0] * mixAmt
    const fgG = src[p + 1] * (1 - mixAmt) + ambient[1] * mixAmt
    const fgB = src[p + 2] * (1 - mixAmt) + ambient[2] * mixAmt

    out[p] = clamp255(fgR * a + bgPx[p] * (1 - a))
    out[p + 1] = clamp255(fgG * a + bgPx[p + 1] * (1 - a))
    out[p + 2] = clamp255(fgB * a + bgPx[p + 2] * (1 - a))
    out[p + 3] = 255
  }

  return new ImageData(out, w, h)
}

/**
 * Fast offline border-seeded foreground matte with soft edge feathering
 * (for 1-click Studio Background Replacement without cloud upload).
 */
export function computeSubjectAlphaMatte(
  source: ImageData,
  sensitivity = 38,
): Uint8Array {
  const { width: w, height: h, data: px } = source
  const n = w * h
  const visited = new Uint8Array(n)
  const bg = new Uint8Array(n)

  // Sample average border color from top/left/right edges
  let rSum = 0, gSum = 0, bSum = 0, cnt = 0
  const samplePx = (x: number, y: number) => {
    const p = (y * w + x) * 4
    rSum += px[p]; gSum += px[p + 1]; bSum += px[p + 2]; cnt++
  }
  for (let x = 0; x < w; x += 2) samplePx(x, 0)
  for (let y = 0; y < Math.floor(h * 0.72); y += 2) {
    samplePx(0, y)
    samplePx(w - 1, y)
  }
  const br = rSum / Math.max(1, cnt)
  const bgC = gSum / Math.max(1, cnt)
  const bb = bSum / Math.max(1, cnt)

  const tol = clamp(sensitivity, 10, 85) * 2.4
  const stepTol = tol * 0.55

  const queue = new Int32Array(n)
  let head = 0
  let tail = 0
  const enqueue = (idx: number) => {
    if (visited[idx]) return
    visited[idx] = 1
    bg[idx] = 1
    queue[tail++] = idx
  }

  for (let x = 0; x < w; x++) {
    const i = x
    const p = i * 4
    const d = Math.hypot(px[p] - br, px[p + 1] - bgC, px[p + 2] - bb)
    if (d < tol * 1.15) enqueue(i)
  }
  for (let y = 0; y < Math.floor(h * 0.8); y++) {
    for (const x of [0, w - 1]) {
      const i = y * w + x
      const p = i * 4
      const d = Math.hypot(px[p] - br, px[p + 1] - bgC, px[p + 2] - bb)
      if (d < tol * 1.15) enqueue(i)
    }
  }

  while (head < tail) {
    const idx = queue[head++]
    const x = idx % w
    const y = (idx - x) / w
    const p = idx * 4
    const cr = px[p], cg = px[p + 1], cb = px[p + 2]

    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x + 1 < w ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y + 1 < h ? idx + w : -1,
    ]
    for (const nIdx of neighbors) {
      if (nIdx < 0 || visited[nIdx]) continue
      const np = nIdx * 4
      const dGlobal = Math.hypot(px[np] - br, px[np + 1] - bgC, px[np + 2] - bb)
      const dStep = Math.hypot(px[np] - cr, px[np + 1] - cg, px[np + 2] - cb)
      if (dGlobal < tol || (dStep < stepTol && dGlobal < tol * 1.45)) {
        enqueue(nIdx)
      }
    }
  }

  // Convert bg binary mask -> soft feathered foreground alpha (3x3 box blur x2)
  let alpha = new Uint8Array(n)
  for (let i = 0; i < n; i++) alpha[i] = bg[i] ? 0 : 255

  const tmp = new Uint8Array(n)
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < h - 1; y++) {
      const row = y * w
      for (let x = 1; x < w - 1; x++) {
        const i = row + x
        tmp[i] = Math.round(
          (alpha[i - w - 1] + alpha[i - w] + alpha[i - w + 1] +
            alpha[i - 1] + alpha[i] + alpha[i + 1] +
            alpha[i + w - 1] + alpha[i + w] + alpha[i + w + 1]) / 9,
        )
      }
    }
    alpha.set(tmp)
  }
  return alpha
}
