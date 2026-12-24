import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { Adjustments } from '../types/adjustments'
import { DEFAULT_FACE_BEAUTY, type FaceBeautyOptions } from './faceAi'
import { analyzeImageDeep, type DeepImageAnalysis } from './deepImageAnalysis'

export type AiMasterIntensity = 'gentle' | 'natural' | 'vivid' | 'deep'

export const AI_INTENSITY_SCALE: Record<AiMasterIntensity, { label: string; factor: number }> = {
  gentle: { label: 'Nhẹ nhàng', factor: 0.65 },
  natural: { label: 'Tự nhiên', factor: 1.0 },
  vivid: { label: 'Nổi bật', factor: 1.25 },
  deep: { label: 'Chuyên sâu', factor: 1.45 },
}

export interface PixelTelemetry {
  totalPixels: number
  medianLum: number
  blownPct: number
  crushedPct: number
  contrastSpread: number
  hazeLevel: number
  suggestedEv: number
  suggestedTemp: number
  suggestedTint: number
  sceneLabel: string
  diagnostics: string[]
  faceCount: number
  faces: NormalizedLandmark[][]
  analysis: DeepImageAnalysis
}

export interface AiProposal {
  id: string
  badge: string
  title: string
  subtitle: string
  adjustments: Partial<Adjustments>
  faceBeauty: FaceBeautyOptions | null
}

export interface AiScanResult {
  telemetry: PixelTelemetry
  proposals: AiProposal[]
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Scales a proposal's adjustments & face retouch cleanly by user-chosen intensity. */
export function scaleProposal(
  proposal: AiProposal,
  intensity: AiMasterIntensity,
): { adjustments: Partial<Adjustments>; faceBeauty: FaceBeautyOptions | null } {
  const f = AI_INTENSITY_SCALE[intensity].factor
  const scaledAdj: Partial<Adjustments> = {}
  for (const [k, raw] of Object.entries(proposal.adjustments) as [keyof Adjustments, number][]) {
    if (k === 'exposure') scaledAdj[k] = Number(clamp(raw * f, -1.5, 1.5).toFixed(2))
    else if (k === 'denoise') scaledAdj[k] = Math.round(clamp(raw, 0, 65))
    else scaledAdj[k] = Math.round(clamp(raw * f, -100, 100))
  }
  let scaledFace: FaceBeautyOptions | null = null
  if (proposal.faceBeauty) {
    scaledFace = { ...proposal.faceBeauty }
    for (const key of [
      'faceRelight',
      'autoHeal',
      'wrinkleSoften',
      'darkCircles',
      'eyeBrighten',
      'eyeCleanCatchlight',
      'teethWhiten',
      'lipTint',
      'cheekBlush',
      'hairGloss',
    ] as const) {
      scaledFace[key] = Math.round(clamp(scaledFace[key] * f, 0, 70))
    }
  }
  return { adjustments: scaledAdj, faceBeauty: scaledFace }
}

/**
 * AI Auto Master v4.0:
 * Uses the unified DeepImageAnalysis engine (linear radiometrics, per-channel clipping,
 * 1:1 native noise/sharpness, neutral-guided WB & offline 468-pt face detection)
 * with ZERO artificial delays, and synthesizes scene-appropriate natural studio proposals.
 */
export async function runAiPixelScan(
  bitmap: ImageBitmap,
  onStage?: (stage: number, text: string) => void,
): Promise<AiScanResult> {
  const analysis = await analyzeImageDeep(bitmap, { onStage })

  onStage?.(4, 'Tính toán thông số riêng theo ảnh & phân hạng phương án tối ưu…')

  const hasFaces = analysis.faces.length > 0
  const maxClip = Math.max(
    analysis.channelClipHigh.r,
    analysis.channelClipHigh.g,
    analysis.channelClipHigh.b,
  )
  const isHazy = analysis.dynamicRangeStops < 6.5 && analysis.hazeLevel > 0.16

  // Noise-aware sharpening: denoise first when high ISO noise is detected, cap sharpen if blurry/noisy
  const baseDenoise =
    analysis.lumaNoise > 42 || analysis.chromaNoise > 35
      ? Math.round(clamp((analysis.lumaNoise + analysis.chromaNoise) * 0.35, 12, 42))
      : analysis.lumaNoise > 26
        ? 10
        : 0
  const safeSharp =
    analysis.blurRisk === 'strong'
      ? 10
      : analysis.lumaNoise > 45
        ? 8
        : hasFaces
          ? 12
          : 18

  const baseHighlights = maxClip > 3 ? -26 : -16
  const baseShadows = analysis.isBacklit ? 24 : analysis.channelClipLow.any > 4 ? 22 : 12
  const baseDehaze = isHazy ? 10 : 4

  // Identity-preserving natural studio retouch baseline (v4.0 calibrated)
  const naturalSkinAdj: Partial<Adjustments> = hasFaces
    ? {
        skinSmooth: 12,
        skinEven: 10,
        skinUniformity: 9,
        skinBrighten: 6,
        skinRosy: 4,
        skinDeshine: Math.max(...analysis.faceSamples.map((f) => f.foreheadSpecularPct), 0) > 10 ? 16 : 8,
      }
    : {}

  const proposals: AiProposal[] = []

  // 1. Always: Tự nhiên cao cấp (Natural Premium — preserves identity & pores)
  proposals.push({
    id: 'ai_natural_premium',
    badge: 'KHUYÊN DÙNG',
    title: 'Tự Nhiên Cao Cấp (Natural DSLR)',
    subtitle: hasFaces
      ? 'Giữ nguyên lỗ chân lông & đường nét nhận dạng, cân sáng/WB chuẩn, da sạch tự nhiên.'
      : 'Cân sáng tuyến tính & cân bằng trắng chuẩn, cứu vùng sáng, giữ màu trung thực như máy ảnh chuyên nghiệp.',
    adjustments: {
      exposure: clamp(analysis.suggestedEv, -0.9, 1.0),
      temperature: analysis.suggestedTemp,
      tint: analysis.suggestedTint,
      contrast: hasFaces ? 4 : 10,
      highlights: baseHighlights,
      shadows: baseShadows,
      whites: maxClip > 4 ? 0 : 6,
      dehaze: baseDehaze,
      vibrance: 10,
      denoise: baseDenoise,
      sharpness: safeSharp,
      ...naturalSkinAdj,
    },
    faceBeauty: hasFaces
      ? {
          ...DEFAULT_FACE_BEAUTY,
          faceRelight: analysis.isBacklit ? 28 : 12,
          autoHeal: 22,
          wrinkleSoften: 12,
          darkCircles: 22,
          eyeBrighten: 16,
          eyeCleanCatchlight: 18,
          teethWhiten: 8,
          lipTint: 0,
          cheekBlush: 0,
        }
      : null,
  })

  // 2. Scene-tailored: Korean Airy / Wedding Fine Art for portraits & bright scenes
  if (hasFaces || analysis.isHighKey) {
    proposals.push({
      id: 'ai_korean_airy',
      badge: 'TRONG TRẺO',
      title: analysis.sceneCategory === 'wedding' ? 'Ảnh Cưới Fine Art (Ivory)' : 'Trong Trẻo Hàn Quốc',
      subtitle: 'Vùng sáng chuyển êm như lụa, bảo vệ váy trắng, da sáng khỏe trong trẻo tự nhiên.',
      adjustments: {
        exposure: clamp(analysis.suggestedEv + 0.14, -0.8, 1.1),
        temperature: clamp(analysis.suggestedTemp - 2, -22, 22),
        tint: clamp(analysis.suggestedTint + 3, -16, 16),
        contrast: -2,
        highlights: baseHighlights - 4,
        shadows: baseShadows + 6,
        whites: 4,
        dehaze: Math.max(0, baseDehaze - 2),
        vibrance: 12,
        colorDensity: -4,
        glow: 10,
        denoise: baseDenoise,
        sharpness: Math.max(8, safeSharp - 2),
        ...(hasFaces
          ? {
              skinSmooth: 14,
              skinEven: 12,
              skinUniformity: 11,
              skinBrighten: 9,
              skinRosy: 7,
              skinDeshine: 14,
            }
          : {}),
      },
      faceBeauty: hasFaces
        ? {
            ...DEFAULT_FACE_BEAUTY,
            faceRelight: analysis.isBacklit ? 32 : 16,
            autoHeal: 26,
            wrinkleSoften: 14,
            darkCircles: 26,
            eyeBrighten: 20,
            eyeCleanCatchlight: 24,
            teethWhiten: 12,
            lipTint: 8,
            lipColor: 'rose',
            cheekBlush: 6,
          }
        : null,
    })
  }

  // 3. Studio / Editorial / Landscape Pro
  proposals.push({
    id: 'ai_editorial_studio',
    badge: hasFaces ? 'STUDIO PRO' : 'NGOẠI CẢNH',
    title: hasFaces ? 'Chân Dung Studio & Tạp Chí' : 'Rực Rỡ Ngoại Cảnh & Chiều Sâu',
    subtitle: hasFaces
      ? 'Tạo khối sáng tối Dodge & Burn tinh tế, màu phim sâu sang trọng, giữ chi tiết tóc & vải.'
      : 'Tăng chiều sâu mây trời, độ đậm màu quang học (Color Density) & vi tương phản sắc nét.',
    adjustments: {
      exposure: clamp(analysis.suggestedEv + 0.04, -0.9, 0.95),
      temperature: clamp(analysis.suggestedTemp + 3, -24, 24),
      tint: analysis.suggestedTint,
      contrast: 12,
      highlights: baseHighlights - 4,
      shadows: baseShadows - 2,
      blacks: -5,
      dehaze: baseDehaze + 4,
      vibrance: 14,
      colorDensity: hasFaces ? 16 : 24,
      filmPrint: 24,
      clarity: hasFaces ? 4 : 10,
      dodgeBurn: hasFaces ? 16 : 10,
      denoise: baseDenoise,
      sharpness: safeSharp + 4,
      vignette: 8,
      ...(hasFaces
        ? {
            skinSmooth: 15,
            skinEven: 12,
            skinUniformity: 12,
            skinBrighten: 8,
            skinRosy: 5,
            skinDeshine: 18,
          }
        : {}),
    },
    faceBeauty: hasFaces
      ? {
          ...DEFAULT_FACE_BEAUTY,
          faceRelight: analysis.isBacklit ? 30 : 18,
          autoHeal: 28,
          wrinkleSoften: 18,
          darkCircles: 28,
          eyeBrighten: 22,
          eyeCleanCatchlight: 26,
          teethWhiten: 14,
          lipTint: 12,
          lipColor: 'rose',
          cheekBlush: 8,
          hairGloss: 14,
        }
      : null,
  })

  // 4. Điện ảnh Cinematic (2383) — great for backlit, night, sunset, and editorial portraits
  proposals.push({
    id: 'ai_cinematic_2383',
    badge: 'ĐIỆN ẢNH',
    title: 'Điện Ảnh Sang Trọng (Film 2383)',
    subtitle: 'Cuộn vùng sáng mềm kiểu phim chiếu rạp 2383, chiều sâu điện ảnh, bảo toàn chi tiết vùng tối.',
    adjustments: {
      exposure: clamp(analysis.suggestedEv, -0.9, 0.9),
      temperature: clamp(analysis.suggestedTemp + (analysis.intentionalWarmScene ? 2 : 6), -24, 24),
      tint: analysis.suggestedTint,
      contrast: 10,
      highlights: baseHighlights - 4,
      shadows: baseShadows - 4,
      colorDensity: 24,
      filmPrint: 44,
      fade: 6,
      glow: 10,
      halation: 10,
      grain: 8,
      vignette: 12,
      denoise: baseDenoise,
      sharpness: safeSharp,
      ...(hasFaces
        ? {
            skinSmooth: 11,
            skinEven: 9,
            skinUniformity: 8,
            skinRosy: 3,
          }
        : {}),
    },
    faceBeauty: hasFaces
      ? {
          ...DEFAULT_FACE_BEAUTY,
          faceRelight: analysis.isBacklit ? 26 : 14,
          autoHeal: 20,
          wrinkleSoften: 10,
          darkCircles: 20,
          eyeBrighten: 16,
          eyeCleanCatchlight: 18,
          teethWhiten: 6,
        }
      : null,
  })

  return {
    telemetry: {
      totalPixels: analysis.totalPixels,
      medianLum: analysis.medianDisplayLum,
      blownPct: analysis.channelClipHigh.any,
      crushedPct: analysis.channelClipLow.any,
      contrastSpread: analysis.percentiles.p90 - analysis.percentiles.p10,
      hazeLevel: analysis.hazeLevel,
      suggestedEv: analysis.suggestedEv,
      suggestedTemp: analysis.suggestedTemp,
      suggestedTint: analysis.suggestedTint,
      sceneLabel: analysis.sceneLabel,
      diagnostics: analysis.issues.map((i) => `${i.title}: ${i.recommendation}`),
      faceCount: analysis.faces.length,
      faces: analysis.faces,
      analysis,
    },
    proposals,
  }
}
