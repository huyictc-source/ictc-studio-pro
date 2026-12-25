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
  /** Expression / smile score 0..100 derived from mouth-corner ratio on detected faces. */
  smileScore: number
  /** Composite studio culling score 0..100 (sharpness + eyes + lighting + smile). */
  overallScore: number
  /** 64-bit perceptual dHash (16 hex chars) for burst / duplicate scene grouping. */
  dHash: string
  /** Assigned scene/burst group number (1-based) after grouping. */
  sceneGroup?: number
  /** True when this photo is the highest-scoring shot inside its burst/scene group. */
  isBestInGroup?: boolean
  /** Short Vietnamese issue tags for quick studio review. */
  issues: string[]
  /** Recommended rating 1..5 and pick/reject status. */
  suggestedFlag: 'pick' | 'reject' | 'none'
  suggestedRating: number
}

const ANALYSIS_EDGE = 384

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

/** Estimates natural smile/expression openness (0..100) from MediaPipe mouth landmarks. */
function measureSmileScore(face: NormalizedLandmark[]): number {
  const leftCorner = face[61]
  const rightCorner = face[291]
  const upperLip = face[13]
  const lowerLip = face[14]
  const leftEye = face[33]
  const rightEye = face[263]
  if (!leftCorner || !rightCorner || !upperLip || !lowerLip || !leftEye || !rightEye) return 50
  const eyeSpan = Math.max(1e-4, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y))
  const mouthWidth = Math.hypot(rightCorner.x - leftCorner.x, rightCorner.y - leftCorner.y)
  const cornerY = (leftCorner.y + rightCorner.y) * 0.5
  const centerY = (upperLip.y + lowerLip.y) * 0.5
  const lift = (centerY - cornerY) / eyeSpan // positive when corners lift up
  const ratio = mouthWidth / eyeSpan
  return Math.max(0, Math.min(100, Math.round(45 + (ratio - 0.52) * 90 + lift * 220)))
}

/** Computes a compact 64-bit difference hash (dHash) for near-duplicate / burst grouping. */
function computeDHash(source: HTMLCanvasElement): string {
  const c = document.createElement('canvas')
  c.width = 9
  c.height = 8
  const ctx = c.getContext('2d')!
  ctx.drawImage(source, 0, 0, 9, 8)
  const px = ctx.getImageData(0, 0, 9, 8).data
  const lum = (x: number, y: number) => {
    const i = (y * 9 + x) * 4
    return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
  }
  let hex = ''
  for (let y = 0; y < 8; y++) {
    let byte = 0
    for (let x = 0; x < 8; x++) {
      if (lum(x, y) > lum(x + 1, y)) byte |= 1 << (7 - x)
    }
    hex += byte.toString(16).padStart(2, '0')
  }
  c.width = 0
  c.height = 0
  return hex
}

export function hammingDistanceHex(a: string, b: string): number {
  if (a.length !== b.length) return 64
  let dist = 0
  for (let i = 0; i < a.length; i += 2) {
    let x = parseInt(a.slice(i, i + 2), 16) ^ parseInt(b.slice(i, i + 2), 16)
    while (x) {
      dist += x & 1
      x >>= 1
    }
  }
  return dist
}

/**
 * Groups consecutive/similar burst shots by perceptual dHash (Hamming <= 12)
 * and crowns the highest-scoring photo in each group as Best Shot.
 */
export function groupBurstShots(
  reports: CullReport[],
  maxHamming = 12,
): { groupCount: number; duplicatesMarked: number } {
  const groupReps: { groupId: number; hash: string; members: CullReport[] }[] = []

  for (const r of reports) {
    let matched = groupReps.find((g) => hammingDistanceHex(g.hash, r.dHash) <= maxHamming)
    if (!matched) {
      matched = { groupId: groupReps.length + 1, hash: r.dHash, members: [] }
      groupReps.push(matched)
    }
    r.sceneGroup = matched.groupId
    matched.members.push(r)
  }

  let duplicatesMarked = 0
  for (const g of groupReps) {
    g.members.sort((a, b) => b.overallScore - a.overallScore)
    g.members.forEach((m, idx) => {
      m.isBestInGroup = idx === 0
      if (idx > 0 && g.members.length > 1) {
        duplicatesMarked++
        if (!m.issues.includes(`Trùng góc #${g.groupId}`)) {
          m.issues = [...m.issues, `Trùng góc #${g.groupId}`]
        }
        if (m.suggestedFlag === 'pick') {
          m.suggestedFlag = 'none'
          m.suggestedRating = Math.min(m.suggestedRating, 3)
        }
      }
    })
  }

  return { groupCount: groupReps.length, duplicatesMarked }
}

/**
 * Analyzes a single photo for studio culling:
 *  - Laplacian variance sharpness (focus / camera shake)
 *  - Highlight & shadow clipping
 *  - 64-bit perceptual dHash for burst/scene grouping
 *  - Optional MediaPipe AI blink & expression detection (468-point)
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
  const dHash = computeDHash(canvas)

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
  const sharpness = Math.min(100, Math.round(Math.sqrt(variance) * 2.5))
  const highlightClip = Number(((blown / total) * 100).toFixed(1))
  const shadowClip = Number(((crushed / total) * 100).toFixed(1))

  let facesCount = 0
  let eyesClosed = false
  let smileScore = 50

  if (checkBlinks) {
    try {
      const faces = await detectFaces(canvas)
      facesCount = faces.length
      if (faces.length > 0) {
        let smileSum = 0
        for (const face of faces) {
          smileSum += measureSmileScore(face)
          const leftEar = eyeAspectRatio(face, 33, 133, 160, 144, 158, 153)
          const rightEar = eyeAspectRatio(face, 362, 263, 385, 380, 387, 373)
          const avgEar = (leftEar + rightEar) * 0.5
          if (avgEar < 0.175) {
            eyesClosed = true
          }
        }
        smileScore = Math.round(smileSum / faces.length)
      }
    } catch {
      /* ignore face detector error on non-portrait images */
    }
  }

  canvas.width = 0
  canvas.height = 0

  const issues: string[] = []
  if (sharpness < 20) issues.push('Mờ / Out-net')
  if (eyesClosed) issues.push('Nhắm mắt')
  if (highlightClip > 14) issues.push('Cháy sáng')
  if (shadowClip > 28) issues.push('Quá tối')

  const overallScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        sharpness * 0.55 +
          (eyesClosed ? 0 : 25) +
          Math.max(0, 15 - highlightClip * 0.6 - shadowClip * 0.3) +
          (facesCount > 0 ? smileScore * 0.08 : 5),
      ),
    ),
  )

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
    smileScore,
    overallScore,
    dHash,
    issues,
    suggestedFlag,
    suggestedRating,
  }
}
