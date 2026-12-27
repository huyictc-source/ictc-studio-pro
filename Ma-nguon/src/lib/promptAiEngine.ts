import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { ADJUSTMENT_SPECS, DEFAULT_ADJUSTMENTS, type Adjustments } from '../types/adjustments'
import { defaultGrade, cloneGrade, type Grade } from '../types/grade'
import { freshEdit } from '../types/edit'
import { Renderer } from '../engine/Renderer'
import { workingSpace } from './colorSpace'
import { buildColorMatchLut } from './colorMatch'
import { DEFAULT_FACE_BEAUTY, type FaceBeautyOptions } from './faceAi'
import { analyzeImageDeep } from './deepImageAnalysis'
import {
  analyzeSpatialZones,
  measureSpatialFromRgba,
  type SkinCastWarning,
} from './aiDeepEngine'

export interface PromptIntentResult {
  adjustments: Partial<Adjustments>
  grade: Grade
  faceBeauty: Partial<FaceBeautyOptions> | null
  matchedTags: string[]
  preserveNaturalSkin: boolean
  preserveWarmSunset: boolean
  noGrain: boolean
  intensityMultiplier: number
}

export interface ReferenceImageReport {
  name: string
  meanLumPct: number
  contrastSpread: number
  warmBias: number // negative = cool, positive = warm
  hazePct: number
  summary: string
}

export interface PromptEnhanceMetrics {
  beforeSubjectPct: number
  afterSubjectPct: number
  beforeHazePct: number
  afterHazePct: number
  beforeClipPct: number
  afterClipPct: number
  skinHueDeg: number
  skinCastWarning: SkinCastWarning
  verifiedScore: number
  reasoning: string[]
}

export interface PromptEnhanceResult {
  adjustments: Adjustments
  grade: Grade
  faceBeauty: FaceBeautyOptions | null
  faces: NormalizedLandmark[][]
  matchedTags: string[]
  referenceReport: ReferenceImageReport | null
  metrics: PromptEnhanceMetrics
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
}

function addAdj(target: Partial<Adjustments>, patch: Partial<Adjustments>, mult = 1): void {
  for (const [k, raw] of Object.entries(patch) as [keyof Adjustments, number][]) {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue
    const prev = target[k] ?? 0
    target[k] = prev + raw * mult
  }
}

function clampAdjustments(raw: Partial<Adjustments>): Adjustments {
  const out: Adjustments = { ...DEFAULT_ADJUSTMENTS }
  for (const spec of ADJUSTMENT_SPECS) {
    const val = raw[spec.key]
    if (typeof val === 'number' && Number.isFinite(val)) {
      const clamped = clamp(val, spec.min, spec.max)
      out[spec.key] = spec.key === 'exposure' ? Number(clamped.toFixed(2)) : Math.round(clamped)
    }
  }
  return out
}

/**
 * Semantic Vietnamese + English Photo Prompt Parser (100% offline, deterministic).
 * Recognizes lighting, color style, film stock, skin/portrait retouch, clarity/Remini,
 * landscape sky/foliage, intensity modifiers, and negations ("không hạt phim", "không trắng bệch").
 */
export function parsePromptIntent(promptText: string): PromptIntentResult {
  const text = normalizeText(promptText)
  const adj: Partial<Adjustments> = {}
  const grade = defaultGrade()
  const matchedTags: string[] = []
  let face: Partial<FaceBeautyOptions> | null = null

  const ensureFace = () => {
    if (!face) face = {}
    return face
  }

  // Intensity modifiers
  let mult = 1.0
  if (/(nhẹ nhàng|cực nhẹ|rất nhẹ|dịu nhẹ|vừa phải|subtle|softly)/i.test(text)) mult = 0.78
  else if (/(mạnh|chuyên sâu|cực trong|rực rỡ mạnh|sâu sắc|dramatic|strong)/i.test(text)) mult = 1.2

  // Negations & safety guards
  const noGrain = /(không hạt phim|không nhiễu hạt|no grain|clean)/i.test(text)
  const preserveNaturalSkin = /(giữ lỗ chân lông|không trắng bệch|tự nhiên|trẻ em|người lớn tuổi|người cao tuổi|natural skin)/i.test(text)
  const preserveWarmSunset = /(hoàng hôn|nắng chiều|sunset|golden hour|không cân trắng làm mất màu nắng)/i.test(text)
  const avoidOverbright = /(không quá sáng|không cháy|bảo vệ váy trắng|váy cưới|không trắng xóa)/i.test(text)

  // 1. Style & Color Worlds
  if (/(hàn quốc|korean|thanh xuân|trong trẻo|airy|pastel)/i.test(text)) {
    matchedTags.push('Trong trẻo Hàn Quốc')
    addAdj(adj, { exposure: 0.14, temperature: -3, tint: 3, contrast: -2, highlights: -20, shadows: 20, whites: 6, dehaze: 6, vibrance: 10, glow: 8 }, mult)
  }
  if (/(nhật bản|fuji|japanese|showa|dịu mát)/i.test(text)) {
    matchedTags.push('Phim Nhật / Fuji')
    addAdj(adj, { exposure: 0.1, temperature: -5, tint: 4, contrast: -4, highlights: -16, shadows: 18, fade: 8, vibrance: 6, saturation: -4, filmPrint: 18 }, mult)
    if (grade.mixer) {
      grade.mixer.green.hue = 8 // cooler emerald greens
      grade.mixer.green.saturation = -10
    }
  }
  if (/(kodak|portra|ấm mịn|mật ong)/i.test(text)) {
    matchedTags.push('Kodak Portra 400')
    addAdj(adj, { temperature: 8, tint: 2, contrast: 6, highlights: -22, shadows: 14, colorDensity: 18, filmPrint: 32, fade: 6, grain: noGrain ? 0 : 10 }, mult)
  }
  if (/(điện ảnh|cinematic|2383|teal|chiếu rạp|hollywood)/i.test(text)) {
    matchedTags.push('Điện ảnh 2383')
    addAdj(adj, { contrast: 12, highlights: -24, shadows: 8, blacks: -6, colorDensity: 24, filmPrint: 42, halation: 10, vignette: 12, grain: noGrain ? 0 : 8 }, mult)
    grade.wheels.lift = { x: -0.14, y: 0.06, master: 0 } // subtle teal shadows
    grade.wheels.gain = { x: 0.14, y: 0.05, master: 0 } // warm golden highlights
  }
  if (/(vintage|hoài cổ|đà lạt|retro|cổ điển|matte)/i.test(text)) {
    matchedTags.push('Hoài cổ Vintage')
    addAdj(adj, { temperature: 9, contrast: 4, highlights: -18, shadows: 12, fade: 18, saturation: -10, filmPrint: 26, grain: noGrain ? 0 : 12, vignette: 10 }, mult)
  }
  if (/(đen trắng|black\s*&?\s*white|monochrome|leica|b&w)/i.test(text)) {
    matchedTags.push('Đen trắng Monochrome')
    adj.saturation = -100
    addAdj(adj, { contrast: 18, highlights: -16, shadows: 10, blacks: -10, clarity: 16, dodgeBurn: 16, grain: noGrain ? 0 : 10 }, mult)
  }
  if (/(ảnh cưới|váy cưới|fine art|ivory|kem ngà|cô dâu)/i.test(text)) {
    matchedTags.push('Ảnh cưới Fine Art')
    addAdj(adj, { exposure: 0.1, temperature: 2, tint: 3, highlights: -28, shadows: 22, whites: 2, vibrance: 8, colorDensity: 6, glow: 10 }, mult)
  }
  if (/(áo dài|tết|lễ hội|rực rỡ|tươi tắn)/i.test(text)) {
    matchedTags.push('Áo dài / Tươi tắn')
    addAdj(adj, { exposure: 0.1, highlights: -20, shadows: 18, dehaze: 8, vibrance: 16, colorDensity: 14, sharpness: 12 }, mult)
  }
  if (/(tạp chí|vogue|editorial|châu âu|sang trọng|luxury)/i.test(text)) {
    matchedTags.push('Editorial Sang trọng')
    addAdj(adj, { contrast: 14, highlights: -22, shadows: 8, blacks: -8, saturation: -6, colorDensity: 20, dodgeBurn: 18, clarity: 10, vignette: 10 }, mult)
    if (grade.mixer) grade.mixer.green.saturation = -18 // tame loud greens for luxury editorial look
  }

  // 2. Lighting & Rescue
  if (/(ngược sáng|tối mặt|ngược nắng|backlit)/i.test(text)) {
    matchedTags.push('Cứu ngược sáng')
    addAdj(adj, { exposure: 0.18, highlights: -30, shadows: 32, dehaze: 8 }, mult)
    ensureFace().faceRelight = Math.round(28 * mult)
  }
  if (/(nâng sáng|sáng hơn|sáng đều|sáng rõ|brighter)/i.test(text)) {
    matchedTags.push('Nâng sáng chủ thể')
    addAdj(adj, { exposure: 0.18, shadows: 18 }, mult)
  }
  if (/(thiếu sáng|chụp đêm|ban đêm|night|low light)/i.test(text)) {
    matchedTags.push('Cứu thiếu sáng / Đêm')
    addAdj(adj, { exposure: 0.25, highlights: -20, shadows: 26, blacks: -4, denoise: 28, sharpness: 10 }, mult)
  }
  if (/(khử sương mù|khử mù|xóa sương mù|lóa kính|ảnh đục|trong vắt|dehaze)/i.test(text)) {
    matchedTags.push('Khử sương mù')
    addAdj(adj, { dehaze: 18, blacks: -10, contrast: 10, clarity: 10 }, mult)
  }
  if (/(cân bằng trắng|ám vàng|ám xanh|trong nhà|white balance)/i.test(text)) {
    matchedTags.push('Cân bằng trắng chuẩn')
    addAdj(adj, { temperature: -6, tint: 2 }, mult)
  }
  if (/(ấm áp|nắng vàng|nắng chiều|hoàng hôn|warm|golden)/i.test(text)) {
    matchedTags.push('Tông ấm / Nắng vàng')
    addAdj(adj, { temperature: 10, highlights: -22, shadows: 14, vibrance: 10, halation: 8 }, mult)
  }
  if (/(mát|lạnh|xanh mát|cool tone)/i.test(text)) {
    matchedTags.push('Tông dịu mát')
    addAdj(adj, { temperature: -8, tint: 2 }, mult)
  }

  // 3. Landscape, Sky, Foliage, Food
  if (/(bầu trời|mây trời|sky|biển|xanh ngọc|ocean)/i.test(text)) {
    matchedTags.push('Bầu trời & Biển xanh sâu')
    addAdj(adj, { highlights: -24, dehaze: 14, vibrance: 14, colorDensity: 14 }, mult)
    if (grade.mixer) {
      grade.mixer.blue.saturation = 16 // richer blues
      grade.mixer.blue.luminance = -10 // deeper sky/ocean
    }
  }
  if (/(rừng xanh|cây cối|nhiệt đới|phong cảnh|landscape)/i.test(text)) {
    matchedTags.push('Phong cảnh & Thiên nhiên')
    addAdj(adj, { dehaze: 12, clarity: 12, vibrance: 14, colorDensity: 16, sharpness: 16 }, mult)
  }
  if (/(ẩm thực|món ăn|food|tươi ngon)/i.test(text)) {
    matchedTags.push('Ẩm thực hấp dẫn')
    addAdj(adj, { exposure: 0.08, temperature: 6, contrast: 10, shadows: 14, vibrance: 18, colorDensity: 14, texture: 12, sharpness: 16 }, mult)
  }

  // 4. Detail, Sharpness, Remini, Optics
  if (/(remini|sắc nét|pha lê|vi chi tiết|chi tiết mắt|chi tiết tóc|chi tiết vải|rõ mặt|sharp)/i.test(text)) {
    matchedTags.push('Sắc nét Remini HD')
    addAdj(adj, { sharpness: 22, texture: 14, clarity: 12, dodgeBurn: 10, dehaze: 8 }, mult)
  }
  if (/(nổi khối|dodge\s*&?\s*burn|chiều sâu|3d)/i.test(text)) {
    matchedTags.push('Nổi khối 3D')
    addAdj(adj, { dodgeBurn: 18, contrast: 10, clarity: 10 }, mult)
  }
  if (/(khử nhiễu|giảm nhiễu|iso cao|denoise)/i.test(text)) {
    matchedTags.push('Khử nhiễu ISO')
    addAdj(adj, { denoise: 26 }, mult)
  }
  if (/(glow|bồng bềnh|mềm mại|nàng thơ|sương sớm)/i.test(text)) {
    matchedTags.push('Ánh sáng Glow mềm')
    addAdj(adj, { glow: 20, halation: 10, texture: -4 }, mult)
  }
  if (/(viền tối|tập trung chủ thể|vignette)/i.test(text)) {
    matchedTags.push('Viền tối tập trung')
    addAdj(adj, { vignette: 14 }, mult)
  }

  // 5. Skin & Portrait Retouch
  if (/(mịn da|làm đẹp|da đẹp|da sáng|ửng hồng|bóng dầu|quầng thâm|sáng mắt|trắng răng|cô dâu|chân dung|beauty)/i.test(text)) {
    matchedTags.push(preserveNaturalSkin ? 'Da đẹp giữ lỗ chân lông' : 'Làm đẹp chân dung AI')
    const skinCap = preserveNaturalSkin ? 0.85 : 1.0
    addAdj(
      adj,
      {
        skinSmooth: Math.round(14 * skinCap),
        skinEven: Math.round(12 * skinCap),
        skinUniformity: Math.round(10 * skinCap),
        skinBrighten: /(da sáng|trắng hồng|sáng khỏe)/i.test(text) ? 9 : 6,
        skinRosy: /(ửng hồng|hồng hào)/i.test(text) ? 8 : 4,
        skinDeshine: /(bóng dầu|chữ t)/i.test(text) ? 20 : 12,
      },
      mult,
    )
    const f = ensureFace()
    f.autoHeal = Math.round(22 * skinCap)
    f.wrinkleSoften = Math.round(12 * skinCap)
    f.darkCircles = /(quầng thâm)/i.test(text) ? 28 : 18
    f.eyeBrighten = /(sáng mắt|tròng mắt)/i.test(text) ? 22 : 14
    f.eyeCleanCatchlight = /(sáng mắt|tròng mắt)/i.test(text) ? 24 : 16
    f.teethWhiten = /(trắng răng)/i.test(text) ? 14 : 6
    if (/(ửng hồng)/i.test(text)) f.cheekBlush = 8
  }

  // Respect explicit negations
  if (noGrain) adj.grain = 0
  if (avoidOverbright) {
    adj.highlights = Math.min(adj.highlights ?? 0, -24)
    adj.whites = Math.min(adj.whites ?? 0, 4)
  }

  // Fallback balanced DSLR polish if prompt was short/generic
  if (matchedTags.length === 0 && text.length > 0) {
    matchedTags.push('Tối ưu thông minh theo ngữ cảnh')
    addAdj(adj, { contrast: 8, highlights: -16, shadows: 14, dehaze: 6, vibrance: 10, sharpness: 12 }, 1)
  }

  return {
    adjustments: adj,
    grade,
    faceBeauty: face,
    matchedTags,
    preserveNaturalSkin,
    preserveWarmSunset,
    noGrain,
    intensityMultiplier: mult,
  }
}

/** Extracts visual DNA from a user-supplied Reference Image (brightness, contrast, warmth, haze). */
export function analyzeReferenceImage(refBitmap: ImageBitmap, name: string): ReferenceImageReport {
  const spatial = analyzeSpatialZones(refBitmap)
  const w = Math.min(180, refBitmap.width)
  const h = Math.max(1, Math.round((w * refBitmap.height) / Math.max(1, refBitmap.width)))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(refBitmap, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  c.width = 0
  c.height = 0

  let rSum = 0, bSum = 0, cnt = 0
  const lums: number[] = []
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    rSum += px[i]
    bSum += px[i + 2]
    lums.push((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255)
    cnt++
  }
  lums.sort((a, b) => a - b)
  const p10 = lums[Math.floor(lums.length * 0.1)] ?? 0.1
  const p90 = lums[Math.floor(lums.length * 0.9)] ?? 0.85
  const contrastSpread = Math.round((p90 - p10) * 100)
  const warmBias = cnt > 0 ? Math.round(((rSum - bSum) / (cnt * 255)) * 100) : 0
  const meanLumPct = Math.round(spatial.subjectLinearLum * 100)
  const hazePct = Math.round(spatial.darkChannelHaze * 100)

  const toneWord = warmBias > 6 ? 'tông ấm' : warmBias < -6 ? 'tông lạnh mát' : 'tông trung tính'
  const moodWord = contrastSpread > 68 ? 'tương phản sâu' : contrastSpread < 48 ? 'ánh sáng mềm dịu' : 'tương phản cân bằng'

  return {
    name,
    meanLumPct,
    contrastSpread,
    warmBias,
    hazePct,
    summary: `Ảnh mẫu "${name}": ${toneWord}, ${moodWord} (dải sáng ${contrastSpread}, độ sáng ${meanLumPct}%).`,
  }
}

/**
 * Main AI Prompt + Reference Image Engine (100% offline, GPU-verified):
 *  1. Deep-analyzes source photo (25-zone matrix, skin vectorscope, multi-scale faces).
 *  2. Parses Prompt semantic intent + safety negations.
 *  3. If a Reference Image is attached, builds an OKLab 3D LUT + blends tone DNA.
 *  4. Runs closed-loop WebGL2 GPU simulation + Pass-2 self-critique (prevents clipping,
 *     dark faces, or unnatural skin shift) and returns verified non-destructive edit!
 */
export async function runPromptAiEnhance(
  sourceBitmap: ImageBitmap,
  promptText: string,
  options?: {
    referenceBitmap?: ImageBitmap | null
    referenceName?: string
    promptStrength?: number // 0..150, default 100
    referenceStrength?: number // 0..100, default 70
  },
): Promise<PromptEnhanceResult> {
  const promptScale = clamp((options?.promptStrength ?? 100) / 100, 0, 1.5)
  const refStrength = clamp(options?.referenceStrength ?? 70, 0, 100)

  const [analysis, spatial] = await Promise.all([
    analyzeImageDeep(sourceBitmap, { skipFaces: false }),
    Promise.resolve(analyzeSpatialZones(sourceBitmap)),
  ])
  const hasPortrait = analysis.faces.length > 0 || spatial.skinPixelPct > 1.8
  const intent = parsePromptIntent(promptText)
  const reasoning: string[] = []

  // Adaptive radiometric baseline from source photo (so prompt adapts to THIS image!)
  const smartEv = spatial.brightBackgroundTrap
    ? clamp(Math.log2(0.22 / Math.max(0.03, spatial.subjectLinearLum)) * 0.4, -0.08, 0.45)
    : clamp(analysis.suggestedEv * 0.65, -0.5, 0.55)

  const combined: Partial<Adjustments> = {
    exposure: smartEv,
    temperature: intent.preserveWarmSunset ? 0 : Math.round(analysis.suggestedTemp * 0.6),
    tint: Math.round(analysis.suggestedTint * 0.6),
  }

  // Merge scaled prompt adjustments
  for (const [k, v] of Object.entries(intent.adjustments) as [keyof Adjustments, number][]) {
    if (k === 'saturation' && v <= -95) {
      combined[k] = -100 // keep pure B&W when requested
    } else if (k === 'exposure') {
      combined[k] = (combined[k] ?? 0) + v * promptScale
    } else {
      combined[k] = (combined[k] ?? 0) + v * promptScale
    }
  }

  // Build Grade + optional OKLab 3D LUT from Reference Image
  const grade = cloneGrade(intent.grade)
  let referenceReport: ReferenceImageReport | null = null
  if (options?.referenceBitmap && refStrength > 0) {
    const refName = options.referenceName || 'Ảnh mẫu'
    referenceReport = analyzeReferenceImage(options.referenceBitmap, refName)
    const lut = buildColorMatchLut(sourceBitmap, options.referenceBitmap, refName)
    grade.lut = { ...lut, amount: Number((refStrength / 100).toFixed(2)) }
    reasoning.push(`${referenceReport.summary} → Chuyển sắc 3D OKLab LUT (${Math.round(refStrength)}%).`)
  }

  if (intent.matchedTags.length > 0) {
    reasoning.push(`Đã giải mã ${intent.matchedTags.length} ý định từ Prompt: ${intent.matchedTags.join(' · ')}.`)
  }

  // Face beauty layer (only when faces detected AND prompt requests portrait/skin or backlight rescue)
  let faceBeauty: FaceBeautyOptions | null = null
  if (analysis.faces.length > 0 && intent.faceBeauty) {
    faceBeauty = { ...DEFAULT_FACE_BEAUTY }
    for (const [k, v] of Object.entries(intent.faceBeauty) as [keyof FaceBeautyOptions, number][]) {
      if (typeof v === 'number') {
        ;(faceBeauty as unknown as Record<string, number>)[k] = Math.round(clamp(v * promptScale, 0, 65))
      }
    }
  }

  // Closed-Loop WebGL2 GPU Verification & Pass-2 Self-Critique
  let finalAdj = clampAdjustments(combined)
  const simW = Math.min(220, sourceBitmap.width)
  const simH = Math.max(1, Math.round((simW * sourceBitmap.height) / Math.max(1, sourceBitmap.width)))
  const simCanvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(simW, simH)
      : Object.assign(document.createElement('canvas'), { width: simW, height: simH })

  let metrics: PromptEnhanceMetrics = {
    beforeSubjectPct: Math.round(spatial.subjectLinearLum * 100),
    afterSubjectPct: Math.round(spatial.subjectLinearLum * 100),
    beforeHazePct: Math.round(spatial.darkChannelHaze * 100),
    afterHazePct: Math.round(spatial.darkChannelHaze * 100),
    beforeClipPct: Number(analysis.channelClipHigh.any.toFixed(1)),
    afterClipPct: Number(analysis.channelClipHigh.any.toFixed(1)),
    skinHueDeg: spatial.skinHueDeg,
    skinCastWarning: spatial.skinCastWarning,
    verifiedScore: 86,
    reasoning,
  }

  let renderer: Renderer | null = null
  try {
    renderer = new Renderer(simCanvas, workingSpace())
    renderer.setImage(sourceBitmap)
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null

    const evalGpu = (adj: Adjustments, gr: Grade) => {
      const edit = freshEdit(sourceBitmap.width, sourceBitmap.height)
      edit.adjustments = adj
      edit.grade = gr
      renderer!.render(edit, simW, simH)
      const buf = new Uint8Array(simW * simH * 4)
      gl?.readPixels(0, 0, simW, simH, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      const sp = measureSpatialFromRgba(buf, simW, simH, true)
      let clipHi = 0
      let valid = 0
      for (let i = 0; i < buf.length; i += 4) {
        if (buf[i + 3] < 128) continue
        valid++
        if (buf[i] >= 252 || buf[i + 1] >= 252 || buf[i + 2] >= 252) clipHi++
      }
      const clipPct = valid > 0 ? (clipHi / valid) * 100 : 0
      const targetSubj = hasPortrait ? 0.24 : 0.21
      const subjErr = Math.abs(sp.subjectLinearLum - targetSubj)
      const hazePen = Math.max(0, sp.darkChannelHaze - 0.18) * 58
      const clipPen = Math.max(0, clipPct - 1.5) * 3.0
      const skinPen =
        hasPortrait && sp.skinPixelPct > 1.5 && sp.skinCastWarning !== 'none' ? 7 : 0
      const score = Math.round(clamp(98 - subjErr * 105 - hazePen - clipPen - skinPen, 35, 99))
      return { sp, clipPct, score }
    }

    const beforeEv = evalGpu({ ...DEFAULT_ADJUSTMENTS }, defaultGrade())
    let afterEv = evalGpu(finalAdj, grade)
    let refined = false

    // Pass-2 Self-Critique: guard against blown highlights or overly dark subject
    if (afterEv.clipPct > beforeEv.clipPct + 3.0) {
      finalAdj = clampAdjustments({
        ...finalAdj,
        highlights: finalAdj.highlights - 14,
        exposure: finalAdj.exposure - 0.1,
      })
      reasoning.push(`Kiểm chứng GPU vòng 2: Phát hiện tăng cháy sáng (${afterEv.clipPct.toFixed(1)}%) → Tự nén Highlights bảo vệ chi tiết.`)
      refined = true
    } else if (afterEv.sp.subjectLinearLum < 0.15 && finalAdj.exposure < 0.7) {
      finalAdj = clampAdjustments({
        ...finalAdj,
        exposure: finalAdj.exposure + 0.16,
        shadows: finalAdj.shadows + 8,
      })
      reasoning.push('Kiểm chứng GPU vòng 2: Chủ thể còn hơi tối → Tự bù sáng +0.16 EV & mở vùng tối.')
      refined = true
    }

    if (hasPortrait && afterEv.sp.skinPixelPct > 1.5 && afterEv.sp.skinCastWarning === 'greenish' && finalAdj.saturation > -90) {
      finalAdj = clampAdjustments({ ...finalAdj, tint: finalAdj.tint + 5 })
      reasoning.push(`Kiểm chứng GPU vòng 2: Da sau áp màu hơi ám xanh (${afterEv.sp.skinHueDeg}°) → Tự bù Tint +5 giữ da hồng tự nhiên.`)
      refined = true
    }

    if (refined) afterEv = evalGpu(finalAdj, grade)

    reasoning.push(`Hoàn tất kiểm chứng GPU WebGL2: Đạt ${afterEv.score}/100 điểm.`)

    metrics = {
      beforeSubjectPct: Math.round(beforeEv.sp.subjectLinearLum * 100),
      afterSubjectPct: Math.round(afterEv.sp.subjectLinearLum * 100),
      beforeHazePct: Math.round(beforeEv.sp.darkChannelHaze * 100),
      afterHazePct: Math.round(afterEv.sp.darkChannelHaze * 100),
      beforeClipPct: Number(beforeEv.clipPct.toFixed(1)),
      afterClipPct: Number(afterEv.clipPct.toFixed(1)),
      skinHueDeg: afterEv.sp.skinHueDeg,
      skinCastWarning: afterEv.sp.skinCastWarning,
      verifiedScore: afterEv.score,
      reasoning,
    }
  } finally {
    renderer?.dispose()
    const gl = simCanvas.getContext('webgl2') as WebGL2RenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  return {
    adjustments: finalAdj,
    grade,
    faceBeauty,
    faces: analysis.faces,
    matchedTags: intent.matchedTags,
    referenceReport,
    metrics,
  }
}
