import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { DEFAULT_FACE_BEAUTY, renderFaceBeauty, type FaceBeautyOptions } from './faceAi'

/**
 * Non-destructive AI Face Retouch layer stored inside `Edit`.
 *
 * Because parameters + normalized landmark coordinates (0..1 relative to the
 * original image) travel inside `Edit` rather than baking a destructive PNG
 * via `openFile()`, Undo/Redo, crop, tone curves, color space and EXIF remain
 * 100% intact across preview, apply and final export.
 */
export interface FaceRetouchLayer {
  options: FaceBeautyOptions
  /** Normalized 468-point landmarks per face (0..1 in source image space). */
  faces: NormalizedLandmark[][]
  /** Optional indices of faces locked by the user (excluded from retouch). */
  lockedFaceIndices?: number[]
  /** Identity-guard mode: disables structural warps & keeps skin/teeth natural. */
  preserveIdentity?: boolean
  /** Gentle mode for children & seniors (reduces skin smoothing & blemish heal). */
  gentleMode?: boolean
}

const NUMERIC_KEYS: (keyof FaceBeautyOptions)[] = [
  'faceRelight',
  'autoHeal',
  'wrinkleSoften',
  'darkCircles',
  'eyeBrighten',
  'eyeCleanCatchlight',
  'glassesGlare',
  'teethWhiten',
  'lipTint',
  'lipGloss',
  'eyebrowFill',
  'eyeshadow',
  'cheekBlush',
  'hairGloss',
  'hairVolume',
  'slimJaw',
  'slimNose',
  'eyeEnlarge',
  'smileLift',
]

export function isActiveFaceRetouch(layer: FaceRetouchLayer | null | undefined): boolean {
  if (!layer || !layer.faces || layer.faces.length === 0) return false
  const opts = layer.options
  if (!opts) return false
  if (opts.hairTint && opts.hairTint !== 'none') return true
  return NUMERIC_KEYS.some((k) => Number(opts[k] ?? 0) > 0)
}

export function cloneFaceRetouch(layer: FaceRetouchLayer | null | undefined): FaceRetouchLayer | null {
  if (!layer) return null
  return {
    options: { ...DEFAULT_FACE_BEAUTY, ...layer.options, showMesh: false },
    faces: layer.faces.map((face) => face.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility }))),
    lockedFaceIndices: layer.lockedFaceIndices ? [...layer.lockedFaceIndices] : undefined,
    preserveIdentity: Boolean(layer.preserveIdentity),
    gentleMode: Boolean(layer.gentleMode),
  }
}

export function sameFaceRetouch(
  a: FaceRetouchLayer | null | undefined,
  b: FaceRetouchLayer | null | undefined,
): boolean {
  const aActive = isActiveFaceRetouch(a)
  const bActive = isActiveFaceRetouch(b)
  if (!aActive && !bActive) return true
  if (aActive !== bActive || !a || !b) return false
  if (a.faces.length !== b.faces.length) return false
  if (Boolean(a.preserveIdentity) !== Boolean(b.preserveIdentity)) return false
  if (Boolean(a.gentleMode) !== Boolean(b.gentleMode)) return false
  const lockA = (a.lockedFaceIndices ?? []).join(',')
  const lockB = (b.lockedFaceIndices ?? []).join(',')
  if (lockA !== lockB) return false
  for (const k of NUMERIC_KEYS) {
    if (a.options[k] !== b.options[k]) return false
  }
  if (a.options.lipColor !== b.options.lipColor) return false
  if (a.options.hairTint !== b.options.hairTint) return false
  return true
}

/**
 * Applies identity-guard & gentle-mode safety ceilings without mutating the
 * user's stored sliders, so toggling safety modes is instantaneous & reversible.
 */
export function effectiveFaceOptions(layer: FaceRetouchLayer): FaceBeautyOptions {
  const o: FaceBeautyOptions = { ...DEFAULT_FACE_BEAUTY, ...layer.options, showMesh: false }
  if (layer.preserveIdentity) {
    o.slimJaw = 0
    o.slimNose = 0
    o.eyeEnlarge = 0
    o.smileLift = 0
    o.autoHeal = Math.min(o.autoHeal, 30)
    o.wrinkleSoften = Math.min(o.wrinkleSoften, 24)
    o.teethWhiten = Math.min(o.teethWhiten, 18)
  }
  if (layer.gentleMode) {
    o.autoHeal = Math.round(o.autoHeal * 0.45)
    o.wrinkleSoften = Math.round(o.wrinkleSoften * 0.35)
    o.darkCircles = Math.round(o.darkCircles * 0.55)
    o.lipTint = Math.round(o.lipTint * 0.4)
    o.cheekBlush = Math.round(o.cheekBlush * 0.4)
    o.eyeshadow = 0
    o.eyebrowFill = 0
    o.slimJaw = 0
    o.slimNose = 0
    o.eyeEnlarge = 0
    o.smileLift = 0
  }
  return o
}

/**
 * Produces a retouched ImageBitmap from the untouched original when a
 * non-destructive `FaceRetouchLayer` is active. Caller owns & must `.close()`
 * the returned bitmap when `isOwned === true`.
 */
export async function resolveRetouchedBitmap(
  original: ImageBitmap,
  layer: FaceRetouchLayer | null | undefined,
): Promise<{ bitmap: ImageBitmap; isOwned: boolean }> {
  if (!isActiveFaceRetouch(layer) || !layer) {
    return { bitmap: original, isOwned: false }
  }
  const locked = new Set(layer.lockedFaceIndices ?? [])
  const activeFaces = layer.faces.filter((_, idx) => !locked.has(idx))
  if (activeFaces.length === 0) {
    return { bitmap: original, isOwned: false }
  }

  const w = original.width
  const h = original.height
  const src = document.createElement('canvas')
  src.width = w
  src.height = h
  src.getContext('2d')!.drawImage(original, 0, 0)

  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  renderFaceBeauty(src, out, activeFaces, effectiveFaceOptions(layer))

  const bitmap = await createImageBitmap(out)
  // Release intermediate 2D backing stores immediately
  src.width = 0
  src.height = 0
  out.width = 0
  out.height = 0
  return { bitmap, isOwned: true }
}
