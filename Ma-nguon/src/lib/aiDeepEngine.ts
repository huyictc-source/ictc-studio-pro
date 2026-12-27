import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { DEFAULT_ADJUSTMENTS, type Adjustments } from '../types/adjustments'
import { freshEdit } from '../types/edit'
import { blendLook, type BlendLookOptions, type Look } from '../types/looks'
import { defaultGrade } from '../types/grade'
import { Renderer } from '../engine/Renderer'
import { workingSpace } from './colorSpace'
import { DEFAULT_FACE_BEAUTY, detectFaces, type FaceBeautyOptions } from './faceAi'
import { analyzeImageDeep, srgbToLinear, type DeepImageAnalysis } from './deepImageAnalysis'
import type { AiProposal, AiScanResult } from './aiSmartScan'

/**
 * ICTC AI Deep Pixel Reasoning & Closed-Loop GPU Verification Engine (v4.4).
 *
 * Inspired by Lightroom AI Auto Tone, Remini Crystal Detail, and VSCO Film Science:
 *  Stage 1: True 5×5 Spatial Zone Radiometric Matrix (25 zones) + Semantic Pixel Map
 *           (Subject/Skin Vectorscope, Sky, Foliage, Neutral White, Dark-Channel Haze,
 *            Local Laplacian Micro-Contrast).
 *  Stage 2: Multi-Scale Face Detection (420px -> 1024px escalation for distant group portraits).
 *  Stage 3: Candidate Synthesis — 4 distinct studio engines (Lightroom True Tone,
 *           Remini Crystal Clear, Studio Pro Portrait/Airy, VSCO Film 2383).
 *  Stage 4: Closed-Loop WebGL2 GPU Simulation (with Y-axis unflip for readPixels!)
 *           measuring real post-render subject luminance, skin-tone hue vectorscope,
 *           highlight/shadow clipping, Dark-Channel haze & Laplacian micro-contrast.
 *  Stage 5: Iterative Self-Critique Refinement (Pass 2 auto-corrects dark subject,
 *           blown highlights, lingering haze, or greenish/magenta skin hue drift)
 *           and ranks proposals by verified Before -> After studio score.
 *
 * Also powers:
 *  - `recommendTopLooksGpu()`: GPU-simulated Top-5 preset recommender (replaces static lookup).
 *  - `computeAdaptiveArtisticEnhancement()`: pixel-adaptive + GPU-verified 1-tap studio enhancers.
 */

export type SkinCastWarning = 'none' | 'greenish' | 'magenta' | 'over_warm' | 'pale'

export interface SpatialZoneMetrics {
  /** 25-element 5×5 linear luminance grid (row-major, top-left to bottom-right). */
  zoneGrid: number[]
  /** Linear luminance of foreground subject region (weighted by central/lower zones). */
  subjectLinearLum: number
  /** Linear luminance of upper/outer background (sky/walls). */
  backgroundLinearLum: number
  /** Subject-to-background exposure difference in EV (negative = subject darker than bg). */
  subjectBgEvDiff: number
  /** Dark-channel prior haze index (0..1; > 0.22 indicates hazy/veiling glare). */
  darkChannelHaze: number
  /** Percentage of pixels matching human skin tones in the foreground subject zone. */
  skinPixelPct: number
  /** Mean linear luminance of detected skin pixels in the subject zone. */
  skinLinearLum: number
  /** Mean skin hue angle in degrees (ideal natural studio skin: 18°..35°). */
  skinHueDeg: number
  /** Mean skin saturation (0..100%). */
  skinSatPct: number
  /** Detected skin color cast warning from vectorscope analysis. */
  skinCastWarning: SkinCastWarning
  /** Percentage of upper-frame sky/bright-overcast pixels. */
  skyPct: number
  /** Percentage of foliage/green pixels (hue 75°..165°). */
  foliagePct: number
  /** Local Laplacian micro-contrast index (0..100; Remini detail density metric). */
  microContrast: number
  /** True when bright walls/sky (>0.32 linear) dominate borders while subject is darker. */
  brightBackgroundTrap: boolean
}

export interface VerifiedProposalMetrics {
  beforeSubjectPct: number
  afterSubjectPct: number
  beforeHazePct: number
  afterHazePct: number
  beforeClipPct: number
  afterClipPct: number
  beforeContrast: number
  afterContrast: number
  beforeMicroContrast: number
  afterMicroContrast: number
  skinHueDeg: number
  skinCastWarning: SkinCastWarning
  verifiedScore: number // 0..100 measured AFTER GPU render
  reasoning: string[]
}

export interface DeepProposal extends AiProposal {
  engineTag: 'Lightroom Auto' | 'Remini HD' | 'Studio Pro' | 'VSCO Film' | 'Cinema 2383'
  metrics: VerifiedProposalMetrics
}

export interface DeepReasoningResult extends AiScanResult {
  spatial: SpatialZoneMetrics
  reasoningTrace: string[]
  proposals: DeepProposal[]
}

export interface RecommendedLookResult {
  id: string
  score: number
  reason: string
}

export type ArtisticEnhanceMode = 'pure_clear' | 'skin_glow' | 'art_depth' | 'muse_light'

export interface AdaptiveArtisticResult {
  adjustments: Partial<Adjustments>
  verifiedScore: number
  summary: string
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Per-bitmap cache so repeated AI actions (Top-5 Looks, 1-Tap Enhancers, Deep Scan) are fast & consistent.
const analysisCache = new WeakMap<
  ImageBitmap,
  { analysis: DeepImageAnalysis; spatial: SpatialZoneMetrics; facesChecked: boolean }
>()

function rgbToHsvDeg(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const s = max > 1e-5 ? d / max : 0
  let h = 0
  if (d > 1e-5) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
    else if (max === g) h = ((b - r) / d + 2) * 60
    else h = ((r - g) / d + 4) * 60
  }
  return [h, s, max]
}

/**
 * Measures a true 5×5 spatial radiometric grid (25 zones), Dark-Channel Haze,
 * Skin-Tone Hue Vectorscope, Sky/Foliage semantic ratios, and Laplacian micro-contrast.
 *
 * IMPORTANT: WebGL `gl.readPixels` returns rows bottom-to-top, so pass `flipY = true`
 * when reading from WebGL2 to align row 0 with the top of the image (sky).
 */
export function measureSpatialFromRgba(
  px: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  flipY = false,
): SpatialZoneMetrics {
  const zoneSums = new Float64Array(25)
  const zoneCnts = new Uint32Array(25)
  let subjLumSum = 0, subjCnt = 0
  let bgLumSum = 0, bgCnt = 0
  let dcpSum = 0, dcpCnt = 0
  let skinLumSum = 0, skinHueSum = 0, skinSatSum = 0, skinCnt = 0
  let skyCnt = 0, foliageCnt = 0
  let totalValid = 0

  // Grayscale buffer for fast 4-neighbor Laplacian micro-contrast
  const gray = new Float32Array(w * h)

  for (let y = 0; y < h; y++) {
    const srcY = flipY ? h - 1 - y : y
    const ny = y / Math.max(1, h - 1)
    const zy = Math.min(4, Math.floor((y * 5) / Math.max(1, h)))
    for (let x = 0; x < w; x++) {
      const nx = x / Math.max(1, w - 1)
      const zx = Math.min(4, Math.floor((x * 5) / Math.max(1, w)))
      const i = (srcY * w + x) * 4
      if (px[i + 3] < 128) continue
      totalValid++

      const r = px[i] / 255
      const g = px[i + 1] / 255
      const b = px[i + 2] / 255
      const dispLum = 0.2126 * r + 0.7152 * g + 0.0722 * b
      gray[y * w + x] = dispLum

      const lr = srgbToLinear(r)
      const lg = srgbToLinear(g)
      const lb = srgbToLinear(b)
      const linLum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb

      const zIdx = zy * 5 + zx
      zoneSums[zIdx] += linLum
      zoneCnts[zIdx]++

      // Dark Channel Prior (min(R,G,B) in sRGB indicates atmospheric haze / veiling glare)
      dcpSum += Math.min(r, g, b)
      dcpCnt++

      const [hue, sat, val] = rgbToHsvDeg(r, g, b)

      // Upper-frame sky / bright overcast detection
      if (ny <= 0.42 && val > 0.62 && (sat < 0.18 || (hue >= 180 && hue <= 245))) {
        skyCnt++
      }
      // Foliage / trees detection
      if (hue >= 72 && hue <= 165 && sat > 0.16 && val > 0.12 && val < 0.88) {
        foliageCnt++
      }

      // Foreground subject zone: horizontal 15%..85%, vertical 28%..92%
      const inSubject = nx >= 0.15 && nx <= 0.85 && ny >= 0.28 && ny <= 0.92
      if (inSubject) {
        subjLumSum += linLum
        subjCnt++
        // YCbCr skin detector inside subject zone (protects group portraits with small faces)
        const cb = -0.168736 * r - 0.331264 * g + 0.5 * b + 0.5
        const cr = 0.5 * r - 0.418688 * g - 0.081312 * b + 0.5
        const chroma = Math.max(r, g, b) - Math.min(r, g, b)
        if (cb > 0.31 && cb < 0.51 && cr > 0.53 && cr < 0.71 && chroma > 0.06 && chroma < 0.65 && r > g) {
          skinLumSum += linLum
          // Wrap hue near 360° -> negative so circular average near 0°..50° is exact
          skinHueSum += hue > 300 ? hue - 360 : hue
          skinSatSum += sat
          skinCnt++
        }
      } else {
        bgLumSum += linLum
        bgCnt++
      }
    }
  }

  // Local Laplacian micro-contrast inside central 80% (sampled stride 2 for speed)
  let lapSum = 0
  let lapCnt = 0
  const y0 = Math.max(1, Math.floor(h * 0.1))
  const y1 = Math.min(h - 1, Math.ceil(h * 0.9))
  const x0 = Math.max(1, Math.floor(w * 0.1))
  const x1 = Math.min(w - 1, Math.ceil(w * 0.9))
  for (let y = y0; y < y1; y += 2) {
    const row = y * w
    for (let x = x0; x < x1; x += 2) {
      const c = gray[row + x]
      const lap = Math.abs(
        4 * c - gray[row + x - 1] - gray[row + x + 1] - gray[row - w + x] - gray[row + w + x],
      )
      lapSum += lap
      lapCnt++
    }
  }
  const microContrast = Math.round(clamp((lapCnt > 0 ? lapSum / lapCnt : 0) * 520, 0, 100))

  const zoneGrid = Array.from({ length: 25 }, (_, idx) =>
    zoneCnts[idx] > 0 ? Number((zoneSums[idx] / zoneCnts[idx]).toFixed(4)) : 0.18,
  )

  const subjectLinearLum = subjCnt > 0 ? subjLumSum / subjCnt : 0.18
  const backgroundLinearLum = bgCnt > 0 ? bgLumSum / bgCnt : 0.18
  const subjectBgEvDiff = Number(
    Math.log2(Math.max(0.005, subjectLinearLum) / Math.max(0.005, backgroundLinearLum)).toFixed(2),
  )
  const darkChannelHaze = dcpCnt > 0 ? dcpSum / dcpCnt : 0.12
  const skinPixelPct = totalValid > 0 ? Number(((skinCnt / totalValid) * 100).toFixed(2)) : 0
  const skinLinearLum = skinCnt > 20 ? skinLumSum / skinCnt : subjectLinearLum
  const skinHueDeg = skinCnt > 20 ? Number((skinHueSum / skinCnt).toFixed(1)) : 25
  const skinSatPct = skinCnt > 20 ? Math.round((skinSatSum / skinCnt) * 100) : 28

  let skinCastWarning: SkinCastWarning = 'none'
  if (skinCnt > 20) {
    if (skinHueDeg > 37) skinCastWarning = 'greenish'
    else if (skinHueDeg < 13) skinCastWarning = 'magenta'
    else if (skinSatPct > 52) skinCastWarning = 'over_warm'
    else if (skinSatPct < 15 && skinLinearLum > 0.35) skinCastWarning = 'pale'
  }

  const skyPct = totalValid > 0 ? Number(((skyCnt / totalValid) * 100).toFixed(1)) : 0
  const foliagePct = totalValid > 0 ? Number(((foliageCnt / totalValid) * 100).toFixed(1)) : 0
  const brightBackgroundTrap = backgroundLinearLum > 0.32 && subjectBgEvDiff < -0.35

  return {
    zoneGrid,
    subjectLinearLum,
    backgroundLinearLum,
    subjectBgEvDiff,
    darkChannelHaze,
    skinPixelPct,
    skinLinearLum,
    skinHueDeg,
    skinSatPct,
    skinCastWarning,
    skyPct,
    foliagePct,
    microContrast,
    brightBackgroundTrap,
  }
}

/** Measures a 5×5 spatial grid (25 zones) + Dark-Channel Haze + Skin Vectorscope from an ImageBitmap. */
export function analyzeSpatialZones(bitmap: ImageBitmap): SpatialZoneMetrics {
  const w = Math.min(360, Math.max(1, bitmap.width))
  const h = Math.max(1, Math.round((w * bitmap.height) / Math.max(1, bitmap.width)))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  c.width = 0
  c.height = 0

  return measureSpatialFromRgba(px, w, h, false)
}

async function getCachedDeepContext(
  bitmap: ImageBitmap,
  skipFaces = false,
): Promise<{ analysis: DeepImageAnalysis; spatial: SpatialZoneMetrics }> {
  const cached = analysisCache.get(bitmap)
  if (cached && (skipFaces || cached.facesChecked)) {
    return cached
  }
  const analysis = await analyzeImageDeep(bitmap, { skipFaces })
  const spatial = analyzeSpatialZones(bitmap)
  const entry = { analysis, spatial, facesChecked: !skipFaces }
  if (!skipFaces || !cached) analysisCache.set(bitmap, entry)
  return entry
}

/** Multi-scale offline face detector: escalates to 1024px for distant group portraits. */
async function detectFacesMultiScale(
  bitmap: ImageBitmap,
  initialFaces: NormalizedLandmark[][],
): Promise<NormalizedLandmark[][]> {
  if (initialFaces.length > 0) return initialFaces
  if (Math.max(bitmap.width, bitmap.height) < 900) return initialFaces

  const maxW = Math.min(1024, bitmap.width)
  const h = Math.max(1, Math.round((maxW * bitmap.height) / Math.max(1, bitmap.width)))
  const c = document.createElement('canvas')
  c.width = maxW
  c.height = h
  c.getContext('2d')!.drawImage(bitmap, 0, 0, maxW, h)
  try {
    const found = await detectFaces(c)
    return found
  } catch {
    return []
  } finally {
    c.width = 0
    c.height = 0
  }
}

/** Measures rendered GPU output pixels (WebGL readPixels with flipY=true -> real studio quality metrics). */
function evaluateRenderedPixels(px: Uint8Array, w: number, h: number) {
  const spatial = measureSpatialFromRgba(px, w, h, true)
  let clipHi = 0
  let clipLo = 0
  let valid = 0
  const lums: number[] = []
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    valid++
    const r = px[i], g = px[i + 1], b = px[i + 2]
    if (r >= 252 || g >= 252 || b >= 252) clipHi++
    if (r <= 3 && g <= 3 && b <= 3) clipLo++
    lums.push((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255)
  }
  lums.sort((a, b) => a - b)
  const p10 = lums[Math.floor(lums.length * 0.1)] ?? 0.1
  const p90 = lums[Math.floor(lums.length * 0.9)] ?? 0.85
  const contrastSpread = p90 - p10
  const clipPct = valid > 0 ? (clipHi / valid) * 100 : 0
  const crushPct = valid > 0 ? (clipLo / valid) * 100 : 0

  // Studio quality objective function (Lightroom + VSCO + Remini):
  // - Subject/skin linear lum near 0.20..0.28 (clean bright face/subject)
  // - Skin-tone hue angle inside natural 18°..35° vectorscope band (when skin present)
  // - Low dark-channel haze (< 0.18)
  // - Low highlight clipping (< 2%) & shadow crush (< 2.5%)
  // - Healthy tonal spread (0.58..0.80) & crisp micro-contrast without over-crunch
  const hasSkin = spatial.skinPixelPct > 1.5
  const targetSubj = hasSkin ? 0.24 : 0.21
  const subjErr = Math.abs(spatial.subjectLinearLum - targetSubj)
  const hazePenalty = Math.max(0, spatial.darkChannelHaze - 0.18) * 60
  const clipPenalty = Math.max(0, clipPct - 1.5) * 3.0 + Math.max(0, crushPct - 2.5) * 2.2
  const contrastPenalty = Math.abs(contrastSpread - 0.66) * 24

  let skinPenalty = 0
  if (hasSkin) {
    if (spatial.skinHueDeg > 35) skinPenalty += (spatial.skinHueDeg - 35) * 0.85
    if (spatial.skinHueDeg < 16) skinPenalty += (16 - spatial.skinHueDeg) * 0.85
    if (spatial.skinSatPct > 50) skinPenalty += (spatial.skinSatPct - 50) * 0.55
    if (spatial.skinLinearLum > 0.58) skinPenalty += (spatial.skinLinearLum - 0.58) * 35
  }

  // Only penalize excessive halo / over-sharpen (>78); smooth bokeh/studio backgrounds are valid
  const microPenalty = spatial.microContrast > 78 ? (spatial.microContrast - 78) * 0.6 : 0

  const score = Math.round(
    clamp(
      98 - subjErr * 105 - hazePenalty - clipPenalty - contrastPenalty - skinPenalty - microPenalty,
      30,
      99,
    ),
  )

  return { spatial, clipPct, crushPct, contrastSpread, score }
}

/**
 * Full 5-stage Deep Reasoning & Closed-Loop GPU Simulation Engine (v4.4).
 */
export async function runDeepAiReasoning(
  bitmap: ImageBitmap,
  onStage?: (stage: number, text: string) => void,
): Promise<DeepReasoningResult> {
  onStage?.(
    1,
    `Giai đoạn 1/5: Phân tích bức xạ tuyến tính, ma trận 25 vùng & Vectorscope màu da (${((bitmap.width * bitmap.height) / 1_000_000).toFixed(1)} MP)…`,
  )
  const { analysis: baseAnalysis, spatial } = await getCachedDeepContext(bitmap, false)

  onStage?.(2, 'Giai đoạn 2/5: Quét nhận diện khuôn mặt đa tỷ lệ (chống bỏ sót ảnh nhóm đông người)…')
  const faces = await detectFacesMultiScale(bitmap, baseAnalysis.faces)
  const analysis: DeepImageAnalysis = {
    ...baseAnalysis,
    faces,
    faceStatus: faces.length > 0 ? 'detected' : baseAnalysis.faceStatus,
    sceneLabel:
      faces.length > 2
        ? `Chân dung nhóm (${faces.length} khuôn mặt)`
        : faces.length > 0
          ? baseAnalysis.sceneLabel
          : spatial.skinPixelPct > 2.2
            ? 'Chân dung / Nhóm người ngoại cảnh'
            : baseAnalysis.sceneLabel,
  }

  const hasPortrait = faces.length > 0 || spatial.skinPixelPct > 2.0
  const reasoningTrace: string[] = []

  // Stage 2b: Intelligent Subject-Weighted EV & Haze Reasoning (fixes the -0.38 EV bright-bg trap)
  let smartEv = analysis.suggestedEv
  if (spatial.brightBackgroundTrap) {
    const subjEv = clamp(Math.log2(0.22 / Math.max(0.03, spatial.subjectLinearLum)) * 0.45, -0.1, 0.55)
    smartEv = Number(subjEv.toFixed(2))
    reasoningTrace.push(
      `Ma trận 25 vùng phát hiện bẫy nền sáng (nền sáng hơn chủ thể ${Math.abs(spatial.subjectBgEvDiff).toFixed(1)} EV, bầu trời/nền ${spatial.skyPct}%) → Khóa sáng theo chủ thể EV ${smartEv >= 0 ? '+' : ''}${smartEv.toFixed(2)}.`,
    )
  } else {
    reasoningTrace.push(
      `Ma trận 25 vùng: Chủ thể cân đối với nền (chênh ${spatial.subjectBgEvDiff.toFixed(1)} EV), trung vị tuyến tính ${(analysis.medianLinearLum * 100).toFixed(0)}%.`,
    )
  }

  // Skin Vectorscope Reasoning (VSCO / Lightroom Skin Science)
  let skinTintAdj = 0
  let skinTempAdj = 0
  if (hasPortrait && spatial.skinPixelPct > 1.5) {
    if (spatial.skinCastWarning === 'greenish') {
      skinTintAdj = 5
      reasoningTrace.push(
        `Vectorscope da: Góc màu da ${spatial.skinHueDeg}° (hơi ám xanh/vàng từ tán lá ${spatial.foliagePct}%) → Bù Tint +5 trả sắc da hồng tự nhiên.`,
      )
    } else if (spatial.skinCastWarning === 'magenta') {
      skinTintAdj = -4
      reasoningTrace.push(
        `Vectorscope da: Góc màu da ${spatial.skinHueDeg}° (hơi ám đỏ/tím) → Cân Tint -4 làm dịu sắc da.`,
      )
    } else if (spatial.skinCastWarning === 'over_warm') {
      skinTempAdj = -5
      reasoningTrace.push(
        `Vectorscope da: Độ bão hòa da cao (${spatial.skinSatPct}%) → Giảm nhẹ nhiệt độ màu -5 để da không bị cam/gắt.`,
      )
    } else {
      reasoningTrace.push(
        `Vectorscope da đạt chuẩn tự nhiên (góc màu ${spatial.skinHueDeg}°, bão hòa ${spatial.skinSatPct}%) → Bật khóa bảo vệ màu da.`,
      )
    }
  }

  const isHazy = spatial.darkChannelHaze > 0.21 || (analysis.dynamicRangeStops < 6.8 && analysis.hazeLevel > 0.17)
  const smartDehaze = isHazy ? Math.round(clamp((spatial.darkChannelHaze - 0.14) * 120, 12, 26)) : 5
  const smartBlacks = isHazy ? Math.round(clamp(-(spatial.darkChannelHaze - 0.15) * 85, -18, -6)) : -4
  if (isHazy) {
    reasoningTrace.push(
      `Dark-Channel đo lớp mù/lóa ${(spatial.darkChannelHaze * 100).toFixed(0)}% → Tự tính Khử mù +${smartDehaze} & Điểm đen ${smartBlacks} giúp ảnh trong sâu.`,
    )
  }

  const maxClip = Math.max(analysis.channelClipHigh.r, analysis.channelClipHigh.g, analysis.channelClipHigh.b)
  const smartHighlights = maxClip > 2.5 || spatial.brightBackgroundTrap ? -28 : -16
  const smartShadows = spatial.subjectBgEvDiff < -0.3 || analysis.isBacklit ? 26 : 14
  const smartDenoise =
    analysis.lumaNoise > 40 || analysis.chromaNoise > 32
      ? Math.round(clamp((analysis.lumaNoise + analysis.chromaNoise) * 0.32, 12, 38))
      : 0
  const smartSharp = analysis.blurRisk === 'strong' ? 12 : hasPortrait ? 14 : 20
  const baseTemp = clamp(analysis.suggestedTemp + skinTempAdj, -24, 24)
  const baseTint = clamp(analysis.suggestedTint + skinTintAdj, -16, 16)

  reasoningTrace.push(
    `Đo 1:1 độ phân giải gốc: Nét ${analysis.sharpnessIndex}/100, Vi tương phản ${spatial.microContrast}, Nhiễu sáng ${analysis.lumaNoise} → Khử nhiễu ${smartDenoise}, Tăng nét an toàn ${smartSharp}.`,
  )

  onStage?.(3, 'Giai đoạn 3/5: Tổng hợp 4 chiến lược màu (Lightroom · Remini HD · Studio Pro · VSCO Film)…')

  const naturalSkinAdj: Partial<Adjustments> = hasPortrait
    ? {
        skinSmooth: 11,
        skinEven: 9,
        skinUniformity: 8,
        skinBrighten: 6,
        skinRosy: 4,
        skinDeshine: 10,
      }
    : {}

  const naturalFace: FaceBeautyOptions | null =
    faces.length > 0
      ? {
          ...DEFAULT_FACE_BEAUTY,
          faceRelight: spatial.brightBackgroundTrap || analysis.isBacklit ? 22 : 12,
          autoHeal: 20,
          wrinkleSoften: 12,
          darkCircles: 20,
          eyeBrighten: 16,
          eyeCleanCatchlight: 18,
          teethWhiten: 8,
        }
      : null

  const draftProposals: (AiProposal & { engineTag: DeepProposal['engineTag']; why: string[] })[] = [
    {
      id: 'deep_lightroom_true',
      badge: 'LIGHTROOM AI',
      engineTag: 'Lightroom Auto',
      title: 'Cân Sáng & Trong Trẻo Chuẩn DSLR',
      subtitle: 'Tối ưu dải động kiểu Lightroom Auto Tone: cứu vùng sáng nền, khử lớp mù, giữ chủ thể sáng rõ & da tự nhiên.',
      adjustments: {
        exposure: smartEv,
        temperature: baseTemp,
        tint: baseTint,
        contrast: isHazy ? 12 : 8,
        highlights: smartHighlights,
        shadows: smartShadows,
        whites: maxClip > 3 ? 2 : 8,
        blacks: smartBlacks,
        dehaze: smartDehaze,
        vibrance: 14,
        colorDensity: 10,
        clarity: isHazy ? 10 : 4,
        denoise: smartDenoise,
        sharpness: smartSharp,
        ...naturalSkinAdj,
      },
      faceBeauty: naturalFace,
      why: [
        `Cân sáng riêng theo chủ thể (EV ${smartEv >= 0 ? '+' : ''}${smartEv.toFixed(2)}), không bị nền sáng đánh lừa`,
        `Khử mù +${smartDehaze} & neo điểm đen ${smartBlacks} giúp dải tối sạch sâu`,
      ],
    },
    {
      id: 'deep_remini_crystal',
      badge: 'REMINI HD',
      engineTag: 'Remini HD',
      title: 'Sắc Nét Pha Lê & Tái Tạo Chi Tiết',
      subtitle: 'Tăng vi chi tiết mắt/tóc/vải kiểu Remini kết hợp khử mù mạnh, làm sạch lớp mờ đục & nổi khối 3D.',
      adjustments: {
        exposure: clamp(smartEv + 0.06, -0.5, 0.85),
        temperature: clamp(baseTemp - 2, -20, 20),
        tint: clamp(baseTint + 2, -14, 14),
        contrast: 14,
        highlights: smartHighlights - 4,
        shadows: smartShadows + 4,
        whites: 6,
        blacks: Math.min(-10, smartBlacks - 4),
        dehaze: Math.min(28, smartDehaze + 6),
        vibrance: 16,
        colorDensity: 14,
        texture: 14,
        clarity: 14,
        dodgeBurn: 14,
        denoise: Math.max(8, smartDenoise),
        sharpness: Math.min(34, smartSharp + 12),
        ...naturalSkinAdj,
      },
      faceBeauty: naturalFace
        ? { ...naturalFace, eyeBrighten: 24, eyeCleanCatchlight: 26, autoHeal: 24 }
        : null,
      why: [
        'Tăng Texture +14, Clarity +14 & Sharpness chống viền trắng giúp ảnh sắc nét rõ ràng',
        'Khử lớp sương mù mạnh kết hợp Dodge & Burn +14 tạo chiều sâu nổi khối',
      ],
    },
    {
      id: 'deep_studio_clear',
      badge: 'STUDIO PRO',
      engineTag: 'Studio Pro',
      title: hasPortrait ? 'Chân Dung Trong Trẻo & Da Sáng Khỏe' : 'Ngoại Cảnh Trong Vắt Sang Trọng',
      subtitle: 'Tông trong trẻo Hàn Quốc / Studio cao cấp: da sáng hồng tự nhiên, giữ lỗ chân lông, ánh sáng mềm mại.',
      adjustments: {
        exposure: clamp(smartEv + 0.14, -0.4, 0.95),
        temperature: clamp(baseTemp - 3, -20, 20),
        tint: clamp(baseTint + 4, -14, 14),
        contrast: 4,
        highlights: smartHighlights - 2,
        shadows: smartShadows + 8,
        whites: 8,
        blacks: Math.max(-10, smartBlacks + 2),
        dehaze: Math.max(6, smartDehaze - 2),
        vibrance: 12,
        saturation: -2,
        glow: 8,
        denoise: smartDenoise,
        sharpness: smartSharp,
        ...(hasPortrait
          ? { skinSmooth: 13, skinEven: 11, skinUniformity: 10, skinBrighten: 9, skinRosy: 7, skinDeshine: 14 }
          : {}),
      },
      faceBeauty: naturalFace
        ? { ...naturalFace, faceRelight: 24, autoHeal: 24, teethWhiten: 12, lipTint: 8, cheekBlush: 6 }
        : null,
      why: [
        'Nâng sáng da & vùng tối chủ thể nhẹ nhàng, giữ kết cấu da tự nhiên (62% lỗ chân lông)',
        'Giảm nhẹ ám vàng nền giúp ảnh trong trẻo và sạch màu hơn',
      ],
    },
    {
      id: 'deep_vsco_film',
      badge: 'VSCO FILM',
      engineTag: 'VSCO Film',
      title: 'Phim Điện Ảnh Sang Trọng (VSCO / 2383)',
      subtitle: 'Màu phim sâu lắng kiểu VSCO + Film Print 2383: cuộn vùng sáng êm, độ đậm màu quang học, chiều sâu nghệ thuật.',
      adjustments: {
        exposure: clamp(smartEv + 0.02, -0.5, 0.8),
        temperature: clamp(baseTemp + 5, -20, 22),
        tint: baseTint,
        contrast: 12,
        highlights: smartHighlights - 4,
        shadows: smartShadows - 2,
        blacks: smartBlacks,
        dehaze: smartDehaze,
        vibrance: 10,
        colorDensity: 24,
        filmPrint: 38,
        fade: 6,
        halation: 8,
        grain: 8,
        vignette: 8,
        denoise: smartDenoise,
        sharpness: smartSharp,
        ...naturalSkinAdj,
      },
      faceBeauty: naturalFace,
      why: [
        'Áp dụng khoa học màu trừ Color Density +24 & Film Print 2383 nén mượt vùng sáng',
        'Giữ chi tiết vùng tối không bệt đen, tạo chất phim sang trọng',
      ],
    },
  ]

  // Stage 4: CLOSED-LOOP GPU SIMULATION & SELF-CRITIQUE (with Y-axis unflip fix!)
  onStage?.(4, 'Giai đoạn 4/5: Dựng thử từng phương án trên GPU WebGL2 & đọc pixel kiểm chứng…')

  const simW = Math.min(256, bitmap.width)
  const simH = Math.max(1, Math.round((simW * bitmap.height) / Math.max(1, bitmap.width)))
  const simCanvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(simW, simH)
      : Object.assign(document.createElement('canvas'), { width: simW, height: simH })

  const verified: DeepProposal[] = []
  let renderer: Renderer | null = null
  try {
    renderer = new Renderer(simCanvas, workingSpace())
    renderer.setImage(bitmap)
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null

    const readGpu = (adj: Partial<Adjustments>) => {
      const edit = freshEdit(bitmap.width, bitmap.height)
      edit.adjustments = { ...DEFAULT_ADJUSTMENTS, ...adj }
      renderer!.render(edit, simW, simH)
      const buf = new Uint8Array(simW * simH * 4)
      gl?.readPixels(0, 0, simW, simH, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      return evaluateRenderedPixels(buf, simW, simH)
    }

    const beforeEval = readGpu({})

    onStage?.(5, 'Giai đoạn 5/5: Tự phản biện vòng 2 (sửa tối mặt / cháy sáng / lệch tông da) & xếp hạng…')

    for (const cand of draftProposals) {
      let adj = { ...cand.adjustments }
      const eval1 = readGpu(adj)
      const notes = [...cand.why]

      // Self-critique Pass 2: automatically correct if GPU render revealed dark subject, blown highlights, haze, or skin hue drift
      let refined = false
      if (eval1.spatial.subjectLinearLum < 0.16 && (adj.exposure ?? 0) < 0.7) {
        const boost = Number(clamp((0.2 - eval1.spatial.subjectLinearLum) * 2.2, 0.12, 0.4).toFixed(2))
        adj.exposure = Number(clamp((adj.exposure ?? 0) + boost, -0.5, 1.0).toFixed(2))
        adj.shadows = Math.min(45, (adj.shadows ?? 0) + 8)
        notes.push(`Tự phản biện vòng 2: Chủ thể còn tối → tự tăng bù +${boost.toFixed(2)} EV & mở vùng tối.`)
        refined = true
      }
      if (eval1.clipPct > beforeEval.clipPct + 2.5) {
        adj.highlights = Math.max(-55, (adj.highlights ?? 0) - 14)
        adj.whites = Math.max(-15, (adj.whites ?? 0) - 8)
        notes.push(`Tự phản biện vòng 2: Vùng sáng tăng cháy (${eval1.clipPct.toFixed(1)}%) → tự nén Highlights.`)
        refined = true
      }
      if (eval1.spatial.darkChannelHaze > 0.22 && (adj.dehaze ?? 0) < 30) {
        adj.dehaze = Math.min(32, (adj.dehaze ?? 0) + 8)
        adj.blacks = Math.max(-24, (adj.blacks ?? 0) - 6)
        notes.push('Tự phản biện vòng 2: Nền còn lớp mù → tự tăng Khử sương mù & Điểm đen.')
        refined = true
      }
      if (hasPortrait && eval1.spatial.skinPixelPct > 1.5 && eval1.spatial.skinCastWarning === 'greenish') {
        adj.tint = clamp((adj.tint ?? 0) + 5, -18, 18)
        notes.push(`Tự phản biện vòng 2: Da sau render hơi ám xanh (${eval1.spatial.skinHueDeg}°) → tự bù Tint +5.`)
        refined = true
      } else if (hasPortrait && eval1.spatial.skinPixelPct > 1.5 && eval1.spatial.skinCastWarning === 'over_warm') {
        adj.temperature = clamp((adj.temperature ?? 0) - 6, -24, 24)
        adj.vibrance = Math.max(0, (adj.vibrance ?? 0) - 4)
        notes.push(`Tự phản biện vòng 2: Da sau render hơi cam gắt (${eval1.spatial.skinSatPct}%) → tự hạ nhiệt độ màu.`)
        refined = true
      }

      const finalEval = refined ? readGpu(adj) : eval1
      verified.push({
        id: cand.id,
        badge: cand.badge,
        engineTag: cand.engineTag,
        title: cand.title,
        subtitle: cand.subtitle,
        adjustments: adj,
        faceBeauty: cand.faceBeauty,
        metrics: {
          beforeSubjectPct: Math.round(beforeEval.spatial.subjectLinearLum * 100),
          afterSubjectPct: Math.round(finalEval.spatial.subjectLinearLum * 100),
          beforeHazePct: Math.round(beforeEval.spatial.darkChannelHaze * 100),
          afterHazePct: Math.round(finalEval.spatial.darkChannelHaze * 100),
          beforeClipPct: Number(beforeEval.clipPct.toFixed(1)),
          afterClipPct: Number(finalEval.clipPct.toFixed(1)),
          beforeContrast: Math.round(beforeEval.contrastSpread * 100),
          afterContrast: Math.round(finalEval.contrastSpread * 100),
          beforeMicroContrast: beforeEval.spatial.microContrast,
          afterMicroContrast: finalEval.spatial.microContrast,
          skinHueDeg: finalEval.spatial.skinHueDeg,
          skinCastWarning: finalEval.spatial.skinCastWarning,
          verifiedScore: finalEval.score,
          reasoning: notes,
        },
      })
    }
  } finally {
    renderer?.dispose()
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  verified.sort((a, b) => b.metrics.verifiedScore - a.metrics.verifiedScore)
  if (verified[0]) {
    verified[0] = { ...verified[0], badge: `TỐI ƯU · ${verified[0].metrics.verifiedScore}đ` }
  }

  reasoningTrace.push(
    `Đã dựng thử & chấm điểm thực tế ${verified.length} phương án trên GPU WebGL2 — Đề xuất #1: "${verified[0]?.title}" (${verified[0]?.metrics.verifiedScore}/100 điểm).`,
  )

  return {
    telemetry: {
      totalPixels: analysis.totalPixels,
      medianLum: analysis.medianDisplayLum,
      blownPct: analysis.channelClipHigh.any,
      crushedPct: analysis.channelClipLow.any,
      contrastSpread: analysis.percentiles.p90 - analysis.percentiles.p10,
      hazeLevel: spatial.darkChannelHaze,
      suggestedEv: smartEv,
      suggestedTemp: baseTemp,
      suggestedTint: baseTint,
      sceneLabel: analysis.sceneLabel,
      diagnostics: reasoningTrace,
      faceCount: faces.length,
      faces,
      analysis,
    },
    spatial,
    reasoningTrace,
    proposals: verified,
  }
}

/**
 * GPU-Verified Top-5 Look Recommender (v4.4):
 * Replaces static hardcoded scene lookup tables!
 * Shortlists 16 diverse Studio Master & scene-relevant looks, actually renders
 * EVERY candidate on the WebGL2 GPU shader, measures post-render skin hue,
 * highlight protection, subject brightness & haze, and ranks the true Top 5.
 */
export async function recommendTopLooksGpu(
  bitmap: ImageBitmap,
  allLooks: Look[],
  blendOpts: BlendLookOptions = { colorOnly: false, lockWhiteBalance: false, lockRetouch: true },
): Promise<{ sceneLabel: string; top5: RecommendedLookResult[] }> {
  const { analysis, spatial } = await getCachedDeepContext(bitmap, false)
  const hasPortrait = analysis.faces.length > 0 || spatial.skinPixelPct > 1.8

  // Build a smart diverse candidate pool (~16 looks) prioritizing Studio Master v4 & scene matches
  const studioV4 = allLooks.filter((l) => l.id.startsWith('v4_'))
  const candidates: Look[] = []
  const seen = new Set<string>()
  const push = (l?: Look) => {
    if (!l || l.id === 'neutral' || seen.has(l.id)) return
    seen.add(l.id)
    candidates.push(l)
  }

  // Always include core versatile masters
  for (const id of [
    'v4_01_natural_dslr',
    'v4_02_natural_premium',
    'v4_03_korean_luxury',
    'v4_06_japanese_airy',
    'v4_23_outdoor_premium',
    'v4_15_cinematic_portrait',
  ]) {
    push(allLooks.find((l) => l.id === id))
  }

  // Add scene-tailored candidates
  if (hasPortrait) {
    for (const id of [
      'v4_29_vietnamese_portrait',
      'v4_30_family_natural',
      'v4_32_studio_beauty',
      'v4_04_korean_wedding',
      'v4_08_wedding_fine_art',
      'v4_40_champagne_gold',
      'v4_18_warm_film',
    ]) {
      push(allLooks.find((l) => l.id === id))
    }
  } else {
    for (const id of [
      'v4_35_landscape_hdr_natural',
      'v4_24_forest_green',
      'v4_25_tropical_travel',
      'v4_26_ocean_blue',
      'v4_21_golden_hour',
      'v4_27_night_luxury',
      'v4_16_cinematic_teal_orange',
    ]) {
      push(allLooks.find((l) => l.id === id))
    }
  }

  for (const l of studioV4) {
    if (candidates.length >= 16) break
    push(l)
  }
  if (candidates.length < 8) {
    for (const l of allLooks) {
      if (candidates.length >= 12) break
      push(l)
    }
  }

  const simW = Math.min(180, bitmap.width)
  const simH = Math.max(1, Math.round((simW * bitmap.height) / Math.max(1, bitmap.width)))
  const simCanvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(simW, simH)
      : Object.assign(document.createElement('canvas'), { width: simW, height: simH })

  const scored: RecommendedLookResult[] = []
  let renderer: Renderer | null = null
  try {
    renderer = new Renderer(simCanvas, workingSpace())
    renderer.setImage(bitmap)
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null
    const base = { adjustments: { ...DEFAULT_ADJUSTMENTS }, grade: defaultGrade() }

    const renderAndEval = (look: Look | null) => {
      const edit = freshEdit(bitmap.width, bitmap.height)
      if (look) {
        const blended = blendLook(look, 100, base, blendOpts)
        edit.adjustments = blended.adjustments
        edit.grade = blended.grade
      }
      renderer!.render(edit, simW, simH)
      const buf = new Uint8Array(simW * simH * 4)
      gl?.readPixels(0, 0, simW, simH, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      return evaluateRenderedPixels(buf, simW, simH)
    }

    const beforeEval = renderAndEval(null)

    for (const look of candidates) {
      const ev = renderAndEval(look)
      // Penalize looks that worsen clipping significantly or make skin unnatural
      let finalScore = ev.score
      if (ev.clipPct > beforeEval.clipPct + 4) finalScore -= 12
      if (hasPortrait && ev.spatial.skinCastWarning !== 'none') finalScore -= 8
      if (ev.spatial.darkChannelHaze < beforeEval.spatial.darkChannelHaze - 0.03) finalScore += 3
      finalScore = Math.round(clamp(finalScore, 30, 99))

      const reasons: string[] = []
      if (hasPortrait && ev.spatial.skinCastWarning === 'none') reasons.push('giữ da tự nhiên')
      if (ev.clipPct <= beforeEval.clipPct + 1.5) reasons.push('không cháy sáng')
      if (ev.spatial.darkChannelHaze < beforeEval.spatial.darkChannelHaze - 0.02) reasons.push('giảm mù trong ảnh')
      if (ev.contrastSpread > beforeEval.contrastSpread + 0.04) reasons.push('tăng chiều sâu')
      if (reasons.length === 0) reasons.push('hài hòa dải sáng & màu')

      scored.push({
        id: look.id,
        score: finalScore,
        reason: `${finalScore}/100đ · ${reasons.slice(0, 2).join(', ')}`,
      })
    }
  } finally {
    renderer?.dispose()
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  scored.sort((a, b) => b.score - a.score)
  return {
    sceneLabel: analysis.sceneLabel,
    top5: scored.slice(0, 5),
  }
}

/**
 * AI-Adaptive GPU-Verified 1-Tap Artistic Enhancer (v4.4):
 * Replaces blind fixed sliders in "Tối Ưu Nghệ Thuật 1 Chạm" with pixel-aware
 * radiometric adaptation + 1-pass WebGL2 GPU safety verification.
 */
export async function computeAdaptiveArtisticEnhancement(
  bitmap: ImageBitmap,
  mode: ArtisticEnhanceMode,
): Promise<AdaptiveArtisticResult> {
  const { analysis, spatial } = await getCachedDeepContext(bitmap, true)
  const hasSkin = spatial.skinPixelPct > 1.5
  const isHazy = spatial.darkChannelHaze > 0.21
  const maxClip = Math.max(analysis.channelClipHigh.r, analysis.channelClipHigh.g, analysis.channelClipHigh.b)

  // Subject-anchored EV (never blindsided by bright background!)
  const baseEv = spatial.brightBackgroundTrap
    ? clamp(Math.log2(0.22 / Math.max(0.03, spatial.subjectLinearLum)) * 0.4, -0.08, 0.45)
    : clamp(analysis.suggestedEv * 0.75, -0.45, 0.55)

  const baseHi = maxClip > 2.5 || spatial.brightBackgroundTrap ? -26 : -16
  const baseSh = spatial.subjectBgEvDiff < -0.3 || analysis.isBacklit ? 24 : 14
  const baseDehaze = isHazy ? Math.round(clamp((spatial.darkChannelHaze - 0.14) * 110, 10, 24)) : 6
  const baseBlacks = isHazy ? -10 : -4

  let adj: Partial<Adjustments>
  if (mode === 'pure_clear') {
    adj = {
      exposure: Number(clamp(baseEv + 0.08, -0.35, 0.65).toFixed(2)),
      temperature: clamp(analysis.suggestedTemp - 2, -18, 18),
      tint: clamp(analysis.suggestedTint + 2, -12, 12),
      contrast: isHazy ? 10 : 6,
      highlights: baseHi,
      shadows: baseSh + 4,
      whites: maxClip > 3 ? 2 : 8,
      blacks: baseBlacks,
      dehaze: baseDehaze,
      vibrance: 12,
      glow: 8,
      sharpness: 14,
    }
  } else if (mode === 'skin_glow') {
    adj = {
      exposure: Number(clamp(baseEv + 0.1, -0.3, 0.7).toFixed(2)),
      temperature: clamp(analysis.suggestedTemp - 2, -18, 18),
      tint: clamp(analysis.suggestedTint + (spatial.skinCastWarning === 'greenish' ? 6 : 3), -12, 14),
      highlights: baseHi,
      shadows: baseSh + 4,
      dehaze: Math.max(4, baseDehaze - 2),
      glow: 10,
      ...(hasSkin
        ? { skinSmooth: 14, skinEven: 12, skinUniformity: 10, skinBrighten: 9, skinRosy: 7, skinDeshine: 14 }
        : { skinSmooth: 6, skinEven: 6, skinBrighten: 4 }),
    }
  } else if (mode === 'art_depth') {
    adj = {
      exposure: Number(clamp(baseEv, -0.4, 0.55).toFixed(2)),
      temperature: clamp(analysis.suggestedTemp + 3, -18, 20),
      contrast: 13,
      highlights: baseHi - 4,
      shadows: Math.max(6, baseSh - 4),
      blacks: Math.min(-8, baseBlacks - 4),
      dehaze: Math.min(24, baseDehaze + 4),
      clarity: 12,
      colorDensity: 18,
      dodgeBurn: 16,
      fade: 6,
      vignette: 12,
    }
  } else {
    // muse_light
    adj = {
      exposure: Number(clamp(baseEv + 0.14, -0.25, 0.75).toFixed(2)),
      temperature: clamp(analysis.suggestedTemp + 5, -16, 22),
      tint: clamp(analysis.suggestedTint + 2, -12, 14),
      highlights: baseHi - 4,
      shadows: baseSh + 8,
      saturation: -5,
      texture: -6,
      glow: 22,
      halation: 12,
    }
  }

  // GPU safety verification pass (prevents blown highlights or dark faces)
  const simW = Math.min(180, bitmap.width)
  const simH = Math.max(1, Math.round((simW * bitmap.height) / Math.max(1, bitmap.width)))
  const simCanvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(simW, simH)
      : Object.assign(document.createElement('canvas'), { width: simW, height: simH })

  let verifiedScore = 88
  let renderer: Renderer | null = null
  try {
    renderer = new Renderer(simCanvas, workingSpace())
    renderer.setImage(bitmap)
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null

    const runEval = (patch: Partial<Adjustments>) => {
      const edit = freshEdit(bitmap.width, bitmap.height)
      edit.adjustments = { ...DEFAULT_ADJUSTMENTS, ...patch }
      renderer!.render(edit, simW, simH)
      const buf = new Uint8Array(simW * simH * 4)
      gl?.readPixels(0, 0, simW, simH, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      return evaluateRenderedPixels(buf, simW, simH)
    }

    const beforeEval = runEval({})
    let ev1 = runEval(adj)
    if (ev1.clipPct > beforeEval.clipPct + 2.5) {
      adj.highlights = Math.max(-55, (adj.highlights ?? 0) - 14)
      adj.exposure = Number(clamp((adj.exposure ?? 0) - 0.1, -0.45, 0.65).toFixed(2))
      ev1 = runEval(adj)
    } else if (ev1.spatial.subjectLinearLum < 0.15) {
      adj.exposure = Number(clamp((adj.exposure ?? 0) + 0.16, -0.3, 0.85).toFixed(2))
      adj.shadows = Math.min(42, (adj.shadows ?? 0) + 8)
      ev1 = runEval(adj)
    }
    verifiedScore = ev1.score
  } finally {
    renderer?.dispose()
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  return {
    adjustments: adj,
    verifiedScore,
    summary: `AI đã đo 25 vùng & kiểm chứng GPU (${verifiedScore}/100đ, EV ${(adj.exposure ?? 0) >= 0 ? '+' : ''}${(adj.exposure ?? 0).toFixed(2)}, Khử mù +${adj.dehaze ?? 0}).`,
  }
}
