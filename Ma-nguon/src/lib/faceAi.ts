import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision'

export interface FaceBeautyOptions {
  faceRelight: number // 0..100 (Illuminate face oval naturally)
  autoHeal: number // 0..100 (Retouch4me-style auto AI skin blemish heal)
  wrinkleSoften: number // 0..100 (Soften nasolabial folds, forehead & crow's feet)
  darkCircles: number // 0..100 (Lift & neutralize under-eye shadows)
  eyeBrighten: number // 0..100 (Brighten eyes & crisp iris contrast)
  eyeCleanCatchlight: number // 0..100 (De-redden sclera veins & studio catchlight)
  glassesGlare: number // 0..100 (Evoto-style eyeglass specular glare remover)
  teethWhiten: number // 0..100 (De-yellow & brighten teeth)
  lipTint: number // 0..100 (Natural rosy lip enhancement)
  lipColor: 'rose' | 'coral' | 'berry'
  lipGloss: number // 0..100 (3D specular lip gloss)
  eyebrowFill: number // 0..100 (Darken & define eyebrows)
  eyeshadow: number // 0..100 (Soft studio eyeshadow & lash line)
  cheekBlush: number // 0..100 (Soft studio cheekbone blush)
  hairGloss: number // 0..100 (Silky hair sheen & contrast)
  hairVolume: number // 0..100 (Evoto/Meitu crown hair volume & part-line fill)
  hairTint: 'none' | 'espresso' | 'chestnut' | 'ash_brown' | 'burgundy'
  slimJaw: number // 0..100 (Subtle natural jawline contour)
  slimNose: number // 0..100 (Subtle nasal wing narrowing)
  eyeEnlarge: number // 0..100 (Subtle natural eye enlargement)
  smileLift: number // 0..100 (Subtle mouth corner smile lift)
  showMesh: boolean
}

export const DEFAULT_FACE_BEAUTY: FaceBeautyOptions = {
  faceRelight: 0,
  autoHeal: 0,
  wrinkleSoften: 0,
  darkCircles: 0,
  eyeBrighten: 0,
  eyeCleanCatchlight: 0,
  glassesGlare: 0,
  teethWhiten: 0,
  lipTint: 0,
  lipColor: 'rose',
  lipGloss: 0,
  eyebrowFill: 0,
  eyeshadow: 0,
  cheekBlush: 0,
  hairGloss: 0,
  hairVolume: 0,
  hairTint: 'none',
  slimJaw: 0,
  slimNose: 0,
  eyeEnlarge: 0,
  smileLift: 0,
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
const LEFT_EYEBROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46]
const RIGHT_EYEBROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]
const LEFT_UPPER_LID = [33, 246, 161, 160, 159, 158, 157, 173, 133, 55, 65, 52, 53, 46]
const RIGHT_UPPER_LID = [263, 466, 388, 387, 386, 385, 384, 398, 362, 285, 295, 282, 283, 276]
const LEFT_NASOLABIAL = [98, 203, 206, 216, 212, 202, 192, 207, 205, 36]
const RIGHT_NASOLABIAL = [327, 423, 426, 436, 432, 422, 416, 427, 425, 266]
const FOREHEAD_BAND = [10, 338, 297, 332, 284, 300, 293, 334, 296, 336, 9, 107, 66, 105, 63, 70, 54, 103, 67, 109]
const LEFT_CROWS_FEET = [33, 130, 226, 113, 225, 46, 70, 156, 143, 111]
const RIGHT_CROWS_FEET = [263, 359, 446, 342, 445, 276, 300, 383, 372, 340]

const HAIR_TINT_RGB: Record<Exclude<FaceBeautyOptions['hairTint'], 'none'>, [number, number, number]> = {
  espresso: [52, 34, 26],
  chestnut: [112, 62, 38],
  ash_brown: [98, 92, 82],
  burgundy: [118, 34, 52],
}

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

  // 1b. Auto AI Skin Blemish Heal & Wrinkle/Smile-Line Softener (Retouch4me / Evoto style)
  if (options.autoHeal > 0 || options.wrinkleSoften > 0) {
    const blurCanvas = document.createElement('canvas')
    blurCanvas.width = w
    blurCanvas.height = h
    const bCtx = blurCanvas.getContext('2d')!
    bCtx.filter = `blur(${Math.max(4, Math.round(faceSpan * 0.045))}px)`
    bCtx.drawImage(source, 0, 0)
    const bData = bCtx.getImageData(0, 0, w, h).data

    if (options.autoHeal > 0) {
      const skinOnlyMask = buildPolygonMask(
        w,
        h,
        faces,
        [FACE_OVAL],
        Math.max(5, faceSpan * 0.05),
        [LEFT_EYE, RIGHT_EYE, LEFT_EYEBROW, RIGHT_EYEBROW, OUTER_LIPS],
      )
      const amt = (options.autoHeal / 100) * 0.88
      for (let p = 0; p < skinOnlyMask.length; p++) {
        const m = skinOnlyMask[p] / 255
        if (m < 0.02) continue
        const i = p * 4
        const r = d[i], g = d[i + 1], b = d[i + 2]
        const br = bData[i], bg = bData[i + 1], bb = bData[i + 2]
        const pLum = 0.299 * r + 0.587 * g + 0.114 * b
        const bLum = 0.299 * br + 0.587 * bg + 0.114 * bb
        const darkDiff = bLum - pLum
        const redSpike = (r - g) - (br - bg)
        // Target localized acne/blemish dark or reddish peaks while keeping pores intact
        if ((darkDiff > 8 && darkDiff < 72) || (redSpike > 8 && redSpike < 55)) {
          const conf = Math.min(1, Math.max((darkDiff - 8) / 22, (redSpike - 8) / 20))
          const wgt = m * amt * conf
          d[i] = Math.round(r * (1 - wgt) + br * wgt)
          d[i + 1] = Math.round(g * (1 - wgt) + bg * wgt)
          d[i + 2] = Math.round(b * (1 - wgt) + bb * wgt)
        }
      }
    }

    if (options.wrinkleSoften > 0) {
      const wrinkleMask = buildPolygonMask(
        w,
        h,
        faces,
        [LEFT_NASOLABIAL, RIGHT_NASOLABIAL, FOREHEAD_BAND, LEFT_CROWS_FEET, RIGHT_CROWS_FEET],
        Math.max(4, faceSpan * 0.045),
        [LEFT_EYE, RIGHT_EYE, LEFT_EYEBROW, RIGHT_EYEBROW, OUTER_LIPS],
      )
      const amt = (options.wrinkleSoften / 100) * 0.72
      for (let p = 0; p < wrinkleMask.length; p++) {
        const m = wrinkleMask[p] / 255
        if (m < 0.02) continue
        const i = p * 4
        const r = d[i], g = d[i + 1], b = d[i + 2]
        const br = bData[i], bg = bData[i + 1], bb = bData[i + 2]
        const pLum = 0.299 * r + 0.587 * g + 0.114 * b
        const bLum = 0.299 * br + 0.587 * bg + 0.114 * bb
        // Lift ONLY darker micro-crease shadow troughs so skin never turns plastic
        if (bLum - pLum > 2.5) {
          const trough = Math.min(1, (bLum - pLum) / 18)
          const wgt = m * amt * trough
          d[i] = Math.round(r * (1 - wgt) + br * wgt)
          d[i + 1] = Math.round(g * (1 - wgt) + bg * wgt)
          d[i + 2] = Math.round(b * (1 - wgt) + bb * wgt)
        }
      }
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

  // 3a. Eye Sclera De-Reddening (Retouch4me Eyes vein cleaner)
  if (options.eyeCleanCatchlight > 0) {
    const eyeMask = buildPolygonMask(w, h, faces, [LEFT_EYE, RIGHT_EYE], Math.max(1, faceSpan * 0.012))
    const amt = (options.eyeCleanCatchlight / 100) * 0.72
    for (let p = 0; p < eyeMask.length; p++) {
      const m = eyeMask[p] / 255
      if (m < 0.02) continue
      const i = p * 4
      const r = d[i], g = d[i + 1], b = d[i + 2]
      const luma = 0.299 * r + 0.587 * g + 0.114 * b
      // Target bright sclera pixels with reddish/yellowish veins
      if (luma > 105 && r - b > 10) {
        const wgt = m * amt * Math.min(1, (luma - 105) / 60)
        const cleanW = Math.min(255, luma * 1.12 + 12)
        d[i] = Math.round(r * (1 - wgt) + cleanW * wgt)
        d[i + 1] = Math.round(g * (1 - wgt) + cleanW * wgt)
        d[i + 2] = Math.round(b * (1 - wgt) + Math.min(255, cleanW + 4) * wgt)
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

  // 5a. Makeup Pro: Eyebrow Fill & Definition
  if (options.eyebrowFill > 0) {
    const mask = buildPolygonMask(w, h, faces, [LEFT_EYEBROW, RIGHT_EYEBROW], Math.max(2, faceSpan * 0.018))
    const amt = (options.eyebrowFill / 100) * 0.42
    for (let p = 0; p < mask.length; p++) {
      const m = mask[p] / 255
      if (m < 0.02) continue
      const i = p * 4
      const wgt = m * amt
      // Deepen natural dark brow hairs softly without painting harsh blocks
      d[i] = Math.max(0, Math.round(d[i] * (1 - wgt * 0.72) + 28 * wgt * 0.28))
      d[i + 1] = Math.max(0, Math.round(d[i + 1] * (1 - wgt * 0.75) + 22 * wgt * 0.25))
      d[i + 2] = Math.max(0, Math.round(d[i + 2] * (1 - wgt * 0.78) + 20 * wgt * 0.22))
    }
  }

  // 5a2. Makeup Pro: Soft Studio Eyeshadow (upper eyelid excluding eye opening)
  if (options.eyeshadow > 0) {
    const mask = buildPolygonMask(
      w,
      h,
      faces,
      [LEFT_UPPER_LID, RIGHT_UPPER_LID],
      Math.max(4, faceSpan * 0.036),
      [LEFT_EYE, RIGHT_EYE, LEFT_EYEBROW, RIGHT_EYEBROW],
    )
    const amt = (options.eyeshadow / 100) * 0.36
    for (let p = 0; p < mask.length; p++) {
      const m = mask[p] / 255
      if (m < 0.02) continue
      const i = p * 4
      const wgt = m * amt
      // Soft rose-taupe eyeshadow
      d[i] = Math.round(d[i] * (1 - wgt) + 156 * wgt)
      d[i + 1] = Math.round(d[i + 1] * (1 - wgt) + 104 * wgt)
      d[i + 2] = Math.round(d[i + 2] * (1 - wgt) + 102 * wgt)
    }
  }

  // 5a3. Hair Gloss & Subtle Hair Tint (targets dark hair crown/sides around face oval)
  if (options.hairGloss > 0 || options.hairTint !== 'none') {
    const glossAmt = options.hairGloss / 100
    const tintRgb = options.hairTint !== 'none' ? HAIR_TINT_RGB[options.hairTint] : null
    for (const face of faces) {
      const cx = face[1].x * w
      const topY = face[10].y * h
      const span = Math.hypot((face[234].x - face[454].x) * w, (face[234].y - face[454].y) * h)
      const hairCx = cx
      const hairCy = topY - span * 0.06
      const rx = span * 0.92
      const ry = span * 0.85
      const xMin = Math.max(0, Math.floor(hairCx - rx))
      const xMax = Math.min(w - 1, Math.ceil(hairCx + rx))
      const yMin = Math.max(0, Math.floor(hairCy - ry))
      const yMax = Math.min(h - 1, Math.ceil(hairCy + ry * 1.15))

      for (let y = yMin; y <= yMax; y++) {
        for (let x = xMin; x <= xMax; x++) {
          const dx = (x - hairCx) / rx
          const dy = (y - hairCy) / ry
          const dist2 = dx * dx + dy * dy
          if (dist2 >= 1) continue
          const i = (y * w + x) * 4
          const r = d[i], g = d[i + 1], b = d[i + 2]
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          // Select hair-like darker pixels (exclude bright skin & bright studio walls)
          if (luma > 135) continue
          const hairConf = Math.min(1, (135 - luma) / 70) * (1 - dist2)
          if (glossAmt > 0) {
            // Enhance silky mid-dark sheen band on hair crown
            const sheen = Math.exp(-Math.pow((luma - 68) / 28, 2)) * glossAmt * hairConf * 38
            d[i] = Math.min(255, Math.round(r + sheen))
            d[i + 1] = Math.min(255, Math.round(g + sheen))
            d[i + 2] = Math.min(255, Math.round(b + sheen * 1.05))
          }
          if (tintRgb) {
            const tw = hairConf * 0.42
            d[i] = Math.round(d[i] * (1 - tw) + tintRgb[0] * tw)
            d[i + 1] = Math.round(d[i + 1] * (1 - tw) + tintRgb[1] * tw)
            d[i + 2] = Math.round(d[i + 2] * (1 - tw) + tintRgb[2] * tw)
          }
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0)

  // 5b. Subtle Face Contour & Hair Volume Warp (Slim Jaw, Slim Nose, Eye Enlarge, Smile Lift, Hair Volume)
  if (
    options.slimJaw > 0 ||
    options.slimNose > 0 ||
    options.eyeEnlarge > 0 ||
    options.smileLift > 0 ||
    options.hairVolume > 0
  ) {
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

      if (options.slimNose > 0) {
        const str = (options.slimNose / 100) * span * 0.055
        const rad = span * 0.14
        for (const idx of [129, 358]) {
          const pt = face[idx]
          if (!pt) continue
          const ax = pt.x * w, ay = pt.y * h
          const dirX = nose.x - ax
          const sign = dirX >= 0 ? 1 : -1
          const xMin = Math.max(0, Math.floor(ax - rad))
          const xMax = Math.min(w - 1, Math.ceil(ax + rad))
          const yMin = Math.max(0, Math.floor(ay - rad))
          const yMax = Math.min(h - 1, Math.ceil(ay + rad))
          for (let y = yMin; y <= yMax; y++) {
            for (let x = xMin; x <= xMax; x++) {
              const dist = Math.hypot(x - ax, y - ay)
              if (dist >= rad) continue
              const t = 1 - dist / rad
              const disp = t * t * (3 - 2 * t) * str
              sampleBilinear(x - sign * disp, y, (y * w + x) * 4)
            }
          }
        }
      }

      if (options.smileLift > 0) {
        const str = (options.smileLift / 100) * span * 0.045
        const rad = span * 0.13
        for (const idx of [61, 291]) {
          const pt = face[idx]
          if (!pt) continue
          const ax = pt.x * w, ay = pt.y * h
          const xMin = Math.max(0, Math.floor(ax - rad))
          const xMax = Math.min(w - 1, Math.ceil(ax + rad))
          const yMin = Math.max(0, Math.floor(ay - rad))
          const yMax = Math.min(h - 1, Math.ceil(ay + rad))
          for (let y = yMin; y <= yMax; y++) {
            for (let x = xMin; x <= xMax; x++) {
              const dist = Math.hypot(x - ax, y - ay)
              if (dist >= rad) continue
              const t = 1 - dist / rad
              const disp = t * t * (3 - 2 * t) * str
              // Lift mouth corners gently upward
              sampleBilinear(x, y + disp, (y * w + x) * 4)
            }
          }
        }
      }

      if (options.hairVolume > 0) {
        const crown = face[10]
        if (crown) {
          const ax = crown.x * w
          const ay = crown.y * h - span * 0.24
          const rad = span * 0.65
          const lift = (options.hairVolume / 100) * span * 0.11
          const xMin = Math.max(0, Math.floor(ax - rad))
          const xMax = Math.min(w - 1, Math.ceil(ax + rad))
          const yMin = Math.max(0, Math.floor(ay - rad))
          const yMax = Math.min(h - 1, Math.ceil(ay + rad * 0.55))
          for (let y = yMin; y <= yMax; y++) {
            for (let x = xMin; x <= xMax; x++) {
              const dist = Math.hypot(x - ax, y - ay)
              if (dist >= rad) continue
              const t = 1 - dist / rad
              const disp = t * t * (3 - 2 * t) * lift
              // Inverse map: pull hair crown gently upward
              sampleBilinear(x, y + disp, (y * w + x) * 4)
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

  // 6b. 3D Lip Gloss Specular Highlight (soft luminous gleam on lower lip)
  if (options.lipGloss > 0) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    const gAlpha = (options.lipGloss / 100) * 0.52
    for (const face of faces) {
      const span = Math.hypot((face[234].x - face[454].x) * w, (face[234].y - face[454].y) * h)
      const pt = face[17] // center of lower lip
      if (!pt) continue
      const gx = pt.x * w
      const gy = pt.y * h - span * 0.02
      const rx = Math.max(6, span * 0.095)
      const ry = Math.max(3, span * 0.032)
      const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, rx)
      grad.addColorStop(0, `rgba(255, 240, 244, ${gAlpha})`)
      grad.addColorStop(1, 'rgba(255, 240, 244, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.ellipse(gx, gy, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // 6c. Crisp Studio Eye Catchlight Glint (Retouch4me Eyes style)
  if (options.eyeCleanCatchlight > 0) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    const cAlpha = (options.eyeCleanCatchlight / 100) * 0.82
    for (const face of faces) {
      const span = Math.hypot((face[234].x - face[454].x) * w, (face[234].y - face[454].y) * h)
      const dotR = Math.max(1.5, span * 0.016)
      for (const eyePoly of [LEFT_EYE, RIGHT_EYE]) {
        const c = centerOf(face, eyePoly, w, h)
        const gx = c.x + dotR * 1.4
        const gy = c.y - dotR * 1.1
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, dotR * 1.8)
        grad.addColorStop(0, `rgba(255, 255, 255, ${cAlpha})`)
        grad.addColorStop(0.5, `rgba(240, 248, 255, ${cAlpha * 0.5})`)
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(gx, gy, dotR * 1.8, 0, Math.PI * 2)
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
