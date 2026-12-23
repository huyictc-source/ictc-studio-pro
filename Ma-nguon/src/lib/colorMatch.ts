import type { Lut } from '../types/lut'

const SAMPLE_EDGE = 192
const LUT_SIZE = 17

interface LabStats {
  meanL: number
  meanA: number
  meanB: number
  stdL: number
  stdA: number
  stdB: number
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function linearToSrgb(c: number): number {
  const v = Math.max(0, Math.min(1, c))
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
}

/** Björn Ottosson's OKLab: perceptually uniform without CIELAB's blue->purple shift. */
function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToRgb(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b

  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s

  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)]
}

function sampleOklabStats(bitmap: ImageBitmap): LabStats {
  const scale = Math.min(1, SAMPLE_EDGE / Math.max(bitmap.width, bitmap.height, 1))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, w, h)
  const pixels = ctx.getImageData(0, 0, w, h).data

  let sumL = 0
  let sumA = 0
  let sumB = 0
  let count = 0
  const Ls: number[] = []
  const As: number[] = []
  const Bs: number[] = []

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    const [L, a, b] = rgbToOklab(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255)
    Ls.push(L)
    As.push(a)
    Bs.push(b)
    sumL += L
    sumA += a
    sumB += b
    count++
  }

  if (count === 0) {
    return { meanL: 0.5, meanA: 0, meanB: 0, stdL: 0.2, stdA: 0.05, stdB: 0.05 }
  }

  const meanL = sumL / count
  const meanA = sumA / count
  const meanB = sumB / count

  let varL = 0
  let varA = 0
  let varB = 0
  for (let i = 0; i < count; i++) {
    const dL = Ls[i] - meanL
    const dA = As[i] - meanA
    const dB = Bs[i] - meanB
    varL += dL * dL
    varA += dA * dA
    varB += dB * dB
  }

  return {
    meanL,
    meanA,
    meanB,
    stdL: Math.max(0.04, Math.sqrt(varL / count)),
    stdA: Math.max(0.015, Math.sqrt(varA / count)),
    stdB: Math.max(0.015, Math.sqrt(varB / count)),
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/**
 * Computes an Evoto/Kumoo-style Smart Color Match 3D LUT by transferring
 * perceptual OKLab tone & colour distribution from `reference` onto `source`.
 */
export function buildColorMatchLut(
  source: ImageBitmap,
  reference: ImageBitmap,
  referenceName: string,
): Lut {
  const src = sampleOklabStats(source)
  const ref = sampleOklabStats(reference)

  // Damped scale ratios prevent harsh clipping or neon saturation on mismatched scenes.
  const scaleL = clamp(ref.stdL / src.stdL, 0.72, 1.38)
  const scaleA = clamp(ref.stdA / src.stdA, 0.6, 1.55)
  const scaleB = clamp(ref.stdB / src.stdB, 0.6, 1.55)
  const shiftL = clamp(ref.meanL - src.meanL, -0.18, 0.18) * 0.72
  const shiftA = clamp(ref.meanA - src.meanA, -0.12, 0.12)
  const shiftB = clamp(ref.meanB - src.meanB, -0.14, 0.14)

  const data: number[] = []
  const denom = LUT_SIZE - 1

  // .cube / WebGL3D ordering: R fastest, then G, then B.
  for (let bi = 0; bi < LUT_SIZE; bi++) {
    const bVal = bi / denom
    for (let gi = 0; gi < LUT_SIZE; gi++) {
      const gVal = gi / denom
      for (let ri = 0; ri < LUT_SIZE; ri++) {
        const rVal = ri / denom
        const [L, a, b] = rgbToOklab(rVal, gVal, bVal)

        // Anchor pure black & pure white smoothly so shadows/highlights stay clean.
        const midAnchor = Math.sin(clamp(L, 0, 1) * Math.PI)
        const targetL = clamp(
          src.meanL + shiftL + (L - src.meanL) * scaleL,
          0,
          1,
        )
        const outL = L + (targetL - L) * (0.35 + 0.65 * midAnchor)
        const outA = a + ((src.meanA + shiftA + (a - src.meanA) * scaleA) - a) * (0.4 + 0.6 * midAnchor)
        const outB = b + ((src.meanB + shiftB + (b - src.meanB) * scaleB) - b) * (0.4 + 0.6 * midAnchor)

        const [outR, outG, outBlue] = oklabToRgb(outL, outA, outB)
        data.push(
          Number(clamp(outR, 0, 1).toFixed(5)),
          Number(clamp(outG, 0, 1).toFixed(5)),
          Number(clamp(outBlue, 0, 1).toFixed(5)),
        )
      }
    }
  }

  const cleanName = referenceName.replace(/\.[^.]+$/, '').slice(0, 48) || 'Ảnh mẫu'
  return {
    id: crypto.randomUUID(),
    title: `Khớp màu · ${cleanName}`,
    size: LUT_SIZE,
    data,
    amount: 0.85,
    domainMin: [0, 0, 0],
    domainMax: [1, 1, 1],
  }
}

/** Serialises any active 3D LUT back to an industry-standard `.cube` file. */
export function serialiseCube(lut: Lut): string {
  const lines = [
    `TITLE "${lut.title.replaceAll('"', '')}"`,
    `LUT_3D_SIZE ${lut.size}`,
    `DOMAIN_MIN ${lut.domainMin.join(' ')}`,
    `DOMAIN_MAX ${lut.domainMax.join(' ')}`,
    '',
  ]
  for (let i = 0; i < lut.data.length; i += 3) {
    lines.push(
      `${lut.data[i].toFixed(6)} ${lut.data[i + 1].toFixed(6)} ${lut.data[i + 2].toFixed(6)}`,
    )
  }
  return lines.join('\n') + '\n'
}

/** Measures median perceived luminance (0..1) of a bitmap for Smart Batch Exposure Sync. */
export function measureMedianLuminance(bitmap: ImageBitmap): number {
  const scale = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height, 1))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, w, h)
  const pixels = ctx.getImageData(0, 0, w, h).data
  const lums: number[] = []
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] > 128) {
      lums.push((0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255)
    }
  }
  if (!lums.length) return 0.5
  lums.sort((a, b) => a - b)
  return lums[Math.floor(lums.length * 0.5)]
}
