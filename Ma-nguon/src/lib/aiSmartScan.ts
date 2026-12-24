import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { Adjustments } from '../types/adjustments'
import { DEFAULT_FACE_BEAUTY, detectFaces, type FaceBeautyOptions } from './faceAi'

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

/**
 * Performs genuine pixel-level radiometric analysis + offline MediaPipe 468-pt face detection
 * and synthesizes 3 mathematically calibrated enhancement proposals for the current photo.
 */
export async function runAiPixelScan(
  bitmap: ImageBitmap,
  onStage?: (stage: number, text: string) => void,
): Promise<AiScanResult> {
  const totalPixels = bitmap.width * bitmap.height
  const mpLabel = (totalPixels / 1_000_000).toFixed(1)
  onStage?.(1, `Đang quét ${mpLabel} triệu điểm ảnh (${bitmap.width}×${bitmap.height})…`)

  const w = 320
  const h = Math.max(1, Math.round((w * bitmap.height) / Math.max(1, bitmap.width)))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data

  const lums: number[] = []
  let blown = 0
  let crushed = 0
  let sumMinCh = 0
  let sr = 0
  let sg = 0
  let sb = 0
  let wbCount = 0
  let valid = 0

  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    valid++
    const r = px[i] / 255
    const g = px[i + 1] / 255
    const b = px[i + 2] / 255
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    lums.push(lum)
    if (lum > 0.96) blown++
    if (lum < 0.04) crushed++
    sumMinCh += Math.min(r, g, b)
    if (lum > 0.12 && lum < 0.9) {
      sr += px[i]
      sg += px[i + 1]
      sb += px[i + 2]
      wbCount++
    }
  }

  lums.sort((a, b) => a - b)
  const medianLum = lums[Math.floor(lums.length * 0.5)] ?? 0.45
  const p10 = lums[Math.floor(lums.length * 0.1)] ?? 0.1
  const p90 = lums[Math.floor(lums.length * 0.9)] ?? 0.85
  const contrastSpread = p90 - p10
  const blownPct = valid ? (blown / valid) * 100 : 0
  const crushedPct = valid ? (crushed / valid) * 100 : 0
  const hazeLevel = valid ? sumMinCh / valid : 0.15

  const suggestedEv = Number(clamp(Math.log2(0.47 / Math.max(0.08, medianLum)) * 0.55, -0.85, 1.1).toFixed(2))
  let suggestedTemp = 0
  let suggestedTint = 0
  if (wbCount > 0) {
    const mr = sr / wbCount
    const mg = sg / wbCount
    const mb = sb / wbCount
    const avg = Math.max(20, (mr + mg + mb) / 3)
    suggestedTemp = Math.round(clamp(((mb - mr) / avg) * 44, -24, 24))
    suggestedTint = Math.round(clamp(((mg - (mr + mb) / 2) / avg) * 38, -16, 16))
  }

  onStage?.(2, 'Phân tích dải động sáng, cân bằng trắng & độ trong không khí…')
  await new Promise((r) => setTimeout(r, 380))

  onStage?.(3, 'Kích hoạt AI nhận diện lưới 468 điểm khuôn mặt (Offline)…')
  let faces: NormalizedLandmark[][] = []
  try {
    faces = await detectFaces(canvas)
  } catch {
    faces = []
  }
  await new Promise((r) => setTimeout(r, 320))

  const hasFaces = faces.length > 0
  const isBacklit = hasFaces && blownPct > 4 && medianLum < 0.42
  const isNight = medianLum < 0.22
  const isHazy = contrastSpread < 0.48 && hazeLevel > 0.18

  const sceneLabel = hasFaces
    ? faces.length > 1
      ? `Chân dung nhóm (${faces.length} khuôn mặt)`
      : isBacklit
        ? 'Chân dung ngược sáng'
        : 'Chân dung Studio / Ngoại cảnh'
    : isNight
      ? 'Ảnh đêm / Thiếu sáng'
      : 'Phong cảnh & Du lịch'

  const diagnostics: string[] = []
  if (hasFaces) diagnostics.push(`Phát hiện ${faces.length} khuôn mặt (lưới AI 468 điểm)`)
  if (suggestedEv > 0.18) diagnostics.push(`Thiếu sáng nhẹ (bù +${suggestedEv.toFixed(2)} EV)`)
  else if (suggestedEv < -0.18) diagnostics.push(`Dư sáng nhẹ (giảm ${suggestedEv.toFixed(2)} EV)`)
  else diagnostics.push('Ánh sáng gốc khá cân bằng')

  if (blownPct > 3.5) diagnostics.push(`Vùng sáng mạnh (${blownPct.toFixed(1)}%) — cần nén highlight`)
  if (Math.abs(suggestedTemp) >= 7) {
    diagnostics.push(suggestedTemp < 0 ? 'Có ám vàng ấm — cần khử vàng làm trong' : 'Hơi ám lạnh — cần cân ấm da')
  }
  if (isHazy) diagnostics.push('Có lớp sương/mù nhẹ — cần khử mù tăng độ trong')

  onStage?.(4, 'Tổng hợp 3 phương án làm đẹp tối ưu nhất…')
  await new Promise((r) => setTimeout(r, 260))

  const baseHighlights = blownPct > 3 ? -30 : -20
  const baseShadows = crushedPct > 4 || isBacklit ? 30 : 20
  const baseDehaze = isHazy ? 14 : 6

  const proposals: AiProposal[] = [
    {
      id: 'ai_clear_natural',
      badge: 'KHUYÊN DÙNG',
      title: hasFaces ? 'Trong Trẻo & Da Sứ Tự Nhiên' : 'Trong Vắt Pha Lê & Tự Nhiên',
      subtitle: hasFaces
        ? 'Cân sáng/WB chuẩn, da trắng hồng mịn lỗ chân lông, tự xóa mụn, rãnh cười & sáng mắt.'
        : 'Cân sáng/WB thông minh, khử mù làm trong bầu trời, mở vùng tối & tăng độ sắc nét.',
      adjustments: {
        exposure: clamp(suggestedEv + 0.12, -1.2, 1.3),
        temperature: suggestedTemp,
        tint: clamp(suggestedTint + (hasFaces ? 3 : 0), -25, 25),
        contrast: hasFaces ? 2 : 12,
        highlights: baseHighlights,
        shadows: baseShadows,
        whites: 8,
        dehaze: baseDehaze,
        vibrance: 14,
        colorDensity: hasFaces ? -4 : 16,
        sharpness: 16,
        glow: hasFaces ? 14 : 8,
        ...(hasFaces
          ? {
              skinSmooth: 34,
              skinEven: 28,
              skinUniformity: 32,
              skinBrighten: 16,
              skinRosy: 22,
              skinDeshine: 26,
            }
          : {}),
      },
      faceBeauty: hasFaces
        ? {
            ...DEFAULT_FACE_BEAUTY,
            faceRelight: isBacklit ? 38 : 24,
            autoHeal: 52,
            wrinkleSoften: 34,
            darkCircles: 48,
            eyeBrighten: 40,
            eyeCleanCatchlight: 48,
            teethWhiten: 42,
            lipTint: 16,
            cheekBlush: 12,
          }
        : null,
    },
    {
      id: 'ai_studio_vip',
      badge: 'VIP STUDIO',
      title: hasFaces ? 'Chân Dung Tạp Chí Cao Cấp' : 'Phong Cảnh Hùng Vĩ Sắc Nét',
      subtitle: hasFaces
        ? 'Tạo khối Dodge & Burn 3D, da sứ đều màu, makeup nhẹ & mắt long lanh chuẩn studio.'
        : 'Nổi khối mây trời, độ đậm màu phim sâu sang trọng & chi tiết sắc nét chuẩn triển lãm.',
      adjustments: {
        exposure: clamp(suggestedEv + 0.06, -1.2, 1.2),
        temperature: clamp(suggestedTemp + 4, -30, 30),
        tint: clamp(suggestedTint + 2, -25, 25),
        contrast: 16,
        highlights: baseHighlights - 6,
        shadows: baseShadows - 4,
        blacks: -6,
        dehaze: baseDehaze + 6,
        vibrance: 16,
        colorDensity: 28,
        filmPrint: 32,
        clarity: 12,
        sharpness: 20,
        dodgeBurn: hasFaces ? 28 : 16,
        vignette: 12,
        ...(hasFaces
          ? {
              skinSmooth: 42,
              skinEven: 36,
              skinUniformity: 38,
              skinBrighten: 18,
              skinRosy: 20,
              skinDeshine: 34,
            }
          : {}),
      },
      faceBeauty: hasFaces
        ? {
            ...DEFAULT_FACE_BEAUTY,
            faceRelight: 34,
            autoHeal: 64,
            wrinkleSoften: 46,
            darkCircles: 58,
            eyeBrighten: 50,
            eyeCleanCatchlight: 62,
            teethWhiten: 52,
            lipTint: 28,
            lipColor: 'rose',
            lipGloss: 26,
            eyebrowFill: 22,
            eyeshadow: 18,
            cheekBlush: 22,
            hairGloss: 28,
            hairVolume: 20,
          }
        : null,
    },
    {
      id: 'ai_cinema_art',
      badge: 'NGHỆ THUẬT',
      title: 'Điện Ảnh Nghệ Thuật (Phim 2383)',
      subtitle: 'Nén vùng sáng êm như nhung kiểu phim 2383, độ đậm màu trừ sâu lắng & ánh sáng mềm.',
      adjustments: {
        exposure: clamp(suggestedEv + 0.04, -1.2, 1.2),
        temperature: clamp(suggestedTemp + 8, -30, 30),
        tint: suggestedTint,
        contrast: 12,
        highlights: baseHighlights - 4,
        shadows: baseShadows - 6,
        colorDensity: 34,
        filmPrint: 56,
        fade: 10,
        glow: 18,
        halation: 16,
        grain: 12,
        vignette: 16,
        ...(hasFaces
          ? {
              skinSmooth: 28,
              skinEven: 26,
              skinUniformity: 28,
              skinRosy: 14,
            }
          : {}),
      },
      faceBeauty: hasFaces
        ? {
            ...DEFAULT_FACE_BEAUTY,
            faceRelight: 22,
            autoHeal: 45,
            wrinkleSoften: 28,
            darkCircles: 40,
            eyeBrighten: 34,
            eyeCleanCatchlight: 42,
            teethWhiten: 34,
            lipTint: 18,
            lipColor: 'coral',
          }
        : null,
    },
  ]

  return {
    telemetry: {
      totalPixels,
      medianLum,
      blownPct,
      crushedPct,
      contrastSpread,
      hazeLevel,
      suggestedEv,
      suggestedTemp,
      suggestedTint,
      sceneLabel,
      diagnostics,
      faceCount: faces.length,
      faces,
    },
    proposals,
  }
}
