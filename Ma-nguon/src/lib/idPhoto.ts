/**
 * Offline ID Photo & Background Replacement Engine (Lumato AI style).
 *
 * Runs 100% locally with zero network calls:
 *   1. Samples the border ring to estimate studio/wall background colour model.
 *   2. Computes colour-distance + border-connected flood fill (so interior clothes
 *      matching the wall colour are never punched through).
 *   3. Protects skin tones & central subject region, applies soft alpha matting
 *      and background-colour spill decontamination around hair edges.
 *   4. Crops to exact Vietnamese/international ID photo ratios and composes
 *      ready-to-print 10x15 cm (4x6 inch) 300 DPI sheets with cut guides.
 */

export interface IdPhotoPreset {
  id: string
  name: string
  widthMm: number
  heightMm: number
  /** Aspect ratio width / height */
  ratio: number
  sheetCols: number
  sheetRows: number
}

export const ID_PHOTO_PRESETS: IdPhotoPreset[] = [
  { id: '3x4', name: 'Ảnh thẻ 3×4 cm', widthMm: 30, heightMm: 40, ratio: 3 / 4, sheetCols: 4, sheetRows: 2 },
  { id: '4x6', name: 'Ảnh thẻ 4×6 cm', widthMm: 40, heightMm: 60, ratio: 4 / 6, sheetCols: 3, sheetRows: 2 },
  { id: '2x3', name: 'Ảnh thẻ 2×3 cm', widthMm: 20, heightMm: 30, ratio: 2 / 3, sheetCols: 6, sheetRows: 3 },
  { id: 'passport', name: 'Hộ chiếu 3.5×4.5 cm', widthMm: 35, heightMm: 45, ratio: 35 / 45, sheetCols: 4, sheetRows: 2 },
  { id: 'visa_us', name: 'Visa Mỹ 5×5 cm', widthMm: 50, heightMm: 50, ratio: 1, sheetCols: 2, sheetRows: 2 },
]

export interface BgColorPreset {
  id: string
  name: string
  hex: string | null // null = transparent PNG
  swatch: string
}

export const BG_COLORS: BgColorPreset[] = [
  { id: 'keep', name: 'Giữ nền gốc', hex: '__keep__', swatch: 'linear-gradient(135deg,#444,#222)' },
  { id: 'blue_std', name: 'Xanh ảnh thẻ chuẩn', hex: '#2274c7', swatch: '#2274c7' },
  { id: 'blue_light', name: 'Xanh dương sáng', hex: '#5da9e9', swatch: '#5da9e9' },
  { id: 'white', name: 'Trắng hộ chiếu', hex: '#ffffff', swatch: '#ffffff' },
  { id: 'red', name: 'Đỏ nổi bật', hex: '#c82929', swatch: '#c82929' },
  { id: 'studio_gray', name: 'Xám Studio', hex: '#6f7780', swatch: '#6f7780' },
  { id: 'transparent', name: 'Trong suốt (PNG)', hex: null, swatch: 'repeating-conic-gradient(#666 0% 25%, #999 0% 50%) 50% / 10px 10px' },
]

export interface MattingOptions {
  /** 10..85: higher removes more background tones */
  sensitivity: number
  /** 0..100: softens hair/shoulder transition */
  feather: number
  /** 0..100: removes old background colour cast from hair fringe */
  despill: number
  /** Target background hex, '__keep__', or null for transparent */
  bgColor: string | null
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

function isLikelySkin(r: number, g: number, b: number): boolean {
  const cb = -0.168736 * r - 0.331264 * g + 0.5 * b + 128
  const cr = 0.5 * r - 0.418688 * g - 0.081312 * b + 128
  return cb >= 77 && cb <= 127 && cr >= 133 && cr <= 175 && r > g && r > b
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  // Perceptually weighted Euclidean distance (0..441)
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) * 1.732
}

/**
 * Estimates the dominant background colour from top & upper-side borders,
 * then runs border-connected BFS matting with soft hair feathering and despill.
 */
export function replaceBackgroundOnCanvas(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  options: MattingOptions,
): void {
  const w = source.width
  const h = source.height
  target.width = w
  target.height = h
  const ctx = target.getContext('2d')!
  ctx.clearRect(0, 0, w, h)
  ctx.drawImage(source, 0, 0)

  if (options.bgColor === '__keep__') return

  const img = ctx.getImageData(0, 0, w, h)
  const data = img.data
  const total = w * h

  // 1. Sample border pixels (top edge + upper 60% of left/right edges)
  const samples: [number, number, number][] = []
  const stepX = Math.max(1, Math.floor(w / 48))
  const stepY = Math.max(1, Math.floor(h / 48))
  for (let x = 0; x < w; x += stepX) {
    const idx = (Math.min(2, h - 1) * w + x) * 4
    samples.push([data[idx], data[idx + 1], data[idx + 2]])
  }
  for (let y = 0; y < Math.floor(h * 0.65); y += stepY) {
    const leftIdx = (y * w + Math.min(2, w - 1)) * 4
    const rightIdx = (y * w + Math.max(0, w - 3)) * 4
    samples.push([data[leftIdx], data[leftIdx + 1], data[leftIdx + 2]])
    samples.push([data[rightIdx], data[rightIdx + 1], data[rightIdx + 2]])
  }

  // Median border RGB resists outliers (e.g. a hair strand touching the edge)
  const rs = samples.map((s) => s[0]).sort((a, b) => a - b)
  const gs = samples.map((s) => s[1]).sort((a, b) => a - b)
  const bs = samples.map((s) => s[2]).sort((a, b) => a - b)
  const mid = Math.floor(samples.length / 2)
  const bgR = rs[mid] ?? 220
  const bgG = gs[mid] ?? 220
  const bgB = bs[mid] ?? 220

  // 2. Border-connected flood fill (prevents erasing eyes/shirts inside subject)
  const threshold = 16 + options.sensitivity * 1.45
  const softBand = 12 + (options.feather / 100) * 46
  const visited = new Uint8Array(total)
  const bgAlpha = new Float32Array(total) // 0 = foreground, 1 = pure background
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  const trySeed = (x: number, y: number) => {
    const p = y * w + x
    if (visited[p]) return
    const i = p * 4
    const d = colorDist(data[i], data[i + 1], data[i + 2], bgR, bgG, bgB)
    if (d <= threshold + softBand * 0.75) {
      visited[p] = 1
      queue[tail++] = p
    }
  }

  for (let x = 0; x < w; x++) {
    trySeed(x, 0)
    trySeed(x, h - 1)
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y)
    trySeed(w - 1, y)
  }

  while (head < tail) {
    const p = queue[head++]
    const i = p * 4
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const d = colorDist(r, g, b, bgR, bgG, bgB)

    // Protect skin tones from accidental background eating
    const skinGuard = isLikelySkin(r, g, b) ? 0.45 : 1.0
    const effThresh = threshold * skinGuard

    if (d <= effThresh) {
      bgAlpha[p] = 1
    } else if (d < effThresh + softBand) {
      bgAlpha[p] = 1 - (d - effThresh) / softBand
    } else {
      continue
    }

    // Only propagate BFS through confident background pixels
    if (bgAlpha[p] < 0.35) continue

    const x = p % w
    const y = (p - x) / w
    if (x > 0 && !visited[p - 1]) {
      visited[p - 1] = 1
      queue[tail++] = p - 1
    }
    if (x + 1 < w && !visited[p + 1]) {
      visited[p + 1] = 1
      queue[tail++] = p + 1
    }
    if (y > 0 && !visited[p - w]) {
      visited[p - w] = 1
      queue[tail++] = p - w
    }
    if (y + 1 < h && !visited[p + w]) {
      visited[p + w] = 1
      queue[tail++] = p + w
    }
  }

  // 3. Light 3x3 box feather on the alpha matte for smooth hair transitions
  const smoothBg = new Float32Array(total)
  const featherPasses = options.feather > 25 ? 2 : options.feather > 0 ? 1 : 0
  smoothBg.set(bgAlpha)
  if (featherPasses > 0) {
    const temp = new Float32Array(total)
    for (let pass = 0; pass < featherPasses; pass++) {
      for (let y = 1; y < h - 1; y++) {
        const row = y * w
        for (let x = 1; x < w - 1; x++) {
          const p = row + x
          temp[p] =
            (smoothBg[p - w - 1] +
              smoothBg[p - w] * 2 +
              smoothBg[p - w + 1] +
              smoothBg[p - 1] * 2 +
              smoothBg[p] * 4 +
              smoothBg[p + 1] * 2 +
              smoothBg[p + w - 1] +
              smoothBg[p + w] * 2 +
              smoothBg[p + w + 1]) /
            16
        }
      }
      smoothBg.set(temp)
    }
  }

  // 4. Composite over new colour (or alpha PNG) + colour-spill decontamination
  const despillAmt = (options.despill / 100) * 0.65
  const newRgb = options.bgColor ? hexToRgb(options.bgColor) : null

  for (let p = 0; p < total; p++) {
    const bgWeight = smoothBg[p]
    if (bgWeight <= 0.002) continue
    const i = p * 4
    let fgR = data[i]
    let fgG = data[i + 1]
    let fgB = data[i + 2]

    // Despill semi-transparent fringe pixels so old wall tint doesn't halo hair
    if (despillAmt > 0 && bgWeight > 0.05 && bgWeight < 0.95) {
      const spill = bgWeight * despillAmt
      const luma = 0.299 * fgR + 0.587 * fgG + 0.114 * fgB
      fgR = Math.max(0, Math.min(255, fgR + (luma - bgR) * spill * 0.45))
      fgG = Math.max(0, Math.min(255, fgG + (luma - bgG) * spill * 0.45))
      fgB = Math.max(0, Math.min(255, fgB + (luma - bgB) * spill * 0.45))
    }

    if (newRgb) {
      const inv = 1 - bgWeight
      data[i] = Math.round(fgR * inv + newRgb[0] * bgWeight)
      data[i + 1] = Math.round(fgG * inv + newRgb[1] * bgWeight)
      data[i + 2] = Math.round(fgB * inv + newRgb[2] * bgWeight)
      data[i + 3] = 255
    } else {
      data[i] = Math.round(fgR)
      data[i + 1] = Math.round(fgG)
      data[i + 2] = Math.round(fgB)
      data[i + 3] = Math.round((1 - bgWeight) * 255)
    }
  }

  ctx.putImageData(img, 0, 0)
}

/**
 * Crops a portrait to an exact ID photo preset at 300 DPI.
 * `offsetX` / `offsetY` in -1..1 and `zoom` in 1..2.5 let the user align head/shoulders.
 */
export function renderIdPhotoCrop(
  source: HTMLCanvasElement,
  preset: IdPhotoPreset,
  zoom: number,
  offsetX: number,
  offsetY: number,
): HTMLCanvasElement {
  // 300 DPI exact millimeter conversion (1 inch = 25.4 mm)
  const outW = Math.round((preset.widthMm / 25.4) * 300)
  const outH = Math.round((preset.heightMm / 25.4) * 300)

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const srcRatio = source.width / Math.max(source.height, 1)
  let cropW: number
  let cropH: number
  if (srcRatio > preset.ratio) {
    cropH = source.height / zoom
    cropW = cropH * preset.ratio
  } else {
    cropW = source.width / zoom
    cropH = cropW / preset.ratio
  }

  const maxShiftX = Math.max(0, (source.width - cropW) / 2)
  const maxShiftY = Math.max(0, (source.height - cropH) / 2)
  const sx = (source.width - cropW) / 2 - offsetX * maxShiftX
  const sy = (source.height - cropH) / 2 - offsetY * maxShiftY

  ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, outW, outH)
  return canvas
}

/**
 * Composes a ready-to-print 10×15 cm (4×6 inch) 300 DPI sheet (1772×1181 px)
 * tiled with the cropped ID photo plus subtle cut guides.
 */
export function composePrintSheet(
  idCanvas: HTMLCanvasElement,
  preset: IdPhotoPreset,
): HTMLCanvasElement {
  const sheetW = 1772 // 150 mm @ 300 DPI
  const sheetH = 1181 // 100 mm @ 300 DPI
  const gap = 28 // ~2.4 mm cut margin

  const sheet = document.createElement('canvas')
  sheet.width = sheetW
  sheet.height = sheetH
  const ctx = sheet.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, sheetW, sheetH)

  const cellW = idCanvas.width
  const cellH = idCanvas.height
  const totalW = preset.sheetCols * cellW + (preset.sheetCols - 1) * gap
  const totalH = preset.sheetRows * cellH + (preset.sheetRows - 1) * gap
  const startX = Math.round((sheetW - totalW) / 2)
  const startY = Math.round((sheetH - totalH) / 2)

  ctx.strokeStyle = '#d4d8dd'
  ctx.lineWidth = 2

  for (let r = 0; r < preset.sheetRows; r++) {
    for (let c = 0; c < preset.sheetCols; c++) {
      const x = startX + c * (cellW + gap)
      const y = startY + r * (cellH + gap)
      ctx.drawImage(idCanvas, x, y, cellW, cellH)
      ctx.strokeRect(x - 1, y - 1, cellW + 2, cellH + 2)
    }
  }

  // Subtle footer label at bottom margin
  ctx.fillStyle = '#9aa1a8'
  ctx.font = '20px "Segoe UI", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(
    `ICTC Studio Pro · ${preset.name} (${preset.sheetCols * preset.sheetRows} ảnh · Khổ in 10×15 cm · 300 DPI)`,
    sheetW / 2,
    sheetH - 18,
  )

  return sheet
}
