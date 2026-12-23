import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision'

export interface FaceBeautyOptions {
  faceRelight: number // 0..100 (Illuminate face oval naturally)
  darkCircles: number // 0..100 (Lift & neutralize under-eye shadows)
  eyeBrighten: number // 0..100 (Brighten eyes & crisp catchlight)
  glassesGlare: number // 0..100 (Evoto-style eyeglass specular glare remover)
  teethWhiten: number // 0..100 (De-yellow & brighten teeth)
  lipTint: number // 0..100 (Natural rosy lip enhancement)
  lipColor: 'rose' | 'coral' | 'berry'
  cheekBlush: number // 0..100 (Soft studio cheekbone blush)
  slimJaw: number // 0..100 (Subtle natural jawline contour)
  eyeEnlarge: number // 0..100 (Subtle natural eye enlargement)
  showMesh: boolean
}

export const DEFAULT_FACE_BEAUTY: FaceBeautyOptions = {
  faceRelight: 0,
  darkCircles: 0,
  eyeBrighten: 0,
  glassesGlare: 0,
  teethWhiten: 0,
  lipTint: 0,
  lipColor: 'rose',
  cheekBlush: 0,
  slimJaw: 0,
  eyeEnlarge: 0,
  showMesh: false,
}

// MediaPipe 468-point anatomical landmark polygons
const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
]
const LEFT_EYE = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7]
const RIGHT_EYE = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]
const LEFT_UNDER_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 243, 112, 26, 22, 23, 24, 110, 25]
const RIGHT_UNDER_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 463, 341, 256, 252, 253, 254, 339, 255]
const OUTER_LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
const INNER_MOUTH = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]
const LEFT_CHEEK_IDX = [116, 117, 118, 101, 50, 205, 187, 123]
const RIGHT_CHEEK_IDX = [345, 346, 347, 330, 280, 425, 411, 352]

const LIP_RGB: Record<FaceBeautyOptions['lipColor'], [number, number, number]> = {
  rose: [204, 78, 96],
  coral: [222, 104, 86],
  berry: [168, 52, 82],
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null

async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const wasmBase = new URL('./models/mediapipe/wasm', window.location.href).href
      const modelUrl = new URL('./models/mediapipe/face_landmarker.task', window.location.href).href
      const vision = await FilesetResolver.forVisionTasks(wasmBase)
      try {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
          runningMode: 'IMAGE',
          numFaces: 8,
          minFaceDetectionConfidence: 0.4,
          minFacePresenceConfidence: 0.4,
        })
      } catch {
        // Fallback to CPU WASM when GPU delegate is unavailable
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
          runningMode: 'IMAGE',
          numFaces: 8,
          minFaceDetectionConfidence: 0.4,
          minFacePresenceConfidence: 0.4,
        })
      }
    })()
  }
  return landmarkerPromise
}

/** Detects up to 8 faces (468 landmarks each) 100% offline. */
export async function detectFaces(
  source: HTMLCanvasElement,
): Promise<NormalizedLandmark[][]> {
  const landmarker = await getFaceLandmarker()
  const result = landmarker.detect(source)
  return result.faceLandmarks ?? []
}

function tracePoly(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  indices: number[],
  w: number,
  h: number,
) {
  ctx.beginPath()
  indices.forEach((idx, i) => {
    const pt = landmarks[idx]
    if (!pt) return
    if (i === 0) ctx.moveTo(pt.x * w, pt.y * h)
    else ctx.lineTo(pt.x * w, pt.y * h)
  })
  ctx.closePath()
}

function buildPolygonMask(
  w: number,
  h: number,
  faces: NormalizedLandmark[][],
  polys: number[][],
  blurPx: number,
  excludePolys?: number[][],
): Uint8ClampedArray {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, w, h)

  if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`
  ctx.fillStyle = '#ffffff'
  for (const face of faces) {
    for (const poly of polys) {
      tracePoly(ctx, face, poly, w, h)
      ctx.fill()
    }
  }
  if (excludePolys) {
    ctx.globalCompositeOperation = 'destination-out'
    for (const face of faces) {
      for (const poly of excludePolys) {
        tracePoly(ctx, face, poly, w, h)
        ctx.fill()
      }
    }
  }

  const data = ctx.getImageData(0, 0, w, h).data
  const alpha = new Uint8ClampedArray(w * h)
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
  return alpha
}

function centerOf(
  landmarks: NormalizedLandmark[],
  indices: number[],
  w: number,
  h: number,
): { x: number; y: number } {
  let sx = 0
  let sy = 0
  let n = 0
  for (const idx of indices) {
    const pt = landmarks[idx]
    if (pt) {
      sx += pt.x * w
      sy += pt.y * h
      n++
    }
  }
  return n ? { x: sx / n, y: sy / n } : { x: 0, y: 0 }
}

/**
 * Applies anatomically-targeted AI Face Beauty retouching onto `target`.
 */
export function renderFaceBeauty(
  source: HTMLCanvasElement,
  target: HTMLCanvasElement,
  faces: NormalizedLandmark[][],
  options: FaceBeautyOptions,
): void {
  const w = source.width
  const h = source.height
  target.width = w
  target.height = h
  const ctx = target.getContext('2d')!
  ctx.drawImage(source, 0, 0)

  if (faces.length === 0) return

  // Scale feathering proportionally to face size
  const firstFace = faces[0]
  const faceSpan = Math.max(
    40,
    Math.hypot(
      (firstFace[234].x - firstFace[454].x) * w,
      (firstFace[234].y - firstFace[454].y) * h,
    ),
  )

  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data

  // 1. Face Relight (illuminates exact face oval naturally)
  if (options.faceRelight > 0) {
    const mask = buildPolygonMask(w, h, faces, [FACE_OVAL], Math.max(8, faceSpan * 0.14))
    const amt = (options.faceRelight / 100) * 0.32
    for (let p = 0; p < mask.length; p++) {
      const m = mask[p] / 255
      if (m < 0.01) continue
      const i = p * 4
      const lift = amt * m
      d[i] = Math.min(255, Math.round(d[i] + (255 - d[i]) * lift * 0.72))
      d[i + 1] = Math.min(255, Math.round(d[i + 1] + (255 - d[i + 1]) * lift * 0.7))
      d[i + 2] = Math.min(255, Math.round(d[i + 2] + (255 - d[i + 2]) * lift * 0.75))
    }
  }

  // 2. Dark Circles / Under-Eye Shadow Lift
  if (options.darkCircles > 0) {
    const mask = buildPolygonMask(
      w,
      h,
      faces,
      [LEFT_UNDER_EYE, RIGHT_UNDER_EYE],
      Math.max(4, faceSpan * 0.055),
      [LEFT_EYE, RIGHT_EYE],
    )
    const amt = (options.darkCircles / 100) * 0.42
    for (let p = 0; p < mask.length; p++) {
      const m = mask[p] / 255
      if (m < 0.01) continue
      const i = p * 4
      const wgt = m * amt
      // Warm peach lift neutralises bluish-purple under-eye shadows
      d[i] = Math.min(255, Math.round(d[i] + (255 - d[i]) * wgt * 0.56))
      d[i + 1] = Math.min(255, Math.round(d[i + 1] + (255 - d[i + 1]) * wgt * 0.46))
      d[i + 2] = Math.min(255, Math.round(d[i + 2] + (255 - d[i + 2]) * wgt * 0.36))
    }
  }

  // 3. Eye Brighten & Crisp Iris Contrast
  if (options.eyeBrighten > 0) {
    const mask = buildPolygonMask(w, h, faces, [LEFT_EYE, RIGHT_EYE], Math.max(1.5, faceSpan * 0.015))
    const amt = (options.eyeBrighten / 100) * 0.55
    for (let p = 0; p < mask.length; p++) {
      const m = mask[p] / 255
      if (m < 0.02) continue
      const i = p * 4
      const r = d[i]
      const g = d[i + 1]
      const b = d[i + 2]
      const luma = 0.299 * r + 0.587 * g + 0.114 * b
      const wgt = m * amt
      // Brighten sclera & catchlights while slightly deepening dark pupil/lashes for crispness
      if (luma > 95) {
        const boost = 1 + wgt * 0.38
        d[i] = Math.min(255, Math.round(r * boost))
        d[i + 1] = Math.min(255, Math.round(g * boost))
        d[i + 2] = Math.min(255, Math.round(b * (boost + wgt * 0.08)))
      } else {
        const deep = 1 - wgt * 0.14
        d[i] = Math.max(0, Math.round(r * deep))
        d[i + 1] = Math.max(0, Math.round(g * deep))
        d[i + 2] = Math.max(0, Math.round(b * deep))
      }
    }
  }

  // 3b. Glasses Glare Remover (attenuates harsh specular reflections over eyes)
  if (options.glassesGlare > 0) {
    const lensMask = buildPolygonMask(
      w,
      h,
      faces,
      [LEFT_EYE, RIGHT_EYE, LEFT_UNDER_EYE, RIGHT_UNDER_EYE],
      Math.max(8, faceSpan * 0.11),
    )
    const amt = (options.glassesGlare / 100) * 0.82
    const origCopy = new Uint8ClampedArray(d)
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const p = y * w + x
        const m = lensMask[p] / 255
        if (m < 0.05) continue
        const i = p * 4
        const r = origCopy[i], g = origCopy[i + 1], b = origCopy[i + 2]
        const luma = 0.299 * r + 0.587 * g + 0.114 * b
        const chroma = Math.max(r, g, b) - Math.min(r, g, b)
        // Target blown specular reflections (very bright & desaturated/cyan-white)
        if (luma < 185 || chroma > 55) continue
        const glareConf = Math.min(1, (luma - 185) / 55) * Math.min(1, (55 - chroma) / 40)
        // Estimate non-glare local color from slightly darker neighbours
        let accR = 0, accG = 0, accB = 0, cnt = 0
        for (const [ox, oy] of [[-4, 0], [4, 0], [0, -4], [0, 4], [-3, -3], [3, 3]]) {
          const nx = Math.max(0, Math.min(w - 1, x + ox))
          const ny = Math.max(0, Math.min(h - 1, y + oy))
          const ni = (ny * w + nx) * 4
          const nl = 0.299 * origCopy[ni] + 0.587 * origCopy[ni + 1] + 0.114 * origCopy[ni + 2]
          if (nl < luma - 12) {
            accR += origCopy[ni]
            accG += origCopy[ni + 1]
            accB += origCopy[ni + 2]
            cnt++
          }
        }
        const wgt = m * amt * glareConf
        const targetR = cnt > 0 ? accR / cnt : r * 0.68
        const targetG = cnt > 0 ? accG / cnt : g * 0.66
        const targetB = cnt > 0 ? accB / cnt : b * 0.64
        d[i] = Math.round(r * (1 - wgt) + targetR * wgt)
        d[i + 1] = Math.round(g * (1 - wgt) + targetG * wgt)
        d[i + 2] = Math.round(b * (1 - wgt) + targetB * wgt)
      }
    }
  }

  // 4. Natural Teeth Whitening (targets teeth inside inner mouth only)
  if (options.teethWhiten > 0) {
    const mask = buildPolygonMask(w, h, faces, [INNER_MOUTH], Math.max(1.5, faceSpan * 0.014))
    const amt = (options.teethWhiten / 100) * 0.78
    for (let p = 0; p < mask.length; p++) {
      const m = mask[p] / 255
      if (m < 0.02) continue
      const i = p * 4
      const r = d[i]
      const g = d[i + 1]
      const b = d[i + 2]
      const luma = 0.299 * r + 0.587 * g + 0.114 * b
      // Select tooth-like pixels (bright enough, not pink/red gums or dark tongue)
      const redness = r - g
      if (luma < 90 || redness > 38) continue
      const toothConfidence = Math.min(1, (luma - 90) / 70) * Math.min(1, (38 - redness) / 28)
      const wgt = m * amt * toothConfidence
      const neutralWhite = Math.min(255, luma * 1.18 + 18)
      d[i] = Math.round(r + (neutralWhite - r) * wgt * 0.65)
      d[i + 1] = Math.round(g + (neutralWhite - g) * wgt * 0.72)
      d[i + 2] = Math.round(b + (neutralWhite - b) * wgt * 0.88)
    }
  }

  // 5. Natural Lip Tint (outer lips minus inner mouth so teeth stay clean)
  if (options.lipTint > 0) {
    const mask = buildPolygonMask(
      w,
      h,
      faces,
      [OUTER_LIPS],
      Math.max(2, faceSpan * 0.018),
      [INNER_MOUTH],
    )
    const [tr, tg, tb] = LIP_RGB[options.lipColor]
    const amt = (options.lipTint / 100) * 0.45
    for (let p = 0; p < mask.length; p++) {
      const m = mask[p] / 255
      if (m < 0.01) continue
      const i = p * 4
      const wgt = m * amt
      // Soft-light style blend preserves natural lip highlights & creases
      d[i] = Math.round(d[i] * (1 - wgt) + tr * wgt)
      d[i + 1] = Math.round(d[i + 1] * (1 - wgt) + tg * wgt)
      d[i + 2] = Math.round(d[i + 2] * (1 - wgt) + tb * wgt)
    }
  }

  ctx.putImageData(img, 0, 0)

  // 5b. Subtle Face Contour Warp (Slim Jaw & Eye Enlarge via smooth inverse mapping)
  if (options.slimJaw > 0 || options.eyeEnlarge > 0) {
    const srcSnap = ctx.getImageData(0, 0, w, h)
    const dstImg = ctx.createImageData(w, h)
    const s = srcSnap.data
    const out = dstImg.data
    out.set(s)

    const sampleBilinear = (sx: number, sy: number, outIdx: number) => {
      const cx = Math.max(0, Math.min(w - 1.001, sx))
      const cy = Math.max(0, Math.min(h - 1.001, sy))
      const x0 = Math.floor(cx), y0 = Math.floor(cy)
      const fx = cx - x0, fy = cy - y0
      const i00 = (y0 * w + x0) * 4
      const i10 = i00 + 4
      const i01 = i00 + w * 4
      const i11 = i01 + 4
      for (let ch = 0; ch < 3; ch++) {
        const top = s[i00 + ch] * (1 - fx) + s[i10 + ch] * fx
        const bot = s[i01 + ch] * (1 - fx) + s[i11 + ch] * fx
        out[outIdx + ch] = Math.round(top * (1 - fy) + bot * fy)
      }
      out[outIdx + 3] = 255
    }

    for (const face of faces) {
      const span = Math.hypot((face[234].x - face[454].x) * w, (face[234].y - face[454].y) * h)
      const nose = { x: face[1].x * w, y: face[1].y * h }

      if (options.slimJaw > 0) {
        const str = (options.slimJaw / 100) * span * 0.075
        const jawRad = span * 0.34
        const jawAnchors = [172, 136, 397, 365]
        for (const idx of jawAnchors) {
          const pt = face[idx]
          if (!pt) continue
          const ax = pt.x * w, ay = pt.y * h
          const dirX = nose.x - ax, dirY = nose.y - ay
          const len = Math.max(1, Math.hypot(dirX, dirY))
          const ux = dirX / len, uy = dirY / len
          const xMin = Math.max(0, Math.floor(ax - jawRad))
          const xMax = Math.min(w - 1, Math.ceil(ax + jawRad))
          const yMin = Math.max(0, Math.floor(ay - jawRad))
          const yMax = Math.min(h - 1, Math.ceil(ay + jawRad))
          for (let y = yMin; y <= yMax; y++) {
            for (let x = xMin; x <= xMax; x++) {
              const dist = Math.hypot(x - ax, y - ay)
              if (dist >= jawRad) continue
              const t = 1 - dist / jawRad
              const falloff = t * t * (3 - 2 * t)
              const disp = falloff * str
              // Inverse map: pull outer pixels inward along jaw vector
              sampleBilinear(x - ux * disp, y - uy * disp, (y * w + x) * 4)
            }
          }
        }
      }

      if (options.eyeEnlarge > 0) {
        const scaleAmt = (options.eyeEnlarge / 100) * 0.14
        const eyeRad = span * 0.16
        for (const eyePoly of [LEFT_EYE, RIGHT_EYE]) {
          const c = centerOf(face, eyePoly, w, h)
          const xMin = Math.max(0, Math.floor(c.x - eyeRad))
          const xMax = Math.min(w - 1, Math.ceil(c.x + eyeRad))
          const yMin = Math.max(0, Math.floor(c.y - eyeRad))
          const yMax = Math.min(h - 1, Math.ceil(c.y + eyeRad))
          for (let y = yMin; y <= yMax; y++) {
            for (let x = xMin; x <= xMax; x++) {
              const dx = x - c.x, dy = y - c.y
              const dist = Math.hypot(dx, dy)
              if (dist >= eyeRad || dist < 0.5) continue
              const norm = dist / eyeRad
              const factor = 1 - scaleAmt * (1 - norm * norm)
              sampleBilinear(c.x + dx * factor, c.y + dy * factor, (y * w + x) * 4)
            }
          }
        }
      }
    }
    ctx.putImageData(dstImg, 0, 0)
  }

  // 6. Soft Cheekbone Blush (radial studio glow anchored to cheekbones)
  if (options.cheekBlush > 0) {
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    const alpha = (options.cheekBlush / 100) * 0.45
    for (const face of faces) {
      const span = Math.hypot((face[234].x - face[454].x) * w, (face[234].y - face[454].y) * h)
      const rad = Math.max(14, span * 0.17)
      for (const cheekIdx of [LEFT_CHEEK_IDX, RIGHT_CHEEK_IDX]) {
        const pt = centerOf(face, cheekIdx, w, h)
        const grad = ctx.createRadialGradient(pt.x, pt.y, rad * 0.1, pt.x, pt.y, rad)
        grad.addColorStop(0, `rgba(235, 118, 134, ${alpha})`)
        grad.addColorStop(1, 'rgba(235, 118, 134, 0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }

  // Optional AI 468-point face landmark overlay for precision verification
  if (options.showMesh) {
    ctx.save()
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.85)'
    ctx.lineWidth = Math.max(1.2, w * 0.0018)
    for (const face of faces) {
      for (const poly of [FACE_OVAL, LEFT_EYE, RIGHT_EYE, OUTER_LIPS, INNER_MOUTH]) {
        tracePoly(ctx, face, poly, w, h)
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}
