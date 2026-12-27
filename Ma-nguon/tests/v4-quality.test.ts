import { describe, expect, it } from 'vitest'
import { DEFAULT_ADJUSTMENTS } from '../src/types/adjustments'
import { defaultGrade } from '../src/types/grade'
import { freshEdit, sameEdit } from '../src/types/edit'
import { LOOKS, blendLook, type Look } from '../src/types/looks'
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
import {
  analyzeSpatialZones,
  computeAdaptiveArtisticEnhancement,
  measureSpatialFromRgba,
  recommendTopLooksGpu,
  runDeepAiReasoning,
} from '../src/lib/aiDeepEngine'
import { parsePromptIntent, runPromptAiEnhance } from '../src/lib/promptAiEngine'
import { PROMPT_LIBRARY } from '../src/types/promptLibrary'
import {
  STUDIO_BACKDROPS,
  compositeStudioBackground,
  computeSubjectAlphaMatte,
  eraseMaskedObject,
  removeGlassReflection,
  restoreOldPhoto,
} from '../src/lib/aiRestoreTools'
import {
  detectBystandersFromFaces,
  detectGroundLitter,
  detectPowerLines,
} from '../src/lib/aiDistractionDetector'

async function solidBitmap(r: number, g: number, b: number, w = 64, h = 64): Promise<ImageBitmap> {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = `rgb(${r},${g},${b})`
  ctx.fillRect(0, 0, w, h)
  return await createImageBitmap(c)
}

const TEST_LOOKS: Look[] = [
  { id: 't_airy', name: 'Test Airy', family: 'Test', description: '', color: '#eee', adjustments: { ...DEFAULT_ADJUSTMENTS, exposure: 0.14, temperature: -4, highlights: -20, shadows: 18, vibrance: 10 }, grade: defaultGrade() },
  { id: 't_cinema', name: 'Test Cinema', family: 'Test', description: '', color: '#223', adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 14, highlights: -22, shadows: 8, blacks: -6, filmPrint: 38, colorDensity: 20 }, grade: defaultGrade() },
  { id: 't_warm', name: 'Test Warm', family: 'Test', description: '', color: '#da8', adjustments: { ...DEFAULT_ADJUSTMENTS, temperature: 10, tint: 2, contrast: 8, highlights: -16, shadows: 12 }, grade: defaultGrade() },
  { id: 't_cool', name: 'Test Cool', family: 'Test', description: '', color: '#8ad', adjustments: { ...DEFAULT_ADJUSTMENTS, temperature: -10, dehaze: 10, vibrance: 12, highlights: -18 }, grade: defaultGrade() },
  { id: 't_studio', name: 'Test Studio', family: 'Test', description: '', color: '#ccc', adjustments: { ...DEFAULT_ADJUSTMENTS, exposure: 0.08, contrast: 6, highlights: -14, shadows: 14, clarity: 6 }, grade: defaultGrade() },
]

describe('ICTC Studio Pro v4.0 Quality & Non-Destructive Guarantees', () => {
  it('preset at 0% returns exact untouched user base (adjustments + curves + grade)', () => {
    const baseAdj = { ...DEFAULT_ADJUSTMENTS, exposure: 0.42, temperature: 12, skinSmooth: 14 }
    const baseGrade = defaultGrade()
    baseGrade.wheels.gain = { x: 0.1, y: -0.05, master: 0.02 }
    const lookA = TEST_LOOKS[0]

    const res = blendLook(lookA, 0, { adjustments: baseAdj, grade: baseGrade })
    expect(res.adjustments).toEqual(baseAdj)
    expect(res.grade.wheels.gain).toEqual(baseGrade.wheels.gain)
  })

  it('switching preset A -> B -> A on same base never accumulates', () => {
    const base = { adjustments: { ...DEFAULT_ADJUSTMENTS, exposure: 0.25 }, grade: defaultGrade() }
    const a1 = blendLook(TEST_LOOKS[0], 100, base)
    const b1 = blendLook(TEST_LOOKS[1], 100, base)
    const a2 = blendLook(TEST_LOOKS[0], 100, base)
    expect(a2.adjustments).toEqual(a1.adjustments)
    expect(b1.adjustments).not.toEqual(a1.adjustments)
  })

  it('Adaptive Smart Preset options preserve lighting (colorOnly), WB (lockWhiteBalance) and retouch', () => {
    const base = {
      adjustments: { ...DEFAULT_ADJUSTMENTS, exposure: 0.5, highlights: -15, temperature: 18, skinSmooth: 12 },
      grade: defaultGrade(),
    }
    const res = blendLook(TEST_LOOKS[0], 100, base, {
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
    const res = blendLook(TEST_LOOKS[1], 150, base)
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

  it('clean built-in LOOKS catalog contains strictly Neutral (all built-in/Drive/legacy presets purged)', () => {
    expect(LOOKS.length).toBe(1)
    expect(LOOKS[0].id).toBe('neutral')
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

  it('AI Deep Reasoning avoids the bright-wall EV trap, removes haze & verifies proposals on GPU', { timeout: 30_000 }, async () => {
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
      expect(res.spatial.zoneGrid.length).toBe(25)
    } finally {
      bmp.close()
    }
  })

  it('v4.4 WebGL flipY spatial alignment, GPU Top-5 Look Recommender & Adaptive 1-Tap Enhancers', async () => {
    // 1. Verify flipY=true reads bottom-up WebGL readPixels buffer identically to top-down Canvas
    const w = 40
    const h = 40
    const topDown = new Uint8Array(w * h * 4)
    const bottomUp = new Uint8Array(w * h * 4)
    for (let y = 0; y < h; y++) {
      const isTopSky = y < 12
      const r = isTopSky ? 235 : 85
      const g = isTopSky ? 240 : 72
      const b = isTopSky ? 250 : 64
      for (let x = 0; x < w; x++) {
        const iTop = (y * w + x) * 4
        const iBot = ((h - 1 - y) * w + x) * 4
        topDown[iTop] = r; topDown[iTop + 1] = g; topDown[iTop + 2] = b; topDown[iTop + 3] = 255
        bottomUp[iBot] = r; bottomUp[iBot + 1] = g; bottomUp[iBot + 2] = b; bottomUp[iBot + 3] = 255
      }
    }
    const mCanvas = measureSpatialFromRgba(topDown, w, h, false)
    const mWebGl = measureSpatialFromRgba(bottomUp, w, h, true)
    expect(mWebGl.skyPct).toBeCloseTo(mCanvas.skyPct, 1)
    expect(mWebGl.subjectLinearLum).toBeCloseTo(mCanvas.subjectLinearLum, 4)
    expect(mWebGl.backgroundLinearLum).toBeCloseTo(mCanvas.backgroundLinearLum, 4)

    // 2. Verify GPU Top-5 Recommender & Adaptive 1-Tap Enhancers on a real portrait bitmap
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 120
    const ctx = c.getContext('2d')!
    ctx.fillStyle = 'rgb(228, 224, 214)'
    ctx.fillRect(0, 0, 160, 120)
    ctx.fillStyle = 'rgb(98, 82, 74)'
    ctx.fillRect(28, 42, 104, 68)
    ctx.fillStyle = 'rgb(176, 134, 108)'
    ctx.fillRect(52, 56, 22, 22)
    ctx.fillRect(92, 56, 22, 22)

    const bmp = await createImageBitmap(c)
    try {
      const rec = await recommendTopLooksGpu(bmp, TEST_LOOKS)
      expect(rec.top5.length).toBe(5)
      expect(rec.top5[0].score).toBeGreaterThanOrEqual(rec.top5[4].score)
      expect(rec.top5[0].reason).toContain('/100đ')

      const enh = await computeAdaptiveArtisticEnhancement(bmp, 'skin_glow')
      expect(enh.verifiedScore).toBeGreaterThan(50)
      expect(enh.summary).toContain('/100đ')
      expect(enh.adjustments.skinSmooth).toBeLessThanOrEqual(18)
    } finally {
      bmp.close()
    }
  })

  it('AI Prompt Studio parses Vietnamese prompt + negations, fuses Reference Image 3D LUT & verifies on GPU', async () => {
    expect(PROMPT_LIBRARY.length).toBeGreaterThanOrEqual(25)

    // Negation & semantic parsing test
    const parsed = parsePromptIntent(
      'Làm ảnh trong trẻo Hàn Quốc, khử sương mù, sắc nét Remini, mịn da giữ lỗ chân lông không hạt phim',
    )
    expect(parsed.noGrain).toBe(true)
    expect(parsed.preserveNaturalSkin).toBe(true)
    expect(parsed.adjustments.grain ?? 0).toBe(0)
    expect(parsed.matchedTags.length).toBeGreaterThanOrEqual(3)

    // Full GPU-verified Prompt + Reference Image test
    const src = await solidBitmap(125, 118, 112, 96, 72)
    const ref = await solidBitmap(168, 148, 122, 96, 72)
    try {
      const res = await runPromptAiEnhance(src, PROMPT_LIBRARY[0].prompt, {
        referenceBitmap: ref,
        referenceName: 'mau_han_quoc.jpg',
        promptStrength: 100,
        referenceStrength: 65,
      })
      expect(res.matchedTags.length).toBeGreaterThan(0)
      expect(res.referenceReport?.name).toBe('mau_han_quoc.jpg')
      expect(res.grade.lut).toBeDefined()
      expect(res.grade.lut?.amount).toBeCloseTo(0.65, 2)
      expect(res.metrics.verifiedScore).toBeGreaterThan(50)
    } finally {
      src.close()
      ref.close()
    }
  })

  it('v4.5 AI Restore Tools: Magic Eraser, Glare Removal, Old Photo Restore & Studio Backdrop Swap', () => {
    const w = 32
    const h = 32
    const img = new ImageData(w, h)
    // Clean grey background with a bright red square object in center (12..19)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4
        const inObj = x >= 12 && x <= 19 && y >= 12 && y <= 19
        img.data[p] = inObj ? 245 : 120
        img.data[p + 1] = inObj ? 20 : 122
        img.data[p + 2] = inObj ? 20 : 125
        img.data[p + 3] = 255
      }
    }
    const mask = new Uint8Array(w * h)
    for (let y = 11; y <= 20; y++) for (let x = 11; x <= 20; x++) mask[y * w + x] = 255

    // 1. Magic Eraser should replace the bright red object with ~120 grey background
    const erased = eraseMaskedObject(img, mask)
    const centerP = (16 * w + 16) * 4
    expect(erased.data[centerP]).toBeLessThan(150)
    expect(erased.data[centerP + 1]).toBeGreaterThan(95)

    // 2. Reflection Removal reduces bright low-sat specular glare
    const glareImg = new ImageData(w, h)
    for (let i = 0; i < glareImg.data.length; i += 4) {
      glareImg.data[i] = 235; glareImg.data[i + 1] = 230; glareImg.data[i + 2] = 228; glareImg.data[i + 3] = 255
    }
    const deglared = removeGlassReflection(glareImg, { strength: 80, detailRecovery: 60 })
    expect(deglared.data[0]).toBeLessThan(220)

    // 3. Old Photo Restore stretches faded low-contrast print & repairs bright scratch
    const faded = new ImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4
        const v = x < 16 ? 95 : 155
        faded.data[p] = v + 12; faded.data[p + 1] = v + 4; faded.data[p + 2] = v - 10; faded.data[p + 3] = 255
      }
    }
    const restored = restoreOldPhoto(faded, { scratchRepair: 60, deFade: 90, clarityRestore: 50, colorize: 25 })
    expect(restored.data[(16 * w + 24) * 4] - restored.data[(16 * w + 4) * 4]).toBeGreaterThan(100)

    // 4. Studio Background Swap separates uniform border from center subject & composites backdrop
    const alpha = computeSubjectAlphaMatte(img, 35)
    expect(alpha[0]).toBe(0) // border = background
    expect(alpha[16 * w + 16]).toBe(255) // center = subject
    const swapped = compositeStudioBackground(img, alpha, STUDIO_BACKDROPS[0], 35, 0)
    expect(swapped.data[0]).not.toBe(120) // border replaced by studio backdrop
  })

  it('v4.7 AI Auto-Distraction Detector isolates Power Lines, Background Bystanders & Ground Litter', () => {
    const w = 160
    const h = 120
    const img = new ImageData(w, h)
    // Bright sky on top 60%, pavement grey on bottom 40%
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4
        const isSky = y < 72
        img.data[p] = isSky ? 210 : 120
        img.data[p + 1] = isSky ? 224 : 122
        img.data[p + 2] = isSky ? 242 : 125
        img.data[p + 3] = 255
      }
    }
    // Draw a thin dark horizontal power line across the sky at y = 24..25
    for (let x = 10; x < 148; x++) {
      for (const y of [24, 25]) {
        const p = (y * w + x) * 4
        img.data[p] = 32; img.data[p + 1] = 35; img.data[p + 2] = 40
      }
    }
    // Draw a bright white trash wrapper on the lower ground at (30..39, 94..102)
    for (let y = 94; y <= 102; y++) {
      for (let x = 30; x <= 39; x++) {
        const p = (y * w + x) * 4
        img.data[p] = 250; img.data[p + 1] = 250; img.data[p + 2] = 245
      }
    }

    // 1. Power Line Detection + Removal
    const wires = detectPowerLines(img)
    expect(wires).not.toBeNull()
    expect(wires!.pixelCount).toBeGreaterThan(80)
    const cleanSky = eraseMaskedObject(img, wires!.mask)
    expect(cleanSky.data[(24 * w + 80) * 4]).toBeGreaterThan(170)

    // 2. Ground Litter Detection
    const litter = detectGroundLitter(img)
    expect(litter).not.toBeNull()
    expect(litter!.pixelCount).toBeGreaterThan(30)

    // 3. Background Bystander Separation (protects large center primary face, flags small background face)
    const primaryFace = [
      { x: 0.42, y: 0.35, z: 0, visibility: 1 },
      { x: 0.58, y: 0.55, z: 0, visibility: 1 },
    ]
    const smallBgFace = [
      { x: 0.85, y: 0.42, z: 0, visibility: 1 },
      { x: 0.9, y: 0.49, z: 0, visibility: 1 },
    ]
    const byRes = detectBystandersFromFaces(img, [primaryFace, smallBgFace])
    expect(byRes.items.length).toBe(1)
    expect(byRes.primaryProtectMask[Math.floor(0.45 * h) * w + Math.floor(0.5 * w)]).toBe(255)
    expect(byRes.items[0].mask[Math.floor(0.45 * h) * w + Math.floor(0.5 * w)]).toBe(0)
  })
})
