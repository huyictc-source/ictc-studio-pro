import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { detectFaces } from './faceAi'

export interface CullReport {
  /** Normalized focus sharpness score (0..100). Below ~22 indicates blur/camera shake. */
  sharpness: number
  /** Percentage of blown-out highlight pixels (0..100). */
  highlightClip: number
  /** Percentage of crushed shadow pixels (0..100). */
  shadowClip: number
  /** Detected face count from MediaPipe 468-point engine. */
  faces: number
  /** True when at least one detected face has closed eyes (low Eye Aspect Ratio). */
  eyesClosed: boolean
  /** Short Vietnamese issue tags for quick studio review. */
  issues: string[]
  /** Recommended rating 1..5 and pick/reject status. */
  suggestedFlag: 'pick' | 'reject' | 'none'
  suggestedRating: number
}

const ANALYSIS_EDGE = 384

// MediaPipe 468-point eye contour landmarks for Eye Aspect Ratio (EAR)
// Left eye: corners 33, 133; vertical pairs (160, 144) and (158, 153)
// Right eye: corners 362, 263; vertical pairs (385, 380) and (387, 373)
function eyeAspectRatio(
  face: NormalizedLandmark[],
  c1: number,
  c2: number,
  t1: number,
  b1: number,
  t2: number,
  b2: number,
): number {
  const dist = (a: number, b: number) => {
    const pa = face[a]
    const pb = face[b]
    if (!pa || !pb) return 0
    return Math.hypot(pa.x - pb.x, pa.y - pb.y)
  }
  const horiz = dist(c1, c2)
  if (horiz < 1e-5) return 0.3
  const vert = (dist(t1, b1) + dist(t2, b2)) * 0.5
  return vert / horiz
}

/**
 * Analyzes a single photo for studio culling:
 *  - Laplacian variance sharpness (focus / camera shake)
 *  - Highlight & shadow clipping
 *  - Optional MediaPipe AI blink detection (Eye Aspect Ratio)
 */
export async function analyzePhotoForCull(
  bitmap: ImageBitmap,
  checkBlinks = true,
): Promise<CullReport> {
  const scale = Math.min(1, ANALYSIS_EDGE / Math.max(bitmap.width, bitmap.height, 1))
  const w = Math.max(8, Math.round(bitmap.width * scale))
  const h = Math.max(8, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data

  const total = w * h
  const gray = new Float32Array(total)
  let blown = 0
  let crushed = 0

  for (let p = 0; p < total; p++) {
    const i = p * 4
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    gray[p] = 0.299 * r + 0.587 * g + 0.114 * b
    if (r >= 252 && g >= 252 && b >= 252) blown++
    else if (r <= 4 && g <= 4 && b <= 4) crushed++
  }

  // Laplacian variance on center 70% region (where subject/focus typically sits)
  const x0 = Math.max(1, Math.floor(w * 0.15))
  const x1 = Math.min(w - 1, Math.ceil(w * 0.85))
  const y0 = Math.max(1, Math.floor(h * 0.15))
  const y1 = Math.min(h - 1, Math.ceil(h * 0.85))
  let sumLap = 0
  let sumLap2 = 0
  let count = 0

  for (let y = y0; y < y1; y++) {
    const row = y * w
    for (let x = x0; x < x1; x++) {
      const p = row + x
      const lap =
        gray[p - w] + gray[p + w] + gray[p - 1] + gray[p + 1] - 4 * gray[p]
      sumLap += lap
      sumLap2 += lap * lap
      count++
    }
  }

  const mean = sumLap / Math.max(count, 1)
  const variance = Math.max(0, sumLap2 / Math.max(count, 1) - mean * mean)
  // Map typical photo Laplacian variance (0..1800) onto 0..100 perceptual sharpness
  const sharpness = Math.min(100, Math.round(Math.sqrt(variance) * 2.5))
  const highlightClip = Number(((blown / total) * 100).toFixed(1))
  const shadowClip = Number(((crushed / total) * 100).toFixed(1))

  let facesCount = 0
  let eyesClosed = false

  if (checkBlinks) {
    try {
      const faces = await detectFaces(canvas)
      facesCount = faces.length
      for (const face of faces) {
        const leftEar = eyeAspectRatio(face, 33, 133, 160, 144, 158, 153)
        const rightEar = eyeAspectRatio(face, 362, 263, 385, 380, 387, 373)
        const avgEar = (leftEar + rightEar) * 0.5
        if (avgEar < 0.175) {
          eyesClosed = true
          break
        }
      }
    } catch {
      /* ignore face detector error on non-portrait images */
    }
  }

  const issues: string[] = []
  if (sharpness < 20) issues.push('Mờ / Out-net')
  if (eyesClosed) issues.push('Nhắm mắt')
  if (highlightClip > 14) issues.push('Cháy sáng')
  if (shadowClip > 28) issues.push('Quá tối')

  let suggestedFlag: CullReport['suggestedFlag'] = 'none'
  let suggestedRating = 3

  if (issues.includes('Mờ / Out-net') || eyesClosed) {
    suggestedFlag = 'reject'
    suggestedRating = 1
  } else if (issues.length > 0) {
    suggestedFlag = 'none'
    suggestedRating = 2
  } else if (sharpness >= 42) {
    suggestedFlag = 'pick'
    suggestedRating = facesCount > 0 ? 5 : 4
  } else {
    suggestedFlag = 'pick'
    suggestedRating = 4
  }

  return {
    sharpness,
    highlightClip,
    shadowClip,
    faces: facesCount,
    eyesClosed,
    issues,
    suggestedFlag,
    suggestedRating,
  }
}
