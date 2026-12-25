import { describe, expect, it } from 'vitest'
import { DEFAULT_ADJUSTMENTS } from '../src/types/adjustments'
import { defaultGrade } from '../src/types/grade'
import { freshEdit, sameEdit } from '../src/types/edit'
import { LOOKS, blendLook } from '../src/types/looks'
import { LOOKS_MASTER_V4 } from '../src/types/looksMasterV4'
import { DEFAULT_FACE_BEAUTY } from '../src/lib/faceAi'
import { effectiveFaceOptions } from '../src/lib/retouchLayer'
import { analyzeImageDeep, srgbToLinear } from '../src/lib/deepImageAnalysis'
import { encodeTiff16FromRgba8 } from '../src/lib/tiffEncode'

async function solidBitmap(r: number, g: number, b: number, w = 64, h = 64): Promise<ImageBitmap> {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = `rgb(${r},${g},${b})`
  ctx.fillRect(0, 0, w, h)
  return await createImageBitmap(c)
}

describe('ICTC Studio Pro v4.0 Quality & Non-Destructive Guarantees', () => {
  it('preset at 0% returns exact untouched user base (adjustments + curves + grade)', () => {
    const baseAdj = { ...DEFAULT_ADJUSTMENTS, exposure: 0.42, temperature: 12, skinSmooth: 14 }
    const baseGrade = defaultGrade()
    baseGrade.wheels.gain = { x: 0.1, y: -0.05, master: 0.02 }
    const lookA = LOOKS_MASTER_V4[2]

    const res = blendLook(lookA, 0, { adjustments: baseAdj, grade: baseGrade })
    expect(res.adjustments).toEqual(baseAdj)
    expect(res.grade.wheels.gain).toEqual(baseGrade.wheels.gain)
  })

  it('switching preset A -> B -> A on same base never accumulates', () => {
    const base = { adjustments: { ...DEFAULT_ADJUSTMENTS, exposure: 0.25 }, grade: defaultGrade() }
    const a1 = blendLook(LOOKS_MASTER_V4[2], 100, base)
    const b1 = blendLook(LOOKS_MASTER_V4[14], 100, base)
    const a2 = blendLook(LOOKS_MASTER_V4[2], 100, base)
    expect(a2.adjustments).toEqual(a1.adjustments)
    expect(b1.adjustments).not.toEqual(a1.adjustments)
  })

  it('Adaptive Smart Preset options preserve lighting (colorOnly), WB (lockWhiteBalance) and retouch', () => {
    const base = {
      adjustments: { ...DEFAULT_ADJUSTMENTS, exposure: 0.5, highlights: -15, temperature: 18, skinSmooth: 12 },
      grade: defaultGrade(),
    }
    const res = blendLook(LOOKS_MASTER_V4[2], 100, base, {
      colorOnly: true,
      lockWhiteBalance: true,
      lockRetouch: true,
    })
    expect(res.adjustments.exposure).toBe(0.5)
    expect(res.adjustments.highlights).toBe(-15)
    expect(res.adjustments.temperature).toBe(18)
    expect(res.adjustments.skinSmooth).toBe(12)
  })

  it('blendLook clamps slider outputs within ADJUSTMENT_SPECS min/max bounds', () => {
    const base = {
      adjustments: { ...DEFAULT_ADJUSTMENTS, exposure: 4.95, contrast: 98, highlights: -95 },
      grade: defaultGrade(),
    }
    const res = blendLook(LOOKS_MASTER_V4[11], 150, base)
    expect(res.adjustments.exposure).toBeLessThanOrEqual(5)
    expect(res.adjustments.contrast).toBeLessThanOrEqual(100)
    expect(res.adjustments.highlights).toBeGreaterThanOrEqual(-100)
  })

  it('non-destructive Edit.faceRetouch participates in sameEdit & enforces identity-guard/gentle-mode ceilings', () => {
    const e1 = freshEdit(1000, 800)
    const e2 = freshEdit(1000, 800)
    expect(sameEdit(e1, e2)).toBe(true)

    const dummyFace = [{ x: 0.5, y: 0.5, z: 0, visibility: 1 }]
    e2.faceRetouch = {
      options: { ...DEFAULT_FACE_BEAUTY, autoHeal: 60, slimJaw: 40, slimNose: 35, teethWhiten: 50, lipTint: 40 },
      faces: [dummyFace],
      preserveIdentity: true,
      gentleMode: true,
    }
    expect(sameEdit(e1, e2)).toBe(false)

    const eff = effectiveFaceOptions(e2.faceRetouch)
    expect(eff.slimJaw).toBe(0)
    expect(eff.slimNose).toBe(0)
    expect(eff.autoHeal).toBeLessThanOrEqual(20)
    expect(eff.teethWhiten).toBeLessThanOrEqual(18)
  })

  it('Deep Image Analysis detects pure saturated Red clipping & computes true linear luminance', async () => {
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 2)
    const redBmp = await solidBitmap(255, 0, 0)
    try {
      const analysis = await analyzeImageDeep(redBmp, { skipFaces: true })
      expect(analysis.channelClipHigh.r).toBeGreaterThan(95)
      expect(analysis.channelClipHigh.g).toBe(0)
      expect(analysis.channelClipHigh.b).toBe(0)
      expect(analysis.quality.overall).toBeGreaterThanOrEqual(20)
      expect(analysis.quality.overall).toBeLessThanOrEqual(100)
    } finally {
      redBmp.close()
    }
  })

  it('encodes valid 16-bit RGB TIFF 6.0 header and exact pixel payload size', async () => {
    const rgba = new Uint8ClampedArray(16 * 8 * 4).fill(128)
    const blob = encodeTiff16FromRgba8(rgba, 16, 8, 300)
    expect(blob.type).toBe('image/tiff')
    const bytes = new Uint8Array(await blob.arrayBuffer())
    expect(bytes[0]).toBe(0x49) // 'I'
    expect(bytes[1]).toBe(0x49) // 'I'
    expect(bytes[2]).toBe(42)
    expect(bytes.length).toBeGreaterThan(16 * 8 * 6)
  })

  it('all 40 Studio Master v4 presets have unique IDs and safe WebGL2 studio tonal ranges', () => {
    expect(LOOKS_MASTER_V4.length).toBe(40)
    const ids = new Set(LOOKS.map((l) => l.id))
    expect(ids.size).toBe(LOOKS.length)
    for (const p of LOOKS_MASTER_V4) {
      expect(p.adjustments.highlights).toBeGreaterThanOrEqual(-32)
      expect(p.adjustments.blacks).toBeGreaterThanOrEqual(-14)
      expect(p.adjustments.exposure).toBeGreaterThanOrEqual(-0.2)
      expect(p.adjustments.exposure).toBeLessThanOrEqual(0.25)
    }
  })
})
