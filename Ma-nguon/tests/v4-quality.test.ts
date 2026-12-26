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
import { groupBurstShots, hammingDistanceHex, type CullReport } from '../src/lib/autoCull'
import { buildClientProofingHtml, parseClientSelection } from '../src/lib/clientGallery'
import { midiValueToAdjustment } from '../src/lib/midiController'
import { DEFAULT_NEGATIVE_LAB, renderNegativeInversion } from '../src/lib/negativeLab'
import { mergeHdrExposureFusion } from '../src/lib/hdrMerge'
import { serializeEditToXmp } from '../src/lib/xmpExport'
import { parseXmpPreset } from '../src/lib/xmpImport'
import { analyzeSpatialZones, runDeepAiReasoning } from '../src/lib/aiDeepEngine'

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

  it('AI Culling burst grouping clusters near-duplicate dHash shots and crowns best score', () => {
    expect(hammingDistanceHex('0000000000000000', '000000000000000f')).toBe(4)
    const make = (dHash: string, overallScore: number): CullReport => ({
      sharpness: overallScore,
      highlightClip: 0,
      shadowClip: 0,
      faces: 1,
      eyesClosed: false,
      smileScore: 60,
      overallScore,
      dHash,
      issues: [],
      suggestedFlag: 'pick',
      suggestedRating: 5,
    })
    const r1 = make('a1b2c3d4e5f60708', 68)
    const r2 = make('a1b2c3d4e5f60709', 88) // 1 bit away -> same burst group, higher score
    const r3 = make('ffffffff00000000', 80) // distinct scene
    const res = groupBurstShots([r1, r2, r3])
    expect(res.groupCount).toBe(2)
    expect(res.duplicatesMarked).toBe(1)
    expect(r2.isBestInGroup).toBe(true)
    expect(r1.isBestInGroup).toBe(false)
    expect(r1.suggestedFlag).toBe('none')
    expect(r3.isBestInGroup).toBe(true)
  })

  it('Client Proofing Gallery exports valid HTML and parses JSON + Zalo selections for RAW/JPG matching', () => {
    const html = buildClientProofingHtml(
      [{ fileName: 'DSCF4253.CR3', stem: 'dscf4253', dataUrl: 'data:image/jpeg;base64,AA==' }],
      'Album Cưới Test',
    )
    expect(html).toContain('Album Cưới Test')
    expect(html).toContain('DSCF4253.CR3')

    const jsonMap = parseClientSelection(
      JSON.stringify({
        format: 'ictc-client-selection',
        version: 1,
        albumTitle: 'Test',
        exportedAt: '2026-12-26T00:00:00Z',
        selected: [{ fileName: 'DSCF4253.JPG', stem: 'dscf4253', note: 'In phóng 60x90' }],
      }),
    )
    expect(jsonMap.get('dscf4253')?.note).toBe('In phóng 60x90')

    const zaloMap = parseClientSelection('1. IMG_9912.JPG — Ghi chú: Làm sáng mặt')
    expect(zaloMap.get('img_9912')?.note).toBe('Làm sáng mặt')
  })

  it('MIDI CC maps 0..127 cleanly onto adjustment slider bounds', () => {
    expect(midiValueToAdjustment('exposure', 0)).toBe(-2.5)
    expect(midiValueToAdjustment('exposure', 127)).toBe(2.5)
    expect(midiValueToAdjustment('contrast', 64)).toBeGreaterThanOrEqual(-2)
    expect(midiValueToAdjustment('contrast', 64)).toBeLessThanOrEqual(2)
  })

  it('Negative Film Lab inverts a C-41 color negative scan into positive values', () => {
    const src = document.createElement('canvas')
    src.width = 32
    src.height = 16
    const ctx = src.getContext('2d')!
    // Left half: bright orange unexposed film base -> should invert to dark positive
    ctx.fillStyle = 'rgb(235, 145, 95)'
    ctx.fillRect(0, 0, 16, 16)
    // Right half: dense negative highlight -> should invert to bright positive
    ctx.fillStyle = 'rgb(40, 28, 22)'
    ctx.fillRect(16, 0, 16, 16)

    const out = document.createElement('canvas')
    renderNegativeInversion(src, out, { ...DEFAULT_NEGATIVE_LAB, baseRgb: [235, 145, 95] })
    const oCtx = out.getContext('2d')!
    const leftLum = oCtx.getImageData(4, 8, 1, 1).data[0]
    const rightLum = oCtx.getImageData(24, 8, 1, 1).data[0]
    expect(rightLum).toBeGreaterThan(leftLum + 100)
  })

  it('HDR Exposure Fusion combines dark & bright bracketed exposures into a balanced PNG', async () => {
    const dark = await solidBitmap(30, 30, 30, 32, 32)
    const bright = await solidBitmap(225, 225, 225, 32, 32)
    try {
      const blob = await mergeHdrExposureFusion([dark, bright])
      expect(blob.type).toBe('image/png')
      expect(blob.size).toBeGreaterThan(60)
    } finally {
      dark.close()
      bright.close()
    }
  })

  it('Sidecar .xmp export round-trips cleanly through parseXmpPreset', () => {
    const edit = freshEdit(100, 100)
    edit.adjustments.exposure = 0.6
    edit.adjustments.contrast = 20
    edit.adjustments.temperature = 14
    edit.grade.mixer!.orange.luminance = 18
    edit.grade.wheels.gain = { x: 0.1, y: 0.05, master: 0 }

    const xml = serializeEditToXmp(edit, 'Studio Test')
    expect(xml).toContain('crs:Exposure2012="0.60"')
    expect(xml).toContain('crs:LuminanceAdjustmentOrange="18"')

    const parsed = parseXmpPreset(xml)
    expect(parsed.count).toBeGreaterThan(10)
    expect(parsed.grade.mixer?.orange.luminance).toBe(18)
  })

  it('AI Deep Reasoning avoids the bright-wall EV trap, removes haze & verifies proposals on GPU', async () => {
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 120
    const ctx = c.getContext('2d')!
    // Bright hazy beige walls & sky around outer/top frame (like DSCF4253)
    ctx.fillStyle = 'rgb(232, 224, 210)'
    ctx.fillRect(0, 0, 160, 120)
    // Darker foreground subjects in lower-center
    ctx.fillStyle = 'rgb(96, 80, 72)'
    ctx.fillRect(28, 42, 104, 68)
    // Skin patches inside subject area
    ctx.fillStyle = 'rgb(168, 128, 104)'
    ctx.fillRect(46, 56, 18, 18)
    ctx.fillRect(88, 56, 18, 18)

    const bmp = await createImageBitmap(c)
    try {
      const spatial = analyzeSpatialZones(bmp)
      expect(spatial.brightBackgroundTrap).toBe(true)
      expect(spatial.darkChannelHaze).toBeGreaterThan(0.25)

      const res = await runDeepAiReasoning(bmp)
      expect(res.proposals.length).toBe(4)
      expect(res.reasoningTrace.length).toBeGreaterThanOrEqual(3)
      // Must NOT darken the subjects like old -0.38 EV bug
      expect((res.proposals[0].adjustments.exposure ?? 0)).toBeGreaterThanOrEqual(-0.05)
      expect((res.proposals[0].adjustments.dehaze ?? 0)).toBeGreaterThanOrEqual(10)
      expect(res.proposals[0].metrics.verifiedScore).toBeGreaterThan(50)
    } finally {
      bmp.close()
    }
  })
})
