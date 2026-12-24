import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { detectFaces } from './faceAi'

export type FaceDetectionStatus = 'detected' | 'none' | 'error'

export type SceneCategory =
  | 'portrait_studio'
  | 'portrait_backlit'
  | 'portrait_group'
  | 'wedding'
  | 'landscape'
  | 'night'
  | 'sunset_warm'
  | 'high_key'
  | 'low_key'
  | 'general'

export interface DiagnosticIssue {
  id: string
  category: 'lighting' | 'color' | 'detail' | 'portrait'
  severity: 'info' | 'low' | 'medium' | 'high'
  confidence: number // 0..1
  title: string
  region: string
  detail: string
  recommendation: string
}

export interface FaceLightSample {
  faceIndex: number
  medianLinearLum: number
  foreheadSpecularPct: number
  evDiffFromBg: number // negative => backlit face darker than bg
  cheekRgb: [number, number, number]
}

export interface QualityScoreBreakdown {
  overall: number // 0..100 weighted from measured sub-scores
  lighting: number // 0..100
  color: number // 0..100
  sharpness: number // 0..100
  noise: number // 0..100
  skin: number | null // 0..100 when faces detected, else null
  formulaNote: string
}

export interface DeepImageAnalysis {
  width: number
  height: number
  totalPixels: number

  // 1. Linear radiometric lighting
  percentiles: { p1: number; p5: number; p10: number; p50: number; p90: number; p95: number; p99: number }
  medianLinearLum: number
  medianDisplayLum: number
  dynamicRangeStops: number
  channelClipHigh: { r: number; g: number; b: number; any: number } // %
  channelClipLow: { r: number; g: number; b: number; any: number } // %
  isHighKey: boolean
  isLowKey: boolean
  isBacklit: boolean
  hazeLevel: number

  // 2. Color & White Balance (neutral-guided + mixed lighting + intentional tint guard)
  neutralSamplePct: number
  wbConfidence: number // 0..1
  mixedLighting: boolean
  intentionalWarmScene: boolean
  suggestedEv: number
  suggestedTemp: number
  suggestedTint: number
  avgSaturation: number
  dominantCast: string

  // 3. Native-resolution detail & noise (sampled 1:1 from original bitmap patches)
  sharpnessIndex: number // Laplacian variance normalized 0..100
  lumaNoise: number // 0..100
  chromaNoise: number // 0..100
  jpegBlockiness: number // 0..100
  blurRisk: 'none' | 'mild' | 'strong'

  // 4. Semantic / Face detection (explicitly separates 'none' vs 'error')
  faceStatus: FaceDetectionStatus
  faceError?: string
  faces: NormalizedLandmark[][]
  faceSamples: FaceLightSample[]

  // 5. Scene classification & Vietnamese diagnostics
  sceneCategory: SceneCategory
  sceneLabel: string
  issues: DiagnosticIssue[]
  quality: QualityScoreBreakdown
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Exact IEC 61966-2-1 sRGB EOTF (display 0..1 -> scene-linear 0..1). */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

/** Exact sRGB OETF (linear 0..1 -> display 0..1). */
export function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055
}

const analysisCache = new WeakMap<ImageBitmap, Promise<DeepImageAnalysis>>()

/**
 * Shared deep image analyzer cached per ImageBitmap.
 * Zero artificial delays; performs real linear radiometric stats, neutral-pixel
 * WB estimation, native-resolution patch noise/sharpness measurement, and
 * offline MediaPipe 468-pt face telemetry.
 */
export function analyzeImageDeep(
  bitmap: ImageBitmap,
  options: { skipFaces?: boolean; onStage?: (stage: number, text: string) => void } = {},
): Promise<DeepImageAnalysis> {
  if (!options.skipFaces && !options.onStage) {
    const cached = analysisCache.get(bitmap)
    if (cached) return cached
  }
  const p = runAnalysis(bitmap, options)
  if (!options.skipFaces && !options.onStage) {
    analysisCache.set(bitmap, p)
  }
  return p
}

/**
 * Fast synchronous-friendly radiometric offset derived from the shared engine
 * (used by Adaptive Preset & AI Album Sync so all tools agree on exact EV/WB).
 */
export function measureQuickRadiometric(bitmap: ImageBitmap): {
  exposure: number
  temperature: number
  tint: number
  wbConfidence: number
  medianLinearLum: number
  isHighKey: boolean
  isLowKey: boolean
} {
  const sample = sampleGlobalCanvas(bitmap, 320)
  const rad = computeRadiometrics(sample.data)
  return {
    exposure: rad.suggestedEv,
    temperature: rad.suggestedTemp,
    tint: rad.suggestedTint,
    wbConfidence: rad.wbConfidence,
    medianLinearLum: rad.medianLinearLum,
    isHighKey: rad.isHighKey,
    isLowKey: rad.isLowKey,
  }
}

function sampleGlobalCanvas(bitmap: ImageBitmap, maxWidth = 420) {
  const w = Math.min(maxWidth, Math.max(1, bitmap.width))
  const h = Math.max(1, Math.round((w * bitmap.height) / Math.max(1, bitmap.width)))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data
  return { canvas, data, width: w, height: h }
}

function computeRadiometrics(px: Uint8ClampedArray) {
  const linLums: number[] = []
  const dispLums: number[] = []
  let valid = 0
  let clipHiR = 0, clipHiG = 0, clipHiB = 0, clipHiAny = 0
  let clipLoR = 0, clipLoG = 0, clipLoB = 0, clipLoAny = 0
  let sumMinCh = 0
  let sumSat = 0
  let brightWhiteCount = 0
  let warmSunsetCount = 0

  // Near-neutral pixels split into shadow/mid/highlight for mixed-lighting check
  let nR = 0, nG = 0, nB = 0, nCount = 0
  let shR = 0, shB = 0, shN = 0
  let hiR = 0, hiB = 0, hiN = 0
  let fbR = 0, fbG = 0, fbB = 0, fbN = 0

  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    valid++
    const r = px[i] / 255
    const g = px[i + 1] / 255
    const b = px[i + 2] / 255

    const lr = srgbToLinear(r)
    const lg = srgbToLinear(g)
    const lb = srgbToLinear(b)
    const linLum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
    const dispLum = 0.2126 * r + 0.7152 * g + 0.0722 * b

    linLums.push(linLum)
    dispLums.push(dispLum)

    const hiRFlag = px[i] >= 252
    const hiGFlag = px[i + 1] >= 252
    const hiBFlag = px[i + 2] >= 252
    if (hiRFlag) clipHiR++
    if (hiGFlag) clipHiG++
    if (hiBFlag) clipHiB++
    if (hiRFlag || hiGFlag || hiBFlag) clipHiAny++

    const loRFlag = px[i] <= 3
    const loGFlag = px[i + 1] <= 3
    const loBFlag = px[i + 2] <= 3
    if (loRFlag) clipLoR++
    if (loGFlag) clipLoG++
    if (loBFlag) clipLoB++
    if (loRFlag && loGFlag && loBFlag) clipLoAny++

    const maxC = Math.max(r, g, b)
    const minC = Math.min(r, g, b)
    const chroma = maxC - minC
    const sat = maxC > 1e-4 ? chroma / maxC : 0
    sumMinCh += minC
    sumSat += sat

    if (dispLum > 0.86 && chroma < 0.08) brightWhiteCount++
    if (r > g + 0.14 && g > b + 0.08 && dispLum > 0.25 && dispLum < 0.85) warmSunsetCount++

    // Reliable near-neutral WB candidate: not clipped, low chroma
    if (dispLum > 0.14 && dispLum < 0.9 && !hiRFlag && !hiGFlag && !hiBFlag) {
      fbR += lr; fbG += lg; fbB += lb; fbN++
      if (chroma < 0.13) {
        nR += lr; nG += lg; nB += lb; nCount++
        if (dispLum < 0.42) { shR += lr; shB += lb; shN++ }
        else if (dispLum > 0.58) { hiR += lr; hiB += lb; hiN++ }
      }
    }
  }

  linLums.sort((a, b) => a - b)
  dispLums.sort((a, b) => a - b)
  const at = (arr: number[], q: number) => arr[Math.min(arr.length - 1, Math.floor(arr.length * q))] ?? 0

  const percentiles = {
    p1: at(linLums, 0.01),
    p5: at(linLums, 0.05),
    p10: at(linLums, 0.1),
    p50: at(linLums, 0.5),
    p90: at(linLums, 0.9),
    p95: at(linLums, 0.95),
    p99: at(linLums, 0.99),
  }
  const medianLinearLum = percentiles.p50
  const medianDisplayLum = at(dispLums, 0.5)
  const dynamicRangeStops = Number(
    clamp(Math.log2(Math.max(0.002, percentiles.p99) / Math.max(0.001, percentiles.p1)), 1, 12).toFixed(1),
  )

  const pct = (c: number) => (valid > 0 ? Number(((c / valid) * 100).toFixed(2)) : 0)
  const channelClipHigh = { r: pct(clipHiR), g: pct(clipHiG), b: pct(clipHiB), any: pct(clipHiAny) }
  const channelClipLow = { r: pct(clipLoR), g: pct(clipLoG), b: pct(clipLoB), any: pct(clipLoAny) }
  const hazeLevel = valid > 0 ? sumMinCh / valid : 0.12
  const avgSaturation = valid > 0 ? sumSat / valid : 0.25

  const whiteBackdropPct = pct(brightWhiteCount)
  const warmSunsetPct = pct(warmSunsetCount)
  const isHighKey = whiteBackdropPct > 28 && medianDisplayLum > 0.64
  const isLowKey = medianDisplayLum < 0.22 && percentiles.p90 < 0.42
  const intentionalWarmScene = warmSunsetPct > 18

  const neutralSamplePct = pct(nCount)
  const wbConfidence = clamp(neutralSamplePct / 18, 0.15, 1)

  // Mixed lighting check: shadow neutrals vs highlight neutrals disagree in R/B ratio
  let mixedLighting = false
  if (shN > 30 && hiN > 30) {
    const shRatio = (shR / shN) / Math.max(1e-4, shB / shN)
    const hiRatio = (hiR / hiN) / Math.max(1e-4, hiB / hiN)
    if (Math.abs(Math.log2(shRatio / Math.max(1e-4, hiRatio))) > 0.35) {
      mixedLighting = true
    }
  }

  // Target linear mid-grey 0.18 (~display 0.46), protecting intentional high-key / low-key
  let suggestedEv = 0
  if (isHighKey) {
    suggestedEv = clamp(Math.log2(0.32 / Math.max(0.06, medianLinearLum)) * 0.25, -0.35, 0.25)
  } else if (isLowKey) {
    suggestedEv = clamp(Math.log2(0.07 / Math.max(0.01, medianLinearLum)) * 0.35, -0.2, 0.55)
  } else {
    suggestedEv = clamp(Math.log2(0.18 / Math.max(0.015, medianLinearLum)) * 0.38, -0.75, 0.95)
  }
  suggestedEv = Number(suggestedEv.toFixed(2))

  let suggestedTemp = 0
  let suggestedTint = 0
  let dominantCast = 'Trung tính'
  const useNeutral = nCount >= 60
  const mr = useNeutral ? nR / nCount : fbN > 0 ? fbR / fbN : 0.2
  const mg = useNeutral ? nG / nCount : fbN > 0 ? fbG / fbN : 0.2
  const mb = useNeutral ? nB / nCount : fbN > 0 ? fbB / fbN : 0.2
  const avg = Math.max(0.01, (mr + mg + mb) / 3)
  const damp = (useNeutral ? wbConfidence : 0.3) * (intentionalWarmScene ? 0.3 : 1) * (mixedLighting ? 0.65 : 1)

  suggestedTemp = Math.round(clamp(((mb - mr) / avg) * 32 * damp, -20, 20))
  suggestedTint = Math.round(clamp(((mg - (mr + mb) / 2) / avg) * 28 * damp, -14, 14))

  if (suggestedTemp <= -6) dominantCast = intentionalWarmScene ? 'Ánh hoàng hôn / đèn ấm' : 'Ám vàng ấm'
  else if (suggestedTemp >= 6) dominantCast = 'Ám xanh lạnh'
  else if (suggestedTint <= -5) dominantCast = 'Ám xanh lá'
  else if (suggestedTint >= 5) dominantCast = 'Ám hồng tím'

  return {
    percentiles,
    medianLinearLum,
    medianDisplayLum,
    dynamicRangeStops,
    channelClipHigh,
    channelClipLow,
    isHighKey,
    isLowKey,
    hazeLevel,
    avgSaturation,
    neutralSamplePct,
    wbConfidence,
    mixedLighting,
    intentionalWarmScene,
    suggestedEv,
    suggestedTemp,
    suggestedTint,
    dominantCast,
  }
}

/**
 * Samples 9 native-resolution (1:1) 64×64 patches directly from the original
 * ImageBitmap to measure genuine sharpness (Laplacian), luminance/chroma noise
 * (from flattest patches), and 8×8 JPEG blockiness.
 */
function measureNativeDetailAndNoise(bitmap: ImageBitmap) {
  const ps = Math.min(64, bitmap.width, bitmap.height)
  if (ps < 16) {
    return { sharpnessIndex: 50, lumaNoise: 10, chromaNoise: 8, jpegBlockiness: 0, blurRisk: 'none' as const }
  }
  const c = document.createElement('canvas')
  c.width = ps
  c.height = ps
  const ctx = c.getContext('2d', { willReadFrequently: true })!

  const lapVals: number[] = []
  const flatLumaStds: number[] = []
  const flatChromaStds: number[] = []
  let blockRatioSum = 0
  let blockPatches = 0

  const fracs = [0.22, 0.5, 0.78]
  for (const fy of fracs) {
    for (const fx of fracs) {
      const sx = Math.max(0, Math.min(bitmap.width - ps, Math.round(bitmap.width * fx - ps / 2)))
      const sy = Math.max(0, Math.min(bitmap.height - ps, Math.round(bitmap.height * fy - ps / 2)))
      ctx.drawImage(bitmap, sx, sy, ps, ps, 0, 0, ps, ps)
      const d = ctx.getImageData(0, 0, ps, ps).data

      const luma = new Float32Array(ps * ps)
      const cb = new Float32Array(ps * ps)
      const cr = new Float32Array(ps * ps)
      for (let i = 0; i < ps * ps; i++) {
        const r = d[i * 4]
        const g = d[i * 4 + 1]
        const b = d[i * 4 + 2]
        luma[i] = 0.299 * r + 0.587 * g + 0.114 * b
        cb[i] = -0.1687 * r - 0.3313 * g + 0.5 * b
        cr[i] = 0.5 * r - 0.4187 * g - 0.0813 * b
      }

      // Laplacian energy & residual noise
      let lapSum = 0
      let lapCnt = 0
      let resSum = 0
      let cResSum = 0
      let edgeBoundary = 0, edgeBoundaryCnt = 0
      let innerDiff = 0, innerDiffCnt = 0

      for (let y = 1; y < ps - 1; y++) {
        for (let x = 1; x < ps - 1; x++) {
          const idx = y * ps + x
          const lap = Math.abs(
            4 * luma[idx] - luma[idx - 1] - luma[idx + 1] - luma[idx - ps] - luma[idx + ps],
          )
          lapSum += lap
          lapCnt++

          // Local mean residual for noise estimation
          const avgL = (luma[idx - 1] + luma[idx + 1] + luma[idx - ps] + luma[idx + ps]) * 0.25
          resSum += Math.abs(luma[idx] - avgL)
          const avgCb = (cb[idx - 1] + cb[idx + 1] + cb[idx - ps] + cb[idx + ps]) * 0.25
          const avgCr = (cr[idx - 1] + cr[idx + 1] + cr[idx - ps] + cr[idx + ps]) * 0.25
          cResSum += Math.abs(cb[idx] - avgCb) + Math.abs(cr[idx] - avgCr)

          const dx = Math.abs(luma[idx] - luma[idx - 1])
          if ((sx + x) % 8 === 0) {
            edgeBoundary += dx
            edgeBoundaryCnt++
          } else {
            innerDiff += dx
            innerDiffCnt++
          }
        }
      }

      const meanLap = lapCnt > 0 ? lapSum / lapCnt : 0
      lapVals.push(meanLap)
      flatLumaStds.push(lapCnt > 0 ? resSum / lapCnt : 0)
      flatChromaStds.push(lapCnt > 0 ? cResSum / (lapCnt * 2) : 0)

      if (edgeBoundaryCnt > 0 && innerDiffCnt > 0) {
        const ratio = (edgeBoundary / edgeBoundaryCnt) / Math.max(0.4, innerDiff / innerDiffCnt)
        blockRatioSum += ratio
        blockPatches++
      }
    }
  }

  // Sharpness comes from top-3 sharpest patches (ignoring smooth skies/bokeh)
  lapVals.sort((a, b) => b - a)
  const topSharp = (lapVals[0] + (lapVals[1] ?? lapVals[0]) + (lapVals[2] ?? lapVals[0])) / 3
  const sharpnessIndex = Math.round(clamp((topSharp / 28) * 100, 0, 100))

  // Noise comes from flattest 2 patches (minimum structure)
  flatLumaStds.sort((a, b) => a - b)
  flatChromaStds.sort((a, b) => a - b)
  const lumaNoise = Math.round(clamp(((flatLumaStds[0] + (flatLumaStds[1] ?? flatLumaStds[0])) / 2) * 11, 0, 100))
  const chromaNoise = Math.round(clamp(((flatChromaStds[0] + (flatChromaStds[1] ?? flatChromaStds[0])) / 2) * 16, 0, 100))

  const avgBlockRatio = blockPatches > 0 ? blockRatioSum / blockPatches : 1
  const jpegBlockiness = Math.round(clamp((avgBlockRatio - 1.08) * 140, 0, 100))
  const blurRisk: 'none' | 'mild' | 'strong' =
    sharpnessIndex < 16 ? 'strong' : sharpnessIndex < 32 ? 'mild' : 'none'

  c.width = 0
  c.height = 0
  return { sharpnessIndex, lumaNoise, chromaNoise, jpegBlockiness, blurRisk }
}

function measureFaceLightSamples(
  px: Uint8ClampedArray,
  w: number,
  h: number,
  faces: NormalizedLandmark[][],
  globalLinearLum: number,
): FaceLightSample[] {
  return faces.map((lm, faceIndex) => {
    let minX = 1, maxX = 0, minY = 1, maxY = 0
    for (const p of lm) {
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.y < minY) minY = p.y
      if (p.y > maxY) maxY = p.y
    }
    const x0 = clamp(Math.floor(minX * w), 0, w - 1)
    const x1 = clamp(Math.ceil(maxX * w), x0 + 1, w)
    const y0 = clamp(Math.floor(minY * h), 0, h - 1)
    const y1 = clamp(Math.ceil(maxY * h), y0 + 1, h)

    const lums: number[] = []
    let specCount = 0
    let total = 0
    let crSum = 0, cgSum = 0, cbSum = 0, cheekN = 0

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4
        const r = px[i] / 255
        const g = px[i + 1] / 255
        const b = px[i + 2] / 255
        const lin = 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
        lums.push(lin)
        total++
        if (y < y0 + (y1 - y0) * 0.38 && (r + g + b) / 3 > 0.88) specCount++
        // Mid-cheek region for per-face skin tone sample (excluding eyes/mouth/specular)
        const ry = (y - y0) / Math.max(1, y1 - y0)
        const rx = (x - x0) / Math.max(1, x1 - x0)
        if (ry > 0.48 && ry < 0.72 && ((rx > 0.16 && rx < 0.36) || (rx > 0.64 && rx < 0.84)) && r > g && r < 0.92) {
          crSum += px[i]; cgSum += px[i + 1]; cbSum += px[i + 2]; cheekN++
        }
      }
    }
    lums.sort((a, b) => a - b)
    const medianLinearLum = lums[Math.floor(lums.length * 0.5)] ?? globalLinearLum
    const evDiffFromBg = Number(
      Math.log2(Math.max(0.005, medianLinearLum) / Math.max(0.005, globalLinearLum)).toFixed(2),
    )
    return {
      faceIndex,
      medianLinearLum,
      foreheadSpecularPct: total > 0 ? Number(((specCount / total) * 100).toFixed(1)) : 0,
      evDiffFromBg,
      cheekRgb:
        cheekN > 0
          ? [Math.round(crSum / cheekN), Math.round(cgSum / cheekN), Math.round(cbSum / cheekN)]
          : [200, 165, 145],
    }
  })
}

async function runAnalysis(
  bitmap: ImageBitmap,
  options: { skipFaces?: boolean; onStage?: (stage: number, text: string) => void },
): Promise<DeepImageAnalysis> {
  const totalPixels = bitmap.width * bitmap.height
  const mpLabel = (totalPixels / 1_000_000).toFixed(1)
  options.onStage?.(1, `Đang đo ánh sáng tuyến tính & dải màu (${mpLabel} MP)…`)

  const sample = sampleGlobalCanvas(bitmap, 420)
  const rad = computeRadiometrics(sample.data)

  options.onStage?.(2, 'Đo độ nét, nhiễu sáng/màu & nén JPEG ở độ phân giải gốc 1:1…')
  const detail = measureNativeDetailAndNoise(bitmap)

  let faceStatus: FaceDetectionStatus = 'none'
  let faceError: string | undefined
  let faces: NormalizedLandmark[][] = []

  if (!options.skipFaces) {
    options.onStage?.(3, 'Chạy AI nhận diện 468 điểm khuôn mặt (Offline)…')
    try {
      faces = await detectFaces(sample.canvas)
      faceStatus = faces.length > 0 ? 'detected' : 'none'
    } catch (err) {
      faceStatus = 'error'
      faceError = err instanceof Error ? err.message : 'Không khởi tạo được mô hình nhận diện khuôn mặt.'
      faces = []
    }
  }

  const faceSamples =
    faces.length > 0
      ? measureFaceLightSamples(sample.data, sample.width, sample.height, faces, rad.medianLinearLum)
      : []

  // Release temporary sample canvas
  sample.canvas.width = 0
  sample.canvas.height = 0

  const avgFaceEvDiff =
    faceSamples.length > 0
      ? faceSamples.reduce((s, f) => s + f.evDiffFromBg, 0) / faceSamples.length
      : 0
  const isBacklit =
    faceSamples.length > 0 && (avgFaceEvDiff < -0.55 || (rad.channelClipHigh.any > 4 && rad.medianLinearLum < 0.14))

  let sceneCategory: SceneCategory = 'general'
  let sceneLabel = 'Ảnh tổng hợp / Đời thường'
  if (faces.length > 1) {
    sceneCategory = 'portrait_group'
    sceneLabel = `Chân dung nhóm (${faces.length} khuôn mặt)`
  } else if (faces.length === 1) {
    if (isBacklit) {
      sceneCategory = 'portrait_backlit'
      sceneLabel = 'Chân dung ngược sáng'
    } else if (rad.isHighKey) {
      sceneCategory = 'wedding'
      sceneLabel = 'Chân dung sáng trong / Ảnh cưới'
    } else {
      sceneCategory = 'portrait_studio'
      sceneLabel = 'Chân dung Studio / Ngoại cảnh'
    }
  } else if (rad.isLowKey) {
    sceneCategory = 'night'
    sceneLabel = 'Ảnh đêm / Thiếu sáng'
  } else if (rad.intentionalWarmScene) {
    sceneCategory = 'sunset_warm'
    sceneLabel = 'Hoàng hôn / Ánh đèn ấm'
  } else if (rad.isHighKey) {
    sceneCategory = 'high_key'
    sceneLabel = 'Ảnh nền sáng (High-key)'
  } else {
    sceneCategory = 'landscape'
    sceneLabel = 'Phong cảnh & Du lịch'
  }

  // Build structured Vietnamese diagnostics
  const issues: DiagnosticIssue[] = []
  if (isBacklit) {
    issues.push({
      id: 'backlit',
      category: 'lighting',
      severity: 'high',
      confidence: 0.9,
      title: 'Chủ thể ngược sáng',
      region: 'Khuôn mặt so với hậu cảnh',
      detail: `Mặt tối hơn nền ${Math.abs(avgFaceEvDiff).toFixed(1)} EV.`,
      recommendation: 'Nâng sáng riêng khuôn mặt & nén nhẹ vùng sáng nền.',
    })
  } else if (Math.abs(rad.suggestedEv) >= 0.2) {
    issues.push({
      id: 'exposure',
      category: 'lighting',
      severity: Math.abs(rad.suggestedEv) > 0.45 ? 'medium' : 'low',
      confidence: 0.85,
      title: rad.suggestedEv > 0 ? 'Ảnh hơi thiếu sáng' : 'Ảnh hơi dư sáng',
      region: 'Toàn khung hình',
      detail: `Trung vị tuyến tính ${(rad.medianLinearLum * 100).toFixed(0)}%, dải động ${rad.dynamicRangeStops} stops.`,
      recommendation: `Điều chỉnh phơi sáng khoảng ${rad.suggestedEv > 0 ? '+' : ''}${rad.suggestedEv.toFixed(2)} EV.`,
    })
  }

  const maxClipCh = Math.max(rad.channelClipHigh.r, rad.channelClipHigh.g, rad.channelClipHigh.b)
  if (maxClipCh > 2.5) {
    const chName =
      rad.channelClipHigh.r === maxClipCh ? 'Đỏ (R)' : rad.channelClipHigh.g === maxClipCh ? 'Lục (G)' : 'Lam (B)'
    issues.push({
      id: 'highlight_clip',
      category: 'lighting',
      severity: maxClipCh > 8 ? 'high' : 'medium',
      confidence: 0.92,
      title: `Cháy vùng sáng kênh ${chName} (${maxClipCh.toFixed(1)}%)`,
      region: 'Vùng sáng cao / Váy trắng / Bầu trời',
      detail: `R:${rad.channelClipHigh.r}% · G:${rad.channelClipHigh.g}% · B:${rad.channelClipHigh.b}% chạm trần.`,
      recommendation: 'Nén Highlights & bật cuộn vùng sáng mềm (Film Print roll-off).',
    })
  }

  if (rad.mixedLighting) {
    issues.push({
      id: 'mixed_wb',
      category: 'color',
      severity: 'medium',
      confidence: 0.78,
      title: 'Phát hiện ánh sáng hỗn hợp',
      region: 'Vùng tối và vùng sáng lệch nhiệt màu',
      detail: 'Ánh đèn trong nhà pha ánh sáng trời — đã tự giảm mức cân WB để giữ tự nhiên.',
      recommendation: 'Tinh chỉnh nhẹ Nhiệt màu hoặc tách chỉnh riêng chủ thể/nền.',
    })
  } else if (Math.abs(rad.suggestedTemp) >= 6 || Math.abs(rad.suggestedTint) >= 5) {
    issues.push({
      id: 'wb_cast',
      category: 'color',
      severity: Math.abs(rad.suggestedTemp) >= 12 ? 'medium' : 'low',
      confidence: rad.wbConfidence,
      title: `${rad.dominantCast} (độ tin cậy ${Math.round(rad.wbConfidence * 100)}%)`,
      region: `Dựa trên ${rad.neutralSamplePct.toFixed(1)}% vùng trung tính`,
      detail: `Đề xuất Nhiệt màu ${rad.suggestedTemp > 0 ? '+' : ''}${rad.suggestedTemp}, Sắc độ ${rad.suggestedTint > 0 ? '+' : ''}${rad.suggestedTint}.`,
      recommendation: rad.intentionalWarmScene
        ? 'Giữ lại phần lớn sắc ấm tự nhiên của cảnh.'
        : 'Cân bằng trắng nhẹ để màu da và vùng trắng sạch hơn.',
    })
  }

  if (detail.lumaNoise > 32 || detail.chromaNoise > 28) {
    issues.push({
      id: 'noise',
      category: 'detail',
      severity: detail.lumaNoise > 55 ? 'high' : 'medium',
      confidence: 0.86,
      title: `Nhiễu hạt cao (Sáng ${detail.lumaNoise} / Màu ${detail.chromaNoise})`,
      region: 'Vùng tối và mảng trơn ở độ phân giải gốc 1:1',
      detail: 'Khử nhiễu trước khi tăng nét để tránh làm nổi hạt.',
      recommendation: 'Bật khử nhiễu chọn lọc giữ biên trước khi tăng nét.',
    })
  }

  if (detail.blurRisk !== 'none') {
    issues.push({
      id: 'blur',
      category: 'detail',
      severity: detail.blurRisk === 'strong' ? 'high' : 'low',
      confidence: 0.82,
      title: detail.blurRisk === 'strong' ? 'Ảnh có dấu hiệu mờ / rung tay' : 'Độ nét gốc hơi mềm',
      region: 'Đo Laplacian 1:1 trên 9 vùng ảnh',
      detail: `Chỉ số nét thực tế ${detail.sharpnessIndex}/100 (không thể khôi phục chi tiết vốn không có).`,
      recommendation: 'Tăng nét nhẹ có chống viền trắng (Anti-Halo), tránh đẩy quá mức.',
    })
  }

  if (faceStatus === 'error') {
    issues.push({
      id: 'face_error',
      category: 'portrait',
      severity: 'info',
      confidence: 1,
      title: 'Mô hình AI khuôn mặt không khởi tạo được',
      region: 'Hệ thống nhận diện khuôn mặt',
      detail: faceError || 'Chuyển sang chế độ chỉnh màu & ánh sáng tổng thể.',
      recommendation: 'Kiểm tra tệp mô hình MediaPipe hoặc thử lại.',
    })
  } else if (faces.length > 0) {
    const maxShine = Math.max(...faceSamples.map((f) => f.foreheadSpecularPct))
    if (maxShine > 12) {
      issues.push({
        id: 'skin_shine',
        category: 'portrait',
        severity: 'low',
        confidence: 0.8,
        title: `Có vùng bóng dầu trên trán/má (${maxShine}%)`,
        region: 'Vùng sáng trên khuôn mặt',
        detail: 'Phản sáng mạnh trên da có thể làm mất khối.',
        recommendation: 'Giảm bóng dầu nhẹ (Skin Deshine 10–18) và giữ kết cấu lỗ chân lông.',
      })
    }
  }

  // Formula-based 100-point quality breakdown (zero decorative numbers)
  const lightingScore = Math.round(
    clamp(
      100 - Math.abs(rad.suggestedEv) * 32 - maxClipCh * 2.2 - rad.channelClipLow.any * 1.4 - (isBacklit ? 14 : 0),
      25,
      100,
    ),
  )
  const colorScore = Math.round(
    clamp(100 - Math.abs(rad.suggestedTemp) * 1.6 - Math.abs(rad.suggestedTint) * 1.8 - (rad.mixedLighting ? 10 : 0), 35, 100),
  )
  const sharpnessScore = Math.round(clamp(25 + detail.sharpnessIndex * 0.75, 20, 100))
  const noiseScore = Math.round(clamp(100 - detail.lumaNoise * 0.65 - detail.chromaNoise * 0.45 - detail.jpegBlockiness * 0.25, 25, 100))
  const skinScore =
    faces.length > 0
      ? Math.round(
          clamp(
            95 - Math.max(...faceSamples.map((f) => f.foreheadSpecularPct)) * 0.9 - (isBacklit ? 15 : 0),
            40,
            100,
          ),
        )
      : null

  const overall = Math.round(
    skinScore !== null
      ? lightingScore * 0.3 + colorScore * 0.22 + sharpnessScore * 0.2 + noiseScore * 0.13 + skinScore * 0.15
      : lightingScore * 0.35 + colorScore * 0.25 + sharpnessScore * 0.25 + noiseScore * 0.15,
  )

  return {
    width: bitmap.width,
    height: bitmap.height,
    totalPixels,
    percentiles: rad.percentiles,
    medianLinearLum: rad.medianLinearLum,
    medianDisplayLum: rad.medianDisplayLum,
    dynamicRangeStops: rad.dynamicRangeStops,
    channelClipHigh: rad.channelClipHigh,
    channelClipLow: rad.channelClipLow,
    isHighKey: rad.isHighKey,
    isLowKey: rad.isLowKey,
    isBacklit,
    hazeLevel: rad.hazeLevel,
    neutralSamplePct: rad.neutralSamplePct,
    wbConfidence: rad.wbConfidence,
    mixedLighting: rad.mixedLighting,
    intentionalWarmScene: rad.intentionalWarmScene,
    suggestedEv: rad.suggestedEv,
    suggestedTemp: rad.suggestedTemp,
    suggestedTint: rad.suggestedTint,
    avgSaturation: rad.avgSaturation,
    dominantCast: rad.dominantCast,
    sharpnessIndex: detail.sharpnessIndex,
    lumaNoise: detail.lumaNoise,
    chromaNoise: detail.chromaNoise,
    jpegBlockiness: detail.jpegBlockiness,
    blurRisk: detail.blurRisk,
    faceStatus,
    faceError,
    faces,
    faceSamples,
    sceneCategory,
    sceneLabel,
    issues,
    quality: {
      overall,
      lighting: lightingScore,
      color: colorScore,
      sharpness: sharpnessScore,
      noise: noiseScore,
      skin: skinScore,
      formulaNote:
        skinScore !== null
          ? 'Ánh sáng 30% · Màu 22% · Độ nét 20% · Nhiễu 13% · Da 15% (đo tuyến tính + 1:1)'
          : 'Ánh sáng 35% · Màu 25% · Độ nét 25% · Nhiễu 15% (đo tuyến tính + 1:1)',
    },
  }
}
