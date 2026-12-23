/**
 * Offline Sky Replacement & Foreground Relight Engine (Lumato / Luminar style).
 *
 * 100% local with zero network dependency:
 *  - Detects upper-connected sky regions by combining luminance, blue/neutral
 *    sky chromaticity, and top-edge connectivity (BFS from top rows).
 *  - Generates 6 procedural photorealistic HDR skies (with soft volumetric clouds
 *    via multi-octave value noise) OR blends any custom sky photo from disk.
 *  - Relights the foreground subtly toward the new sky's ambient colour temperature
 *    so the composite looks natural and cohesive.
 */

export interface SkyPreset {
  id: string
  name: string
  topColor: [number, number, number]
  horizonColor: [number, number, number]
  cloudColor: [number, number, number]
  cloudDensity: number // 0..1
  relightTint: [number, number, number]
  swatch: string
}

export const SKY_PRESETS: SkyPreset[] = [
  {
    id: 'clear_blue',
    name: 'Trời xanh mây trắng',
    topColor: [38, 118, 214],
    horizonColor: [182, 220, 248],
    cloudColor: [252, 253, 255],
    cloudDensity: 0.48,
    relightTint: [210, 232, 255],
    swatch: 'linear-gradient(180deg, #2676d6, #b6dcf8)',
  },
  {
    id: 'golden_sunset',
    name: 'Hoàng hôn vàng rực',
    topColor: [72, 86, 152],
    horizonColor: [255, 168, 92],
    cloudColor: [255, 214, 156],
    cloudDensity: 0.56,
    relightTint: [255, 206, 162],
    swatch: 'linear-gradient(180deg, #485698, #ffa85c)',
  },
  {
    id: 'rose_dawn',
    name: 'Bình minh hồng tím',
    topColor: [104, 88, 164],
    horizonColor: [246, 178, 194],
    cloudColor: [255, 226, 232],
    cloudDensity: 0.44,
    relightTint: [252, 212, 224],
    swatch: 'linear-gradient(180deg, #6858a4, #f6b2c2)',
  },
  {
    id: 'dramatic_clouds',
    name: 'Mây kịch tính',
    topColor: [44, 62, 88],
    horizonColor: [152, 172, 192],
    cloudColor: [236, 240, 246],
    cloudDensity: 0.72,
    relightTint: [196, 210, 226],
    swatch: 'linear-gradient(180deg, #2c3e58, #98acc0)',
  },
  {
    id: 'pastel_wedding',
    name: 'Trời cưới trong trẻo',
    topColor: [110, 174, 232],
    horizonColor: [232, 244, 252],
    cloudColor: [255, 255, 255],
    cloudDensity: 0.32,
    relightTint: [232, 242, 255],
    swatch: 'linear-gradient(180deg, #6eaee8, #e8f4fc)',
  },
  {
    id: 'twilight_blue',
    name: 'Chạng vạng xanh thẫm',
    topColor: [22, 34, 72],
    horizonColor: [96, 128, 184],
    cloudColor: [176, 196, 230],
    cloudDensity: 0.36,
    relightTint: [164, 188, 234],
    swatch: 'linear-gradient(180deg, #162248, #6080b8)',
  },
]

export interface SkyReplaceOptions {
  preset: SkyPreset
  customSky?: HTMLCanvasElement | null
  /** 15..85: how aggressively sky pixels are detected */
  sensitivity: number
  /** 20..85: max vertical fraction of image considered sky */
  horizonLimit: number
  /** 0..100: softness of horizon transition */
  feather: number
  /** 0..100: blend foreground ambient tint to match new sky */
  relight: number
  /** 0..100: overall opacity of replaced sky */
  opacity: number
}

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash2d(ix, iy)
  const b = hash2d(ix + 1, iy)
  const c = hash2d(ix, iy + 1)
  const d = hash2d(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbm(x: number, y: number): number {
  let val = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < 4; i++) {
    val += smoothNoise(x * freq, y * freq) * amp
    freq *= 2.05
    amp *= 0.5
  }
  return val
}

function renderProceduralSky(w: number, h: number, preset: SkyPreset): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    const v = y / Math.max(h - 1, 1)
    const grad = Math.pow(v, 0.82)
    const baseR = preset.topColor[0] + (preset.horizonColor[0] - preset.topColor[0]) * grad
    const baseG = preset.topColor[1] + (preset.horizonColor[1] - preset.topColor[1]) * grad
    const baseB = preset.topColor[2] + (preset.horizonColor[2] - preset.topColor[2]) * grad

    for (let x = 0; x < w; x++) {
      const u = x / Math.max(w - 1, 1)
      // Perspective-compressed clouds near horizon
      const n = fbm(u * 4.2 + 1.3, v * 2.8 + 0.7)
      const cloud = Math.max(
        0,
        Math.min(1, (n - (1 - preset.cloudDensity * 0.92)) * 2.4) * (1 - v * 0.35),
      )
      const idx = (y * w + x) * 4
      out[idx] = Math.round(baseR * (1 - cloud) + preset.cloudColor[0] * cloud)
      out[idx + 1] = Math.round(baseG * (1 - cloud) + preset.cloudColor[1] * cloud)
      out[idx + 2] = Math.round(baseB * (1 - cloud) + preset.cloudColor[2] * cloud)
      out[idx + 3] = 255
    }
  }
  return out
}

export function applySkyReplacement(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  options: SkyReplaceOptions,
): void {
  const w = source.width
  const h = source.height
  target.width = w
  target.height = h
  const ctx = target.getContext('2d')!
  ctx.drawImage(source, 0, 0)

  const img = ctx.getImageData(0, 0, w, h)
  const data = img.data
  const total = w * h
  const maxSkyY = Math.max(4, Math.round(h * (options.horizonLimit / 100)))

  // Build replacement sky pixel buffer
  let skyPixels: Uint8ClampedArray
  if (options.customSky) {
    const sc = document.createElement('canvas')
    sc.width = w
    sc.height = h
    const sctx = sc.getContext('2d')!
    sctx.drawImage(options.customSky, 0, 0, w, h)
    skyPixels = sctx.getImageData(0, 0, w, h).data
  } else {
    skyPixels = renderProceduralSky(w, h, options.preset)
  }

  // Estimate sky luminance & blue/white dominance from top rows
  const lumaThreshold = 215 - options.sensitivity * 1.75 // higher sensitivity = catches darker skies
  const mask = new Float32Array(total)
  const visited = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  const skyScore = (r: number, g: number, b: number, y: number): number => {
    const luma = 0.299 * r + 0.587 * g + 0.114 * b
    const blueBias = b - Math.min(r, g)
    const brightSky = (luma - lumaThreshold) / 55
    const blueSky = (blueBias - 14) / 48
    const raw = Math.max(brightSky, blueSky * 0.95)
    // Smoothly taper off approaching horizonLimit
    const verticalFade = 1 - Math.max(0, (y - maxSkyY * 0.78) / Math.max(1, maxSkyY * 0.25))
    return Math.max(0, Math.min(1, raw)) * Math.max(0, Math.min(1, verticalFade))
  }

  // Seed BFS across the top 2 rows
  for (let y = 0; y < Math.min(2, maxSkyY); y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x
      const i = p * 4
      if (skyScore(data[i], data[i + 1], data[i + 2], y) > 0.18) {
        visited[p] = 1
        queue[tail++] = p
      }
    }
  }

  while (head < tail) {
    const p = queue[head++]
    const x = p % w
    const y = (p - x) / w
    if (y >= maxSkyY) continue
    const i = p * 4
    const s = skyScore(data[i], data[i + 1], data[i + 2], y)
    mask[p] = s
    if (s < 0.22) continue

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
    if (y + 1 < maxSkyY && !visited[p + w]) {
      visited[p + w] = 1
      queue[tail++] = p + w
    }
  }

  // Soften sky mask edges for clean tree/building/hair silhouettes
  const passes = options.feather > 50 ? 2 : options.feather > 0 ? 1 : 0
  if (passes > 0) {
    const temp = new Float32Array(total)
    for (let pass = 0; pass < passes; pass++) {
      for (let y = 1; y < maxSkyY - 1; y++) {
        const row = y * w
        for (let x = 1; x < w - 1; x++) {
          const p = row + x
          temp[p] =
            (mask[p - w - 1] +
              mask[p - w] * 2 +
              mask[p - w + 1] +
              mask[p - 1] * 2 +
              mask[p] * 4 +
              mask[p + 1] * 2 +
              mask[p + w - 1] +
              mask[p + w] * 2 +
              mask[p + w + 1]) /
            16
        }
      }
      mask.set(temp)
    }
  }

  const opacity = options.opacity / 100
  const relightAmt = (options.relight / 100) * 0.28
  const [rtR, rtG, rtB] = options.preset.relightTint

  for (let p = 0; p < total; p++) {
    const i = p * 4
    const m = Math.max(0, Math.min(1, mask[p] * opacity))
    let r = data[i]
    let g = data[i + 1]
    let b = data[i + 2]

    // Subtle foreground relight harmonizes buildings/people with the new sky
    if (relightAmt > 0 && m < 0.98) {
      const fgWeight = (1 - m) * relightAmt
      r = r * (1 - fgWeight) + (r * (rtR / 255)) * fgWeight
      g = g * (1 - fgWeight) + (g * (rtG / 255)) * fgWeight
      b = b * (1 - fgWeight) + (b * (rtB / 255)) * fgWeight
    }

    if (m > 0.002) {
      r = r * (1 - m) + skyPixels[i] * m
      g = g * (1 - m) + skyPixels[i + 1] * m
      b = b * (1 - m) + skyPixels[i + 2] * m
    }

    data[i] = Math.round(Math.max(0, Math.min(255, r)))
    data[i + 1] = Math.round(Math.max(0, Math.min(255, g)))
    data[i + 2] = Math.round(Math.max(0, Math.min(255, b)))
  }

  ctx.putImageData(img, 0, 0)
}
